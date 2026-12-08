// The plot edge plan (P2-038), its model: the input and output types, the sizes and rules every placement keeps,
// the seeded draws, the lane index (clearance from every lane, the street lamp line kept free) and the road edge index.
// Pure.
import type { Grid } from './raster.ts';
import type { Run } from './edges.ts';
import { Path } from './edges.ts';
export type XZ = [number, number];

export interface AreaRule {
  cover: string;
  wear: number;
  frontage: 'open' | 'compound' | 'auto';
  wall?: string;
  green_edge?: string;
  kerb_parking?: { fill: number; rows: number; kinds?: Record<string, number> } | null;
  two_wheelers?: { fill: number; offset_m: number } | null;
  /** A raised paved footpath strip (about 15 cm, kerb, bollards, a tactile line, ramps at its ends) along the
   * building fronts, this wide (m); the back faces get `back_width`. */
  footpath_strip?: { width: number; back_width: number } | null;
  /** Area dressing (P2-021, place_dress.ts): benches along the walks that meet a lawn, one about every `bench_every_m`;
   * a stone coping along the water's edge (the canals). */
  dress?: { bench_every_m?: number; canal_edge?: boolean; lamp_every_m?: number } | null;
  mix: Record<string, number>;
}

/** Vendor carts near a pin (P2-021): kinds and their shares, how many, within r m. */
export interface VendorPin {
  id: string;
  x: number;
  z: number;
  r: number;
  count: number;
  kinds: Record<string, number>;
}

export interface Rules {
  covers: Record<string, number>;
  default: AreaRule;
  areas: Record<string, Partial<AreaRule>>;
}

export interface PinnedLot {
  id: string;
  x: number;
  z: number;
  r: number;
  rows: number;
  fill: number;
}

export interface Stand {
  id: string;
  x: number;
  z: number;
  kinds: Record<string, number>;
  count: number;
}

/**
 * A pinned row of parked vehicles (P2-161): a line the area study drew (a blueprint's parking pattern), laid from `a`
 * toward `b`. `face`: `along` (nose to tail on the line, a rank at a kerb or a parallel row), `across` (side by side,
 * square to the line, the bike rows at a kerb) or the angle in degrees of the vehicles' fronts from the line (angled
 * stalls). At most `count` are placed and at least `min` are expected (fewer counts in the check `row_short`). `on`:
 * `walk` lets the row stand on a paved walk (a rank on a footpath strip where the study says so), `bay` on a lay-by's road surface (P2-292). `flip`: the share
 * that faces the other way. `gap`: metres between two neighbours, drawn in that range.
 */
export interface Row {
  id: string;
  a: XZ;
  b: XZ;
  kinds: Record<string, number>;
  count: number;
  min?: number;
  face: 'along' | 'across' | number;
  on?: 'walk' | 'bay';
  flip?: number;
  gap?: [number, number];
  /** (P2-774) a rank that leaves in order: each vehicle's way out runs forward past the ones ahead of it in the row
   * (a rail along its side), so the exit check passes a vehicle whose front is blocked only by its own queue. */
  queue?: boolean;
}

export interface Roadwork {
  id: string;
  x: number;
  z: number;
  length_m: number;
}

export interface OsmFeatures {
  lots: { id: string; ring: XZ[] }[];
  walls: { id: string; kind: 'wall' | 'fence' | 'hedge'; pts: XZ[]; gates: XZ[] }[];
  sites: { id: string; ring: XZ[] }[];
  fuel: { id: string; x: number; z: number; name: string }[];
  taxi: { id: string; x: number; z: number }[];
  /** Closed water outlines (natural=water, water=*): the canals' coping follows them (P2-021, place_dress.ts). */
  water?: { id: string; ring: XZ[] }[];
}

export interface Lane {
  /** x, y, z points (world). */
  pts: [number, number, number][];
  half: number;
  /** A car road that gets street lamp poles 1.3 m past its kerb side edge (game/render/street_lamps.gd). */
  lamp?: boolean;
  /** A lane no car may use (a walking street's: the Chowk); dressing keeps only its middle free (P2-013). */
  foot?: boolean;
}

