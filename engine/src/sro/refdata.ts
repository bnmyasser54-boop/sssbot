/**
 * Reference-data loader: extracts CharacterData/ItemData tables from a
 * Rigid media.pk2 and produces the {id → RefObj} map the world parser uses.
 *
 * Rigid layout: `server_dep\silkroad\textdata\CharacterData.txt` (and
 * ItemData.txt) are LISTS of filenames (// comments skipped); each listed
 * file is tab-separated rows. Columns (RefObjCommon):
 *   1 ID · 2 CodeName · 3 ObjName · 9-12 TypeID1-4
 * Direct tab-separated rows inside a list file are accepted too.
 */
import fs from 'node:fs';
import { Pk2Reader } from './pk2';
import type { RefObj } from './world';

const TEXTDATA = 'server_dep\\silkroad\\textdata';

function parseRow(line: string, map: Map<number, RefObj>): boolean {
  const cols = line.split('\t');
  if (cols.length < 13) return false;
  const id = Number(cols[1]);
  if (!Number.isFinite(id) || id <= 0) return false;
  map.set(id, {
    id,
    codeName: (cols[2] ?? '').trim(),
    objName: (cols[3] ?? '').trim(),
    type1: Number(cols[9]) || 0,
    type2: Number(cols[10]) || 0,
    type3: Number(cols[11]) || 0,
    type4: Number(cols[12]) || 0,
  });
  return true;
}

function tryReadText(pk2: Pk2Reader, candidates: string[]): { path: string; text: string } | null {
  for (const p of candidates) {
    if (pk2.exists(p)) return { path: p, text: pk2.readFile(p).toString('utf8') };
  }
  return null;
}

function loadList(pk2: Pk2Reader, listPath: string, map: Map<number, RefObj>, stats: { rows: number; files: number }): void {
  const found = tryReadText(pk2, [listPath]);
  if (!found) {
    console.warn(`[refdata] list not found in pk2: ${listPath}`);
    return;
  }
  const sep = Math.max(found.path.lastIndexOf('\\'), found.path.lastIndexOf('/'));
  const dir = found.path.slice(0, sep + 1);
  for (const raw of found.text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line.includes('\t')) {
      if (parseRow(line, map)) stats.rows += 1;
      continue;
    }
    // a filename — relative to the list's folder, then root, then textdata
    const ref = tryReadText(pk2, [dir + line, line, `${TEXTDATA}\\${line}`]);
    if (!ref) {
      console.warn(`[refdata] listed file missing: ${line}`);
      continue;
    }
    stats.files += 1;
    for (const row of ref.text.split(/\r?\n/)) {
      const r = row.trim();
      if (!r || r.startsWith('//')) continue;
      if (parseRow(r, map)) stats.rows += 1;
    }
  }
}

/** build the id → RefObj map from an opened pk2 archive */
export function buildRefData(pk2: Pk2Reader): Map<number, RefObj> {
  const map = new Map<number, RefObj>();
  const stats = { rows: 0, files: 0 };
  loadList(pk2, `${TEXTDATA}\\CharacterData.txt`, map, stats);
  loadList(pk2, `${TEXTDATA}\\ItemData.txt`, map, stats);
  console.log(`[refdata] ${map.size} objects from ${stats.files} files (${stats.rows} rows)`);
  return map;
}

/** convenience: open a pk2, build the map, close */
export function buildRefDataFromFile(pk2Path: string): Map<number, RefObj> {
  const reader = new Pk2Reader(pk2Path);
  try {
    return buildRefData(reader);
  } finally {
    reader.close();
  }
}

export function writeRefData(map: Map<number, RefObj>, outFile: string): void {
  fs.writeFileSync(outFile, JSON.stringify(Object.fromEntries(map)), 'utf8');
}
