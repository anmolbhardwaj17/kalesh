// Vegetation placement (P2-037): trees, bushes and hedges on a 1 m class grid of the baked city. Pure: the driver
// (build.mjs) rasterises the tiles and hands the fields in.
//
// Order (each later pass keeps its distance from what is already placed):
// 1. OSM trees (natural=tree nodes and tree_row ways): kept where they stand when the spot is free ground, else moved
//    to the nearest free cell within 3 m, else dropped.
// 2. Avenue rows: the band 1.0 to 2.4 m beyond the footpath or kerb (open ground or lawn), spaced by the area's
//    street tree level (model.ts AVENUE_M); a row on the other side of a road does not count against this side.
//    One species per 120 m stretch, the way avenues are planted.
// 3. Lawn rows: inside lawns of areas with high lawns, 2 to 3.2 m from the lawn edge, only where the edge runs along a
//    canal (Kartavya Path, India Gate); in those open precincts the avenue rows follow carriageways only.
// 4. Fill: free open ground and lawns by the area's density (gardens, compounds, verges); an open lawn precinct gets
//    only a few specimen trees near its lawn edges, the middle stays mown grass.
// 5. Bushes: planted medians (where the median is at least 1.5 m wide), garden bushes near walls in the compound
//    areas, trimmed hedges just inside the lawn edge where the area has high lawns, marigold beds in the hedge line.
// Never on a road, a footpath, a kerb, a building footprint or a landmark pad; trees keep clear of flyover decks and
// of the parked vehicles and walls of the plot pass. checkPlan proves it on the output.
import { AVENUE_M, OPEN_AVENUE_M, BUSH_INDEX, FILL_PER_M2, LAWN_PER_M2, SPECIES, SPECIES_INDEX, hash01, type Greenery } from './model.ts';

/** Classes of the vegetation grid (later ones win where triangles overlap). */
export const C_NONE = 0;
export const C_OPEN = 1;
export const C_GREEN = 2;
/** Landmark forecourts and pads: paved, no planting except an OSM tree. */
export const C_PAVED = 3;
export const C_WATER = 4;
export const C_WALK = 5;
export const C_MEDIAN = 6;
export const C_ROAD = 7;
export const C_BUILDING = 8;

export interface Grid {
  x0: number;
  z0: number;
  res: number;
  w: number;
  h: number;
}

export interface Area {
  g: Greenery;
  /** Keep the middle of big lawns open (ceremonial lawns). */
  open: boolean;
}

export interface PlanInput {
  grid: Grid;
  cls: Uint8Array;
  /** Ground height of open, green, paved and median cells (NaN elsewhere). */
  height: Float32Array;
  /** Distance (m) to footpath, kerb, median or carriageway cells. */
  roadDist: Float32Array;
  /** Distance (m) to carriageway cells only (medians are measured with it). */
  carDist: Float32Array;
  buildDist: Float32Array;
  /** Distance (m) inside a lawn to its edge (0 outside lawns). */
  lawnEdge: Float32Array;
  /** Distance (m) to a cell under a deck (flyover, viaduct, foot bridge). */
  overheadDist: Float32Array;
  /** Distance (m) to water (canals, ponds); optional. */
  waterDist?: Float32Array;
  /** 1 where a parked vehicle, a wall or a prop of the plot pass stands (dilated). */
  blocked: Uint8Array;
  /** The area index of a cell (into `areas`). */
  areaOf: (x: number, z: number) => number;
  areas: Area[];
  osm: { x: number; z: number; species: string | null }[];
  seed: number;
}

export interface Tree {
  s: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  h: number;
  r: number;
  by: 'osm' | 'avenue' | 'lawn' | 'fill';
  /** An OSM tree whose species the map names. */
  tagged?: boolean;
}
export interface Plant {
  k: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  h: number;
  by: 'median' | 'garden' | 'hedge' | 'bed';
}
export interface Plan {
  trees: Tree[];
  bushes: Plant[];
  stats: Record<string, number>;
}

/** Trunk clearances (m): from the footpath or kerb edge, from a building, from a deck edge beyond the crown. */
export const TRUNK_ROAD_M = 1.0;
export const TRUNK_BUILD_M = 1.6;

