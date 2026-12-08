// What stands on the backdrop band's open ground (P2-1033): villages in its fields and tree rows along the field lines,
// so the band past the map's edge reads as the Delhi countryside running on into the haze (fields, tree lines, the
// abadi of a village every couple of kilometres) and not as a flat empty plain from a car, a flyover and the air.
// Pure: build.ts gives it the band's class cells (band.ts bandCells), the distance to the map's edge and the road test,
// and adds what it returns to the skirt cell meshes (one draw, as before).
//
// Fields themselves are painted by far_lod.gdshader's `ground_band` on the green class (strips in a 150 m murabba grid
// of the world's axes); the tree rows here stand on the same 150 m lines, so the rows bound the painted fields.
// Positions are world metres (x east, z south); no mirror anywhere.

import { CLASS_BUILT, CLASS_GREEN } from './ring.ts';
import { CELL_M } from './band.ts';
import type { BandCells } from './band.ts';
import type { FarMesh } from './farlod.ts';

type V3 = [number, number, number];

/** One village per ESTATE_M square at most (the revenue estates of the Delhi and NCR villages are 1 to 3 km across). */
export const ESTATE_M = 1600;
/** A village stands this far past the map's edge at least (the map's own villages are its own). */
export const VILLAGE_EDGE_M = 300;
/** The field lines (the 150 m murabba grid far_lod.gdshader paints); most tree rows stand on them. */
export const MURABBA_M = 150;
/** Tree rows keep off the first metres past the edge (the map's own trees and walls stand there). */
export const ROW_EDGE_M = 200;

/** An integer hash to [0, 1): the same number for the same cell on every run. */
export function h01(a: number, b: number, s: number): number {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Village {
  x: number;
  z: number;
  r: number;
  yaw: number;
  seed: number;
}

/** The class of the band at a world point (CLASS_NONE, 0, where it draws nothing or off the band). */
function classAt(bc: BandCells, cell: number, x: number, z: number): number {
  const g = bc.cells.get(`${Math.floor(x / cell)}_${Math.floor(z / cell)}`);
  if (!g) return 0;
  const i = Math.floor((x - Math.floor(x / cell) * cell) / CELL_M), j = Math.floor((z - Math.floor(z / cell) * cell) / CELL_M);
  return g[j * bc.per + i] as number;
}

function setClass(bc: BandCells, cell: number, x: number, z: number, c: number): void {
  const g = bc.cells.get(`${Math.floor(x / cell)}_${Math.floor(z / cell)}`);
  if (!g) return;
  const i = Math.floor((x - Math.floor(x / cell) * cell) / CELL_M), j = Math.floor((z - Math.floor(z / cell) * cell) / CELL_M);
  g[j * bc.per + i] = c;
}

/**
 * The villages of the band's fields: per ESTATE_M square at most one, at a hashed point of its middle half, where the
 * band is green (fields) for at least `minGreen` of its cells within the village's reach and the point is
 * VILLAGE_EDGE_M or more past the map's edge. `edgeD(x, z)`: metres to the map's edge.
 */
export function placeVillages(bc: BandCells, cell: number, edgeD: (x: number, z: number) => number, seed = 1033, chance = 0.85, minGreen = 0.6): Village[] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const k of bc.cells.keys()) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    x0 = Math.min(x0, cx * cell); z0 = Math.min(z0, cz * cell); x1 = Math.max(x1, (cx + 1) * cell); z1 = Math.max(z1, (cz + 1) * cell);
  }
  const out: Village[] = [];
  if (!Number.isFinite(x0)) return out;
  for (let ez = Math.floor(z0 / ESTATE_M); ez <= Math.floor(z1 / ESTATE_M); ez++) {
    for (let ex = Math.floor(x0 / ESTATE_M); ex <= Math.floor(x1 / ESTATE_M); ex++) {
      if (h01(ex, ez, seed) >= chance) continue;
      const x = (ex + 0.25 + 0.5 * h01(ex, ez, seed + 1)) * ESTATE_M, z = (ez + 0.25 + 0.5 * h01(ex, ez, seed + 2)) * ESTATE_M;
      const r = 90 + 90 * h01(ex, ez, seed + 3);
      if (classAt(bc, cell, x, z) !== CLASS_GREEN || edgeD(x, z) < VILLAGE_EDGE_M + r) continue;
      let n = 0, g = 0;
      for (let dz = -r; dz <= r; dz += CELL_M) for (let dx = -r; dx <= r; dx += CELL_M) {
        if (dx * dx + dz * dz > r * r) continue;
        n++;
        if (classAt(bc, cell, x + dx, z + dz) === CLASS_GREEN) g++;
      }
      if (n === 0 || g / n < minGreen) continue;
      out.push({ x, z, r, yaw: (h01(ex, ez, seed + 4) - 0.5) * 0.5, seed: Math.floor(h01(ex, ez, seed + 5) * 1e6) });
    }
  }
  return out;
}

