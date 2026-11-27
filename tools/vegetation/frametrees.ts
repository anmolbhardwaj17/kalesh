// Trees of the frame tiles (P2-473, RP-96 step 6: the owner's bar "trees in every area"). Pure: tools/vegetation/frame.mjs
// rasterises one frame tile with a margin into the 0.5 m class grid of frameplan.ts and hands the fields in; this places
// the trees and proves the placement on the grid. Crown builds and forms are the pilot's (P2-436, model.ts SPECIES).
//
// Order (each later pass keeps its distance from what is already placed):
// 1. OSM trees (natural=tree nodes and tree_row ways of data/frame/osm/frame.osm.pbf, carried through the layout warp):
//    kept where they stand on free ground, else moved to the nearest free cell within 3 m, else dropped.
// 2. Avenue rows: the trunk band 1.0 to 2.6 m beyond the footpath or kerb (or the carriageway where there is none), at
//    a spacing by the zone set and the road class (`avenueM`), uneven (0.8 to 1.3 times) with a gap now and then; a
//    tree across the road does not count against this side. One species per 120 m stretch, from the set's list.
// 3. Median rows: the middle of planter medians 3.2 m wide or more on arterial roads and the Lutyens sets.
// 4. Fill: parks and gardens, ruins parks, the Lutyens bungalow compounds and open ground, by density per m2.
// The Ridge and Sanjay Van (set ridge_forest) are left to P2-557 (their own forest pass); the airfield gets none.
// Never on a road, footpath, kerb or paved median, never in a building or water, never with its crown under a deck.
import { SPECIES, SPECIES_INDEX, hash01 } from './model.ts';
import { F_GREEN, F_MEDIAN, F_NONE, F_OPEN, F_PLANTER, F_ROAD, F_WALK, type FGrid } from './frameplan.ts';

export interface TreeInput {
  grid: FGrid;
  cls: Uint8Array;
  height: Float32Array;
  deck: Uint8Array;
  carDist: Float32Array;
  walkDist: Float32Array;
  buildDist: Float32Array;
  deckDist: Float32Array;
  /** The zone set at a world point ('' outside the zone map); 'none' for the no-planting zones (the airfield). */
  setAt: (x: number, z: number) => string;
  /** The road class of the nearest centre line within 40 m, or null. */
  roadAt: (x: number, z: number) => string | null;
  osm: { x: number; z: number; species: string | null }[];
  own: [number, number, number, number];
  seed: number;
}

export interface FTree {
  s: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  h: number;
  r: number;
  by: 'osm' | 'avenue' | 'median' | 'fill';
}

/** Trunk clearances (m): from the footpath, kerb or carriageway edge; from a building or wall. */
export const TRUNK_WALK_M = 1.0;
export const TRUNK_BUILD_M = 1.6;
/** The trunk band of an avenue row beyond the footpath or kerb (m). */
export const AVENUE_BAND: [number, number] = [1.0, 2.6];

const LUTYENS = new Set(['ceremonial_avenue', 'princely_houses', 'lutyens_government', 'central_vista_offices', 'lutyens_bungalow']);
const MARKET = new Set(['old_city_bazaar', 'old_city_lanes', 'basti', 'urban_village', 'government_colony_market', 'hotel_strip']);
const SPARSE = new Set(['riverside', 'rail_land']);
const ARTERIAL = new Set(['motorway', 'trunk', 'primary', 'secondary']);
/** Left to P2-557 (the Ridge and Sanjay Van forest) and the airfield. */
export const SKIP_SETS = new Set(['ridge_forest', 'none']);

