// See-through seams of a whole tile set (P2-231, the gate behind OWNER_EYE "a known underpass is an underpass again,
// with its walls"). A seam: two neighbouring points of the lowest drawn surface that looks up differ in height and no
// face stands between them, so a player sees under the ground there (the sky colour through the world). The rule of
// `tools/bake/report/seams.mjs` (P2-192, one place at a time), run on every tile: the lowest face that looks up on a
// 0.25 m grid of the world, then for every pair of neighbours with a step of 0.3 m or more three level rays (at a
// quarter, a half and three quarters of the step) from over the lower point to under the higher one. A ray that meets
// no face at all (front or back, drawn meshes of the tile and its eight neighbours) is a seam.
// A face under the terrain with no roof between the two is buried and no surface: the water sheet that runs on under
// its bank, a slab the ground covers (nobody is ever under the ground there; a tunnel has its ceiling and counts).
// Under a roof (a tunnel's ceiling, a deck) the step is looked at up to the roof only: over it is solid. The roof of
// a building or a landmark's massing is no surface (nobody is inside the shell).
// Pure: the caller reads the tiles.

/** Grid step (m). */
export const SEAM_CELL_M = 0.25;
/** A step this high or higher between two neighbours needs a face between them (m). */
export const SEAM_MIN_M = 0.3;
/** Materials of the terrain (terrain/build.ts GROUND_MATERIALS without the water sheet): what buries a face under it. */
export const SEAM_GROUND: ReadonlySet<string> = new Set(['ground', 'lawn', 'plot', 'bed', 'forecourt', 'pad', 'wallbase', 'moat', 'walkway']);
/** Shells nobody enters (a building, a landmark's massing): their roofs are no surface, a hole in the floor inside one is not seen. */
export const SEAM_SHELLS: ReadonlySet<string> = new Set(['building', 'landmark']);
const FACE_GRID_M = 2;

/** The drawn faces of one tile in world metres: nine numbers per face, its material number, whether its front looks up. */
export interface SeamTile {
  tx: number;
  tz: number;
  p: Float64Array;
  mat: Uint8Array;
  up: Uint8Array;
}

export interface SeamSite {
  /** Pairs of the site (joined within 1 m). */
  pairs: number;
  /** Its first pair, world metres, and the two surfaces there. */
  at: [number, number];
  low: string;
  high: string;
  stepM: number;
  tile: string;
}

export interface SeamResult {
  cellM: number;
  minM: number;
  tiles: number;
  /** Neighbour pairs with a step of `minM` or more; of them, pairs with no face between: the seams. */
  steps: number;
  pairs: number;
  bySize: Record<string, number>;
  /** The seams joined into places, the largest first (the first 40). */
  sites: SeamSite[];
  /** Every place (not written into reports: `sites` is). */
  all?: SeamSite[];
  siteCount: number;
}

interface MeshLike {
  material: string;
  pos: ArrayLike<number>;
  idx: ArrayLike<number>;
}

/** The faces of a decoded tile for the scan. `mats` is the shared material table (filled as tiles come). */
export function seamTile(c: { tx: number; tz: number; origin: readonly [number, number, number]; meshes: readonly MeshLike[] }, mats: string[]): SeamTile {
  let n = 0;
  for (const m of c.meshes) n += Math.floor(m.idx.length / 3);
  const p = new Float64Array(n * 9);
  const mat = new Uint8Array(n);
  const up = new Uint8Array(n);
  const [ox, oy, oz] = c.origin;
  let f = 0;
  for (const m of c.meshes) {
    let mi = mats.indexOf(m.material);
    if (mi < 0) mi = mats.push(m.material) - 1;
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const o = f * 9;
      for (let j = 0; j < 3; j++) {
        const i = (m.idx[k + j] as number) * 3;
        p[o + j * 3] = (m.pos[i] as number) + ox;
        p[o + j * 3 + 1] = (m.pos[i + 1] as number) + oy;
        p[o + j * 3 + 2] = (m.pos[i + 2] as number) + oz;
      }
      // front face up, as tile/checks.ts TriSet reads it
      const ny = -(((p[o + 5] as number) - (p[o + 2] as number)) * ((p[o + 6] as number) - (p[o] as number)) - ((p[o + 3] as number) - (p[o] as number)) * ((p[o + 8] as number) - (p[o + 2] as number)));
      up[f] = ny > 1e-9 ? 1 : 0;
      mat[f] = mi;
      f++;
    }
  }
  return { tx: c.tx, tz: c.tz, p, mat, up };
}

/** A raw seam pair of one tile: the middle of the pair, the two surfaces, the step. */
export interface SeamPair {
  x: number;
  z: number;
  low: number;
  high: number;
  stepM: number;
}