/** The 50 m cells of a village (the green cells within its ragged reach): their world centres. */
export function villageCells(bc: BandCells, cell: number, v: Village): [number, number][] {
  const out: [number, number][] = [];
  const r = v.r + CELL_M;
  for (let z = Math.floor((v.z - r) / CELL_M) * CELL_M + CELL_M / 2; z <= v.z + r; z += CELL_M) {
    for (let x = Math.floor((v.x - r) / CELL_M) * CELL_M + CELL_M / 2; x <= v.x + r; x += CELL_M) {
      const reach = v.r * (0.75 + 0.5 * h01(Math.floor(x / CELL_M), Math.floor(z / CELL_M), v.seed));
      if (Math.hypot(x - v.x, z - v.z) > reach) continue;
      if (classAt(bc, cell, x, z) !== CLASS_GREEN) continue;
      out.push([x, z]);
    }
  }
  return out;
}

/** Marks the villages' cells built (the shader paints a built cell as a roof mosaic); returns the cells per village. */
export function applyVillages(bc: BandCells, cell: number, vs: readonly Village[]): [number, number][][] {
  return vs.map((v) => {
    const cs = villageCells(bc, cell, v);
    for (const [x, z] of cs) setClass(bc, cell, x, z, CLASS_BUILT);
    return cs;
  });
}

/** A village house: a box on the ground (x, z its middle), w by d metres turned by yaw, h tall. */
export interface House {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw: number;
  rgb: V3;
}

/** Lime wash, cement plaster, bare brick, grey block and a pale wash (sRGB): the village's walls and roofs. */
export const HOUSE_RGB: V3[] = [[178, 164, 136], [150, 146, 136], [146, 102, 80], [124, 120, 112], [176, 156, 148]];

/** The houses of a village: on a 16 m plot grid turned by its yaw, most plots built, one to three floors. */
export function villageHouses(v: Village, cells: readonly [number, number][]): House[] {
  const out: House[] = [];
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  const plot = 16;
  for (const [cx, cz] of cells) {
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      // plots on the village's own grid (turned), keyed by their grid index so a plot is the same on every run
      const lx = (cx - v.x) * c + (cz - v.z) * s + (i - 1) * plot, lz = -(cx - v.x) * s + (cz - v.z) * c + (j - 1) * plot;
      const pi = Math.round(lx / plot), pj = Math.round(lz / plot);
      const hk = h01(pi, pj, v.seed + 11);
      if (hk > 0.72) continue;
      const w = 9 + 5 * h01(pi, pj, v.seed + 12), d = 9 + 5 * h01(pi, pj, v.seed + 13);
      const floors = 1 + Math.floor(3 * h01(pi, pj, v.seed + 14) ** 1.4);
      const px = pi * plot, pz = pj * plot;
      const x = v.x + px * c - pz * s, z = v.z + px * s + pz * c;
      // only the plots whose middle is in this cell (a plot is drawn once)
      if (Math.floor(x / CELL_M) !== Math.floor(cx / CELL_M) || Math.floor(z / CELL_M) !== Math.floor(cz / CELL_M)) continue;
      out.push({ x, z, w, d, h: floors * 3.1 + 0.9, yaw: v.yaw, rgb: HOUSE_RGB[Math.floor(h01(pi, pj, v.seed + 15) * HOUSE_RGB.length)] as V3 });
    }
  }
  return out;
}

/** A piece of a tree row: from a to b along the ground, a crown ridge `h` tall over a base `w` wide. */
export interface RowPiece {
  a: [number, number];
  b: [number, number];
  w: number;
  h: number;
  rgb: V3;
}

