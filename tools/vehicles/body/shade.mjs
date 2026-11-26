#!/usr/bin/env node
// The headless shade view of a body pack (P2-455): casts a ray a pixel from a car bay camera (eye and target in the
// car's frame, as bichhoo_finish.js poses them) into one level of a pack and writes a plain shaded PNG (one sun, a sky
// fill, the class colours) and counts what the game would draw as a fault up close:
//   specks: small dark islands inside paint (a dark under-layer or a back face through the skin: a black tick, P2-460)
//   painted back: the first surface a pixel meets is the back of a painted body face (not glass, not the cabin; magenta
//         in the PNG). vehicle_p draws a back face near black within 15 m: on a light panel these are the black
//         slivers and specks of an imported pack (a panel's inner face in front of the skin after the cut). The back of
//         a dark trim (green in the PNG) is dark either way and only counted in `back`.
// No Godot, a few seconds a view, so a pack change is checked before a game build.
//   node tools/vehicles/body/shade.mjs <pack id|file.glb> [--view close_shut] [--level 0] [--w 800] [--out dir] [--smooth] [--json]
//   node tools/vehicles/body/shade.mjs <pack id> --holes [--level 1] [--view bay_front34,...]   see-through gaps of a level
// Views: the close views of bichhoo_finish.js (eye, target, vertical fov). The car frame's origin is the car's mass
// centre over the ground (chassis_fit.gd), so the pack is shifted by the axle-to-centre distance of its build sheet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { buildGrid, firstHit, faceNormal } from './rays.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const VIEWS = {
  close_front34: [[-2.3, 1.5, -3.6], [-0.4, 0.8, -1.4], 40],
  close_front: [[0.35, 1.1, -4.6], [0.0, 0.85, -2.1], 40],
  close_side: [[-2.9, 1.25, 0.9], [-0.9, 1.1, 1.0], 40],
  close_rear: [[-0.35, 1.25, 4.8], [0.0, 1.05, 2.3], 40],
  close_shut: [[-2.15, 1.05, -0.15], [-0.95, 0.85, -0.05], 45],
  close_bumper: [[-1.5, 0.95, -3.35], [-0.55, 0.62, -2.35], 45],
  close_cabin: [[-2.45, 1.5, 0.75], [-0.85, 1.25, 0.95], 45],
  // the right side's shut lines and the front wing (P2-455)
  close_shut_r: [[2.15, 1.05, -0.15], [0.95, 0.85, -0.05], 45],
  close_rear34: [[-2.0, 1.3, 3.6], [-0.4, 0.9, 1.9], 45],
  // the bay's own views at 6 to 7 m (carbay_scene.gd VIEWS), where a traffic level draws (P2-460 holes)
  bay_front34: [[-4.4, 1.7, -4.6], [0.0, 0.45, 0.0], 45],
  bay_rear34: [[4.4, 1.7, 4.6], [0.0, 0.45, 0.0], 45],
  bay_side: [[-5.8, 0.75, 0.1], [0.0, 0.5, 0.1], 42],
  bay_front: [[0.0, 1.0, -5.4], [0.0, 0.5, 0.0], 42],
  bay_rear: [[0.0, 1.0, 5.4], [0.0, 0.5, 0.0], 42],
};

/**
 * The see-through gaps of a traffic level (P2-460): pixels where the player level meets the car but the level `b`
 * meets nothing although it covers the pixels round it (4 px left and right, or up and down): the street showing
 * through a joint the level opened. What a camera sees, where the audit's cover measure counts how far the level's
 * surface strays from the player level's joints (a coarse level strays by its chord everywhere, not only at a gap).
 * Answers {holes, cover (pixels the player level covers)}.
 */
