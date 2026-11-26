// Tests for the judge's golden scope and edge fallbacks (P2-429, tools/judge/packet.mjs): the golden corridor in world
// metres, the golden fixed views joining a packet whatever the area share, the unbaked neighbour, the boundary line and
// its fallback pose, a site compound opened for that fallback, a drive end snapped to the nearest road of its zone, and
// a final verdict that an unbaked neighbour does not hold back. The walk inside the corridor is in tools/walk/walk.test.mjs.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { K, rasterize } from '../walk/walk.mjs';
import * as P from './packet.mjs';

const OFFSET = [621.6, 467.2];
const CORRIDOR = { x: [0.66, 0.74], y: [4.62, 4.8], chowkMouth: { x: [0.6, 0.712], y: [4.765, 4.8] }, lengthM: 150 };
const Z = (id, tiles, district = id.slice(0, 2)) => ({ id, name: `Zone ${id}`, district, tier: 'walkable', tiles });

/** A raster of w x h metres at 1 m, every cell `fill`, ground at y 0. */
function raster(w, h, fill = K.OPEN, x0 = 0, z0 = 0) {
  const N = w * h;
  return { grid: { x0, z0, res: 1, w, h }, cls: new Uint8Array(N).fill(fill), y: new Float32Array(N).fill(0), top: new Float32Array(N).fill(-Infinity), deck: new Float32Array(N).fill(Infinity) };
}
const paint = (r, x0, z0, x1, z1, k, top = 12) => {
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const c = (z - r.grid.z0) * r.grid.w + (x - r.grid.x0); r.cls[c] = k; if (k === K.BLOCK) r.top[c] = top; }
};

describe('the golden scope', () => {
  it('the corridor and the Chowk mouth in world metres (GOLDEN_STREET.md section 6, the tile index offset)', () => {
    expect(P.goldenRects(CORRIDOR, OFFSET)).toEqual([
      { id: 'corridor', x0: 1281.6, z0: -4332.8, x1: 1361.6, z1: -4152.8 },
      { id: 'chowkMouth', x0: 1221.6, z0: -4332.8, x1: 1333.6, z1: -4297.8 },
    ]);
    expect(P.kmToWorld([0.66, 4.62], OFFSET)).toEqual([1281.6, -4152.8]);
    expect(P.goldenRects({ x: [1] }, OFFSET)).toEqual([]);
  });
  it('judgeScopeOf: zone has no rectangles; golden needs the zone study and gives its rectangles', () => {
    const zone = Z('PD-01', ['2_-19']);
    const bps = [{ golden: { zone: 'RL-01', corridor: CORRIDOR } }, { golden: { zone: 'PD-01', corridor: CORRIDOR, study: 'GOLDEN_STREET.md' } }, { other: 1 }];
    expect(P.judgeScopeOf('zone', { zone })).toMatchObject({ id: 'zone', rects: null });
    const g = P.judgeScopeOf('golden', { zone, blueprints: bps, offset: OFFSET });
    expect(g.id).toBe('golden');
    expect(g.rects.map((r) => r.id)).toEqual(['corridor', 'chowkMouth']);
    expect(g.note).toContain('never the zone');
    expect(() => P.judgeScopeOf('golden', { zone: Z('CP-01', ['0_0']), blueprints: bps })).toThrow(/no golden study/);
    expect(() => P.judgeScopeOf('street', { zone })).toThrow(/no scope street/);
    expect(P.inRects(g.rects, 1300, -4200)).toBe(true);
    expect(P.inRects(g.rects, 1230, -4310)).toBe(true);
    expect(P.inRects(g.rects, 1230, -4200)).toBe(false);
    expect(P.inRects(g.rects, 1200, -4520)).toBe(false);
  });
});

