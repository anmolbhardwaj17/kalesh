import { describe, it, expect } from 'vitest';
import { rng, zoneRect, tilesOver, rasterize, walkStops, posesOf, jobOf, project, inView, cloneStats, findPatterns, cloneCheck, sightBlocked, treeBlocked, playerSpot, K, LIMITS } from './walk.mjs';

/** A flat tile: one quad of `material` over [x0, x1] x [z0, z1] at height y, in world metres (origin 0). */
const quad = (material, x0, z0, x1, z1, y = 0) => ({ material, pos: new Float32Array([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) });
/** An upright wall face from (x0, z0) to (x1, z1), h tall. */
const wall = (x0, z0, x1, z1, h) => ({ material: 'building', pos: new Float32Array([x0, 0, z0, x1, 0, z1, x1, h, z1, x0, h, z0]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) });

/** A 200 x 200 m square: lawn everywhere, a 4 m footpath along z = 100 (x 0 to 200) and a road along x = 100. */
function world(extra = []) {
  const tiles = [{ origin: [0, 0, 0], meshes: [quad('lawn', 0, 0, 200, 200), quad('footpath', 0, 98, 200, 102), quad('road', 96, 0, 104, 200), ...extra] }];
  return rasterize({ tiles, rect: { x0: 0, z0: 0, x1: 200, z1: 200 } });
}

describe('walk: zone and raster', () => {
  it('zoneRect takes the block tiles plus the frame offset; a zone without tiles is refused', () => {
    expect(zoneRect({ id: 'RL-01', tiles: ['-2_0', '-2_-1', '1_0', '1_-1'] }, { size: 250, offset: [621.6, 467.2] })).toEqual({ x0: -500 + 621.6, z0: -250 + 467.2, x1: 500 + 621.6, z1: 250 + 467.2 });
    expect(() => zoneRect({ id: 'X', tiles: [] })).toThrow(/no tiles/);
    expect(() => zoneRect({ id: 'X', tiles: ['a_b'] })).toThrow(/no tiles/);
  });
  it('tilesOver lists the game tiles under a rectangle and its margin', () => {
    expect(tilesOver({ x0: 0, z0: 0, x1: 250, z1: 250 }, 250)).toEqual(['0_0']);
    expect(tilesOver({ x0: 10, z0: 10, x1: 240, z1: 240 }, 250, 20).sort()).toEqual(['-1_-1', '-1_0', '-1_1', '0_-1', '0_0', '0_1', '1_-1', '1_0', '1_1'].sort());
  });
  it('rasterize: later classes win, an upright wall face marks its cells with its top', () => {
    const r = world([wall(150, 150, 150, 170, 9)]);
    const at = (x, z) => r.cls[Math.floor(z) * r.grid.w + Math.floor(x)];
    expect(at(20, 20)).toBe(K.OPEN);
    expect(at(20, 100)).toBe(K.WALK);
    expect(at(100, 20)).toBe(K.ROAD);
    expect(at(150, 160)).toBe(K.BLOCK);
    expect(r.top[160 * r.grid.w + 150]).toBeGreaterThanOrEqual(9);
  });
  it('a road deck high over the ground is not the walk surface', () => {
    const r = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('ground', 0, 0, 50, 50, 0), quad('road', 0, 20, 50, 30, 8)] }], rect: { x0: 0, z0: 0, x1: 50, z1: 50 } });
    expect(r.cls[25 * r.grid.w + 25]).toBe(K.OPEN);
    expect(r.deck[25 * r.grid.w + 25]).toBeCloseTo(8, 3);
    // no camera under the deck: a pose that would stand under it turns away
    // heading south from z 37: the 15 m camera would stand at z 22, 4.5 m up under the 8 m deck
    const stop = { i: 0, x: 25, z: 37, y: 0, cls: 'road', walkHeading: 0, shotHeading: Math.PI };
    const ps = posesOf(r, stop, { seed: 2 });
    expect(ps[1].heading).not.toBeCloseTo(Math.PI, 3);
    // a footpath 4 m under a lawn (a foot underpass): roofed, so no stop there
    const u = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('lawn', 0, 0, 50, 50, 4), quad('footpath', 0, 20, 50, 24, 0), quad('footpath', 0, 40, 50, 44, 4)] }], rect: { x0: 0, z0: 0, x1: 50, z1: 50 } });
    expect(u.deck[22 * u.grid.w + 10]).toBeCloseTo(4, 3);
    for (const s of walkStops(u, { x0: 0, z0: 0, x1: 50, z1: 50 }, { stations: 3, step: 10, seed: 1 }).stops) expect(s.z).toBeGreaterThan(30);
    for (const p of ps) { const dk = r.deck[Math.floor(p.cam[2]) * r.grid.w + Math.floor(p.cam[0])]; expect(!Number.isFinite(dk) || dk < p.cam[1] - 1).toBe(true); }
  });
});

