// The ground of the backdrop band (P2-1019): the skirt cells of the composite city's far ring drawn over the band of
// edge.json (ring.ts) with the ground class map in place of P2-554's plain skirt. Pure: build.ts gives it the map's
// squares, the class at a game km point and the edge's ground, and writes the meshes and the report it returns.
//
// The band is cut into CELL_M cells (on the 250 m tile grid): a cell is drawn when it reaches into the band or lies
// inside the map's edge, and its 250 m square is not a map tile. Cells of one class are merged into rectangles (per
// 1 km file cell) and each rectangle is drawn as quads of at most FOLLOW_M (FINE_M where it touches the map), their
// corners on the skirt's height (farlod.ts skirtMesh: the edge's ground, a little under it and falling away).

import { emptyMesh, greedyRects, quad } from './farlod.ts';
import type { FarMesh } from './farlod.ts';
import { CLASS_NAMES, CLASS_NONE, CLASS_RGB, CLASS_WATER, inPolygon, ringAt } from './ring.ts';
import type { RingPart } from './ring.ts';

type P2 = [number, number];
type V3 = [number, number, number];

export const CELL_M = 50;
export const FOLLOW_M = 250;
export const FINE_M = 50;
/** Half a cell's diagonal, km: a cell whose centre is this near the band reaches into it. */
const HALF_DIAG_KM = (CELL_M * Math.SQRT1_2) / 1000;

/** World metres to the design's game km and back (x = km * 1000 + ox, z = -km * 1000 + oz). */
export interface Frame {
  ox: number;
  oz: number;
}
export const toKm = (f: Frame, x: number, z: number): P2 => [(x - f.ox) / 1000, -(z - f.oz) / 1000];
export const toWorld = (f: Frame, p: P2): P2 => [p[0] * 1000 + f.ox, -p[1] * 1000 + f.oz];

export interface BandInput {
  frame: Frame;
  parts: RingPart[];
  polygon: P2[];
  /** "tx_tz" of every map tile */
  map: Set<string>;
  size: number;
  /** the 1 km file cell */
  cell: number;
  /** the class at a game km point */
  classAt: (p: P2) => number;
}

/** The band's cells: per 1 km file cell key, a CELL_M grid of classes (CLASS_NONE where it draws nothing). */
export interface BandCells {
  cells: Map<string, Uint8Array>;
  /** world metres of the band's cell grid */
  per: number;
}

export function bandCells(b: BandInput): BandCells {
  const { frame, parts, polygon, map, size, cell } = b;
  // the box of the band in world metres (every part's line plus its reach)
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of parts) for (const q of p.p) {
    const [x, z] = toWorld(frame, q);
    const r = p.ringKm * 1000 + CELL_M;
    x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r);
  }
  const per = cell / CELL_M;
  const cells = new Map<string, Uint8Array>();
  for (let cz = Math.floor(z0 / cell); cz <= Math.floor(z1 / cell); cz++) {
    for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx++) {
      const g = new Uint8Array(per * per);
      let any = false;
      for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
        const x = cx * cell + (i + 0.5) * CELL_M, z = cz * cell + (j + 0.5) * CELL_M;
        if (map.has(`${Math.floor(x / size)}_${Math.floor(z / size)}`)) continue;
        const km = toKm(frame, x, z);
        // a cell that reaches into the band (its centre within half its diagonal of it) or lies inside the edge
        if (ringAt(km, parts, polygon).overshootKm > HALF_DIAG_KM && !inPolygon(km, polygon)) continue;
        g[j * per + i] = b.classAt(km);
        any = true;
      }
      if (any) cells.set(`${cx}_${cz}`, g);
    }
  }
  return { cells, per };
}

/** (P2-1033) How far past the map's edge the band's ground takes over from the map's own ground tone, metres. */
export const FEATHER_M = 300;

