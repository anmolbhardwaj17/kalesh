// Tests of the electric poles and their cables (P2-353, tools/bake/areas/dressing_wires.ts): the bay's hanging depth
// mirrors kit_cables.gd; a span hangs from clamp to clamp with its sag vertical and keeps its clear heights; poles stand
// one every pitch along a kerb with a bay per run between neighbours, drops to the wall behind and lines across the
// road to poles of the far kerb; the data drops a ring's wires whole when its pole or cable is not accepted.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DressData, Edge, FitFn, Placement, Try, XZ } from '../bake/areas/dressing.ts';
import { withoutUnaccepted } from '../bake/areas/dressing.ts';
import type { Pole, WireSpec, WireWorld } from '../bake/areas/dressing_wires.ts';
import { attach, bayDepth, facadeHit, hang, layWires, neighbours } from '../bake/areas/dressing_wires.ts';

const ROOT = path.resolve(__dirname, '..', '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'dressing.json'), 'utf8')) as DressData;
const GD = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', 'kit_cables.gd'), 'utf8');
const MARKET = DATA.wires?.pd01_market as WireSpec;

/** The fixture: a kerb along x 0..150 at z 0 (the road z < 0, a lane z -14..-0.5), the footpath z 0..3, a building
 * wall at z 9; the far kerb at z -20 (its walk z -20..-23); street lamps every 35 m at z 1.3 from x 10. */
const near: Edge = { kind: 'foot:road', pts: [[0, 0], [150, 0]], area: 'm' };
const far: Edge = { kind: 'foot:road', pts: [[150, -20], [0, -20]], area: 'f' };
const wall: Edge = { kind: 'open:building', pts: [[0, 9], [150, 9]], area: 'm' };
const lamps: XZ[] = Array.from({ length: 5 }, (_, i) => [10 + i * 35, 1.3] as XZ);
function world(taken: Try[] = []): WireWorld {
  const fit: FitFn = (t: Try, take = true) => {
    if (taken.some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 0.6)) return false;
    if (take) taken.push(t);
    return true;
  };
  return {
    fit,
    groundY: () => 0,
    inLane: (_x, z) => z < -0.5 && z > -19.5,
    buildDist: (_x, z) => (z >= 9 ? 0 : 9 - z),
    lamps,
  };
}
const spec = (over: Partial<WireSpec> = {}): WireSpec => ({ ...MARKET, ...over });

