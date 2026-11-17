// P2-193: the edge layer of the grey world (edges.ts, edgelanes.ts, edgechecks.ts) on a small made-up map.
import { describe, expect, it } from 'vitest';
import { cutAtBarriers, openMouths, passesOf, reachCheck, shutLanes, strongParts } from './edgechecks.ts';
import { LaneGrid } from './edgelanes.ts';
import type { BuiltLane } from './edgelanes.ts';
import { AUTO_GAP_M, POST_M, TWO_WHEELER_GAP_M, barrierKind, buildEdgeLayer, outwardAt, postStations } from './edges.ts';
import type { EdgeFile, EdgeNetwork } from './edges.ts';
import { mendLinks, patchLaneLinks } from './lanelinks.ts';
import { buildWalk, reachOf } from './lanewalk.ts';

const lane = (id: string, pts: [number, number][], next: string[] = [], extra: Partial<BuiltLane> = {}): BuiltLane => ({
  id, kind: 'lane', of: id, part: 0, both: false, cls: 'residential', widthM: 3.5, layer: 0, modes: ['car', 'auto', 'two_wheeler', 'foot'], next, back: [], pts: pts.flatMap(([x, z]) => [x, 10, z]), ...extra,
});

// A main road east-west along z = 0 (both ways), a side street going north (-z) from x = 0, the map edge a square of 400 m.
const lanes: BuiltLane[] = [
  lane('E', [[-150, 2], [0, 2], [150, 2]], ['W']),
  lane('W', [[150, -2], [0, -2], [-150, -2]], ['E']),
  lane('N', [[2, -4], [2, -80]], ['S']),
  lane('S', [[-2, -80], [-2, -4]], ['N']),
];
const net: EdgeNetwork = {
  exits: [], closedArms: [], gates: [],
  // the closure's spot is the junction node on the main road: it must slide north into the street
  closures: [{ district: 'T', at: [0, 0], arm: 'side', widthM: 6, kind: 'a lane gate', barrier: 'a shut gate from wall to wall, chained' }],
  pieces: [
    { id: 'main', src: 'frame map data', status: 'open', widthM: 10, level: 0, pts: [[-0.15, 0], [0.15, 0]] },
    { id: 'side', src: 'frame map data', status: 'backdrop', widthM: 6, level: 0, pts: [[0, 0], [0, 0.08]] },
    { id: 'lane', src: 'frame map data', status: 'backdrop', widthM: 4, level: 0, pts: [[0.1, 0], [0.1, 0.1]] },
  ],
};
const edge: EdgeFile = { polygon: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]], stretches: [{ name: 'test wall', what: 'wall', p: [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]] }] };

describe('barrierKind', () => {
  it('reads the barrier words of final_network.json', () => {
    expect(barrierKind('a boom for vehicles and, beside it, a wicket gate, shut')).toBe('boom');
    expect(barrierKind('an iron grille gate across the gali mouth (a kucha gate), shut and chained')).toBe('grille');
    expect(barrierKind('chained bollards and, behind them, a locked gate')).toBe('bollards');
    expect(barrierKind('a barricade of sheets and boards from wall to wall')).toBe('barricade');
    expect(barrierKind('the wall itself; its gate opens only in M49')).toBe('wall');
    expect(barrierKind('a shut gate from wall to wall')).toBe('gate');
  });
});

describe('LaneGrid', () => {
  it('finds lanes near a point and the lanes a segment crosses', () => {
    const g = new LaneGrid(lanes);
    expect(g.near(0, 0, 3).map((h) => lanes[h.lane]?.id).sort()).toEqual(['E', 'W']);
    const x = g.crossings(-10, -50, 10, -50).map((h) => lanes[h.lane]?.id).sort();
    expect(x).toEqual(['N', 'S']);
  });
});

describe('strongParts', () => {
  it('splits a one-way trap from a loop', () => {
    const succ = [[1], [0, 2], []];
    const { part, parts } = strongParts(3, (v) => succ[v] as number[], () => true);
    expect(parts).toBe(2);
    expect(part[0]).toBe(part[1]);
    expect(part[2]).not.toBe(part[0]);
  });
});