/** The mesh of one file cell's band ground: class rectangles as quads on the skirt's height `y(x, z)`; `fine(x, z)`: the
 * 250 m square of that point touches the map. (P2-1033) `feather(x, z)` (0 at the map's edge, 1 from FEATHER_M on) goes
 * in each corner's colour alpha: far_lod.gdshader's `ground_band` blends the ground from the map's tone to the band's
 * class there (road ribbons, tree rows and village blocks keep 255). */
export function bandMesh(key: string, g: Uint8Array, per: number, cell: number, fine: (x: number, z: number) => boolean, y: (x: number, z: number) => number, origin: V3, feather: (x: number, z: number) => number = () => 1): FarMesh {
  const m = emptyMesh();
  const [cx, cz] = key.split('_').map(Number) as [number, number];
  const [ox, oy, oz] = origin;
  for (const r of greedyRects(per, per, (k) => ((g[k] as number) === CLASS_NONE ? -1 : (g[k] as number)))) {
    const rgb = CLASS_RGB[r.key] as V3;
    const xa = cx * cell + r.i * CELL_M, xb = xa + r.w * CELL_M, za = cz * cell + r.j * CELL_M, zb = za + r.h * CELL_M;
    // cut on the world grid of FOLLOW_M (one 250 m square a piece), and a piece on a square that touches the map on
    // the FINE_M grid, so neighbouring rectangles share their corners where they can and the edge's ground is followed
    const xs = cuts(xa, xb, FOLLOW_M), zs = cuts(za, zb, FOLLOW_M);
    for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
      const pa = xs[i] as number, pb = xs[i + 1] as number, sa = zs[j] as number, sb = zs[j + 1] as number;
      const f = fine((pa + pb) / 2, (sa + sb) / 2);
      const fx = f ? cuts(pa, pb, FINE_M) : [pa, pb], fz = f ? cuts(sa, sb, FINE_M) : [sa, sb];
      for (let v = 0; v + 1 < fz.length; v++) for (let u = 0; u + 1 < fx.length; u++) {
        const qa = fx[u] as number, qb = fx[u + 1] as number, ra = fz[v] as number, rb = fz[v + 1] as number;
        const base = m.col.length;
        quad(m, [[qa - ox, y(qa, ra) - oy, ra - oz], [qb - ox, y(qb, ra) - oy, ra - oz], [qb - ox, y(qb, rb) - oy, rb - oz], [qa - ox, y(qa, rb) - oy, rb - oz]], [0, 1, 0], rgb);
        ([[qa, ra], [qb, ra], [qb, rb], [qa, rb]] as const).forEach(([fx2, fz2], c) => { m.col[base + c * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, feather(fx2, fz2)))); });
      }
    }
  }
  return m;
}

function cuts(a: number, b: number, step: number): number[] {
  const out = [a];
  for (let v = Math.floor(a / step) * step + step; v < b - 1e-6; v += step) out.push(v);
  out.push(b);
  return out;
}

/** The band's class at a world point as drawn (CLASS_NONE where it draws nothing). */
export function drawnClass(bc: BandCells, cell: number, x: number, z: number): number {
  const g = bc.cells.get(`${Math.floor(x / cell)}_${Math.floor(z / cell)}`);
  if (!g) return CLASS_NONE;
  const i = Math.floor((x - Math.floor(x / cell) * cell) / CELL_M), j = Math.floor((z - Math.floor(z / cell) * cell) / CELL_M);
  return g[j * bc.per + i] as number;
}

// ---- the checks of the band (printed by build.ts and kept in lod/index.json `band`)

