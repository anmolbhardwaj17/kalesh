// Street dressing by recipe (P2-013, DELHI_WORLD.md 2 "The generator" and 5): the prop recipe system. A recipe says
// how a class of street things stands along the edges of the walks (which library kinds, which edge, how far in, how
// it faces, how irregular its spacing); the area profile says how many per 100 m of street (its `props` and `life`
// levels, turned into numbers by the rates of harness/data/dressing.json); a ring of the golden street takes its
// numbers from its blueprint instead. Placements are library kind ids only (game/world/props/kinds/), spacing and turn
// are drawn inside the recipe's range (never a straight row at one fixed step, never a zigzag), and a kind marked
// religious only ever stands inside a registry place of worship (DELHI_WORLD.md 3, respect rule).
// The seeded life points (people, vendors, animals, parked two-wheelers) for the crowd system come from the same edges.
// Pure: the plot pass (tools/plots/place_recipes.ts) gives the edges and says whether a footprint fits the ground.

export type XZ = [number, number];
export const LEVELS = ['none', 'rare', 'low', 'medium', 'high', 'very_high'] as const;
export type Level = (typeof LEVELS)[number];
/** The profile words as densities (tools/bake/areas/schema.ts LEVEL_DENSITY, the generator's scale). */
export const LEVEL_DENSITY: Record<string, number> = { none: 0, rare: 0.1, low: 0.25, medium: 0.5, high: 0.75, very_high: 0.95 };

/** A library kind as dressing places it: footprint half sizes [along its front, across] (m) and what it is. */
export interface DressKind {
  half: [number, number];
  /** Turning it changes nothing a player reads (a round bollard, a bin seen from any side): any turn is drawn. */
  sym?: boolean;
  /** A kind of worship (a shrine, a flag of a faith): only inside a registry place of worship. */
  religious?: boolean;
  /** Stands on another kind (a sapling on its planter): both are placed, the other one first. */
  on?: string;
  /** A trade stand: a vendor life point stands at its front. */
  vendor?: boolean;
  /** Metres from its middle to the middle of the next one of its kind, at least (a bollard line never clumps where two
   * edges meet at a corner). */
  gap?: number;
  /** A tall solid kind (a kiosk) keeps this many metres from every fixed view's camera spot: it would fill the view and
   * hide the street behind it (P2-160, the Chowk mouth view). */
  view_m?: number;
}

/** One way a class is laid: a kind, its share of the class, the edges it stands on and how. */
export interface Entry {
  kind: string;
  share?: number;
  /** Edge kinds `<set>:<outside>`: set foot (footpaths, walkways, kerbs), chowk (a street paved wall to wall), planter
   * (raised beds, the Chowk median), open (open ground); outside road, building, other (open ground), walk, green. */
  edges: string[];
  /** Metres in from the edge to the footprint's middle, drawn in this range. */
  out: [number, number];
  /** Spacing spread: each step is the mean step times 1 +- spread (0.55 makes a gap spread of about 0.3 of the mean). */
  spread?: number;
  /** Share of places left empty (a broken bollard, a gap). */
  skip?: number;
  /** face: its front to the edge's outside (the road); back: its front inward; along: along the edge; any: any turn. */
  yaw?: 'face' | 'back' | 'along' | 'any';
  /** Degrees of turn drawn round the yaw. */
  jitter?: number;
  scale?: [number, number];
  /** Metres of walk that must stay free past the item's inner side (a stall never closes the footpath). */
  keep?: number;
  /** Only near the ends of an edge (bins at the corners): within this many metres of an end. */
  ends?: number;
  /** Only where the walk at the edge is this deep (m, measured inward): the narrow market footpath, not a wide strip. */
  depth?: [number, number];
  /** Laid in groups of this many (a run of bollards, then a gap): inside a group the step is `inner` of the mean step,
   * between groups the gap makes up the rest, so no run of one kind ever reaches the length of a row at a fixed step
   * (the clone and pattern check, P2-135, flags 8 in a row). */
  group?: [number, number];
  /** Share of the mean step between two members of a group (default 0.5). */
  inner?: number;
  /** Laid only to make up its class's shortfall in an area after the class's own entries (a cart along the kerb where
   * a stall finds no room): its share of the class is whatever the others could not place. */
  fill?: boolean;
  /** Designed street furniture (P2-310, owner 2026-11-22: benches, the Chowk's bollard lines): laid formally, not
   * scattered. Every item at the middle of `out` from its edge, at one `pitch` (m) on a lattice anchored in the world
   * along the edge's direction (two parallel edges, the two sides of a median, share one lattice; two pieces of one
   * edge continue it), at the yaw's own turn with no jitter (a round kind turned to the edge), at the middle of its
   * scale; a place the ground refuses (a crossing, a lane, a doorway) is a gap, never a nudge. Not calibrated to a
   * count, never derowed or detwinned, and the walk shots' clone check leaves it out (a designed row, not a copy). */
  formal?: boolean;
  /** The formal lattice step (m); without it a formal entry takes the calibrated step of its area. */
  pitch?: number;
  /** The walk set its footprint stands on when that is not the edge's own (a bollard line laid `out` metres off the
   * median's edge onto the Chowk paving: edge planter:walk, on chowk, out negative). */
  on?: string;
}