describe('buildEdgeLayer', () => {
  const grid = new LaneGrid(lanes);
  const layer = buildEdgeLayer({ net, edge, offset: { x: 0, z: 0 }, lanes: grid, groundY: () => 10, pilotSrc: 'baked pilot' });
  const c = layer.sites.find((s) => s.kind === 'closure');
  it('slides a closure off the road it meets into its arm, across the arm, from wall to wall', () => {
    expect(c).toBeDefined();
    if (!c) return;
    // the way in runs north (-z) into the arm
    expect(c.dir[0]).toBeCloseTo(0, 3);
    expect(c.dir[1]).toBeCloseTo(-1, 3);
    expect(c.z).toBeLessThanOrEqual(-5);
    expect(c.z).toBeGreaterThan(-30);
    expect(c.clear).toBe(true);
    expect(c.widthM).toBeCloseTo(8.4, 3);
    expect(c.barrier).toBe('gate');
    // it shuts the street's lanes and not the main road's
    expect(shutLanes(c, grid).map((li) => lanes[li]?.id).sort()).toEqual(['N', 'S']);
    // the gate panel stops a walker
    const panel = layer.boxes.find((b) => b.site === layer.sites.indexOf(c) && b.mat === 'gate');
    expect(panel?.collide).toBe(true);
    expect((panel?.h ?? 0) >= 2.2).toBe(true);
  });
  it('walls the edge line all round with no gap where no road crosses it', () => {
    const walls = layer.boxes.filter((b) => b.site === -1 && b.mat === 'wall');
    const len = walls.reduce((n, b) => n + b.w, 0);
    expect(len).toBeGreaterThan(1600);
    expect(layer.sites.filter((s) => s.kind === 'edge')).toHaveLength(0);
  });
  it('draws the backdrop piece as a strip that stops short of the main road', () => {
    // the side street is built in this little map (its lanes N and S), the lane at x = 100 m is not
    const strip = layer.strips.find((s) => s.mat === 'backdrop' && Math.abs((s.pts[0] ?? 0) - 100) < 1);
    expect(strip).toBeDefined();
    const zs = (strip?.pts ?? []).filter((_, i) => i % 3 === 2);
    expect(Math.max(...zs)).toBeLessThan(-6);
  });
  it('finds the outward side of the edge ring', () => {
    const ring = edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 }));
    const n = outwardAt(ring, { x: 0, z: -195 });
    expect(n[1]).toBeCloseTo(-1, 3);
  });
  it('the reach walk: the street behind its closure is apart from the main road, by design', () => {
    const r = reachCheck({ layer, grid, ring: edge.polygon.map((q) => ({ x: q[0] * 1000, z: -q[1] * 1000 })), offset: { x: 0, z: 0 }, blocks: [], roadEnds: [] }) as { modes: Record<string, { main: { lanes: number }; outsideMain: { lanes: number } }>; lanesCutByABarrier: number };
    expect(r.modes['car']?.main.lanes).toBe(2);
    // both lanes of the street are cut in two at the gate; none of the four parts is in the main part
    expect(r.lanesCutByABarrier).toBe(2);
    expect(r.modes['car']?.outsideMain.lanes).toBe(4);
  });
  it('cuts a lane where the barrier stands: the part before it has no way on, the part after it keeps the way on', () => {
    const cut = cutAtBarriers(lanes, grid, layer.sites);
    const n = cut.lanes.filter((l) => l.id === 'N' || l.id.startsWith('N|'));
    expect(n.map((l) => [l.id, l.next])).toEqual([['N', []], ['N|1', ['S']]]);
    expect(n[0]?.pts.slice(-3)[2]).toBeCloseTo(c?.z ?? 0, 3);
    expect(cut.cuts).toHaveLength(2);
  });
});

