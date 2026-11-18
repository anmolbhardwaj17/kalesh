// The pilot's R-STITCH-07 and R-ROAD-04 issues held against the one bake (P2-245).
import { describe, expect, it } from 'vitest';
import type { Issue } from '../rules/types';
import { recheckOneway, recheckStitch, type DesignPiece, type PilotEdge } from './pilotrecheck';

const issue = (rule: string, node: string, x = 0): Issue => ({
  id: `${rule}:${node}`, rule, block: 'centre', district: null, tile: [0, 0], lat: 28.6, lon: 77.2, x, z: 0, features: [node], impact: 0.7, confidence: 0.8, status: 'explained', note: '', hero: null, proposals: [],
});
const edge = (id: string, a: string, b: string, pts: [number, number][], name = 'Ring Road', oneway = false): PilotEdge => ({
  id, a, b, pts: pts.map(([x, z]) => ({ x, z })), name, oneway, roundabout: false, road: { cls: 'trunk', link: false }, pairedWith: [],
});
const open = { car: true, auto: true, scooter: true, foot: true };
const shut = { car: false, auto: false, scooter: false, foot: false };
// design points are km with y north: block (x, z) = (1000 x, -1000 y)
const piece = (id: string, status: string, pts: [number, number][], oneway = false): DesignPiece => ({ id, status, name: 'Ring Road', oneway, pts, access: status === 'backdrop' || status === 'closed' ? shut : open });

describe('pilot issues on the one bake (pilotrecheck.ts)', () => {
  it('closes an end the one bake joined (on the end, through a stub, merged) and lists the rest with place and reason', () => {
    const edges = [
      edge('w1.0', 'n1', 'm1.0', [[0, 0], [100, 0]]),
      edge('w2.0', 'n2', 'm2.0', [[0, 10], [100, 10]]),
      edge('w3.0', 'n3', 'm3.0', [[0, 20], [100, 20]]),
      edge('w4.0', 'n4', 'm4.0', [[0, 30], [100, 30]], 'Vikas Marg'),
      edge('w5.0', 'n5', 'm5.0', [[0, 40], [100, 40]], ''),
    ];
    const issues = ['m1.0', 'm2.0', 'm3.0', 'm4.0', 'm5.0'].map((n) => issue('R-STITCH-07', n, 100));
    const r = recheckStitch(issues, {
      joins: [{ node: 'm1.0', frameEdge: 'R0001' }, { node: 'n2', frameEdge: 'R0002' }, { node: 'm9.0' }],
      stubs: [{ join: 'm2.0', stub: 'w2.1', onto: 'n2', lenM: 0.4 }],
      merged: [{ kept: 'm9.0', gone: 'm3.0', gapM: 0.9 }],
    }, edges, [piece('w4.0', 'backdrop', [[0, 0], [0.1, 0]]), piece('w5.0', 'closed', [[0, 0], [0.1, 0]])], [{ arm: 'w4.0', kind: 'a lane gate with a chain, shut', by: 'rule 22.6' }]);
    expect(r).toMatchObject({ checked: 5, joined: 3, byWay: { join: 1, stub: 1, merged: 1 } });
    expect(r.closed.map((c) => c.node)).toEqual(['m1.0', 'm2.0', 'm3.0']);
    expect(r.open.map((c) => [c.node, c.status, c.x])).toEqual([['m4.0', 'backdrop', 100], ['m5.0', 'closed', 100]]);
    expect(r.open[0]?.reason).toBe('Vikas Marg (w4.0) is backdrop in the final road map (no vehicle or walker may use it): no road of the design goes on from this end; shut at its mouth by a lane gate with a chain, shut (rule 22.6)');
    expect(r.open[1]?.reason).toContain('a trunk road (w5.0) is closed');
    expect(r.open[1]?.reason).toContain('mouth gate');
  });

  it('holds each one-way road of R-ROAD-04 against the design direction, with every unpaired edge of its name', () => {
    const edges = [
      edge('w1.0', 'a', 'b', [[0, 0], [100, 0]], 'Asaf Ali Road', true),
      edge('w1.1', 'b', 'c', [[100, 0], [200, 0]], 'Asaf Ali Road', true),
      edge('w2.0', 'd', 'e', [[0, 50], [0, 150]], 'Bhairon Marg', true),
      edge('w3.0', 'f', 'g', [[0, 90], [90, 90]], 'Bhairon Marg', false),
    ];
    const pieces = [
      piece('w1.0', 'drive', [[0, 0], [0.1, 0]], true),
      piece('w1.1', 'drive', [[0.1, 0], [0.2, 0]], true),
      // block z = -1000 y: this line runs from z 150 to z 50, against the pilot's edge (z 50 to 150)
      piece('w2.0', 'drive', [[0, -0.15], [0, -0.05]], true),
      piece('w3.0', 'drive', [[0, -0.09], [0.09, -0.09]], false),
    ];
    const r = recheckOneway([issue('R-ROAD-04', 'w1.0'), issue('R-ROAD-04', 'w2.0')], edges, pieces);
    expect(r).toMatchObject({ roads: 2, edges: 3, pieces: 3, same: 2, reversed: 1, twoWayInDesign: 0, notInDesign: 0 });
    expect(r.list[1]?.reversedList).toEqual(['w2.0']);
  });
});