/** Dark leaf greens of shisham, neem and eucalyptus rows in the winter haze (sRGB). */
export const ROW_RGB: V3[] = [[56, 68, 40], [66, 76, 46], [50, 62, 38], [74, 80, 52]];

/**
 * The tree rows of the band's fields: along the 50 m cell lines between two green cells, on the 150 m field lines
 * with `onLine` chance and elsewhere with `offLine`, as crowns 7 to 14 m long, overlapping, with a gap now and then; never within
 * ROW_EDGE_M of the map's edge or on a road (`blocked(x, z, r)`: a road within r metres).
 */
export function treeRows(bc: BandCells, cell: number, edgeD: (x: number, z: number) => number, blocked: (x: number, z: number, r: number) => boolean, seed = 1033, onLine = 0.55, offLine = 0.08): RowPiece[] {
  const out: RowPiece[] = [];
  for (const [k, g] of bc.cells) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    for (let j = 0; j < bc.per; j++) for (let i = 0; i < bc.per; i++) {
      if ((g[j * bc.per + i] as number) !== CLASS_GREEN) continue;
      const x0 = cx * cell + i * CELL_M, z0 = cz * cell + j * CELL_M;
      const gi = Math.round(x0 / CELL_M), gj = Math.round(z0 / CELL_M);
      // the cell's west line (along z at x0) and north line (along x at z0), each shared with one neighbour
      for (const side of [0, 1] as const) {
        const nx = side === 0 ? x0 - CELL_M / 2 : x0 + CELL_M / 2, nz = side === 0 ? z0 + CELL_M / 2 : z0 - CELL_M / 2;
        if (classAt(bc, cell, nx, nz) !== CLASS_GREEN) continue;
        const onField = side === 0 ? ((x0 % MURABBA_M) + MURABBA_M) % MURABBA_M === 0 : ((z0 % MURABBA_M) + MURABBA_M) % MURABBA_M === 0;
        if (h01(gi * 2 + side, gj, seed) >= (onField ? onLine : offLine)) continue;
        if (edgeD(x0 + CELL_M / 2, z0 + CELL_M / 2) < ROW_EDGE_M) continue;
        let t = 0, n = 0;
        while (t < CELL_M - 4) {
          const hs = h01(gi * 7 + side * 3 + n, gj * 5 + n, seed + 1);
          const len = Math.min(7 + 7 * hs, CELL_M - t);
          const off = (h01(gi + n, gj * 3 + side, seed + 2) - 0.5) * 3;
          const a: [number, number] = side === 0 ? [x0 + off, z0 + t] : [x0 + t, z0 + off];
          const b: [number, number] = side === 0 ? [x0 + off, z0 + t + len] : [x0 + t + len, z0 + off];
          const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
          if (len > 5 && !blocked(mx, mz, 10) && !blocked(a[0], a[1], 8) && !blocked(b[0], b[1], 8)) {
            out.push({ a, b, w: 7 + 4 * h01(gi, gj + n, seed + 3), h: 7 + 7 * h01(gi + n, gj, seed + 4), rgb: ROW_RGB[Math.floor(h01(gi, gj * 2 + n, seed + 5) * ROW_RGB.length)] as V3 });
          }
          // crowns overlap a little; now and then a gap of a felled tree
          const gap = h01(gi * 3 + n, gj + side, seed + 6);
          t += len - 2 + (gap > 0.85 ? 6 + 8 * gap : 0);
          n++;
        }
      }
    }
  }
  return out;
}

// ---- meshes (into the skirt cell's KFL1 mesh: colour alpha 255, so the band shader never feathers or windows them)

function push(m: FarMesh, p: V3, n: V3, rgb: V3): number {
  m.pos.push(p[0], p[1], p[2]);
  m.nrm.push(n[0], n[1], n[2]);
  m.col.push(rgb[0], rgb[1], rgb[2], 255);
  return m.pos.length / 3 - 1;
}

function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** One flat face (3 or 4 corners) with its front toward `out` (Godot: clockwise from the front). */
function face(m: FarMesh, p: V3[], out: V3, rgb: V3): void {
  const [a, b, c] = p as [V3, V3, V3];
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  // (quad() of farlod.ts) cross(p1 - p0, p2 - p0) points away from the front of a clockwise front face
  const keep = cr[0] * out[0] + cr[1] * out[1] + cr[2] * out[2] < 0;
  const n = norm(keep ? [-cr[0], -cr[1], -cr[2]] : cr);
  const ids = p.map((q) => push(m, q, n, rgb));
  const tri = (i: number, j: number, k: number): void => { if (keep) m.idx.push(i, j, k); else m.idx.push(i, k, j); };
  tri(ids[0] as number, ids[1] as number, ids[2] as number);
  if (ids.length === 4) tri(ids[0] as number, ids[2] as number, ids[3] as number);
}