export function holesOf(lvA, gA, lvB, gB, view, opts = {}) {
  const [eye0, at0, fov] = view;
  const oz = opts.oz ?? 0;
  const W = opts.w ?? 800;
  const H = Math.round((W * 9) / 16);
  const eye = [eye0[0], eye0[1], eye0[2] + oz];
  const at = [at0[0], at0[1], at0[2] + oz];
  const nz = (a) => {
    const l = Math.hypot(...a);
    return a.map((x) => x / l);
  };
  const f = nz([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
  const r = nz([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const th = Math.tan((fov * Math.PI) / 360);
  const a = new Uint8Array(W * H);
  const b = new Uint8Array(W * H);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = ((px + 0.5) / (W / 2) - 1) * th * (W / H);
      const y = (1 - (py + 0.5) / (H / 2)) * th;
      const d = nz([f[0] + r[0] * x + u[0] * y, f[1] + r[1] * x + u[1] * y, f[2] + r[2] * x + u[2] * y]);
      a[py * W + px] = firstHit(gA, eye[0], eye[1], eye[2], d[0], d[1], d[2], 0.05, 40) ? 1 : 0;
      b[py * W + px] = firstHit(gB, eye[0], eye[1], eye[2], d[0], d[1], d[2], 0.05, 40) ? 1 : 0;
    }
  }
  let holes = 0;
  let cover = 0;
  const R = 4;
  for (let py = R; py < H - R; py++) {
    for (let px = R; px < W - R; px++) {
      const i = py * W + px;
      if (!a[i]) continue;
      cover++;
      if (b[i]) continue;
      const lr = b[i - R] && b[i + R];
      const ud = b[i - R * W] && b[i + R * W];
      if (lr || ud) {
        holes++;
        a[i] = 2;
      }
    }
  }
  // a mask (opts.mask): grey where the player level covers, red at a hole, white where only the level covers
  let mask = null;
  if (opts.mask) {
    mask = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const c = a[i] === 2 ? [255, 0, 0] : a[i] ? [120, 120, 120] : b[i] ? [255, 255, 255] : [20, 20, 30];
      mask.set(c, i * 3);
    }
  }
  return { holes, cover, mask, w: W, h: H };
}

/** The axle-to-mass-centre distance of a build sheet (chassis_fit.gd: chassis and body masses on the wheelbase). */
export function centreOffset(carId) {
  const car = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/cars', `${carId}.json`), 'utf8'));
  const body = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/bodies', `${car.body}.json`), 'utf8'));
  const ch = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/vehicles/platform/chassis', `${car.chassis}.json`), 'utf8'));
  const n = body.needs;
  const L = n.wheelbase_m;
  const mc = ch.mass;
  const mb = n.mass_kg + (car.extra_mass_kg || 0);
  return (mc.kg * (1 - mc.front_share) * L + mb * n.mass_centre.behind_front_axle_m) / (mc.kg + mb);
}

/** One level of a pack as one soup: {pos, idx, part (tri -> part name), cls (tri -> class), glass (tri -> bool)}. */
export async function loadLevel(file, level = 0) {
  const doc = await new NodeIO().read(file);
  const pos = [];
  const nrm = [];
  const idx = [];
  const part = [];
  const cls = [];
  const glass = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    const name = node.getName();
    if (!mesh || !new RegExp(`^part_(.*)_l${level}$`).test(name)) continue;
    const pid = name.replace(/^part_/, '').replace(/_l\d$/, '');
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION').getArray();
      const N = p.getAttribute('NORMAL')?.getArray();
      const U = p.getAttribute('TEXCOORD_1')?.getArray();
      const I = p.getIndices().getArray();
      const base = pos.length / 3;
      for (let i = 0; i < P.length; i++) {
        pos.push(P[i]);
        nrm.push(N ? N[i] : 0);
      }
      const isGlass = (p.getMaterial()?.getName() || '').includes('glass');
      for (let t = 0; t < I.length; t += 3) {
        idx.push(I[t] + base, I[t + 1] + base, I[t + 2] + base);
        part.push(pid);
        cls.push(U ? Math.round(U[I[t] * 2]) % 16 : 0);
        glass.push(isGlass);
      }
    }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx), part, cls, glass };
}

const COLOURS = { 0: [0.92, 0.92, 0.9], 1: [0.12, 0.12, 0.12], 2: [0.06, 0.06, 0.06], 3: [0.8, 0.8, 0.82], 4: [0.35, 0.3, 0.28], 9: [0.2, 0.2, 0.2], 10: [0.08, 0.08, 0.08], 11: [0.7, 0.7, 0.72] };

/**
 * Shades one view: answers {w, h, rgb (Uint8Array), back (pixels on a body back face), backParts {part: pixels},
 * body (pixels on the body)}.
 */
