// P2-552: the rim tile clip and the lane bridge (rimtiles.ts) on small made-up tiles.
import { describe, expect, it } from 'vitest';
import type { MeshData, TileContent, TileLane } from '../tile/codec.ts';
import {
  BRIDGE_TOL_M, CLIP_SCALE, FRAME_LANE_PREFIX, Region, SLIVER_HOLE_M2, bridgeLanes, clipColliders, clipLanes, clipMesh, floorTriangles, groundUnion, newCount, outsideSquare, pieceEnds,
} from './rimtiles.ts';
import type { LaneEnd } from './rimtiles.ts';
import { FloorLookup, skirtAlong, skirtMesh } from './rimskirt.ts';

const S = CLIP_SCALE;
const box = { minX: -300, maxX: 300, minZ: -300, maxZ: 300 };
/** A plan rectangle on the clip grid (world metres), counter-clockwise in (x, z). */
const rect = (x0: number, z0: number, x1: number, z1: number): { x: number; y: number }[] => [
  { x: x0 * S, y: z0 * S }, { x: x1 * S, y: z0 * S }, { x: x1 * S, y: z1 * S }, { x: x0 * S, y: z1 * S },
];
/** A flat or sloped quad mesh over x0..x1, z0..z1 (two faces, front up: clockwise seen from above in x, z with z south). */
const quad = (x0: number, z0: number, x1: number, z1: number, y = (x: number, _z: number): number => 10 + 0 * x, material = 'ground'): MeshData => ({
  name: material, material,
  pos: [x0, y(x0, z0), z0, x1, y(x1, z0), z0, x1, y(x1, z1), z1, x0, y(x0, z1), z1],
  nrm: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  uv: [0, 0, 1, 0, 1, 1, 0, 1],
  idx: [0, 2, 1, 0, 3, 2],
});
const planArea = (m: MeshData): number => {
  let a = 0;
  for (let k = 0; k < m.idx.length; k += 3) {
    const [i, j, l] = [m.idx[k] as number, m.idx[k + 1] as number, m.idx[k + 2] as number];
    a += Math.abs(((m.pos[j * 3] as number) - (m.pos[i * 3] as number)) * ((m.pos[l * 3 + 2] as number) - (m.pos[i * 3 + 2] as number)) - ((m.pos[l * 3] as number) - (m.pos[i * 3] as number)) * ((m.pos[j * 3 + 2] as number) - (m.pos[i * 3 + 2] as number))) / 2;
  }
  return a;
};
const turn = (m: MeshData, k: number): number => {
  const [i, j, l] = [m.idx[k] as number, m.idx[k + 1] as number, m.idx[k + 2] as number];
  return Math.sign(((m.pos[j * 3] as number) - (m.pos[i * 3] as number)) * ((m.pos[l * 3 + 2] as number) - (m.pos[i * 3 + 2] as number)) - ((m.pos[l * 3] as number) - (m.pos[i * 3] as number)) * ((m.pos[j * 3 + 2] as number) - (m.pos[i * 3 + 2] as number)));
};

describe('the pilot ground', () => {
  it('is the union of the floor faces; a sliver hole is filled, a real hole kept', () => {
    // a ring of ground round a 4 by 4 m hole, and a hairline hole of 0.01 m2
    const tile: TileContent = {
      district: 'c', tx: 0, tz: 0, size: 250, origin: [0, 0, 0], colliders: [], placements: [],
      meshes: [quad(0, 0, 10, 3), quad(0, 7, 10, 10), quad(0, 3, 3, 7), quad(7, 3, 10, 7), quad(20, 0, 30, 10, undefined, 'building')],
    };
    const u = groundUnion(floorTriangles(tile));
    expect(u.length).toBe(2); // the outer ring and the 4 by 4 hole (the building is not ground)
    // the 4 by 4 hole filled but for 0.1 by 0.1 m: a sliver, filled
    const sliver = groundUnion([...floorTriangles(tile), rect(3, 3, 7, 4.95), rect(3, 5.05, 7, 7), rect(3, 4.95, 4.95, 5.05), rect(5.05, 4.95, 7, 5.05)]);
    expect(sliver.length).toBe(1);
    expect(new Region(sliver, box).at(5, 5)).toBe('in');
    expect(SLIVER_HOLE_M2).toBeLessThan(1);
    const reg = new Region(u, box);
    expect(reg.at(1, 1)).toBe('in');
    expect(reg.at(5, 5)).toBe('out'); // in the hole: the frame's ground fills it
    expect(reg.at(15, 5)).toBe('out');
    expect(reg.at(10, 5)).toBe('on');
  });
});