/** A ring round a centre whose building faces are back sides (the Middle Circle faces of the CP blocks). */
export interface BackFace {
  id: string;
  x: number;
  z: number;
  r0: number;
  r1: number;
  areas: string[];
}

export interface PlanInput {
  grid: Grid;
  cls: Uint8Array;
  /** Height of the ground per cell (NaN where unknown). */
  height: Float32Array;
  /** Distance (m) to the nearest footpath, kerb or carriageway cell. */
  roadDist: Float32Array;
  /** Distance (m) to the nearest building cell. */
  buildDist: Float32Array;
  /** The highest building top per cell, world metres (NaN off the buildings; P2-353: a cable drop meets a wall under
   * its roof). */
  roofY?: Float32Array;
  /** Boundary runs of the open ground (left of travel is the ground). */
  runs: Run[];
  /** Boundary runs of the lawns (left of travel is the lawn). */
  greenRuns: Run[];
  lanes: Lane[];
  areaAt: (x: number, z: number) => string | null;
  rules: Rules;
  lots: PinnedLot[];
  stands: Stand[];
  roadworks: Roadwork[];
  osm: OsmFeatures;
  backFaces?: BackFace[];
  vendors?: VendorPin[];
  /** Pinned rows of parked vehicles (P2-161, place_rows.ts). */
  rows?: Row[];
  /** The street dressing by recipe (P2-013, place_recipes.ts): the walk edges, masks and plans. */
  dress?: DressInput;
  /** The raised front walk of the street paved from wall to wall whose ground holds the point, or null (P2-310,
   * harness/data/street_surfaces.json `front_walk`, frontwalk.ts). */
  frontWalkAt?: (x: number, z: number) => import('./frontwalk.ts').FrontWalk | null;
  seed: number;
}

/** What the recipe pass reads (P2-013): built by tools/plots/dress_input.mjs from the tiles and harness/data/dressing.json. */
export interface DressInput {
  data: import('../bake/areas/dressing.ts').DressData;
  /** Walk, Chowk, planter and open ground edges with the area or ring of each piece. */
  edges: import('../bake/areas/dressing.ts').Edge[];
  /** One plan per area and ring (targets per 100 m of its street). */
  plans: import('../bake/areas/dressing.ts').Plan[];
  /** Height of the walk tops per cell (NaN where none). */
  walkY: Float32Array;
  /** Cells no dressing may take: zebra crossings and their kerb ramps, junction surfaces, doorways (1 per cell). */
  blocked: Uint8Array;
  /** Places of worship of the registry: [x, z, r]. */
  worship: [number, number, number][];
  /** Merged profile values of an area or ring id (life levels). */
  valuesOf: (area: string | null) => Record<string, unknown> | null;
  /** The area or ring id of a point (the edges' own; P2-310: the raised walks' step lines become edges too). */
  areaOf?: (x: number, z: number) => string | null;
  /** The tile size (m): every tile with a footpath gets at least one life point. */
  tileM?: number;
  /** The walk top of a set (foot, chowk, planter) under a point from its exact triangles; NaN off the set. */
  onSet?: (set: string, x: number, z: number) => number;
  /** Is a point on a kerb stone or the carriageway at ground level (exact triangles, P2-321)? */
  onKerbway?: (x: number, z: number) => boolean;
  /** Things at blueprint points, world places filled (P2-160). */
  points?: import('../bake/areas/dressing.ts').PointEntry[];
  /** The eyes [x, z] of the zones' fixed views (the judge's camera spots). */
  views?: [number, number][];
  /** Planted beds per ring: the spec and how many (P2-160). */
  beds?: { ring: string; spec: import('../bake/areas/dressing.ts').BedSpec; count: number }[];
  /** The designed medians per ring (P2-310, dressing_fixed.ts layMedian). */
  medians?: { ring: string; spec: import('../bake/areas/dressing.ts').MedianSpec }[];
  /** Kinds laid under the critic bar for a builder's look (DRESS_PREVIEW, P2-353): never a counted result. */
  preview?: string[];
}

