// ONE GROUND MODEL for the whole map frame (owner review, round 2).
// One source, one treatment, one resolution, inside and outside the built pilot:
//   1. Source: Copernicus GLO-30, tile N28 E077 (data/pilot/dem/glo30_N28_E077.tif, local only).
//   2. Bare earth, step 1: a morphological opening over 150 m (lowest value in a 5 x 5 window, then the highest
//      of those in the same window). It removes roofs and tree tops narrower than 150 m and keeps landforms.
//   3. One grid: 25 m cells in game coordinates (10 x 10 cells per 250 m streaming tile). The game position of
//      each cell is carried to its real position by a smooth warp (inverse distance weighting of the block
//      shifts), not by a rule that jumps at block edges. So there is no seam.
//   4. Bare earth, step 2, and the one smoothing, on that grid: a Gaussian of sigma 90 m, fitted four times,
//      each time leaving out cells that stand more than 3 m above the fit (big roofs the opening could not
//      remove: terminals, halls, stadiums). This is the idea of the bake's own GS2 filter (tools/bake/ground.ts).
//      Nothing shorter than about 250 m survives, the same in every part of the map.
//   5. One datum shift so the result sits at the level of the bake's present ground in the pilot.
// Flyovers, underpasses, the tunnel, bunds and bridge approaches are NOT in this ground. They are road
// structures that the elevation solve places on top of it.
// Also measures small-scale noise before and after. Writes base/frame_dem.json.
// Run: node harness/design/map/tools/extract_dem.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir, dataRoot } from './svg.mjs';
import { A, pos, BLOCKS, blockShift } from './world.mjs';
import { MAP_EDGE, DISTRICTS } from './design_geo.mjs';

const sharp = (await import('sharp')).default;
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const IG = [28.612894, 77.229446];
const KX = 97.74, KY = 110.86;
const C0 = 60, R0 = 960, W = 1200, H = 1120; // window in the 3600 x 3600 tile
const DXKM = KX / 3600, DYKM = KY / 3600; // cell size in km (about 27 m by 31 m)
async function readTile(file) {
  const { data, info } = await sharp(file, { limitInputPixels: false }).extract({ left: C0, top: R0, width: W, height: H }).raw({ depth: 'float' }).toBuffer({ resolveWithObject: true });
  const raw = new Float32Array(data.buffer, data.byteOffset, W * H * info.channels);
  const out = new Float32Array(W * H); for (let i = 0; i < W * H; i++) out[i] = raw[i * info.channels];
  return out;
}
const win = (a, fn, init) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let m = init; for (let dy = -2; dy <= 2; dy++) { const yy = Math.min(H - 1, Math.max(0, y + dy)); for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(W - 1, Math.max(0, x + dx)); m = fn(m, a[yy * W + xx]); } } o[y * W + x] = m; } return o; };
function gauss(a, sigmaKm) { // separable Gaussian, sigma in km, on the tile grid
  const pass = (src, horiz) => { const s = sigmaKm / (horiz ? DXKM : DYKM); const r = Math.ceil(s * 3); const k = []; let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * s * s)); k.push(v); sum += v; }
    const o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let acc = 0; for (let i = -r; i <= r; i++) { const xx = horiz ? Math.min(W - 1, Math.max(0, x + i)) : x, yy = horiz ? y : Math.min(H - 1, Math.max(0, y + i)); acc += src[yy * W + xx] * k[i + r]; } o[y * W + x] = acc / sum; }
    return o; };
  return pass(pass(a, true), false);
}
const sampler = (grid) => (x, y) => { // real km from India Gate -> metres, bilinear
  const fc = (x / KX + IG[1] - 77) * 3600 - C0, fr = (29 - (IG[0] + y / KY)) * 3600 - R0;
  const c = Math.max(0, Math.min(W - 2, Math.floor(fc))), r = Math.max(0, Math.min(H - 2, Math.floor(fr)));
  const tx = Math.max(0, Math.min(1, fc - c)), ty = Math.max(0, Math.min(1, fr - r));
  return grid[r * W + c] * (1 - tx) * (1 - ty) + grid[r * W + c + 1] * tx * (1 - ty) + grid[(r + 1) * W + c] * (1 - tx) * ty + grid[(r + 1) * W + c + 1] * tx * ty;
};
function inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }

// ---- the surfaces
const glo = await readTile(path.join(dataRoot, 'data/pilot/dem/glo30_N28_E077.tif'));
const opened = win(win(glo, Math.min, 1e9), Math.max, -1e9);
const SIGMA = 0.09;
// the bake's ground today, put on the same tile grid so the same measures apply: GEDTM30 window, raw and with its 60 m Gaussian
const d = base.dem; const gedRaw = new Float32Array(W * H).fill(NaN);
const gedAt = (x, y) => { const fc = (x - d.x0) / d.dx, fr = (y - d.y0) / d.dy; const c = Math.floor(fc), r = Math.floor(fr); if (c < 0 || r < 0 || c + 1 >= d.w || r + 1 >= d.h) return NaN; const tx = fc - c, ty = fr - r; const v = [d.v[r * d.w + c], d.v[r * d.w + c + 1], d.v[(r + 1) * d.w + c], d.v[(r + 1) * d.w + c + 1]]; if (v.some((q) => q == null)) return NaN; return v[0] * (1 - tx) * (1 - ty) + v[1] * tx * (1 - ty) + v[2] * (1 - tx) * ty + v[3] * tx * ty; };
// old outer ring treatment (round 1): lowest in 5 x 5, then two 5 x 5 box blurs
const box = (a) => { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += a[yy * W + xx]; n++; } o[y * W + x] = s / n; } return o; };
const oldRing = box(box(win(glo, Math.min, 1e9)));
const sOpened = sampler(opened), sOld = sampler(oldRing), sGlo = sampler(glo);
// ---- small-scale noise: the landform (a 200 m Gaussian of the same surface) is removed, then the RMS height change
// between two points 25 m and 100 m apart is taken, and the RMS bump height about the landform.
function gaussAt(f, x, y, sig) { const st = sig / 1.5; let s = 0, w = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const k = Math.exp(-((i * st) ** 2 + (j * st) ** 2) / (2 * sig * sig)); const v = f(x + i * st, y + j * st); if (Number.isFinite(v)) { s += v * k; w += k; } } return w ? s / w : NaN; }
function noise(f, pts) {
  const res = (x, y) => f(x, y) - gaussAt(f, x, y, 0.2);
  let s25 = 0, n25 = 0, s100 = 0, n100 = 0, sb = 0, nb = 0;
  for (const [x, y] of pts) { const r0 = res(x, y); if (!Number.isFinite(r0)) continue; sb += r0 * r0; nb++;
    for (const [dx, dy] of [[1, 0], [0, 1]]) { const a = res(x + dx * 0.025, y + dy * 0.025), b = res(x + dx * 0.1, y + dy * 0.1); if (Number.isFinite(a)) { s25 += (a - r0) ** 2; n25++; } if (Number.isFinite(b)) { s100 += (b - r0) ** 2; n100++; } } }
  return { step25: Math.sqrt(s25 / n25), step100: Math.sqrt(s100 / n100), bump: Math.sqrt(sb / nb), n: nb };
}
const bakeToday = (x, y) => gaussAt(gedAt, x, y, 0.06); // the bake's ground today: GEDTM30 with a 60 m Gaussian (tools/bake/heights.ts)
const inPts = [], outPts = [];
for (let y = -0.3; y < 5.5; y += 0.06) for (let x = -1.9; x < 2.4; x += 0.06) if (inside([x, y], base.outline) && Number.isFinite(gedAt(x - 0.5, y)) && Number.isFinite(gedAt(x + 0.5, y)) && Number.isFinite(gedAt(x, y - 0.5)) && Number.isFinite(gedAt(x, y + 0.5))) inPts.push([x, y]);

// ---- the smooth warp from game position to real position
const ctrl = [];
for (const p of base.outline) ctrl.push([p[0], p[1], 0, 0]);
for (let y = -0.25; y <= 5.5; y += 0.5) for (let x = -2; x <= 2.5; x += 0.5) if (inside([x, y], base.outline)) ctrl.push([x, y, 0, 0]);
for (const [x, y] of [[0, 6.1], [-1.2, 6.4], [1.2, 6.5], [-1.0, 0.03], [-1.9, 0.12], [-2.92, 0.16], [-0.28, -1.41], [-0.97, -2.15], [0.74, -1.87], [-2.45, -1.61], [1.5, -2.3], [2.07, -2.17], [2.35, -2.69], [2.5, 4.0], [2.6, 6.2], [2.7, 0.0], [2.9, -2.0]]) ctrl.push([x, y, 0, 0]);
for (const id of Object.keys(A)) { const a = A[id]; const g = pos(id, 'new'); const dx = a[0] - g[0], dy = a[1] - g[1]; if (Math.hypot(dx, dy) > 0.02) ctrl.push([g[0], g[1], dx, dy]); }
for (const id of Object.keys(BLOCKS)) { if (id === 'core') continue; const sft = blockShift(id, 'new'); const o = BLOCKS[id].origin; for (const [ox, oy] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) ctrl.push([o[0] + sft[0] + ox, o[1] + sft[1] + oy, -sft[0], -sft[1]]); }
export function gameToReal(p) { let sx = 0, sy = 0, sw = 0; for (const [cx, cy, dx, dy] of ctrl) { const dd = Math.hypot(p[0] - cx, p[1] - cy); const w = 1 / (dd * dd * dd + 0.002); sx += dx * w; sy += dy * w; sw += w; } return [p[0] + sx / sw, p[1] + sy / sw]; }