function cellOf(g: Grid, x: number, z: number): number {
  const i = Math.floor((x - g.x0) / g.res);
  const j = Math.floor((z - g.z0) / g.res);
  if (i < 0 || j < 0 || i >= g.w || j >= g.h) return -1;
  return j * g.w + i;
}

/** A spatial hash of placed points for distance checks. */
class Points {
  cells = new Map<number, number[]>();
  xs: number[] = [];
  zs: number[] = [];
  size: number;
  constructor(size: number) {
    this.size = size;
  }
  key(i: number, j: number) {
    return (i + 32768) * 65536 + (j + 32768);
  }
  add(x: number, z: number) {
    const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size));
    const n = this.xs.length;
    this.xs.push(x);
    this.zs.push(z);
    const l = this.cells.get(k);
    if (l) l.push(n);
    else this.cells.set(k, [n]);
  }
  /** Indices of points within r of (x, z) (r at most the cell size). */
  near(x: number, z: number, r: number): number[] {
    const out: number[] = [];
    const i0 = Math.floor((x - r) / this.size);
    const i1 = Math.floor((x + r) / this.size);
    const j0 = Math.floor((z - r) / this.size);
    const j1 = Math.floor((z + r) / this.size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.cells.get(this.key(i, j));
      if (!l) continue;
      for (const n of l) if (((this.xs[n] as number) - x) ** 2 + ((this.zs[n] as number) - z) ** 2 < r * r) out.push(n);
    }
    return out;
  }
}

/** True when a trunk may stand at cell c (free ground; `paved` lets an OSM tree stand on a forecourt). */
export function trunkOk(inp: PlanInput, c: number, paved = false): boolean {
  if (c < 0) return false;
  const k = inp.cls[c];
  if (k !== C_OPEN && k !== C_GREEN && !(paved && k === C_PAVED)) return false;
  if (inp.blocked[c]) return false;
  if (!Number.isFinite(inp.height[c])) return false;
  return (inp.roadDist[c] as number) >= TRUNK_ROAD_M && (inp.buildDist[c] as number) >= TRUNK_BUILD_M;
}

/** A bush may stand on free ground or a planted median, never on a road, footpath or building. */
export function bushOk(inp: PlanInput, c: number): boolean {
  if (c < 0 || inp.blocked[c] || !Number.isFinite(inp.height[c])) return false;
  const k = inp.cls[c];
  if (k === C_MEDIAN) return (inp.carDist[c] as number) >= 0.5;
  return (k === C_OPEN || k === C_GREEN) && (inp.roadDist[c] as number) >= 0.5 && (inp.buildDist[c] as number) >= 0.6;
}

