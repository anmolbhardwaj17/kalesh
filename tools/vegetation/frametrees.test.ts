// P2-473: the frame trees on a made-up grid: an avenue row along a divided arterial with a wide planter median, a park
// filled with trees, an OSM tree on the footpath moved off it, nothing on the road, footpath or kerb, none on the Ridge.
import { describe, expect, it } from 'vitest';
import { distanceField } from '../plots/raster.ts';
import { F_OPEN, F_PLANTER, F_ROAD, F_WALK } from './frameplan.ts';
import { type TreeInput, avenueM, checkTrees, planTrees } from './frametrees.ts';

function scene(set: string, osm: TreeInput['osm'] = []): TreeInput {
  const g = { x0: 0, z0: 0, res: 0.5, w: 400, h: 400 };
  const N = g.w * g.h;
  const cls = new Uint8Array(N).fill(F_OPEN);
  const height = new Float32Array(N).fill(0);
  for (let c = 0; c < N; c++) {
    const z = (Math.floor(c / g.w) + 0.5) * g.res;
    // footpath 96..100, carriageway 100..110, planter 110..115, carriageway 115..125, footpath 125..129
    if ((z >= 96 && z < 100) || (z >= 125 && z < 129)) cls[c] = F_WALK;
    else if ((z >= 100 && z < 110) || (z >= 115 && z < 125)) cls[c] = F_ROAD;
    else if (z >= 110 && z < 115) cls[c] = F_PLANTER;
    if (cls[c] === F_ROAD || cls[c] === F_WALK) height[c] = NaN;
  }
  const fieldOf = (fn: (c: number) => boolean) => {
    const d = distanceField(g, fn);
    for (let c = 0; c < N; c++) d[c] = Math.max(0, (d[c] as number) - 0.25);
    return d;
  };
  return {
    grid: g, cls, height, deck: new Uint8Array(N),
    carDist: fieldOf((c) => cls[c] === F_ROAD),
    walkDist: fieldOf((c) => cls[c] === F_ROAD || cls[c] === F_WALK),
    buildDist: new Float32Array(N).fill(1e9),
    deckDist: new Float32Array(N).fill(1e9),
    setAt: (_x, z) => (z < 80 ? set : 'commercial_midrise'),
    roadAt: () => 'primary',
    osm,
    own: [0, 0, 200, 200],
    seed: 5,
  };
}

describe('frame trees (P2-473)', () => {
  it('plants avenue rows on both sides and a median row on an arterial, nothing on the road or footpath', () => {
    const inp = scene('commercial_midrise');
    const { trees, stats } = planTrees(inp);
    const north = trees.filter((t) => t.by === 'avenue' && t.z < 96);
    const south = trees.filter((t) => t.by === 'avenue' && t.z > 129);
    expect(north.length).toBeGreaterThanOrEqual(8);
    expect(south.length).toBeGreaterThanOrEqual(8);
    expect(stats.median).toBeGreaterThanOrEqual(4);
    // no even ruled row: the spacings along the north row differ
    const xs = north.map((t) => t.x).sort((a, b) => a - b);
    const steps = xs.slice(1).map((x, i) => x - (xs[i] as number));
    expect(Math.max(...steps) - Math.min(...steps)).toBeGreaterThan(2);
    expect(Object.values(checkTrees(inp, trees)).every((v) => v === 0)).toBe(true);
  });
  it('fills a park and leaves the Ridge forest to its own pass', () => {
    const park = planTrees(scene('parks_and_gardens'));
    expect(park.stats.fill).toBeGreaterThan(20);
    const ridge = planTrees(scene('ridge_forest'));
    expect(ridge.trees.filter((t) => t.z < 80).length).toBe(0);
    expect(avenueM('ridge_forest', 'primary')).toBe(0);
  });
  it('moves an OSM tree off the footpath and keeps its species', () => {
    const inp = scene('commercial_midrise', [{ x: 50, z: 97.5, species: 'peepal' }]);
    const { trees, stats } = planTrees(inp);
    const t = trees.find((q) => q.by === 'osm');
    expect(t).toBeTruthy();
    expect(stats.osmMoved).toBe(1);
    expect(t?.s).toBe(2);
    expect(Object.values(checkTrees(inp, trees)).every((v) => v === 0)).toBe(true);
  });
});
