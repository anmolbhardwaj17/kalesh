import { describe, expect, it } from 'vitest';
import { projector } from '../geo/projection';
import { parseArgs } from './cli';
import type { HeightGrid } from './ground';
import { groundNoise, landformAt, noisePoints, NOISE_LIMITS } from './groundnoise';
import { filteredGround, gedtmGrid, ONE_GROUND, oneGround, openGrid, pickGround, smoothedGround } from './heights';
import { groundInvariants, groundNoiseInvariants } from './invariants';

const ORIGIN = { lat: 28.63, lon: 77.23 };
const proj = projector(ORIGIN);
const CELL = 1 / 3600; // one arc second, about 30 m

/** A grid around ORIGIN: height = 210 + 0.01 * (metres east) + extra(i, j). */
function grid(n: number, extra: (i: number, j: number) => number = () => 0): HeightGrid {
  const west = ORIGIN.lon - (n / 2) * CELL;
  const north = ORIGIN.lat + (n / 2) * CELL;
  const data = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = proj.toWorld(north - (j + 0.5) * CELL, west + (i + 0.5) * CELL);
      data[j * n + i] = 210 + 0.01 * p.x + extra(i, j);
    }
  }
  return { west, north, dLon: CELL, dLat: -CELL, width: n, height: n, data, cellCentre: true };
}
const BOX = { minX: -600, maxX: 600, minZ: -600, maxZ: 600 };

describe('ground model (heights.ts)', () => {
  it('reads a GEDTM30 window: scale, offset and no data', () => {
    const g = gedtmGrid({ west: 77, north: 29, dLon: CELL, dLat: -CELL, width: 2, height: 1, scale: 0.1, offset: 0, noData: -32768, values: [2150, -32768] });
    expect(g.data[0]).toBeCloseTo(215, 4);
    expect(Number.isNaN(g.data[1])).toBe(true);
    expect(g.cellCentre).toBe(true);
  });

  it('GS1: GEDTM30 smoothed over 60 m keeps a gentle slope and flattens 1 m cell noise', () => {
    const noisy = grid(80, (i, j) => (((i * 7 + j * 13) % 5) - 2) * 0.5);
    const g = smoothedGround(noisy, proj, BOX);
    expect(g.source).toBe('gedtm30');
    expect(g.stats.holes).toBe(0);
    let worst = 0;
    for (let x = -500; x <= 500; x += 50) for (let z = -500; z <= 500; z += 50) worst = Math.max(worst, Math.abs(g.at(x, z) - (210 + 0.01 * x)));
    expect(worst).toBeLessThan(0.35);
    // neighbouring 15 m steps along a line never jump
    let step = 0;
    for (let x = -500; x < 500; x += 15) step = Math.max(step, Math.abs(g.at(x + 15, 0) - g.at(x, 0)));
    expect(step).toBeLessThan(0.3);
  });

  it('GS2: GLO-30 through the filter drops a block of roofs that stands 12 m up', () => {
    const roofs = grid(80, (i, j) => (i >= 38 && i <= 42 && j >= 38 && j <= 42 ? 12 : 0));
    const g = filteredGround(roofs, proj, BOX);
    expect(g.source).toBe('glo30');
    expect(g.stats.dropped).toBeGreaterThan(10);
    expect(Math.abs(g.at(0, 0) - 210)).toBeLessThan(1);
    // the plain smoothing would keep the roofs in
    expect(smoothedGround(roofs, proj, BOX).at(0, 0) - 210).toBeGreaterThan(3);
  });

  it('the bake picks the one ground rule on GLO-30 and fails without the tile', () => {
    const g = pickGround({ glo30: grid(140) }, proj, BOX);
    expect(g.source).toBe('glo30');
    expect(g.cell).toBe(25);
    expect(g.method).toMatch(/one ground/);
    expect(() => pickGround({ glo30: null }, proj, BOX)).toThrow(/no ground source/);
  });

  it('the ground invariant passes Delhi heights and fails a unit fault', () => {
    const g = smoothedGround(grid(60), proj, BOX);
    expect(groundInvariants(g)[0]!.ok).toBe(true);
    const tenfold = smoothedGround(grid(60, () => 1900), proj, BOX);
    expect(groundInvariants(tenfold)[0]!.ok).toBe(false);
  });
});