export interface Prop {
  k: string;
  x: number;
  z: number;
  /** Bearing of the item's front (-Z of its local frame) in radians about +Y, Godot's rotation.y. */
  yaw: number;
  /** A variant draw 0..1 (colour, model). */
  v: number;
  /** Who placed it: lot, kerb, two_wheeler, stand, site, fuel, compound, osm_wall, roadworks, service, row. */
  by: string;
  /** `walk`: a pinned row's vehicle that may stand on a paved walk (P2-161); `bay`: on a lay-by's road surface outside
   * every lane (P2-292); the checks let it. */
  on?: 'walk' | 'bay';
  /** (P2-774) the id of the queue row it waits in (Row.queue): its way out runs forward past its queue. */
  queue?: string;
  /** Half sizes of its footprint along its front and across (props that stand on the ground; vehicles use SIZES). */
  hu?: number;
  hv?: number;
}

export interface Wall {
  k: string;
  pts: XZ[];
  by: string;
  /** The finish draw (paint, grille colour) shared by every piece of one street side. */
  v: number;
  /** True when an end of the piece stands at a gate pier. */
  gate?: boolean;
}

export interface Line {
  a: XZ;
  b: XZ;
  /** 0 white, 1 yellow. */
  c: number;
}

export interface Plan {
  props: Prop[];
  walls: Wall[];
  lines: Line[];
  /** Car park surfaces (stall and aisle quads) for the asphalt of the ground shader. */
  lotQuads: XZ[][];
  /** Rings of bare earth (construction sites, roadworks trenches). */
  dirt: XZ[][];
  /** Rings of concrete slab (petrol pump forecourts). */
  slabs: XZ[][];
  stats: Record<string, number>;
  /** Per area: metres of road edge by what stands on it (coverage of the frontage rule). */
  frontage: Record<string, Record<string, number>>;
  /** Vehicles turned away because they would reach into a lane. */
  laneRefusals: number;
  /** The automatic checks (checkPlan): every count but scrap must be zero. */
  checks: Record<string, number>;
  /** Driven vehicles the exit pass took away (no way out): for the --dry debug picture only. */
  removed?: Prop[];
  /** Street dressing (P2-013): library props by recipe, the seeded life points and the metric per area. */
  dress?: import('../bake/areas/dressing.ts').Placement[];
  life?: import('../bake/areas/dressing.ts').LifePoint[];
  dressMetric?: import('../bake/areas/dressing.ts').MetricRow[];
  /** The planted beds laid (P2-160): middle, fence metres and plants of each. */
  dressAudit?: Record<string, import('./place_recipes.ts').DressAudit>;
  /** The props too near a kerb for their kind's kerb_m (P2-321): want none. */
  dressOverhangs?: import('./place_recipes.ts').KerbOverhang[];
  /** The medians' screened beds and how many of their ring's screens were laid (P2-321): want every ring closed. */
  dressScreenRings?: import('../bake/areas/dressing_fixed.ts').ScreenRing[];
  dressBeds?: { area: string; ring: string | null; x: number; z: number; fenceM: number; plants: number }[];
  /** The electric poles and cable bays laid (P2-353): counts, the spans refused by reason, each span's least clear
   * height over a lane (m). */
  dressPreview?: string[];
  dressWires?: { poles: number; spans: number; refused: Record<string, number>; laneClearance: number[] };
  /** (P2-1041) the wire mass of the trial streets (dress records `m`; drawn only with --wire-mass=on) */
  dressMass?: import('../bake/areas/dressing.ts').Placement[];
  /** The raised front walks laid (P2-310): what stands on them is lifted to their top, nothing straddles their step. */
  raised?: import('./frontwalk.ts').RaisedIndex;
}

