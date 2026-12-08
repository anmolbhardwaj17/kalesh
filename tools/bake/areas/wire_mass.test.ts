// The wire mass placement (P2-1039, wire_mass.ts); the look-dev strip it lays: tools/look/wire_strip.test.mjs.
import { describe, expect, it } from 'vitest';
import { bay, clearance, layMass, MASS, wallPoint, type MassFront, type MassPole } from './wire_mass.ts';
import { LOW_M } from './dressing_wires.ts';

const POLES: MassPole[] = [-26, 0, 26].map((x) => ({ x, y: 0.15, z: 0.55, fx: 0, fz: 1 }));
const FRONTS: MassFront[] = [{ x0: -30, z0: -6, x1: -1.5, z1: -6, y: 0.15, h: 13.2 }, { x0: 1.5, z0: -6, x1: 30, z1: -6, y: 0.15, h: 16.4 }];
// the ends of a bay (its local -X and +X ends at the module's TOP), as dressing.gd record_xf places them
const ends = (p: ReturnType<typeof bay>): number[][] => {
  const sp = p.span as number[];
  const hx = MASS.bay / 2;
  const top = MASS.top * (sp[3] as number);
  return [-1, 1].map((s) => [p.x + (sp[0] as number) * hx * s, p.y + top + (sp[1] as number) * hx * s, p.z + (sp[2] as number) * hx * s]);
};

describe('wire mass', () => {
  const mass = layMass(POLES, FRONTS, MASS, 1039);
  it('hangs several bays of mixed thickness between every pole pair', () => {
    for (let i = 0; i + 1 < POLES.length; i++) {
      const a = POLES[i] as MassPole;
      const b = POLES[i + 1] as MassPole;
      const bays = mass.filter((p) => p.role === 'bay' && Math.min(...ends(p).map((e) => e[0] as number)) < a.x + 0.5 && Math.max(...ends(p).map((e) => e[0] as number)) > b.x - 0.5);
      expect(bays.length).toBeGreaterThanOrEqual(MASS.perPair[0] - 1);
      expect(new Set(bays.map((p) => p.k)).size).toBe(2);
      // different sags: the vertical scales spread at least 0.2
      const sy = bays.map((p) => (p.span as number[])[3] as number);
      expect(Math.max(...sy) - Math.min(...sy)).toBeGreaterThan(0.2);
    }
  });
  it('ends every bay on a pole and every drop on a pole and a wall, never in the air', () => {
    for (const p of mass.filter((q) => q.role === 'bay' || q.role === 'drop')) {
      const [e0, e1] = ends(p) as [number[], number[]];
      const onPole = (e: number[]): boolean => POLES.some((q) => Math.hypot((e[0] as number) - q.x, (e[2] as number) - q.z) < 0.2 && (e[1] as number) > q.y + 5.5 && (e[1] as number) < q.y + 8.5);
      const onWall = (e: number[]): boolean => FRONTS.some((f) => Math.abs((e[2] as number) - f.z0) <= MASS.wallOut + 1e-6 && (e[0] as number) >= f.x0 && (e[0] as number) <= f.x1 && (e[1] as number) <= f.y + f.h);
      if (p.role === 'bay') expect(onPole(e0) && onPole(e1)).toBe(true);
      else expect((onPole(e0) && onWall(e1)) || (onPole(e1) && onWall(e0))).toBe(true);
    }
  });
  it('keeps every lowest line LOW_M over the ground', () => {
    for (const p of mass.filter((q) => q.span)) expect(clearance(p, MASS, 0.15)).toBeGreaterThanOrEqual(LOW_M - 1e-9);
  });
  it('puts a clamp cluster at each band a pole uses and one coil down every shaft', () => {
    for (const q of POLES) {
      const here = mass.filter((p) => Math.hypot(p.x - q.x, p.z - q.z) < 1e-6);
      expect(here.filter((p) => p.role === 'coil')).toHaveLength(1);
      const clamps = here.filter((p) => p.role === 'clamps');
      expect(clamps.length).toBeGreaterThanOrEqual(1);
      for (const c of clamps) expect(MASS.bands.some((b) => Math.abs(c.y - q.y - b) < 1e-9)).toBe(true);
    }
  });
  it('fans drops along the front, not to one point', () => {
    const drops = mass.filter((p) => p.role === 'drop');
    expect(drops.length).toBeGreaterThanOrEqual(POLES.length * MASS.drops[0] - 3);
    const xs = drops.map((p) => Math.round(ends(p).find((e) => Math.abs((e[2] as number) + 6) < 0.1)?.[0] as number));
    expect(new Set(xs).size).toBeGreaterThan(POLES.length * 3);
  });
  it('is the same for the same seed', () => {
    expect(layMass(POLES, FRONTS, MASS, 1039)).toEqual(mass);
  });
  it('finds a wall point on the street side of the front, inside its ends', () => {
    const [x, z] = wallPoint(FRONTS[0] as MassFront, -10, 0.55, 40, 0.1);
    expect(x).toBeCloseTo(-2.1, 6);
    expect(z).toBeCloseTo(-5.9, 6);
  });
});
