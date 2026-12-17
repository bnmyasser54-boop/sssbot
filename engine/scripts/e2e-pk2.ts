// E2E for the PK2 reader + refdata builder — validates against a SYNTHETIC
// archive written here (roundtrip: write → read → parse tables). This is the
// fake-server approach for media.pk2: no real client files needed.
// Run: npx tsx engine/scripts/e2e-pk2.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { Blowfish } from '../src/sro/blowfish.js';
import { Pk2Reader, pk2Key } from '../src/sro/pk2.js';
import { buildRefData } from '../src/sro/refdata.js';

const fail = (msg: string): never => {
  console.error(`❌ ${msg}`);
  process.exit(1);
};

// ---------------------------------------------------------------- writer
const BLOCK = 2560;
const ENTRY = 128;

function entry(type: number, name: string, dataPos: number, size: number, next = 0): Buffer {
  const b = Buffer.alloc(ENTRY);
  b[0] = type;
  b.write(name, 1, 'ascii'); // rest stays NUL-padded
  b.writeBigInt64LE(BigInt(dataPos), 106);
  b.writeInt32LE(size, 114);
  b.writeBigInt64LE(BigInt(next), 118);
  return b;
}

function block(entries: Buffer[]): Buffer {
  if (entries.length > 19) throw new Error('synthetic writer: max19 entries (no chain)');
  const b = Buffer.alloc(BLOCK);
  entries.forEach((e, i) => e.copy(b, i * ENTRY));
  return b;
}

function row(id: number, code: string, name: string, types: [number, number, number, number]): string {
  const c = new Array(25).fill('0');
  c[1] = String(id);
  c[2] = code;
  c[3] = name;
  c[9] = String(types[0]);
  c[10] = String(types[1]);
  c[11] = String(types[2]);
  c[12] = String(types[3]);
  return c.join('\t');
}

const charListTxt = '// characters\r\nCharData_A.txt\r\n';
const charATxt = `// rows\r\n${row(10001, 'MOB_SCORPION_01', 'Scorpion', [1, 2, 1, 1])}\r\n${row(10002, 'NPC_TEST_01', 'Test NPC', [2, 1, 1, 1])}\r\n`;
const itemListTxt = '// items\r\nItemData_A.txt\r\n';
const itemATxt = `// rows\r\n${row(90000001, 'ITEM_ETC_HP_POTION_01', 'HP Potion', [3, 3, 1, 1])}\r\n${row(800001, 'ITEM_GOLD_01', 'Gold', [3, 3, 5, 0])}\r\n`;

function buildSyntheticPk2(outPath: string): void {
  const bf = new Blowfish(pk2Key());
  const rootOff = 256;
  const depOff = rootOff + BLOCK;
  const sroOff = depOff + BLOCK;
  const textOff = sroOff + BLOCK;
  let dataOff = textOff + BLOCK;

  const files: { name: string; buf: Buffer; pos: number }[] = [];
  for (const [name, text] of [
    ['CharacterData.txt', charListTxt],
    ['CharData_A.txt', charATxt],
    ['ItemData.txt', itemListTxt],
    ['ItemData_A.txt', itemATxt],
  ] as const) {
    const buf = Buffer.from(text, 'utf8');
    files.push({ name, buf, pos: dataOff });
    dataOff += buf.length;
  }
  const f = (n: string) => files.find((x) => x.name === n)!;

  const header = Buffer.alloc(256);
  header.write('JOYMAX PK2001 E2E', 0, 'ascii');
  header.writeInt32LE(1, 30);
  header[34] = 1; // encrypted
  Buffer.from(bf.encode(Buffer.from('Joymax Pak File', 'ascii'))).copy(header, 35, 0, 16);

  const blocks = [
    block([entry(1, 'server_dep', depOff, 0)]),
    block([entry(1, 'silkroad', sroOff, 0)]),
    block([entry(1, 'textdata', textOff, 0)]),
    block(files.map((x) => entry(2, x.name, x.pos, x.buf.length))),
  ].map((b) => Buffer.from(bf.encode(b))); // directory blocks are ECB-encoded

  fs.writeFileSync(outPath, Buffer.concat([header, ...blocks, ...files.map((x) => x.buf)]));
}

// ---------------------------------------------------------------- tests
const tmp = path.join(os.tmpdir(), `e2e-pk2-${process.pid}.pk2`);
buildSyntheticPk2(tmp);

try {
  const reader = new Pk2Reader(tmp);
  if (!reader.encrypted) fail('expected encrypted archive');

  const TEXT = 'server_dep\\silkroad\\textdata';
  for (const [name, want] of [
    ['CharacterData.txt', charListTxt],
    ['CharData_A.txt', charATxt],
    ['ItemData.txt', itemListTxt],
    ['ItemData_A.txt', itemATxt],
  ] as const) {
    const got = reader.readFile(`${TEXT}\\${name}`).toString('utf8');
    if (got !== want) fail(`roundtrip mismatch: ${name}`);
  }
  console.log('   ✓ file roundtrip (4 files, plain content)');

  // forward slashes + missing paths
  if (reader.readFile(`${TEXT}/CharData_A.txt`).toString('utf8') !== charATxt) fail('forward-slash path');
  if (reader.find(`${TEXT}\\nope.txt`) !== null) fail('missing file should be null');
  if (reader.exists('server_dep\\nope')) fail('missing folder should be false');
  console.log('   ✓ path resolve (separators, misses)');

  const names = reader.list(TEXT);
  for (const n of ['CharacterData.txt', 'CharData_A.txt', 'ItemData.txt', 'ItemData_A.txt']) {
    if (!names.includes(n)) fail(`list() missing ${n} (got: ${names.join(', ')})`);
  }
  console.log('   ✓ list() directory');

  const map = buildRefData(reader);
  reader.close();
  if (map.size !== 4) fail(`expected4 objects, got ${map.size}`);
  const mob = map.get(10001)!;
  if (!mob || mob.type1 !== 1 || mob.type2 !== 2 || mob.type3 !== 1 || mob.type4 !== 1) fail('mob TypeIDs');
  if (mob.codeName !== 'MOB_SCORPION_01' || mob.objName !== 'Scorpion') fail('mob names');
  const pot = map.get(90000001)!;
  if (!pot || pot.type1 !== 3 || pot.type2 !== 3 || pot.type3 !== 1 || pot.type4 !== 1) fail('potion TypeIDs');
  if (!map.get(10002) || !map.get(800001)) fail('missing rows');
  console.log('   ✓ refdata build (CharacterData + ItemData lists →4 objects)');

  // wrong-key detection: corrupt the checksum bytes → constructor must throw
  const bad = Buffer.from(fs.readFileSync(tmp));
  bad[35] ^= 0xff;
  const badPath = `${tmp}.bad`;
  fs.writeFileSync(badPath, bad);
  let threw = false;
  try {
    new Pk2Reader(badPath).close();
  } catch {
    threw = true;
  }
  if (!threw) fail('corrupt checksum should throw');
  fs.unlinkSync(badPath);
  console.log('   ✓ wrong-key detection (checksum)');
} finally {
  try { fs.unlinkSync(tmp); } catch { /* gone */ }
}

console.log('✅ E2E pk2 reader + refdata PASSED');
process.exit(0);
