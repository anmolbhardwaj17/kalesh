// The frame bake's pure parts (P2-191): positions through the layout warp and the block frame, the ground hold at the
// pilot outline, the double road and ramp rules, the pilot join anchors.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { P2 } from '../geom';
import type { GroundModel } from '../heights';
import { bicubicAt } from '../heights';
import { holdPilotGround, PILOT_FADE_M, PILOT_HOLD_M } from '../frame/ground';
import { pilotAnchors } from '../frame/heights';
import type { PilotLaneData } from '../frame/heights';
import { designLanes, designToBlock, isDouble } from '../frame/network';
import { loadWarp } from '../frame/warp';
import type { WarpFile } from '../frame/warp';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const warpFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')) as WarpFile & { frame: { x0: number; y0: number; x1: number; y1: number } };
const districts = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/districts.json'), 'utf8')) as { blocks: { id: string; offset: P2 }[] };
const offset = (districts.blocks.find((b) => b.id === 'centre') as { offset: P2 }).offset;
const warp = loadWarp(warpFile);
/** Game world metres of a design point: the block frame plus the centre block's offset (game/geo/world_frame.gd block_to_world). */
const world = (km: readonly [number, number]): P2 => {
  const b = designToBlock(km);
  return { x: b.x + offset.x, z: b.z + offset.z };
};

describe('frame positions (one coordinate system, no mirror)', () => {
  // real km from India Gate (OSM, harness/design/map/roads/places_check.json osm.real; Laxmi Nagar's metro square by hand)
  const real: Record<string, [number, number]> = {
    'India Gate': [0.005, 0.004],
    'Terminal 3': [-14.217, -6.424],
    'Laxmi Nagar': [4.676, 1.947],
    'Qutub Minar': [-4.306, -9.812],
    'Cyber City': [-13.477, -12.802],
  };
  const at = (name: string): { game: [number, number]; w: P2 } => {
    const game = warp.realToGame(real[name] as [number, number]);
    if (!game) throw new Error(`${name} is outside the warp`);
    return { game, w: world(game) };
  };

  it('India Gate stays on the pivot: the warp is the identity in the core', () => {
    const g = at('India Gate');
    expect(Math.hypot(g.game[0] - 0.005, g.game[1] - 0.004) * 1000).toBeLessThan(0.5);
    expect(Math.hypot(world([0, 0]).x - offset.x, world([0, 0]).z - offset.z)).toBe(0);
  });

  it('the far places land on their side of the pivot, within 5 m of their warp position', () => {
    const pivot = world([0, 0]);
    const t3 = at('Terminal 3').w;
    const ln = at('Laxmi Nagar').w;
    const qm = at('Qutub Minar').w;
    const cc = at('Cyber City').w;
    expect(t3.x).toBeLessThan(pivot.x - 5000); // west
    expect(ln.x).toBeGreaterThan(pivot.x + 2000); // east
    expect(qm.z).toBeGreaterThan(pivot.z + 3000); // south is +Z
    expect(cc.x).toBeLessThan(pivot.x - 5000); // south-west
    expect(cc.z).toBeGreaterThan(pivot.z + 5000);
    for (const n of ['Terminal 3', 'Laxmi Nagar', 'Qutub Minar', 'Cyber City']) {
      const g = at(n);
      expect(Math.hypot(g.w.x - (g.game[0] * 1000 + offset.x), g.w.z - (-g.game[1] * 1000 + offset.z))).toBeLessThan(5);
    }
    // the signed design places of these landmarks are where the warp puts them (places_check.json game, within its limit)
    expect(Math.hypot(at('Cyber City').game[0] + 6.72, at('Cyber City').game[1] + 6.14) * 1000).toBeLessThan(350);
    expect(Math.hypot(at('Qutub Minar').game[0] + 2.59, at('Qutub Minar').game[1] + 5.91) * 1000).toBeLessThan(350);
  });

  it('east is +X and north is -Z, and no triangle of the warp is mirrored (no negative scale, no axis flip)', () => {
    const o = world([0, 0]);
    const e = world([1, 0]);
    const n = world([0, 1]);
    expect(e.x - o.x).toBeCloseTo(1000, 6);
    expect(e.z - o.z).toBeCloseTo(0, 6);
    expect(n.z - o.z).toBeCloseTo(-1000, 6);
    expect(n.x - o.x).toBeCloseTo(0, 6);
    let flipped = 0;
    for (const t of warpFile.triangles) {
      const [a, b, c] = t.map((i) => warpFile.points[i] as WarpFile['points'][number]) as [WarpFile['points'][number], WarpFile['points'][number], WarpFile['points'][number]];
      const det = (p: 'real' | 'game'): number => (b[p][0] - a[p][0]) * (c[p][1] - a[p][1]) - (b[p][1] - a[p][1]) * (c[p][0] - a[p][0]);
      if (Math.sign(det('real')) !== Math.sign(det('game'))) flipped++;
    }
    expect(flipped).toBe(0);
  });
});