/** The species of a zone set, most common first (the area sheets' "Trees and planting"; November: no flowers). */
export function speciesOfSet(set: string, road: string | null): string[] {
  if (LUTYENS.has(set)) return ['jamun', 'neem', 'arjun', 'peepal'];
  if (set === 'parks_and_gardens') return ['neem', 'peepal', 'jamun', 'rain_tree', 'ashoka', 'gulmohar', 'amaltas'];
  if (set === 'ruins_park') return ['neem', 'peepal', 'babul', 'jamun', 'ashoka'];
  if (SPARSE.has(set) || set === 'open_ground') return ['babul', 'neem', 'babul', 'peepal'];
  if (MARKET.has(set)) return ['neem', 'peepal', 'ashoka'];
  if (road && ARTERIAL.has(road)) return ['neem', 'peepal', 'jamun', 'arjun', 'gulmohar'];
  return ['neem', 'jamun', 'gulmohar', 'peepal', 'amaltas', 'ashoka'];
}

/** Avenue spacing (m) along a road edge by zone set and road class; 0 = no row. */
export function avenueM(set: string, road: string | null): number {
  if (SKIP_SETS.has(set)) return 0;
  if (LUTYENS.has(set)) return 11;
  if (set === 'parks_and_gardens' || set === 'ruins_park') return 13;
  if (SPARSE.has(set)) return road && ARTERIAL.has(road) ? 22 : 34;
  if (MARKET.has(set)) return road && ARTERIAL.has(road) ? 30 : 46;
  if (road === 'motorway' || road === 'trunk' || road === 'primary') return 13;
  if (road === 'secondary') return 15;
  if (road === 'tertiary') return 19;
  return road ? 27 : 34;
}

/** Fill trees per m2 of free ground by zone set (parks and compounds; plots of the other sets come with P2-475). */
export function fillPerM2(set: string): number {
  if (set === 'parks_and_gardens') return 1 / 230;
  if (set === 'ruins_park') return 1 / 420;
  if (set === 'lutyens_bungalow' || set === 'princely_houses') return 1 / 700;
  if (set === 'ceremonial_avenue') return 0;
  if (LUTYENS.has(set)) return 1 / 1600;
  if (set === 'open_ground' || SPARSE.has(set)) return 1 / 1800;
  if (set === 'hospital_campus' || set === 'institutional_offices' || set === 'government_quarters' || set === 'walled_compounds') return 1 / 3500;
  return 0;
}

/** True where a trunk may stand: open ground, a lawn or a wide planter's middle; clear of walks, buildings and decks. */
export function trunkOk(inp: TreeInput, c: number): boolean {
  if (c < 0) return false;
  const k = inp.cls[c];
  if (inp.deck[c] || !Number.isFinite(inp.height[c] as number)) return false;
  if (k === F_PLANTER) return (inp.carDist[c] as number) >= 1.2 && (inp.buildDist[c] as number) >= TRUNK_BUILD_M;
  if (k !== F_OPEN && k !== F_GREEN) return false;
  return (inp.walkDist[c] as number) >= TRUNK_WALK_M && (inp.buildDist[c] as number) >= TRUNK_BUILD_M;
}