// ---- the game grid, 25 m: warp-sample the opened surface, then the one smoothing on the game grid
const G = { x0: -9.6, y0: 7.4, step: 0.025, w: 604, h: 628 };
const GW = G.w, GH = G.h;
const op = new Float32Array(GW * GH);
for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) { const q = gameToReal([G.x0 + c * G.step, G.y0 - r * G.step]); op[r * GW + c] = sOpened(q[0], q[1]); }
function gaussGrid(val, wt, sigCells) { // normalised Gaussian on the game grid with weights
  const r = Math.ceil(sigCells * 3); const k = []; for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigCells * sigCells)));
  const pass = (a, horiz) => { const o = new Float32Array(GW * GH); for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let acc = 0; for (let i = -r; i <= r; i++) { const xx = horiz ? Math.min(GW - 1, Math.max(0, x + i)) : x, yy = horiz ? y : Math.min(GH - 1, Math.max(0, y + i)); acc += a[yy * GW + xx] * k[i + r]; } o[y * GW + x] = acc; } return o; };
  const vw = new Float32Array(GW * GH); for (let i = 0; i < GW * GH; i++) vw[i] = val[i] * wt[i];
  const num = pass(pass(vw, true), false), den = pass(pass(wt, true), false);
  const o = new Float32Array(GW * GH); for (let i = 0; i < GW * GH; i++) o[i] = den[i] > 1e-6 ? num[i] / den[i] : val[i];
  return o;
}
const SIGC = SIGMA / G.step; let wt = new Float32Array(GW * GH).fill(1); let fit = gaussGrid(op, wt, SIGC); let dropped = 0;
for (let passN = 0; passN < 3; passN++) { dropped = 0; for (let i = 0; i < GW * GH; i++) { if (op[i] - fit[i] > 3) { wt[i] = 0; dropped++; } else wt[i] = 1; } fit = gaussGrid(op, wt, SIGC); }
const gridAt = (a) => (x, y) => { const fc = (x - G.x0) / G.step, fr = (G.y0 - y) / G.step; const c = Math.floor(fc), r = Math.floor(fr); if (c < 0 || r < 0 || c + 1 >= GW || r + 1 >= GH) return NaN; const tx = fc - c, ty = fr - r; return a[r * GW + c] * (1 - tx) * (1 - ty) + a[r * GW + c + 1] * tx * (1 - ty) + a[(r + 1) * GW + c] * (1 - tx) * ty + a[(r + 1) * GW + c + 1] * tx * ty; };
const sFit = gridAt(fit);
const diffs = []; for (let y = -0.4; y < 5.5; y += 0.09) for (let x = -2.0; x < 2.5; x += 0.09) { if (!inside([x, y], base.outline)) continue; const g = gedAt(x, y); if (Number.isFinite(g)) diffs.push(sFit(x, y) - g); }
diffs.sort((a, b) => a - b); const shift = diffs[Math.floor(diffs.length / 2)]; const spread = diffs[Math.floor(diffs.length * 0.9)] - diffs[Math.floor(diffs.length * 0.1)];
const v = new Array(GW * GH); let vmin = 1e9, vmax = -1e9;
for (let i = 0; i < GW * GH; i++) { const h = Math.round((fit[i] - shift) * 10) / 10; v[i] = h; if (h < vmin) vmin = h; if (h > vmax) vmax = h; }
const outGame = []; for (let y = -7.6; y < 6.8; y += 0.15) for (let x = -9.2; x < 4.7; x += 0.15) if (inside([x, y], MAP_EDGE) && !inside([x, y], base.outline)) { outGame.push([x, y]); outPts.push(gameToReal([x, y])); }
const r2 = (o) => Object.fromEntries(Object.entries(o).map(([k, q]) => [k, Math.round(q * 100) / 100]));
const N = {
  pilot_raw_today: r2(noise(gedAt, inPts)), pilot_bake_today: r2(noise(bakeToday, inPts)), outside_round1: r2(noise(sOld, outPts)),
  pilot_surface_model: r2(noise(sGlo, inPts)), unified_pilot: r2(noise(sFit, inPts)), unified_outside: r2(noise(sFit, outGame)),
};
const PD = DISTRICTS.find((x) => x.id === 'PD').poly; const pdPts = inPts.filter((q) => inside(q, PD)); const restPts = inPts.filter((q) => !inside(q, PD));
N.oldcity_raw_today = r2(noise(gedAt, pdPts)); N.oldcity_bake_today = r2(noise(bakeToday, pdPts)); N.restpilot_bake_today = r2(noise(bakeToday, restPts)); N.oldcity_unified = r2(noise(sFit, pdPts));
const stepAt = (x, y) => { const c = Math.round((x - G.x0) / G.step), r = Math.round((G.y0 - y) / G.step); return Math.max(Math.abs(v[r * GW + c] - v[r * GW + c + 1]), Math.abs(v[r * GW + c] - v[(r + 1) * GW + c])); };
let seam = 0, seamSum = 0, seamN = 0; for (let i = 0; i < base.outline.length; i++) { const a = base.outline[i], b = base.outline[(i + 1) % base.outline.length]; for (let t = 0; t <= 1; t += 0.02) { const st = stepAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); seam = Math.max(seam, st); seamSum += st; seamN++; } }
let maxStep = 0, maxAt = null, over = 0, cells = 0; for (let r = 0; r < GH - 1; r++) for (let c = 0; c < GW - 1; c++) { const p = [G.x0 + c * G.step, G.y0 - r * G.step]; if (!inside(p, MAP_EDGE)) continue; cells++; const st = Math.max(Math.abs(v[r * GW + c] - v[r * GW + c + 1]), Math.abs(v[r * GW + c] - v[(r + 1) * GW + c])); if (st > 1.5) over++; if (st > maxStep) { maxStep = st; maxAt = p; } }
// cross-check of the bare-earth filter against FABDEM (comparison only, never shipped)
let fab = null; try { const f = await readTile(path.join(dataRoot, 'data/pilot/dem/fabdem_N28E077.tif')); const fs2 = sampler(gauss(f, SIGMA)); const dd = []; for (const q of inPts) { const a = fs2(q[0], q[1]); if (Number.isFinite(a) && a > 100) dd.push(sFit(q[0], q[1]) - a); } dd.sort((a, b) => a - b); fab = { medianM: Math.round(dd[Math.floor(dd.length / 2)] * 10) / 10, spread80M: Math.round((dd[Math.floor(dd.length * 0.9)] - dd[Math.floor(dd.length * 0.1)]) * 10) / 10 }; } catch (e) { fab = { error: e.message }; }
const out = { _doc: 'ONE GROUND MODEL for the whole map frame, in game coordinates (recommended layout). Source: Copernicus GLO-30 tile N28 E077. Treatment, the same everywhere: opening over 150 m, Gaussian of sigma 90 m fitted four times leaving out cells more than 3 m above the fit, one datum shift to the level of the bake ground in the pilot. Grid 25 m (10 x 10 cells per 250 m tile), row 0 north, metres above the geoid. Game positions are carried to real positions by a smooth warp, so there is no seam. Structures (flyovers, underpasses, the tunnel, bunds, bridge approaches) are not in this ground. Made by tools/extract_dem.mjs.',
  source: 'Copernicus GLO-30 DEM, tile N28 E077', rule: { openingM: 150, sigmaM: 90, dropAboveM: 3, passes: 4, gridM: 25 }, shiftM: Math.round(shift * 10) / 10, spread80M: Math.round(spread * 10) / 10, noise: N, seamMaxStepM: Math.round(seam * 100) / 100, seamMeanStepM: Math.round((seamSum / seamN) * 100) / 100, maxStep25M: Math.round(maxStep * 100) / 100, maxStepAt: maxAt, cellsOver6pct: over, cells, droppedCells: dropped, fabdemCheck: fab, min: vmin, max: vmax, ...G, v };
