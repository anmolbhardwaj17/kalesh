// The bake's ground model. Since P2-188 it is the ONE GROUND RULE of the map design (harness/design/map/
// STAGE1_OVERVIEW.md "One ground model", reference harness/design/map/tools/extract_dem.mjs): Copernicus GLO-30, a
// bare-earth opening over 150 m, a 25 m grid, one Gaussian of 90 m fitted four times leaving out cells more than 3 m
// above the fit, one level shift. The same rule for every stage and block, so every part of the map reads one surface.
// Flyovers, underpasses, tunnels, bunds and bridge approaches are not in it: the elevation solve puts them on top.
// The older models (P1-007: GEDTM30 smoothed over 60 m, GLO-30 through the open-cell filter) stay for comparison
// only (tools/bake/report/groundnoise.mjs measures before and after); the bake no longer reads them. FABDEM is never
// read. Pure: the driver reads the pinned files (tools/bake/sources/ground.ts) and passes the grids in.
import type { Projector } from '../geo/projection.ts';
import type { Box2 } from './geom.ts';
import { fitGround, sampleGrid } from './ground.ts';
import type { GroundSample, HeightGrid } from './ground.ts';

/** The saved GEDTM30 window (tools/bake/sources/readers.ts readGedtm). */
export interface GedtmWindow {
  west: number;
  north: number;
  dLon: number;
  dLat: number;
  width: number;
  height: number;
  scale: number;
  offset: number;
  noData: number | null;
  pixelIsPoint?: boolean;
  values: number[];
}

/** The window as a HeightGrid in metres (no data and the float fill value become NaN). */
export function gedtmGrid(w: GedtmWindow): HeightGrid {
  const data = Float32Array.from(w.values, (v) => (v === w.noData || !Number.isFinite(v) || Math.abs(v) > 1e30 ? NaN : v * w.scale + w.offset));
  return { west: w.west, north: w.north, dLon: w.dLon, dLat: w.dLat, width: w.width, height: w.height, data, cellCentre: !w.pixelIsPoint };
}

export type GroundSource = 'gedtm30' | 'glo30';

export interface GroundModel {
  source: GroundSource;
  /** How it was made, for the health report. */
  method: string;
  /** Grid in block metres: x0, z0 is the north-west corner, `cell` metres between values. */
  x0: number;
  z0: number;
  cell: number;
  cols: number;
  rows: number;
  h: Float32Array;
  /** Height at a point, clamped to the grid edge (the one ground: smooth between cells; the older models: bilinear). */
  at(x: number, z: number): number;
  stats: { samples: number; dropped: number; min: number; max: number; mean: number; holes: number };
}

export interface GroundOptions {
  /** Gaussian radius of the smoothing (m). */
  sigma: number;
  /** Spacing of the output grid (m). */
  cell: number;
  /** Source cells kept this far outside the box (m), so the edge of the grid is smoothed like its middle. */
  pad: number;
}

export const GROUND_DEFAULTS: GroundOptions = { sigma: 60, cell: 10, pad: 300 };

/** Every cell of a height grid near the box as a sample in block metres. `keep` drops cells (the GS2 open-ground test). */
export function gridSamples(g: HeightGrid, proj: Projector, box: Box2, pad: number, keep: (x: number, z: number) => boolean = () => true): GroundSample[] {
  const half = g.cellCentre ? 0.5 : 0;
  const out: GroundSample[] = [];
  for (let j = 0; j < g.height; j++) {
    for (let i = 0; i < g.width; i++) {
      const h = g.data[j * g.width + i] as number;
      if (!Number.isFinite(h)) continue;
      const p = proj.toWorld(g.north + (j + half) * g.dLat, g.west + (i + half) * g.dLon);
      if (p.x < box.minX - pad || p.x > box.maxX + pad || p.z < box.minZ - pad || p.z > box.maxZ + pad) continue;
      if (keep(p.x, p.z)) out.push({ x: p.x, z: p.z, h });
    }
  }
  return out;
}