export function makePlan(inp: PlanInput): Plan {
  const g = inp.grid;
  const N = g.w * g.h;
  const trees: Tree[] = [];
  const bushes: Plant[] = [];
  const stats: Record<string, number> = { osm: 0, osmMoved: 0, osmDropped: 0, avenue: 0, lawn: 0, fill: 0, median: 0, garden: 0, hedge: 0, bed: 0 };
  const pts = new Points(16);
  const at = (c: number): [number, number] => [g.x0 + ((c % g.w) + 0.5) * g.res, g.z0 + (Math.floor(c / g.w) + 0.5) * g.res];
  const yawOf = (x: number, z: number) => hash01(Math.round(x * 10), Math.round(z * 10), inp.seed + 7) * Math.PI * 2;

  // the species of a spot: the area's list (first named most common), one draw per 120 m stretch for rows
  const pickSpecies = (area: Area, x: number, z: number, stretch: boolean): number => {
    const list = area.g.species;
    const u = stretch ? hash01(Math.floor(x / 120), Math.floor(z / 120), inp.seed + 11) : hash01(Math.round(x), Math.round(z), inp.seed + 13);
    // weights 3, 2, 1, 1...
    const w = list.map((_, i) => (i === 0 ? 3 : i === 1 ? 2 : 1));
    let t = u * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) {
      t -= w[i] as number;
      if (t <= 0) return SPECIES_INDEX[list[i] as string] ?? 0;
    }
    return SPECIES_INDEX[list[0] as string] ?? 0;
  };
  // a tree of species s at cell c: height and crown from its ranges, the crown fitted to the room there
  const place = (s: number, c: number, x: number, z: number, by: Tree['by']): Tree | null => {
    const sp = SPECIES[s] as (typeof SPECIES)[number];
    const u = hash01(Math.round(x * 7), Math.round(z * 7), inp.seed + 3);
    let h = sp.h[0] + (sp.h[1] - sp.h[0]) * u;
    let r = sp.crown[0] + (sp.crown[1] - sp.crown[0]) * hash01(Math.round(x * 5), Math.round(z * 5), inp.seed + 5);
    // the crown may reach a little over a roof edge, never far into a building, and stays clear of a deck
    const room = Math.min(inp.buildDist[c] as number + 1.5, (inp.overheadDist[c] as number) - 1.0);
    if (room < r) {
      const k = room / r;
      if (k < 0.55) return null;
      r *= k;
      h *= Math.max(0.7, k);
    }
    return { s, x, z, y: inp.height[c] as number, yaw: yawOf(x, z), h, r, by };
  };
  const clearOf = (x: number, z: number, d: number, sameSideOnly: boolean): boolean => {
    for (const n of pts.near(x, z, d)) {
      const px = pts.xs[n] as number;
      const pz = pts.zs[n] as number;
      const dd = Math.hypot(px - x, pz - z);
      if (dd < 4.5) return false;
      if (!sameSideOnly) return false;
      // a tree across a road (the middle point lies on the road or footpath) does not count against this side
      const m = cellOf(g, (px + x) / 2, (pz + z) / 2);
      const k = m < 0 ? C_NONE : inp.cls[m];
      if (k !== C_ROAD && k !== C_WALK && k !== C_MEDIAN) return false;
    }
    return true;
  };
  const addTree = (t: Tree | null): boolean => {
    if (!t) return false;
    trees.push(t);
    pts.add(t.x, t.z);
    stats[t.by] = (stats[t.by] ?? 0) + 1;
    return true;
  };

  // 1. OSM trees
  for (const o of inp.osm) {
    let c = cellOf(g, o.x, o.z);
    let x = o.x;
    let z = o.z;
    if (!trunkOk(inp, c, true)) {
      let best = -1;
      let bd = Infinity;
      for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
        const q = cellOf(g, o.x + di, o.z + dj);
        if (q >= 0 && trunkOk(inp, q, true) && di * di + dj * dj < bd) {
          bd = di * di + dj * dj;
          best = q;
        }
      }
      if (best < 0) {
        stats.osmDropped = (stats.osmDropped ?? 0) + 1;
        const k0 = c < 0 ? -1 : inp.cls[c];
        const why = c < 0 ? 'out' : inp.blocked[c] ? 'blocked' : k0 !== C_OPEN && k0 !== C_GREEN && k0 !== C_PAVED ? `cls${k0}` : (inp.roadDist[c] as number) < TRUNK_ROAD_M ? 'road' : 'build';
        stats[`drop_${why}`] = (stats[`drop_${why}`] ?? 0) + 1;
        continue;
      }
      c = best;
      [x, z] = at(c);
      stats.osmMoved = (stats.osmMoved ?? 0) + 1;
    }
    if (!clearOf(x, z, 4.5, false)) continue;
    const area = inp.areas[inp.areaOf(x, z)] as Area;
    // OSM is a first reference (core rule): in an open lawn precinct its grid of trees across the middle of the lawns
    // would read as a forest (verifier P2-037); keep the rows that frame a lawn (by water, a carriageway or the edge)
    if (area.open && inp.cls[c] === C_GREEN) {
      const w = inp.waterDist ? (inp.waterDist[c] as number) : Infinity;
      if (w > 8 && (inp.carDist[c] as number) > 10 && (inp.lawnEdge[c] as number) > 2.5) {
        stats.osmOpenLawn = (stats.osmOpenLawn ?? 0) + 1;
        continue;
      }
    }
    const tagged = !!o.species && o.species in SPECIES_INDEX;
    const s = tagged ? (SPECIES_INDEX[o.species as string] as number) : pickSpecies(area, x, z, true);
    const tree = place(s, c, x, z, 'osm');
    // a tree the map names by species is a real tree: the zone-fit check does not hold it to the zone's planting (P2-121)
    if (tree && tagged) tree.tagged = true;
    addTree(tree);
  }

  // candidates of a pass, in a fixed random order
  const ordered = (ok: (c: number) => boolean, p: (c: number) => number, salt: number): number[] => {
    const list: number[] = [];
    const key: number[] = [];
    for (let c = 0; c < N; c++) {
      if (!ok(c)) continue;
      const u = hash01(c % g.w, Math.floor(c / g.w), inp.seed + salt);
      if (u >= p(c)) continue;
      list.push(c);
      key.push(u);
    }
    const idx = list.map((_, i) => i);
    idx.sort((a, b) => (key[a] as number) - (key[b] as number));
    return idx.map((i) => list[i] as number);
  };
  const areaCache = new Int16Array(Math.ceil(g.w / 10) * Math.ceil(g.h / 10)).fill(-1);
  const areaAt = (c: number): Area => {
    const i = Math.floor((c % g.w) / 10);
    const j = Math.floor(Math.floor(c / g.w) / 10);
    const k = j * Math.ceil(g.w / 10) + i;
    if (areaCache[k] === -1) {
      const [x, z] = at(c);
      areaCache[k] = inp.areaOf(x, z);
    }
    return inp.areas[areaCache[k] as number] as Area;
  };

  // 2. avenue rows (OPEN_AVENUE_M: the band of distance from a carriageway the rows of an open precinct stand in)
  for (const c of ordered((c) => {
    const k = inp.cls[c];
    const rd = inp.roadDist[c] as number;
    if (!(k === C_OPEN || k === C_GREEN) || rd < TRUNK_ROAD_M || !trunkOk(inp, c)) return false;
    if (rd <= 2.4) return true;
    // open precincts: the rows stand back behind the lawn strip (below)
    const cd = inp.carDist[c] as number;
    return cd >= OPEN_AVENUE_M[0] && cd <= OPEN_AVENUE_M[1] && areaAt(c).g.lawns >= 5;
  }, (c) => {
    const a = areaAt(c);
    if (!AVENUE_M[a.g.street_trees]) return 0;
    // open lawn precincts (Kartavya Path, India Gate, Central Park): rows along the carriageways only, never along
    // every walk that crosses the lawns; where the lawns are very high (the ceremonial avenue, the ridge parks) set back
    // behind a strip of lawn so the axis keeps its open sky (sheet india_gate_kartavya_path C1 to C8; P2-021 verifier)
    const cd = inp.carDist[c] as number;
    if (a.g.lawns >= 5) return cd >= OPEN_AVENUE_M[0] && cd <= OPEN_AVENUE_M[1] ? 1 : 0;
    return a.open && cd > 9 ? 0 : 1;
  }, 21)) {
    const area = areaAt(c);
    const d = AVENUE_M[area.g.street_trees] as number;
    const [x, z] = at(c);
    if (!clearOf(x, z, d, true)) continue;
    addTree(place(pickSpecies(area, x, z, true), c, x, z, 'avenue'));
  }

  // 3. lawn rows (areas with high lawns)
  for (const c of ordered((c) => {
    const e = inp.lawnEdge[c] as number;
    return inp.cls[c] === C_GREEN && e >= 2.0 && e <= 3.2 && trunkOk(inp, c);
  }, (c) => {
    if (areaAt(c).g.lawns < 4) return 0;
    // a row along a canal frames the lawn (the carriageways have the avenue rows); the lawn's other edges stay open
    const w = inp.waterDist ? (inp.waterDist[c] as number) : Infinity;
    return w <= 6 ? 1 : 0;
  }, 23)) {
    const area = areaAt(c);
    const [x, z] = at(c);
    if (!clearOf(x, z, 10, true)) continue;
    addTree(place(pickSpecies(area, x, z, true), c, x, z, 'lawn'));
  }

  // 4. fill
  for (const c of ordered((c) => {
    const k = inp.cls[c];
    return (k === C_OPEN || k === C_GREEN) && (inp.roadDist[c] as number) >= 2.5 && (inp.buildDist[c] as number) >= 2.5 && trunkOk(inp, c);
  }, (c) => {
    const a = areaAt(c);
    if (inp.cls[c] === C_GREEN) {
      const p = Math.max(LAWN_PER_M2[a.g.lawns] as number, FILL_PER_M2[a.g.street_trees] as number);
      // open lawn precincts are mown grass: only a few specimen trees near the lawn edge, the middle stays open
      // (India Gate, Kartavya Path, Central Park; verifier P2-037: 60 to 70 percent canopy read as a forest)
      return a.open ? ((inp.lawnEdge[c] as number) > 12 ? 0 : 1 / 9000) : p;
    }
    return (FILL_PER_M2[a.g.street_trees] as number) * (a.open ? 0.3 : 1);
  }, 25)) {
    const area = areaAt(c);
    const [x, z] = at(c);
    if (!clearOf(x, z, 7, false)) continue;
    addTree(place(pickSpecies(area, x, z, false), c, x, z, 'fill'));
  }

  // 5. bushes
  const bpts = new Points(8);
  const addBush = (k: number, c: number, x: number, z: number, yaw: number, h: number, by: Plant['by'], d: number): boolean => {
    for (const n of bpts.near(x, z, d)) if (n >= 0) return false;
    // no bush right at a trunk
    if (pts.near(x, z, 1.2).length) return false;
    bushes.push({ k, x, z, y: inp.height[c] as number, yaw, h, by });
    bpts.add(x, z);
    stats[by] = (stats[by] ?? 0) + 1;
    return true;
  };
  // planted medians: oleander and bougainvillea by stretch (not in the old city, where medians are bare)
  for (const c of ordered((c) => inp.cls[c] === C_MEDIAN && bushOk(inp, c), (c) => (areaAt(c).g.street_trees >= 3 ? 1 : 0), 31)) {
    const [x, z] = at(c);
    const k = hash01(Math.floor(x / 150), Math.floor(z / 150), inp.seed + 33) < 0.6 ? BUSH_INDEX.oleander : BUSH_INDEX.bougainvillea;
    // planted by people, grown by nature (OWNER_EYE): never a row at one spacing (P2-159, the walk shots' pattern check
    // found rows of 9 to 15 median bushes at 3.4 and 5.7 m on Netaji Subhash Marg): a gap now and then, a spacing of
    // 2.6 to 5.5 m each, and bare stretches of soil 7 m long here and there (packing alone settles at one spacing)
    if (hash01(Math.floor(x / 7), Math.floor(z / 7), inp.seed + 5) < 0.3) continue;
    addBush(k as number, c, x, z, yawOf(x, z), 1.3 + hash01(c, 1, inp.seed) * 0.6, 'median', 2.6 + hash01(c, 9, inp.seed + 5) * 2.9);
  }
  // hedges just inside the lawn edge, yawed along the edge (the gradient of the edge distance)
  const edgeYaw = (c: number): number => {
    const i = c % g.w;
    const j = Math.floor(c / g.w);
    const e = (di: number, dj: number) => {
      const q = (j + dj) * g.w + (i + di);
      return i + di >= 0 && i + di < g.w && j + dj >= 0 && j + dj < g.h ? (inp.lawnEdge[q] as number) : 0;
    };
    const gx = e(1, 0) - e(-1, 0);
    const gz = e(0, 1) - e(0, -1);
    // along the edge: perpendicular to the gradient
    return Math.atan2(gz, -gx);
  };
  for (const c of ordered((c) => {
    const e = inp.lawnEdge[c] as number;
    return inp.cls[c] === C_GREEN && e >= 0.9 && e <= 1.6 && bushOk(inp, c);
  }, (c) => (areaAt(c).g.lawns >= 4 ? 1 : 0), 35)) {
    const [x, z] = at(c);
    addBush(BUSH_INDEX.hedge as number, c, x, z, edgeYaw(c), 0.72, 'hedge', 0.95);
  }
  // marigold beds: a band 2 m inside the hedge of the ceremonial lawns, in short beds
  for (const c of ordered((c) => {
    const e = inp.lawnEdge[c] as number;
    return inp.cls[c] === C_GREEN && e >= 1.8 && e <= 2.6 && bushOk(inp, c);
  }, (c) => {
    const a = areaAt(c);
    if (!a.open || a.g.lawns < 5) return 0;
    const [x, z] = at(c);
    return hash01(Math.floor(x / 40), Math.floor(z / 40), inp.seed + 37) < 0.15 ? 1 : 0;
  }, 39)) {
    const [x, z] = at(c);
    addBush(BUSH_INDEX.marigold as number, c, x, z, edgeYaw(c), 0.42, 'bed', 1.0);
  }
  // garden bushes near walls and buildings in the compound areas
  for (const c of ordered((c) => {
    const k = inp.cls[c];
    const b = inp.buildDist[c] as number;
    return (k === C_OPEN || k === C_GREEN) && b >= 0.8 && b <= 4 && (inp.roadDist[c] as number) >= 1.2 && bushOk(inp, c);
  }, (c) => {
    const a = areaAt(c);
    return a.g.street_trees >= 4 || a.g.planters >= 3 ? 1 / 30 : a.g.planters >= 2 ? 1 / 160 : 0;
  }, 41)) {
    const [x, z] = at(c);
    const u = hash01(Math.round(x), Math.round(z), inp.seed + 43);
    const k = u < 0.4 ? BUSH_INDEX.bougainvillea : u < 0.7 ? BUSH_INDEX.hibiscus : u < 0.9 ? BUSH_INDEX.oleander : BUSH_INDEX.karonda;
    addBush(k as number, c, x, z, yawOf(x, z), 1.0 + hash01(c, 3, inp.seed) * 0.9, 'garden', 2.4);
  }
  return { trees, bushes, stats };
}

