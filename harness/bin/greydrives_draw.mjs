#!/usr/bin/env node
// Pictures of the timed drives of the grey test (P2-194), under harness/reports/map/:
//   P2-194_drives_map.png         every drive route on the frame lane graph, coloured by its driven time against the
//                                 road map (green within 10 percent, amber 10 to 25, red over 25, grey not driven)
//   P2-194_<site>_before_after.png a fixed site (a mission leg): left the road map's line (drive_lines.json, the before: what the
//                                 design measured on final_network.json), right the route the scripted driver drove
// Reads harness/reports/greytest/drives.json (node harness/bin/greydrives.mjs) and the fixtures of
// harness/data/fixtures/grey_drives/. North is up, east right (world -Z up, +X right).
//   node harness/bin/greydrives_draw.mjs [--site M01_leg2]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIX = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_drives');
const OUT = path.join(ROOT, 'harness', 'reports', 'map');
const REPORT = path.join(ROOT, 'harness', 'reports', 'greytest', 'drives.json');
const args = process.argv.slice(2);
const site = args.includes('--site') ? args[args.indexOf('--site') + 1] : 'M01_leg2';
const LINES = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'drive_lines.json'), 'utf8')).legs;
const rep = fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, 'utf8')) : { drives: [] };
const byId = new Map(rep.drives.map((d) => [d.id, d]));
const drives = [];
let offset = [0, 0];
for (const g of ['core', 'trips_car', 'trips_auto', 'loops', 'legs']) {
  const f = path.join(FIX, `${g}.json`);
  if (!fs.existsSync(f)) continue;
  const F = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const d of F.drives) if (d.points) drives.push(d);
}
// the offset of the frame (world metres of India Gate): read from the tile index
const idx = path.join(ROOT, 'game', 'world', 'tiles_frame', 'index.json');
if (fs.existsSync(idx)) offset = JSON.parse(fs.readFileSync(idx, 'utf8')).offset;
const colour = (id) => {
  const r = byId.get(id);
  if (!r || !r.driven || !r.roadMap || !r.roadMap.min) return '#8a8a8a';
  const p = Math.abs(r.diff.pct);
  return p <= 10 ? '#1f9d55' : p <= 25 ? '#e0a100' : '#d0342c';
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function frame(pointsLists, W, H, pad = 30) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const pts of pointsLists) for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
  const k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (z1 - z0 || 1));
  return { k, map: (q) => [pad + (q[0] - x0) * k, pad + (q[1] - z0) * k], x0, z0 };
}
const poly = (pts, map, stroke, w, op = 1) => `<polyline fill="none" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${op}" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((q) => map(q).map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`;
const scaleBar = (k, x, y) => { const m = k > 0.5 ? 200 : k > 0.1 ? 1000 : 5000; return `<line x1="${x}" y1="${y}" x2="${x + m * k}" y2="${y}" stroke="#222" stroke-width="3"/><text x="${x}" y="${y - 6}" font-size="13" font-family="Helvetica">${m >= 1000 ? m / 1000 + ' km' : m + ' m'}</text>`; };

// ---- the whole map
{
  const W = 1600;
  const H = 1600;
  const lists = drives.map((d) => d.points.map((q) => [q[0], q[2]]));
  const { k, map } = frame(lists, W, H);
  const body = drives.map((d, i) => poly(lists[i], map, colour(d.id), 2.2, 0.75)).join('');
  const n = { g: 0, a: 0, r: 0, x: 0 };
  for (const d of drives) { const c = colour(d.id); if (c === '#1f9d55') n.g++; else if (c === '#e0a100') n.a++; else if (c === '#d0342c') n.r++; else n.x++; }
  const key = `<g font-family="Helvetica" font-size="15"><rect x="20" y="20" width="560" height="92" fill="#fff" fill-opacity="0.9"/><text x="30" y="42" font-size="17" font-weight="bold">P2-194 timed drives: ${drives.length} routes on the frame lane graph (north up)</text>
<text x="30" y="64" fill="#1f9d55">within 10% of the road map: ${n.g}</text><text x="250" y="64" fill="#e0a100">10 to 25%: ${n.a}</text><text x="30" y="86" fill="#d0342c">over 25%: ${n.r}</text><text x="250" y="86" fill="#8a8a8a">not driven or no road map number: ${n.x}</text>${scaleBar(k, 30, 104)}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#f4f2ec"/>${body}${key}</svg>`;
  fs.mkdirSync(OUT, { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, 'P2-194_drives_map.png'));
}
// ---- the fixed site, before and after
{
  const d = drives.find((x) => x.id === site);
  if (!d) throw new Error(`no drive ${site}`);
  const line = LINES[`${d.mission}.${d.leg}`];
  if (!line) throw new Error(`${site}: no road map line in drive_lines.json (a mission leg has one)`);
  const before = line.map((q) => [q[0] * 1000 + offset[0], -q[1] * 1000 + offset[1]]);
  const after = d.points.map((q) => [q[0], q[2]]);
  const W = 800;
  const H = 800;
  const { k, map } = frame([before, after], W, H, 40);
  const r = byId.get(site);
  const panel = (pts, title, sub, stroke) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#f4f2ec"/>${poly(after, map, '#cfcac0', 7)}${poly(before, map, '#cfcac0', 7)}${poly(pts, map, stroke, 3.5)}<circle cx="${map(pts[0])[0]}" cy="${map(pts[0])[1]}" r="7" fill="#222"/><g font-family="Helvetica"><rect x="10" y="10" width="${W - 20}" height="58" fill="#fff" fill-opacity="0.9"/><text x="20" y="34" font-size="18" font-weight="bold">${esc(title)}</text><text x="20" y="56" font-size="14">${esc(sub)}</text>${scaleBar(k, 20, H - 20)}</g></svg>`;
  const rm = d.roadMap || {};
  const left = panel(before, `Before: ${d.label}, the road map`, `final_network.json, drive_times.json: ${rm.km} km, ${rm.min} min (design ${d.design && d.design.text ? d.design.text : d.design ? d.design.km + ' km' : '-'})`, '#2a5bd7');
  const right = panel(after, `After: the route the scripted driver drove`, `frame lane graph: ${d.laneGraph.km} km, ${d.laneGraph.min} min at the design speeds; driven ${r && r.driven ? r.driven.min + ' min' : 'not yet'}`, '#d0342c');
  const a = await sharp(Buffer.from(left)).png().toBuffer();
  const b = await sharp(Buffer.from(right)).png().toBuffer();
  await sharp({ create: { width: W * 2, height: H, channels: 3, background: '#ffffff' } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: W, top: 0 }]).png().toFile(path.join(OUT, `P2-194_${site}_before_after.png`));
}
console.log(`harness/reports/map/P2-194_drives_map.png, harness/reports/map/P2-194_${site}_before_after.png`);