/** A surface fitted through samples, put on a regular grid over the box. Throws when no sample is near the box. */
function gridModel(source: GroundSource, method: string, samples: readonly GroundSample[], box: Box2, opts: GroundOptions, dropAbove: number, passes: number): GroundModel {
  if (samples.length === 0) throw new Error(`${source}: no height sample near the box`);
  const fit = fitGround(samples, { sigma: opts.sigma, dropAbove, passes });
  const cols = Math.ceil((box.maxX - box.minX) / opts.cell) + 1;
  const rows = Math.ceil((box.maxZ - box.minZ) / opts.cell) + 1;
  const h = new Float32Array(cols * rows);
  let holes = 0;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const v = fit.at(box.minX + i * opts.cell, box.minZ + j * opts.cell);
      if (v === null) holes++;
      h[j * cols + i] = v ?? NaN;
      if (v !== null) {
        min = Math.min(min, v);
        max = Math.max(max, v);
        sum += v;
      }
    }
  }
  if (holes) {
    // fill holes with the mean, so a lookup never returns NaN; the count goes to the health report
    const mean = sum / Math.max(1, cols * rows - holes);
    for (let k = 0; k < h.length; k++) if (!Number.isFinite(h[k] as number)) h[k] = mean;
  }
  const x0 = box.minX;
  const z0 = box.minZ;
  const at = (x: number, z: number): number => {
    const fx = Math.max(0, Math.min(cols - 1.000001, (x - x0) / opts.cell));
    const fz = Math.max(0, Math.min(rows - 1.000001, (z - z0) / opts.cell));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const k = j * cols + i;
    return ((h[k] as number) * (1 - u) + (h[k + 1] as number) * u) * (1 - v) + ((h[k + cols] as number) * (1 - u) + (h[k + cols + 1] as number) * u) * v;
  };
  const n = cols * rows - holes;
  return { source, method, x0, z0, cell: opts.cell, cols, rows, h, at, stats: { samples: fit.kept + fit.dropped, dropped: fit.dropped, min, max, mean: sum / Math.max(1, n), holes } };
}

/** GS1 (comparison only since P2-188): GEDTM30 (a bare-earth model) smoothed over `sigma` metres; no sample is dropped. */
export function smoothedGround(g: HeightGrid, proj: Projector, box: Box2, opts: GroundOptions = GROUND_DEFAULTS): GroundModel {
  return gridModel('gedtm30', `GEDTM30 v1.2 smoothed over ${opts.sigma} m (Gaussian), on a ${opts.cell} m grid`, gridSamples(g, proj, box, opts.pad), box, opts, Infinity, 1);
}

/**
 * GS2 (comparison only since P2-188): Copernicus GLO-30 (a surface model) through the ground filter: only cells on open ground (`open`, from roads,
 * parks and building footprints when the caller has them), then three passes that drop samples standing more than
 * 1.5 m above the fit (roofs and trees left in).
 */
export function filteredGround(g: HeightGrid, proj: Projector, box: Box2, open: (x: number, z: number) => boolean = () => true, opts: GroundOptions = GROUND_DEFAULTS): GroundModel {
  return gridModel('glo30', `Copernicus GLO-30 through the ground filter (open cells, drop 1.5 m above the fit, 3 passes, Gaussian ${opts.sigma} m), on a ${opts.cell} m grid`, gridSamples(g, proj, box, opts.pad, open), box, opts, 1.5, 3);
}

/** The one ground rule (STAGE1_OVERVIEW.md "One ground model"). The numbers are the design's; do not tune per place. */
export interface OneGroundOptions {
  /** Window of the bare-earth opening in source cells (5 cells of 1 arc second: about 150 m). */
  openCells: number;
  /** The one smoothing: Gaussian radius (m). */
  sigma: number;
  /** A cell this far (m) above the fit is a big roof the opening left in: left out of the next fit. */
  dropAbove: number;
  /** How many times the surface is fitted (the first with every cell). */
  passes: number;
  /** Spacing of the grid (m): 10 by 10 cells for each 250 m streaming tile. */
  cell: number;
  /** The grid runs this far outside the box (m), so the box edge is fitted like its middle. */
  pad: number;
  /** The one level shift (m): the fitted GLO-30 ground stands 0.6 m under the level the pilot was built on. */
  shift: number;
}

export const ONE_GROUND: OneGroundOptions = { openCells: 5, sigma: 90, dropAbove: 3, passes: 4, cell: 25, pad: 1000, shift: 0.6 };

