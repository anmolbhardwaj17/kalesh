#!/usr/bin/env node
// P2-162: draws the stand-on plan that harness/verify/scripts/people_survey.js logs (people('survey')) as a PNG, with a
// 10 m grid labelled in game km, and optionally a people zone's paths, stands and spots over it. The plan is what the
// paths of game/data/people/zones.json are drawn from and checked against.
//   node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/people_survey.js > survey.txt
//   node tools/people/survey_map.mjs survey.txt out.png [--zone pd01] [--scale 4]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [src, out, ...rest] = process.argv.slice(2);
if (!src || !out) { console.log('usage: survey_map.mjs <survey log> <out.png> [--zone <id>] [--scale n]'); process.exit(2); }
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : d; };
const scale = Number(opt('scale', 4));
const zoneId = opt('zone', '');
const strips = fs.readFileSync(src, 'utf8').split('\n').filter((l) => l.includes('SURVEY {')).map((l) => JSON.parse(l.slice(l.indexOf('SURVEY ') + 7)));
if (!strips.length) { console.log('no SURVEY lines in the log'); process.exit(1); }
strips.sort((a, b) => a.z0 - b.z0);
const step = strips[0].step;
const x0 = strips[0].x0;
const z0 = strips[0].z0;
const rows = strips.flatMap((s) => s.rows);
const W = rows[0].length;
const H = rows.length;
const COL = { f: [200, 200, 205], r: [70, 70, 76], k: [150, 150, 150], g: [150, 170, 110], p: [196, 170, 130], c: [214, 150, 120], o: [208, 196, 180], a: [190, 190, 170], d: [180, 180, 190], B: [120, 90, 70], m: [130, 150, 100], '.': [225, 225, 225], '#': [40, 30, 30], T: [200, 60, 200], L: [30, 30, 120], w: [230, 120, 60], '?': [0, 0, 0] };
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/world/tiles/index.json'), 'utf8'));
const off = index.offset;
const kmX = (x) => (x - off[0]) / 1000;
const kmY = (z) => -(z - off[1]) / 1000;
const buf = Buffer.alloc(W * H * 3);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = COL[rows[j][i]] || [255, 0, 0]; buf.set(c, (j * W + i) * 3); }
const px = (x) => ((x - x0) / step) * scale;
const pz = (z) => ((z - z0) / step) * scale;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" font-family="Helvetica" font-size="11">`;
for (let gx = Math.ceil(kmX(x0) * 100) / 100; gx <= kmX(x0 + W * step); gx += 0.01) {
  const X = px(gx * 1000 + off[0]);
  svg += `<line x1="${X}" y1="0" x2="${X}" y2="${H * scale}" stroke="#fff" stroke-opacity="0.25"/><text x="${X + 2}" y="11" fill="#fff" stroke="#000" stroke-width="0.4">${gx.toFixed(2)}</text>`;
}
for (let gy = Math.floor(kmY(z0) * 100) / 100; gy >= kmY(z0 + H * step); gy -= 0.01) {
  const Z = pz(-(gy * 1000) + off[1]);
  svg += `<line x1="0" y1="${Z}" x2="${W * scale}" y2="${Z}" stroke="#fff" stroke-opacity="0.25"/><text x="2" y="${Z - 2}" fill="#fff" stroke="#000" stroke-width="0.4">${gy.toFixed(2)}</text>`;
}
if (zoneId) {
  const zone = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/zones.json'), 'utf8')).zones[zoneId];
  const P = ([x, y]) => `${px(x * 1000 + off[0])},${pz(-(y * 1000) + off[1])}`;
  for (const p of zone.paths || []) {
    svg += `<polyline points="${p.pts_km.map(P).join(' ')}" fill="none" stroke="#00e5ff" stroke-opacity="0.35" stroke-width="${(p.half * 2 / step) * scale}"/>`;
    svg += `<polyline points="${p.pts_km.map(P).join(' ')}" fill="none" stroke="#005f6b" stroke-width="1.5"/><text x="${P(p.pts_km[0]).split(',')[0]}" y="${Number(P(p.pts_km[0]).split(',')[1]) - 4}" fill="#003">${p.id}</text>`;
  }
  for (const s of zone.stands || []) {
    const pts = s.ring_km || s.line_km;
    svg += `<poly${s.ring_km ? 'gon' : 'line'} points="${pts.map(P).join(' ')}" fill="${s.ring_km ? '#ffd400' : 'none'}" fill-opacity="0.25" stroke="#b38600" stroke-width="1.5"/><text x="${P(pts[0]).split(',')[0]}" y="${Number(P(pts[0]).split(',')[1]) - 3}" fill="#640">${s.id}</text>`;
  }
  for (const s of zone.spots || []) svg += `<circle cx="${P(s.at_km).split(',')[0]}" cy="${P(s.at_km).split(',')[1]}" r="4" fill="#ff3d00"/>`;
}
svg += '</svg>';
await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).resize(W * scale, H * scale, { kernel: 'nearest' }).composite([{ input: Buffer.from(svg) }]).png().toFile(out);
console.log(`${out}: ${W} x ${H} cells of ${step} m, x ${kmX(x0).toFixed(3)} to ${kmX(x0 + W * step).toFixed(3)} km, y ${kmY(z0 + H * step).toFixed(3)} to ${kmY(z0).toFixed(3)} km`);