describe('the area pick of the board views', () => {
  const views = [
    { id: 'rf_moat_d15', area: 'red_fort_surroundings' },
    { id: 'pd01_top_day', area: 'red_fort_surroundings' },
    { id: 'pd01_market_fp_n_day', area: 'chandni_chowk_main' },
    { id: 'pd01_market_fp_n_night', area: 'chandni_chowk_main' },
    { id: 'pd01_market_fp_n_note', area: 'chandni_chowk_main' },
    { id: 'cc_town_hall_d15', area: 'chandni_chowk_main' },
  ];
  it('the golden fixed views are <zone>_<view>_<light>, whatever their area', () => {
    expect(P.goldenViews(views, 'PD-01').map((v) => v.id)).toEqual(['pd01_top_day', 'pd01_market_fp_n_day', 'pd01_market_fp_n_night']);
  });
  it('the real board holds the ten fixed views of GOLDEN_STREET.md section 7 in three lights for PD-01, all picked', () => {
    const root = path.resolve(import.meta.dirname, '..', '..');
    const board = JSON.parse(fs.readFileSync(path.join(root, 'harness/data/benchmark.json'), 'utf8'));
    const md = fs.readFileSync(path.join(root, 'harness/design/GOLDEN_STREET.md'), 'utf8');
    const section = md.slice(md.indexOf('## 7. Fixed views'), md.indexOf('## 7b.'));
    const names = [...section.matchAll(/^\| (pd01_\w+) \|/gm)].map((m) => m[1]);
    expect(names).toHaveLength(10);
    const want = names.flatMap((n) => ['day', 'dusk', 'night'].map((l) => `${n}_${l}`)).sort();
    expect(P.goldenViews(board.views, 'PD-01').map((v) => v.id).sort()).toEqual(want);
    // whatever the area share: with only the fort side area the packet still takes all 30
    const picked = P.packetBoardViews(board.views, ['red_fort_surroundings'], { zoneId: 'PD-01', golden: true });
    expect(want.every((id) => picked.some((v) => v.id === id))).toBe(true);
  });
  it('a golden zone gets its area views and every fixed view; another zone only its area views', () => {
    const g = P.packetBoardViews(views, ['red_fort_surroundings'], { zoneId: 'PD-01', golden: true });
    expect(g.map((v) => [v.id, v.why])).toEqual([['rf_moat_d15', 'area'], ['pd01_top_day', 'area'], ['pd01_market_fp_n_day', 'golden'], ['pd01_market_fp_n_night', 'golden']]);
    expect(P.packetBoardViews(views, ['red_fort_surroundings'], { zoneId: 'PD-01', golden: false }).map((v) => v.id)).toEqual(['rf_moat_d15', 'pd01_top_day']);
  });
  it('a view that names its zone joins that zone only (P2-366: the PD-02 views share the Chowk area with PD-01)', () => {
    const vs = [...views, { id: 'pd02_top_day', zone: 'PD-02', area: 'chandni_chowk_main' }, { id: 'pd02_fountain_e_day', zone: 'PD-02', area: 'chandni_chowk_main' }];
    const pd01 = P.packetBoardViews(vs, ['chandni_chowk_main'], { zoneId: 'PD-01', golden: true }).map((v) => v.id);
    expect(pd01.some((id) => id.startsWith('pd02_'))).toBe(false);
    expect(pd01).toContain('cc_town_hall_d15');
    const pd02 = P.packetBoardViews(vs, [], { zoneId: 'PD-02', golden: false });
    expect(pd02.map((v) => [v.id, v.why])).toEqual([['pd02_top_day', 'zone'], ['pd02_fountain_e_day', 'zone']]);
    expect(P.packetBoardViews(vs, ['chandni_chowk_main'], { zoneId: 'PD-02' }).filter((v) => v.zone).map((v) => v.why)).toEqual(['area', 'area']);
  });
  it('the real board: no PD-02 view joins the PD-01 packet, and all 24 join PD-02', () => {
    const root = path.resolve(import.meta.dirname, '..', '..');
    const board = JSON.parse(fs.readFileSync(path.join(root, 'harness/data/benchmark.json'), 'utf8'));
    const pd01 = P.packetBoardViews(board.views, ['red_fort_surroundings', 'chandni_chowk_main'], { zoneId: 'PD-01', golden: true });
    expect(pd01.filter((v) => v.id.startsWith('pd02_'))).toEqual([]);
    expect(P.packetBoardViews(board.views, ['chandni_chowk_main'], { zoneId: 'PD-02' }).filter((v) => v.id.startsWith('pd02_'))).toHaveLength(24);
  });
});

