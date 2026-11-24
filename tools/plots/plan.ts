// The plot edge plan (P2-038): what stands on the open ground between the kerb and the buildings. From the class
// raster, the distance fields and the boundary runs of the open ground (raster.ts, edges.ts), the area rules
// (harness/data/plot_edges.json) and the OSM features, in this order, each item taking its ground so later ones never
// overlap it: place_pieces.ts (OSM car parks, OSM walls and gates, stands, roadworks, construction sites, petrol pumps),
// place_edges.ts (parking rows along the road edges, compound walls with gates and guard huts, lawn edges),
// place_dress.ts (an area's benches, water edge coping and vendor carts, P2-021),
// place_finish.ts (gates checked, the exit pass, CP back faces, two-wheeler rows, frontage coverage). The working state
// is ctx.ts, the types and rules model.ts, the checks check.ts (checkPlan: every count but scrap stays zero). Seeded:
// the same input gives the same plan. Pure: no files.
// Before all of them place_rows.ts lays the pinned rows of the area studies (P2-161: a blueprint's parking pattern);
// then place_pieces.ts placeStrips the raised walks along the fronts (CP strips, the Chowk's shop-front walk, P2-310);
// after them place_recipes.ts dresses the walks with library props by recipe and writes the life points (P2-013).
import { checkPlan } from './check.ts';
import { makeCtx } from './ctx.ts';
import type { Plan, PlanInput } from './model.ts';
import { placeDress } from './place_dress.ts';
import { placeEdges } from './place_edges.ts';
import { placeFinish } from './place_finish.ts';
import { placePieces, placeStrips } from './place_pieces.ts';
import { placeRecipes } from './place_recipes.ts';
import { placePinnedWalls, placeRows } from './place_rows.ts';

export * from './model.ts';
export * from './check.ts';

export function makePlan(inp: PlanInput): Plan {
  const c = makeCtx(inp);
  placePinnedWalls(c);
  placeRows(c);
  // the raised walks along the fronts (where place_pieces.ts began with them): what comes after stands on them or off
  // them, never across their step
  placeStrips(c);
  placePieces(c);
  placeEdges(c);
  placeDress(c);
  placeFinish(c);
  placeRecipes(c);
  c.plan.checks = checkPlan(inp, c.plan);
  return c.plan;
}