describe('walk: stops and poses', () => {
  it('the same seed gives the same walk, another seed another; stops are step apart on footpaths or roads', () => {
    const r = world();
    const rect = { x0: 0, z0: 0, x1: 200, z1: 200 };
    const a = walkStops(r, rect, { stations: 10, step: 10, seed: 3 });
    const b = walkStops(r, rect, { stations: 10, step: 10, seed: 3 });
    const c = walkStops(r, rect, { stations: 10, step: 10, seed: 4 });
    expect(a).toEqual(b);
    expect(JSON.stringify(a.stops)).not.toEqual(JSON.stringify(c.stops));
    expect(a.stops).toHaveLength(10);
    for (const s of a.stops) expect(['footpath', 'road']).toContain(s.cls);
    for (let i = 1; i < a.stops.length; i++) if (!a.stops[i].jump) expect(Math.hypot(a.stops[i].x - a.stops[i - 1].x, a.stops[i].z - a.stops[i - 1].z)).toBeCloseTo(10, 0);
    // the headings are seeded, not all the same
    expect(new Set(a.stops.map((s) => s.shotHeading)).size).toBe(10);
  });
  it('P2-429: with `within` (the golden scope) every stop lies inside the rectangles; without it the walk is unchanged', () => {
    const r = world();
    const rect = { x0: 0, z0: 0, x1: 200, z1: 200 };
    // the zone-wide walk of seed 3 as it was before the scope existed (pinned)
    const before = [[100.5, 10.5], [103.13, 20.15], [101.97, 30.08], [100.16, 39.92], [98.57, 49.79], [96.68, 59.61], [98.4, 69.46], [100.35, 79.27], [101.99, 89.13], [103.89, 98.95]];
    expect(walkStops(r, rect, { stations: 10, step: 10, seed: 3 }).stops.map((s) => [s.x, s.z])).toEqual(before);
    expect(walkStops(r, rect, { stations: 10, step: 10, seed: 3, within: null })).toEqual(walkStops(r, rect, { stations: 10, step: 10, seed: 3 }));
    // a corridor along the footpath's east half and a mouth on the road's south end, as the golden corridor and the Chowk mouth
    const within = [{ x0: 120, z0: 90, x1: 200, z1: 110 }, { x0: 90, z0: 150, x1: 110, z1: 200 }];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = walkStops(r, rect, { stations: 12, step: 10, seed, within });
      expect(w.stops).toHaveLength(12);
      for (const s of w.stops) expect(within.some((q) => s.x >= q.x0 && s.x < q.x1 && s.z >= q.z0 && s.z < q.z1), `seed ${seed} stop ${s.x},${s.z}`).toBe(true);
    }
    expect(() => walkStops(r, rect, { within: [{ x0: 10, z0: 10, x1: 20, z1: 20 }] })).toThrow(/inside the scope rectangles/);
    expect(() => walkStops(r, rect, { within, start: [20, 100] })).toThrow(/outside the scope/);
  });
  it('refuses a zone with no footpath or road, and a start off the paths', () => {
    const r = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('lawn', 0, 0, 50, 50)] }], rect: { x0: 0, z0: 0, x1: 50, z1: 50 } });
    expect(() => walkStops(r, { x0: 0, z0: 0, x1: 50, z1: 50 }, { stations: 3 })).toThrow(/no footpath or road/);
    expect(() => walkStops(world(), { x0: 0, z0: 0, x1: 200, z1: 200 }, { start: [20, 20] })).toThrow(/not on a footpath or road/);
  });
  it('a boxed-in walk takes fresh seeded starts and still returns its stops', () => {
    // a footpath 12 m long: one step and the walk is boxed in
    const r = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('lawn', 0, 0, 100, 100), quad('footpath', 40, 49, 52, 51), quad('footpath', 10, 9, 22, 11)] }], rect: { x0: 0, z0: 0, x1: 100, z1: 100 } });
    const w = walkStops(r, { x0: 0, z0: 0, x1: 100, z1: 100 }, { stations: 4, step: 10, seed: 2 });
    expect(w.jumps).toBeGreaterThan(0);
    expect(w.stops.length).toBeGreaterThanOrEqual(2);
  });
  it('poses: a stop on a road edge against a shed, all 16 headings blocked, steps aside and finds a clear 2 m view (P2-308)', () => {
    const shed = [wall(104, 60, 104, 140, 6), wall(104, 60, 130, 60, 6), wall(130, 60, 130, 140, 6), wall(104, 140, 130, 140, 6), quad('building', 104, 60, 130, 140, 6)];
    const r = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('lawn', 0, 0, 200, 200), quad('road', 96, 0, 104, 200), ...shed] }], rect: { x0: 0, z0: 0, x1: 200, z1: 200 } });
    const stop = { i: 3, x: 103.6, z: 100, y: 0, cls: 'road', walkHeading: 0, shotHeading: Math.PI / 2 };
    const p = posesOf(r, stop, { seed: 4 })[0];
    expect(p.tries).toBeGreaterThan(16);
    expect(p.blocked).toBe(0);
    expect(p.cam[0]).toBeLessThan(104);
    // the stops that find a clear heading in their first 16 keep their poses (the extra draws are their own stream)
    expect(posesOf(r, stop, { seed: 1 })[0]).toMatchObject({ blocked: 0, tries: 3 });
  });
  it('poses: three distances, the camera back along the heading, never inside a block; the line of sight avoids a wall', () => {
    const r = world();
    const stop = { i: 0, x: 50, z: 100, y: 0, cls: 'footpath', walkHeading: Math.PI / 2, shotHeading: Math.PI / 2 };
    const ps = posesOf(r, stop, { seed: 1 });
    expect(ps.map((p) => p.d)).toEqual([2, 15, 60]);
    // heading east (pi/2): the camera stands west of the stop
    expect(ps[0].cam[0]).toBeCloseTo(48, 1);
    expect(ps[0].cam[1]).toBeCloseTo(1.65, 2);
    expect(ps[2].cam[1]).toBeCloseTo(22, 2);
    expect(ps.every((p) => p.blocked === 0)).toBe(true);
    // a tall wall between the 60 m camera spot and the stop: that pose turns to another heading
    const rw = world([wall(30, 80, 30, 120, 40)]);
    const p2 = posesOf(rw, stop, { seed: 1 });
    expect(sightBlocked(rw, [-10, 22, 100], [50, 0.5, 100])).toBeGreaterThan(0);
    expect(p2[2].blocked).toBe(0);
    expect(p2[2].heading).not.toBeCloseTo(Math.PI / 2, 3);
    // a tree whose crown holds the 15 m camera spot (15 m west of the stop, 4.5 m up): that pose turns away
    const tree = { x: 35, y: 0, z: 100, h: 12, r: 5 };
    expect(treeBlocked([tree], [35, 4.5, 100], [50, 1.2, 100])).toBeGreaterThan(0);
    expect(treeBlocked([tree], [35, 4.5, 110], [50, 1.2, 110])).toBe(0);
    const p3 = posesOf(r, stop, { seed: 1, trees: [tree] });
    expect(p3[1].blocked).toBe(0);
    expect(Math.hypot(p3[1].cam[0] - 35, p3[1].cam[2] - 100)).toBeGreaterThan(4);
    // the player waits behind every camera, never at it
    for (const p of [...ps, ...p2, ...p3]) expect(Math.hypot(p.player[0] - p.cam[0], p.player[2] - p.cam[2])).toBeGreaterThanOrEqual(5);
    // a camera with only water round it has no spot for the player
    const wet = rasterize({ tiles: [{ origin: [0, 0, 0], meshes: [quad('water', 0, 0, 60, 60), quad('footpath', 28, 28, 32, 32)] }], rect: { x0: 0, z0: 0, x1: 60, z1: 60 } });
    expect(playerSpot(wet, 30, 30, 0)).toBeNull();
    expect(playerSpot(r, 50, 100, Math.PI / 2)).toEqual([36, 0, 100]);
    const j = jobOf('w00_d60_day', p2[2], 15);
    expect(j).toMatchObject({ key: 'w00_d60_day', hour: 15, ground: true, eyeH: 22, pair: true });
    expect(j.target[1]).toBeCloseTo(0.5 - 22, 2);
  });
});

