// Builds a ground height grid for the whole map frame, in game coordinates (recommended layout),
// from the Copernicus GLO-30 tile on disk (data/pilot/dem/glo30_N28_E077.tif, local only).
// GLO-30 is a surface model: roofs and tree tops lift it. So: a 5 x 5 minimum filter (about 150 m)
// finds street level, a blur smooths it, and the result is shifted to match the bake's own ground
// model (GEDTM30) inside the pilot. Writes base/frame_dem.json. Run: node tools/extract_dem.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir, root } from './svg.mjs';
import { rule } from './world.mjs';

const sharp = (await import('sharp')).default;
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const IG = [28.612894, 77.229446];
const tif = path.join(root, 'data/pilot/dem/glo30_N28_E077.tif');
const C0 = 150, R0 = 1040, W = 1000, H = 960; // window in the 3600 x 3600 tile (lon 77.04 to 77.32, lat 28.44 to 28.71)
const { data, info } = await sharp(tif, { limitInputPixels: false }).extract({ left: C0, top: R0, width: W, height: H }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
const raw = new Float32Array(data.buffer, data.byteOffset, W * H * info.channels);
const src = new Float32Array(W * H); for (let i = 0; i < W * H; i++) src[i] = raw[i * info.channels];
// minimum filter 5 x 5, then box blur 5 x 5 twice
const mn = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = 1e9; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)); const v = src[yy * W + xx]; if (v < m) m = v; } mn[y * W + x] = m; }
const blur = (a) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += a[yy * W + xx]; n++; } o[y * W + x] = s / n; } return o; };
const ground = blur(blur(mn));
const sampleReal = (x, y) => { // real km from India Gate -> metres
  const lon = IG[1] + x / 97.74, lat = IG[0] + y / 110.86;
  const fc = (lon - 77) * 3600 - C0, fr = (29 - lat) * 3600 - R0;
  const c = Math.max(0, Math.min(W - 2, Math.floor(fc))), r = Math.max(0, Math.min(H - 2, Math.floor(fr)));
  const tx = Math.max(0, Math.min(1, fc - c)), ty = Math.max(0, Math.min(1, fr - r));
  return ground[r * W + c] * (1 - tx) * (1 - ty) + ground[r * W + c + 1] * tx * (1 - ty) + ground[(r + 1) * W + c] * (1 - tx) * ty + ground[(r + 1) * W + c + 1] * tx * ty;
};
// bias against the bake's ground model inside the pilot
const d = base.dem; const diffs = [];
for (let r = 4; r < d.h - 4; r += 3) for (let c = 4; c < d.w - 4; c += 3) { const v = d.v[r * d.w + c]; if (v == null) continue; const x = d.x0 + c * d.dx, y = d.y0 + r * d.dy; diffs.push(sampleReal(x, y) - v); }
diffs.sort((a, b) => a - b);
const bias = diffs[Math.floor(diffs.length / 2)];
const spread = diffs[Math.floor(diffs.length * 0.9)] - diffs[Math.floor(diffs.length * 0.1)];
// game -> real (inverse of the recommended layout)
function inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
export function gameToReal(p) {
  const [x, y] = p; const dd = Math.hypot(x, y);
  if (inside(p, base.outline) || (y >= -0.6 && x >= -2.2 && x <= 3.0) || dd <= 3.05) return p;
  if (x < -2.2 && y > -1.0 && x > -4.4) return [x - 0.57, y - 0.1]; // the Ridge block shift
  const real = dd <= 5.5 ? 3 + (dd - 3) / 0.5 : 8 + (dd - 5.5) / 0.35;
  return [(x * real) / dd, (y * real) / dd];
}
const G = { x0: -9.6, y0: 7.4, step: 0.03, w: 500, h: 520 };
const v = new Array(G.w * G.h);
for (let r = 0; r < G.h; r++) for (let c = 0; c < G.w; c++) { const p = [G.x0 + c * G.step, G.y0 - r * G.step]; const q = gameToReal(p); v[r * G.w + c] = Math.round((sampleReal(q[0], q[1]) - bias) * 2) / 2; }
const out = { _doc: 'Ground height in metres for the whole map frame in game coordinates (recommended layout). Source: Copernicus GLO-30 (tile N28 E077), minimum filtered and smoothed to street level, shifted by the median difference to the bake ground model (GEDTM30) inside the pilot. Row 0 is north. Made by tools/extract_dem.mjs.', source: 'Copernicus GLO-30 DEM, tile N28 E077 (data/pilot/dem/glo30_N28_E077.tif)', biasM: Math.round(bias * 10) / 10, spread80M: Math.round(spread * 10) / 10, ...G, v };
fs.writeFileSync(path.join(mapDir, 'base/frame_dem.json'), JSON.stringify(out));
const hAt = (p) => { const c = Math.round((p[0] - G.x0) / G.step), r = Math.round((G.y0 - p[1]) / G.step); return v[r * G.w + c]; };
console.log('bias', out.biasM, 'spread 10 to 90 percent', out.spread80M, 'min', v.reduce((a, b) => Math.min(a, b), 1e9), 'max', v.reduce((a, b) => Math.max(a, b), -1e9));
for (const [n, p] of Object.entries({ cp: [-0.95, 2.05], ito: [1.14, 1.7], jama: [0.3, 4.32], raisina: [-2.6, 0.3], ridgeCrest: [-3.8, 0.6], malcha: [-3.59, -0.32], statue: [-2.4, 3.35], dk: [-4.72, -1.67], aiims: [-1.48, -3.94], hkv: [-2.43, -4.62], qutub: [-2.59, -5.91], sanjay: [-3.9, -5.4], t3: [-7.43, -3.36], hub: [-6.77, -6.44], laxmi: [3.75, 1.88], bela: [3.2, 2.5], khan: [-0.28, -1.41], niz: [1.5, -2.4], mah: [-5.31, -3.39], wed: [-4.09, -6.24], border: [-6.02, -5.49], kg: [0, 6.1], sarojini: [-2.56, -3.12], jln: [0.43, -3.14] })) console.log(n, hAt(p));
