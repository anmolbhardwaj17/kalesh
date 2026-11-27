// Planted verges, medians and roundabout beds of the frame tiles (P2-472, owner 2026-11-26: "flowers have this border
// and all"). Pure: tools/vegetation/frame.mjs rasterises one frame tile with a margin into a 0.5 m class grid and hands
// the fields in; this lays the shrubs, hedges and flower borders and proves the placement on the grid.
//
// What is planted where (no plots on a frame tile, so the planting reads only the road edges and the zone map):
// - Median planters (the bake's `planter` faces, medians 2.5 m wide or more): a clipped hedge band 0.6 to 1.1 m in from
//   each kerb with gaps, flowering shrubs down the middle in stretches of one kind (bougainvillea, oleander, hibiscus),
//   and on the Lutyens sets a marigold border inside the hedge.
// - Verges (open ground 0.8 to 2.4 m beyond a footpath or kerb along a road): flowering shrub clumps with gaps; the
//   Lutyens sets add a hedge line.
// - Roundabouts and traffic islands (ground or planter fully ringed by road): a hedge ring 0.8 to 1.3 m inside the
//   edge, a marigold band inside it and flowering shrubs in the middle.
// The recipe per spot (`recipeOf`): full on the Lutyens sets and on arterial roads (motorway to secondary), light on
// market streets and minor roads (karonda and hibiscus clumps, mostly gaps), scrub on the Ridge and the river bank
// (irregular karonda), none on the airfield but its traffic islands (light). Never on a road, footpath, kerb, paved median or building, never under a
// deck; `checkFrame` proves it on the grid and frame.mjs again on the tile triangles.
import { BUSH_INDEX, BUSHES, hash01 } from './model.ts';

export const F_NONE = 0;
export const F_OPEN = 1;
export const F_GREEN = 2;
/** A median planter's top (bake material `planter`). */
export const F_PLANTER = 3;
/** A paved median kerb (bake material `median`, under 2.5 m). */
export const F_MEDIAN = 4;
export const F_WALK = 5;
export const F_ROAD = 6;
export const F_BUILDING = 7;
export const F_WATER = 8;

export type Recipe = 'full' | 'light' | 'scrub' | 'none';

export interface FGrid {
  x0: number;
  z0: number;
  res: number;
  w: number;
  h: number;
}

export interface FrameInput {
  grid: FGrid;
  cls: Uint8Array;
  /** Height of open, green and planter cells (NaN elsewhere). */
  height: Float32Array;
  /** 1 where a deck passes overhead. */
  deck: Uint8Array;
  /** Distance (m) to carriageway cells. */
  carDist: Float32Array;
  /** Distance (m) to carriageway, footpath, kerb or paved median cells. */
  walkDist: Float32Array;
  /** Distance (m) to building, wall and landmark cells. */
  buildDist: Float32Array;
  /** Distance (m) to a deck overhead. */
  deckDist: Float32Array;
  /** The recipe at a world point. */
  recipeAt: (x: number, z: number) => Recipe;
  /** True on the Lutyens sets (marigold borders, verge hedges). */
  lutyensAt: (x: number, z: number) => boolean;
  /** The tile proper (plants outside it belong to a neighbour): [x0, z0, x1, z1]. */
  own: [number, number, number, number];
  seed: number;
}

export interface FPlant {
  k: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  h: number;
  by: 'median' | 'verge' | 'island';
}

export interface Island {
  cells: number;
  areaM2: number;
  x: number;
  z: number;
  /** area over the disc of its farthest cell from the centre: 1 a disc, low a sliver. */
  round: number;
  planted: number;
}

export interface FramePlan {
  bushes: FPlant[];
  islands: Island[];
  /** Median planter middle line cells and those within 2 m of a plant (the strip length planted). */
  planterLine: number;
  planterLinePlanted: number;
  stats: Record<string, number>;
}

const K = (id: string) => BUSH_INDEX[id] as number;
const FLOWERS_FULL = ['bougainvillea', 'oleander', 'hibiscus', 'bougainvillea'];
const FLOWERS_LIGHT = ['karonda', 'hibiscus', 'karonda', 'oleander'];