/** A small fixed random sequence (mulberry32), so the sample points are the same on every run. */
export function seq(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Coverage {
  part: string;
  km2: number;
  skirtPct: number;
  mapPct: number;
  gapPct: number;
  overMaxM: number;
  overPast250: number;
}

/**
 * Criterion 1: per part of the band, the share of its area (a STEP_M grid off the cell grid) a skirt cell or a map tile
 * covers, and how far the drawn cells' corners reach past its outer rim (the worst corner and the count past 250 m).
 */
export function coverage(b: BandInput, bc: BandCells, stepM = 20): Coverage[] {
  const { frame, parts, polygon, map, size, cell } = b;
  const acc = parts.map((p) => ({ part: p.name, n: 0, skirt: 0, map: 0, over: 0, past: 0 }));
  const tot = { part: 'all', n: 0, skirt: 0, map: 0, over: 0, past: 0 };
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const k of bc.cells.keys()) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    x0 = Math.min(x0, cx * cell); z0 = Math.min(z0, cz * cell); x1 = Math.max(x1, (cx + 1) * cell); z1 = Math.max(z1, (cz + 1) * cell);
  }
  for (let z = z0 - 7 + stepM; z < z1 + 1000; z += stepM) for (let x = x0 - 7 + stepM; x < x1 + 1000; x += stepM) {
    const km = toKm(frame, x, z);
    const r = ringAt(km, parts, polygon);
    if (!r.inside) continue;
    const a = acc[r.part] as (typeof acc)[number];
    const onMap = map.has(`${Math.floor(x / size)}_${Math.floor(z / size)}`);
    const onSkirt = drawnClass(bc, cell, x, z) !== CLASS_NONE;
    for (const t of [a, tot]) { t.n++; if (onSkirt) t.skirt++; else if (onMap) t.map++; }
  }
  // the corners of the drawn cells
  for (const [k, g] of bc.cells) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    for (let j = 0; j < bc.per; j++) for (let i = 0; i < bc.per; i++) {
      if ((g[j * bc.per + i] as number) === CLASS_NONE) continue;
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const km = toKm(frame, cx * cell + (i + dx) * CELL_M, cz * cell + (j + dz) * CELL_M);
        if (inPolygon(km, polygon)) continue;
        const r = ringAt(km, parts, polygon);
        const o = Math.max(0, r.overshootKm * 1000);
        const a = acc[r.part] as (typeof acc)[number];
        for (const t of [a, tot]) { t.over = Math.max(t.over, o); if (o > 250) t.past++; }
      }
    }
  }
  const area = (stepM * stepM) / 1e6;
  return [...acc, tot].map((t) => ({ part: t.part, km2: Math.round(t.n * area * 100) / 100, skirtPct: pct(t.skirt, t.n), mapPct: pct(t.map, t.n), gapPct: pct(t.n - t.skirt - t.map, t.n), overMaxM: Math.round(t.over), overPast250: t.past }));
}

const pct = (a: number, n: number): number => (n > 0 ? Math.round((1000 * a) / n) / 10 : 0);

/**
 * Criterion 2: `n` fixed random points of the drawn band, the class OSM gives there (`truth`, from the areas
 * themselves) against the class drawn; per class the points and the share that match.
 */
export function classSample(b: BandInput, bc: BandCells, truth: (p: P2) => number, n = 500, seed = 1019): { n: number; matchPct: number; perClass: Record<string, { n: number; matchPct: number }> } {
  const keys = [...bc.cells.keys()].sort();
  const rnd = seq(seed);
  let tries = 0, match = 0, got = 0;
  const per: Record<string, { n: number; m: number }> = {};
  while (got < n && tries < n * 200) {
    tries++;
    const k = keys[Math.floor(rnd() * keys.length)] as string;
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    const x = cx * b.cell + rnd() * b.cell, z = cz * b.cell + rnd() * b.cell;
    const drawn = drawnClass(bc, b.cell, x, z);
    if (drawn === CLASS_NONE) continue;
    got++;
    const t = truth(toKm(b.frame, x, z));
    const name = CLASS_NAMES[t] ?? String(t);
    per[name] = per[name] ?? { n: 0, m: 0 };
    (per[name] as { n: number; m: number }).n++;
    if (t === drawn) { match++; (per[name] as { n: number; m: number }).m++; }
  }
  return { n: got, matchPct: pct(match, got), perClass: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, { n: v.n, matchPct: pct(v.m, v.n) }])) };
}

