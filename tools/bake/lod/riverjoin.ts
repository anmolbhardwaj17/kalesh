// (P2-1040) The Yamuna sheet in the far meshes (pure; build.ts reads game/data/river_sheet.json and calls these):
// the sheet's wet mask (5 m cells, game/world/systems/river_sheet.gd wet), its surface height, the read-time carve of
// the frame ground (river_sheet.gd carve_tile, applied here to the tiles the far meshes are made from) and the check
// that no far ground stands over the water.

export interface WetFile { x0: number; z0: number; g: number; nx: number; nz: number; runs: number[] }
export interface SheetFile { origin: number[]; pos: number[]; idx: number[]; wet?: WetFile; carve?: Record<string, number[]> }

/** The sheet as 5 m cells: runs [row, first, last] (last included), as river_sheet.gd reads them. */
export class WetMask {
  readonly x0: number; readonly z0: number; readonly g: number; readonly nx: number; readonly nz: number;
  readonly bits: Uint8Array;
  constructor(w: WetFile) {
    this.x0 = w.x0; this.z0 = w.z0; this.g = w.g; this.nx = w.nx; this.nz = w.nz;
    this.bits = new Uint8Array(w.nx * w.nz);
    for (let k = 0; k + 2 < w.runs.length; k += 3) {
      const row = (w.runs[k] as number) * w.nx;
      for (let i = w.runs[k + 1] as number; i <= (w.runs[k + 2] as number); i++) this.bits[row + i] = 1;
    }
  }

  /** Is the plan point under the sheet (river_sheet.gd wet)? */
  at(x: number, z: number): boolean {
    const i = Math.floor((x - this.x0) / this.g), j = Math.floor((z - this.z0) / this.g);
    return i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.bits[j * this.nx + i] === 1;
  }

  /** The centres of every wet cell, [x, z] world metres. */
  cells(): [number, number][] {
    const out: [number, number][] = [];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      if (this.bits[j * this.nx + i] === 1) out.push([this.x0 + (i + 0.5) * this.g, this.z0 + (j + 0.5) * this.g]);
    }
    return out;
  }
}

/** The sheet's water surface height at a plan point (NaN off the sheet): its triangles binned in BIN_M squares. */
export class SheetHeight {
  private readonly bins = new Map<string, number[]>();
  private readonly p: Float64Array;
  private readonly idx: number[];
  static readonly BIN_M = 50;
  constructor(s: SheetFile) {
    const [ox, oy, oz] = [s.origin[0] ?? 0, s.origin[1] ?? 0, s.origin[2] ?? 0];
    this.p = new Float64Array(s.pos.length);
    for (let i = 0; i < s.pos.length; i += 3) { this.p[i] = (s.pos[i] as number) + ox; this.p[i + 1] = (s.pos[i + 1] as number) + oy; this.p[i + 2] = (s.pos[i + 2] as number) + oz; }
    this.idx = s.idx;
    const B = SheetHeight.BIN_M;
    for (let t = 0; t + 2 < s.idx.length; t += 3) {
      let xa = Infinity, xb = -Infinity, za = Infinity, zb = -Infinity;
      for (let q = 0; q < 3; q++) {
        const v = (s.idx[t + q] as number) * 3;
        xa = Math.min(xa, this.p[v] as number); xb = Math.max(xb, this.p[v] as number);
        za = Math.min(za, this.p[v + 2] as number); zb = Math.max(zb, this.p[v + 2] as number);
      }
      for (let j = Math.floor(za / B); j <= Math.floor(zb / B); j++) for (let i = Math.floor(xa / B); i <= Math.floor(xb / B); i++) {
        const k = `${i}_${j}`;
        const l = this.bins.get(k);
        if (l) l.push(t); else this.bins.set(k, [t]);
      }
    }
  }

  at(x: number, z: number): number {
    const B = SheetHeight.BIN_M;
    let best = NaN;
    for (const t of this.bins.get(`${Math.floor(x / B)}_${Math.floor(z / B)}`) ?? []) {
      const y = triHeight(this.p, (this.idx[t] as number) * 3, (this.idx[t + 1] as number) * 3, (this.idx[t + 2] as number) * 3, x, z);
      if (!Number.isNaN(y) && !(y <= best)) best = y;
    }
    return best;
  }
}

/** The height of triangle (a, b, c) (offsets into p, x y z) at (x, z), NaN outside it (edges included). */
export function triHeight(p: ArrayLike<number>, a: number, b: number, c: number, x: number, z: number): number {
  const ax = p[a] as number, az = p[a + 2] as number, bx = p[b] as number, bz = p[b + 2] as number, cx = p[c] as number, cz = p[c + 2] as number;
  const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(d) < 1e-12) return NaN;
  const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
  const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
  const w = 1 - u - v;
  const e = -1e-9;
  if (u < e || v < e || w < e) return NaN;
  return u * (p[a + 1] as number) + v * (p[b + 1] as number) + w * (p[c + 1] as number);
}

/** The cm key of a tile-local coordinate as the sheet bake keyed it (JavaScript Math.round, river_sheet.gd _cm). */
export function cm(v: number): number {
  return Math.floor(v * 100 + 0.5);
}

