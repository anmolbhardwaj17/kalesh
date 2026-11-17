// Unit tests of the timed drive helpers of the grey test (P2-194, tools/fixtures/greydrive.mjs).
import { describe, it, expect } from 'vitest';
import { laneKinds, kmhOf, laneGrid, snapCands, quickest, lineOf, thinLine, capAt, mainPart, changesOf, isChange, routeSpans, headingOff, kmToWorld, barrierLanes, LANE_CHANGE_S } from './greydrive.mjs';

const ALL = ['car', 'auto', 'two_wheeler', 'cycle', 'foot', 'emergency'];
/** A piece of the lane graph: points [x, z] at y 0. */
function piece(id, pts, { next = [], back = [], modes = ALL, kind = 'lane', layer = 0, cls = 'secondary', widthM = 3.5 } = {}) {
  const p3 = pts.map(([x, z]) => [x, 0, z]);
  let len = 0;
  for (let i = 1; i < p3.length; i++) len += Math.hypot(p3[i][0] - p3[i - 1][0], p3[i][2] - p3[i - 1][2]);
  return { id, cls, kind, layer, widthM, next, back, modes, pts: p3, len };
}
const graph = (list) => new Map(list.map((p) => [p.id, p]));
const SPEEDS = { lane: { auto: 18, scooter: 25, car: 20 }, street: { auto: 28, scooter: 40, car: 50 }, city: { auto: 35, scooter: 50, car: 70 } };

describe('timed routes on the lane graph', () => {
  // a two-lane strip running north (-Z), lane 1 goes on north, lane 2 has the right turn east; a one-way back street
  const G = graph([
    piece('s1.1:0', [[0, 0], [0, -100]], { next: ['s1.1:1'] }),
    piece('s1.2:0', [[3.5, 0], [3.5, -100]], { next: ['j1.0:0'] }),
    piece('s1.1:1', [[0, -100], [0, -200]]),
    piece('j1.0:0', [[3.5, -100], [10, -106]], { kind: 'path', next: ['s2.1:0'] }),
    piece('s2.1:0', [[10, -106], [110, -106]], { next: [] }),
    piece('s3.1:0', [[110, -106], [10, -106]], { modes: ['two_wheeler', 'cycle', 'foot'], next: [] }),
  ]);
  const per = () => 1 / 10;
  it('changes lane inside a strip to reach a turn (a lane change keeps the station)', () => {
    expect(changesOf(G, G.get('s1.1:0'), () => true)).toEqual(['s1.2:0']);
    expect(isChange('s1.1:0', 's1.2:0')).toBe(true);
    expect(isChange('s1.1:0', 's1.1:1')).toBe(false);
    const A = { id: 's1.1:0', s: 10, d: 0, i: 0, at: [0, 0, -10] };
    const B = { id: 's2.1:0', s: 50, d: 0, i: 0, at: [60, 0, -106] };
    const r = quickest(G, A, [B], { mode: 'car', secPerM: per });
    expect(r.ids).toEqual(['s1.1:0', 's1.2:0', 'j1.0:0', 's2.1:0']);
    const turn = G.get('j1.0:0').len;
    expect(r.sec).toBeGreaterThan(LANE_CHANGE_S + (90 + turn + 50) / 10 - 1e-9);
    // the line leaves lane 1 at its station and runs on a slant into lane 2
    const spans = routeSpans(G, r.ids, A, B);
    expect(spans[0]).toEqual({ id: 's1.1:0', s0: 10, s1: 10 });
    expect(spans[1].id).toBe('s1.2:0');
    expect(spans[1].s0).toBeGreaterThan(10);
    expect(spans[spans.length - 1]).toEqual({ id: 's2.1:0', s0: 0, s1: 50 });
  });
  it('keeps to the one-way sense and to what the mode may use', () => {
    const A = { id: 's2.1:0', s: 90, d: 0, i: 0, at: [100, 0, -106] };
    const B = { id: 's1.1:0', s: 5, d: 0, i: 0, at: [0, 0, -5] };
    expect(quickest(G, A, [B], { mode: 'car', secPerM: per })).toBe(null);
    const C = { id: 's3.1:0', s: 10, d: 0, i: 0, at: [100, 0, -106] };
    expect(quickest(G, C, [{ id: 's3.1:0', s: 60, d: 0, i: 0, at: [50, 0, -106] }], { mode: 'two_wheeler', secPerM: per }).ids).toEqual(['s3.1:0']);
    expect(snapCands(G, laneGrid(G), 60, -104, { mode: 'car' }).map((c) => c.id)).toEqual(['s2.1:0']);
  });
  it('gives every point the speed of its road kind and times the line', () => {
    const kinds = new Map([['s1.1:0', 'city'], ['s1.2:0', 'city'], ['j1.0:0', 'city'], ['s2.1:0', 'lane']]);
    const A = { id: 's1.2:0', s: 0, d: 0, i: 0, at: [3.5, 0, 0] };
    const B = { id: 's2.1:0', s: 100, d: 0, i: 0, at: [110, 0, -106] };
    const { points, kmh } = lineOf(G, ['s1.2:0', 'j1.0:0', 's2.1:0'], A, B, (p) => kmhOf(SPEEDS, kinds.get(p.id), 'car'), { mode: 'car' });
    expect(kmh[0]).toBe(70);
    expect(kmh[kmh.length - 1]).toBe(20);
    const t = thinLine(points, kmh);
    expect(t.runs[0]).toEqual([0, 70]);
    expect(t.runs[t.runs.length - 1][1]).toBe(20);
    const turn = G.get('j1.0:0').len;
    expect(t.sec).toBeCloseTo((100 + turn) / (70 / 3.6) + 100 / (20 / 3.6), 1);
    expect(t.lengthM).toBe(Math.round(200 + turn));
  });
});