// A two-way street of one strip (s1: lane 1 east, lane 2 west) that ends dead at x = 100, a side lane both ways (s2)
// and a one-way pair (s3 east, s4 west) with no link between its two carriageways.
const piece = (id: string, pts: [number, number][], next: string[], extra: Partial<BuiltLane> = {}): BuiltLane => {
  const m = /^(.*):(\d+)$/.exec(id) as RegExpExecArray;
  return lane(id, pts, next, { of: m[1] as string, part: Number(m[2]), ...extra });
};

describe('the lane walk', () => {
  const street: BuiltLane[] = [
    piece('s1.1:0', [[0, 2], [100, 2]], []),
    piece('s1.2:0', [[100, -2], [0, -2]], ['s1.1:0']),
  ];
  it('turns round where a two-way road ends, onto the lanes of the same strip', () => {
    const w = buildWalk(street);
    const r = reachOf(w, () => true, () => 100);
    expect(r.turns.map((t) => [street[t.from]?.id, street[t.to]?.id, t.why])).toEqual([['s1.1:0', 's1.2:0', 'ends']]);
    expect([...r.inMain]).toEqual([1, 1]);
  });
  it('never turns across to another strip: a one-way pair with no link stays two parts', () => {
    const pair: BuiltLane[] = [piece('s3.1:0', [[0, 2], [100, 2]], []), piece('s4.1:0', [[100, -8], [0, -8]], [])];
    const r = reachOf(buildWalk(pair), () => true, () => 100);
    expect(r.turns).toHaveLength(0);
    expect((r.inMain[0] ?? 0) + (r.inMain[1] ?? 0)).toBe(1);
  });
  it('changes lanes inside a strip and drives a lane both ways back', () => {
    const lanes2: BuiltLane[] = [
      piece('s1.1:0', [[0, 2], [100, 2]], ['s2.1:0']),
      piece('s1.2:0', [[0, 5.5], [100, 5.5]], []),
      piece('s2.1:0', [[100, 2], [100, 60]], [], { both: true, back: ['s1.3:0'] }),
      piece('s1.3:0', [[100, -2], [0, -2]], ['s1.1:0']),
    ];
    const r = reachOf(buildWalk(lanes2), () => true, () => 100);
    // lane 2 has no link of its own: it is reached and left by a lane change; the lane both ways is driven back
    expect([...r.inMain]).toEqual([1, 1, 1, 1]);
    expect(r.reversed).toEqual([4]);
  });
  // P2-218, Loha Pul (2063, -4858): a service lane (s1: lane 1 north, lane 2 south) between two junctions whose other
  // roads are a gated carriageway that arrives (g1, at the north end) and one that leaves (g2, at the south end)
  it('a junction path out of a lane that is shut leads nothing in: the lane it ends on is turned onto', () => {
    const lanes3: BuiltLane[] = [
      piece('s1.1:0', [[2, 0], [2, 100]], ['m1.1:0']),
      piece('s1.2:0', [[-2, 100], [-2, 0]], ['m2.1:0']),
      piece('m1.1:0', [[2, 100], [60, 130]], ['m2.1:0']),
      piece('m2.1:0', [[-2, 0], [2, 0]], ['s1.1:0']),
      // the gated carriageway arrives at the north junction and its path leads onto the southbound lane
      piece('g1.1:0', [[-80, 110], [-20, 110]], ['jx.0:0']),
      piece('jx.0:0', [[-20, 110], [-2, 100]], ['s1.2:0'], { kind: 'path' }),
    ];
    const shut = (i: number): boolean => lanes3[i]?.id !== 'g1.1:0';
    const r = reachOf(buildWalk(lanes3), shut, () => 100);
    // nothing in use leads onto the southbound lane: the vehicle turns round from the northbound lane's end
    expect(r.turns.map((t) => [lanes3[t.from]?.id, lanes3[t.to]?.id, t.why])).toContainEqual(['s1.1:0', 's1.2:0', 'noWayIn']);
    expect(r.inMain[1]).toBe(1);
    // the same with the last metres of the gated carriageway in use behind its barrier: a lane nothing can enter
    const tail: BuiltLane[] = lanes3.map((l) => (l.id === 'g1.1:0' ? piece('g1.1:0', [[-24, 110], [-20, 110]], ['jx.0:0']) : l));
    const r2 = reachOf(buildWalk(tail), () => true, () => 100);
    expect(r2.turns.map((t) => [tail[t.from]?.id, tail[t.to]?.id, t.why])).toContainEqual(['s1.1:0', 's1.2:0', 'noWayIn']);
    expect(r2.inMain[1]).toBe(1);
  });
  it('a way on that leads only into the stub of a gated one-way road is no way on: the vehicle turns round', () => {
    const lanes4: BuiltLane[] = [
      piece('s1.1:0', [[0, 2], [100, 2]], ['jy.0:0']),
      piece('s1.2:0', [[100, -2], [0, -2]], ['s1.1:0']),
      piece('jy.0:0', [[100, 2], [110, 10]], ['g2.1:0'], { kind: 'path' }),
      // 5 m of the gated carriageway between the junction and its barrier
      piece('g2.1:0', [[110, 10], [115, 10]], []),
      // the main road that arrives at the junction leads onto the lane back
      piece('m0.1:0', [[160, -40], [104, -6]], ['s1.2:0']),
    ];
    const ends = (r: ReturnType<typeof reachOf>): unknown[] => r.turns.filter((t) => t.why === 'ends').map((t) => [lanes4[t.from]?.id, lanes4[t.to]?.id]);
    expect(ends(reachOf(buildWalk(lanes4), () => true, () => 100))).toEqual([]);
    expect(ends(reachOf(buildWalk(lanes4), () => true, () => 100, [], (i) => lanes4[i]?.id === 'g2.1:0'))).toEqual([['s1.1:0', 's1.2:0']]);
    // only for a lane of an open road: the caller names the lane the vehicle comes from
    expect(ends(reachOf(buildWalk(lanes4), () => true, () => 100, [], (i, from) => lanes4[i]?.id === 'g2.1:0' && lanes4[from]?.id !== 's1.1:0'))).toEqual([]);
  });
  it('refuses a link onto a one-way lane that arrives there', () => {
    const wrong: BuiltLane[] = [
      piece('s5.1:0', [[0, 0], [50, 0]], ['s6.2:0'], { both: true, back: [] }),
      piece('s6.1:0', [[50, 1.5], [100, 1.5]], []),
      piece('s6.2:0', [[100, -1.5], [50, -1.5]], ['s5.1:0']),
    ];
    expect(buildWalk(wrong).wrongWay).toEqual([['s5.1:0', 's6.2:0', 50]]);
    const m = mendLinks(wrong.map((l) => ({ ...l, ...(l.both ? {} : { back: undefined }) })), () => 'pilot');
    expect(m.turned).toEqual([['s5.1:0', 's6.2:0', 's6.1:0']]);
    expect(m.changed.get('s5.1:0')?.next).toEqual(['s6.1:0']);
  });
});

