// The far rings of the city (P2-012, TECH.md "Rendering of the city (LD1)", "Streaming (ST1)"): block shells per 250 m
// tile for the shells ring (to about 900 m) and one skyline mesh per 1 km cell (always loaded), made offline from the
// baked tiles. Pure: tools/bake/lod/build.ts reads the tile folder and writes the files.
//
// The method is a height field, not a decimation: the roofs of the tile's `building` mesh are rasterised onto a grid
// (the highest roof over each cell centre, with the wall colour the shell carries in UV2), the grid is cut into
// rectangles of one height and colour (greedy merge) and each rectangle is drawn as its top, with walls only where
// the next cell is lower. The ground under them is one world grid of the lowest drawn surface (so a flyover deck does
// not lift it) coloured by the surface kind (road over water over green over paved over bare), cut into rectangles of
// one kind whose corners take their height from the same world grid: neighbouring tiles and the skyline share one
// ground, with no seam. The map is drawn, never moved: every vertex comes from the baked tile meshes.
//
// Coordinates: east +X, north -Z, up +Y, metres. Front faces wind clockwise (Godot), checked against each normal.

/** One far mesh: positions and normals (x, y, z per vertex), colours (r, g, b, a bytes per vertex), triangles. */
export interface FarMesh {
  pos: number[];
  nrm: number[];
  col: number[];
  idx: number[];
}

export function emptyMesh(): FarMesh {
  return { pos: [], nrm: [], col: [], idx: [] };
}

type V3 = [number, number, number];

/** Adds a quad (four corners in order round its edge) facing `n`; the winding is chosen so the front is `n` (Godot: clockwise). */
export function quad(m: FarMesh, p: V3[], n: V3, rgb: V3): void {
  const base = m.pos.length / 3;
  for (const q of p) {
    m.pos.push(q[0], q[1], q[2]);
    m.nrm.push(n[0], n[1], n[2]);
    m.col.push(rgb[0], rgb[1], rgb[2], 255);
  }
  // cross(p1 - p0, p2 - p0) points away from the front for a clockwise front face
  const [a, b, c] = p as [V3, V3, V3];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  if (cx * n[0] + cy * n[1] + cz * n[2] < 0) m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  else m.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

// ---- surface kinds of the ground

export const KIND_NONE = 0;
export const KIND_BARE = 1;
export const KIND_PAVED = 2;
export const KIND_GREEN = 3;
export const KIND_WATER = 4;
export const KIND_ROAD = 5;
/** The tile mesh materials that are ground, by kind; a higher kind wins a cell (a road over the plot under it). */
export const GROUND_KINDS: Record<string, number> = {
  ground: KIND_BARE, plot: KIND_BARE, railbed: KIND_BARE, moat: KIND_BARE,
  footpath: KIND_PAVED, kerb: KIND_PAVED, forecourt: KIND_PAVED, pad: KIND_PAVED, walkway: KIND_PAVED, chowk: KIND_PAVED, platform: KIND_PAVED,
  lawn: KIND_GREEN, bed: KIND_GREEN, planter: KIND_GREEN, median: KIND_GREEN,
  water: KIND_WATER,
  road: KIND_ROAD, parking: KIND_ROAD, joint: KIND_ROAD, gore: KIND_ROAD, marking: KIND_ROAD,
};
/** Far colours of the kinds (sRGB bytes), the stand-in colours of game/world/systems/tile_mesh.gd a step toward the haze. */
export const KIND_RGB: Record<number, V3> = {
  [KIND_BARE]: [152, 140, 112],
  [KIND_PAVED]: [164, 156, 142],
  [KIND_GREEN]: [98, 122, 74],
  [KIND_WATER]: [70, 86, 80],
  [KIND_ROAD]: [72, 72, 76],
};
/** Materials drawn as building blocks in the far rings (the kit landmarks keep their own far levels). */
export const BLOCK_MATERIALS = new Set(['building']);
/** A surface this far over the lowest one in a ground cell is a deck or a roof, not the ground. */
export const DECK_M = 1.5;

// ---- the world ground grid

/** A grid of square cells over the world: cell (i, j) covers x0 + i g .. x0 + (i + 1) g, z0 + j g .. */
export class Grid {
  readonly x0: number;
  readonly z0: number;
  readonly g: number;
  readonly nx: number;
  readonly nz: number;
  constructor(x0: number, z0: number, g: number, nx: number, nz: number) {
    this.x0 = x0;
    this.z0 = z0;
    this.g = g;
    this.nx = nx;
    this.nz = nz;
  }
  /** Calls `fn(cell index, y)` for every cell centre inside the triangle (x, z of its corners; y on its plane). */
  raster(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, fn: (k: number, y: number) => void): void {
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) return;
    const g = this.g;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - this.x0) / g - 0.5));
    const i1 = Math.min(this.nx - 1, Math.floor((Math.max(ax, bx, cx) - this.x0) / g - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - this.z0) / g - 0.5));
    const j1 = Math.min(this.nz - 1, Math.floor((Math.max(az, bz, cz) - this.z0) / g - 0.5));
    let hit = false;
    for (let j = j0; j <= j1; j++) {
      const z = this.z0 + (j + 0.5) * g;
      for (let i = i0; i <= i1; i++) {
        const x = this.x0 + (i + 0.5) * g;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-7 || l2 < -1e-7 || l3 < -1e-7) continue;
        hit = true;
        fn(j * this.nx + i, l1 * ay + l2 * by + l3 * cy);
      }
    }
    // a triangle smaller than a cell still marks the cell of its centre (a small roof never vanishes)
    if (!hit) {
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3;
      const i = Math.floor((mx - this.x0) / g), j = Math.floor((mz - this.z0) / g);
      if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) fn(j * this.nx + i, (ay + by + cy) / 3);
    }
  }
}