/** How far (m) outside the stage box the source window must reach: the pad, half the opening and two source cells. */
export const oneGroundReach = (opts: OneGroundOptions = ONE_GROUND): number => opts.pad + opts.openCells * 16 + 70;

/**
 * Bare earth, step 1: a morphological opening on the source grid (the lowest value in each window, then the highest
 * of those in the same window). It removes roofs and tree tops narrower than the window and keeps landforms.
 * The window is clamped at the grid edge; cells with no data are skipped.
 */
export function openGrid(g: HeightGrid, cells: number): HeightGrid {
  const r = Math.floor(cells / 2);
  const w = g.width;
  const h = g.height;
  const pass = (src: ArrayLike<number>, pick: (a: number, b: number) => number): Float32Array => {
    // separable: rows, then columns
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let m = NaN;
        for (let d = -r; d <= r; d++) {
          const v = src[y * w + Math.min(w - 1, Math.max(0, x + d))] as number;
          if (Number.isFinite(v)) m = Number.isFinite(m) ? pick(m, v) : v;
        }
        tmp[y * w + x] = m;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let m = NaN;
        for (let d = -r; d <= r; d++) {
          const v = tmp[Math.min(h - 1, Math.max(0, y + d)) * w + x] as number;
          if (Number.isFinite(v)) m = Number.isFinite(m) ? pick(m, v) : v;
        }
        out[y * w + x] = m;
      }
    }
    return out;
  };
  return { ...g, data: pass(pass(g.data, Math.min), Math.max) };
}

/** A Gaussian of `sigmaCells` over a grid with a weight per cell (0 leaves a cell out); edges clamped. */
function weightedGauss(val: Float32Array, wt: Float32Array, cols: number, rows: number, sigmaCells: number): Float32Array {
  const r = Math.ceil(sigmaCells * 3);
  const k: number[] = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-(i * i) / (2 * sigmaCells * sigmaCells)));
  const pass = (a: Float32Array, horiz: boolean): Float32Array => {
    const o = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) {
          const xx = horiz ? Math.min(cols - 1, Math.max(0, x + i)) : x;
          const yy = horiz ? y : Math.min(rows - 1, Math.max(0, y + i));
          acc += (a[yy * cols + xx] as number) * (k[i + r] as number);
        }
        o[y * cols + x] = acc;
      }
    }
    return o;
  };
  const vw = new Float32Array(cols * rows);
  for (let i = 0; i < vw.length; i++) vw[i] = (val[i] as number) * (wt[i] as number);
  const num = pass(pass(vw, true), false);
  const den = pass(pass(wt, true), false);
  const o = new Float32Array(cols * rows);
  for (let i = 0; i < o.length; i++) o[i] = (den[i] as number) > 1e-6 ? (num[i] as number) / (den[i] as number) : NaN;
  return o;
}

/** Catmull-Rom weights of the four values round a fraction t: the curve passes through the values with a smooth slope. */
const cubic = (t: number): [number, number, number, number] => {
  const t2 = t * t;
  const t3 = t2 * t;
  return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
};

/** Smooth lookup on a grid of cell values (bicubic through them), clamped to the grid edge: the one ground's `at`. */
export function bicubicAt(h: Float32Array, cols: number, rows: number, x0: number, z0: number, c: number): (x: number, z: number) => number {
  return (x: number, z: number): number => {
    const fx = Math.max(0, Math.min(cols - 1, (x - x0) / c));
    const fz = Math.max(0, Math.min(rows - 1, (z - z0) / c));
    const i = Math.min(cols - 2, Math.floor(fx));
    const j = Math.min(rows - 2, Math.floor(fz));
    const wx = cubic(fx - i);
    const wz = cubic(fz - j);
    let out = 0;
    for (let b = 0; b < 4; b++) {
      const jj = Math.min(rows - 1, Math.max(0, j - 1 + b));
      let row = 0;
      for (let a = 0; a < 4; a++) row += (h[jj * cols + Math.min(cols - 1, Math.max(0, i - 1 + a))] as number) * (wx[a] as number);
      out += row * (wz[b] as number);
    }
    return out;
  };
}

/**
 * The one ground rule on a GLO-30 window (it must reach `oneGroundReach` outside the box). `align` is the world
 * offset of the block (world = block + offset): the 25 m cells then sit on the 250 m tile grid, 10 by 10 a tile.
 * Lookups are smooth between cells (bicubic through the cell values), so the ground has no crease at a cell edge.
 */
