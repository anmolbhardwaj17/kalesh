// The paths of one arriving arm never cross (P2-1157): at a split the arm's lanes are shared out in order between the
// exits, kerb side lanes to the kerb side exit; the lane check counts pairs of one arm's paths that cross.
import { describe, expect, it } from 'vitest';
import { lanePose, planTurns, turnKindOf, turnPath } from './connect';
import type { ArmLane, ArmView, TurnPlan } from './connect';
import { checkArmCrossings, pathsCross } from './lanechecks';

const DEG = Math.PI / 180;
/** A one-way arm of n lanes, lanes listed kerb side last for an arriving arm as the bake lists them (lat rising). */
const oneWay = (n: number, flow: 1 | -1): ArmLane[] => Array.from({ length: n }, (_, k) => ({ k, lat: (k - (n - 1) / 2) * 3.5, width: 3.5, flow }));
/** An arm d metres from the centre whose outward direction is `bearing` degrees left of north (north is -Z). */
const armAt = (edge: string, bearing: number, d: number, lanes: ArmLane[], turns?: string[][]): ArmView => {
  const ox = -Math.sin(bearing * DEG);
  const oz = -Math.cos(bearing * DEG);
  return { x: ox * d, z: oz * d, ox, oz, edge, paired: [], lanes, ...(turns ? { turns } : {}) };
};

/** The made split: a 4 lane one-way road from the south forks into two 4 lane roads `half` degrees left and right of straight on. */
const split = (half: number, turns?: string[][]): ArmView[] => [
  { ...armAt('in', 180, 20, oneWay(4, -1), turns) },
  armAt('kerbside', half, 40, oneWay(4, 1)),
  armAt('fastside', -half, 40, oneWay(4, 1)),
];

const pathsOf = (arms: readonly ArmView[], plan: TurnPlan) =>
  plan.turns.map((t) => {
    const a = arms[t.from] as ArmView;
    const b = arms[t.to] as ArmView;
    const g = turnPath(lanePose(a, a.lanes.find((l) => l.k === t.fromLane) as ArmLane, true), lanePose(b, b.lanes.find((l) => l.k === t.toLane) as ArmLane, false));
    return { from: [t.from, t.fromLane] as [number, number], to: [t.to, t.toLane] as [number, number], fromArm: t.from, pts: g.pts };
  });
const crossings = (arms: readonly ArmView[], plan: TurnPlan): number => checkArmCrossings([{ id: 'j', paths: pathsOf(arms, plan) }]).pairs;
/** The rule as the bake runs it: the planner's own path lines say what crosses. */
const ruled = (arms: readonly ArmView[]): TurnPlan => {
  const line = (f: number, a: ArmLane, t: number, b: ArmLane) => turnPath(lanePose(arms[f]!, a, true), lanePose(arms[t]!, b, false)).pts;
  return planTurns(arms, [], undefined, undefined, { armOrder: true, crosses: (f, a, ta, la, b, tb, lb) => pathsCross(line(f, a, ta, la), line(f, b, tb, lb)) });
};
const reachesEveryLane = (arms: readonly ArmView[], plan: TurnPlan): boolean =>
  arms.every((a, i) => a.lanes.every((l) => (l.flow < 0 ? plan.turns.some((t) => t.from === i && t.fromLane === l.k) : plan.turns.some((t) => t.to === i && t.toLane === l.k))));