/**
 * The seams of one tile. `around`: the tile itself and the neighbours that exist (any order). `ground`: material
 * numbers of the ground. A pair belongs to the tile of its first point, so a tile set counts every pair once.
 */
export function tileSeams(tx: number, tz: number, size: number, around: readonly SeamTile[], ground: ReadonlySet<number>, minM = SEAM_MIN_M, shells: ReadonlySet<number> = new Set()): { steps: number; pairs: SeamPair[] } {
  const n = Math.round(size / SEAM_CELL_M);
  const N = n + 1;
  const bx = tx * size;
  const bz = tz * size;
  // the lowest face that looks up at every grid point. First the terrain alone, then the highest face that looks
  // down under it (a roof), then everything else: a face under the terrain with no roof between is buried.
  const low = new Float32Array(N * N).fill(Infinity);
  const lowMat = new Uint8Array(N * N);
  const gnd = new Float32Array(N * N).fill(Infinity);
  const roof = new Float32Array(N * N).fill(-Infinity);
  // a grid point is exact in float64 (a multiple of 0.25): the raster reads the same height in both tiles that share it
  // the lowest face that looks down over the surface: the roof of the room a player stands in there
  const lid = new Float32Array(N * N).fill(Infinity);
  const raster = (t: SeamTile, pass: 0 | 1 | 2 | 3): void => {
    const p = t.p;
    for (let f = 0; f < t.up.length; f++) {
      const isG = ground.has(t.mat[f] as number);
      if (pass === 1 || pass === 3 ? t.up[f] === 1 : !t.up[f] || isG !== (pass === 0)) continue;
      // the roof of a shell nobody enters is no surface (its walls still stop a ray)
      if (pass === 2 && shells.has(t.mat[f] as number)) continue;
      const o = f * 9;
      const ax = p[o] as number, ay = p[o + 1] as number, az = p[o + 2] as number;
      const qx = p[o + 3] as number, qy = p[o + 4] as number, qz = p[o + 5] as number;
      const cx = p[o + 6] as number, cy = p[o + 7] as number, cz = p[o + 8] as number;
      const d = (qz - cz) * (ax - cx) + (cx - qx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, qx, cx) - bx) / SEAM_CELL_M));
      const i1 = Math.min(n, Math.floor((Math.max(ax, qx, cx) - bx) / SEAM_CELL_M));
      const j0 = Math.max(0, Math.ceil((Math.min(az, qz, cz) - bz) / SEAM_CELL_M));
      const j1 = Math.min(n, Math.floor((Math.max(az, qz, cz) - bz) / SEAM_CELL_M));
      for (let j = j0; j <= j1; j++) {
        const z = bz + j * SEAM_CELL_M;
        for (let i = i0; i <= i1; i++) {
          const x = bx + i * SEAM_CELL_M;
          const l1 = ((qz - cz) * (x - cx) + (cx - qx) * (z - cz)) / d;
          if (l1 < -1e-9) continue;
          const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
          if (l2 < -1e-9 || 1 - l1 - l2 < -1e-9) continue;
          const y = l1 * ay + l2 * qy + (1 - l1 - l2) * cy;
          const k = j * N + i;
          if (pass === 0) {
            if (y < (gnd[k] as number)) {
              gnd[k] = y;
              low[k] = y;
              lowMat[k] = t.mat[f] as number;
            }
          } else if (pass === 1) {
            if (y < (gnd[k] as number) && y > (roof[k] as number)) roof[k] = y;
          } else if (pass === 3) {
            if (y > (low[k] as number) + LID_MIN_M && y < (lid[k] as number)) lid[k] = y;
          } else if (y < (low[k] as number) && ((gnd[k] as number) === Infinity || y >= (gnd[k] as number) - BURIED_M || (roof[k] as number) > y)) {
            low[k] = y;
            lowMat[k] = t.mat[f] as number;
          }
        }
      }
    }
  };
  for (const t of around) raster(t, 0);
  for (const t of around) raster(t, 1);
  for (const t of around) raster(t, 2);
  for (const t of around) raster(t, 3);
  // candidate pairs first: most tiles have few
  const cand: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * N + i;
      const a = low[k] as number;
      if (a === Infinity) continue;
      const r = low[k + 1] as number;
      if (r !== Infinity && Math.abs(a - r) >= minM) cand.push(k, k + 1);
      const s = low[k + N] as number;
      if (s !== Infinity && Math.abs(a - s) >= minM) cand.push(k, k + N);
    }
  }
  const pairs: SeamPair[] = [];
  if (!cand.length) return { steps: 0, pairs };
  // every face (front or back) by plan cell, for the level rays
  const G = FACE_GRID_M;
  const gn = Math.ceil(size / G) + 2;
  const cells: number[][] = new Array(gn * gn);
  const all: { t: SeamTile; f: number }[] = [];
  for (const t of around) {
    const p = t.p;
    for (let f = 0; f < t.up.length; f++) {
      const o = f * 9;
      const x0 = Math.min(p[o] as number, p[o + 3] as number, p[o + 6] as number);
      const x1 = Math.max(p[o] as number, p[o + 3] as number, p[o + 6] as number);
      const z0 = Math.min(p[o + 2] as number, p[o + 5] as number, p[o + 8] as number);
      const z1 = Math.max(p[o + 2] as number, p[o + 5] as number, p[o + 8] as number);
      const gi0 = Math.max(0, Math.floor((x0 - bx) / G) + 1);
      const gi1 = Math.min(gn - 1, Math.floor((x1 - bx) / G) + 1);
      const gj0 = Math.max(0, Math.floor((z0 - bz) / G) + 1);
      const gj1 = Math.min(gn - 1, Math.floor((z1 - bz) / G) + 1);
      if (gi1 < gi0 || gj1 < gj0) continue;
      const id = all.push({ t, f }) - 1;
      for (let gj = gj0; gj <= gj1; gj++) {
        for (let gi = gi0; gi <= gi1; gi++) {
          const c = gj * gn + gi;
          (cells[c] ??= []).push(id);
        }
      }
    }
  }
  const cellOf = (x: number, z: number): number => (Math.floor((z - bz) / G) + 1) * gn + Math.floor((x - bx) / G) + 1;
  const hit = (id: number, ax: number, ay: number, az: number, dx: number, dz: number): boolean => {
    const { t, f } = all[id] as { t: SeamTile; f: number };
    const p = t.p;
    const o = f * 9;
    const p0x = p[o] as number, p0y = p[o + 1] as number, p0z = p[o + 2] as number;
    const e1x = (p[o + 3] as number) - p0x, e1y = (p[o + 4] as number) - p0y, e1z = (p[o + 5] as number) - p0z;
    const e2x = (p[o + 6] as number) - p0x, e2y = (p[o + 7] as number) - p0y, e2z = (p[o + 8] as number) - p0z;
    // d = (dx, 0, dz): h = d x e2
    const hx = -dz * e2y;
    const hy = dz * e2x - dx * e2z;
    const hz = dx * e2y;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) return false;
    const sx = ax - p0x, sy = ay - p0y, sz = az - p0z;
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < -1e-6 || u > 1 + 1e-6) return false;
    const qx = sy * e1z - sz * e1y;
    const qy = sz * e1x - sx * e1z;
    const qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dz * qz) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) return false;
    const tt = (e2x * qx + e2y * qy + e2z * qz) / det;
    return tt >= 0 && tt <= 1;
  };
  const blocked = (ax: number, y: number, az: number, qx: number, qz: number): boolean => {
    const c0 = cellOf(ax, az);
    const c1 = cellOf(qx, qz);
    const l0 = cells[c0];
    if (l0) for (const id of l0) if (hit(id, ax, y, az, qx - ax, qz - az)) return true;
    if (c1 !== c0) {
      const l1 = cells[c1];
      if (l1) for (const id of l1) if (hit(id, ax, y, az, qx - ax, qz - az)) return true;
    }
    return false;
  };
  for (let c = 0; c < cand.length; c += 2) {
    const ka = cand[c] as number;
    const kb = cand[c + 1] as number;
    const ya = low[ka] as number;
    const yb = low[kb] as number;
    const lo = ya < yb ? ka : kb;
    const hi = ya < yb ? kb : ka;
    const lx = bx + (lo % N) * SEAM_CELL_M, lz = bz + Math.floor(lo / N) * SEAM_CELL_M;
    const hx = bx + (hi % N) * SEAM_CELL_M, hz = bz + Math.floor(hi / N) * SEAM_CELL_M;
    const y0 = Math.min(ya, yb);
    // under a roof the room ends at the roof: the slab between a tunnel's ceiling and the ground over it is no gap
    const dy = Math.min(Math.abs(ya - yb), (lid[lo] as number) - y0);
    if (dy < minM) continue;
    let open = false;
    for (const f of [0.25, 0.5, 0.75]) {
      if (!blocked(lx, y0 + dy * f, lz, hx, hz)) {
        open = true;
        break;
      }
    }
    if (open) pairs.push({ x: (lx + hx) / 2, z: (lz + hz) / 2, low: lowMat[lo] as number, high: lowMat[hi] as number, stepM: dy });
  }
  return { steps: cand.length / 2, pairs };
}

