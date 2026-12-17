// Build refdata.json from a Rigid media.pk2 (extracts CharacterData/ItemData).
// Usage: npx tsx engine/scripts/build-refdata.ts <path/to/media.pk2> [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { buildRefDataFromFile, writeRefData } from '../src/sro/refdata.js';

const [, , pk2Arg, outArg] = process.argv;
if (!pk2Arg) {
  console.error('usage: build-refdata.ts <media.pk2> [out.json]');
  process.exit(2);
}
if (!fs.existsSync(pk2Arg)) {
  console.error(`not found: ${pk2Arg}`);
  process.exit(2);
}

const out = outArg ?? path.join(process.env.ENGINE_DATA_DIR ?? 'data', 'refdata.json');
const t0 = Date.now();
const map = buildRefDataFromFile(pk2Arg);
writeRefData(map, out);
console.log(`wrote ${out} (${map.size} objects, ${Date.now() - t0} ms, ${fs.statSync(out).size} bytes)`);