export interface Recipe {
  extends?: string;
  /** Class -> its entries. */
  classes: Record<string, Entry[]>;
}

/** A class of street things and where its density comes from. */
export interface ClassRate {
  /** The profile value path that holds its level (props.bins, life.vendors). */
  level: string;
  /** Per 100 m of street at full density (a level's density times this is the target). */
  full: number;
}

/** A ring of its own numbers (the golden street strips): kind -> per 100 m of `length_m` of corridor. */
export interface Ring {
  id: string;
  ring: XZ[];
  recipe: string;
  length_m: number;
  per100: Record<string, number>;
}

/** A thing at a blueprint point (P2-160: the police booth on the median nose, the bus shelter, the forecourt benches):
 * the kind stands at the nearest place within `r` metres of its point where it fits the ground rules (dress_input fills
 * `at` from the data's `at_km`); `n` members go along a line from the point. */
export interface PointEntry {
  id: string;
  kind: string;
  /** The ring or place it belongs to (the placement report counts it there). */
  area: string;
  /** World [x, z] of the first member. */
  at: XZ;
  /** Walk sets it may stand on, tried in order (foot, chowk, planter, open). */
  set: string[];
  /** Compass heading its front faces (degrees, 0 north, 90 east); none: any turn. */
  head?: number;
  /** Degrees of turn drawn round the heading. */
  jitter?: number;
  /** Members (default 1), along the compass heading `along` at a step drawn in `step` (m). */
  n?: number;
  along?: number;
  step?: [number, number];
  /** Metres round each member's place it may move to fit (default 3). */
  r?: number;
  scale?: [number, number];
}

/** A planted bed of the Chowk median (P2-160, blueprint plot C3): a stadium of fence bays round shrubs, laid on a walk
 * set's strip (the planter beds) between its two edges, `per100` beds per 100 m of the ring. */
export interface BedSpec {
  fence: string;
  plant: string;
  /** Edges the beds are laid from (the strip lies inward of them). */
  edges: string[];
  per100: number;
  /** The blueprint range the beds per 100 m come from (`file#a.b.c`, its midpoint; dress_input fills per100). */
  per100_from?: string;
  /** Bed length and width over the fence line (m). */
  length: [number, number];
  width: [number, number];
  /** Metres the fence line keeps from the strip's edges at least. */
  margin: number;
  /** The fence's bay (m): the ring is cut into bays this long (scaled to fit the ring). */
  bay: number;
  /** Plants per square metre inside the fence, kept `plantInset` m inside it, and their scale. */
  per_m2: number;
  plantInset: number;
  plantScale: [number, number];
}

/** The redeveloped Chowk's median laid as designed (P2-310, dressing_fixed.ts layMedian): per piece of the strip one
 * symmetric module of the `pattern` (bed, screens, box), from these kinds and sizes (m). */
export interface MedianSpec {
  /** Edges of the strip (`planter:walk`): the strip lies inward of them. */
  edges: string[];
  pattern: ('bed' | 'screens' | 'box')[];
  planter: string;
  sapling: string;
  screen: string;
  box: string;
  fence: string;
  plant: string;
  /** Pieces shorter than this or narrower or wider than these are left bare. */
  minLength: number;
  minWidth: number;
  maxWidth: number;
  /** Kept free at each end of a piece (the crossing gap's sides) and room for an end planter. */
  endM: number;
  endPlanterM: number;
  /** A bed's length and width over its fence, its margin from the strip's edges, the fence bay, the plants' inset. */
  bedLength: [number, number];
  bedWidth: [number, number];
  margin: number;
  bay: number;
  plantInset: number;
  plantScale: [number, number];
  /** Metres between shrubs on the axis. */
  shrubStep: number;
  /** A screen line's metres in from the strip's edge (its middle) and its most screens. */
  screenInset: number;
  screensMax: number;
  /** The big planter's scale (with its sapling) and the small ones'. */
  bigScale: number;
  smallScale: number;
}

export interface DressData {
  kinds: Record<string, DressKind>;
  classes: Record<string, ClassRate>;
  recipes: Record<string, Recipe>;
  /** Archetype or area id -> recipe name ('*' the default). */
  recipe_of: Record<string, string>;
  life: LifeRates;
  /** Benchmark view id prefixes whose camera spots stay clear (the judge's fixed views), and how far round them (m). */
  keep_views?: string[];
  view_clear_m?: number;
  /** Things at blueprint points (P2-160). */
  points?: PointEntry[];
  /** Planted beds per ring id (P2-160). */
  beds?: Record<string, BedSpec>;
  /** The designed median per ring id (P2-310). */
  medians?: Record<string, MedianSpec>;
}

export interface LifeRates {
  /** life kind -> {level path, per 100 m of street at full density, edges, out}. */
  [kind: string]: { level: string; full: number; edges: string[]; out: [number, number] };
}

export interface Edge {
  /** `<set>:<outside>`. */
  kind: string;
  pts: XZ[];
  /** The area or ring id the edge's middle lies in (null: none). */
  area: string | null;
}