describe('holdPilotGround', () => {
  const grid = (v: (x: number, z: number) => number): GroundModel => {
    const cols = 41;
    const rows = 41;
    const h = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) h[j * cols + i] = v(-500 + i * 25, -500 + j * 25);
    return { source: 'glo30', method: 't', x0: -500, z0: -500, cell: 25, cols, rows, h, at: bicubicAt(h, cols, rows, -500, -500, 25), stats: { samples: 0, dropped: 0, min: 0, max: 0, mean: 0, holes: 0 } };
  };
  it('takes the pilot ground inside and near the outline and the frame ground far out', () => {
    const frame = grid(() => 200.2);
    const pilot = grid(() => 200);
    const ring: P2[] = [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -100, z: 100 }];
    const g = holdPilotGround(frame, pilot, ring);
    expect(g.at(0, 0)).toBeCloseTo(200, 5);
    expect(g.at(100, 0)).toBeCloseTo(200, 5);
    expect(g.at(100 + PILOT_HOLD_M, 0)).toBeCloseTo(200, 2);
    expect(g.at(100 + PILOT_HOLD_M + PILOT_FADE_M + 25, 0)).toBeCloseTo(200.2, 3);
  });
});

describe('frame graph rules', () => {
  it('lanes of a design width', () => {
    expect(designLanes(3.5, false)).toBe(1);
    expect(designLanes(6.8, false)).toBe(2);
    expect(designLanes(10.2, true)).toBe(3);
    expect(designLanes(20.4, false)).toBe(6);
  });

  it('a double road is a line drawn on another', () => {
    const a: P2[] = [{ x: 0, z: 0 }, { x: 20, z: 1 }];
    const b: P2[] = [{ x: -5, z: 0 }, { x: 25, z: 0 }];
    expect(isDouble(a, b)).toBe(true);
    expect(isDouble([{ x: 0, z: 10 }, { x: 20, z: 10 }], b)).toBe(false);
  });
});

describe('pilotAnchors', () => {
  const st = (x: number, z: number): number[] => [x, z, 0, 1, 0, 0, 0, 3.5, 0, -3.5];
  const data = (stripEnd: number): PilotLaneData => ({
    strips: [{ id: 's0', edge: 'w1', st: [st(0, 0), st(stripEnd - 10, 0), st(stripEnd, 0)] }],
    junctions: [{ id: 'jx', nodes: ['m9'], centre: { x: 500, z: 0 } }],
    ends: [{ strip: 0, end: 'end', node: 'm1', kind: 'map_edge' }],
    stripHeights: [[200, 201, 202]],
    junctionHeights: new Map([['jx', 205]]),
    graph: { nodes: [{ id: 'm1', x: 100, z: 0 }, { id: 'm9', x: 500, z: 0 }, { id: 'n2', x: 0, z: 0 }], edges: [{ id: 'w1', a: 'n2', b: 'm1', len: 100 }] },
  });
  it('a strip end near its map edge node is the anchor, with its height and the way out', () => {
    const a = pilotAnchors(data(97), ['m1']).get('m1');
    expect(a?.kind).toBe('strip');
    expect(a?.x).toBe(97);
    expect(a?.h).toBe(202);
    expect(a?.out?.x).toBeCloseTo(1, 6);
    expect(a?.fromNodeM).toBeCloseTo(3, 6);
  });
  it('a node inside a junction box takes the junction height', () => {
    const a = pilotAnchors(data(97), ['m9']).get('m9');
    expect(a?.kind).toBe('junction');
    expect(a?.h).toBe(205);
  });
});
