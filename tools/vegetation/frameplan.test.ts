// P2-472: the frame planting on a made-up grid: a round island ringed by road gets a hedge ring and beds, a planter
// median gets hedges and flowers, nothing stands on the road or the footpath, the airfield recipe plants only its islands.
import { describe, expect, it } from 'vitest';
import { distanceField } from '../plots/raster.ts';
import { BUSH_INDEX } from './model.ts';
import { F_OPEN, F_PLANTER, F_ROAD, F_WALK, type FrameInput, type Recipe, checkFrame, findIslands, planFrame } from './frameplan.ts';

function scene(recipe: Recipe): FrameInput {
  const g = { x0: 0, z0: 0, res: 0.5, w: 240, h: 240 };
  const N = g.w * g.h;
  const cls = new Uint8Array(N).fill(F_OPEN);
  const height = new Float32Array(N).fill(0);
  for (let c = 0; c < N; c++) {
    const x = ((c % g.w) + 0.5) * g.res;
    const z = (Math.floor(c / g.w) + 0.5) * g.res;
    const r = Math.hypot(x - 40, z - 40);
    // a roundabout: island r < 12, carriageway 12 to 20, footpath 20 to 22
    if (r >= 12 && r < 20) cls[c] = F_ROAD;
    else if (r >= 20 && r < 22) cls[c] = F_WALK;
    // a divided road along z = 100..114 with a 4 m planter median 105..109
    if (z >= 100 && z < 114 && r >= 22) cls[c] = z >= 105 && z < 109 ? F_PLANTER : F_ROAD;
    if (z >= 114 && z < 116 && r >= 22) cls[c] = F_WALK;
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
    recipeAt: () => recipe,
    lutyensAt: () => true,
    own: [0, 0, 120, 120],
    seed: 7,
  };
}

describe('frame planting (P2-472)', () => {
  it('finds the roundabout island', () => {
    const { islands } = findIslands(scene('full'));
    expect(islands.length).toBe(1);
    expect(islands[0]?.round).toBeGreaterThan(0.6);
  });
  it('plants the island, the median and the verges, never on the road or footpath', () => {
    const inp = scene('full');
    const plan = planFrame(inp);
    const island = plan.bushes.filter((b) => b.by === 'island');
    expect(island.some((b) => b.k === BUSH_INDEX.hedge)).toBe(true);
    expect(island.some((b) => b.k === BUSH_INDEX.marigold)).toBe(true);
    expect(plan.bushes.filter((b) => b.by === 'median').length).toBeGreaterThan(50);
    expect(plan.bushes.some((b) => b.by === 'verge')).toBe(true);
    expect(plan.planterLinePlanted / plan.planterLine).toBeGreaterThan(0.8);
    expect(Object.values(checkFrame(inp, plan.bushes)).every((v) => v === 0)).toBe(true);
  });
  it('plants only the traffic islands where the recipe is none (the airfield)', () => {
    const b = planFrame(scene('none')).bushes;
    expect(b.filter((p) => p.by !== 'island').length).toBe(0);
    expect(b.some((p) => p.by === 'island')).toBe(true);
  });
});