describe('one arm, paths that never cross (P2-1157)', () => {
  it('the check counts two lanes of one arm that cross, never a fan from one lane or a merge into one', () => {
    const p = (fromLane: number, toLane: number, pts: [number, number][]) => ({ from: [1, fromLane] as [number, number], to: [2, toLane] as [number, number], fromArm: 0, pts: pts.map(([x, z]) => ({ x, z })) });
    const crossing = [p(0, 1, [[0, 0], [10, 20]]), p(1, 0, [[10, 0], [0, 20]])];
    const fan = [p(0, 0, [[0, 0], [0, 20]]), p(0, 1, [[0, 0], [10, 20]])];
    const merge = [p(0, 0, [[0, 0], [5, 20]]), p(1, 0, [[10, 0], [5, 20]])];
    expect(checkArmCrossings([{ id: 'x', paths: crossing }])).toMatchObject({ pairs: 1, junctionsWith: 1, list: [{ junction: 'x', arm: 0, pairs: 1 }] });
    expect(checkArmCrossings([{ id: 'f', paths: fan }, { id: 'm', paths: merge }]).pairs).toBe(0);
    // paths of two arms may cross: the junction serves those in turn
    expect(checkArmCrossings([{ id: 'y', paths: [crossing[0]!, { ...crossing[1]!, fromArm: 1 }] }]).pairs).toBe(0);
    expect(pathsCross([{ x: 0, z: 0 }, { x: 10, z: 0 }], [{ x: 10, z: -5 }, { x: 10, z: 5 }])).toBe(false);
  });

  it('a split under 30 degrees apart: today every lane goes to both exits and they cross; shared out in order they never do', () => {
    const arms = split(12);
    expect(turnKindOf(arms[0]!, arms[1]!).kind).toBe('straight');
    expect(turnKindOf(arms[0]!, arms[2]!).kind).toBe('straight');
    const before = planTurns(arms);
    expect(crossings(arms, before)).toBeGreaterThan(0);
    const plan = planTurns(arms, [], undefined, undefined, { armOrder: true });
    expect(plan.untangled).toBe(1);
    expect(plan.armCrossings).toBe(0);
    expect(crossings(arms, plan)).toBe(0);
    expect(reachesEveryLane(arms, plan)).toBe(true);
    expect(crossings(arms, ruled(arms))).toBe(0);
    // the arriving lanes from the kerb (the driver's left, lat lowest): two to the kerb side exit, two to the fast side
    const kerbFirst = [...arms[0]!.lanes].sort((a, b) => a.lat - b.lat).map((l) => l.k);
    const to = (k: number) => [...new Set(plan.turns.filter((t) => t.from === 0 && t.fromLane === k).map((t) => t.to))];
    expect(kerbFirst.map(to)).toEqual([[1], [1], [2], [2]]);
    // both exits keep the same arm pair
    expect(plan.pairs.filter((p) => p.from === 0).map((p) => p.to).sort()).toEqual([1, 2]);
  });

  it('the same split with turn:lanes on the arm: the lanes marked for the movement are shared out, nothing crosses', () => {
    // kerb lane first: all four through, the fast lane may also bear right
    const arms = split(12, [['through'], ['through'], ['through'], ['through', 'slight_right']]);
    const before = planTurns(arms);
    expect(before.laneArms).toBe(1);
    expect(crossings(arms, before)).toBeGreaterThan(0);
    const plan = planTurns(arms, [], undefined, undefined, { armOrder: true });
    expect(plan.laneArms).toBe(1);
    expect(plan.armCrossings).toBe(0);
    expect(crossings(arms, plan)).toBe(0);
    expect(reachesEveryLane(arms, plan)).toBe(true);
    const geo = ruled(arms);
    expect(crossings(arms, geo)).toBe(0);
    expect(reachesEveryLane(arms, geo)).toBe(true);
  });

  it('a fork into a straight on and a left at 35 degrees (f:jf4853): filled in lanes no longer cross the straight on', () => {
    const arms: ArmView[] = [armAt('in', 180, 20, oneWay(4, -1)), armAt('ahead', -5, 40, oneWay(4, 1)), armAt('left', 35, 40, oneWay(4, 1))];
    expect(turnKindOf(arms[0]!, arms[2]!).kind).toBe('left');
    const before = planTurns(arms);
    expect(crossings(arms, before)).toBeGreaterThan(0);
    const plan = planTurns(arms, [], undefined, undefined, { armOrder: true });
    expect(crossings(arms, plan)).toBe(0);
    expect(plan.armCrossings).toBe(0);
    expect(reachesEveryLane(arms, plan)).toBe(true);
    const geo = ruled(arms);
    expect(crossings(arms, geo)).toBe(0);
    expect(geo.armCrossings).toBe(0);
    expect(reachesEveryLane(arms, geo)).toBe(true);
  });

  it('a 4 lane arm 25 m to the side of the two roads it splits into (the f:jf4853 shape): the lanes shared so no line crosses', () => {
    // the arm comes in 25 m east of the split: the straight on is a long sideways shift, the left a fillet
    const inArm: ArmView = { ...armAt('in', 180, 20, oneWay(4, -1)), x: 25 };
    const arms: ArmView[] = [inArm, armAt('ahead', -3, 45, oneWay(4, 1)), armAt('left', 35, 45, oneWay(4, 1))];
    const before = planTurns(arms);
    expect(crossings(arms, before)).toBeGreaterThan(0);
    const plan = ruled(arms);
    expect(plan.untangled).toBe(1);
    expect(crossings(arms, plan)).toBe(0);
    expect(reachesEveryLane(arms, plan)).toBe(true);
    expect(new Set(plan.turns.filter((t) => t.from === 0).map((t) => t.to))).toEqual(new Set([1, 2]));
  });

  it('an ordinary cross keeps its plan with the rule on', () => {
    const two = (): ArmLane[] => [
      { k: 0, lat: -5.25, width: 3.5, flow: -1 }, { k: 1, lat: -1.75, width: 3.5, flow: -1 },
      { k: 2, lat: 1.75, width: 3.5, flow: 1 }, { k: 3, lat: 5.25, width: 3.5, flow: 1 },
    ];
    const arms = [0, 90, 180, 270].map((b) => armAt(`a${b}`, b, 14, two()));
    const off = planTurns(arms);
    const on = planTurns(arms, [], undefined, undefined, { armOrder: true });
    expect(on.untangled).toBe(0);
    expect(on.turns).toEqual(off.turns);
    expect(ruled(arms).turns).toEqual(off.turns);
    expect(crossings(arms, on)).toBe(0);
  });
});