export interface Placement {
  k: string;
  x: number;
  z: number;
  /** Godot rotation.y of the kind's front (-Z): atan2(-fx, -fz). */
  yaw: number;
  s: number;
  area: string | null;
  cls: string;
  /** The edge kind it was laid from (`<set>:<outside>`). */
  edge?: string;
  /** The top it stands on (m, world), when the pass knows it. */
  y?: number;
  /** The candidate it was laid from (a probe's, layPlans picking). */
  t?: Try;
  /** Laid formally (P2-310): a designed line or a blueprint place; never derowed or detwinned, and the dress record
   * carries a 1 at its end so the walk shots' clone check leaves it out. */
  f?: boolean;
}

export interface LifePoint {
  k: string;
  x: number;
  z: number;
  yaw: number;
  area: string | null;
}

/** A candidate: the kind, its middle, its front (unit), half sizes, the edge point it was laid from and the edge's
 * inward normal, the walk to keep free past it and the depth range of walk the entry asks at the edge point. */
export interface Try {
  kind: string;
  /** The edge kind it was laid from (`<set>:<outside>`). */
  edge: string;
  x: number;
  z: number;
  fx: number;
  fz: number;
  hu: number;
  hv: number;
  ex: number;
  ez: number;
  nx: number;
  nz: number;
  keep: number;
  depth?: [number, number];
}
/** Says whether a candidate fits, and takes its ground when it does unless `take` is false (a probe). */
export type FitFn = (t: Try, take?: boolean) => boolean;
/** An entry that asks for at most this many in its area is laid by picking (layPlans): candidates are probed at a
 * quarter of the step, then a seeded draw of them is placed until the count is met; a few items never settle by
 * calibrating the step (the count of one pass swings with every refused place). */
export const PICK_MAX = 24;

/** The gap between two groups of a grouped entry is at least this many of its inner steps. */
export const GROUP_GAP = 2.1;

/** The R2 low discrepancy sequence's steps (1 / g and 1 / g^2 for g the plastic number). */
export const R2_A = 0.7548776662;
export const R2_B = 0.5698402910;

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

/** A polyline walked by arc length: point, tangent and the inward normal (left of travel, where the walk is). */
export class Line {
  readonly pts: XZ[];
  readonly acc: number[] = [0];
  readonly length: number;
  constructor(pts: XZ[]) {
    this.pts = pts;
    let s = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as XZ;
      const b = pts[i] as XZ;
      s += Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.acc.push(s);
    }
    this.length = s;
  }
  at(s: number): { x: number; z: number; tx: number; tz: number; nx: number; nz: number } {
    const t = Math.min(Math.max(s, 0), this.length);
    let lo = 0;
    let hi = this.acc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((this.acc[mid] as number) <= t) lo = mid;
      else hi = mid;
    }
    const a = this.pts[lo] as XZ;
    const b = this.pts[Math.min(lo + 1, this.pts.length - 1)] as XZ;
    const seg = (this.acc[Math.min(lo + 1, this.acc.length - 1)] as number) - (this.acc[lo] as number);
    const u = seg > 1e-9 ? (t - (this.acc[lo] as number)) / seg : 0;
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, tx, tz, nx: -tz, nz: tx };
  }
}

/** The recipe with what it extends laid under it (class by class). */
export function recipeOf(data: DressData, name: string, seen: string[] = []): Record<string, Entry[]> {
  const r = data.recipes[name];
  if (!r) throw new Error(`dressing: no recipe ${name}`);
  if (seen.includes(name)) throw new Error(`dressing: recipe ${name} extends itself (${seen.join(' > ')})`);
  const base = r.extends ? recipeOf(data, r.extends, [...seen, name]) : {};
  return { ...base, ...r.classes };
}

