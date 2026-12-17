/**
 * PK2 archive reader (Joymax "Pak File" format) — independent TypeScript
 * port of the layout documented in RSBot.FileSystem (reference reading only).
 *
 * Layout (see docs/PHASE3-PROTOCOL-NOTES.md):
 *   header256: char[30] sig, i32 version, u8 encrypted, u8[16] checksum, u8[205]
 *   checksum:  first3 bytes of BlowfishECB("Joymax Pak File") with the archive key
 *   key:       ASCII "169841" XOR salt {03 F8 E4 44 88 99 3F 64 FE 35} →6 bytes
 *   block:     offset →2560 bytes =20 ×128-byte entries (ECB-decoded if encrypted)
 *   entry:     u8 type(0 nop,1 folder,2 file), char[89] name, i64 created,
 *              i64 modified, i64 dataPos, i32 size, i64 nextBlock, u8[2]
 *   folder:    child block = dataPos; directory overflow chain = entries[19].nextBlock
 *   file body: PLAIN bytes at dataPos (length size)
 */
import fs from 'node:fs';
import { Blowfish } from './blowfish';

const HEADER_SIZE = 256;
const BLOCK_SIZE = 2560; //20 entries ×128
const ENTRIES_PER_BLOCK = 20;
const ENTRY_SIZE = 128;
const ROOT_BLOCK = HEADER_SIZE;

const SALT = Uint8Array.from([0x03, 0xf8, 0xe4, 0x44, 0x88, 0x99, 0x3f, 0x64, 0xfe, 0x35]);
const PASSWORD = '169841';

export interface Pk2Entry {
  type: number; // 0 nop,1 folder,2 file
  name: string;
  dataPos: number; // file body offset | folder child block offset
  size: number;
  nextBlock: number;
}

/** Derive the6-byte Blowfish key: password XOR salt (password length bytes). */
export function pk2Key(password = PASSWORD): Uint8Array {
  const key = new Uint8Array(password.length);
  for (let i = 0; i < password.length; i++) {
    key[i] = password.charCodeAt(i) ^ SALT[i % SALT.length];
  }
  return key;
}

function decodeCString(buf: Uint8Array, offset: number, max: number): string {
  let s = '';
  for (let i = 0; i < max; i++) {
    const c = buf[offset + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

export class Pk2Reader {
  private readonly fh: number;
  private readonly bf: Blowfish;
  readonly encrypted: boolean;
  readonly fileSize: number;

  constructor(readonly path: string) {
    this.fh = fs.openSync(path, 'r');
    this.fileSize = fs.fstatSync(this.fh).size;
    const header = this.readAt(0, HEADER_SIZE);
    const encryptedFlag = header[34];
    this.encrypted = encryptedFlag !== 0;
    this.bf = new Blowfish(pk2Key());
    if (this.encrypted) {
      // verify: first3 bytes of ECB("Joymax Pak File") must match the header
      const probe = this.bf.encode(Buffer.from('Joymax Pak File', 'ascii'));
      for (let i = 0; i <3; i++) {
        if (probe[i] !== header[35 + i]) {
          fs.closeSync(this.fh);
          throw new Error(`pk2: wrong key or not a pk2 archive (${path})`);
        }
      }
    }
  }

  close(): void {
    try { fs.closeSync(this.fh); } catch { /* already closed */ }
  }

  private readAt(offset: number, length: number): Uint8Array {
    const buf = Buffer.alloc(length);
    const got = fs.readSync(this.fh, buf, 0, length, offset);
    if (got < length) throw new Error(`pk2: short read @${offset} (want ${length}, got ${got})`);
    return buf;
  }

  /** read + (optionally) decode one2560-byte directory block */
  private readBlock(offset: number): Pk2Entry[] {
    let raw = this.readAt(offset, BLOCK_SIZE);
    if (this.encrypted) raw = this.bf.decode(raw);
    const entries: Pk2Entry[] = [];
    for (let i = 0; i < ENTRIES_PER_BLOCK; i++) {
      const base = i * ENTRY_SIZE;
      const type = raw[base];
      const name = decodeCString(raw, base + 1, 89);
      // layout (PackBlock.ToByteArray): [0]type [1..89]name [90]created i64
      //   [98]modified i64 [106]dataPos i64 [114]size i32 [118]nextBlock i64 [126]payload2
      const dv = new DataView(raw.buffer, raw.byteOffset + base);
      const dataPos = Number(dv.getBigInt64(106, true));
      const size = dv.getInt32(114, true);
      const nextBlock = Number(dv.getBigInt64(118, true));
      if (type === 0 || name.length === 0) {
        entries.push({ type: 0, name: '', dataPos: 0, size: 0, nextBlock: i === ENTRIES_PER_BLOCK - 1 ? nextBlock : 0 });
        continue;
      }
      entries.push({ type, name, dataPos, size, nextBlock });
    }
    return entries;
  }

  /** iterate a directory's entries across its overflow chain */
  private *dirEntries(blockOffset: number): Generator<Pk2Entry> {
    let offset = blockOffset;
    const seen = new Set<number>();
    while (offset > 0 && !seen.has(offset)) {
      seen.add(offset);
      const entries = this.readBlock(offset);
      for (const e of entries) yield e;
      const chain = entries[ENTRIES_PER_BLOCK - 1]?.nextBlock ?? 0;
      offset = chain;
    }
  }

  /** resolve a '\'- or '/'-separated path to a file entry (null when missing) */
  find(filePath: string): Pk2Entry | null {
    const parts = filePath.split(/[\\/]+/).filter(Boolean);
    if (parts.length === 0) return null;
    let block = ROOT_BLOCK;
    for (let i = 0; i < parts.length; i++) {
      const want = parts[i].toLowerCase();
      const last = i === parts.length - 1;
      let found: Pk2Entry | null = null;
      for (const e of this.dirEntries(block)) {
        if (e.type === 0 || e.name.toLowerCase() !== want) continue;
        if (!last && e.type !== 1) continue;     // intermediate must be a folder
        found = e;                               // final may be file OR folder
        break;
      }
      if (!found) return null;
      if (last) return found;
      block = found.dataPos; // folder child block
    }
    return null;
  }

  exists(filePath: string): boolean {
    return this.find(filePath) !== null;
  }

  /** read a file's PLAIN content */
  readFile(filePath: string): Buffer {
    const entry = this.find(filePath);
    if (!entry || entry.type !== 2) throw new Error(`pk2: file not found: ${filePath}`);
    if (entry.size < 0 || entry.dataPos + entry.size > this.fileSize) {
      throw new Error(`pk2: bad entry for ${filePath} (pos=${entry.dataPos} size=${entry.size})`);
    }
    return Buffer.from(this.readAt(entry.dataPos, entry.size));
  }

  /** list a directory's direct children (names only — for diagnostics) */
  list(dirPath: string): string[] {
    let block = ROOT_BLOCK;
    if (dirPath.trim()) {
      const entry = this.find(dirPath);
      if (!entry || entry.type !== 1) return [];
      block = entry.dataPos;
    }
    const names: string[] = [];
    const seen = new Set<number>();
    while (block > 0 && !seen.has(block)) {
      seen.add(block);
      const entries = this.readBlock(block);
      for (const e of entries) if (e.type !== 0 && e.name) names.push(e.name);
      block = entries[ENTRIES_PER_BLOCK - 1]?.nextBlock ?? 0;
    }
    return names;
  }
}