describe('one ground rule (heights.ts oneGround, P2-188)', () => {
  const plane = (x: number): number => 210 + 0.01 * x + ONE_GROUND.shift;

  it('the opening removes what is narrower than its window and keeps a landform', () => {
    // a 3 x 3 cell block of roofs 12 m up (about 90 m) goes; a 20 cell wide hill stays
    const g = openGrid(grid(60, (i, j) => (i >= 10 && i <= 12 && j >= 10 && j <= 12 ? 12 : 0) + (i >= 30 && i < 50 && j >= 30 && j < 50 ? 8 : 0)), 5);
    const flat = openGrid(grid(60), 5);
    expect(Math.abs((g.data[11 * 60 + 11] as number) - (flat.data[11 * 60 + 11] as number))).toBeLessThan(0.01);
    expect((g.data[40 * 60 + 40] as number) - (flat.data[40 * 60 + 40] as number)).toBeCloseTo(8, 3);
  });

  it('keeps a gentle slope, with the one level shift, and removes small roofs and a hall 270 m across', () => {
    const roofs = grid(140, (i, j) => (i >= 68 && i <= 70 && j >= 68 && j <= 70 ? 12 : 0) + (i >= 80 && i <= 88 && j >= 60 && j <= 68 ? 15 : 0));
    const g = oneGround(roofs, proj, BOX);
    expect(g.stats.holes).toBe(0);
    // the hall is wider than the opening: the fit leaves its cells out
    expect(g.stats.dropped).toBeGreaterThan(40);
    // the hall (15 m up, centred near x 380, z -185) leaves at most its rim: cells half on it, under the 3 m line
    let worst = 0;
    let far = 0;
    for (let x = -500; x <= 500; x += 50) {
      for (let z = -500; z <= 500; z += 50) {
        const d = Math.abs(g.at(x, z) - plane(x));
        worst = Math.max(worst, d);
        if (x <= -100) far = Math.max(far, d);
      }
    }
    expect(worst).toBeLessThan(1.5);
    expect(far).toBeLessThan(0.1);
    // the older smoothing keeps most of the hall
    expect(smoothedGround(roofs, proj, BOX).at(380, -185) - (210 + 3.8)).toBeGreaterThan(8);
  });

  it('keeps a hill 900 m across (a landform) to within a metre of its top', () => {
    const hill = grid(140, (i, j) => 12 * Math.exp(-((i - 70) ** 2 + (j - 70) ** 2) / (2 * 15 * 15)));
    const g = oneGround(hill, proj, BOX);
    expect(g.at(0, 0) - plane(0)).toBeGreaterThan(10.5);
    expect(g.at(0, 0) - plane(0)).toBeLessThan(12.2);
  });

  it('puts its 25 m cells on the world tile grid and reads smoothly between cells', () => {
    const align = { x: 621.6, z: 467.2 };
    const bumpy = grid(140, (i, j) => 3 * Math.sin(i / 6) * Math.cos(j / 7));
    const g = oneGround(bumpy, proj, BOX, ONE_GROUND, align);
    const mod = (v: number): number => Math.abs(v / 25 - Math.round(v / 25));
    expect(mod(g.x0 + align.x)).toBeLessThan(1e-6);
    expect(mod(g.z0 + align.z)).toBeLessThan(1e-6);
    // a lookup on a cell corner is the cell value; the slope does not jump across a cell edge
    expect(g.at(g.x0 + 60 * 25, g.z0 + 50 * 25)).toBeCloseTo(g.h[50 * g.cols + 60] as number, 4);
    let kink = 0;
    for (let k = 40; k < 80; k++) {
      const x = g.x0 + k * 25;
      const z = g.z0 + 50.4 * 25;
      const before = (g.at(x, z) - g.at(x - 0.05, z)) / 0.05;
      const after = (g.at(x + 0.05, z) - g.at(x, z)) / 0.05;
      kink = Math.max(kink, Math.abs(after - before));
    }
    expect(kink).toBeLessThan(2e-4);
  });

  it('the noise measure: zero on a plane, the design sizes on waves, and the bake invariant', () => {
    const pts = noisePoints([{ x: -300, z: -300 }, { x: 300, z: -300 }, { x: 300, z: 300 }, { x: -300, z: 300 }]);
    expect(pts.length).toBeGreaterThan(80);
    const flat = groundNoise((x) => 210 + 0.01 * x, pts);
    expect(flat.step25).toBeLessThan(0.001);
    expect(flat.bump).toBeLessThan(0.001);
    expect(landformAt((x) => 210 + 0.01 * x, 40, 0)).toBeCloseTo(210.4, 3);
    // block-sized bumps 2 m high and 150 m apart: far over the limits; the same bumps 0.3 m high pass
    const wave = (a: number) => (x: number, z: number): number => 210 + a * Math.sin((x * 2 * Math.PI) / 150) * Math.sin((z * 2 * Math.PI) / 150);
    const rough = groundNoise(wave(2), pts);
    expect(rough.step25).toBeGreaterThan(NOISE_LIMITS.step25);
    expect(groundNoiseInvariants(rough)[0]!.ok).toBe(false);
    expect(groundNoiseInvariants(groundNoise(wave(0.3), pts))[0]!.ok).toBe(true);
  });
});

describe('bake command line (cli.ts)', () => {
  it('reads a stage, the step, tiles, out and the switches', () => {
    expect(parseArgs(['pilot'])).toEqual({ target: 'pilot', steps: ['sources', 'ground', 'graph', 'repair', 'lanes', 'elevation', 'mesh', 'terrain', 'tiles'], tiles: null, out: null, force: false, offline: false });
    expect(parseArgs(['pilot', '--stage', 'sources']).steps).toEqual(['sources']);
    expect(parseArgs(['pilot', '--stage', 'ground']).steps).toEqual(['sources', 'ground']);
    expect(parseArgs(['pilot', '--tiles', '3_-4,0_0', '--out', 'x/tiles']).tiles).toEqual([{ x: 3, z: -4 }, { x: 0, z: 0 }]);
    expect(parseArgs(['pilot', '--out', 'x/tiles']).out).toBe('x/tiles');
    expect(parseArgs(['--offline', 'pilot']).offline).toBe(true);
  });

  it('refuses what it cannot read', () => {
    expect(() => parseArgs([])).toThrow(/usage/);
    expect(() => parseArgs(['pilot', '--stage', 'roads'])).toThrow(/unknown step/);
    expect(() => parseArgs(['pilot', '--tiles', '3,4'])).toThrow(/x_z/);
    expect(() => parseArgs(['pilot', 'centre'])).toThrow(/one stage or block/);
    expect(() => parseArgs(['pilot', '--frob'])).toThrow(/unknown option/);
    expect(() => parseArgs(['pilot', '--force', '--offline'])).toThrow();
    expect(() => parseArgs(['pilot', '--out'])).toThrow(/needs a value/);
  });
});