describe('the frame faces cut to outside the pilot ground', () => {
  // the pilot ground: x < 0 (a 200 m square west of the line)
  const region = new Region([rect(-200, -100, 0, 100)], box);
  const slope = (x: number, z: number): number => 10 + 0.1 * x + 0.05 * z;

  it('keeps only what lies outside, on the face it came from, turned the same way, moved to the rim origin', () => {
    const m = quad(-10, -5, 10, 5, slope);
    const frameOrigin: [number, number, number] = [0, 5, 0];
    const shift: [number, number, number] = [0, 3, 0]; // the rim tile's origin is 3 m lower than the frame tile's
    const c = newCount();
    const out = clipMesh(m, frameOrigin, shift, region, c) as MeshData;
    expect(out).not.toBeNull();
    expect(planArea(out)).toBeCloseTo(100, 6); // 10 by 10 m east of the line
    expect(c.cut).toBe(2);
    for (let i = 0; i < out.pos.length; i += 3) {
      const x = out.pos[i] as number, y = out.pos[i + 1] as number, z = out.pos[i + 2] as number;
      expect(x).toBeGreaterThanOrEqual(-1e-9); // nothing inside the pilot ground
      // the world point is where it was: rim origin + position = frame origin + the plane's height
      expect(y - shift[1]).toBeCloseTo(slope(x, z), 2);
      const u = out.uv?.[(i / 3) * 2] as number;
      expect(u).toBeCloseTo((x + 10) / 20, 5); // the UV goes on as the GPU would draw it
    }
    for (let k = 0; k < out.idx.length; k += 3) expect(turn(out, k)).toBe(turn(m, 0)); // never mirrored
  });

  it('drops a face wholly inside and keeps one wholly outside as it is', () => {
    const c = newCount();
    expect(clipMesh(quad(-50, -5, -40, 5), [0, 0, 0], [0, 0, 0], region, c)).toBeNull();
    const kept = clipMesh(quad(40, -5, 50, 5), [0, 0, 0], [0, 0, 0], region, c) as MeshData;
    expect(kept.idx.length).toBe(6);
    expect(planArea(kept)).toBeCloseTo(100, 9);
    expect(turn(kept, 0)).toBe(turn(quad(40, -5, 50, 5), 0));
    expect(c.whole).toBe(2);
    expect(c.dropped).toBe(2);
  });

  it('keeps or drops an upright face whole by its middle', () => {
    const wall = (x: number): MeshData => ({ name: 'kerb', material: 'kerb', pos: [x, 0, -1, x, 0, 1, x, 0.15, 1], nrm: [1, 0, 0, 1, 0, 0, 1, 0, 0], idx: [0, 1, 2] });
    expect(clipMesh(wall(-0.5), [0, 0, 0], [0, 0, 0], region, newCount())).toBeNull();
    expect(clipMesh(wall(0.5), [0, 0, 0], [0, 0, 0], region, newCount())).not.toBeNull();
    expect(clipMesh(wall(0), [0, 0, 0], [0, 0, 0], region, newCount())).toBeNull(); // on the line: the pilot has its own
  });

  it('cuts colliders the same way', () => {
    const faces = [-10, 0, -5, 10, 0, 5, 10, 0, -5];
    const out = clipColliders([{ name: 'c0', faces }], [0, 0, 0], [0, 0, 0], region, newCount());
    expect(out[0]?.name).toBe('frame:c0');
    const f = out[0]?.faces as number[];
    let a = 0;
    for (let k = 0; k < f.length; k += 9) a += Math.abs(((f[k + 3] as number) - (f[k] as number)) * ((f[k + 8] as number) - (f[k + 2] as number)) - ((f[k + 6] as number) - (f[k] as number)) * ((f[k + 5] as number) - (f[k + 2] as number))) / 2;
    expect(a).toBeCloseTo(75, 6); // the part of the face east of x = 0 (of 100)
  });

  it('outsideSquare keeps only what lies inside one square', () => {
    const inSq = new Region(outsideSquare(0, 0, 250, 250, 1000), box, 'in');
    expect(inSq.at(10, 10)).toBe('out');
    expect(inSq.at(-10, 10)).toBe('in');
    expect(inSq.at(100, 260)).toBe('in');
    expect(inSq.at(125, 260)).not.toBe('out'); // on the seam of the two halves: still not inside the square
    expect(inSq.at(100, -260)).toBe('in');
    const out = clipMesh(quad(-20, 10, 20, 20), [0, 0, 0], [0, 0, 0], inSq, newCount()) as MeshData;
    expect(planArea(out)).toBeCloseTo(200, 6);
  });
});