describe('speed cap, kinds, parts and headings', () => {
  it('brakes before a slower run at 2.5 m/s2 and holds the run speed on it', () => {
    const runs = [[0, 72], [100, 36]];
    expect(capAt(runs, 0)).toBeCloseTo(20, 5);
    expect(capAt(runs, 100)).toBeCloseTo(10, 5);
    expect(capAt(runs, 80)).toBeCloseTo(Math.sqrt(100 + 2 * 2.5 * 20), 5);
  });
  it('takes the kind of the design piece near a lane, a junction path the kind of the lane it leads into', () => {
    const G = graph([
      piece('fs1.1:0', [[0, 0], [0, -100]], { next: ['jf1.0:0'] }),
      piece('jf1.0:0', [[0, -100], [5, -105]], { kind: 'path', next: ['fs2.1:0'] }),
      piece('fs2.1:0', [[500, 0], [500, -100]], { cls: 'residential' }),
    ]);
    // design km from India Gate at the world origin: (0, 0.05) is world (0, -50)
    const design = [{ kind: 'avenue', level: 0, pts: [[0, 0], [0, 0.1]] }];
    const k = laneKinds(G, design, [0, 0]);
    expect(k.get('fs1.1:0')).toEqual({ kind: 'avenue', pi: 0, d: 0 });
    expect(k.get('fs2.1:0')).toEqual({ kind: 'street', pi: -1 });
    expect(k.get('jf1.0:0').kind).toBe('street');
  });
  it('finds the main strongly connected part (a one-way pocket is outside it)', () => {
    const G = graph([
      piece('a', [[0, 0], [10, 0]], { next: ['b'] }),
      piece('b', [[10, 0], [10, 10]], { next: ['c', 'p'] }),
      piece('c', [[10, 10], [0, 0]], { next: ['a'] }),
      piece('p', [[10, 10], [20, 20]], { next: [] }),
    ]);
    expect([...mainPart(G, () => true)].sort()).toEqual(['a', 'b', 'c']);
  });
  it('finds the lanes a closure that stops traffic stands across (same level only)', () => {
    const G = graph([
      piece('a', [[0, 0], [0, -100]]),
      piece('b', [[5, 0], [5, -100]]),
      piece('c', [[40, 0], [40, -100]]),
    ]);
    // a boom across the road at z -50, 8 m wide, the road running north; one beside it that does not stop traffic
    const sites = [{ x: 2.5, y: 0, z: -50, dir: [0, -1], w: 8, stops: true }, { x: 40, y: 0, z: -50, dir: [0, -1], w: 8, stops: false }, { x: 2.5, y: 9, z: -20, dir: [0, -1], w: 8, stops: true }];
    expect([...barrierLanes(G, sites)].sort()).toEqual(['a', 'b']);
  });
  it('puts design km in world metres with east +X and north -Z, never mirrored', () => {
    // Kashmere Gate (isbt) is about 6.1 km north of India Gate, Cyber City (hub) 6.7 km west and 6.3 km south
    expect(kmToWorld([0, 6.1], [621.6, 467.2])).toEqual([621.6, -6100 + 467.2]);
    const [hx, hz] = kmToWorld([-6.716, -6.312], [0, 0]);
    expect(hx).toBeLessThan(0);
    expect(hz).toBeGreaterThan(0);
  });
  it('measures a heading against a lane direction (0 north, -Z)', () => {
    expect(headingOff(0, 0, -1)).toBeCloseTo(0, 6);
    expect(headingOff(0, 0, 1)).toBeCloseTo(Math.PI, 6);
    expect(headingOff(Math.PI / 2, 1, 0)).toBeCloseTo(0, 6);
  });
});
