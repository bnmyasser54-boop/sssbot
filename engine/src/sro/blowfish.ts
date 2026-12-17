// Blowfish — mechanical port of OasisBot RSBot.FileSystem Blowfish.cs
// (reference only, AGPL: logic re-implemented in TypeScript for personal use).
import { BF_P, BF_S } from './blowfish-tables';


export class Blowfish {
  P = new Uint32Array(18);
  S = new Uint32Array(1024);
  constructor(key: Uint8Array) { this.initialize(key); }
  private initialize(key: Uint8Array): void {
    const length = key.length;
    this.P.set(BF_P);
    this.S.set(BF_S);
    let j = 0;
    for (let i = 0; i < 18; i++) {
      const b0 = key[j], b1 = key[(j + 1) % length], b2 = key[(j + 2) % length], b3 = key[(j + 3) % length];
      const data = ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
      this.P[i] = (this.P[i] ^ data) >>> 0;
      j = (j + 4) % length;
    }
    let l = 0, r = 0;
    for (let i = 0; i < 18; i += 2) {
      [l, r] = this.encipher(l, r);
      this.P[i] = l; this.P[i + 1] = r;
    }
    for (let i = 0; i < 4; i++)
      for (let j2 = 0; j2 < 256; j2 += 2) {
        [l, r] = this.encipher(l, r);
        this.S[i * 256 + j2] = l; this.S[i * 256 + j2 + 1] = r;
      }
  }
  private encipher(xl0: number, xr0: number): [number, number] {
    let Xl = xl0 >>> 0, Xr = xr0 >>> 0;
    let xl = xl0 >>> 0, xr = xr0 >>> 0;
    const f = (x: number): number => {
      const a = this.S[(x >>> 24) & 0xff], b = this.S[0x100 + ((x >>> 16) & 0xff)], c = this.S[0x200 + ((x >>> 8) & 0xff)], d = this.S[0x300 + (x & 0xff)];
      return ((((a + b) >>> 0) ^ c) + d) >>> 0;
    };
    Xl = (Xl ^ this.P[0]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[1]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[2]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[3]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[4]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[5]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[6]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[7]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[8]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[9]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[10]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[11]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[12]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[13]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[14]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[15]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[16]) >>> 0;
    Xr = (Xr ^ this.P[17]) >>> 0;
    xr = Xl >>> 0;
    xl = Xr >>> 0;
    return [xl >>> 0, xr >>> 0];
  }
  private decipher(xl0: number, xr0: number): [number, number] {
    let Xl = xl0 >>> 0, Xr = xr0 >>> 0;
    let xl = xl0 >>> 0, xr = xr0 >>> 0;
    const f = (x: number): number => {
      const a = this.S[(x >>> 24) & 0xff], b = this.S[0x100 + ((x >>> 16) & 0xff)], c = this.S[0x200 + ((x >>> 8) & 0xff)], d = this.S[0x300 + (x & 0xff)];
      return ((((a + b) >>> 0) ^ c) + d) >>> 0;
    };
    Xl = (Xl ^ this.P[17]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[16]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[15]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[14]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[13]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[12]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[11]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[10]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[9]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[8]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[7]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[6]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[5]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[4]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[3]) >>> 0;
    Xr = (Xr ^ f(Xl) ^ this.P[2]) >>> 0;
    Xl = (Xl ^ f(Xr) ^ this.P[1]) >>> 0;
    Xr = (Xr ^ this.P[0]) >>> 0;
    xl = Xr >>> 0;
    xr = Xl >>> 0;
    return [xl >>> 0, xr >>> 0];
  }
  encode(data: Uint8Array): Uint8Array {
    const padded = data.length % 8 === 0 ? data : (() => {
      const p = new Uint8Array(data.length + (8 - data.length % 8));
      p.set(data); return p;
    })();
    const out = new Uint8Array(padded.length);
    for (let x = 0; x < padded.length; x += 8) {
      const l = (padded[x] | (padded[x+1]<<8) | (padded[x+2]<<16) | (padded[x+3]<<24)) >>> 0;
      const r = (padded[x+4] | (padded[x+5]<<8) | (padded[x+6]<<16) | (padded[x+7]<<24)) >>> 0;
      const [pl, pr] = this.encipher(l, r);
      out[x]=pl&0xff; out[x+1]=(pl>>>8)&0xff; out[x+2]=(pl>>>16)&0xff; out[x+3]=(pl>>>24)&0xff;
      out[x+4]=pr&0xff; out[x+5]=(pr>>>8)&0xff; out[x+6]=(pr>>>16)&0xff; out[x+7]=(pr>>>24)&0xff;
    }
    return out;
  }
  decode(data: Uint8Array): Uint8Array {
    const src = data.length % 8 === 0 ? data : data.subarray(0, data.length - data.length % 8);
    const out = new Uint8Array(src.length);
    for (let x = 0; x < src.length; x += 8) {
      const l = (src[x] | (src[x+1]<<8) | (src[x+2]<<16) | (src[x+3]<<24)) >>> 0;
      const r = (src[x+4] | (src[x+5]<<8) | (src[x+6]<<16) | (src[x+7]<<24)) >>> 0;
      const [pl, pr] = this.decipher(l, r);
      out[x]=pl&0xff; out[x+1]=(pl>>>8)&0xff; out[x+2]=(pl>>>16)&0xff; out[x+3]=(pl>>>24)&0xff;
      out[x+4]=pr&0xff; out[x+5]=(pr>>>8)&0xff; out[x+6]=(pr>>>16)&0xff; out[x+7]=(pr>>>24)&0xff;
    }
    return out;
  }
}