export function oneGround(g: HeightGrid, proj: Projector, box: Box2, opts: OneGroundOptions = ONE_GROUND, align: { x: number; z: number } = { x: 0, z: 0 }): GroundModel {
  const opened = openGrid(g, opts.openCells);
  const c = opts.cell;
  // grid lines at world multiples of the cell: block x = k * cell - align.x
  const x0 = Math.floor((box.minX - opts.pad + align.x) / c) * c - align.x;
  const z0 = Math.floor((box.minZ - opts.pad + align.z) / c) * c - align.z;
  const cols = Math.ceil((box.maxX + opts.pad - x0) / c) + 1;
  const rows = Math.ceil((box.maxZ + opts.pad - z0) / c) + 1;
  const n = cols * rows;
  const val = new Float32Array(n);
  const have = new Float32Array(n);
  let holes = 0;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const geo = proj.toGeo(x0 + i * c, z0 + j * c);
      const v = sampleGrid(opened, geo.lat, geo.lon);
      if (v === null) holes++;
      else {
        val[j * cols + i] = v;
        have[j * cols + i] = 1;
      }
    }
  }
  if (holes === n) throw new Error('glo30: no height sample near the box');
  // bare earth, step 2, and the one smoothing: fit, leave out what stands above the fit, fit again
  const sigmaCells = opts.sigma / c;
  let wt = have.slice();
  let fit = weightedGauss(val, wt, cols, rows, sigmaCells);
  let dropped = 0;
  for (let pass = 1; pass < opts.passes; pass++) {
    dropped = 0;
    wt = have.slice();
    for (let k = 0; k < n; k++) {
      if (wt[k] === 1 && (val[k] as number) - (fit[k] as number) > opts.dropAbove) {
        wt[k] = 0;
        dropped++;
      }
    }
    fit = weightedGauss(val, wt, cols, rows, sigmaCells);
  }
  const h = new Float32Array(n);
  let empty = 0;
  let sumAll = 0;
  for (let k = 0; k < n; k++) {
    const v = fit[k] as number;
    if (Number.isFinite(v)) {
      h[k] = v + opts.shift;
      sumAll += h[k] as number;
    } else {
      // every cell within reach left out or without data: the opened value, else the mean below
      h[k] = have[k] === 1 ? (val[k] as number) + opts.shift : NaN;
      if (have[k] !== 1) empty++;
      else sumAll += h[k] as number;
    }
  }
  if (empty) {
    const mean = sumAll / Math.max(1, n - empty);
    for (let k = 0; k < n; k++) if (!Number.isFinite(h[k] as number)) h[k] = mean;
  }
  // the numbers of the report are those of the box, not of the pad round it
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  for (let j = 0; j < rows; j++) {
    const z = z0 + j * c;
    if (z < box.minZ - c || z > box.maxZ + c) continue;
    for (let i = 0; i < cols; i++) {
      const x = x0 + i * c;
      if (x < box.minX - c || x > box.maxX + c) continue;
      const v = h[j * cols + i] as number;
      min = Math.min(min, v);
      max = Math.max(max, v);
      sum += v;
      count++;
    }
  }
  const at = bicubicAt(h, cols, rows, x0, z0, c);
  const method = `one ground: Copernicus GLO-30, opening over ${opts.openCells} cells (about 150 m), Gaussian ${opts.sigma} m fitted ${opts.passes} times leaving out cells more than ${opts.dropAbove} m above the fit, level shift ${opts.shift} m, on a ${c} m grid read smoothly`;
  return { source: 'glo30', method, x0, z0, cell: c, cols, rows, h, at, stats: { samples: n - holes, dropped, min, max, mean: sum / Math.max(1, count), holes } };
}

/** The ground of a stage: the one ground rule on the GLO-30 window. Throws when the tile is not there. */
export function pickGround(grids: { glo30: HeightGrid | null }, proj: Projector, box: Box2, align?: { x: number; z: number }): GroundModel {
  if (!grids.glo30) throw new Error('no ground source: the GLO-30 tile is not there');
  return oneGround(grids.glo30, proj, box, ONE_GROUND, align);
}