export function shadeView(lv, grid, view, opts = {}) {
  const [eye0, at0, fov] = view;
  const oz = opts.oz ?? 0;
  const W = opts.w ?? 800;
  const H = Math.round((W * 9) / 16);
  const eye = [eye0[0], eye0[1], eye0[2] + oz];
  const at = [at0[0], at0[1], at0[2] + oz];
  const nz = (a) => {
    const l = Math.hypot(...a);
    return a.map((x) => x / l);
  };
  const f = nz([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]]);
  const r = nz([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const th = Math.tan((fov * Math.PI) / 360);
  const sun = nz(opts.sun ?? [-0.5, 0.75, -0.45]);
  const rgb = new Uint8Array(W * H * 3);
  const skip = (t) => lv.glass[t];
  let back = 0;
  let paintBack = 0;
  let body = 0;
  const backParts = {};
  // per pixel: what it sees (0 nothing or glass, 1 a painted face, 2 a dark class: trim, frame, 3 a painted back face)
  // and its triangle, for the speck count (specksOf)
  const kind = new Uint8Array(W * H);
  const triAt = new Int32Array(W * H).fill(-1);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const x = ((px + 0.5) / (W / 2) - 1) * th * (W / H);
      const y = (1 - (py + 0.5) / (H / 2)) * th;
      const d = nz([f[0] + r[0] * x + u[0] * y, f[1] + r[1] * x + u[1] * y, f[2] + r[2] * x + u[2] * y]);
      const h = firstHit(grid, eye[0], eye[1], eye[2], d[0], d[1], d[2], 0.05, 30, skip);
      let c = [0.85, 0.78, 0.62];
      // a pixel behind glass (the far side's panels through the windows) is counted apart: the tinted glass dims it
      const hg = h ? firstHit(grid, eye[0], eye[1], eye[2], d[0], d[1], d[2], 0.05, h.t, (t) => !lv.glass[t]) : null;
      if (h && hg) {
        c = [0.1, 0.12, 0.16];
      } else if (h) {
        const fn = faceNormal(grid, h.tri);
        const facing = fn[0] * d[0] + fn[1] * d[1] + fn[2] * d[2];
        const cl = lv.cls[h.tri];
        const cabin = lv.part[h.tri].startsWith('interior');
        if (!cabin) body++;
        triAt[py * W + px] = h.tri;
        kind[py * W + px] = cl === 0 || cl === 9 ? (facing <= 0 ? 1 : 3) : 2;
        if (facing > 0 && !cabin) {
          back++;
          // on a painted face the game draws a black pixel on a light panel (a dark trim's back is dark either way)
          if (cl === 0 || cl === 9) {
            paintBack++;
            backParts[lv.part[h.tri]] = (backParts[lv.part[h.tri]] || 0) + 1;
            c = [1, 0, 1];
          } else c = [0.2, 0.6, 0.2];
        } else {
          // opts.smooth: the vertex normals as the game interpolates them (creases and facets of the normals show)
          let n = fn;
          if (opts.smooth) {
            const w = [1 - h.u - h.v, h.u, h.v];
            n = [0, 0, 0];
            for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) n[a] += lv.nrm[lv.idx[h.tri * 3 + k] * 3 + a] * w[k];
            const nl = Math.hypot(...n);
            // a pack without normals (a raw pack) shades by its faces
            n = nl > 1e-6 ? n.map((a) => a / nl) : fn;
          }
          if (facing > 0) n = n.map((a) => -a);
          let lam = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]);
          // and a glossy highlight of the sun (a crease in the normals shows first in the highlight)
          if (opts.smooth && cl === 0) {
            const rd = 2 * (n[0] * -d[0] + n[1] * -d[1] + n[2] * -d[2]);
            const rv = [d[0] + n[0] * rd, d[1] + n[1] * rd, d[2] + n[2] * rd];
            lam += 0.6 * Math.pow(Math.max(0, rv[0] * sun[0] + rv[1] * sun[1] + rv[2] * sun[2]), 40) + 0.25 * Math.max(0, rv[1]);
          }
          const base = COLOURS[cl] || [0.5, 0.5, 0.5];
          c = base.map((b) => b * (0.35 + 0.65 * lam));
        }
      }
      const o = (py * W + px) * 3;
      for (let a = 0; a < 3; a++) rgb[o + a] = Math.round(255 * Math.min(1, Math.pow(c[a], 1 / 2.2)));
    }
  }
  return { w: W, h: H, rgb, back, paintBack, body, backParts, kind, triAt };
}

/**
 * The specks of a shaded view (P2-460): small islands of a dark class inside paint, what the critic reads at 1 to 3 m as
 * a black tick or speck on a panel (a hinge, frame or seal under the skin come through its cut chord; painted back
 * faces are counted apart, as paintBack). A blob of dark class pixels (kind 2) of at
 * most `max` pixels, every pixel of the ring `ring` px round its box paint. Answers [{px, py, n, part, cls}].
 */