describe('edges', () => {
  it('unbakedTiles: the zone tiles with no game tile under them (block tiles plus the offset, the world grid)', () => {
    const kg = Z('KG-S1', ['3_-22', '4_-22']);
    expect(P.unbakedTiles(kg, ['5_-19'], { size: 250, offset: OFFSET })).toEqual(['3_-22', '4_-22']);
    // the block tile 3_-22 lies over game tiles 5_-21, 5_-20, 6_-21, 6_-20 (4_-22 over 6 and 7): one baked is enough
    expect(P.unbakedTiles(kg, ['5_-20'], { size: 250, offset: OFFSET })).toEqual(['4_-22']);
    expect(P.unbakedTiles(kg, ['6_-20'], { size: 250, offset: OFFSET })).toEqual([]);
    expect(P.unbakedTiles(Z('XX-01', ['0_0']), ['0_0'])).toEqual([]);
  });
  it('boundaryLine: every shared tile edge with its normal into the neighbour; a corner as a point', () => {
    const A = Z('PD-01', ['0_0', '0_1']), B = Z('PD-S1', ['1_0', '1_1']);
    expect(P.boundaryLine(A, B)).toEqual([{ a: [250, 0], b: [250, 250], n: [1, 0] }, { a: [250, 250], b: [250, 500], n: [1, 0] }]);
    const c = P.boundaryLine(Z('A', ['0_0']), Z('B', ['1_1']));
    expect(c).toHaveLength(1);
    expect(c[0].a).toEqual([250, 250]);
    expect(P.nearestOnLine(P.boundaryLine(A, B), 240, 300)).toMatchObject({ q: [250, 300], d: 10, side: -10 });
  });
  it('fallbackAcross: no spot at the middle of the line, so the nearest walkable cell within 30 m on the right side', () => {
    // a 400 x 200 m block with one footpath strip 20 m west of the line x = 200 at z 20 to 30, and one 50 m east
    const r = raster(400, 200, K.BLOCK);
    paint(r, 170, 15, 182, 35, K.WALK);
    paint(r, 160, 15, 170, 35, K.OPEN);
    paint(r, 250, 150, 262, 170, K.WALK);
    const site = { point: [200, 100], normal: [1, 0] };
    const line = [{ a: [200, 0], b: [200, 200], n: [1, 0] }];
    expect(P.poseAcross(r, site, 'out')).toBeNull();
    const out = P.fallbackAcross(r, site, line, 'out');
    expect(out).toBeTruthy();
    expect(out.cam[0]).toBeLessThan(200);
    expect(out.fallback.dist).toBeLessThanOrEqual(30);
    expect(out.target[0]).toBeCloseTo(200 + P.BOUNDARY.across, 0);
    // the east strip is 50 m from the line: past the reach, so nothing on the neighbour's side
    expect(P.fallbackAcross(r, site, line, 'in')).toBeNull();
    expect(P.fallbackAcross(r, site, line, 'in', { F: { ...P.FALLBACK, reach: 70 } })?.cam[0]).toBeGreaterThan(200);
  });
  it('openSites: a site compound is no longer one block; its blocks and walls are, other landmarks unchanged', () => {
    const fort = { id: 'fort', name: 'Fort', mode: 'site', pos: [100, 0, 100], height: 20, kit: { footprint: [[-80, -80], [80, -80], [80, 80], [-80, 80]], blocks: [{ ring: [[-10, -10], [10, -10], [10, 10], [-10, 10]] }], walls: [{ pts: [[-60, 0, -60], [60, 0, -60]] }] } };
    const hall = { id: 'hall', mode: 'structure', pos: [300, 0, 100], kit: { footprint: [[-5, -5], [5, -5], [5, 5], [-5, 5]] } };
    const tiles = [{ origin: [0, 0, 0], meshes: [{ material: 'lawn', pos: new Float32Array([0, 0, 0, 400, 0, 0, 400, 0, 200, 0, 0, 200]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) }] }];
    const rect = { x0: 0, z0: 0, x1: 400, z1: 200 };
    const shut = rasterize({ tiles, landmarks: [fort, hall], rect });
    const open = rasterize({ tiles, landmarks: P.openSites([fort, hall]), rect });
    const at = (r, x, z) => r.cls[z * r.grid.w + x];
    expect(at(shut, 150, 150)).toBe(K.BLOCK);
    expect(at(open, 150, 150)).toBe(K.OPEN);
    expect(at(open, 100, 100)).toBe(K.BLOCK);
    expect(at(open, 100, 40)).toBe(K.BLOCK);
    expect(at(open, 300, 100)).toBe(K.BLOCK);
    expect(P.sitesAt([fort, hall], 150, 150)).toEqual([{ id: 'fort', name: 'Fort' }]);
    expect(P.sitesAt([fort, hall], 300, 100)).toEqual([]);
  });
  it('nearestRoadIn: the nearest road cell of a rectangle, however far', () => {
    const r = raster(400, 400, K.BLOCK);
    paint(r, 10, 0, 18, 400, K.ROAD);
    paint(r, 380, 0, 390, 400, K.ROAD);
    expect(P.nearestRoad(r, 200, 200)).toBeNull();
    expect(P.nearestRoadIn(r, 200, 200)).toEqual({ at: [380.5, 199.5], d: 180.5 });
    expect(P.nearestRoadIn(r, 200, 200, { x0: 0, z0: 0, x1: 100, z1: 400 })).toEqual({ at: [17.5, 199.5], d: 182.5 });
  });
});