/**
 * The placement check (acceptance P2-037 #3): every trunk on free ground (open, lawn, or a forecourt for an OSM
 * tree) at least TRUNK_ROAD_M from the footpath or kerb and TRUNK_BUILD_M from a building, never on a parked
 * vehicle or wall; every bush on free ground or a planted median, never on a road, footpath or building.
 * Returns counts of violations (all zero when the plan is good).
 */
export function checkPlan(inp: PlanInput, plan: Plan): Record<string, number> {
  const out = { treeOnRoad: 0, treeOnWalk: 0, treeInBuilding: 0, treeNearRoad: 0, treeNearBuilding: 0, treeBlocked: 0, treeUnderDeck: 0, bushOnRoad: 0, bushOnWalk: 0, bushInBuilding: 0 };
  for (const t of plan.trees) {
    const c = cellOf(inp.grid, t.x, t.z);
    const k = c < 0 ? C_NONE : inp.cls[c];
    if (k === C_ROAD || k === C_MEDIAN) out.treeOnRoad++;
    else if (k === C_WALK) out.treeOnWalk++;
    else if (k === C_BUILDING || k === C_NONE || k === C_WATER) out.treeInBuilding++;
    else if (k === C_PAVED && t.by !== 'osm') out.treeInBuilding++;
    if (c >= 0 && (inp.roadDist[c] as number) < TRUNK_ROAD_M - 1e-6) out.treeNearRoad++;
    if (c >= 0 && (inp.buildDist[c] as number) < TRUNK_BUILD_M - 1e-6) out.treeNearBuilding++;
    if (c >= 0 && inp.blocked[c]) out.treeBlocked++;
    if (c >= 0 && (inp.overheadDist[c] as number) < t.r + 0.5) out.treeUnderDeck++;
  }
  for (const b of plan.bushes) {
    const c = cellOf(inp.grid, b.x, b.z);
    const k = c < 0 ? C_NONE : inp.cls[c];
    if (k === C_ROAD) out.bushOnRoad++;
    else if (k === C_WALK) out.bushOnWalk++;
    else if (k === C_BUILDING || k === C_NONE || k === C_WATER || k === C_PAVED) out.bushInBuilding++;
    else if (k === C_MEDIAN && (inp.carDist[c] as number) < 0.5) out.bushOnRoad++;
  }
  return out;
}
