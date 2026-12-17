/**
 * Silkroad wire framing.
 *
 * Every packet on the wire is:
 *   [u16 size][u16 opcode][payload]     size = 2 (opcode) + payload.length
 * i.e. the size field counts the bytes AFTER itself (opcode included),
 * so a full packet spans size + 2 bytes. One stream parser per direction.
 */

export type SroPacket =
  | { dir: 'c2s'; opcode: number; payload: Buffer }
  | { dir: 's2c'; opcode: number; payload: Buffer };

export type SroParseResult = { packets: SroPacket[]; error?: string };

export const OPCODE_LOGIN_REQUEST = 0x6102; // C→S gateway login (classic)
export const OPCODE_LOGIN_GLOBAL = 0x610a; // C→S gateway login for Rigid/iSRO (>= Chinese)
export const OPCODE_LOGIN_RESPONSE = 0xa102; // S→C gateway login result (payload[0] === 1 → ok)
export const OPCODE_SERVER_LIST = 0xa101; // S→C gateway server list
export const OPCODE_CHAR_LIST = 0xb007; // S→C character listing (type=2 → lobby)
export const OPCODE_CHAR_JOIN = 0x7001; // C→S select character {str name}
export const OPCODE_CHARACTER_SELECTION = 0xb001; // S→C character selection → "Ready" = world entered

export class SroStreamParser {
  private buf = Buffer.alloc(0);

  constructor(private readonly dir: 'c2s' | 's2c') {}

  /** Feed raw stream bytes; returns every complete packet found. */
  push(chunk: Buffer): SroParseResult {
    this.buf = this.buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buf, chunk]);
    const packets: SroPacket[] = [];

    for (;;) {
      if (this.buf.length < 4) break;
      const size = this.buf.readUInt16LE(0);
      if (size < 2) {
        this.buf = Buffer.alloc(0);
        return { packets, error: `invalid frame size ${size} — stream desync` };
      }
      const total = size + 2;
      if (this.buf.length < total) break;
      const opcode = this.buf.readUInt16LE(2);
      const payload = Buffer.from(this.buf.subarray(4, total));
      packets.push({ dir: this.dir, opcode, payload });
      this.buf = this.buf.subarray(total);
    }
    return { packets };
  }

  reset(): void {
    this.buf = Buffer.alloc(0);
  }
}

/** Build a wire packet — used by tests and later by the bot's outbound commands. */
export function buildPacket(opcode: number, payload: Buffer = Buffer.alloc(0)): Buffer {
  const size = 2 + payload.length;
  const frame = Buffer.alloc(4 + payload.length);
  frame.writeUInt16LE(size, 0);
  frame.writeUInt16LE(opcode, 2);
  payload.copy(frame, 4);
  return frame;
}
