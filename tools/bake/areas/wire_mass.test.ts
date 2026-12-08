// The wire mass placement (P2-1039, wire_mass.ts); the look-dev strip it lays: tools/look/wire_strip.test.mjs.
import { describe, expect, it } from 'vitest';
import { alongStreet, bay, clearance, clipEdges, depthOf, fieldFronts, frontsOf, layMass, layMassStreet, MASS, wallPoint, type MassFront, type MassPole, type MassStreet } from './wire_mass.ts';
import { LOW_M, type WireWorld } from './dressing_wires.ts';
import type { Edge, Try, XZ } from './dressing.ts';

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

// (P2-1041) the mass on a street of the plot pass: a kerb, a service lane behind the walk and a front of short wall pieces
describe('wire mass on a street', () => {
  const kerb: Edge = { kind: 'foot:road', pts: [[0, 0], [160, 0]], area: 'a' };
  // the wall at z 12 in 3 m pieces (the OSM outline of an arc), past a service lane from z 4 to z 8
  const wall: Edge = { kind: 'open:building', pts: Array.from({ length: 54 }, (_, i) => [i * 3, 12] as XZ), area: 'a' };
  const taken: Try[] = [];
  const world: WireWorld = {
    fit: (t: Try, take = true) => { if (take) taken.push(t); return true; },
    groundY: () => 0,
    inLane: (_x, z) => (z < -0.5 && z > -19.5) || (z > 4 && z < 8),
    buildDist: (_x, z) => Math.abs(12 - z),
    lamps: [],
  };
  const st: MassStreet = { area: 'a', pole: 'electric_pole', edges: ['foot:road'], box: [10, -30, 150, 30], out: 0.45, pitch: [24, 30], slide: 4, lampGap: 3, reach: 30, chord: 8, frontH: 10.5, clear: 5.8 };
  const m = layMassStreet('t', st, new Map([['a', [kerb]]]), [wall], world, 1041);
  it('lays poles inside the box along the kerb, each only probing its ground', () => {
    expect(m.poles.length).toBeGreaterThanOrEqual(4);
    for (const p of m.poles) expect(p.x >= 10 && p.x <= 150).toBe(true);
    expect(taken).toHaveLength(0);
  });
  it('lays bays, drops, clamps and coils, every piece formal and hung on its own record', () => {
    const roles = new Set(m.pieces.map((p) => p.edge));
    for (const r of ['wire:mass_bay', 'wire:mass_drop', 'wire:mass_clamps', 'wire:mass_coil']) expect(roles.has(r)).toBe(true);
    for (const p of m.pieces) expect(p.f).toBe(true);
  });
  it('ends each drop on a wall piece, spread along the front, and keeps 5.8 m over the service lane', () => {
    const drops = m.pieces.filter((p) => p.edge === 'wire:mass_drop');
    const wallEnds = drops.map((p) => {
      const sp = p.span as number[];
      return [-1, 1].map((s) => [p.x + (sp[0] as number) * 4 * s, p.z + (sp[2] as number) * 4 * s]).find((e) => Math.abs((e[1] as number) - 12) < 0.1);
    });
    for (const e of wallEnds) expect(e).toBeDefined();
    expect(new Set(wallEnds.map((e) => Math.round((e as number[])[0] as number))).size).toBeGreaterThan(m.poles.length * 2);
    for (const p of drops) {
      const sp = p.span as number[];
      for (let k = 0; k <= 40; k++) {
        const t = k / 40;
        const z = p.z + (sp[2] as number) * 4 * (2 * t - 1);
        if (z <= 4 || z >= 8) continue;
        const y = (p.y as number) + MASS.top * (sp[3] as number) + (sp[1] as number) * 4 * (2 * t - 1) - (sp[3] as number) * depthOf(p.k, t);
        expect(y).toBeGreaterThanOrEqual(5.8 - 1e-6);
      }
    }
  });
  it('clips edges to the box and a band round a centre', () => {
    expect(clipEdges([kerb], [10, -1, 50, 1])[0]?.pts.every((p) => p[0] >= 10 && p[0] <= 50)).toBe(true);
    const arc: Edge = { kind: 'foot:road', pts: Array.from({ length: 37 }, (_, i) => [Math.cos(i / 6) * (i < 18 ? 140 : 120), Math.sin(i / 6) * (i < 18 ? 140 : 120)] as XZ), area: 'a' };
    for (const e of clipEdges([arc], [-200, -200, 200, 200], { c: [0, 0], r: [136, 149] })) for (const p of e.pts) expect(Math.hypot(p[0], p[1])).toBeGreaterThanOrEqual(136);
  });
  it('cuts a wall into chords of at most its chord length', () => {
    for (const f of frontsOf([wall], 8)) expect(Math.hypot(f.x1 - f.x0, f.z1 - f.z0)).toBeLessThanOrEqual(8 + 1e-9);
  });
});

