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
        if (!(e.out[0] >= 0 && e.out[1] >= e.out[0])) out.push(`recipe ${name} ${cls}: ${e.kind} out must be [min, max]`);
        if (!e.edges.length) out.push(`recipe ${name} ${cls}: ${e.kind} has no edges`);
      }
    }
  }
  for (const k of Object.values(data.recipe_of)) if (!data.recipes[k]) out.push(`recipe_of: no recipe ${k}`);
  return out;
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
  const spread = Math.min(0.9, e.spread ?? 0.45);
  const jit = ((e.jitter ?? 6) * Math.PI) / 180;
  for (const edge of edges) {
    if (!e.edges.includes(edge.kind)) continue;
    const line = new Line(edge.pts);
    if (line.length < 1) continue;
    const r = rng(hashStr(`${cls}:${e.kind}:${edge.pts[0]?.[0]},${edge.pts[0]?.[1]}`) ^ seed);
    let s = r() * step;
    for (let guard = 0; guard < 4000 && s < line.length; guard++) {
      const here = s;
      s += step * (1 + (r() * 2 - 1) * spread);
      if (e.ends !== undefined && here > e.ends && here < line.length - e.ends) continue;
      if (e.skip && r() < e.skip) continue;
      let done = false;
      for (let k = 0; k < 4 && !done; k++) {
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
        a = e.yaw === 'any' || kind.sym ? r() * Math.PI * 2 : a + (r() * 2 - 1) * jit;
        fx = Math.sin(a);
        fz = Math.cos(a);
        const sc = e.scale ? e.scale[0] + r() * (e.scale[1] - e.scale[0]) : 1;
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
  for (let round = 0; round <= rounds; round++) {
    const fit = fresh();
    out = [];
    const got = new Map<string, number>();
    for (const pl of plans) {
      const edges = edgesByArea.get(pl.area) ?? [];
      if (!edges.length || pl.lengthM < 1) continue;
      for (const [i, { cls, e, per100 }] of pl.entries.entries()) {
        if (per100 <= 0) continue;
        const key = `${pl.area}|${cls}|${e.kind}|${i}`;
        // the plain step: one item every 100 / per100 m of street, over the street's edges that the entry uses
        const usable = edges.filter((x) => e.edges.includes(x.kind)).reduce((s, x) => s + new Line(x.pts).length, 0);
        if (usable < 1) continue;
        const plain = (usable / pl.lengthM) * (100 / per100);
        const step = Math.max(0.6, plain * (scale.get(key) ?? 1));
        const want = (per100 * pl.lengthM) / 100;
        let made: Placement[];
        if (want <= PICK_MAX) {
          // probe candidates at a quarter of the plain step, then place a seeded draw of them until the count is met
          const cands = layEntry(e, cls, edges, Math.max(0.6, plain / 4), data, fit, seed ^ hashStr(pl.area), [], false).filter((m) => m.k === e.kind && m.t);
          const r = rng(hashStr(`pick:${key}`) ^ seed);
          for (let i = cands.length - 1; i > 0; i--) {
            const j = Math.floor(r() * (i + 1));
            [cands[i], cands[j]] = [cands[j] as Placement, cands[i] as Placement];
          }
          const n = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
          made = [];
          const on = data.kinds[e.kind]?.on;
          for (const c of cands) {
            if (made.filter((m) => m.k === e.kind).length >= n) break;
            if (!fit(c.t as Try, true)) continue;
            const { t: _t, ...p } = c;
            if (on) made.push({ ...p, k: on });
            made.push(p);
          }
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
        if (n === undefined || per100 <= 0) continue;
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
  return out;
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
    const total = list.reduce((s, e) => s + (e.share ?? 1), 0) || 1;
    for (const e of list) entries.push({ cls, e, per100: (target * (e.share ?? 1)) / total });
  }
  return { area, recipe, lengthM, entries };
}