/** One tile's carve list (x, y, z, new y in cm, four a vertex) as a map from "x,y,z" to the new y in metres. */
export function carveMap(list: number[]): Map<string, number> {
  const m = new Map<string, number>();
  for (let k = 0; k + 3 < list.length; k += 4) m.set(`${list[k]},${list[k + 1]},${list[k + 2]}`, (list[k + 3] as number) / 100);
  return m;
}

/** Lowers the vertices of `pos` (tile-local metres, x y z) the carve names, in place; answers how many moved. */
export function carveVerts(pos: Float32Array, carve: Map<string, number>): number {
  let n = 0;
  for (let i = 0; i + 2 < pos.length; i += 3) {
    const y = carve.get(`${cm(pos[i] as number)},${cm(pos[i + 1] as number)},${cm(pos[i + 2] as number)}`);
    if (y === undefined) continue;
    pos[i + 1] = y;
    n++;
  }
  return n;
}

/**
 * The far ground under the sheet: every wet cell of a ground grid (cells of `g` metres from x0, z0, row major, the
 * same 5 m cells as the mask) at most `underM` under the water and of `waterKind`, and its `ring` cells round (their
 * kind kept) as low. The far meshes take ground heights bilinear over cell centres on quads up to 25 m (shells) or
 * 100 m (skyline) a side, so a corner on the line between a wet cell and its dry neighbour would stand over the water
 * the carve lowered; with the ring every height the water's quads read is under it. Answers the cells moved down.
 */
export function sinkUnderSheet(grid: { x0: number; z0: number; g: number; nx: number; nz: number }, low: Float32Array, kind: Uint8Array, wet: WetMask, sheet: SheetHeight, waterKind: number, underM: number, ring = 1): { cells: number; lowered: number; ringLowered: number; maxM: number } {
  let cells = 0, lowered = 0, ringLowered = 0, maxM = 0;
  const wetK = new Set<number>();
  const tops = new Map<number, number>();
  for (const [x, z] of wet.cells()) {
    const i = Math.floor((x - grid.x0) / grid.g), j = Math.floor((z - grid.z0) / grid.g);
    if (i < 0 || j < 0 || i >= grid.nx || j >= grid.nz) continue;
    const y = sheet.at(x, z);
    if (Number.isNaN(y)) continue;
    const k = j * grid.nx + i;
    cells++;
    kind[k] = waterKind;
    wetK.add(k);
    for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= grid.nx || jj >= grid.nz) continue;
      const q = jj * grid.nx + ii;
      const t = tops.get(q);
      if (t === undefined || y - underM < t) tops.set(q, y - underM);
    }
  }
  for (const [k, top] of tops) {
    if ((low[k] as number) <= top) continue;
    maxM = Math.max(maxM, (low[k] as number) - top);
    low[k] = top;
    if (wetK.has(k)) lowered++; else ringLowered++;
  }
  return { cells, lowered, ringLowered, maxM: Math.round(maxM * 100) / 100 };
}

/**
 * The check: the far mesh's ground (triangles whose first vertex colour is one of `groundRgb`) against the water at the
 * given wet cell centres [x, z, sheet y]: a point where the drawn ground stands more than `tolM` over the water.
 * Positions are relative to `origin`. Answers {samples (wet points under a ground triangle), over, worstM}.
 */
export function groundOverWater(m: { pos: number[]; idx: number[]; col: number[] }, origin: ArrayLike<number>, pts: [number, number, number][], groundRgb: [number, number, number][], tolM = 0.02): { samples: number; over: number; worstM: number } {
  const r = { samples: 0, over: 0, worstM: 0 };
  if (pts.length === 0) return r;
  const ox = origin[0] as number, oy = origin[1] as number, oz = origin[2] as number;
  const isGround = (v: number): boolean => groundRgb.some((c) => m.col[v * 4] === c[0] && m.col[v * 4 + 1] === c[1] && m.col[v * 4 + 2] === c[2]);
  const p = new Float64Array(m.pos.length);
  for (let i = 0; i < m.pos.length; i += 3) { p[i] = (m.pos[i] as number) + ox; p[i + 1] = (m.pos[i + 1] as number) + oy; p[i + 2] = (m.pos[i + 2] as number) + oz; }
  const seen = new Uint8Array(pts.length);
  for (let t = 0; t + 2 < m.idx.length; t += 3) {
    const a = m.idx[t] as number, b = m.idx[t + 1] as number, c = m.idx[t + 2] as number;
    if (!isGround(a)) continue;
    const xa = Math.min(p[a * 3] as number, p[b * 3] as number, p[c * 3] as number), xb = Math.max(p[a * 3] as number, p[b * 3] as number, p[c * 3] as number);
    const za = Math.min(p[a * 3 + 2] as number, p[b * 3 + 2] as number, p[c * 3 + 2] as number), zb = Math.max(p[a * 3 + 2] as number, p[b * 3 + 2] as number, p[c * 3 + 2] as number);
    for (let q = 0; q < pts.length; q++) {
      const [x, z, wy] = pts[q] as [number, number, number];
      if (x < xa || x > xb || z < za || z > zb) continue;
      const y = triHeight(p, a * 3, b * 3, c * 3, x, z);
      if (Number.isNaN(y)) continue;
      if (!seen[q]) { seen[q] = 1; r.samples++; }
      if (y > wy + tolM) {
        if (seen[q] === 1) { seen[q] = 2; r.over++; }
        r.worstM = Math.max(r.worstM, Math.round((y - wy) * 100) / 100);
      }
    }
  }
  return r;
}