/** A spatial hash of placed points, one per kind group, for spacing. */
class Spaced {
  cells = new Map<number, number[]>();
  pts: number[] = [];
  size: number;
  constructor(size: number) {
    this.size = size;
  }
  private key(i: number, j: number) {
    return (i + 40000) * 80000 + (j + 40000);
  }
  add(x: number, z: number) {
    const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size));
    const n = this.pts.length;
    this.pts.push(x, z);
    const l = this.cells.get(k);
    if (l) l.push(n);
    else this.cells.set(k, [n]);
  }
  clear(x: number, z: number, r: number): boolean {
    const i0 = Math.floor((x - r) / this.size);
    const i1 = Math.floor((x + r) / this.size);
    const j0 = Math.floor((z - r) / this.size);
    const j1 = Math.floor((z + r) / this.size);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      for (const n of this.cells.get(this.key(i, j)) ?? []) {
        if (((this.pts[n] as number) - x) ** 2 + ((this.pts[n + 1] as number) - z) ** 2 < r * r) return false;
      }
    }
    return true;
  }
}

/** Islands: 4-connected groups of open, green or planter cells that touch no grid border and are ringed by road,
 *  footpath, kerb or paved median on at least 85 percent of their edge; 30 to 9000 m2. */
export function findIslands(inp: Pick<FrameInput, 'grid' | 'cls'>): { label: Int32Array; islands: Omit<Island, 'planted'>[] } {
  const { grid: g, cls } = inp;
  const N = g.w * g.h;
  const label = new Int32Array(N).fill(-1);
  const seen = new Uint8Array(N);
  const soft = (k: number) => k === F_OPEN || k === F_GREEN || k === F_PLANTER;
  const ring = (k: number) => k === F_ROAD || k === F_WALK || k === F_MEDIAN;
  const islands: Omit<Island, 'planted'>[] = [];
  const stack: number[] = [];
  const cellsOf: number[] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || !soft(cls[s] as number)) continue;
    stack.length = 0;
    cellsOf.length = 0;
    stack.push(s);
    seen[s] = 1;
    let border = false;
    let edge = 0;
    let edgeRing = 0;
    while (stack.length) {
      const c = stack.pop() as number;
      cellsOf.push(c);
      const i = c % g.w;
      const j = (c - i) / g.w;
      if (i === 0 || j === 0 || i === g.w - 1 || j === g.h - 1) border = true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue;
        const n = b * g.w + a;
        const k = cls[n] as number;
        if (soft(k)) {
          if (!seen[n]) { seen[n] = 1; stack.push(n); }
        } else {
          edge++;
          if (ring(k)) edgeRing++;
        }
      }
      if (cellsOf.length > 9000 / (g.res * g.res) + 10) border = true;
    }
    if (border) {
      // drain the rest of a big group so it is not taken again
      continue;
    }
    const area = cellsOf.length * g.res * g.res;
    if (area < 30 || area > 9000 || edgeRing < edge * 0.85) continue;
    let sx = 0;
    let sz = 0;
    for (const c of cellsOf) { sx += c % g.w; sz += Math.floor(c / g.w); }
    sx /= cellsOf.length;
    sz /= cellsOf.length;
    let r2 = 0;
    for (const c of cellsOf) r2 = Math.max(r2, (c % g.w - sx) ** 2 + (Math.floor(c / g.w) - sz) ** 2);
    const id = islands.length;
    for (const c of cellsOf) label[c] = id;
    islands.push({ cells: cellsOf.length, areaM2: area, x: g.x0 + (sx + 0.5) * g.res, z: g.z0 + (sz + 0.5) * g.res, round: cellsOf.length / (Math.PI * Math.max(1, r2)) });
  }
  return { label, islands };
}

/** Distance (m) from each island cell to the island's edge (BFS in cells, 8-neighbour, times res); 0 elsewhere. */
function islandDepth(g: FGrid, label: Int32Array): Float32Array {
  const N = g.w * g.h;
  const d = new Float32Array(N).fill(Infinity);
  const q: number[] = [];
  for (let c = 0; c < N; c++) {
    if (label[c] === -1) { d[c] = 0; continue; }
    const i = c % g.w;
    const j = (c - i) / g.w;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = (j + dj) * g.w + i + di;
      if (label[n] !== label[c]) { d[c] = 0.5 * g.res; q.push(c); break; }
    }
  }
  for (let h = 0; h < q.length; h++) {
    const c = q[h] as number;
    const i = c % g.w;
    const j = (c - i) / g.w;
    for (const [di, dj, s] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue;
      const n = b * g.w + a;
      if (label[n] !== label[c]) continue;
      const v = (d[c] as number) + s * g.res;
      if (v < (d[n] as number) - 1e-6) { d[n] = v; q.push(n); }
    }
  }
  for (let c = 0; c < N; c++) if (!Number.isFinite(d[c] as number)) d[c] = 0;
  return d;
}