describe('walk: projection and view', () => {
  it('a point ahead is at the frame centre, behind is null, off to the side is off screen', () => {
    const cam = [0, 1.65, 0];
    const tgt = [0, 1.65, -10];
    const c = project(cam, tgt, [0, 1.65, -20]);
    expect(c.u).toBeCloseTo(0.5, 5);
    expect(c.v).toBeCloseTo(0.5, 5);
    expect(project(cam, tgt, [0, 1.65, 5])).toBeNull();
    // east is to the right when looking north
    expect(project(cam, tgt, [3, 1.65, -20]).u).toBeGreaterThan(0.5);
    const pose = { d: 2, cam, target: tgt };
    const items = [{ id: 'a', x: 0, y: 0, z: -20, h: 2 }, { id: 'b', x: 0, y: 0, z: 20, h: 2 }, { id: 'c', x: 200, y: 0, z: -20, h: 2 }];
    expect(inView(items, pose).map((i) => i.id)).toEqual(['a']);
  });
});

/** Trees of one mesh in a scatter: heights from a list. */
const trees = (hs, mesh = 'tree:neem:0') => hs.map((h, k) => ({ id: `t${k}`, cls: 'tree', kind: 'neem', mesh, x: (k % 5) * 9 + 3, y: 0, z: -20 - Math.floor(k / 5) * 9, h, scale: h, spread: 0.4, yaw: k, front: false }));

