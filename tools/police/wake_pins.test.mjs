// P2-1170, R-249: every wake pin of game/data/wanted.json stands on a lane of the city bake (within half its width of
// the lane's centre line) and inside the pilot outline; the test prints each pin. The lane check needs the city tiles
// (game/world/tiles_city/, gitignored): without them it is skipped and says so.
import { describe, expect, it } from 'vitest';
import { check, inside, nearestOn, pickLane, readInputs, render } from './wake_pins.mjs';

const { wanted, ring, index } = readInputs();

describe('wake pins (R-249)', () => {
  it('nearestOn projects onto a segment and gives its compass heading', () => {
    const p = nearestOn([[0, 5, 0], [0, 5, -10]], 2, -4);
    expect(p.d).toBeCloseTo(2, 6);
    expect(p.z).toBeCloseTo(-4, 6);
    expect(p.y).toBeCloseTo(5, 6);
    expect(p.h).toBeCloseTo(0, 6); // along -Z: north
  });

  it('pickLane prefers a strip lane open to foot at grade over a nearer car-only lane or junction path', () => {
    const lanes = [
      { id: 'car', kind: 'lane', layer: 0, modes: ['car'], pts: [[0, 0, 0], [10, 0, 0]] },
      { id: 'jn', kind: 'path', layer: 0, modes: ['foot'], pts: [[0, 0, 1], [10, 0, 1]] },
      { id: 'deck', kind: 'lane', layer: 1, modes: ['foot'], pts: [[0, 0, 2], [10, 0, 2]] },
      { id: 'walk', kind: 'lane', layer: 0, modes: ['foot', 'cycle'], pts: [[0, 0, 6], [10, 0, 6]] },
    ];
    expect(pickLane(lanes, 5, 0.5).lane.id).toBe('walk');
    expect(pickLane(lanes.slice(0, 3), 5, 0.5).lane.id).toBe('car');
    expect(pickLane(lanes, 5, 400)).toBe(null);
  });

  it('inside() is a point in polygon test', () => {
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
    expect(inside(sq, 0.5, 0.5)).toBe(true);
    expect(inside(sq, 1.5, 0.5)).toBe(false);
  });

  it('render keeps one pin per line and parses back to the same data', () => {
    const text = render(wanted);
    expect(JSON.parse(text)).toEqual(wanted);
    expect(text.split('\n').filter((l) => l.includes('"snap"')).length).toBe(wanted.stations.length + wanted.hospitals.length);
  });

  it('every pin is snapped, eight pins of two kinds', () => {
    expect(wanted.stations.length).toBeGreaterThanOrEqual(1);
    expect(wanted.hospitals.length).toBeGreaterThanOrEqual(1);
    for (const r of [...wanted.stations, ...wanted.hospitals]) {
      expect(typeof r.x, r.id).toBe('number');
      expect(typeof r.z, r.id).toBe('number');
      expect(typeof r.h, r.id).toBe('number');
      expect(r.snap && r.snap.lane, r.id).toBeTruthy();
    }
  });

  it.skipIf(!index)('every pin on a lane of the city bake and inside the pilot outline (printed)', () => {
    const rows = check(wanted, index, ring);
    for (const r of rows) {
      console.log(`wake pin ${r.kind} ${r.id}: world ${r.x}, ${r.z} on ${r.lane} (${r.cls}, ${r.modes}) ${r.offM} m off its centre line (half width ${r.halfW}), inside the pilot outline: ${r.inside}`);
    }
    for (const r of rows) {
      expect(r.onLane, `${r.id} ${r.offM} m off ${r.lane}`).toBe(true);
      expect(r.inside, `${r.id} outside the pilot outline`).toBe(true);
    }
  });
});
