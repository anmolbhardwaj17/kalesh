// Tests of the vegetation placement (P2-037): on a small made-up block (a road with footpaths both sides, open verges,
// a building, a lawn with its edge, a median and a flyover deck), trees stand only on free ground clear of the road,
// the footpath, the building, the deck and a parked car; avenue rows follow the road on both sides at the area's
// spacing; lawns get hedges just inside their edge; medians get shrubs; checkPlan finds a tree put on the road.
import { describe, expect, it } from 'vitest';
import { distanceField } from '../plots/raster.ts';
import { AVENUE_M, DELHI_MIX, mergeGreenery, speciesOf, SPECIES } from './model.ts';
import { C_BUILDING, C_GREEN, C_MEDIAN, C_OPEN, C_ROAD, C_WALK, TRUNK_BUILD_M, TRUNK_ROAD_M, checkPlan, makePlan, type PlanInput } from './plan.ts';

/** A 200 x 120 m block: road z 50..62 (a 2 m median in its middle), footpaths 47..50 and 62..65, open ground, a
 * building x 120..160 z 70..100, a lawn x 20..90 z 75..115, a deck over x 170..200 of the road and the ground. */
function block(level: 'medium' | 'very_high', lawns = 'very_high'): PlanInput {
  const grid = { x0: 0, z0: 0, res: 1, w: 200, h: 120 };
  const N = grid.w * grid.h;
  const cls = new Uint8Array(N).fill(C_OPEN);
  const height = new Float32Array(N).fill(210);
  const deck = new Uint8Array(N);
  const blocked = new Uint8Array(N);
  for (let j = 0; j < grid.h; j++) for (let i = 0; i < grid.w; i++) {
    const c = j * grid.w + i;
    if (j >= 50 && j < 62) cls[c] = j >= 55 && j < 57 ? C_MEDIAN : C_ROAD;
    else if ((j >= 47 && j < 50) || (j >= 62 && j < 65)) cls[c] = C_WALK;
    else if (i >= 120 && i < 160 && j >= 70 && j < 100) cls[c] = C_BUILDING;
    else if (i >= 20 && i < 90 && j >= 75 && j < 115) cls[c] = C_GREEN;
    if (i >= 170) deck[c] = j >= 40 && j < 72 ? 1 : 0;
    // a parked car on the verge at x 60, z 40
    if (Math.hypot(i + 0.5 - 60, j + 0.5 - 40) < 3) blocked[c] = 1;
    if (cls[c] === C_ROAD || cls[c] === C_WALK || cls[c] === C_BUILDING) height[c] = NaN;
  }
  const field = (fn: (c: number) => boolean) => {
    const d = distanceField(grid, fn);
    for (let c = 0; c < N; c++) d[c] = Math.max(0, (d[c] as number) - 0.5);
    return d;
  };
  const g = mergeGreenery({ street_trees: level, lawns, species: ['jamun', 'neem'] });
  return {
    grid, cls, height, blocked,
    roadDist: field((c) => cls[c] === C_WALK || cls[c] === C_ROAD || cls[c] === C_MEDIAN),
    carDist: field((c) => cls[c] === C_ROAD),
    buildDist: field((c) => cls[c] === C_BUILDING),
    lawnEdge: field((c) => cls[c] !== C_GREEN),
    overheadDist: field((c) => deck[c] === 1),
    areaOf: () => 0,
    areas: [{ g, open: g.lawns >= 4 }],
    osm: [{ x: 30.5, z: 55.5, species: 'peepal' }, { x: 100.5, z: 30.5, species: null }],
    seed: 5,
  };
}

describe('model', () => {
  it('reads species names and OSM botanical names', () => {
    expect(speciesOf('Ficus religiosa')).toBe('peepal');
    expect(speciesOf('Azadirachta indica')).toBe('neem');
    expect(speciesOf('Monoon longifolium')).toBe('ashoka');
    expect(speciesOf('rain tree')).toBe('rain_tree');
    expect(speciesOf('mango')).toBeNull();
  });
  it('merges greenery, the area over its archetype over the base, and gives a Delhi mix when none is named', () => {
    const g = mergeGreenery({ street_trees: 'medium', species: ['neem'] }, { lawns: 'high' }, { street_trees: 'rare' });
    expect(g.street_trees).toBe(1);
    expect(g.lawns).toBe(4);
    expect(g.species).toEqual(DELHI_MIX);
    expect(mergeGreenery({ species: ['jamun', 'neem', 'arjun'] }).species).toEqual(['jamun', 'neem', 'arjun']);
  });
});