describe('lane links across the outline', () => {
  it('joins a two-lane pilot road to a one-lane frame road and patches a tile header only', () => {
    const lanes3 = [
      { id: 's7.1:0', of: 's7.1', part: 0, kind: 'lane' as const, next: [], pts: [0, 5, 1.7, 50, 5, 1.7] },
      { id: 's7.2:0', of: 's7.2', part: 0, kind: 'lane' as const, next: [], pts: [0, 5, -1.7, 50, 5, -1.7] },
      { id: 'fs1.1:0', of: 'fs1.1', part: 0, kind: 'lane' as const, next: [], pts: [50, 5, 0, 100, 5, 0] },
    ];
    const m = mendLinks(lanes3, (l) => (l.id.startsWith('fs') ? 'frame' : 'pilot'));
    expect(m.joined.map((j) => [j[0], j[1]])).toEqual([['s7.1:0', 'fs1.1:0'], ['s7.2:0', 'fs1.1:0']]);
    const header = JSON.stringify({ format: 'KTL1', lanes: { points: 0, pts: 0, list: [{ id: 's7.1:0', next: [] }] } });
    const head = header + ' '.repeat((4 - (header.length % 4)) % 4);
    const bytes = new Uint8Array(12 + head.length + 8);
    new DataView(bytes.buffer).setUint32(8, head.length, true);
    for (let i = 0; i < head.length; i++) bytes[12 + i] = head.charCodeAt(i);
    bytes.set([1, 2, 3, 4, 5, 6, 7, 8], 12 + head.length);
    const out = patchLaneLinks(bytes, m.changed) as Uint8Array;
    const n = new DataView(out.buffer).getUint32(8, true);
    expect(JSON.parse(String.fromCharCode(...out.subarray(12, 12 + n))).lanes.list[0].next).toEqual(['fs1.1:0']);
    expect([...out.subarray(12 + n)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(patchLaneLinks(bytes, new Map())).toBeNull();
  });
  it('draws link paths where a frame road starts on a pilot junction box', () => {
    // the pilot junction jm1: lane in from the west, lane out to the north; the frame road arrives from the south
    const lanes4 = [
      { id: 's8.1:0', of: 's8.1', part: 0, kind: 'lane' as const, next: ['jm1.0:0'], pts: [-40, 5, 0, -8, 5, 0], modes: ['car'] },
      { id: 'jm1.0:0', of: 'jm1.0', part: 0, kind: 'path' as const, junction: 'jm1', next: ['s9.1:0'], pts: [-8, 5, 0, 0, 5, -8] },
      { id: 's9.1:0', of: 's9.1', part: 0, kind: 'lane' as const, next: [], pts: [0, 5, -8, 0, 5, -40], modes: ['car'] },
      { id: 'fs2.1:0', of: 'fs2.1', part: 0, kind: 'lane' as const, next: [], pts: [2, 5, 40, 2, 5, 8], modes: ['car', 'auto'] },
      { id: 'fs2.2:0', of: 'fs2.2', part: 0, kind: 'lane' as const, next: [], pts: [-2, 5, 8, -2, 5, 40], modes: ['car'] },
    ];
    const m = mendLinks(lanes4, (l) => (l.id.startsWith('fs') ? 'frame' : 'pilot'), [{ x: 0, z: 8, junction: 'jm1' }]);
    expect(m.bridges.map((b) => [b.from, b.to, b.modes])).toEqual([['fs2.1:0', 's9.1:0', ['car']], ['s8.1:0', 'fs2.2:0', ['car']]]);
    expect(m.changed.get('fs2.1:0')?.next).toEqual([m.bridges[0]?.id]);
    expect(m.changed.get('s8.1:0')?.next).toEqual(['jm1.0:0', m.bridges[1]?.id]);
    // the path starts on the lane end and ends on the lane start
    const b = m.bridges[0];
    expect(b?.pts.slice(0, 3)).toEqual([2, 5, 8]);
    expect(b?.pts.slice(-3)).toEqual([0, 5, -8]);
  });
  it('draws a turn-back where a divided road stops at a junction, and not through a line of bollards', () => {
    // junction j9: the east carriageway arrives (s10), its only path leads into a shut street (s12); the west
    // carriageway (s11) leaves the junction with only that street leading into it
    const mk = (pathModes: string[]) => [
      { id: 's10.1:0', of: 's10.1', part: 0, kind: 'lane' as const, next: ['j9.0:0'], pts: [-60, 5, 3, -10, 5, 3], modes: ['car'] },
      { id: 'j9.0:0', of: 'j9.0', part: 0, kind: 'path' as const, junction: 'j9', next: ['s12.1:0'], pts: [-10, 5, 3, 10, 5, 3], modes: pathModes },
      { id: 's12.1:0', of: 's12.1', part: 0, kind: 'lane' as const, next: [], back: ['j9.1:0'], pts: [10, 5, 3, 60, 5, 3], modes: ['car'] },
      { id: 'j9.1:0', of: 'j9.1', part: 0, kind: 'path' as const, junction: 'j9', next: ['s11.1:0'], pts: [10, 5, 3, -10, 5, -3], modes: ['car'] },
      { id: 's11.1:0', of: 's11.1', part: 0, kind: 'lane' as const, next: [], pts: [-10, 5, -3, -60, 5, -3], modes: ['car'] },
    ];
    const open = (id: string): boolean => !id.startsWith('s12.');
    const m = mendLinks(mk(['car']), () => 'pilot', [], open);
    expect(m.bridges.map((b) => [b.from, b.to, b.junction])).toEqual([['s10.1:0', 's11.1:0', 'j9']]);
    expect(m.changed.get('s10.1:0')?.next).toEqual(['j9.0:0', m.bridges[0]?.id]);
    // the same junction with the street open: the carriageway has its way on, nothing is drawn
    expect(mendLinks(mk(['car']), () => 'pilot', [], () => true).bridges).toHaveLength(0);
    // a path shut to the car between two lanes a car may use is a line of bollards: no turn-back through it
    expect(mendLinks(mk(['cycle']), () => 'pilot', [], () => true).bridges).toHaveLength(0);
  });
});

describe('mouths of shut roads', () => {
  // an open street (strip s20: east and west lanes) and a shut lane both ways (s21) that leaves it through a junction
  // path; the data lists no closure for it
  const ls: BuiltLane[] = [
    piece('s20.1:0', [[-100, 2], [100, 2]], ['j7.0:0']),
    piece('s20.2:0', [[100, -2], [-100, -2]], ['s20.1:0']),
    lane('j7.0:0', [[100, 2], [104, 6], [104, 10]], ['s21.1:0'], { kind: 'path', of: 'j7.0' }),
    piece('s21.1:0', [[104, 10], [104, 90]], [], { both: true, back: ['s20.2:0'] }),
  ];
  const pieces = [
    { id: 'open', src: 'frame map data', status: 'open', oneway: false, a: 0, b: 1, km: 0.2, access: { car: true, auto: true, scooter: true }, pts: [[-0.1, 0], [0.1, 0]] as [number, number][] },
    { id: 'shut', src: 'frame map data', status: 'backdrop', oneway: false, a: 1, b: 2, km: 0.08, access: { car: false, auto: false, scooter: false }, pts: [[0.104, -0.01], [0.104, -0.09]] as [number, number][] },
  ];
  const g = new LaneGrid(ls);
  const ring = [{ x: -300, z: -300 }, { x: 300, z: -300 }, { x: 300, z: 300 }, { x: -300, z: 300 }];
  const design = { nodes: [0, 1, 2], pieces, pieceOf: Int32Array.from([0, 0, -1, 1]) };
  const empty = buildEdgeLayer({ net: { exits: [], closedArms: [], gates: [], closures: [], pieces: [] }, edge: { polygon: [[-0.3, 0.3], [0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]], stretches: [] }, offset: { x: 0, z: 0 }, lanes: g, groundY: () => 10, pilotSrc: 'baked pilot' });
  it('finds the mouth and puts a gate 3 m inside the shut lane; with the gate the lane is not reached', () => {
    const inp = { layer: empty, grid: g, ring, offset: { x: 0, z: 0 }, blocks: [], roadEnds: [], design, roads: 'built' as const };
    const mouths = openMouths(inp);
    expect(mouths.map((m) => [m.lane, m.piece, m.x, m.z])).toEqual([['s21.1:0', 'shut', 104, 13]]);
    const gated = buildEdgeLayer({ net: { exits: [], closedArms: [], gates: [], closures: [], pieces: [] }, edge: { polygon: [[-0.3, 0.3], [0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]], stretches: [] }, offset: { x: 0, z: 0 }, lanes: g, groundY: () => 10, pilotSrc: 'baked pilot', mouthGates: mouths });
    expect(gated.sites.filter((s) => s.kind === 'mouth')).toHaveLength(1);
    expect(openMouths({ ...inp, layer: gated })).toHaveLength(0);
  });
});

describe('access posts (P2-218)', () => {
  it('leave no gap wider than asked: an auto passes 1.6 m, a car (1.9 m) never; a two-wheeler passes 1.0 m', () => {
    for (const w of [3.2, 4.7, 7.9, 11.3]) {
      for (const gap of [AUTO_GAP_M, TWO_WHEELER_GAP_M]) {
        const t = postStations(w, gap);
        const edges = [-w / 2, ...t.flatMap((v) => [v - POST_M / 2, v + POST_M / 2]), w / 2];
        const gaps: number[] = [];
        for (let k = 0; k + 1 < edges.length; k += 2) gaps.push((edges[k + 1] as number) - (edges[k] as number));
        expect(Math.max(...gaps)).toBeLessThanOrEqual(gap + 1e-6);
        // the middle gaps are the full gap: an auto (1.4 m) gets through the auto posts
        if (t.length > 2 && gap === AUTO_GAP_M) expect(Math.max(...gaps)).toBeGreaterThan(1.45);
      }
    }
  });
  it('a road the design leaves open but shuts to the car gets posts an auto and a two-wheeler pass; the car is held, the auto gets in', () => {
    const ls: BuiltLane[] = [
      piece('s30.1:0', [[-100, 2], [100, 2]], ['j8.0:0']),
      piece('s30.2:0', [[100, -2], [-100, -2]], ['s30.1:0']),
      lane('j8.0:0', [[100, 2], [104, 6], [104, 10]], ['s31.1:0'], { kind: 'path', of: 'j8.0' }),
      piece('s31.1:0', [[104, 10], [104, 90]], [], { both: true, back: ['s30.2:0'] }),
    ];
    const pieces = [
      { id: 'open', src: 'frame map data', status: 'open', oneway: false, a: 0, b: 1, km: 0.2, access: { car: true, auto: true, scooter: true }, pts: [[-0.1, 0], [0.1, 0]] as [number, number][] },
      { id: 'gali', src: 'frame map data', status: 'open', oneway: false, a: 1, b: 2, km: 0.08, access: { car: false, auto: true, scooter: true }, pts: [[0.104, -0.01], [0.104, -0.09]] as [number, number][] },
    ];
    expect(passesOf(pieces[1] as never)).toEqual(['auto', 'two_wheeler']);
    const g = new LaneGrid(ls);
    const ring = [{ x: -300, z: -300 }, { x: 300, z: -300 }, { x: 300, z: 300 }, { x: -300, z: 300 }];
    const design = { nodes: [0, 1, 2], pieces, pieceOf: Int32Array.from([0, 0, -1, 1]) };
    const bare = { net: { exits: [], closedArms: [], gates: [], closures: [], pieces: [] }, edge: { polygon: [[-0.3, 0.3], [0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as [number, number][], stretches: [] }, offset: { x: 0, z: 0 }, lanes: g, groundY: () => 10, pilotSrc: 'baked pilot' };
    const empty = buildEdgeLayer(bare);
    const inp = { layer: empty, grid: g, ring, offset: { x: 0, z: 0 }, blocks: [], roadEnds: [], design, roads: 'built' as const };
    const mouths = openMouths(inp);
    expect(mouths.map((m) => [m.piece, m.passes])).toEqual([['gali', ['auto', 'two_wheeler']]]);
    const posted = buildEdgeLayer({ ...bare, mouthGates: mouths });
    const site = posted.sites.find((x) => x.kind === 'mouth');
    expect(site?.barrier).toBe('posts');
    expect(posted.boxes.filter((b) => b.mat === 'post').length).toBeGreaterThan(2);
    const reach = reachCheck({ ...inp, layer: posted }) as { modes: Record<string, { shutInTheDesign: { reachedLanes: number }; main: { lanes: number } }> };
    expect(reach.modes['car']?.shutInTheDesign.reachedLanes).toBe(0);
    expect(openMouths({ ...inp, layer: posted })).toHaveLength(0);
  });
});