class Points {
  cells = new Map<number, number[]>();
  xs: number[] = [];
  zs: number[] = [];
  size: number;
  constructor(size: number) {
    this.size = size;
  }
  key(i: number, j: number) {
    return (i + 40000) * 80000 + (j + 40000);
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
  near(x: number, z: number, r: number): number[] {
    const out: number[] = [];
    const i0 = Math.floor((x - r) / this.size);
    const i1 = Math.floor((x + r) / this.size);
    const j0 = Math.floor((z - r) / this.size);
    const j1 = Math.floor((z + r) / this.size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      for (const n of this.cells.get(this.key(i, j)) ?? []) if (((this.xs[n] as number) - x) ** 2 + ((this.zs[n] as number) - z) ** 2 < r * r) out.push(n);
    }
    return out;
  }
}

export function planTrees(inp: TreeInput): { trees: FTree[]; stats: Record<string, number> } {
  const g = inp.grid;
  const trees: FTree[] = [];
  const stats: Record<string, number> = { osm: 0, osmMoved: 0, osmDropped: 0, avenue: 0, median: 0, fill: 0, cutByRoom: 0 };
  const pts = new Points(16);
  const [ox0, oz0, ox1, oz1] = inp.own;
  const own = (x: number, z: number) => x >= ox0 && z >= oz0 && x < ox1 && z < oz1;
  const cx = (c: number) => g.x0 + ((c % g.w) + 0.5) * g.res;
  const cz = (c: number) => g.z0 + (Math.floor(c / g.w) + 0.5) * g.res;
  const cellOf = (x: number, z: number) => {
    const i = Math.floor((x - g.x0) / g.res);
    const j = Math.floor((z - g.z0) / g.res);
    return i < 0 || j < 0 || i >= g.w || j >= g.h ? -1 : j * g.w + i;
  };
  // the zone set and road class per 10 m block of the grid
  const B = Math.round(10 / g.res);
  const bw = Math.ceil(g.w / B);
  const setCache = new Map<number, string>();
  const roadCache = new Map<number, string | null>();
  const blk = (c: number) => Math.floor(Math.floor(c / g.w) / B) * bw + Math.floor((c % g.w) / B);
  const setOf = (c: number): string => {
    const b = blk(c);
    let s = setCache.get(b);
    if (s === undefined) { s = inp.setAt(cx(c), cz(c)); setCache.set(b, s); }
    return s;
  };
  const roadOf = (c: number): string | null => {
    const b = blk(c);
    if (!roadCache.has(b)) roadCache.set(b, inp.roadAt(cx(c), cz(c)));
    return roadCache.get(b) as string | null;
  };
  const pick = (list: string[], x: number, z: number, stretch: boolean): number => {
    const u = stretch ? hash01(Math.floor(x / 120), Math.floor(z / 120), inp.seed + 11) : hash01(Math.round(x), Math.round(z), inp.seed + 13);
    const w = list.map((_, i) => (i === 0 ? 3 : i === 1 ? 2 : 1));
    let t = u * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) {
      t -= w[i] as number;
      if (t <= 0) return SPECIES_INDEX[list[i] as string] ?? 0;
    }
    return SPECIES_INDEX[list[0] as string] ?? 0;
  };
  const place = (s: number, c: number, x: number, z: number, by: FTree['by']): FTree | null => {
    const sp = SPECIES[s] as (typeof SPECIES)[number];
    let h = sp.h[0] + (sp.h[1] - sp.h[0]) * hash01(Math.round(x * 7), Math.round(z * 7), inp.seed + 3);
    let r = sp.crown[0] + (sp.crown[1] - sp.crown[0]) * hash01(Math.round(x * 5), Math.round(z * 5), inp.seed + 5);
    // the crown may reach a little over a wall, never far into a building, and stays clear of a deck
    const room = Math.min((inp.buildDist[c] as number) + 1.5, (inp.deckDist[c] as number) - 1.0);
    if (room < r) {
      const k = room / r;
      if (k < 0.55) { stats.cutByRoom = (stats.cutByRoom ?? 0) + 1; return null; }
      r *= k;
      h *= Math.max(0.7, k);
    }
    return { s, x, z, y: inp.height[c] as number, yaw: hash01(Math.round(x * 10), Math.round(z * 10), inp.seed + 7) * Math.PI * 2, h, r, by };
  };
  const clearOf = (x: number, z: number, d: number, sameSideOnly: boolean): boolean => {
    for (const n of pts.near(x, z, Math.max(d, 4.5))) {
      const px = pts.xs[n] as number;
      const pz = pts.zs[n] as number;
      if (Math.hypot(px - x, pz - z) < 4.5 || !sameSideOnly) return false;
      // a tree across a road (the middle point on the road, footpath or median) does not count against this side
      const m = cellOf((px + x) / 2, (pz + z) / 2);
      const k = m < 0 ? F_NONE : inp.cls[m];
      if (k !== F_ROAD && k !== F_WALK && k !== F_MEDIAN && k !== F_PLANTER) return false;
    }
    return true;
  };
  const add = (t: FTree | null) => {
    if (!t) return false;
    trees.push(t);
    pts.add(t.x, t.z);
    stats[t.by] = (stats[t.by] ?? 0) + 1;
    return true;
  };

