import { describe, expect, it } from 'vitest';
import type { Strip } from '../roads/model';
import { BESIDE_GAP_M, BESIDE_SLOPE, BESIDE_STEP_M, findBesideArms } from './besidearms';
import { checkElevation } from './checks';
import { junctionRing } from './crossings';
import { solveBlockElevation } from './solve';

/** A straight strip with a station every 4 m: `half` is half its width, `h` its height at every station. */
const strip = (id: string, pts: [number, number][], half: number, h: (i: number) => number = () => 0): Strip => ({
  id, edge: id, kind: 'road', cls: 'tertiary', link: false, name: id, ways: [`way/${id}`], hero: null,
  lanes: [{ type: 'drive', dir: 0, width: 2 * half, raise: 0 }],
  st: pts.map(([x, z], i) => {
    const [x1, z1] = pts[Math.min(i + 1, pts.length - 1)] as [number, number];
    const [x0, z0] = pts[Math.max(i - 1, 0)] as [number, number];
    const l = Math.hypot(x1 - x0, z1 - z0);
    return { x, z, nx: (z1 - z0) / l, nz: -(x1 - x0) / l, s: i * 4, h: h(i), g: 0, b: [half, -half], layer: 0, bridge: false, structure: 0 as const, edgeRaise: 0 };
  }),
});

describe('junction arms side by side (P2-230)', () => {
  // a carriageway along x that ends at the junction at x = 100, and a ramp that joins it at 10 degrees and ends 12 m
  // before it, 9 m to one side there: half widths 5 and 2.5, so the edges are 1.5 m apart at the ramp's end
  const main = strip('main', Array.from({ length: 26 }, (_, i) => [4 * i, 0] as [number, number]), 5);
  const tan = Math.tan((10 * Math.PI) / 180);
  const ramp = strip('ramp', Array.from({ length: 23 }, (_, i) => [4 * i, 9 + (88 - 4 * i) * tan] as [number, number]), 2.5);
  const out = strip('out', Array.from({ length: 10 }, (_, i) => [104 + 4 * i, 0] as [number, number]), 5);
  const junction = { arms: [{ strip: 0, end: 'end' as const }, { strip: 1, end: 'end' as const }, { strip: 2, end: 'start' as const }] };

  it('holds the cut of the ramp to the carriageway beside it, and nothing else', () => {
    const s = findBesideArms([main, ramp, out], [junction]);
    // one sample: the ramp's cut against the carriageway. The carriageway's own cut lies past the ramp's end, the arm
    // that leaves is beside nothing, and the ramp further out is a road of its own
    expect(s.map((b) => `${b.strip}:${b.station}>${b.other}`)).toEqual([`1:${ramp.st.length - 1}>0`]);
    const end = s[0];
    expect(end?.gapM).toBeCloseTo(9 - 5 - 2.5, 1);
    expect(end?.gapM).toBeLessThanOrEqual(BESIDE_GAP_M);
    expect(end?.stepM).toBeCloseTo(BESIDE_STEP_M + BESIDE_SLOPE * 1.5, 2);
    // the point beside the ramp's end is on the carriageway at x = 88: station 22
    expect((end?.otherStation ?? 0) + (end?.t ?? 0)).toBeCloseTo(22, 1);
  });

  it('leaves arms that cross or stand apart alone', () => {
    // a side road that meets the junction square on
    const side = strip('side', Array.from({ length: 10 }, (_, i) => [100, 44 - 4 * i] as [number, number]), 3);
    expect(findBesideArms([main, side, out], [junction])).toEqual([]);
    // a deck that ends beside the carriageway on the ground: another level, a fault of the road map
    const deck: Strip = { ...ramp, st: ramp.st.map((st) => ({ ...st, layer: 1, bridge: true })) };
    expect(findBesideArms([main, deck, out], [junction])).toEqual([]);
    // a ramp that ends beside the carriageway with 6 m between the edges
    const far = strip('far', Array.from({ length: 23 }, (_, i) => [4 * i, 13.5] as [number, number]), 2.5);
    expect(findBesideArms([main, far, out], [junction])).toEqual([]);
  });
});