describe('the cable bay', () => {
  it('hangs as deep as kit_cables.gd draws it: the data names its bay and top, the deepest line is the slack one', () => {
    const num = (re: RegExp): number => Number((GD.match(re) as RegExpMatchArray)[1]);
    const bay = num(/const BAY_M := ([\d.]+)/);
    const top = num(/const TOP := ([\d.]+)/);
    for (const w of Object.values(DATA.wires ?? {})) {
      expect(w.bay).toBe(bay);
      expect(w.top).toBe(top);
    }
    // the sags of the bundles and lines (third field of BUNDLES rows and second of LINES rows): the deepest is bayDepth's
    const rows = (name: string): number[][] => {
      const body = (GD.split(`const ${name} := [`)[1] as string).split('\n]')[0] as string;
      return [...body.matchAll(/^\s*\[([^\n]*)\],?$/gm)].map((m) => (m[1] as string).split(',').map((v) => Number(v.trim())));
    };
    const sags = [...rows('BUNDLES').map((r) => r[2] as number), ...rows('LINES').map((r) => r[1] as number)];
    expect(sags.length).toBe(8);
    expect(bayDepth(0.5)).toBeCloseTo(Math.max(...sags), 5);
    // the deepest thing of the bay (the spare loop) is on its module floor: TOP under its ends
    let deepest = 0;
    for (let k = 0; k <= 200; k++) deepest = Math.max(deepest, bayDepth(k / 200));
    expect(Math.abs(deepest - top)).toBeLessThan(0.06);
    expect(bayDepth(0)).toBe(0);
    expect(bayDepth(1)).toBe(0);
    // the kite left the bay (a one-off event, not on every span)
    expect(GD).not.toMatch(/_kite\(/);
  });

  it('hangs from clamp to clamp: its ends land on both points, its sag stays vertical, its lowest line keeps clear', () => {
    const a: [number, number, number] = [10, 7.85, 0.5];
    const b: [number, number, number] = [40, 7.85, 0.5];
    const p = hang(spec(), a, b, 1.5, 'm', world()) as Placement;
    expect(typeof p).toBe('object');
    const [cx, cy, cz, sy] = p.span as number[];
    expect([cx, cy, cz, sy]).toEqual([30 / 8, 0, 0, 1.5]);
    // the bay's ends (local x -+4, y TOP) map to a and b through the game's basis (x column the chord over the bay)
    for (const [u, at] of [[-4, a], [4, b]] as const) {
      expect(p.x + (cx as number) * u).toBeCloseTo(at[0], 6);
      expect((p.y as number) + (cy as number) * u + MARKET.top * (sy as number)).toBeCloseTo(at[1], 6);
      expect(p.z + (cz as number) * u).toBeCloseTo(at[2], 6);
    }
    expect(p.f).toBe(true);
    // across a lane: the lowest line must keep 5.8 m; too slack a bay is refused, over a building or past a lamp too
    expect(hang(spec(), [10, 7.85, 0.2], [10, 7.85, -20.2], 1.1, 'f', world())).not.toBe('clear');
    expect(hang(spec(), [10, 6.6, 0.2], [10, 6.6, -20.2], 1.6, 'f', world())).toBe('clear');
    expect(hang(spec(), [10, 7.85, 5], [10, 7.85, 30], 1.0, 'm', world())).toBe('building');
    expect(hang(spec(), [5, 7.85, 1.3], [20, 7.85, 1.3], 1.0, 'm', world())).toBe('lamp');
    // a drop ends in its wall: the wall end may touch the building, nothing else may
    expect(typeof hang(spec(), [12, 3.8, 9.25], [12, 5.4, 0.4], 0.9, 'm', world(), true)).toBe('object');
  });
});

describe('the poles and their lines', () => {
  const data = { ...DATA, wires: { m: spec(), f: { ...(DATA.wires?.pd01_fort as WireSpec), cross: { ...(DATA.wires?.pd01_fort?.cross as NonNullable<WireSpec['cross']>), from: 'm' } } } } as DressData;
  const laid = layWires(data.wires as Record<string, WireSpec>, new Map([['m', [near, wall]], ['f', [far]]]), [wall], data, world(), 7);

  it('stand one every pitch along the kerb, off the lamps, facing the road', () => {
    const mine = laid.poles.filter((p) => p.area === 'm').sort((a, b) => a.x - b.x);
    expect(mine.length).toBeGreaterThanOrEqual(4);
    expect(mine.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < mine.length; i++) {
      const d = (mine[i] as Placement).x - (mine[i - 1] as Placement).x;
      expect(d).toBeGreaterThan(MARKET.pitch![0] - MARKET.slide * 2 - 0.01);
      expect(d).toBeLessThan(MARKET.pitch![1] + MARKET.slide * 2 + 0.01);
    }
    for (const p of mine) {
      expect(p.z).toBeCloseTo(MARKET.out, 6);
      for (const l of lamps) expect(Math.hypot(l[0] - p.x, l[1] - p.z)).toBeGreaterThanOrEqual(MARKET.lampGap);
      // the front (-Z of the kind, Godot yaw) to the road (-z here)
      expect(-Math.cos(p.yaw)).toBeCloseTo(-1, 6);
    }
  });

  it('hang a bay per run between neighbours, a drop to the wall and the lines across the road', () => {
    const mine = laid.poles.filter((p) => p.area === 'm');
    const runs = laid.spans.filter((s) => s.area === 'm' && Math.abs((s.span as number[])[2] as number) < 0.05);
    expect(runs.length).toBe((mine.length - 1) * (MARKET.runs?.length ?? 0));
    const drops = laid.spans.filter((s) => s.area === 'm' && Math.abs((s.span as number[])[2] as number) >= 0.05);
    expect(drops.length).toBe(Math.ceil(mine.length / (MARKET.drops?.every ?? 1)));
    // every drop ends in the wall (z 9 to 9.25) and at the pole's back
    for (const d of drops) {
      const sp = d.span as number[];
      const zs = [d.z - (sp[2] as number) * 4, d.z + (sp[2] as number) * 4].sort((a, b) => a - b);
      expect(zs[1]).toBeGreaterThan(9);
      expect(zs[1]).toBeLessThan(9.3);
      expect(zs[0]).toBeCloseTo(MARKET.out + (MARKET.drops?.z ?? 0), 6);
    }
    const cross = laid.spans.filter((s) => s.area === 'f');
    const farPoles = laid.poles.filter((p) => p.area === 'f');
    expect(cross.length).toBe(DATA.wires?.pd01_fort?.cross?.count);
    expect(farPoles.length).toBe(cross.length);
    // every line over the lanes keeps 5.8 m
    expect(laid.clearance.length).toBe(cross.length);
    for (const c of laid.clearance) expect(c).toBeGreaterThanOrEqual(5.8);
  });

  it('pairs neighbours along one kerb only, never across the road', () => {
    const P = (x: number, z: number, fz: number): Pole => ({ x, z, y: 0, fx: 0, fz, area: 'm', edge: 'foot:road' });
    const pairs = neighbours(spec(), [P(0, 0, -1), P(30, 0, -1), P(0, -20, 1), P(30, -20, 1)]);
    for (const [a, b] of pairs) expect(a.z).toBe(b.z);
    expect(pairs.length).toBe(2);
    expect(attach(P(0, 0, -1), 7.85, -0.08)).toEqual([0, 7.85, -0.08]);
    expect(facadeHit(5, 0, 0, 1, 14, [wall])?.d).toBeCloseTo(9, 6);
  });

  it('leave the street whole when the pole is not accepted (cables hang on poles)', () => {
    const accepted = new Set(Object.keys(DATA.kinds).filter((k) => k !== 'electric_pole'));
    const left = withoutUnaccepted(DATA, accepted);
    expect(left.dropped).toContain('electric_pole');
    expect(Object.keys(left.data.wires ?? {})).toEqual([]);
  });
});