/** Every problem of the dressing data against the library ids (and, when given, the kinds a zone may place). */
export function checkDressing(data: DressData, library: Set<string>, accepted?: Set<string>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(data.kinds)) if (!library.has(k)) out.push(`kinds: ${k} is not a library kind`);
  for (const [k, v] of Object.entries(data.kinds)) if (v.on && !data.kinds[v.on]) out.push(`kinds: ${k} stands on ${v.on}, which has no entry`);
  for (const name of Object.keys(data.recipes)) {
    let rec: Record<string, Entry[]>;
    try {
      rec = recipeOf(data, name);
    } catch (e) {
      out.push(String((e as Error).message));
      continue;
    }
    for (const [cls, entries] of Object.entries(rec)) {
      if (!data.classes[cls] && !name.startsWith('ring_')) out.push(`recipe ${name}: class ${cls} has no rate`);
      for (const e of entries) {
        if (!library.has(e.kind)) out.push(`recipe ${name} ${cls}: ${e.kind} is not a library kind`);
        else if (!data.kinds[e.kind]) out.push(`recipe ${name} ${cls}: ${e.kind} has no footprint in kinds`);
        if (accepted && !accepted.has(e.kind)) out.push(`recipe ${name} ${cls}: ${e.kind} is not an accepted kind`);
        // a negative out (off the edge, onto its outside) only for an entry that names the set it stands on there
        if (!((e.out[0] >= 0 || e.on) && e.out[1] >= e.out[0])) out.push(`recipe ${name} ${cls}: ${e.kind} out must be [min, max]${e.out[0] < 0 ? ' (negative only with on)' : ''}`);
        if (e.on && !['foot', 'chowk', 'planter', 'open'].includes(e.on)) out.push(`recipe ${name} ${cls}: ${e.kind} on ${e.on} is no walk set`);
        if (!e.edges.length) out.push(`recipe ${name} ${cls}: ${e.kind} has no edges`);
      }
    }
  }
  for (const k of Object.values(data.recipe_of)) if (!data.recipes[k]) out.push(`recipe_of: no recipe ${k}`);
  // the blueprint points and the beds (P2-160) name library kinds a zone may place, like a recipe
  const named: [string, string][] = [];
  for (const p of data.points ?? []) {
    named.push([`point ${p.id}`, p.kind]);
    if (!p.set?.length) out.push(`point ${p.id}: no set to stand on`);
  }
  for (const [ring, b] of Object.entries(data.beds ?? {})) named.push([`beds ${ring}`, b.fence], [`beds ${ring}`, b.plant]);
  for (const [ring, m] of Object.entries(data.medians ?? {})) for (const k of [m.planter, m.sapling, m.screen, m.box, m.fence, m.plant]) named.push([`median ${ring}`, k]);
  for (const [where, k] of named) {
    if (!library.has(k)) out.push(`${where}: ${k} is not a library kind`);
    else if (!data.kinds[k]) out.push(`${where}: ${k} has no footprint in kinds`);
    if (accepted && !accepted.has(k)) out.push(`${where}: ${k} is not an accepted kind`);
  }
  return out;
}

/**
 * The data without the kinds a zone may not place (P2-160 round 2): a kind the critic sends back (a REDO under the
 * bar) leaves every recipe, blueprint point and bed until a counting score passes it again, so a rescore never stops
 * the plot pass. Returns the kinds left out (named in a recipe, point or bed but not accepted) and the data without them.
 */
export function withoutUnaccepted(data: DressData, accepted: Set<string>): { data: DressData; dropped: string[] } {
  const dropped = new Set<string>();
  const keep = (k: string): boolean => {
    if (accepted.has(k)) return true;
    dropped.add(k);
    return false;
  };
  const recipes: DressData['recipes'] = {};
  for (const [name, r] of Object.entries(data.recipes)) {
    const classes: Record<string, Entry[]> = {};
    for (const [cls, entries] of Object.entries(r.classes ?? {})) classes[cls] = entries.filter((e) => keep(e.kind));
    recipes[name] = { ...r, classes };
  }
  const points = (data.points ?? []).filter((p) => keep(p.kind));
  const beds: Record<string, BedSpec> = {};
  for (const [ring, b] of Object.entries(data.beds ?? {})) if (keep(b.fence) && keep(b.plant)) beds[ring] = b;
  // a designed median keeps its rhythm only whole: a kind under the bar leaves the whole median bare until it passes
  const medians: Record<string, MedianSpec> = {};
  for (const [ring, m] of Object.entries(data.medians ?? {})) if ([m.planter, m.sapling, m.screen, m.box, m.fence, m.plant].map(keep).every(Boolean)) medians[ring] = m;
  return { data: { ...data, recipes, points, beds, medians }, dropped: [...dropped].sort() };
}

/** Target per 100 m of street of each class for a profile's merged values. */
export function targetsOf(data: DressData, values: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [cls, rate] of Object.entries(data.classes)) {
    let v: unknown = values;
    for (const k of rate.level.split('.')) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined;
    const d = typeof v === 'string' ? (LEVEL_DENSITY[v] ?? 0) : 0;
    out[cls] = Math.round(d * rate.full * 100) / 100;
  }
  return out;
}

/** The yaw of a front (fx, fz) as Godot's rotation.y (the kind's front is -Z). */
export const yawOf = (fx: number, fz: number): number => Math.atan2(-fx, -fz);

/**
 * Lays one entry along the edges it may use. `step` is the mean metres between two placed items along an edge; the
 * places are drawn with the entry's spread, skips and offsets; each candidate is tried a few times along the edge before
 * it is given up. Returns the placements (and appends them to `out`).
 */