/** Car stall width and depth, aisle width, kerb gap (m). */
export const STALL_W = 2.5;
export const STALL_D = 5.0;
export const AISLE_W = 6.0;
export const KERB_GAP = 0.35;
/** Vehicle footprints (length, width) in metres: the parked models of game/world/plots/plot_kit.gd (test_plots.gd checks them). */
export const SIZES: Record<string, [number, number]> = {
  hatch: [4.4, 1.8], sedan: [4.8, 1.8], suv: [4.8, 1.85], taxi: [4.8, 1.8], van: [3.95, 1.55],
  auto: [2.9, 1.4], erick: [2.85, 1.15], scooter: [1.9, 0.75], moto: [2.1, 0.85], scrap: [4.4, 1.8],
  // (P2-161) a cycle rickshaw and a police van (a PCR), the golden street's rank and its official vehicle
  cycle_rick: [2.4, 1.1], police_van: [4.5, 1.8],
};
export const CARS = new Set(['hatch', 'sedan', 'suv', 'taxi', 'van']);
export const VEHICLES = new Set([...CARS, 'auto', 'erick', 'scooter', 'moto', 'scrap', 'cycle_rick', 'police_van']);
/** Vehicles that must be able to drive out (two-wheelers and cycle rickshaws are wheeled out; scrap stays where it died). */
export const DRIVEN = new Set([...CARS, 'auto', 'erick', 'police_van']);
/** A lamp pole stands 1.3 m past a lamp road's edge: vehicles keep this far from such an edge (m). */
export const LAMP_KEEP = 1.65;
/** Exit path: the free corridor in front of or behind a vehicle (m), the clearance there to turn (m), and the
 * clearance a car needs along its way to a lane (m, half its width and a margin). */
export const EXIT_M = 3.5;
export const TURN_CLEAR = 1.6;
export const PASS_CLEAR = 1.0;
/** Shortest wall piece that does not end at a gate pier (m). */
export const MIN_WALL_M = 4;
/** The taken-cells grid (m) and how far inside its edges an item samples its footprint (m). */
export const OCC_M = 0.4;
export const OCC_INSET = 0.3;
/** A vehicle keeps this clear of a lane's edge (m). */
export const LANE_CLEAR = 0.15;

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function pick(r: number, mix: Record<string, number>): string {
  let tot = 0;
  for (const v of Object.values(mix)) tot += v;
  let acc = 0;
  const keys = Object.keys(mix);
  for (const k of keys) {
    acc += (mix[k] as number) / tot;
    if (r < acc) return k;
  }
  return keys[keys.length - 1] as string;
}

/** The rule of an area (the default with the area's fields over it). */
export function ruleOf(rules: Rules, area: string | null): AreaRule {
  const a = area ? rules.areas[area] : undefined;
  return a ? ({ ...rules.default, ...a } as AreaRule) : rules.default;
}

/** Lane segments in 20 m buckets, for the lane check. */
export class LaneIndex {
  readonly cell = 20;
  readonly map = new Map<string, [number, number, number, number, number, number][]>();

  constructor(lanes: Lane[]) {
    for (const l of lanes) {
      for (let i = 1; i < l.pts.length; i++) {
        const a = l.pts[i - 1] as [number, number, number];
        const b = l.pts[i] as [number, number, number];
        const seg: [number, number, number, number, number, number] = [a[0], a[2], b[0], b[2], (a[1] + b[1]) / 2, l.half + (l.lamp ? LAMP_KEEP : 0)];
        const i0 = Math.floor((Math.min(a[0], b[0]) - l.half) / this.cell);
        const i1 = Math.floor((Math.max(a[0], b[0]) + l.half) / this.cell);
        const j0 = Math.floor((Math.min(a[2], b[2]) - l.half) / this.cell);
        const j1 = Math.floor((Math.max(a[2], b[2]) + l.half) / this.cell);
        for (let ci = i0; ci <= i1; ci++) {
          for (let cj = j0; cj <= j1; cj++) {
            const k = `${ci},${cj}`;
            let list = this.map.get(k);
            if (!list) this.map.set(k, (list = []));
            list.push(seg);
          }
        }
      }
    }
  }

