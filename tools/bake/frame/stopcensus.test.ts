// The stop line and zebra census (P2-470, tools/bake/frame/stopcensus.ts).
import { describe, expect, it } from 'vitest';
import type { CensusModel } from './stopcensus.ts';
import { stopCensus } from './stopcensus.ts';

// one strip 50 m east along z = 0 (left of the station order is -z), two lanes arriving at a junction at its end,
// a stop line 4 m back with a crossing; lane borders 3.3, 3, 0, -3, -3.3 (kerb, drive, drive, kerb)
const st = (x: number): number[] => [x, 0, 0, -1, x, 0, 0, 3.3, 3, 0, -3, -3.3];
const model = (stopBack: number, control = 'priority', crossing = true): CensusModel => ({
  strips: [{ id: 'S0', edge: 'E0', cls: 'secondary', lanes: [{ type: 'kerb', dir: 0, width: 0.3, raise: 0.15 }, { type: 'drive', dir: 1, width: 3, raise: 0 }, { type: 'drive', dir: 1, width: 3, raise: 0 }, { type: 'kerb', dir: 0, width: 0.3, raise: 0.15 }] as CensusModel['strips'][number]['lanes'], st: [st(0), st(25), st(50)] }],
  junctions: [{ id: 'J', control, arms: [{ strip: 0, end: 'end', stopBack, crossing }] }],
});
const rect = (x0: number, x1: number, z0: number, z1: number): number[] => [x0, z0, x1, z0, x1, z1, x0, z0, x1, z1, x0, z1];
const reader = (tris: number[]) => (tx: number, tz: number): Float64Array | null => (tx === 0 && tz === 0 ? Float64Array.from(tris) : null);
const frame = (): string => 'frame';

describe('stopCensus', () => {
  it('finds the stop line and the zebra the mesh paints', () => {
    const c = stopCensus(model(4), [0, 0], frame, reader(rect(40, 50, -3, 3)));
    expect([c.armsThatStop, c.withStopLine, c.missing, c.zebrasExpected, c.zebrasPresent]).toEqual([1, 1, 0, 1, 1]);
    expect(c.list[0]?.dir).toEqual([1, 0]);
  });
  it('a line alone is not a zebra; no paint is a missing line', () => {
    const line = stopCensus(model(4), [0, 0], frame, reader(rect(45.7, 46.0, -3, 3)));
    expect([line.withStopLine, line.zebrasMissing]).toEqual([1, 1]);
    const none = stopCensus(model(4), [0, 0], frame, reader([]));
    expect([none.missing, none.list[0]?.lanesOnPaint]).toEqual([1, 0]);
  });
  it('a line over half the lanes is missing; signals stop an arm with no stop line back', () => {
    const half = stopCensus(model(4), [0, 0], frame, reader(rect(45.7, 46.0, -3, 0)));
    expect([half.missing, half.list[0]?.lanesOnPaint, half.list[0]?.lanes]).toEqual([1, 1, 2]);
    expect(stopCensus(model(0), [0, 0], frame, reader([])).armsThatStop).toBe(0);
    expect(stopCensus(model(0, 'signals', false), [0, 0], frame, reader(rect(49.5, 50, -3, 3))).withStopLine).toBe(1);
  });
  it('counts pilot tiles and pilot map roads apart', () => {
    expect(stopCensus(model(4), [0, 0], () => 'pilot', reader([])).pilotArms).toBe(1);
    const c = stopCensus(model(4), [0, 0], () => 'rim', reader([]), 250, 20, () => false);
    expect([c.armsThatStop, c.pilotRoads.armsThatStop, c.pilotRoads.missing]).toEqual([0, 1, 1]);
  });
});