export function layEntry(
  e: Entry,
  cls: string,
  edges: Edge[],
  step: number,
  data: DressData,
  fit: FitFn,
  seed: number,
  out: Placement[],
  take = true,
): Placement[] {
  const kind = data.kinds[e.kind] as DressKind;
  const made: Placement[] = [];
  if (e.formal) {
    layFormal(e, cls, edges, e.pitch ?? step, data, fit, made, take);
    out.push(...made);
    return made;
  }
  const spread = Math.min(0.9, e.spread ?? 0.45);
  const jit = ((e.jitter ?? 6) * Math.PI) / 180;
  for (const edge of edges) {
    if (!e.edges.includes(edge.kind)) continue;
    const line = new Line(edge.pts);
    if (line.length < 1) continue;
    const r = rng(hashStr(`${cls}:${e.kind}:${edge.pts[0]?.[0]},${edge.pts[0]?.[1]}`) ^ seed);
    const g = e.group;
    const gMean = g ? (g[0] + g[1]) / 2 : 1;
    // inside a group: `inner` of the mean step, never under the kind's own gap (a calibrated step that small would
    // close the groups into one long row at the gap)
    const innerStep = Math.max(step * (e.inner ?? 0.5), (kind.gap ?? 0) * 1.1);
    // the gap between two groups: the mean step times what the group's inner steps leave of it, at least GROUP_GAP
    // inner steps (the check cuts a run where a gap is 1.4 times its neighbours)
    const outer = Math.max(step * gMean - innerStep * (gMean - 1), innerStep * GROUP_GAP);
    // a piece of edge starts at least half a group gap in, so two pieces never join two groups into one long run
    let s = g ? Math.max(outer * (0.5 + 0.3 * r()), innerStep * 1.8) : r() * step;
    let left = 0;
    // turn and scale walk an R2 sequence from a seeded start: neighbours along an edge never share a turn and a size
    // (fewer identical twins in view than independent draws give)
    const u0 = r();
    const v0 = r();
    let seq = 0;
    for (let guard = 0; guard < 4000 && s < line.length; guard++) {
      const here = s;
      if (g) {
        if (left <= 0) left = g[0] + Math.floor(r() * (g[1] - g[0] + 1));
        left--;
        s += left > 0 ? innerStep * (1 + r() * spread * 0.5) : outer * (1 + (r() * 2 - 1) * 0.15);
      } else s += step * (1 + (r() * 2 - 1) * spread);
      if (e.ends !== undefined && here > e.ends && here < line.length - e.ends) continue;
      if (e.skip && r() < e.skip) continue;
      let done = false;
      // a refused place is tried a little further on (a group's members keep their own steps: one try)
      for (let k = 0; k < (g ? 1 : 4) && !done; k++) {
        const p = line.at(here + k * 0.45);
        const d = e.out[0] + r() * (e.out[1] - e.out[0]);
        const x = p.x + p.nx * d;
        const z = p.z + p.nz * d;
        // the edge's outside is the right of travel: (tz, -tx)
        let fx = p.tz;
        let fz = -p.tx;
        if (e.yaw === 'back') {
          fx = -fx;
          fz = -fz;
        } else if (e.yaw === 'along') {
          fx = p.tx;
          fz = p.tz;
        }
        let a = Math.atan2(fx, fz);
        const tu = (u0 + seq * R2_A + r() * 0.04) % 1;
        const tv = (v0 + seq * R2_B + r() * 0.04) % 1;
        seq++;
        a = e.yaw === 'any' || kind.sym ? tu * Math.PI * 2 : a + (tu * 2 - 1) * jit;
        fx = Math.sin(a);
        fz = Math.cos(a);
        const sc = e.scale ? e.scale[0] + tv * (e.scale[1] - e.scale[0]) : 1;
        const hu = kind.half[0] * sc;
        const hv = kind.half[1] * sc;
        const t: Try = { kind: e.kind, edge: edge.kind, x, z, fx, fz, hu, hv, ex: p.x, ez: p.z, nx: p.nx, nz: p.nz, keep: e.keep ?? 0, ...(e.depth ? { depth: e.depth } : {}) };
        if (!fit(t, take)) continue;
        if (kind.on) made.push({ k: kind.on, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edge.kind });
        made.push({ k: e.kind, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edge.kind, ...(take ? {} : { t }) });
        done = true;
      }
    }
  }
  out.push(...made);
  return made;
}

/**
 * A formal entry (P2-310): along each edge it may use, one item every `pitch` metres on a world lattice along the edge's
 * own direction (u = the dot of the place with the unit tangent: positions where u is a whole number of pitches, so
 * parallel edges and the pieces of one edge line up), `out` at its middle, the yaw's turn exactly (a round kind square
 * to the edge), the middle of its scale. A refused place stays empty.
 */
