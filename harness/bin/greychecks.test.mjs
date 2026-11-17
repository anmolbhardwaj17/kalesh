import { describe, it, expect } from 'vitest';
import { deadStretches, blockSheetCheck, waterCheck, bridgeDecks, checkRows, structureRun, strokes, tileOf } from './greychecks.mjs';

// a straight drive-through road along x (game km, y = 0.5), cut into pieces at the given km marks
function road(marks, { kind = 'city', name = 'Test Road', y = 0.5 } = {}) {
  const pieces = [];
  for (let i = 1; i < marks.length; i++) pieces.push({ id: 'T1', name, kind, status: 'drive', level: 0, a: i - 1, b: i, km: marks[i] - marks[i - 1], pts: [[marks[i - 1], y], [marks[i], y]] });
  return { nodes: marks.map((m) => [m, y]), pieces };
}

describe('dead stretches (P2-204)', () => {
  it('a 700 m city street with no beat is listed as a candidate, and the row does not fail', () => {
    const d = deadStretches(road([10, 10.3, 10.7]), [], []);
    expect(d.dead).toHaveLength(1);
    expect(d.candidates).toHaveLength(1);
    expect(d.fast).toHaveLength(0);
    expect(d.candidates[0]).toMatchObject({ lengthM: 700, limitM: 600, list: 'candidate' });
    const [r] = checkRows([{ name: 'Dead stretches' }], { dead: d });
    expect(r.result).toBe('report');
    expect(r.ok).toBe(null);
  });
  it('a 2 km expressway with no beat is listed as an open fast run, and the row does not fail', () => {
    const d = deadStretches(road([10, 12], { kind: 'express', name: 'NH-48' }), [], []);
    expect(d.fast).toHaveLength(1);
    expect(d.candidates).toHaveLength(0);
    expect(d.fast[0]).toMatchObject({ lengthM: 2000, limitM: 900, onExpress: true, list: 'fast' });
    expect(checkRows([{ name: 'Dead stretches' }], { dead: d })[0].ok).toBe(null);
  });
  it('the same run with a beat in its middle passes', () => {
    const d = deadStretches(road([10, 10.3, 10.7]), [['Test Road', 10.35, 0.5, 'a temple gate']], []);
    expect(d.dead).toHaveLength(0);
  });
  it('a 500 m city run passes; an 800 m expressway run passes, a 1000 m one fails', () => {
    expect(deadStretches(road([10, 10.5]), [], []).dead).toHaveLength(0);
    expect(deadStretches(road([10, 10.8], { kind: 'express' }), [], []).dead).toHaveLength(0);
    const d = deadStretches(road([10, 11], { kind: 'express' }), [], []);
    expect(d.dead).toHaveLength(1);
    expect(d.dead[0].onExpress).toBe(true);
  });
  it('a walkable block the road passes through is a beat', () => {
    const t = tileOf([10350, -500]);
    const d = deadStretches(road([10, 10.7]), [], [{ id: 'XX-01', reach: 'A', tiles: [t] }]);
    expect(d.dead).toHaveLength(0);
  });
  it('a crossing main road is a beat, a slip road is not', () => {
    const net = road([10, 10.35, 10.7]);
    net.nodes.push([10.35, 0.0]);
    const cross = { id: 'C1', name: 'Cross Road', kind: 'city', status: 'drive', level: 0, a: 1, b: 3, km: 0.5, pts: [[10.35, 0.5], [10.35, 0.0]] };
    expect(deadStretches({ ...net, pieces: [...net.pieces, cross] }, [], []).dead).toHaveLength(0);
    expect(deadStretches({ ...net, pieces: [...net.pieces, { ...cross, cls: 'primary_link' }] }, [], []).dead).toHaveLength(1);
  });
  it('a stroke runs on through a node with the same id on both pieces (ids are not unique)', () => {
    const s = strokes(road([10, 10.3, 10.7]));
    expect(s).toHaveLength(1);
    expect(s[0].pieces).toEqual(['T1', 'T1']);
  });
  it('the two carriageways of a divided road are one run', () => {
    const a = road([10, 10.7], { y: 0.5 });
    const b = road([10.7, 10], { y: 0.51 });
    b.pieces = b.pieces.map((p) => ({ ...p, id: 'T2', a: p.a + 10, b: p.b + 10 }));
    const d = deadStretches({ nodes: [], pieces: [...a.pieces, ...b.pieces] }, [], []);
    expect(d.dead).toHaveLength(1);
    expect(d.dead[0].carriageways).toBe(2);
  });
});

