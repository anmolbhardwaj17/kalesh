#!/usr/bin/env node
// One ground model, before and after (P2-188). Builds the ground the bake had before (GEDTM30 smoothed over 60 m,
// comparison only) and the one ground rule (tools/bake/heights.ts oneGround, what the bake reads now) for a stage and
// measures both the way the map design does (tools/bake/groundnoise.ts; STAGE1_OVERVIEW.md "One ground model"):
// height change in 25 m and in 100 m and the bump height, landform removed, inside the stage outline and inside the
// old city outline. It also says how far the new ground stands from the old one and from the design's own grid
// (harness/design/map/base/frame_dem.json, when it is there), and draws both grounds side by side.
//
//   node tools/bake/report/groundnoise.mjs [pilot] [--out harness/reports/map]
//
// Writes <out>/ground_one_model.json and <out>/ground_before_after.png. Reads only pinned files; no network.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { projector } from '../../geo/projection.ts';
import { pointInRing } from '../geom.ts';
import { groundNoise, noisePoints, NOISE_REACH_M } from '../groundnoise.ts';
import { smoothedGround } from '../heights.ts';
import { outlineRing, readOutline } from '../layout/outline.ts';
import { blockFrame } from '../layout/placement.ts';
import { stagePlan } from '../layout/stages.ts';
import { boxMetres } from '../main.ts';
import { readGedtmFile, readStageGround } from '../sources/ground.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const stage = args[0] && !args[0].startsWith('--') ? args[0] : 'pilot';
const outDir = path.resolve(ROOT, arg('--out', 'harness/reports/map'));
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r2 = (v) => Math.round(v * 100) / 100;

const districts = readJson(path.join(ROOT, 'harness/data/districts.json'));
const plan = stagePlan(districts, stage, fs.readFileSync(path.join(ROOT, 'harness/data', districts.stages[stage].outline), 'utf8'));
const proj = projector(plan.origin);
const box = boxMetres(plan);
const offset = blockFrame(districts, plan.def.block).offset;
const ring = outlineRing(plan.outline.coords, plan.origin);

const after = await readStageGround(ROOT, path.join(ROOT, 'data', 'SOURCES.json'), plan, box, offset);
const gedFile = path.join(ROOT, plan.def.dataDir, 'gedtm30_window.json');
const ged = fs.existsSync(gedFile) ? readGedtmFile(gedFile) : null;
const before = ged ? smoothedGround(ged, proj, box) : null;

// measure points: inside the outline; "interior" keeps those whose every tap lies inside the stage box, where the
// old ground (made for the box only) is defined
const pts = noisePoints(ring);
const interior = pts.filter((p) => p.x - NOISE_REACH_M >= box.minX && p.x + NOISE_REACH_M <= box.maxX && p.z - NOISE_REACH_M >= box.minZ && p.z + NOISE_REACH_M <= box.maxZ);
const oldCity = districts.districts.find((d) => d.id === 'chandni_chowk' && typeof d.outline === 'string');
const oldRing = oldCity ? outlineRing(readOutline(fs.readFileSync(path.join(ROOT, 'harness/data', oldCity.outline), 'utf8'), oldCity.id).coords, plan.origin) : null;
const oldPts = oldRing ? interior.filter((p) => pointInRing(p, oldRing)) : [];
const measure = (m) => (m ? { outline: groundNoise((x, z) => m.at(x, z), pts), interior: groundNoise((x, z) => m.at(x, z), interior), oldCity: oldPts.length ? groundNoise((x, z) => m.at(x, z), oldPts) : null } : null);
const quant = (d) => { const s = d.slice().sort((a, b) => a - b); const q = (f) => s[Math.min(s.length - 1, Math.floor(s.length * f))]; return { n: s.length, median: r2(q(0.5)), p10: r2(q(0.1)), p90: r2(q(0.9)), min: r2(s[0]), max: r2(s[s.length - 1]), within2_5: r2(s.filter((v) => Math.abs(v) <= 2.5).length / s.length) }; };

const out = {
  _doc: 'One ground model, before and after (P2-188, tools/bake/report/groundnoise.mjs). Noise: RMS height change in 25 m and in 100 m and RMS bump height with the landform (a 200 m Gaussian) removed, metres. outline: every measure point inside the stage outline (what the bake checks); interior: the points whose every tap lies inside the stage box (the fair comparison with the old ground); oldCity: the interior points inside the Chandni Chowk district outline. Design numbers for the pilot: 0.16, 0.62, 0.99.',
  stage,
  after: { method: after.method, cols: after.cols, rows: after.rows, cell: after.cell, minM: r2(after.stats.min), maxM: r2(after.stats.max), leftOut: after.stats.dropped, noise: measure(after) },
  before: before ? { method: before.method, noise: measure(before) } : null,
};
if (before) out.afterMinusBefore = quant(interior.map((p) => after.at(p.x, p.z) - before.at(p.x, p.z)));