  // 1. OSM trees (a real tree; the ridge forest's own pass and the airfield aside)
  for (const o of inp.osm) {
    if (!own(o.x, o.z)) continue;
    let c = cellOf(o.x, o.z);
    let x = o.x;
    let z = o.z;
    if (c < 0 || setOf(c) === 'none') continue;
    if (!trunkOk(inp, c)) {
      let best = -1;
      let bd = Infinity;
      const R = Math.round(3 / g.res);
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
        const q = cellOf(o.x + di * g.res, o.z + dj * g.res);
        if (q >= 0 && di * di + dj * dj < bd && trunkOk(inp, q)) { bd = di * di + dj * dj; best = q; }
      }
      if (best < 0) { stats.osmDropped = (stats.osmDropped ?? 0) + 1; continue; }
      c = best;
      x = cx(c);
      z = cz(c);
      stats.osmMoved = (stats.osmMoved ?? 0) + 1;
    }
    if (!clearOf(x, z, 4.5, false)) continue;
    const s = o.species && o.species in SPECIES_INDEX ? (SPECIES_INDEX[o.species] as number) : pick(speciesOfSet(setOf(c), roadOf(c)), x, z, true);
    add(place(s, c, x, z, 'osm'));
  }

  // candidates of a pass in a fixed hashed order (no scan lines)
  const ordered = (ok: (c: number) => boolean, salt: number): number[] => {
    const list: number[] = [];
    const key: number[] = [];
    const i0 = Math.max(0, Math.floor((ox0 - g.x0) / g.res));
    const i1 = Math.min(g.w, Math.ceil((ox1 - g.x0) / g.res));
    const j0 = Math.max(0, Math.floor((oz0 - g.z0) / g.res));
    const j1 = Math.min(g.h, Math.ceil((oz1 - g.z0) / g.res));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const c = j * g.w + i;
      if (!ok(c) || !own(cx(c), cz(c))) continue;
      key.push(hash01(i + Math.floor(g.x0 / g.res), j + Math.floor(g.z0 / g.res), inp.seed + salt));
      list.push(c);
    }
    const idx = list.map((_, q) => q).sort((a, b) => (key[a] as number) - (key[b] as number));
    return idx.map((q) => list[q] as number);
  };

  // 2. avenue rows
  for (const c of ordered((c) => {
    const k = inp.cls[c];
    const wd = inp.walkDist[c] as number;
    return (k === F_OPEN || k === F_GREEN) && wd >= AVENUE_BAND[0] && wd <= AVENUE_BAND[1] && (inp.carDist[c] as number) <= 16 && trunkOk(inp, c);
  }, 21)) {
    const set = setOf(c);
    const road = roadOf(c);
    const base = avenueM(set, road);
    if (!base) continue;
    const x = cx(c);
    const z = cz(c);
    // a gap now and then (a dead tree, a gate, a bus stop): about one spot in eight left open, over 10 m stretches
    if (hash01(Math.floor(x / 10), Math.floor(z / 10), inp.seed + 31) < 0.12) continue;
    const d = base * (0.8 + hash01(c, 2, inp.seed + 17) * 0.5);
    if (!clearOf(x, z, d, true)) continue;
    add(place(pick(speciesOfSet(set, road), x, z, true), c, x, z, 'avenue'));
  }

  // 3. median rows: the middle of wide planters on arterial roads and the Lutyens sets
  for (const c of ordered((c) => inp.cls[c] === F_PLANTER && (inp.carDist[c] as number) >= 1.6 && trunkOk(inp, c), 23)) {
    const set = setOf(c);
    if (SKIP_SETS.has(set)) continue;
    const road = roadOf(c);
    if (!LUTYENS.has(set) && !(road && ARTERIAL.has(road))) continue;
    const x = cx(c);
    const z = cz(c);
    if (hash01(Math.floor(x / 12), Math.floor(z / 12), inp.seed + 33) < 0.18) continue;
    if (!clearOf(x, z, 14 + hash01(c, 2, inp.seed + 19) * 8, false)) continue;
    add(place(pick(LUTYENS.has(set) ? ['neem', 'jamun', 'ashoka'] : ['neem', 'peepal', 'ashoka', 'arjun'], x, z, true), c, x, z, 'median'));
  }

  // 4. fill: parks, ruins, compounds, open ground (Poisson by density, at least 6 m apart)
  // (the density draw comes first, so only the few drawn cells are sorted)
  const drawn = (c: number) => {
    const p = fillPerM2(setOf(c)) * g.res * g.res;
    return p > 0 && hash01(c % g.w + Math.floor(g.x0 / g.res), Math.floor(c / g.w) + Math.floor(g.z0 / g.res), inp.seed + 27) < p * 1.6;
  };
  for (const c of ordered((c) => {
    const k = inp.cls[c];
    return (k === F_OPEN || k === F_GREEN) && drawn(c) && (inp.walkDist[c] as number) >= 3 && (inp.buildDist[c] as number) >= 3 && trunkOk(inp, c);
  }, 25)) {
    const x = cx(c);
    const z = cz(c);
    // groves, not an even sprinkle: a slow noise thins the fill to clumps and clearings
    const grove = (hash01(Math.floor(x / 30), Math.floor(z / 30), inp.seed + 29) + hash01(Math.floor(x / 30 + 0.5), Math.floor(z / 30 + 0.5), inp.seed + 30)) / 2;
    if (grove < 0.3) continue;
    if (!clearOf(x, z, 6 + hash01(c, 3, inp.seed) * 3, false)) continue;
    add(place(pick(speciesOfSet(setOf(c), null), x, z, false), c, x, z, 'fill'));
  }
  return { trees, stats };
}