describe('block sheet (P2-204)', () => {
  const ok = { id: 'XX-01', reach: 'A', purpose: 'a market', anchor: 'the clock tower', schedule: 'retail', uses: 'M01' };
  it('a walkable block with no anchor fails', () => {
    const b = blockSheetCheck([ok, { ...ok, id: 'XX-02', anchor: '  ' }]);
    expect(b.walkable).toBe(2);
    expect(b.missingFields).toBe(1);
    expect(b.missing).toEqual([{ id: 'XX-02', name: '', missing: ['anchor'] }]);
  });
  it('blocks that are not walkable are not judged; uses may be a list', () => {
    const b = blockSheetCheck([{ ...ok, uses: ['M02'] }, { id: 'XX-S1', reach: 'S' }]);
    expect(b.walkable).toBe(1);
    expect(b.missingFields).toBe(0);
  });
});

describe('water and bridge decks (P2-204)', () => {
  const plain = [[0, 0], [2, 0], [2, 2], [0, 2]];
  it('road under the monsoon level in the floodplain is listed unless at a flagged place', () => {
    const st = [{ id: 'a', x: 500, z: -500, h: 204 }, { id: 'b', x: 1500, z: -1500, h: 204 }, { id: 'c', x: 500, z: -900, h: 210 }, { id: 'd', x: 900, z: -900, h: 200, deck: true }];
    const w = waterCheck(st, plain, [['A flood place', 1.5, 1.5, 'flood', '']]);
    expect(w.list.map((x) => x.strip)).toEqual(['a']);
    expect(w.excusedAtFlaggedPlaces).toBe(1);
  });
  it('a deck over the river under the water fails', () => {
    const river = { line: [[1, -1], [1, 1]], widthKm: 0.2 };
    const s = [{ id: 'S1', layer: 1, points: [[1000, 210, 0], [1500, 210, 0]] }, { id: 'S2', layer: 1, points: [[1000, 204, 100]] }];
    const d = bridgeDecks(s, river, [0, 0]);
    expect(d.map((x) => [x.id, x.ok])).toEqual([['S1', true], ['S2', false]]);
  });
});

describe('check rows (P2-204)', () => {
  it('every row of the table is answered, deferred rows never fail, a missing report fails', () => {
    const expected = [{ name: 'Block sheet' }, { name: 'Trains' }, { name: 'Road slope' }, { name: 'Something new' }];
    const rows = checkRows(expected, { blockSheet: blockSheetCheck([]), deferred: { Trains: 'deferred: roads only' } });
    expect(rows.map((r) => r.result)).toEqual(['fail', 'deferred', 'missing', 'missing']);
    expect(rows[1].ok).toBe(null);
  });
  it('reads the structure drives of a grey_structures result', () => {
    const s = structureRun({ ok: false, summary: { structures: 3, driven: 2, blocked: ['S9 X (R1) [underpass]: stuck'], beside: { driven: 1, blocked: [] } }, script: { reason: 'x | the auto fell under 30 km/h on 2 climbs: S1 20 km/h on 4 percent; S2 25 km/h on 3 percent', log: [] } });
    expect(s.blocked[0]).toMatchObject({ id: 'S9', kind: 'underpass' });
    expect(s.slowClimbs).toBe(2);
    expect(s.slowListed).toHaveLength(2);
    const rows = checkRows([{ name: 'Tunnel routes' }, { name: 'Auto on ramps' }], { structures: { ok: false, summary: { blocked: ['S9 X [underpass]: stuck'], beside: {} }, script: { reason: '' } }, structFixture: { structures: [{ id: 'S9', kind: 'underpass' }] } });
    expect(rows.map((r) => r.result)).toEqual(['fail', 'pass']);
  });
});
