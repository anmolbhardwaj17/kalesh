// Small-scale noise of a ground model, measured the way the map design does (harness/design/map/STAGE1_OVERVIEW.md
// "One ground model", tools/extract_dem.mjs `noise`): the landform (a 200 m Gaussian of the same surface) is taken
// out, then the RMS height change between two points 25 m and 100 m apart is taken, and the RMS bump height about the
// landform. The design's numbers for the one ground in the built pilot: 0.16 m, 0.62 m and 0.99 m. Pure.
import { pointInRing } from './geom.ts';
import type { P2 } from './geom.ts';

export interface GroundNoise {
  /** RMS height change between two points 25 m apart, landform removed (m). */
  step25: number;
  /** The same over 100 m (m). */
  step100: number;
  /** RMS height about the landform (m). */
  bump: number;
  /** Points measured. */
  n: number;
}

/** Radius of the landform Gaussian (m). */
export const LANDFORM_SIGMA_M = 200;
/** Spacing of the measure points (m). */
export const NOISE_SPACING_M = 60;
/** The measure reads the surface this far from a point (m): four taps of the landform Gaussian plus the 100 m step. */
export const NOISE_REACH_M = (LANDFORM_SIGMA_M / 1.5) * 4 + 100;
/**
 * The bake stops when the ground is noisier than this (R-GROUND-NOISE, P2-188): the design's numbers are 0.16 m and
 * 0.62 m in the pilot and 0.18 m and 0.7 m outside it; the ground the bake had before measured 0.3 m and 1.1 m.
 */
export const NOISE_LIMITS = { step25: 0.22, step100: 0.8 };

type Surface = (x: number, z: number) => number;

/** The landform at a point: a Gaussian of `sigma` metres through 9 x 9 taps of the surface (the design's `gaussAt`). */
export function landformAt(f: Surface, x: number, z: number, sigma = LANDFORM_SIGMA_M): number {
  const st = sigma / 1.5;
  let s = 0;
  let w = 0;
  for (let i = -4; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const k = Math.exp(-((i * st) ** 2 + (j * st) ** 2) / (2 * sigma * sigma));
      const v = f(x + i * st, z + j * st);
      if (Number.isFinite(v)) {
        s += v * k;
        w += k;
      }
    }
  }
  return w ? s / w : NaN;
}

/** The noise of a surface over the given points. */
export function groundNoise(f: Surface, pts: readonly P2[]): GroundNoise {
  const res = (x: number, z: number): number => f(x, z) - landformAt(f, x, z);
  let s25 = 0;
  let n25 = 0;
  let s100 = 0;
  let n100 = 0;
  let sb = 0;
  let nb = 0;
  for (const p of pts) {
    const r0 = res(p.x, p.z);
    if (!Number.isFinite(r0)) continue;
    sb += r0 * r0;
    nb++;
    for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
      const a = res(p.x + dx * 25, p.z + dz * 25);
      const b = res(p.x + dx * 100, p.z + dz * 100);
      if (Number.isFinite(a)) {
        s25 += (a - r0) ** 2;
        n25++;
      }
      if (Number.isFinite(b)) {
        s100 += (b - r0) ** 2;
        n100++;
      }
    }
  }
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  return { step25: r3(n25 ? Math.sqrt(s25 / n25) : 0), step100: r3(n100 ? Math.sqrt(s100 / n100) : 0), bump: r3(nb ? Math.sqrt(sb / nb) : 0), n: nb };
}

/** The measure points of an outline: a lattice of `spacing` metres inside the ring (block metres). */
export function noisePoints(ring: readonly P2[], spacing = NOISE_SPACING_M): P2[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of ring) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const out: P2[] = [];
  for (let z = Math.ceil(minZ / spacing) * spacing; z <= maxZ; z += spacing) {
    for (let x = Math.ceil(minX / spacing) * spacing; x <= maxX; x += spacing) {
      const p = { x, z };
      if (pointInRing(p, ring)) out.push(p);
    }
  }
  return out;
}