describe('the lane bridge', () => {
  const lane = (id: string, pts: [number, number][], y = 10): TileLane => ({ id, kind: 'lane', of: id, part: 0, cls: 'primary', widthM: 3.5, layer: 0, next: [], pts: pts.flatMap(([x, z]) => [x, y, z]) });
  const region = new Region([rect(-200, -100, 0, 100)], box);

  it('cuts a frame lane exactly at the pilot lane end on it and links the two', () => {
    // the pilot lane runs east and ends at x = -2 (its road hangs 2 m past the pilot ground); the frame's lane runs on
    const pilot = lane('p1', [[-50, 0], [-2, 0]]);
    const frame = lane('s7', [[-60, 0], [-30, 0], [0.5, 0], [40, 0]]);
    const pe = pieceEnds(pilot, [0, 0, 0], 't')[1] as LaneEnd;
    const res = clipLanes([frame], [0, 0, 0], [0, 0, 0], region, [{ x: pe.x, y: pe.y, z: pe.z, hx: pe.hx, hz: pe.hz, keep: 'after' }], () => false);
    expect(res.exact).toBe(1);
    expect(res.lanes.length).toBe(1);
    const kept = res.lanes[0] as TileLane;
    expect(kept.id).toBe(`${FRAME_LANE_PREFIX}s7`);
    expect(kept.pts.slice(0, 3)).toEqual([-2, 10, 0]);
    const fe = pieceEnds(kept, [0, 0, 0], 't', '');
    const b = bridgeLanes([pe], fe);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ from: 'p1', to: 'f:s7', way: 'pilot>frame', dPlanM: 0, dYM: 0 });
  });

  it('cuts where the lane leaves the pilot ground when no pilot lane ends on it, and drops a lane wholly inside', () => {
    const res = clipLanes([lane('a', [[-20, 5], [20, 5]]), lane('b', [[-80, 0], [-60, 0]])], [0, 0, 0], [0, 0, 0], region, [], () => false);
    expect(res.dropped).toEqual(['f:b']);
    const a = res.lanes[0] as TileLane;
    expect(Math.abs(a.pts[0] as number)).toBeLessThan(1e-3);
    expect(a.pts[3]).toBe(20);
  });

  it('a frame lane that leaves the pilot keeps its part before the pilot lane start', () => {
    // the frame lane runs west into the pilot; the pilot's lane starts at x = -1 going west
    const frame = lane('w', [[40, 3], [-60, 3]]);
    const pilot = lane('q', [[-1, 3], [-50, 3]]);
    const ps = pieceEnds(pilot, [0, 0, 0], 't')[0] as LaneEnd;
    const res = clipLanes([frame], [0, 0, 0], [0, 0, 0], region, [{ x: ps.x, y: ps.y, z: ps.z, hx: ps.hx, hz: ps.hz, keep: 'before' }], () => false);
    const kept = res.lanes[0] as TileLane;
    expect(kept.pts.slice(-3)).toEqual([-1, 10, 3]);
    const b = bridgeLanes([ps], pieceEnds(kept, [0, 0, 0], 't'));
    expect(b[0]).toMatchObject({ from: 'f:w', to: 'q', way: 'frame>pilot' });
  });

  it('links only ends within the tolerance in plan and height that head the same way', () => {
    const p: LaneEnd = { id: 'p', at: 'end', x: 0, y: 10, z: 0, hx: 1, hz: 0, tile: 't', kind: 'lane', both: false };
    const f = (dx: number, dy: number, hx: number): LaneEnd => ({ id: `f${dx}_${dy}_${hx}`, at: 'start', x: dx, y: 10 + dy, z: 0, hx, hz: 0, tile: 't', kind: 'lane', both: false });
    const b = bridgeLanes([p], [f(BRIDGE_TOL_M - 0.01, 0, 1), f(BRIDGE_TOL_M + 0.01, 0, 1), f(0, BRIDGE_TOL_M + 0.01, 1), f(0, 0, -1)]);
    expect(b.map((x) => x.to)).toEqual([`f${BRIDGE_TOL_M - 0.01}_0_1`]);
  });
});