function layFormal(e: Entry, cls: string, edges: Edge[], pitch: number, data: DressData, fit: FitFn, made: Placement[], take: boolean): void {
  const kind = data.kinds[e.kind] as DressKind;
  const p0 = Math.max(0.3, pitch);
  const d = (e.out[0] + e.out[1]) / 2;
  const sc = e.scale ? (e.scale[0] + e.scale[1]) / 2 : 1;
  for (const edge of edges) {
    if (!e.edges.includes(edge.kind)) continue;
    const line = new Line(edge.pts);
    if (line.length < 0.5) continue;
    const a = edge.pts[0] as XZ;
    const b = edge.pts[edge.pts.length - 1] as XZ;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // the lattice's direction: the chord's, signed so both sides of a median (opposite directions) read the same axis
    let ux = (b[0] - a[0]) / L;
    let uz = (b[1] - a[1]) / L;
    if (ux < -1e-9 || (Math.abs(ux) <= 1e-9 && uz < 0)) {
      ux = -ux;
      uz = -uz;
    }
    const u0 = a[0] * ux + a[1] * uz;
    const forward = (b[0] - a[0]) * ux + (b[1] - a[1]) * uz > 0;
    // the arc length of the first lattice place past the edge's start (the chord's projection is close to the arc)
    const first = forward ? Math.ceil(u0 / p0) * p0 - u0 : u0 - Math.floor(u0 / p0) * p0;
    const edgeKind = e.on ? `${e.on}:${edge.kind.split(':')[1]}` : edge.kind;
    for (let s = first; s <= line.length + 1e-6; s += p0) {
      const p = line.at(s);
      const x = p.x + p.nx * d;
      const z = p.z + p.nz * d;
      let fx = p.tz;
      let fz = -p.tx;
      if (e.yaw === 'back') {
        fx = -fx;
        fz = -fz;
      } else if (e.yaw === 'along' || e.yaw === 'any' || kind.sym) {
        fx = ux;
        fz = uz;
      }
      const t: Try = { kind: e.kind, edge: edgeKind, x, z, fx, fz, hu: kind.half[0] * sc, hv: kind.half[1] * sc, ex: p.x, ez: p.z, nx: p.nx, nz: p.nz, keep: e.keep ?? 0, ...(e.depth ? { depth: e.depth } : {}) };
      if (!fit(t, take)) continue;
      if (kind.on) made.push({ k: kind.on, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edgeKind, f: true });
      made.push({ k: e.kind, x, z, yaw: yawOf(fx, fz), s: sc, area: edge.area, cls, edge: edgeKind, f: true, ...(take ? {} : { t }) });
    }
  }
}

/** Street length (m) per area: the road-side edges (kerbs and verges) of its streets, halved (a street has two sides). */
export function streetLength(edges: Edge[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of edges) {
    if (e.kind !== 'foot:road' && e.kind !== 'open:road') continue;
    const a = e.area ?? '';
    out[a] = (out[a] ?? 0) + new Line(e.pts).length / 2;
  }
  return out;
}

/** What one area asks: per entry the target per 100 m. */
export interface Plan {
  area: string;
  recipe: string;
  /** Per 100 m of `lengthM` of street. */
  lengthM: number;
  entries: { cls: string; e: Entry; per100: number }[];
}

/**
 * Lays every area's plan, calibrating each entry's step so its count per 100 m of the area's street comes to the
 * target: a first pass at the plain step, then `rounds` passes with the step scaled by achieved over target (the ground
 * refuses some places: a lane, a crossing, a doorway, a parked row). Each pass is laid from scratch with the same seeds;
 * `fresh` gives a new fit for a pass (the taken ground of the pass before is forgotten).
 */