/** The map's boundary as unit segments of the 250 m grid: [x, z of the midpoint, outward normal x, z, length]. */
export function boundarySegments(map: Set<string>, size: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const k of [...map].sort()) {
    const [tx, tz] = k.split('_').map(Number) as [number, number];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (map.has(`${tx + dx}_${tz + dz}`)) continue;
      out.push([(tx + 0.5 + dx * 0.5) * size, (tz + 0.5 + dz * 0.5) * size, dx, dz]);
    }
  }
  return out;
}

/**
 * Criterion 2 (the river): along the map's boundary within `reach` of `near` (world points), every STEP_M: water
 * just inside (the map's far ground) and water just outside (the band) and the run where one is water and the
 * other not. `gapM` is the boundary length where the inside is water and the band is not.
 */
export function riverJoin(segs: [number, number, number, number][], size: number, near: P2[], reach: number, insideWater: (x: number, z: number) => boolean, bandWater: (x: number, z: number) => boolean, stepM = 10): { boundaryM: number; insideWaterM: number; bandWaterM: number; bothM: number; gapM: number; bandOnlyM: number } {
  const r = { boundaryM: 0, insideWaterM: 0, bandWaterM: 0, bothM: 0, gapM: 0, bandOnlyM: 0 };
  for (const [mx, mz, nx, nz] of segs) {
    for (let s = -size / 2 + stepM / 2; s < size / 2; s += stepM) {
      const x = mx + (nz !== 0 ? s : 0), z = mz + (nx !== 0 ? s : 0);
      if (!near.some((p) => Math.hypot(p[0] - x, p[1] - z) <= reach)) continue;
      const a = insideWater(x - nx * 3, z - nz * 3), b = bandWater(x + nx * 3, z + nz * 3);
      r.boundaryM += stepM;
      if (a) r.insideWaterM += stepM;
      if (b) r.bandWaterM += stepM;
      if (a && b) r.bothM += stepM;
      if (a && !b) r.gapM += stepM;
      if (b && !a) r.bandOnlyM += stepM;
    }
  }
  return r;
}

/**
 * (P2-1040) The river carried across the map's edge: along the boundary every `stepM`, where the map has water just
 * inside (its tiles' water or the river sheet's) and the band's cell just outside is drawn but not water, that cell
 * turns water, and so do the next cells straight out until one is water already, at most `maxCells`: the band's river
 * starts where the map's ends (the warp and OSM put the two a few cells apart). Answers the band cells turned water.
 */
export function continueRiver(bc: BandCells, cell: number, segs: [number, number, number, number][], size: number, insideWater: (x: number, z: number) => boolean, maxCells = 4, stepM = 5): number {
  let n = 0;
  const set = (x: number, z: number): 'water' | 'none' | 'set' => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    const g = bc.cells.get(`${cx}_${cz}`);
    if (!g) return 'none';
    const k = Math.floor((z - cz * cell) / CELL_M) * bc.per + Math.floor((x - cx * cell) / CELL_M);
    const c = g[k] as number;
    if (c === CLASS_NONE) return 'none';
    if (c === CLASS_WATER) return 'water';
    g[k] = CLASS_WATER;
    n++;
    return 'set';
  };
  for (const [mx, mz, nx, nz] of segs) {
    for (let s = -size / 2 + stepM / 2; s < size / 2; s += stepM) {
      const x = mx + (nz !== 0 ? s : 0), z = mz + (nx !== 0 ? s : 0);
      if (!insideWater(x - nx * 3, z - nz * 3)) continue;
      for (let k = 0; k < maxCells; k++) {
        if (set(x + nx * (3 + k * CELL_M), z + nz * (3 + k * CELL_M)) !== 'set') break;
      }
    }
  }
  return n;
}