/** The kind of a flowering stretch: one kind per 40 m block of the strip, by hash. */
function stretchKind(x: number, z: number, list: string[], seed: number): number {
  return K(list[Math.floor(hash01(Math.floor(x / 40), Math.floor(z / 40), seed) * list.length)] as string);
}

/** A slow 1D-ish noise over the ground (gaps in a hedge or a row): 0..1, constant over about 6 m. */
function gapNoise(x: number, z: number, seed: number): number {
  const a = hash01(Math.floor(x / 6), Math.floor(z / 6), seed);
  const b = hash01(Math.floor(x / 6 + 0.5), Math.floor(z / 6 + 0.5), seed + 1);
  return (a + b) / 2;
}

export function planFrame(inp: FrameInput): FramePlan {
  const { grid: g, cls, height } = inp;
  const N = g.w * g.h;
  const bushes: FPlant[] = [];
  const stats = { median: 0, verge: 0, island: 0, hedge: 0, flower: 0, marigold: 0, scrub: 0 };
  const hedges = new Spaced(4);
  const shrubs = new Spaced(8);
  const beds = new Spaced(4);
  const [ox0, oz0, ox1, oz1] = inp.own;
  const own = (x: number, z: number) => x >= ox0 && z >= oz0 && x < ox1 && z < oz1;
  const cx = (c: number) => g.x0 + ((c % g.w) + 0.5) * g.res;
  const cz = (c: number) => g.z0 + (Math.floor(c / g.w) + 0.5) * g.res;
  // yaw along an edge: across the gradient of a distance field
  const along = (f: Float32Array, c: number) => {
    const i = c % g.w;
    const j = (c - i) / g.w;
    const gx = (f[j * g.w + Math.min(g.w - 1, i + 1)] as number) - (f[j * g.w + Math.max(0, i - 1)] as number);
    const gz = (f[Math.min(g.h - 1, j + 1) * g.w + i] as number) - (f[Math.max(0, j - 1) * g.w + i] as number);
    return Math.atan2(gx, gz) + Math.PI / 2;
  };
  const place = (c: number, kind: number, by: FPlant['by'], yaw: number, hScale = 1, jitter = 0.15) => {
    const B = BUSHES[kind] as (typeof BUSHES)[number];
    const x = cx(c) + (hash01(c, 3, inp.seed) - 0.5) * jitter;
    const z = cz(c) + (hash01(c, 4, inp.seed) - 0.5) * jitter;
    const h = (B.h[0] + hash01(c, 5, inp.seed) * (B.h[1] - B.h[0]) * 0.85) * hScale;
    bushes.push({ k: kind, x, z, y: height[c] as number, yaw, h, by });
    stats[by]++;
  };
  // cells in a fixed hashed order, so the spacing picks are not in scan lines (no ruled rows)
  const order: number[] = [];
  for (let c = 0; c < N; c++) {
    const k = cls[c] as number;
    if ((k === F_OPEN || k === F_GREEN || k === F_PLANTER) && !inp.deck[c] && Number.isFinite(height[c] as number) && own(cx(c), cz(c))) order.push(c);
  }
  const key = new Float32Array(N);
  for (const c of order) key[c] = hash01(c % g.w + Math.floor(g.x0 / g.res), Math.floor(c / g.w) + Math.floor(g.z0 / g.res), inp.seed + 11);
  order.sort((a, b) => (key[a] as number) - (key[b] as number));

  const { label, islands } = findIslands(inp);
  const depth = islandDepth(g, label);
  const islandPlanted = new Array(islands.length).fill(0);
  const recipeCache = new Map<number, Recipe>();
  const recipe = (c: number): Recipe => {
    const b = Math.floor((c % g.w) / 20) + 1000 * Math.floor(c / g.w / 20);
    let r = recipeCache.get(b);
    if (r === undefined) { r = inp.recipeAt(cx(c), cz(c)); recipeCache.set(b, r); }
    return r;
  };
  const lutCache = new Map<number, boolean>();
  const lutyens = (c: number): boolean => {
    const b = Math.floor((c % g.w) / 20) + 1000 * Math.floor(c / g.w / 20);
    let r = lutCache.get(b);
    if (r === undefined) { r = inp.lutyensAt(cx(c), cz(c)); lutCache.set(b, r); }
    return r;
  };
  const ok = (c: number, gap: number) => (inp.walkDist[c] as number) >= gap && (inp.buildDist[c] as number) >= 0.8 && (inp.deckDist[c] as number) >= 1.0;

  for (const c of order) {
    const k = cls[c] as number;
    const x = cx(c);
    const z = cz(c);
    const isl = label[c] as number;
    // roundabouts and traffic islands
    if (isl >= 0) {
      // (a traffic island on the airfield's landside roads, the T3 forecourt loops, is a landscaped bed like any other)
      const r0 = recipe(c);
      const r: Recipe = r0 === 'none' ? 'light' : r0;
      const d = depth[c] as number;
      if ((inp.walkDist[c] as number) < 0.45 || (inp.buildDist[c] as number) < 0.8) continue;
      if (d >= 0.8 && d <= 1.3 && r !== 'scrub') {
        if (hedges.clear(x, z, 0.85)) { place(c, K('hedge'), 'island', along(depth, c), 1, 0.1); hedges.add(x, z); stats.hedge++; islandPlanted[isl]++; }
      } else if (d >= 1.7 && d <= 2.2 && r === 'full') {
        if (beds.clear(x, z, 0.7)) { place(c, K('marigold'), 'island', along(depth, c), 1, 0.2); beds.add(x, z); stats.marigold++; islandPlanted[isl]++; }
      } else if (d >= 2.8 || (r === 'scrub' && d >= 0.8)) {
        const kind = r === 'scrub' ? K('karonda') : stretchKind(x, z, r === 'full' ? FLOWERS_FULL : FLOWERS_LIGHT, inp.seed + isl);
        if (shrubs.clear(x, z, r === 'full' ? 3.4 : 4.2) && gapNoise(x, z, inp.seed + 13) > 0.3 && hash01(c, 8, inp.seed) < (r === 'full' ? 0.7 : 0.45)) { place(c, kind, 'island', hash01(c, 6, inp.seed) * 6.283, 1, 0.5); shrubs.add(x, z); stats.flower++; islandPlanted[isl]++; }
      } else if (d < 0.8 && (islands[isl] as Omit<Island, 'planted'>).areaM2 < 60) {
        // a small island too narrow for the bands: a low marigold and hibiscus bed
        if (d >= 0.5 && beds.clear(x, z, 0.8)) { place(c, K(hash01(c, 9, inp.seed) < 0.6 ? 'marigold' : 'hibiscus'), 'island', along(depth, c), 0.9, 0.2); beds.add(x, z); islandPlanted[isl]++; }
      }
      continue;
    }
    const r = recipe(c);
    if (r === 'none') continue;
    // median planters
    if (k === F_PLANTER) {
      const d = inp.carDist[c] as number;
      if (d < 0.6 || (inp.buildDist[c] as number) < 0.8) continue;
      if (r === 'full') {
        if (d <= 1.1) {
          if (gapNoise(x, z, inp.seed) > 0.14 && hedges.clear(x, z, 0.85)) { place(c, K('hedge'), 'median', along(inp.carDist, c), 1, 0.12); hedges.add(x, z); stats.hedge++; }
        } else if (d <= 1.55 && lutyens(c)) {
          if (beds.clear(x, z, 0.75)) { place(c, K('marigold'), 'median', along(inp.carDist, c), 1, 0.2); beds.add(x, z); stats.marigold++; }
        } else if (shrubs.clear(x, z, 2.4) && hash01(c, 7, inp.seed) < 0.85) {
          place(c, stretchKind(x, z, FLOWERS_FULL, inp.seed), 'median', hash01(c, 6, inp.seed) * 6.283, 1, 0.4);
          shrubs.add(x, z);
          stats.flower++;
        }
      } else if (d >= 0.9) {
        const spacing = r === 'light' ? 3.0 + hash01(c, 2, inp.seed) * 2 : 2.4 + hash01(c, 2, inp.seed) * 2;
        if (shrubs.clear(x, z, spacing) && gapNoise(x, z, inp.seed + 3) > (r === 'light' ? 0.35 : 0.25)) {
          place(c, r === 'scrub' ? K('karonda') : stretchKind(x, z, FLOWERS_LIGHT, inp.seed), 'median', hash01(c, 6, inp.seed) * 6.283, r === 'scrub' ? 0.9 : 1, 0.5);
          shrubs.add(x, z);
          if (r === 'scrub') stats.scrub++;
          else stats.flower++;
        }
      }
      continue;
    }
    // verges: open ground just beyond a footpath or kerb along a road (no plots on a frame tile)
    if (k !== F_OPEN && k !== F_GREEN) continue;
    const wd = inp.walkDist[c] as number;
    if (wd < 0.8 || wd > (r === 'scrub' ? 4 : 2.4) || (inp.carDist[c] as number) > 14 || !ok(c, 0.8)) continue;
    if (r === 'full') {
      if (lutyens(c) && wd <= 1.4) {
        if (gapNoise(x, z, inp.seed + 5) > 0.3 && hedges.clear(x, z, 0.85)) { place(c, K('hedge'), 'verge', along(inp.walkDist, c), 1, 0.12); hedges.add(x, z); stats.hedge++; }
      } else if (wd >= 1.5) {
        // flowering clumps with gaps: two or three shrubs a clump, a clump every 7 to 12 m
        if (shrubs.clear(x, z, 7 + hash01(c, 2, inp.seed) * 5)) {
          const kind = stretchKind(x, z, FLOWERS_FULL, inp.seed + 2);
          const n = 2 + Math.floor(hash01(c, 10, inp.seed) * 2);
          for (let q = 0; q < n; q++) {
            const cc = c + Math.round((q - (n - 1) / 2) * 2) * (q % 2 ? 1 : g.w);
            if (cc >= 0 && cc < N && (cls[cc] === F_OPEN || cls[cc] === F_GREEN) && ok(cc, 1.2) && Number.isFinite(height[cc] as number)) place(cc, kind, 'verge', hash01(cc, 6, inp.seed) * 6.283, 1, 0.5);
          }
          shrubs.add(x, z);
          stats.flower += n;
        }
      }
    } else if (r === 'light') {
      if (wd >= 1.3 && shrubs.clear(x, z, 14 + hash01(c, 2, inp.seed) * 8) && gapNoise(x, z, inp.seed + 7) > 0.4) {
        place(c, stretchKind(x, z, FLOWERS_LIGHT, inp.seed + 4), 'verge', hash01(c, 6, inp.seed) * 6.283, 1, 0.5);
        shrubs.add(x, z);
        stats.flower++;
      }
    } else if (shrubs.clear(x, z, 4 + hash01(c, 2, inp.seed) * 5) && gapNoise(x, z, inp.seed + 9) > 0.3) {
      place(c, K('karonda'), 'verge', hash01(c, 6, inp.seed) * 6.283, 0.8 + hash01(c, 12, inp.seed) * 0.4, 0.6);
      shrubs.add(x, z);
      stats.scrub++;
    }
  }

  // the median planters' middle line (cells whose kerb distance is a local top) and how much of it is planted
  let line = 0;
  let planted = 0;
  const near = new Spaced(4);
  for (const b of bushes) near.add(b.x, b.z);
  for (let c = 0; c < N; c++) {
    if (cls[c] !== F_PLANTER || inp.deck[c] || !own(cx(c), cz(c))) continue;
    const d = inp.carDist[c] as number;
    if (d < 0.6) continue;
    const i = c % g.w;
    const j = (c - i) / g.w;
    let top = true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + di;
      const b = j + dj;
      if (a >= 0 && b >= 0 && a < g.w && b < g.h && (inp.carDist[b * g.w + a] as number) > d + 1e-4) { top = false; break; }
    }
    if (!top) continue;
    line++;
    if (!near.clear(cx(c), cz(c), 2.0)) planted++;
  }
  const out: Island[] = islands.map((s, i) => ({ ...s, planted: islandPlanted[i] as number }));
  return { bushes, islands: out.filter((s) => own(s.x, s.z)), planterLine: line, planterLinePlanted: planted, stats };
}

/** Every plant on open ground, a lawn, a planter or an island, never on a road, footpath, kerb, paved median, building
 *  or water cell, never under a deck. */
export function checkFrame(inp: Pick<FrameInput, 'grid' | 'cls' | 'deck'>, bushes: readonly FPlant[]): Record<string, number> {
  const g = inp.grid;
  const out = { bushOnRoad: 0, bushOnWalk: 0, bushOnKerb: 0, bushInBuilding: 0, bushUnderDeck: 0 };
  for (const b of bushes) {
    const i = Math.floor((b.x - g.x0) / g.res);
    const j = Math.floor((b.z - g.z0) / g.res);
    const c = i >= 0 && j >= 0 && i < g.w && j < g.h ? j * g.w + i : -1;
    const k = c < 0 ? F_NONE : (inp.cls[c] as number);
    if (k === F_ROAD) out.bushOnRoad++;
    else if (k === F_WALK) out.bushOnWalk++;
    else if (k === F_MEDIAN) out.bushOnKerb++;
    else if (k === F_BUILDING || k === F_WATER || k === F_NONE) out.bushInBuilding++;
    if (c >= 0 && inp.deck[c]) out.bushUnderDeck++;
  }
  return out;
}