  /** Smallest clearance (m) from the point to any lane's edge (a lamp road's edge pushed out by LAMP_KEEP, so the
   * poles' line stays free) whose level is within 3 m of y (negative: inside). */
  clearance(x: number, z: number, y: number): number {
    const list = this.map.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`);
    let best = Infinity;
    if (!list) return best;
    for (const s of list) {
      if (Number.isFinite(y) && Math.abs(s[4] - y) > 3) continue;
      const dx = s[2] - s[0];
      const dz = s[3] - s[1];
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)) : 0;
      const d = Math.hypot(x - (s[0] + dx * t), z - (s[1] + dz * t)) - s[5];
      if (d < best) best = d;
    }
    return best;
  }
}

/** The four corners of a rectangle centred at c with half sizes along u (unit) and v (its left normal). */
export function rectCorners(cx: number, cz: number, ux: number, uz: number, hu: number, hv: number): XZ[] {
  const vx = -uz;
  const vz = ux;
  return [
    [cx - ux * hu - vx * hv, cz - uz * hu - vz * hv],
    [cx + ux * hu - vx * hv, cz + uz * hu - vz * hv],
    [cx + ux * hu + vx * hv, cz + uz * hu + vz * hv],
    [cx - ux * hu + vx * hv, cz - uz * hu + vz * hv],
  ];
}


export function carMix(mix: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(mix)) if (CARS.has(k)) out[k] = v;
  return Object.keys(out).length ? out : { hatch: 1 };
}

export function centroid(ring: XZ[]): XZ {
  let x = 0;
  let z = 0;
  for (const p of ring) {
    x += p[0];
    z += p[1];
  }
  return [x / ring.length, z / ring.length];
}

export function ringArea(ring: XZ[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ((ring[j] as XZ)[0] * (ring[i] as XZ)[1]) - ((ring[i] as XZ)[0] * (ring[j] as XZ)[1]);
  return a / 2;
}

/** Arc length of the point of the path nearest to (x, z). */
export function nearestOn(path: Path, x: number, z: number): number {
  let best = Infinity;
  let bs = 0;
  for (let i = 1; i < path.pts.length; i++) {
    const a = path.pts[i - 1] as XZ;
    const b = path.pts[i] as XZ;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
    const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
    if (d < best) {
      best = d;
      bs = (path.acc[i - 1] as number) + t * Math.sqrt(l2);
    }
  }
  return bs;
}

/** Road edge runs in 25 m buckets: the nearest run point to a pin. */
export class RunIndex {
  readonly cell = 25;
  readonly map = new Map<string, Path[]>();

  constructor(runs: Run[]) {
    for (const r of runs) {
      const p = new Path(r.pts);
      const seen = new Set<string>();
      for (const [x, z] of r.pts) {
        const k = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        let l = this.map.get(k);
        if (!l) this.map.set(k, (l = []));
        l.push(p);
      }
    }
  }

  nearest(x: number, z: number, reach: number): { path: Path; s: number; d: number } | null {
    const n = Math.ceil(reach / this.cell) + 1;
    const ci = Math.floor(x / this.cell);
    const cj = Math.floor(z / this.cell);
    let best: { path: Path; s: number; d: number } | null = null;
    const seen = new Set<Path>();
    for (let i = ci - n; i <= ci + n; i++) {
      for (let j = cj - n; j <= cj + n; j++) {
        for (const p of this.map.get(`${i},${j}`) ?? []) {
          if (seen.has(p) || p.length < 12) continue;
          seen.add(p);
          const s = nearestOn(p, x, z);
          const q = p.at(s);
          const d = Math.hypot(q.x - x, q.z - z);
          if (d <= reach && (!best || d < best.d)) best = { path: p, s, d };
        }
      }
    }
    return best;
  }
}