/** A face that looks down counts as a roof over a surface from this far over it (m): nearer, it is the underside of a slab lying on it. */
export const LID_MIN_M = 1;
/** A face this far under the terrain or more, with no roof between, is buried (m): nearer, it is a surface the ground meets. */
export const BURIED_M = 0.02;

/** Joins the pairs of a tile set into places and counts them. `pairs` in tile order (the caller's own, kept). */
export function seamResult(tiles: number, steps: number, pairs: readonly (SeamPair & { tile: string })[], mats: readonly string[], minM = SEAM_MIN_M): SeamResult {
  const bySize: Record<string, number> = {};
  for (const p of pairs) {
    const k = p.stepM < 0.5 ? 'under0.5m' : p.stepM < 1 ? '0.5to1m' : p.stepM < 2 ? '1to2m' : 'over2m';
    bySize[k] = (bySize[k] ?? 0) + 1;
  }
  // joined within 1 m (a 1 m grid of the pairs, 8 neighbours)
  const cellOf = (p: SeamPair): string => `${Math.floor(p.x)},${Math.floor(p.z)}`;
  const byCell = new Map<string, number[]>();
  pairs.forEach((p, i) => {
    const k = cellOf(p);
    let l = byCell.get(k);
    if (!l) byCell.set(k, (l = []));
    l.push(i);
  });
  const seen = new Uint8Array(pairs.length);
  const sites: SeamSite[] = [];
  for (let i = 0; i < pairs.length; i++) {
    if (seen[i]) continue;
    seen[i] = 1;
    const stack = [i];
    let count = 0;
    let worst = pairs[i] as SeamPair & { tile: string };
    while (stack.length) {
      const q = pairs[stack.pop() as number] as SeamPair & { tile: string };
      count++;
      if (q.stepM > worst.stepM) worst = q;
      const gx = Math.floor(q.x);
      const gz = Math.floor(q.z);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const j of byCell.get(`${gx + dx},${gz + dz}`) ?? []) {
            if (seen[j]) continue;
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
    }
    const first = pairs[i] as SeamPair & { tile: string };
    sites.push({ pairs: count, at: [Math.round(first.x * 100) / 100, Math.round(first.z * 100) / 100], low: mats[worst.low] ?? '?', high: mats[worst.high] ?? '?', stepM: Math.round(worst.stepM * 100) / 100, tile: first.tile });
  }
  const sorted = [...sites].sort((a, b) => b.pairs - a.pairs || a.at[0] - b.at[0] || a.at[1] - b.at[1]);
  return { cellM: SEAM_CELL_M, minM, tiles, steps, pairs: pairs.length, bySize, sites: sorted.slice(0, 40), siteCount: sites.length, all: sorted };
}