/** The ground of the whole folder: the lowest ground surface height and its kind per cell, holes filled. */
export class Ground {
  readonly grid: Grid;
  readonly low: Float32Array;
  readonly kind: Uint8Array;
  constructor(grid: Grid) {
    this.grid = grid;
    this.low = new Float32Array(grid.nx * grid.nz).fill(Infinity);
    this.kind = new Uint8Array(grid.nx * grid.nz);
  }

  /** Pass 1: the lowest ground surface. `pos` in world metres, `idx` triangles. */
  addLow(pos: ArrayLike<number>, idx: ArrayLike<number>): void {
    eachTri(pos, idx, (a, b, c) => {
      this.grid.raster(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], (k, y) => {
        if (y < (this.low[k] as number)) this.low[k] = y;
      });
    });
  }

  /** Pass 2: the kind, the highest kind among the surfaces within DECK_M of the lowest. */
  addKind(pos: ArrayLike<number>, idx: ArrayLike<number>, kind: number): void {
    eachTri(pos, idx, (a, b, c) => {
      this.grid.raster(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], (k, y) => {
        if (y <= (this.low[k] as number) + DECK_M && kind > (this.kind[k] as number)) this.kind[k] = kind;
      });
    });
  }

  /** Fills the cells no surface covers from their neighbours (a few rings), the rest with the nearest filled height (the
   * mean only when no cell has one). */
  fill(): void {
    const { nx, nz } = this.grid;
    let sum = 0, n = 0;
    for (const v of this.low) if (Number.isFinite(v)) { sum += v; n++; }
    const mean = n > 0 ? sum / n : 0;
    for (let pass = 0; pass < 8; pass++) {
      const next = Float32Array.from(this.low);
      let left = 0;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (Number.isFinite(this.low[k] as number)) continue;
        let s = 0, c = 0;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          const v = this.low[jj * nx + ii] as number;
          if (Number.isFinite(v)) { s += v; c++; }
        }
        if (c > 0) next[k] = s / c;
        else left++;
      }
      this.low.set(next);
      if (left === 0) break;
    }
    // (P2-1023) the rest takes the height of the nearest cell that has one (a breadth-first walk out from every
    // filled cell), not the mean: past a map edge tile's ground (the edge polygon cuts the tile square) the band's
    // edge heights (build.ts edge) read here, and the mean stood the band up to 16 m over or under the map's end
    const queue = new Int32Array(this.low.length);
    let head = 0, tail = 0;
    for (let k = 0; k < this.low.length; k++) if (Number.isFinite(this.low[k] as number)) queue[tail++] = k;
    while (head < tail) {
      const k = queue[head++] as number;
      const i = k % nx, v = this.low[k] as number;
      const near = [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx];
      for (const q of near) {
        if (q < 0 || q >= this.low.length || Number.isFinite(this.low[q] as number)) continue;
        this.low[q] = v;
        queue[tail++] = q;
      }
    }
    for (let k = 0; k < this.low.length; k++) {
      if (!Number.isFinite(this.low[k] as number)) this.low[k] = mean;
      if (this.kind[k] === KIND_NONE) this.kind[k] = KIND_BARE;
    }
  }

  /** The ground height at a world point: bilinear over the cell centres. */
  at(x: number, z: number): number {
    const { x0, z0, g, nx, nz } = this.grid;
    const fx = Math.min(Math.max((x - x0) / g - 0.5, 0), nx - 1);
    const fz = Math.min(Math.max((z - z0) / g - 0.5, 0), nz - 1);
    const i = Math.min(Math.floor(fx), nx - 2 < 0 ? 0 : nx - 2), j = Math.min(Math.floor(fz), nz - 2 < 0 ? 0 : nz - 2);
    const tx = Math.min(fx - i, 1), tz = Math.min(fz - j, 1);
    const i1 = Math.min(i + 1, nx - 1), j1 = Math.min(j + 1, nz - 1);
    const h00 = this.low[j * nx + i] as number, h10 = this.low[j * nx + i1] as number;
    const h01 = this.low[j1 * nx + i] as number, h11 = this.low[j1 * nx + i1] as number;
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  /** The kind of the cell at a world point (KIND_NONE outside the grid). */
  kindAt(x: number, z: number): number {
    const { x0, z0, g, nx, nz } = this.grid;
    const i = Math.floor((x - x0) / g), j = Math.floor((z - z0) / g);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return KIND_NONE;
    return this.kind[j * nx + i] as number;
  }
}