export function specksOf(s, lv, { max = 60, ring = 3 } = {}) {
  const { w: W, h: H, kind, triAt } = s;
  const seen = new Uint8Array(W * H);
  const out = [];
  for (let i = 0; i < W * H; i++) {
    if (kind[i] !== 2 || seen[i]) continue;
    const blob = [i];
    seen[i] = 1;
    for (let k = 0; k < blob.length && blob.length <= max; k++) {
      const x = blob[k] % W, y = (blob[k] / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (kind[j] === 2 && !seen[j]) { seen[j] = 1; blob.push(j); }
      }
    }
    if (blob.length > max) continue;
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const j of blob) { const x = j % W, y = (j / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    let ok = x0 - ring >= 0 && y0 - ring >= 0 && x1 + ring < W && y1 + ring < H;
    for (let y = y0 - ring; ok && y <= y1 + ring; y++) {
      for (let x = x0 - ring; x <= x1 + ring; x++) {
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
        if (kind[y * W + x] !== 1 && kind[y * W + x] !== 3) { ok = false; break; }
      }
    }
    if (!ok) continue;
    const t = triAt[blob[0]];
    out.push({ px: (x0 + x1) >> 1, py: (y0 + y1) >> 1, n: blob.length, part: lv.part[t], cls: lv.cls[t] });
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : d;
  };
  const id = args[0];
  if (args.includes('--holes') && id) {
    const file = id.endsWith('.glb') ? id : path.join(ROOT, 'public/assets/vehicles/packs', `${id}.glb`);
    const oz = centreOffset(opt('--car', 'suv_bichhoo'));
    const lvA = await loadLevel(file, 0);
    const gA = buildGrid(lvA.pos, lvA.idx, { cell: 0.03 });
    const lvB = await loadLevel(file, +opt('--level', 1));
    const gB = buildGrid(lvB.pos, lvB.idx, { cell: 0.05 });
    let tot = 0;
    for (const v of opt('--view', 'bay_front34,bay_rear34,bay_side,bay_front,bay_rear').split(',')) {
      const outDir = opt('--out', null);
      const h = holesOf(lvA, gA, lvB, gB, VIEWS[v], { oz, w: +opt('--w', 800), mask: !!outDir });
      tot += h.holes;
      if (outDir) {
        const sharp = (await import('sharp')).default;
        fs.mkdirSync(outDir, { recursive: true });
        await sharp(Buffer.from(h.mask), { raw: { width: h.w, height: h.h, channels: 3 } }).png().toFile(path.join(outDir, `holes_${v}.png`));
      }
      console.log(`holes ${path.basename(file)} level ${opt('--level', 1)} ${v}: ${h.holes} see-through pixels of ${h.cover} the player level covers`);
    }
    console.log(`holes total ${tot}`);
    return;
  }
  if (!id || id.startsWith('-')) {
    console.log('usage: node tools/vehicles/body/shade.mjs <pack id|file.glb> [--car suv_bichhoo] [--view close_shut[,close_bumper]] [--level 0] [--w 800] [--out dir] [--json]');
    process.exit(1);
  }
  const file = id.endsWith('.glb') ? id : path.join(ROOT, 'public/assets/vehicles/packs', `${id}.glb`);
  const car = opt('--car', 'suv_bichhoo');
  const oz = centreOffset(car);
  const lv = await loadLevel(file, +opt('--level', 0));
  const grid = buildGrid(lv.pos, lv.idx, { cell: 0.03 });
  const views = opt('--view', Object.keys(VIEWS).join(',')).split(',');
  const outDir = opt('--out', null);
  const res = {};
  const sharp = outDir ? (await import('sharp')).default : null;
  for (const v of views) {
    const s = shadeView(lv, grid, VIEWS[v], { oz, w: +opt('--w', 800), smooth: args.includes('--smooth') });
    const sp = specksOf(s, lv);
    res[v] = { paintBack: s.paintBack, back: s.back, body: s.body, backParts: s.backParts, specks: sp.length, speckAt: sp.slice(0, 12) };
    if (sharp) {
      fs.mkdirSync(outDir, { recursive: true });
      await sharp(Buffer.from(s.rgb), { raw: { width: s.w, height: s.h, channels: 3 } }).png().toFile(path.join(outDir, `shade_${v}.png`));
    }
    if (!args.includes('--json')) console.log(`shade ${path.basename(file)} ${v}: painted back-face pixels ${s.paintBack} (all back faces ${s.back}) of ${s.body} on the body ${JSON.stringify(s.backParts)}; specks ${sp.length} ${JSON.stringify(sp.slice(0, 8).map((k) => `${k.part}:${k.cls}@${k.px},${k.py}`))}`);
  }
  if (args.includes('--json')) console.log(JSON.stringify(res));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