describe('a final verdict and an unbaked neighbour', () => {
  const judgement = { views: [{ id: 'v01', bar: true }], findings: [], logic: [], boundaries: [{ id: 'b01', pass: true }], transitions: [], verdict: 'final', reasons: ['x'] };
  it('blocksFinal false (golden scope) does not hold a final back; an unbaked drive zone-wide does', () => {
    const golden = { boundaries: [{ id: 'b01', neighbour: 'PD-02', shots: 4 }], transitions: [{ id: 't01', from: 'A', to: 'B', frames: 0, blocksFinal: false }], missing: [{ what: 'the drive t01', blocksFinal: false }] };
    expect(P.finalBlocks(judgement, golden)).toEqual([]);
    const zone = { ...golden, transitions: [{ id: 't01', from: 'A', to: 'B', frames: 0 }], missing: [{ what: 'the drive t01', blocksFinal: true }] };
    expect(P.finalBlocks(judgement, zone).join('; ')).toMatch(/transition drives not passed: t01.*the drive t01/);
  });
  it('the report carries the scope and the unbaked note', () => {
    const rep = P.makeReport({ key: { zone: 'PD-01', judgeScope: { id: 'golden', rects: [] }, views: [], boundaries: [], transitions: [{ id: 't01', from: 'A', to: 'B', frames: 0, notBaked: ['3_-22'], blocksFinal: false }] }, compare: { pairs: [] }, judgement: { verdict: 'not_final', reasons: ['x'] }, at: '2026-11-26T00:00:00Z' });
    expect(rep.judgeScope.id).toBe('golden');
    expect(rep.transitions[0]).toMatchObject({ note: 'neighbour not baked: tiles 3_-22', blocksFinal: false, pass: false });
    expect(P.makeReport({ key: { zone: 'X' }, compare: {}, judgement: {}, at: 'x' }).judgeScope).toEqual({ id: 'zone', rects: null });
  });
});