/**
 * The seams of a tile set. `ids`: every tile as [tx, tz]; `load`: the faces of one tile (called once per tile, kept
 * for three rows of tiles at a time); `only`: the tiles to count (their neighbours are still read).
 */
export function scanSeams(ids: readonly (readonly [number, number])[], size: number, load: (tx: number, tz: number, mats: string[]) => SeamTile, minM = SEAM_MIN_M, only?: (tx: number, tz: number) => boolean): SeamResult {
  const mats: string[] = [];
  const have = new Set(ids.map(([x, z]) => `${x}_${z}`));
  const order = [...ids].filter(([x, z]) => !only || only(x, z)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const cache = new Map<string, SeamTile>();
  const get = (x: number, z: number): SeamTile | null => {
    const k = `${x}_${z}`;
    if (!have.has(k)) return null;
    let t = cache.get(k);
    if (!t) cache.set(k, (t = load(x, z, mats)));
    return t;
  };
  const pairs: (SeamPair & { tile: string })[] = [];
  let steps = 0;
  let row = NaN;
  for (const [tx, tz] of order) {
    if (tz !== row) {
      row = tz;
      for (const k of [...cache.keys()]) if (Number(k.split('_')[1]) < tz - 1) cache.delete(k);
    }
    const around: SeamTile[] = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const t = get(tx + dx, tz + dz);
      if (t) around.push(t);
    }
    const ground = new Set<number>();
    const shells = new Set<number>();
    mats.forEach((m, i) => {
      if (SEAM_GROUND.has(m)) ground.add(i);
      if (SEAM_SHELLS.has(m)) shells.add(i);
    });
    const r = tileSeams(tx, tz, size, around, ground, minM, shells);
    steps += r.steps;
    for (const p of r.pairs) pairs.push({ ...p, tile: `${tx}_${tz}` });
  }
  return seamResult(order.length, steps, pairs, mats, minM);
}