describe('walk: clones', () => {
  it('one mesh at near the same size is a twin whatever its yaw; another size or mesh is not', () => {
    const s = cloneStats(trees([12, 12.3, 15, 9]));
    expect(s.twins).toBe(2);
    expect(s.share).toBe(0.5);
    const v = cloneStats([...trees([12]), ...trees([12.2], 'tree:neem:1').map((t) => ({ ...t, id: 'v' }))]);
    expect(v.twins).toBe(0);
    expect(v.meshes).toBe(2);
    // a different crown spread is not a twin
    const sp = trees([12, 12.1]);
    sp[1].spread = 0.6;
    expect(cloneStats(sp).twins).toBe(0);
  });
  it('props have a front: the same kind at another rotation is not a twin', () => {
    const p = (id, yaw) => ({ id, cls: 'prop', kind: 'bench', mesh: 'prop:bench:0', x: 0, y: 0, z: -10, h: 1, scale: 1, spread: null, yaw, front: true });
    expect(cloneStats([p('a', 0), p('b', 0.05)]).twins).toBe(2);
    expect(cloneStats([p('a', 0), p('b', 1.2)]).twins).toBe(0);
    // a full turn apart is the same rotation
    expect(cloneStats([p('a', 0.02), p('b', 2 * Math.PI)]).twins).toBe(2);
  });
  it('cloneCheck flags many identical trees in view; varied ones, too few, or not seen in the image pass', () => {
    const pose = { d: 15, cam: [20, 4.5, 15], target: [20, 1.2, -30] };
    const same = trees([12, 12.1, 12.2, 12.3, 12.1, 12, 12.4, 12.2]);
    expect(cloneCheck(same, pose).clone.ok).toBe(false);
    expect(cloneCheck(same, pose).clone.per.tree.share).toBe(1);
    const varied = trees([8, 9, 10, 11.5, 13, 15, 17, 19.5]);
    expect(cloneCheck(varied, pose).clone.ok).toBe(true);
    expect(cloneCheck(same.slice(0, 3), pose).clone.ok).toBe(true);
    expect(cloneCheck(same, pose, { seen: () => 0 }).clone.ok).toBe(true);
    expect(cloneCheck(same, pose, { seen: (m) => m.length }).clone.ok).toBe(false);
    expect(cloneCheck([], pose).clone.ok).toBe(true);
  });
});