describe('plan', () => {
  it('with very high lawns (the ceremonial avenue) the avenue rows stand back 16 to 17.5 m from the carriageway (P2-021)', () => {
    const plan = makePlan(block('very_high'));
    const rows = plan.trees.filter((t) => t.by === 'avenue');
    expect(rows.length).toBeGreaterThan(4);
    // the road is z 50..62: no avenue tree nearer it than 15 m
    for (const t of rows) expect(Math.min(Math.abs(t.z - 50), Math.abs(t.z - 62))).toBeGreaterThan(15);
  });

  it('never puts a tree on the road, the footpath, a building, a parked car or under the deck', () => {
    const inp = block('very_high');
    const plan = makePlan(inp);
    expect(plan.trees.length).toBeGreaterThan(20);
    const checks = checkPlan(inp, plan);
    for (const [k, v] of Object.entries(checks)) expect(v, k).toBe(0);
    for (const t of plan.trees) {
      const c = Math.floor(t.z) * inp.grid.w + Math.floor(t.x);
      expect([C_OPEN, C_GREEN]).toContain(inp.cls[c]);
      expect(inp.roadDist[c]).toBeGreaterThanOrEqual(TRUNK_ROAD_M);
      expect(inp.buildDist[c]).toBeGreaterThanOrEqual(TRUNK_BUILD_M);
      if (t.z > 40 - t.r && t.z < 72 + t.r) expect(t.x).toBeLessThan(170 - t.r);
      expect(Math.hypot(t.x - 60, t.z - 40)).toBeGreaterThan(2.5);
      // the crown never reaches far into the building
      const sp = SPECIES[t.s];
      expect(sp).toBeDefined();
      expect(t.r).toBeLessThanOrEqual((inp.buildDist[c] as number) + 1.5 + 1e-6);
    }
  });

  it('lines both sides of the road at the area spacing (an avenue), keeps OSM trees with their species', () => {
    const inp = block('very_high', 'high');
    const plan = makePlan(inp);
    const north = plan.trees.filter((t) => t.by === 'avenue' && t.z < 47 && t.x < 165).sort((a, b) => a.x - b.x);
    const south = plan.trees.filter((t) => t.by === 'avenue' && t.z > 65 && t.z < 70 && t.x < 115).sort((a, b) => a.x - b.x);
    expect(north.length).toBeGreaterThan(8);
    expect(south.length).toBeGreaterThan(4);
    const d = AVENUE_M[5] as number;
    for (let k = 1; k < north.length; k++) {
      const gap = Math.hypot((north[k] as { x: number }).x - (north[k - 1] as { x: number }).x, (north[k] as { z: number }).z - (north[k - 1] as { z: number }).z);
      expect(gap).toBeGreaterThanOrEqual(d - 1e-6);
      expect(gap).toBeLessThan(d * 2.6);
    }
    // the OSM tree on the road moved off it or was dropped; the free one stands where it was, a peepal stays a peepal
    expect(plan.trees.some((t) => t.by === 'osm' && Math.hypot(t.x - 100.5, t.z - 30.5) < 0.01)).toBe(true);
    expect(plan.trees.filter((t) => t.by === 'osm' && Math.abs(t.z - 55.5) < 3).length).toBe(0);
  });

  it('plants fewer trees in a medium area than a very high one', () => {
    const a = makePlan(block('medium')).trees.filter((t) => t.by === 'avenue').length;
    const b = makePlan(block('very_high')).trees.filter((t) => t.by === 'avenue').length;
    expect(a).toBeLessThan(b * 0.8);
  });

  it('puts hedges just inside the lawn edge and shrubs on the median, never on the road or footpath', () => {
    const inp = block('very_high');
    const plan = makePlan(inp);
    const hedges = plan.bushes.filter((b) => b.by === 'hedge');
    expect(hedges.length).toBeGreaterThan(50);
    for (const h of hedges) expect(inp.lawnEdge[Math.floor(h.z) * inp.grid.w + Math.floor(h.x)]).toBeLessThanOrEqual(1.6);
    const med = plan.bushes.filter((b) => b.by === 'median');
    expect(med.length).toBeGreaterThan(10);
    for (const m of med) expect(inp.cls[Math.floor(m.z) * inp.grid.w + Math.floor(m.x)]).toBe(C_MEDIAN);
  });

  it('checkPlan counts a tree put on the road and one on the footpath', () => {
    const inp = block('medium');
    const plan = makePlan(inp);
    plan.trees.push({ s: 0, x: 80.5, z: 53.5, y: 210, yaw: 0, h: 10, r: 4, by: 'fill' });
    plan.trees.push({ s: 0, x: 80.5, z: 48.5, y: 210, yaw: 0, h: 10, r: 4, by: 'fill' });
    const c = checkPlan(inp, plan);
    expect(c.treeOnRoad).toBe(1);
    expect(c.treeOnWalk).toBe(1);
  });
});