function eachTri(pos: ArrayLike<number>, idx: ArrayLike<number>, fn: (a: V3, b: V3, c: V3) => void): void {
  const p = (k: number): V3 => [pos[k * 3] as number, pos[k * 3 + 1] as number, pos[k * 3 + 2] as number];
  for (let t = 0; t + 2 < idx.length; t += 3) fn(p(idx[t] as number), p(idx[t + 1] as number), p(idx[t + 2] as number));
}

// ---- greedy rectangles

export interface Rect {
  i: number;
  j: number;
  w: number;
  h: number;
  key: number;
}

/** Cuts a grid of keys (-1 empty) into rectangles of one key: rows first, then grown down while the whole row matches. */
export function greedyRects(nx: number, nz: number, key: (k: number) => number): Rect[] {
  const done = new Uint8Array(nx * nz);
  const out: Rect[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k0 = j * nx + i;
      if (done[k0]) continue;
      const v = key(k0);
      if (v < 0) continue;
      let w = 1;
      while (i + w < nx && !done[k0 + w] && key(k0 + w) === v) w++;
      let h = 1;
      grow: while (j + h < nz) {
        const row = (j + h) * nx + i;
        for (let d = 0; d < w; d++) if (done[row + d] || key(row + d) !== v) break grow;
        h++;
      }
      for (let jj = j; jj < j + h; jj++) for (let ii = i; ii < i + w; ii++) done[jj * nx + ii] = 1;
      out.push({ i, j, w, h, key: v });
    }
  }
  return out;
}

// ---- blocks

/** Settings of one far level: building grid, height step, ground grid (a multiple of the world ground grid). */
export interface LevelSpec {
  /** Building cell side in metres. */
  blockM: number;
  /** Roof heights are rounded to this step. */
  stepM: number;
  /** Ground cell side in metres. */
  groundM: number;
  /** Walls reach this far under the ground. */
  sinkM: number;
  /** A ground rectangle is split into quads of at most this side so it follows the land. */
  followM: number;
}
export const SHELL_SPEC: LevelSpec = { blockM: 2.5, stepM: 1.0, groundM: 5, sinkM: 1.0, followM: 25 };
export const SKY_SPEC: LevelSpec = { blockM: 8, stepM: 3.0, groundM: 20, sinkM: 2.0, followM: 100 };