/** A house: four walls and a flat roof, its foot 0.5 m into the ground's lowest corner. Returns the triangles. */
export function houseMesh(m: FarMesh, hs: House, y: (x: number, z: number) => number, origin: V3): number {
  const before = m.idx.length;
  const c = Math.cos(hs.yaw), s = Math.sin(hs.yaw);
  const corner = (u: number, v: number): [number, number] => [hs.x + u * c - v * s, hs.z + u * s + v * c];
  const cs = [corner(-hs.w / 2, -hs.d / 2), corner(hs.w / 2, -hs.d / 2), corner(hs.w / 2, hs.d / 2), corner(-hs.w / 2, hs.d / 2)];
  const foot = Math.min(...cs.map(([x, z]) => y(x, z))) - 0.5;
  const top = foot + 0.5 + hs.h;
  const [ox, oy, oz] = origin;
  const lo = cs.map(([x, z]) => [x - ox, foot - oy, z - oz] as V3), hi = cs.map(([x, z]) => [x - ox, top - oy, z - oz] as V3);
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    const mx = ((cs[i] as [number, number])[0] + (cs[k] as [number, number])[0]) / 2 - hs.x, mz = ((cs[i] as [number, number])[1] + (cs[k] as [number, number])[1]) / 2 - hs.z;
    face(m, [lo[i] as V3, lo[k] as V3, hi[k] as V3, hi[i] as V3], norm([mx, 0, mz]), hs.rgb);
  }
  face(m, hi, [0, 1, 0], hs.rgb);
  return (m.idx.length - before) / 3;
}

/** A tree row piece: a crown mass of a trapezoid section (sloped sides to a flat top half the base wide) with sloped
 * ends, its foot 0.5 m into the ground. Returns the triangles. */
export function rowMesh(m: FarMesh, r: RowPiece, y: (x: number, z: number) => number, origin: V3): number {
  const before = m.idx.length;
  const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], l = Math.hypot(dx, dz) || 1;
  const ux = dx / l, uz = dz / l;
  const sx = -uz * (r.w / 2), sz = ux * (r.w / 2);
  const [ox, oy, oz] = origin;
  const ya = y(r.a[0], r.a[1]) - 0.5, yb = y(r.b[0], r.b[1]) - 0.5;
  // the top: half the base wide, its ends a quarter of the width in from the foot's ends
  const t = 0.35, e = Math.min(r.w / 3, l / 3);
  const P = (x: number, yy: number, z: number): V3 => [x - ox, yy - oy, z - oz];
  const al = P(r.a[0] + sx, ya, r.a[1] + sz), ar = P(r.a[0] - sx, ya, r.a[1] - sz);
  const bl = P(r.b[0] + sx, yb, r.b[1] + sz), br = P(r.b[0] - sx, yb, r.b[1] - sz);
  const tal = P(r.a[0] + ux * e + sx * t, ya + r.h, r.a[1] + uz * e + sz * t), tar = P(r.a[0] + ux * e - sx * t, ya + r.h, r.a[1] + uz * e - sz * t);
  const tbl = P(r.b[0] - ux * e + sx * t, yb + r.h, r.b[1] - uz * e + sz * t), tbr = P(r.b[0] - ux * e - sx * t, yb + r.h, r.b[1] - uz * e - sz * t);
  const lean = (r.h / (r.w / 4)) ;
  face(m, [al, bl, tbl, tal], norm([sx * lean, r.w / 2, sz * lean]), r.rgb);
  face(m, [br, ar, tar, tbr], norm([-sx * lean, r.w / 2, -sz * lean]), r.rgb);
  face(m, [tal, tbl, tbr, tar], [0, 1, 0], r.rgb);
  face(m, [ar, al, tal, tar], norm([-ux, 0.5, -uz]), r.rgb);
  face(m, [bl, br, tbr, tbl], norm([ux, 0.5, uz]), r.rgb);
  return (m.idx.length - before) / 3;
}