export function layPlans(plans: Plan[], edgesByArea: Map<string, Edge[]>, data: DressData, fresh: () => FitFn, seed: number, rounds = 4): Placement[] {
  const scale = new Map<string, number>();
  let out: Placement[] = [];
  let fit: FitFn = fresh();
  for (let round = 0; round <= rounds; round++) {
    fit = round === 0 ? fit : fresh();
    out = [];
    const got = new Map<string, number>();
    for (const pl of plans) {
      const edges = edgesByArea.get(pl.area) ?? [];
      if (!edges.length || pl.lengthM < 1) continue;
      for (const [i, { cls, e, per100 }] of pl.entries.entries()) {
        if (per100 <= 0 || e.fill) continue;
        const key = `${pl.area}|${cls}|${e.kind}|${i}`;
        // the plain step: one item every 100 / per100 m of street, over the street's edges that the entry uses
        const usable = usableM(edges, e);
        if (usable < 1) continue;
        const plain = (usable / pl.lengthM) * (100 / per100);
        const step = Math.max(0.6, plain * (scale.get(key) ?? 1));
        const want = (per100 * pl.lengthM) / 100;
        let made: Placement[];
        if (e.formal) made = layEntry(e, cls, edges, e.pitch ?? plain, data, fit, seed ^ hashStr(pl.area), out);
        else if (want <= PICK_MAX) {
          const n = Math.floor(want) + (rng(hashStr(`n:${key}`) ^ seed)() < want - Math.floor(want) ? 1 : 0);
          made = pick(e, cls, edges, n, Math.max(0.6, plain / 4), data, fit, seed ^ hashStr(pl.area), `pick:${key}`);
          out.push(...made);
        } else made = layEntry(e, cls, edges, step, data, fit, seed ^ hashStr(pl.area), out);
        got.set(key, made.filter((m) => m.k === e.kind).length);
      }
    }
    if (round === rounds) break;
    let moved = false;
    for (const pl of plans) {
      for (const [i, { cls, e, per100 }] of pl.entries.entries()) {
        const key = `${pl.area}|${cls}|${e.kind}|${i}`;
        const n = got.get(key);
        if (n === undefined || per100 <= 0 || e.formal) continue;
        const want = (per100 * pl.lengthM) / 100;
        if (want <= PICK_MAX) continue;
        const ratio = n > 0 ? n / want : 0.4;
        if (Math.abs(ratio - 1) < 0.05) continue;
        moved = true;
        scale.set(key, Math.min(4, Math.max(0.08, (scale.get(key) ?? 1) * Math.min(2.5, Math.max(0.4, ratio)))));
      }
    }
    if (!moved) break;
  }
  // the fill entries make up what each class could not place in its area, on the ground the pass above left
  for (const pl of plans) {
    const edges = edgesByArea.get(pl.area) ?? [];
    if (!edges.length || pl.lengthM < 1) continue;
    const classes = new Set(pl.entries.filter((x) => x.e.fill).map((x) => x.cls));
    for (const cls of classes) {
      const own = pl.entries.filter((x) => x.cls === cls);
      const kinds = new Set(own.map((x) => x.e.kind));
      const target = (own.reduce((t, x) => t + x.per100, 0) * pl.lengthM) / 100;
      const have = out.filter((p) => p.area === pl.area && p.cls === cls && kinds.has(p.k)).length;
      let short = Math.round(target - have);
      const fills = own.filter((x) => x.e.fill);
      const total = fills.reduce((t, x) => t + (x.e.share ?? 1), 0) || 1;
      for (const [j, { e }] of fills.entries()) {
        if (short <= 0) break;
        // each fill entry its share of the shortfall; the last one takes what is left
        const n = j === fills.length - 1 ? short : Math.ceil((short * (e.share ?? 1)) / total);
        const usable = usableM(edges, e);
        if (usable < 1) continue;
        const made = pick(e, cls, edges, n, Math.max(0.6, Math.min(usable / (n * 3), 6)), data, fit, seed ^ hashStr(pl.area) ^ 0x51, `fill:${pl.area}|${cls}|${e.kind}`);
        out.push(...made);
        short -= made.filter((m) => m.k === e.kind).length;
      }
    }
  }
  // a class that overshot its target in an area (a small area where the calibration swings) gives back a seeded draw
  // of its items, never one that carries another (a sapling's planter)
  const drop = new Set<Placement>();
  for (const pl of plans) {
    if (pl.lengthM < 1) continue;
    for (const cls of new Set(pl.entries.map((x) => x.cls))) {
      const own = pl.entries.filter((x) => x.cls === cls);
      if (own.some((x) => data.kinds[x.e.kind]?.on)) continue;
      const kinds = new Set(own.map((x) => x.e.kind));
      const target = (own.reduce((t, x) => t + x.per100, 0) * pl.lengthM) / 100;
      if (own.some((x) => x.e.formal)) continue;
      const mine = out.filter((p) => p.area === pl.area && p.cls === cls && kinds.has(p.k));
      const over = mine.length - Math.round(target * TRIM_OVER);
      if (over <= 0) continue;
      const r = rng(hashStr(`trim:${pl.area}|${cls}`) ^ seed);
      for (let i = mine.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [mine[i], mine[j]] = [mine[j] as Placement, mine[i] as Placement];
      }
      for (const p of mine.slice(0, mine.length - Math.round(target))) drop.add(p);
    }
  }
  return drop.size ? out.filter((p) => !drop.has(p)) : out;
}

/** A class over its target by more than this share in an area is trimmed back to its target. */
export const TRIM_OVER = 1.08;

/** Metres of the edges an entry may use. */
function usableM(edges: Edge[], e: Entry): number {
  return edges.filter((x) => e.edges.includes(x.kind)).reduce((s, x) => s + new Line(x.pts).length, 0);
}

/**
 * Places `n` items of an entry by picking: candidates probed along its edges at `probe` metres (no ground taken), a
 * seeded shuffle of them, then placed in that order until `n` stand (each one taking its ground). The places are a
 * random draw of the free ones: never a row at a fixed step.
 */
export function pick(e: Entry, cls: string, edges: Edge[], n: number, probe: number, data: DressData, fit: FitFn, seed: number, key: string): Placement[] {
  if (n <= 0) return [];
  // candidates three to a probe step with the widest spread: the draw of them is never a row at the probe's step
  const cands = layEntry({ ...e, group: undefined, spread: 0.9, skip: 0 }, cls, edges, Math.max(0.3, probe / 3), data, fit, seed, [], false).filter((m) => m.k === e.kind && m.t);
  const r = rng(hashStr(key) ^ seed);
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cands[i], cands[j]] = [cands[j] as Placement, cands[i] as Placement];
  }
  const made: Placement[] = [];
  const on = data.kinds[e.kind]?.on;
  let k = 0;
  for (const c of cands) {
    if (k >= n) break;
    if (!fit(c.t as Try, true)) continue;
    const { t: _t, ...p } = c;
    if (on) made.push({ ...p, k: on });
    made.push(p);
    k++;
  }
  return made;
}

/** Per area: street metres, each class's count, per 100 m against its target, and the total. */
export interface MetricRow {
  area: string;
  lengthM: number;
  target: number;
  got: number;
  per100: number;
  within: number;
  ok: boolean;
  classes: Record<string, { target: number; per100: number; n: number }>;
}

