#!/usr/bin/env node
// Eye view of a place from the tile meshes (P2-231): a camera at a point looking at a target, every drawn triangle
// of the tiles round it rastered with a depth buffer, back faces left out as the game leaves them out. Where a wall is
// missing between a lowered road and the ground, the picture shows the sky colour through the gap: the see-through
// seam the owner sees in the game. It needs no game window and no heavy lock, and it reads any tile folder, so the
// same pose can be drawn on the tiles before a fix and after it.
//
//   node tools/bake/report/eyeview.mjs <x> <y> <z> <tx> <ty> <tz> <out.png> [--tiles game/world/tiles] [--fov 62] [--size 960x540] [--far 180] [--title text] [--edges]
//
// World metres (x east, y up, z south). Colours by material, a plain sun, a light haze with distance. Not the game's
// look: shapes and gaps only.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { decodeContent } from '../tile/codec.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const [cx, cy, cz, tx, ty, tz] = args.slice(0, 6).map(Number);
const out = args[6];
if (![cx, cy, cz, tx, ty, tz].every(Number.isFinite) || !out) {
  console.log('usage: node tools/bake/report/eyeview.mjs <x> <y> <z> <tx> <ty> <tz> <out.png> [--tiles <folder>] [--fov 62] [--size 960x540] [--far 180] [--title text]');
  process.exit(1);
}
const dir = path.resolve(ROOT, opt('--tiles', 'game/world/tiles'));
const fov = (Number(opt('--fov', 62)) * Math.PI) / 180;
const [W, H] = opt('--size', '960x540').split('x').map(Number);
const FAR = Number(opt('--far', 180));
const NEAR = 0.15;
const TILE = 250;
const COL = {
  ground: [112, 138, 92], lawn: [104, 150, 82], plot: [150, 140, 118], bed: [120, 104, 76], water: [70, 110, 150], forecourt: [168, 160, 140], walkway: [176, 166, 146], pad: [160, 150, 132],
  road: [86, 86, 94], gore: [98, 98, 104], marking: [236, 236, 228], median: [170, 162, 128], planter: [110, 140, 90], footpath: [186, 172, 150], kerb: [210, 206, 196],
  wall: [150, 104, 76], parapet: [222, 128, 60], retaining: [166, 112, 66], barrier: [220, 80, 70], fascia: [140, 140, 150], underside: [70, 70, 78], ceiling: [96, 96, 104], abutment: [150, 132, 110],
  pier: [150, 150, 156], railbed: [128, 96, 150], platform: [170, 150, 170], building: [196, 178, 160], landmark: [200, 170, 120], fob: [120, 150, 170],
};
const SKY = [150, 196, 236];
// the camera frame
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const C = [cx, cy, cz];
const F = norm(sub([tx, ty, tz], C));
const R = norm(cross(F, [0, 1, 0]));
const U = cross(R, F);
const focal = H / 2 / Math.tan(fov / 2);
const SUN = norm([0.45, 0.8, 0.35]);
const rgb = new Uint8Array(W * H * 3);
const depth = new Float32Array(W * H).fill(Infinity);
for (let i = 0; i < W * H; i++) { rgb[i * 3] = SKY[0]; rgb[i * 3 + 1] = SKY[1]; rgb[i * 3 + 2] = SKY[2]; }
let drawn = 0;
/** One triangle in camera space (x right, y up, z forward), already in front of the near plane. */
function raster(a, b, c, col) {
  const P = [a, b, c].map((p) => [W / 2 + (p[0] / p[2]) * focal, H / 2 - (p[1] / p[2]) * focal, 1 / p[2]]);
  const minX = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
  const minY = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
  if (maxX < minX || maxY < minY) return;
  const d = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]);
  if (Math.abs(d) < 1e-9) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const l1 = ((P[1][1] - P[2][1]) * (px - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / d;
      const l2 = ((P[2][1] - P[0][1]) * (px - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      const z = 1 / (l1 * P[0][2] + l2 * P[1][2] + l3 * P[2][2]);
      const k = y * W + x;
      if (z >= depth[k]) continue;
      depth[k] = z;
      const haze = Math.min(0.55, z / (FAR * 1.6));
      rgb[k * 3] = col[0] * (1 - haze) + SKY[0] * haze;
      rgb[k * 3 + 1] = col[1] * (1 - haze) + SKY[1] * haze;
      rgb[k * 3 + 2] = col[2] * (1 - haze) + SKY[2] * haze;
    }
  }
  drawn++;
}
/** Clips a camera-space triangle at the near plane and rasters what is left. */
function clipDraw(tri, col) {
  const inside = tri.filter((p) => p[2] >= NEAR);
  if (!inside.length) return;
  if (inside.length === 3) return raster(tri[0], tri[1], tri[2], col);
  const poly = [];
  for (let i = 0; i < 3; i++) {
    const p = tri[i];
    const q = tri[(i + 1) % 3];
    if (p[2] >= NEAR) poly.push(p);
    if (p[2] >= NEAR !== q[2] >= NEAR) {
      const t = (NEAR - p[2]) / (q[2] - p[2]);
      poly.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR]);
    }
  }
  for (let i = 1; i + 1 < poly.length; i++) raster(poly[0], poly[i], poly[i + 1], col);
}
let tiles = 0;
for (let gx = Math.floor((cx - FAR) / TILE); gx <= Math.floor((cx + FAR) / TILE); gx++) {
  for (let gz = Math.floor((cz - FAR) / TILE); gz <= Math.floor((cz + FAR) / TILE); gz++) {
    const file = path.join(dir, `${gx}_${gz}.ktl`);
    if (!fs.existsSync(file)) continue;
    tiles++;
    const t = decodeContent(new Uint8Array(fs.readFileSync(file)));
    const o = t.origin;
    for (const m of t.meshes) {
      const base = COL[m.material] ?? [200, 60, 200];
      for (let k = 0; k + 2 < m.idx.length; k += 3) {
        const w = [];
        for (let j = 0; j < 3; j++) { const i = m.idx[k + j] * 3; w.push([m.pos[i] + o[0], m.pos[i + 1] + o[1], m.pos[i + 2] + o[2]]); }
        if (Math.hypot(w[0][0] - cx, w[0][2] - cz) > FAR + 60) continue;
        // the front of a face: clockwise seen from its front, the normal is -(b - a) x (c - a) (tile/checks.ts)
        const n = cross(sub(w[1], w[0]), sub(w[2], w[0])).map((v) => -v);
        if (dot(n, sub(C, w[0])) <= 0) continue;
        const nn = norm(n);
        const light = 0.5 + 0.5 * Math.max(0, dot(nn, SUN));
        const cam = w.map((p) => { const q = sub(p, C); return [dot(q, R), dot(q, U), dot(q, F)]; });
        clipDraw(cam, [base[0] * light, base[1] * light, base[2] * light]);
      }
    }
  }
}
// the edge layer of the grey world (edges.json beside the tiles: frame/edges.ts) with --edges: its strips (backdrop
// mouths, U-turn lines, water) and its boxes (barriers, posts, booths, walls), both sides drawn
if (args.includes('--edges') && fs.existsSync(path.join(dir, 'edges.json'))) {
  const e = JSON.parse(fs.readFileSync(path.join(dir, 'edges.json'), 'utf8'));
  const SCOL = { backdrop: [104, 104, 112], uturn: [236, 236, 228], water: [70, 110, 150] };
  const BCOL = { gate: [196, 150, 60], grille: [120, 120, 130], boom: [220, 200, 60], bar: [220, 60, 60], booth: [200, 190, 170], barricade: [230, 120, 40], wall: [150, 104, 76], fence: [120, 130, 120], rail: [90, 92, 96], post: [50, 50, 54], pillar: [154, 150, 143], marker: [184, 184, 180] };
  const draw = (w, col) => {
    const n = norm(cross(sub(w[1], w[0]), sub(w[2], w[0])));
    const light = 0.5 + 0.5 * Math.abs(dot(n, SUN));
    const cam = w.map((p) => { const q = sub(p, C); return [dot(q, R), dot(q, U), dot(q, F)]; });
    clipDraw(cam, [col[0] * light, col[1] * light, col[2] * light]);
  };
  for (const st of e.strips) {
    const col = SCOL[e.stripMats[st.mat]] ?? [200, 60, 200];
    const P = st.pts;
    if (Math.hypot(P[0] - cx, P[2] - cz) > FAR + 400) continue;
    const n = P.length / 3;
    const side = (k) => {
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
      const ux = P[b * 3] - P[a * 3], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const l = Math.hypot(ux, uz) || 1;
      const w = (st.ws ? st.ws[k] : st.w) / 2;
      return [(-uz / l) * w, (ux / l) * w];
    };
    for (let k = 0; k + 1 < n; k++) {
      const [ax, az] = side(k);
      const [bx, bz] = side(k + 1);
      const p0 = [P[k * 3] + ax, P[k * 3 + 1], P[k * 3 + 2] + az], p1 = [P[k * 3] - ax, P[k * 3 + 1], P[k * 3 + 2] - az];
      const q0 = [P[k * 3 + 3] + bx, P[k * 3 + 4], P[k * 3 + 5] + bz], q1 = [P[k * 3 + 3] - bx, P[k * 3 + 4], P[k * 3 + 5] - bz];
      for (const t of [[p0, p1, q1], [p0, q1, q0]]) { draw(t, col); draw([t[0], t[2], t[1]], col); }
    }
  }
  for (const b of e.boxes) {
    const [x, y, z, yaw, w, h, d, mi] = b;
    if (Math.hypot(x - cx, z - cz) > FAR) continue;
    const col = BCOL[e.mats[mi]] ?? [200, 60, 200];
    const ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const corner = (sx, sy, sz) => [x + ux * (sx * w) / 2 - uz * (sz * d) / 2, y + (sy > 0 ? h : 0), z + uz * (sx * w) / 2 + ux * (sz * d) / 2];
    const faces = [[[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]];
    for (const f of faces) {
      const q = f.map((c) => corner(...c));
      for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) { draw(t, col); draw([t[0], t[2], t[1]], col); }
    }
  }
}
const title = opt('--title', '');
const index = fs.existsSync(path.join(dir, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : {};
const label = `${title ? title + ' | ' : ''}bake ${index.bakeHash ?? '?'} | eye ${cx}, ${cy}, ${cz} to ${tx}, ${ty}, ${tz}`.replace(/[<&>]/g, '');
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect x="0" y="0" width="${W}" height="22" fill="rgba(0,0,0,0.55)"/><text x="8" y="16" font-family="monospace" font-size="13" fill="#fff">${label}</text></svg>`);
fs.mkdirSync(path.dirname(path.resolve(ROOT, out)), { recursive: true });
await sharp(Buffer.from(rgb.buffer), { raw: { width: W, height: H, channels: 3 } }).composite([{ input: svg, left: 0, top: 0 }]).png().toFile(path.resolve(ROOT, out));
console.log(`${out}: ${drawn} faces of ${tiles} tiles`);