describe('the skirt where the two grounds meet at two heights', () => {
  it('stands on the pilot ground edge inside the square, from one ground to the other, seen from both sides', () => {
    // pilot ground west of x = 0 at 10 m, the frame's ground east of it at 12 m; the square is 0..250 by 0..250, so only
    // the part of the edge with z in 0..100 is built here
    const pilot = new FloorLookup();
    pilot.addMesh(quad(-100, -100, 0, 100), [0, 0, 0]);
    const frame = new FloorLookup();
    frame.addMesh(quad(0, -100, 100, 100, () => 12), [0, 0, 0]);
    const sk = skirtAlong([rect(-100, -100, 0, 100)], { minX: 0, maxX: 250, minZ: 0, maxZ: 250 }, pilot, frame);
    expect(sk.runs.length).toBe(1);
    expect(sk.lengthM).toBeCloseTo(100, 6);
    expect(sk.maxStepM).toBeCloseTo(2, 6);
    const r = sk.runs[0] as number[];
    for (let k = 0; k < r.length; k += 6) {
      expect(r[k]).toBe(0);
      expect(r[k + 1]).toBe(12);
      expect(r[k + 4]).toBe(10);
      expect(r[k + 2] as number).toBeGreaterThanOrEqual(0);
    }
    const { mesh, faces } = skirtMesh(sk, [0, 5, 0]);
    expect(mesh?.material).toBe('retaining');
    expect((mesh?.idx.length ?? 0) / 3).toBe(2 * 2 * 100); // two faces a side, both sides, 100 one-metre pieces
    expect(faces.length / 9).toBe(2 * 100);
    expect(Math.max(...(mesh?.pos ?? []).filter((_, i) => i % 3 === 1))).toBe(7); // 12 m less the origin's 5
  });

  it('builds nothing where the two grounds meet at one height', () => {
    const a = new FloorLookup();
    a.addMesh(quad(-100, -100, 0, 100), [0, 0, 0]);
    const b = new FloorLookup();
    b.addMesh(quad(0, -100, 100, 100, () => 10.02), [0, 0, 0]);
    expect(skirtAlong([rect(-100, -100, 0, 100)], { minX: -250, maxX: 250, minZ: -250, maxZ: 250 }, a, b).runs).toEqual([]);
  });
});