describe('wire mass round 3 (P2-1042): bays along the street, drops across it, the tangle', () => {
  // the strip's poles on the north kerb, fronts behind them (z -6) and across the road (z 14.5, facing north)
  const ACROSS: MassFront[] = [...FRONTS, { x0: -40, z0: 14.5, x1: -13, z1: 14.5, y: 0.15, h: 14.6 }, { x0: 13, z0: 14.5, x1: 40, z1: 14.5, y: 0.15, h: 12.8 }];
  const mass = layMass(POLES, ACROSS, MASS, 1042);
  const ends2 = (p: ReturnType<typeof bay>): number[][] => ends(p);
  it('pairs only poles of one kerb: a pole across the road is never a bay neighbour (no gantry)', () => {
    const a: MassPole = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
    expect(alongStreet(a, { x: 26, y: 0, z: 0, fx: 0, fz: 1 }, 40)).toBe(true);
    // straight across a 14 m road, and diagonally across it 20 m on
    expect(alongStreet(a, { x: 0, y: 0, z: 14, fx: 0, fz: -1 }, 40)).toBe(false);
    expect(alongStreet(a, { x: 20, y: 0, z: 14, fx: 0, fz: -1 }, 40)).toBe(false);
    // poles laid alternately on both kerbs hang no bay at all
    const zig: MassPole[] = [0, 26, 52].map((x, i) => ({ x, y: 0.15, z: i % 2 ? 14 : 0.55, fx: 0, fz: i % 2 ? -1 : 1 }));
    expect(layMass(zig, ACROSS, MASS, 7).filter((p) => p.role === 'bay')).toHaveLength(0);
  });
  it('sends a share of the drops across the road to the far fronts, the rest to the fronts behind', () => {
    const drops = mass.filter((p) => p.role === 'drop');
    const across = drops.filter((p) => ends2(p).some((e) => Math.abs((e[2] as number) - 14.5) < 0.1));
    expect(across.length).toBeGreaterThanOrEqual(3);
    expect(drops.length - across.length).toBeGreaterThan(across.length);
  });
  it('crosses lines: some bays end on another band or the other face than they start', () => {
    const bays = mass.filter((p) => p.role === 'bay');
    const crossing = bays.filter((p) => {
      const [e0, e1] = ends2(p) as [number[], number[]];
      return Math.abs((e0[1] as number) - (e1[1] as number)) > 0.4 || Math.abs((e0[2] as number) - (e1[2] as number)) > 0.15;
    });
    expect(crossing.length).toBeGreaterThanOrEqual(2);
    expect(new Set(bays.map((p) => p.k)).size).toBe(2);
  });
  it('hangs some top band bays slack, and every line still keeps LOW_M over the ground', () => {
    const sy = mass.filter((p) => p.role === 'bay').map((p) => (p.span as number[])[3] as number);
    expect(Math.max(...sy)).toBeGreaterThan(MASS.sag[1]);
    for (const p of mass.filter((q) => q.span)) expect(clearance(p, MASS, 0.15)).toBeGreaterThanOrEqual(LOW_M - 1e-9);
  });
  it('drops to the fronts behind at sign height as well as balcony height', () => {
    const wallY = mass.filter((p) => p.role === 'drop').map((p) => Math.min(...ends2(p).map((e) => e[1] as number)));
    expect(Math.min(...wallY)).toBeLessThan(0.15 + 5);
  });
  it('keeps a refused piece out: the fits check holds every bay and drop', () => {
    const none = layMass(POLES, ACROSS, MASS, 1042, (p) => !p.span);
    expect(none.filter((p) => p.span)).toHaveLength(0);
  });
  it('finds fronts from the building distance field on either side of a kerb, within its reach', () => {
    const kerb: Edge = { kind: 'foot:road', pts: [[0, 0], [60, 0]], area: 'a' };
    // buildings 3 m behind the kerb (z -3 and beyond) and 20 m across (z 20 and beyond, out of a 9 m reach)
    const world = { buildDist: (_x: number, z: number) => (z <= -3 ? 0 : z >= 20 ? 0 : Math.min(z + 3, 20 - z)) } as WireWorld;
    const fr = fieldFronts([kerb], world, 3, 9);
    expect(fr.length).toBeGreaterThan(10);
    for (const f of fr) expect(Math.abs(f.z0 + 3) <= 0.5 && Math.abs(f.z1 + 3) <= 0.5).toBe(true);
  });
  it('keeps to one kerb on a street with a side', () => {
    const k1: Edge = { kind: 'foot:road', pts: [[0, 0], [160, 0]], area: 'a' };
    const k2: Edge = { kind: 'foot:road', pts: [[160, 10], [0, 10]], area: 'a' };
    const world: WireWorld = { fit: () => true, groundY: () => 0, inLane: (_x, z) => z > 0.5 && z < 9.5, buildDist: (_x, z) => (z <= -3 || z >= 13 ? 0 : 5), lamps: [] };
    const st: MassStreet = { area: 'a', pole: 'electric_pole', edges: ['foot:road'], box: [10, -30, 150, 30], side: [0, -1], out: 0.45, pitch: [24, 30], slide: 4, lampGap: 3, reach: 30, chord: 3, frontH: 12, clear: 5.8, wallReach: 9 };
    const m = layMassStreet('s', st, new Map([['a', [k1, k2]]]), [], world, 1042);
    expect(m.poles.length).toBeGreaterThanOrEqual(4);
    for (const p of m.poles) expect(p.z).toBeLessThan(1);
    expect(m.pieces.some((p) => p.edge === 'wire:mass_bay')).toBe(true);
    // drops cross the road to the fronts at z 13, each keeping 5.8 m over the lane
    const across = m.pieces.filter((p) => p.edge === 'wire:mass_drop' && p.span && Math.abs(p.z + (p.span[2] as number) * 4 - 13) < 1 || (p.span && Math.abs(p.z - (p.span[2] as number) * 4 - 13) < 1 && p.edge === 'wire:mass_drop'));
    expect(across.length).toBeGreaterThan(0);
  });
});
