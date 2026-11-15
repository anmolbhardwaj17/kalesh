#!/usr/bin/env node
// The vehicle table (P2-054): per model the triangles before and after (LOD0, LOD1 parked, LOD2, far), the texture
// memory before (every raw texture, RGBA with mips) and after (the atlas, RGBA with mips; VRAM compressed it is a quarter
// to an eighth of that), kept or rejected and why. Reads tools/vehicles/models.json and stats.json.
//   node tools/vehicles/table.mjs [--md]
import fs from 'node:fs';
import path from 'node:path';
import { MODELS } from './models.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const stats = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/vehicles/stats.json'), 'utf8'));
const rows = [['vehicle', 'in game as', 'raw tris', 'LOD0', 'LOD1', 'LOD2', 'far', 'raw tex MB', 'atlas MB', 'kept']];
for (const m of MODELS) {
  const s = stats[m.id] || {};
  const kept = m.status === 'reject' ? `rejected: ${m.reason}` : 'kept';
  const r = m.status === 'reject' ? [m.rawTriangles ?? s.rawTriangles ?? '', '', '', '', '', '', ''] : [s.rawTriangles, s.lod0, s.lod1, s.lod2, s.far, s.rawTextureMB, s.gameTextureMB];
  rows.push([m.id, `${m.parody.make} ${m.parody.model}`, ...r, kept].map((x) => String(x ?? '')));
}
if (process.argv.includes('--md')) {
  console.log(`| ${rows[0].join(' | ')} |\n|${rows[0].map(() => '---').join('|')}|`);
  for (const r of rows.slice(1)) console.log(`| ${r.join(' | ')} |`);
} else for (const r of rows) console.log(r.map((c, i) => (i < 2 ? c.slice(0, 26).padEnd(26) : i === 9 ? c : c.padStart(8))).join(' '));