describe('the solve holds an arm cut to the arm beside it only when asked (P2-230)', () => {
  it('lists the two strips of a listed fault as left out', () => {
    const main = strip('main', Array.from({ length: 26 }, (_, i) => [4 * i, 0] as [number, number]), 5);
    const ramp = strip('ramp', Array.from({ length: 23 }, (_, i) => [4 * i, 9] as [number, number]), 2.5);
    const out = strip('out', Array.from({ length: 10 }, (_, i) => [104 + 4 * i, 0] as [number, number]), 5);
    const junction = { arms: [{ strip: 0, end: 'end' as const }, { strip: 1, end: 'end' as const }, { strip: 2, end: 'start' as const }] };
    expect(findBesideArms([main, ramp, out], [junction])).toHaveLength(1);
    expect(findBesideArms([main, ramp, out], [junction], ['ramp'])).toEqual([]);
    expect(findBesideArms([main, ramp, out], [junction], ['ma*'])).toEqual([]);
    expect(findBesideArms([main, ramp, out], [junction], ['other'])).toHaveLength(1);
  });
});

describe('a ramp that joins a carriageway on fill (P2-230, the Nizamuddin bridge head)', () => {
  // the carriageway stands on a bank 6 m over the ground the ramp comes from; the ramp joins it at 10 degrees and
  // its cut lies 22 m before the junction centre, 1.5 m edge to edge from the carriageway
  const make = (): { strips: Strip[]; junctions: { centre: { x: number; z: number }; ring: { x: number; z: number }[]; arms: { strip: number; end: 'start' | 'end' }[] }[] } => {
    const tan = Math.tan((10 * Math.PI) / 180);
    const strips = [
      strip('main', Array.from({ length: 26 }, (_, i) => [4 * i, 0] as [number, number]), 5),
      strip('ramp', Array.from({ length: 43 }, (_, i) => [4 * i - 80, 9 + (88 - (4 * i - 80)) * tan] as [number, number]), 2.5),
      strip('out', Array.from({ length: 20 }, (_, i) => [120 + 4 * i, 0] as [number, number]), 5),
    ];
    const centre = { x: 110, z: 0 };
    const arms = [{ strip: 0, end: 'end' as const }, { strip: 1, end: 'end' as const }, { strip: 2, end: 'start' as const }];
    return { strips, junctions: [{ centre, ring: junctionRing(strips, centre, arms), arms }] };
  };
  // the bank: 6 m high under the carriageway (z under 6), the ground beside it at 200
  const ground = (_x: number, z: number): number => 200 + 6 * (z <= 5.5 ? 1 : z >= 7 ? 0 : (7 - z) / 1.5);
  const apart = (strips: Strip[]): number => {
    const cut = strips[1]!.st[strips[1]!.st.length - 1]!;
    // the carriageway beside the ramp's cut (x = 88: station 22)
    return strips[0]!.st[22]!.h - cut.h;
  };

  it('without the rule the ramp reaches the junction more than a metre under the carriageway beside it', () => {
    const m = make();
    const res = solveBlockElevation({ strips: m.strips, joints: [], junctions: m.junctions, pairs: [], ground });
    expect(apart(m.strips)).toBeGreaterThan(1);
    // and the checks do not look: the rule is off
    const c = checkElevation(m.strips, [], m.junctions, res);
    expect(c.steps.besideArms).toBe(0);
  });

  it('with the rule the cut stands within its step of the carriageway, inside every other limit', () => {
    const m = make();
    const res = solveBlockElevation({ strips: m.strips, joints: [], junctions: m.junctions, pairs: [], ground, beside: { skip: [] } });
    expect(Math.abs(apart(m.strips))).toBeLessThanOrEqual(BESIDE_STEP_M + BESIDE_SLOPE * 1.5 + 0.01);
    const c = checkElevation(m.strips, [], m.junctions, res);
    expect(c.steps.besideArms).toBe(1);
    expect(c.steps.besideOverM).toBeLessThanOrEqual(0.01);
    expect(c.findings.filter((f) => f.kind === 'grade' || f.kind === 'junction')).toEqual([]);
    // a listed fault is left as it was
    const n = make();
    solveBlockElevation({ strips: n.strips, joints: [], junctions: n.junctions, pairs: [], ground, beside: { skip: ['ramp'] } });
    expect(apart(n.strips)).toBeGreaterThan(1);
  });
});