/** The wall colour of a shell vertex (UV2 x carries 0xRRGGBB, P2-009) to a 4 bit per channel bucket. */
export function colourBucket(code: number): number {
  const c = Math.max(0, Math.round(code)) & 0xffffff;
  return (((c >> 20) & 15) << 8) | (((c >> 12) & 15) << 4) | ((c >> 4) & 15);
}
export function bucketRgb(b: number): V3 {
  return [(((b >> 8) & 15) << 4) | 8, (((b >> 4) & 15) << 4) | 8, ((b & 15) << 4) | 8];
}
/** A roof seen from far: the wall colour toward a dusty concrete grey. */
export function roofRgb(wall: V3): V3 {
  const grey: V3 = [150, 142, 128];
  return [Math.round(wall[0] * 0.4 + grey[0] * 0.6), Math.round(wall[1] * 0.4 + grey[1] * 0.6), Math.round(wall[2] * 0.4 + grey[2] * 0.6)];
}
/** The colour bucket of a shell without a colour code (stand-in tiles): the stand-in building colour. */
export const DEFAULT_BUCKET = colourBucket(0xc7b394);

/** Building roofs of one far cell: the highest roof per cell and its colour bucket. */
export class Blocks {
  readonly grid: Grid;
  readonly top: Float32Array;
  readonly bucket: Uint16Array;
  constructor(grid: Grid) {
    this.grid = grid;
    this.top = new Float32Array(grid.nx * grid.nz).fill(-Infinity);
    this.bucket = new Uint16Array(grid.nx * grid.nz);
  }
  /** Adds the upward faces of a building mesh (world metres); `code(v)` is the wall colour code of vertex v or -1. */
  add(pos: ArrayLike<number>, idx: ArrayLike<number>, code: (v: number) => number): void {
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const ia = idx[t] as number, ib = idx[t + 1] as number, ic = idx[t + 2] as number;
      const ax = pos[ia * 3] as number, ay = pos[ia * 3 + 1] as number, az = pos[ia * 3 + 2] as number;
      const bx = pos[ib * 3] as number, by = pos[ib * 3 + 1] as number, bz = pos[ib * 3 + 2] as number;
      const cx = pos[ic * 3] as number, cy = pos[ic * 3 + 1] as number, cz = pos[ic * 3 + 2] as number;
      // the face's normal y over its length: roofs and slopes, not walls or soffits
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-9 || Math.abs(ny) / len < 0.3) continue;
      const cc = code(ia);
      const b = cc >= 0 ? colourBucket(cc) : DEFAULT_BUCKET;
      this.grid.raster(ax, ay, az, bx, by, bz, cx, cy, cz, (k, y) => {
        if (y > (this.top[k] as number)) {
          this.top[k] = y;
          this.bucket[k] = b;
        }
      });
    }
  }
}

/**
 * The far mesh of one cell: ground rectangles over [gx0, gx1] x [gz0, gz1] (world metres) and the building blocks,
 * every position relative to `origin`. Blocks no higher than `minTallM` over the ground are left out (a wall or a kiosk
 * reads as ground from far).
 */
export function farMesh(blocks: Blocks, ground: Ground, spec: LevelSpec, origin: V3, area: [number, number, number, number], minTallM = 2.0): FarMesh {
  const m = emptyMesh();
  const [ox, oy, oz] = origin;
  const P = (x: number, y: number, z: number): V3 => [x - ox, y - oy, z - oz];
  // ground: rectangles of one kind on the level's ground grid, corners on the world ground
  const [gx0, gz0, gx1, gz1] = area;
  const gg = spec.groundM;
  const gnx = Math.max(1, Math.round((gx1 - gx0) / gg)), gnz = Math.max(1, Math.round((gz1 - gz0) / gg));
  const kinds = new Int16Array(gnx * gnz);
  for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) kinds[j * gnx + i] = majorityKind(ground, gx0 + i * gg, gz0 + j * gg, gg);
  for (const r of greedyRects(gnx, gnz, (k) => kinds[k] as number)) {
    const xa = gx0 + r.i * gg, xb = gx0 + (r.i + r.w) * gg, za = gz0 + r.j * gg, zb = gz0 + (r.j + r.h) * gg;
    const rgb = KIND_RGB[r.key] ?? (KIND_RGB[KIND_BARE] as V3);
    // a long rectangle takes ground points along its edges every ground cell, so it follows the land
    groundStrip(m, ground, xa, xb, za, zb, spec.followM, rgb, P);
  }
  blockMesh(m, blocks, (x, z) => ground.at(x, z), spec, origin, minTallM);
  return m;
}