/** Every trunk on free ground or a wide planter, clear of the walk band and buildings, its crown clear of a deck. */
export function checkTrees(inp: Pick<TreeInput, 'grid' | 'cls' | 'deck' | 'walkDist' | 'carDist' | 'buildDist' | 'deckDist'>, trees: readonly FTree[]): Record<string, number> {
  const g = inp.grid;
  const out = { treeOnRoad: 0, treeOnWalk: 0, treeOnKerb: 0, treeInBuilding: 0, treeNearWalk: 0, treeNearBuilding: 0, treeUnderDeck: 0 };
  for (const t of trees) {
    const i = Math.floor((t.x - g.x0) / g.res);
    const j = Math.floor((t.z - g.z0) / g.res);
    const c = i >= 0 && j >= 0 && i < g.w && j < g.h ? j * g.w + i : -1;
    const k = c < 0 ? F_NONE : (inp.cls[c] as number);
    if (k === F_ROAD) out.treeOnRoad++;
    else if (k === F_WALK) out.treeOnWalk++;
    else if (k === F_MEDIAN) out.treeOnKerb++;
    else if (k !== F_OPEN && k !== F_GREEN && k !== F_PLANTER) out.treeInBuilding++;
    if (c < 0) continue;
    if (k === F_PLANTER ? (inp.carDist[c] as number) < 1.2 - 1e-6 : (inp.walkDist[c] as number) < TRUNK_WALK_M - 1e-6) out.treeNearWalk++;
    if ((inp.buildDist[c] as number) < TRUNK_BUILD_M - 1e-6) out.treeNearBuilding++;
    if (inp.deck[c] || (inp.deckDist[c] as number) < t.r + 0.5 - 1e-6) out.treeUnderDeck++;
  }
  return out;
}