/** Shrubs at the given plan points. */
const shrubs = (pts, kind = 'hedge') => pts.map(([x, z], k) => ({ id: `${kind}${k}`, cls: 'bush', kind, mesh: `bush:${kind}:0`, x, y: 0, z, h: 0.7, scale: 0.7 + (k % 7) * 0.05, spread: null, yaw: 0, front: false }));

describe('walk: rows, zigzags, parallel pairs', () => {
  const pt = (id, x, z) => ({ id, x, z });
  it('a straight row at a fixed spacing is a row', () => {
    const p = findPatterns(Array.from({ length: 12 }, (_, k) => pt(k, k * 1.5, 0)));
    expect(p.map((x) => x.kind)).toContain('row');
    const row = p.find((x) => x.kind === 'row');
    expect(row.n).toBe(12);
    expect(row.gap).toBeCloseTo(1.5, 2);
  });
  it('alternating sides of a line is a zigzag, and so is a hedge stepped on the placement grid', () => {
    const zig = findPatterns(Array.from({ length: 12 }, (_, k) => pt(k, k * 1.2, k % 2 ? 0.8 : -0.8)));
    expect(zig[0].kind).toBe('zigzag');
    const stair = findPatterns(Array.from({ length: 14 }, (_, k) => pt(k, k, k < 5 ? 0 : k < 10 ? 1 : 0)));
    expect(stair[0].kind).toBe('zigzag');
  });
  it('two rows side by side are a parallel pair', () => {
    const pts = [...Array.from({ length: 10 }, (_, k) => pt(`a${k}`, k, 0)), ...Array.from({ length: 10 }, (_, k) => pt(`b${k}`, k + 0.5, 2.5))];
    const p = findPatterns(pts);
    expect(p.some((x) => x.kind === 'parallel' && Math.abs(x.offset - 2.5) < 0.01)).toBe(true);
  });
  it('a natural scatter, an irregular line and too few points are no pattern', () => {
    const rand = rng(5);
    expect(findPatterns(Array.from({ length: 60 }, (_, k) => pt(k, rand() * 40, rand() * 40)))).toEqual([]);
    const gaps = [1, 3.2, 0.7, 2.5, 4.1, 1.1, 3.6, 0.9, 2.8, 1.7];
    let x = 0;
    expect(findPatterns(gaps.map((g, k) => { x += g; return pt(k, x, 0); }))).toEqual([]);
    expect(findPatterns(Array.from({ length: 5 }, (_, k) => pt(k, k, 0)))).toEqual([]);
  });
  it('cloneCheck flags shrub rows in view but reports tree rows as avenues', () => {
    const pose = { d: 15, cam: [-12, 4.5, 0], target: [10, 1.2, 0] };
    const hedge = shrubs(Array.from({ length: 14 }, (_, k) => [k, k % 2 ? 0.8 : -0.8]));
    const r = cloneCheck(hedge, pose);
    expect(r.pattern.ok).toBe(false);
    expect(r.pattern.finds[0]).toMatchObject({ group: 'bush', kind: 'zigzag', flag: true });
    const avenue = Array.from({ length: 10 }, (_, k) => ({ id: `t${k}`, cls: 'tree', kind: 'neem', mesh: `tree:neem:${k}`, x: k * 8, y: 0, z: 3, h: 12 + k, scale: 12 + k, spread: 0.4, yaw: 0, front: false }));
    const ra = cloneCheck(avenue, { d: 60, cam: [-60, 22, 3], target: [30, 0.5, 3] });
    expect(ra.pattern.ok).toBe(true);
    expect(ra.pattern.finds[0].kind).toBe('avenue');
    // hidden behind something in the image: not flagged
    expect(cloneCheck(hedge, pose, { seen: () => 1 }).pattern.ok).toBe(true);
    expect(LIMITS.rowMin).toBeGreaterThan(3);
  });
});