/**
 * (P2-1020) The building blocks of a Blocks grid added to `m`: height and colour keys, then tops and the walls down to
 * a lower neighbour or the ground (`groundAt`, world metres). farMesh's blocks, and the backdrop band's (bandblocks.ts).
 */
export function blockMesh(m: FarMesh, blocks: Blocks, groundAt: (x: number, z: number) => number, spec: LevelSpec, origin: V3, minTallM = 2.0): void {
  const [ox, oy, oz] = origin;
  const P = (x: number, y: number, z: number): V3 => [x - ox, y - oy, z - oz];
  const ground = { at: groundAt };
  // blocks: height and colour keys, then tops and the walls down to a lower neighbour or the ground
  const g = blocks.grid;
  const step = spec.stepM;
  const groundAtCell = (k: number): number => ground.at(g.x0 + ((k % g.nx) + 0.5) * g.g, g.z0 + (Math.floor(k / g.nx) + 0.5) * g.g);
  const level = new Int32Array(g.nx * g.nz).fill(-1);
  for (let k = 0; k < level.length; k++) {
    const t = blocks.top[k] as number;
    if (!Number.isFinite(t) || t - groundAtCell(k) < minTallM) continue;
    level[k] = Math.max(1, Math.round(t / step));
  }
  const key = (k: number): number => (level[k] as number) < 0 ? -1 : (level[k] as number) * 4096 + (blocks.bucket[k] as number);
  for (const r of greedyRects(g.nx, g.nz, key)) {
    const y = Math.floor(r.key / 4096) * step;
    const wall = bucketRgb(r.key % 4096);
    const xa = g.x0 + r.i * g.g, xb = g.x0 + (r.i + r.w) * g.g, za = g.z0 + r.j * g.g, zb = g.z0 + (r.j + r.h) * g.g;
    quad(m, [P(xa, y, za), P(xb, y, za), P(xb, y, zb), P(xa, y, zb)], [0, 1, 0], roofRgb(wall));
  }
  // walls: for each cell edge where this cell is higher than its neighbour, runs along the edge merged
  const heightOf = (i: number, j: number): number => {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1;
    const l = level[j * g.nx + i] as number;
    return l < 0 ? -1 : l;
  };
  // four directions: [di, dj, normal]
  const dirs: [number, number, V3][] = [[0, -1, [0, 0, -1]], [0, 1, [0, 0, 1]], [-1, 0, [-1, 0, 0]], [1, 0, [1, 0, 0]]];
  for (const [di, dj, n] of dirs) {
    const alongX = dj !== 0;
    const lines = alongX ? g.nz : g.nx;
    const len = alongX ? g.nx : g.nz;
    for (let line = 0; line < lines; line++) {
      let s = 0;
      while (s < len) {
        const ci = alongX ? s : line, cj = alongX ? line : s;
        const h = heightOf(ci, cj);
        const hn = heightOf(ci + di, cj + dj);
        if (h < 0 || hn >= h) { s++; continue; }
        const b = blocks.bucket[cj * g.nx + ci] as number;
        let e = s + 1;
        while (e < len) {
          const ei = alongX ? e : line, ej = alongX ? line : e;
          if (heightOf(ei, ej) !== h || heightOf(ei + di, ej + dj) !== hn || blocks.bucket[ej * g.nx + ei] !== b) break;
          e++;
        }
        // the edge line between the cell and its neighbour
        const top = h * step;
        const wallRgb = bucketRgb(b);
        if (alongX) {
          const z = g.z0 + (line + (dj > 0 ? 1 : 0)) * g.g;
          const xa = g.x0 + s * g.g, xb = g.x0 + e * g.g;
          const ya = hn >= 0 ? hn * step : ground.at(xa, z) - spec.sinkM;
          const yb = hn >= 0 ? hn * step : ground.at(xb, z) - spec.sinkM;
          quad(m, [P(xa, ya, z), P(xb, yb, z), P(xb, top, z), P(xa, top, z)], n, wallRgb);
        } else {
          const x = g.x0 + (line + (di > 0 ? 1 : 0)) * g.g;
          const za = g.z0 + s * g.g, zb = g.z0 + e * g.g;
          const ya = hn >= 0 ? hn * step : ground.at(x, za) - spec.sinkM;
          const yb = hn >= 0 ? hn * step : ground.at(x, zb) - spec.sinkM;
          quad(m, [P(x, ya, za), P(x, yb, zb), P(x, top, zb), P(x, top, za)], n, wallRgb);
        }
        s = e;
      }
    }
  }
}

