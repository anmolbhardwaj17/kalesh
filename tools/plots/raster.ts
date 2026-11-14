// Rasters of the plot edge pass (P2-038): one grid over the whole tile set, a class per cell (what the ground is at
// the cell centre), the height of the open ground per cell, and exact Euclidean distance fields. Pure.

/** A regular grid in world metres (x east, z south): cell (i, j) has its centre at x0 + (i + 0.5) * res. */
export interface Grid {
  x0: number;
  z0: number;
  res: number;
  w: number;
  h: number;
}

/** Cell classes, later ones win where triangles overlap (a road over ground, a building over both). */
export const CL_NONE = 0;
export const CL_OPEN = 1;
export const CL_GREEN = 2;
export const CL_WATER = 3;
/** Footpaths, kerbs and planters: the walking edge of a road. */
export const CL_WALK = 4;
/** Carriageway: road, parking lanes, gores, medians, junction joints. */
export const CL_ROAD = 5;
export const CL_BUILDING = 6;

export function makeGrid(x0: number, z0: number, x1: number, z1: number, res: number): Grid {
  return { x0, z0, res, w: Math.ceil((x1 - x0) / res), h: Math.ceil((z1 - z0) / res) };
}

export function cellOf(g: Grid, x: number, z: number): number {
  const i = Math.floor((x - g.x0) / g.res);
  const j = Math.floor((z - g.z0) / g.res);
  if (i < 0 || j < 0 || i >= g.w || j >= g.h) return -1;
  return j * g.w + i;
}

/**
 * Calls fn(cell, y) for every cell whose centre lies inside the triangle (a, b, c) in x and z, with y the triangle's
 * height there. Triangles with no area in plan (walls) touch nothing.
 */
export function scanTriangle(g: Grid, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, fn: (cell: number, y: number) => void): void {
  const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (Math.abs(det) < 1e-9) return;
  const minX = Math.min(ax, bx, cx);
  const maxX = Math.max(ax, bx, cx);
  const minZ = Math.min(az, bz, cz);
  const maxZ = Math.max(az, bz, cz);
  const i0 = Math.max(0, Math.ceil((minX - g.x0) / g.res - 0.5));
  const i1 = Math.min(g.w - 1, Math.floor((maxX - g.x0) / g.res - 0.5));
  const j0 = Math.max(0, Math.ceil((minZ - g.z0) / g.res - 0.5));
  const j1 = Math.min(g.h - 1, Math.floor((maxZ - g.z0) / g.res - 0.5));
  for (let j = j0; j <= j1; j++) {
    const pz = g.z0 + (j + 0.5) * g.res;
    for (let i = i0; i <= i1; i++) {
      const px = g.x0 + (i + 0.5) * g.res;
      const u = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / det;
      const v = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
      if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
      fn(j * g.w + i, ay + u * (by - ay) + v * (cy - ay));
    }
  }
}

/** Calls fn(cell) for every cell whose centre lies inside the ring (even-odd rule), ring as [x, z] pairs. */
export function scanPolygon(g: Grid, ring: readonly (readonly [number, number])[], fn: (cell: number) => void): void {
  if (ring.length < 3) return;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of ring) {
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  }
  const j0 = Math.max(0, Math.ceil((minZ - g.z0) / g.res - 0.5));
  const j1 = Math.min(g.h - 1, Math.floor((maxZ - g.z0) / g.res - 0.5));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const pz = g.z0 + (j + 0.5) * g.res;
    xs.length = 0;
    for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) {
      const a = ring[k] as readonly [number, number];
      const b = ring[l] as readonly [number, number];
      if (a[1] > pz !== b[1] > pz) xs.push(a[0] + ((pz - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil(((xs[k] as number) - g.x0) / g.res - 0.5));
      const i1 = Math.min(g.w - 1, Math.floor(((xs[k + 1] as number) - g.x0) / g.res - 0.5));
      for (let i = i0; i <= i1; i++) fn(j * g.w + i);
    }
  }
}

/** True when the point is inside the ring (even-odd rule). */
export function inRing(x: number, z: number, ring: readonly (readonly [number, number])[]): boolean {
  let c = false;
  for (let k = 0, l = ring.length - 1; k < ring.length; l = k++) {
    const a = ring[k] as readonly [number, number];
    const b = ring[l] as readonly [number, number];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/**
 * Exact Euclidean distance (metres) from every cell centre to the nearest feature cell centre (feature(cell) true),
 * by the two-pass squared distance transform of Felzenszwalb and Huttenlocher. Cells far from any feature get a large
 * number. Distances are between cell centres: the edge of a feature lies about res / 2 closer.
 */
export function distanceField(g: Grid, feature: (cell: number) => boolean): Float32Array {
  const { w, h } = g;
  const INF = 1e20;
  // squared distances in cells (float32 holds every integer up to 2^24 exactly: a 4096 cell reach)
  const f = new Float32Array(w * h);
  for (let c = 0; c < w * h; c++) f[c] = feature(c) ? 0 : INF;
  const n = Math.max(w, h);
  const line = new Float64Array(n);
  const out = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (len: number): void => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = 0;
      for (;;) {
        const vk = v[k] as number;
        s = ((line[q] as number) + q * q - ((line[vk] as number) + vk * vk)) / (2 * q - 2 * vk);
        if (s <= (z[k] as number)) {
          k--;
          if (k < 0) {
            k = 0;
            break;
          }
          continue;
        }
        break;
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while ((z[k + 1] as number) < q) k++;
      const vk = v[k] as number;
      out[q] = (q - vk) * (q - vk) + (line[vk] as number);
    }
  };
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) line[j] = f[j * w + i] as number;
    pass(h);
    for (let j = 0; j < h; j++) f[j * w + i] = out[j] as number;
  }
  const d = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) line[i] = f[j * w + i] as number;
    pass(w);
    for (let i = 0; i < w; i++) d[j * w + i] = Math.sqrt(out[i] as number) * g.res;
  }
  return d;
}

/** Bilinear sample of a field at a world point (cell centres are the samples); NaN outside the grid. */
export function sampleField(g: Grid, f: Float32Array, x: number, z: number): number {
  const fx = (x - g.x0) / g.res - 0.5;
  const fz = (z - g.z0) / g.res - 0.5;
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  if (i < 0 || j < 0 || i + 1 >= g.w || j + 1 >= g.h) return NaN;
  const tx = fx - i;
  const tz = fz - j;
  const c = j * g.w + i;
  const a = (f[c] as number) * (1 - tx) + (f[c + 1] as number) * tx;
  const b = (f[c + g.w] as number) * (1 - tx) + (f[c + g.w + 1] as number) * tx;
  return a * (1 - tz) + b * tz;
}
