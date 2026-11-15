// P2-106: one distance sheet per landmark from the landmark_distances scenario's shots (harness/reports/shots/
// p2106_<id>_<distance>_<light>.png): a row per distance, a column per light, into harness/reports/p2106/<id>.jpg.
//   node harness/bin/distancesheet.mjs [--shots <folder>] [--out <folder>]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const shots = path.resolve(opt('--shots', 'harness/reports/shots'));
const outDir = path.resolve(opt('--out', 'harness/reports/p2106'));
const LIGHTS = ['afternoon', 'golden', 'night'];
const byId = new Map();
for (const f of fs.readdirSync(shots)) {
  const m = /^p2106_(.+)_(\d+)_(afternoon|golden|night)\.png$/.exec(f);
  if (!m) continue;
  const [, id, d] = m;
  if (!byId.has(id)) byId.set(id, new Set());
  byId.get(id).add(Number(d));
}
fs.mkdirSync(outDir, { recursive: true });
const W = 530;
const H = 298;
const L = 22;
const label = (t, w) => Buffer.from(`<svg width="${w}" height="${L}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="16" fill="#eee" font-family="Helvetica" font-size="14">${t}</text></svg>`);
for (const [id, ds] of byId) {
  const dists = [...ds].sort((a, b) => a - b);
  const comps = [];
  dists.forEach((d, r) => {
    LIGHTS.forEach((light, c) => {
      const f = path.join(shots, `p2106_${id}_${d}_${light}.png`);
      const top = r * (H + L);
      comps.push({ input: label(`${id}  ${d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${d} m`}  ${light}`, W), left: c * W, top });
      if (fs.existsSync(f)) comps.push({ input: sharp(f).resize(W, H, { fit: 'cover' }), left: c * W, top: top + L });
    });
  });
  for (const cp of comps) if (cp.input instanceof sharp) cp.input = await cp.input.toBuffer();
  const out = path.join(outDir, `${id}.jpg`);
  await sharp({ create: { width: W * LIGHTS.length, height: dists.length * (H + L), channels: 3, background: '#000' } }).composite(comps).jpeg({ quality: 82 }).toFile(out);
  console.log(`distance sheet: ${path.relative(process.cwd(), out)}`);
}