// the design's own grid (game layout kilometres from India Gate; inside the pilot the layout is the real place)
const frameFile = path.join(ROOT, 'harness/design/map/base/frame_dem.json');
if (fs.existsSync(frameFile)) {
  const F = readJson(frameFile);
  const IG = [28.612894, 77.229446];
  const KX = 97.74;
  const KY = 110.86;
  const frameAt = (x, z) => {
    const g = proj.toGeo(x, z);
    const fc = ((g.lon - IG[1]) * KX - F.x0) / F.step;
    const fr = (F.y0 - (g.lat - IG[0]) * KY) / F.step;
    const c = Math.floor(fc);
    const r = Math.floor(fr);
    if (c < 0 || r < 0 || c + 1 >= F.w || r + 1 >= F.h) return NaN;
    const tx = fc - c;
    const ty = fr - r;
    return F.v[r * F.w + c] * (1 - tx) * (1 - ty) + F.v[r * F.w + c + 1] * tx * (1 - ty) + F.v[(r + 1) * F.w + c] * (1 - tx) * ty + F.v[(r + 1) * F.w + c + 1] * tx * ty;
  };
  out.afterMinusDesignGrid = quant(pts.map((p) => after.at(p.x, p.z) - frameAt(p.x, p.z)).filter(Number.isFinite));
}

// the picture: both grounds over the stage box, 5 m a pixel, 1 m colour bands with light from the north-west
const PX = 5;
const W = Math.ceil((box.maxX - box.minX) / PX);
const H = Math.ceil((box.maxZ - box.minZ) / PX);
const lo = Math.floor(Math.min(after.stats.min, before ? before.stats.min : Infinity));
const hi = Math.ceil(Math.max(after.stats.max, before ? before.stats.max : -Infinity));
const RAMP = [[38, 84, 124], [70, 140, 120], [150, 180, 110], [214, 200, 130], [200, 150, 100], [160, 100, 80], [240, 240, 240]];
const colour = (h) => { const t = Math.max(0, Math.min(0.9999, (h - lo) / (hi - lo))) * (RAMP.length - 1); const i = Math.floor(t); const f = t - i; return RAMP[i].map((c, k) => c + (RAMP[i + 1][k] - c) * f); };
const panel = (m) => {
  const buf = Buffer.alloc(W * H * 3);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = box.minX + (i + 0.5) * PX;
      const z = box.minZ + (j + 0.5) * PX;
      const h = m.at(x, z);
      const gx = (m.at(x + 10, z) - m.at(x - 10, z)) / 20;
      const gz = (m.at(x, z + 10) - m.at(x, z - 10)) / 20;
      const shade = Math.max(0.55, Math.min(1.35, 1 + (gx + gz) * 6)); // lit from the north-west
      const band = Math.abs(h - Math.round(h)) < 0.06 ? 0.72 : 1; // a line every metre
      const edge = pointInRing({ x, z }, ring) ? 1 : 0.6;
      const c = colour(h);
      for (let k = 0; k < 3; k++) buf[(j * W + i) * 3 + k] = Math.max(0, Math.min(255, Math.round(c[k] * shade * band * edge)));
    }
  }
  return sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
};
const label = (text) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="64"><rect width="100%" height="100%" fill="#1c1c1c"/><text x="16" y="42" font-family="Helvetica, Arial, sans-serif" font-size="30" fill="#f2f2f2">${text}</text></svg>`)).png().toBuffer();
fs.mkdirSync(outDir, { recursive: true });
const nb = out.before?.noise.interior;
const na = out.after.noise.interior;
const parts = [];
if (before) {
  parts.push({ input: await label(`Before: GEDTM30, 60 m smoothing. ${nb.step25} m in 25 m, ${nb.step100} m in 100 m`), left: 0, top: 0 });
  parts.push({ input: await panel(before), left: 0, top: 64 });
}
const left = before ? W + 12 : 0;
parts.push({ input: await label(`After: one ground model. ${na.step25} m in 25 m, ${na.step100} m in 100 m`), left, top: 0 });
parts.push({ input: await panel(after), left, top: 64 });
const picture = path.join(outDir, 'ground_before_after.png');
await sharp({ create: { width: left + W, height: H + 64, channels: 3, background: '#1c1c1c' } }).composite(parts).png().toFile(picture);
out.picture = path.relative(ROOT, picture);
out.pictureNote = `1 m colour bands from ${lo} m (blue) to ${hi} m (white), light from the north-west, the stage outline bright, ${PX} m a pixel, north up`;
fs.writeFileSync(path.join(outDir, 'ground_one_model.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify({ after: out.after.noise, before: out.before?.noise, afterMinusBefore: out.afterMinusBefore, afterMinusDesignGrid: out.afterMinusDesignGrid, picture: out.picture }, null, 1));