/** The kind most of a level ground cell's world cells have (a road wins a tie, so roads stay joined). */
function majorityKind(ground: Ground, x: number, z: number, side: number): number {
  const gg = ground.grid.g;
  const n = Math.max(1, Math.round(side / gg));
  const count = [0, 0, 0, 0, 0, 0];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = ground.kindAt(x + (i + 0.5) * gg, z + (j + 0.5) * gg);
    count[k] = (count[k] as number) + 1;
  }
  let best = KIND_NONE;
  for (let k = 1; k < count.length; k++) if ((count[k] as number) > 0 && (count[k] as number) >= (count[best] as number)) best = k;
  return best === KIND_NONE ? -1 : best;
}

/** A ground rectangle as quads of at most `follow` metres a side, corner heights from the world ground. */
function groundStrip(m: FarMesh, ground: Ground, xa: number, xb: number, za: number, zb: number, follow: number, rgb: V3, P: (x: number, y: number, z: number) => V3): void {
  const nx = Math.max(1, Math.ceil((xb - xa) / follow - 1e-6)), nz = Math.max(1, Math.ceil((zb - za) / follow - 1e-6));
  for (let j = 0; j < nz; j++) {
    const z0 = za + (j * (zb - za)) / nz, z1 = za + ((j + 1) * (zb - za)) / nz;
    for (let i = 0; i < nx; i++) {
      const x0 = xa + (i * (xb - xa)) / nx, x1 = xa + ((i + 1) * (xb - xa)) / nx;
      quad(m, [P(x0, ground.at(x0, z0), z0), P(x1, ground.at(x1, z0), z0), P(x1, ground.at(x1, z1), z1), P(x0, ground.at(x0, z1), z1)], [0, 1, 0], rgb);
    }
  }
}

// ---- the file

export const KFL1_VERSION = 1;
const KFL_MAGIC = [0x4b, 0x46, 0x4c, 0x31]; // "KFL1"

/**
 * A far mesh file "KFL1", little endian: "KFL1", u32 version, u32 vertices, u32 triangles, f32 origin x y z, then
 * f32 positions (3 a vertex, from the origin), f32 normals (3 a vertex), u8 colours (r g b a a vertex), u32 indices.
 * Godot reads each array with one PackedByteArray call (game/world/systems/far_ring.gd).
 */
export function encodeKFL1(m: FarMesh, origin: V3): Uint8Array {
  const v = m.pos.length / 3, t = m.idx.length / 3;
  const head = 28;
  const bytes = new Uint8Array(head + v * 12 + v * 12 + v * 4 + t * 12);
  const dv = new DataView(bytes.buffer);
  KFL_MAGIC.forEach((b, i) => { bytes[i] = b; });
  dv.setUint32(4, KFL1_VERSION, true);
  dv.setUint32(8, v, true);
  dv.setUint32(12, t, true);
  dv.setFloat32(16, origin[0], true);
  dv.setFloat32(20, origin[1], true);
  dv.setFloat32(24, origin[2], true);
  let o = head;
  for (const x of m.pos) { dv.setFloat32(o, x, true); o += 4; }
  for (const x of m.nrm) { dv.setFloat32(o, x, true); o += 4; }
  for (const x of m.col) { bytes[o++] = x; }
  for (const x of m.idx) { dv.setUint32(o, x, true); o += 4; }
  return bytes;
}

export function decodeKFL1(bytes: Uint8Array): { mesh: FarMesh; origin: V3 } {
  for (let i = 0; i < 4; i++) if (bytes[i] !== KFL_MAGIC[i]) throw new Error('not a KFL1 far mesh');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(4, true) !== KFL1_VERSION) throw new Error('KFL1 version not supported');
  const v = dv.getUint32(8, true), t = dv.getUint32(12, true);
  const origin: V3 = [dv.getFloat32(16, true), dv.getFloat32(20, true), dv.getFloat32(24, true)];
  const m = emptyMesh();
  let o = 28;
  for (let i = 0; i < v * 3; i++) { m.pos.push(dv.getFloat32(o, true)); o += 4; }
  for (let i = 0; i < v * 3; i++) { m.nrm.push(dv.getFloat32(o, true)); o += 4; }
  for (let i = 0; i < v * 4; i++) m.col.push(bytes[o++] as number);
  for (let i = 0; i < t * 3; i++) { m.idx.push(dv.getUint32(o, true)); o += 4; }
  return { mesh: m, origin };
}