fs.writeFileSync(path.join(mapDir, 'base/frame_dem.json'), JSON.stringify(out));
console.log(JSON.stringify({ shift: out.shiftM, spread: out.spread80M, noise: N, seam: out.seamMaxStepM, seamMean: out.seamMeanStepM, maxStep25: out.maxStep25M, maxAt, over, cells, dropped, fab, min: vmin, max: vmax }));
const hAt = (p) => { const c = Math.round((p[0] - G.x0) / G.step), r = Math.round((G.y0 - p[1]) / G.step); return v[r * G.w + c]; };
for (const [n, p] of Object.entries({ cp: [-0.95, 2.05], ito: [1.14, 1.7], jama: [0.39, 4.19], chowk: [-0.1, 4.82], redfort: [1.2, 4.6], paharganj: [-1.6, 3.3], idgah: [-2.05, 4.9], indiagate: [0, -0.1], vijay: [-1.9, 0.1], raisina: [-2.85, 0.2], floodplain: [2.3, 3.5], bund: [1.95, 3.1], crest: [-3.85, 0.6], ridgeN: [-2.9, 2.75], ridgeS: [-4.3, -1.2], dk: [-4.72, -1.67], aiims: [-1.48, -3.94], hkv: [-2.43, -4.62], qutub: [-2.59, -5.91], lalkot: [-4.0, -5.2], mg: [-4.3, -6.45], t3: [-7.43, -3.36], hub: [-6.77, -6.44], laxmi: [3.6, 1.6], mah: [-5.31, -3.39] })) console.log(n, hAt(p));