/** The metric: props per 100 m of street per area against the plan's targets; within 15 percent passes. */
export function metric(plans: Plan[], placed: Placement[], tol = 0.15): MetricRow[] {
  const rows: MetricRow[] = [];
  for (const pl of plans) {
    if (pl.lengthM < 1) continue;
    const mine = placed.filter((p) => p.area === pl.area);
    const classes: MetricRow['classes'] = {};
    let target = 0;
    const kindsOf = new Map<string, Set<string>>();
    for (const { cls, e, per100 } of pl.entries) {
      const c = (classes[cls] ??= { target: 0, per100: 0, n: 0 });
      c.target += per100;
      target += per100;
      let ks = kindsOf.get(cls);
      if (!ks) kindsOf.set(cls, (ks = new Set()));
      ks.add(e.kind);
    }
    // a class counts its own kinds once (two entries may lay one kind on two lines)
    for (const [cls, ks] of kindsOf) (classes[cls] as { n: number }).n = mine.filter((p) => p.cls === cls && ks.has(p.k)).length;
    let n = 0;
    for (const c of Object.values(classes)) {
      c.per100 = Math.round(((c.n * 100) / pl.lengthM) * 100) / 100;
      c.target = Math.round(c.target * 100) / 100;
      n += c.n;
    }
    const per100 = (n * 100) / pl.lengthM;
    const within = target > 0 ? Math.abs(per100 / target - 1) : per100 > 0 ? 1 : 0;
    rows.push({ area: pl.area, lengthM: Math.round(pl.lengthM), target: Math.round(target * 100) / 100, got: n, per100: Math.round(per100 * 100) / 100, within: Math.round(within * 1000) / 1000, ok: within <= tol, classes });
  }
  return rows;
}

/** Religious kinds outside every place of worship (discs [x, z, r]): they are dropped; the count is returned. */
export function religiousOutside(placed: Placement[], data: DressData, worship: [number, number, number][]): Placement[] {
  return placed.filter((p) => data.kinds[p.k]?.religious && !worship.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) <= r));
}

/**
 * The seeded life points of the edges: per life kind, along its edges at the profile's rate (people standing at the
 * fronts, dogs, parked two-wheelers at the kerb), and a vendor at the front of every placed trade stand. `levels`
 * gives an area's merged values. Points keep to the walk (fit with no footprint taken).
 */
export function lifePoints(edges: Edge[], lengths: Record<string, number>, data: DressData, valuesOf: (area: string | null) => Record<string, unknown> | null, placed: Placement[], free: (x: number, z: number) => boolean, seed: number): LifePoint[] {
  const out: LifePoint[] = [];
  for (const [k, rate] of Object.entries(data.life)) {
    for (const edge of edges) {
      if (!rate.edges.includes(edge.kind)) continue;
      const values = valuesOf(edge.area);
      if (!values) continue;
      let v: unknown = values;
      for (const p of rate.level.split('.')) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[p] : undefined;
      const d = typeof v === 'string' ? (LEVEL_DENSITY[v] ?? 0) : 0;
      if (d <= 0) continue;
      const line = new Line(edge.pts);
      const len = lengths[edge.area ?? ''] ?? 0;
      if (line.length < 2 || len < 1) continue;
      // the rate is per 100 m of street; the edges of a street are about twice its length
      const step = 200 / (d * rate.full);
      const r = rng(hashStr(`life:${k}:${edge.pts[0]?.[0]},${edge.pts[0]?.[1]}`) ^ seed);
      for (let s = r() * step; s < line.length; s += step * (0.5 + r())) {
        const p = line.at(s);
        const dd = rate.out[0] + r() * (rate.out[1] - rate.out[0]);
        const x = p.x + p.nx * dd;
        const z = p.z + p.nz * dd;
        if (!free(x, z)) continue;
        out.push({ k, x, z, yaw: r() * Math.PI * 2, area: edge.area });
      }
    }
  }
  for (const p of placed) {
    if (!data.kinds[p.k]?.vendor) continue;
    // the kind's front is -Z: the vendor stands behind the counter, 0.5 m past its middle on the back side
    const bx = Math.sin(p.yaw) * 0.6;
    const bz = Math.cos(p.yaw) * 0.6;
    out.push({ k: 'vendor', x: p.x + bx, z: p.z + bz, yaw: p.yaw, area: p.area });
  }
  return out;
}

/**
 * The plan of one area or ring: each class's target per 100 m split over its entries by share. A kind that stands on
 * another (a sapling on its planter) brings that one along, so the other's own target is lowered by as many.
 */
export function planOf(data: DressData, area: string, recipe: string, lengthM: number, targets: Record<string, number>): Plan {
  const rec = recipeOf(data, recipe);
  const t = { ...targets };
  for (const [cls, entries] of Object.entries(rec)) {
    const on = new Set(entries.map((e) => data.kinds[e.kind]?.on).filter((k): k is string => !!k));
    for (const k of on) if (t[k] !== undefined && t[cls] !== undefined) t[k] = Math.max(0, (t[k] as number) - (t[cls] as number));
  }
  const entries: Plan['entries'] = [];
  for (const [cls, list] of Object.entries(rec)) {
    const target = t[cls] ?? 0;
    const total = list.filter((e) => !e.fill).reduce((s, e) => s + (e.share ?? 1), 0) || 1;
    for (const e of list) entries.push({ cls, e, per100: e.fill ? 0 : (target * (e.share ?? 1)) / total });
  }
  return { area, recipe, lengthM, entries };
}