// ---- the ground skirt past the map's edge (P2-554)

/** How far the skirt runs past the map's edge, metres (until the region beyond the map, P2-039). */
export const SKIRT_M = 3000;
/** The skirt's colour: the bare ground's far colour half way to the haze (#e0cfae), so it reads as land in the haze. */
export const SKIRT_RGB: V3 = [188, 174, 143];
/** The skirt stands this far under the edge's ground, and drops this share of its distance from the edge. */
export const SKIRT_SINK_M = 1.0;
export const SKIRT_DROP = 0.01;
/** Squares next to the map are cut into quads of this side (the edge's ground is followed), the rest are whole. */
export const SKIRT_FINE_M = 50;

/**
 * The map squares (`map`: "tx_tz" keys of `size` metre squares) and the skirt squares round them: every square within
 * `reach` metres of a map square (its nearest corner) that is not one, grouped by the `cell` metre cell it lies in.
 * Returns the skirt squares per cell key "cx_cz", each list sorted, and the map's boundary squares.
 */
export function skirtSquares(map: Set<string>, size: number, reach: number, cell: number): { cells: Map<string, [number, number][]>; boundary: [number, number][] } {
  const keys = [...map].map((k) => k.split('_').map(Number) as [number, number]);
  const boundary = keys.filter(([x, z]) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!map.has(`${x + dx}_${z + dz}`)) return true;
    return false;
  });
  const n = Math.ceil(reach / size);
  const out = new Map<string, [number, number][]>();
  const seen = new Set<string>();
  for (const [bx, bz] of boundary) {
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) {
      const x = bx + dx, z = bz + dz, k = `${x}_${z}`;
      if (map.has(k) || seen.has(k)) continue;
      // the gap between the two squares (0 when they touch)
      const gx = Math.max(0, Math.abs(dx) - 1) * size, gz = Math.max(0, Math.abs(dz) - 1) * size;
      if (Math.hypot(gx, gz) > reach) continue;
      seen.add(k);
      const ck = `${Math.floor((x * size) / cell)}_${Math.floor((z * size) / cell)}`;
      if (!out.has(ck)) out.set(ck, []);
      (out.get(ck) as [number, number][]).push([x, z]);
    }
  }
  for (const list of out.values()) list.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { cells: out, boundary };
}

/**
 * The skirt of one cell: each square a flat-shaded run of quads whose corners stand at the ground of the nearest map
 * point (`edge(x, z)` gives {h, d}: that ground height and the distance to it) less SKIRT_SINK_M and SKIRT_DROP of the
 * distance, so the skirt never stands over the map's edge and falls gently away into the haze. Squares that touch the
 * map are cut into SKIRT_FINE_M quads so the skirt follows the edge's ground.
 */
export function skirtMesh(squares: [number, number][], size: number, fine: (tx: number, tz: number) => boolean, edge: (x: number, z: number) => { h: number; d: number }, origin: V3): FarMesh {
  const m = emptyMesh();
  const [ox, oy, oz] = origin;
  const y = (x: number, z: number): number => {
    const e = edge(x, z);
    return e.h - SKIRT_SINK_M - SKIRT_DROP * e.d;
  };
  for (const [tx, tz] of squares) {
    const step = fine(tx, tz) ? SKIRT_FINE_M : size;
    const n = Math.max(1, Math.round(size / step));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x0 = tx * size + (i * size) / n, x1 = tx * size + ((i + 1) * size) / n;
      const z0 = tz * size + (j * size) / n, z1 = tz * size + ((j + 1) * size) / n;
      quad(m, [[x0 - ox, y(x0, z0) - oy, z0 - oz], [x1 - ox, y(x1, z0) - oy, z0 - oz], [x1 - ox, y(x1, z1) - oy, z1 - oz], [x0 - ox, y(x0, z1) - oy, z1 - oz]], [0, 1, 0], SKIRT_RGB);
    }
  }
  return m;
}
