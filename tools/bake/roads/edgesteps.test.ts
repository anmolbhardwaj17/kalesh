// P2-193: road edges as one surface (edgesteps.ts) on made-up strips.
import { describe, expect, it } from 'vitest';
import { checkEdgeSteps } from './edgesteps.ts';
import type { Joint, LaneDef, Station, Strip } from './model.ts';

const lanes: LaneDef[] = [{ type: 'kerb', dir: 0, width: 0.3, raise: 0.15 }, { type: 'drive', dir: 1, width: 3.5, raise: 0 }, { type: 'drive', dir: -1, width: 3.5, raise: 0 }, { type: 'kerb', dir: 0, width: 0.3, raise: 0.15 }] as LaneDef[];
// a straight strip along +x; half: the half width of the carriageway at each station
const strip = (id: string, x0: number, halves: number[], step = 5): Strip => ({
  id, edge: id, kind: 'road', cls: 'tertiary', link: false, name: '', hero: null, lanes, ways: [],
  st: halves.map((h, i) => ({ x: x0 + i * step, z: 0, nx: 0, nz: -1, s: i * step, h: 0, g: 0, layer: 0, bridge: false, structure: 0, b: [h + 0.3, h, 0, -h, -h - 0.3] }) as unknown as Station),
}) as unknown as Strip;

describe('checkEdgeSteps', () => {
  it('passes a road of one width and a width change tapered at 1 in 10', () => {
    const even = strip('even', 0, [3.5, 3.5, 3.5, 3.5]);
    const taper = strip('taper', 100, [3.5, 4, 4.5, 5, 5]);
    const r = checkEdgeSteps([even, taper], []);
    expect(r.steps).toBe(0);
    expect(r.slivers).toBe(0);
  });
  it('finds an edge that jumps 1 m in 5 m, on both sides', () => {
    const r = checkEdgeSteps([strip('jump', 0, [3.5, 3.5, 4.5, 4.5])], []);
    expect(r.steps).toBe(2);
    expect(r.list.map((s) => [s.where, s.side, s.moveM])).toEqual([['along', 'left', 1], ['along', 'right', 1]]);
  });
  it('finds two strips whose edges miss each other at their joint', () => {
    const a = strip('a', 0, [3.5, 3.5]);
    const b = strip('b', 5, [4.2, 4.2]);
    const joint = { a: { strip: 0, end: 'end' }, b: { strip: 1, end: 'start' }, lanes: [], kind: 'section' } as unknown as Joint;
    const r = checkEdgeSteps([a, b], [joint]);
    expect(r.list.filter((s) => s.where === 'joint')).toHaveLength(2);
    expect(r.worstStepM).toBeCloseTo(0.7, 2);
  });
  it('finds a lane that stays 0.3 m wide, and not one that tapers to nothing', () => {
    const thin: LaneDef[] = [...lanes.slice(0, 2), { type: 'gore', dir: 0, width: 0.3, raise: 0 } as LaneDef, ...lanes.slice(2)];
    const st = (ws: number[]): Station[] => ws.map((w, i) => ({ x: i * 4, z: 0, nx: 0, nz: -1, s: i * 4, h: 0, g: 0, layer: 0, bridge: false, structure: 0, b: [4, 3.7, 0.2, 0.2 - w, -3.5, -3.8] }) as unknown as Station);
    const mk = (id: string, ws: number[]): Strip => ({ ...strip(id, 0, [3.5]), lanes: thin, st: st(ws) }) as unknown as Strip;
    expect(checkEdgeSteps([mk('sliver', [0.3, 0.3, 0.3, 0.3])], []).slivers).toBe(1);
    expect(checkEdgeSteps([mk('nose', [0.45, 0.3, 0.15, 0.03])], []).slivers).toBe(0);
  });
});
