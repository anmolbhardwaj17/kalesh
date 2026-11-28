// The district zone map (P2-121): which buildings belong where, with transition belts.
//
// The zones are not drawn here. They are the building zones and blend belts of the final map's district files
// (harness/design/map/roads/districts/<ID>.json: zones with a type and rings in km from India Gate, y north; belts with
// a width) read through the district bible (harness/data/districts.json `bible`): every zone type resolves to one
// building set, and a building set names the archetype the generator follows there, the kits that may stand there,
// its plot pattern, planting and prop recipe. `buildZoneMap` turns them into harness/data/areas/zone_map.json (bake
// metres, +x east, -z north); the script that reads and writes files is tools/bake/areas/zonemap.mjs.
//
// `ZoneField` is the map as the bake reads it: a 10 m raster of the home zone of every point (a block zone over a
// ground zone, a district's own zone inside its outline, gaps taken by the nearest zone, patches of one building set
// under 4 ha merged into their neighbour: no speckle), and the weights of the zones at a point. Inside a zone, away
// from its edge, its weight is 1. Across an edge with a belt the weight falls in a straight line: half on the line,
// nothing half a belt width beyond it. A belt of width 0 is a seam (a wall, a rail line, the river: a visible reason)
// or two zones of one building set, and has no blend. Pure.

export type XZ = [number, number];

/** A zone of a district file as the design wrote it (km from India Gate, x east, y north). */
export interface DesignZone {
  id: string;
  block: string | null;
  type: string;
  name: string;
  rings: [number, number][][];
}
export interface DesignBelt {
  a: string;
  b: string;
  widthM: number;
  why: string;
  line?: [number, number][];
  sharedM?: number;
}
export interface DesignDistrict {
  district: string;
  name: string;
  zones: DesignZone[];
  belts: DesignBelt[];
}

/** One building set of the district bible. */
export interface BuildingSet {
  id: string;
  name: string;
  /** The archetype (harness/data/areas/archetypes/<name>.json) the generator follows on this set's ground. */
  archetype: string;
  /** Where the archetype generates nothing: the archetype a building the map already has there follows. */
  strays?: string;
  /** Kits (game/world/kits/kits.json) that may stand in a zone of this set. */
  kits: string[];
  /** Landmark kit recipes that may stand there (named buildings). */
  landmarks?: string[];
  /** Zone and block types of the design this set takes: regular expressions, the first set in list order that matches wins. */
  match: string[];
  plot_pattern: string;
  /** Tree species that may be planted there (tools/vegetation/model.ts SPECIES ids). */
  planting: { species: string[]; note: string };
  /** Prop and plot piece kinds that never stand there (tools/plots kinds). */
  props: { never: string[]; note: string };
  /** Heat map colour. */
  colour: string;
  /**
   * The most floors a building the generator draws may have in a zone of this set (P2-657): the old city stands 2 to 6
   * floors, mixed midrise up to 10. OSM height and levels tags, blueprints and landmarks keep theirs. Unset: no cap.
   */
  max_floors?: number;
}

export interface DistrictBible {
  name: string;
  building_set: string[];
  plot_pattern: string;
  street_section: string;
  planting: string;
  prop_recipe: string;
  target_frames: string[];
  /** The most floors a generated building may have anywhere in the district (P2-657; Purani Dilli 6), under the set's cap. */
  max_floors?: number;
}

export interface MarketIdentity {
  trade: string;
  prop: string;
  activity: string;
}

export interface Bible {
  _doc?: string;
  /** Districts whose zones the bake builds today (the others are data until their act). */
  pilot: string[];
  /** Belt width where the design lists none: two zones of one district, two zones of two districts (m). */
  belt_m: number;
  district_belt_m: number;
  /** No patch of one building set smaller than this stays on the map (ha). */
  min_zone_ha: number;
  sets: BuildingSet[];
  districts: Record<string, DistrictBible>;
  /** Hand curation: a zone ("<district>/<zone id>") whose design type names the wrong set. */
  zone_overrides: Record<string, { set: string; why: string }>;
  /** Market blocks: what each one trades, its prop and its activity. No two share all three. */
  markets: Record<string, MarketIdentity>;
  /**
   * The drawn areas (harness/data/areas/areas.geojson): a hand-made refinement over the zones, each with the kits its
   * own sheet-backed profile may draw. Inside a drawn area and its blend band these kits are allowed beside the zone's.
   */
  areas: Record<string, { kits: string[]; why: string }>;
}

export interface Zone {
  /** "<district>/<zone id of the district file>". */
  id: string;
  district: string;
  local: string;
  block: string | null;
  name: string;
  type: string;
  set: string;
  archetype: string;
  rings: XZ[][];
  /** The most floors the generator may draw here (P2-657): the lower of the set's and the district's cap; absent: none. */
  maxFloors?: number;
}
export interface Belt {
  a: string;
  b: string;
  widthM: number;
  why: string;
}
export interface ZoneMapFile {
  _doc: string;
  version: number;
  cell_m: number;
  fill_m: number;
  min_zone_ha: number;
  belt_m: number;
  district_belt_m: number;
  pilot: string[];
  districts: { id: string; name: string; pilot: boolean; ring: XZ[] }[];
  zones: Zone[];
  belts: Belt[];
  districtBelts: Belt[];
  /** Building set id to its archetype, strays archetype, kits and colour (a copy of the bible, so the bake reads one file). */
  sets: Record<string, { name: string; archetype: string; strays: string | null; kits: string[]; landmarks: string[]; species: string[]; never: string[]; colour: string }>;
  /** Drawn area id to the kits its own profile may draw (a copy of the bible's `areas`). */
  areas: Record<string, string[]>;
  summary?: Record<string, unknown>;
}

const r1 = (v: number): number => Math.round(v * 10) / 10 + 0;

/** The building set of a design type: a hand override of the zone first, then the first set whose pattern matches. */
export function resolveSet(bible: Bible, type: string, zoneKey?: string): string | null {
  if (zoneKey !== undefined) {
    const o = bible.zone_overrides[zoneKey];
    if (o) return o.set;
  }
  for (const s of bible.sets) for (const m of s.match) if (new RegExp(m, 'i').test(type)) return s.id;
  return null;
}

/** km of the design frame (x east, y north) to bake metres (x east, -z north). */
export const designToBake = (p: readonly [number, number]): XZ => [r1(p[0] * 1000), r1(-p[1] * 1000)];

export interface ZoneMapInput {
  districts: readonly DesignDistrict[];
  /** District outlines of the map design (km). */
  outlines: readonly { id: string; name: string; poly: readonly [number, number][] }[];
  bible: Bible;
}

/** The zone map file from the district files and the bible. `problems` lists what does not resolve. */
export function buildZoneMap(input: ZoneMapInput): { map: ZoneMapFile; problems: string[] } {
  const { bible } = input;
  const problems: string[] = [];
  const sets = new Map(bible.sets.map((s) => [s.id, s]));
  const zones: Zone[] = [];
  const belts: Belt[] = [];
  const districtBelts: Belt[] = [];
  const ids = new Set(input.districts.map((d) => d.district));
  for (const d of input.districts) {
    const local = new Set(d.zones.map((z) => z.id));
    for (const z of d.zones) {
      const key = `${d.district}/${z.id}`;
      const set = resolveSet(bible, z.type, key);
      if (!set || !sets.has(set)) {
        problems.push(`${key}: type "${z.type}" resolves to no building set`);
        continue;
      }
      if (!(bible.districts[d.district]?.building_set ?? []).includes(set)) problems.push(`${key}: set ${set} is not in the building set of district ${d.district}`);
      const caps = [(sets.get(set) as BuildingSet).max_floors, bible.districts[d.district]?.max_floors].filter((v): v is number => typeof v === 'number');
      zones.push({ id: key, district: d.district, local: z.id, block: z.block, name: z.name || z.id, type: z.type, set, archetype: (sets.get(set) as BuildingSet).archetype, rings: z.rings.map((r) => r.map(designToBake)), ...(caps.length ? { maxFloors: Math.min(...caps) } : {}) });
    }
    for (const b of d.belts) {
      if (local.has(b.a) && local.has(b.b)) belts.push({ a: `${d.district}/${b.a}`, b: `${d.district}/${b.b}`, widthM: b.widthM, why: b.why });
      else if (b.a === d.district && ids.has(b.b)) districtBelts.push({ a: b.a, b: b.b, widthM: b.widthM, why: b.why });
      else problems.push(`${d.district}: belt ${b.a} to ${b.b} names no zone or district`);
    }
  }
  for (const k of Object.keys(bible.zone_overrides)) if (!zones.some((z) => z.id === k)) problems.push(`zone_overrides: ${k} is no zone of the district files`);
  const outSets: ZoneMapFile['sets'] = {};
  for (const s of bible.sets) outSets[s.id] = { name: s.name, archetype: s.archetype, strays: s.strays ?? null, kits: s.kits, landmarks: s.landmarks ?? [], species: s.planting.species, never: s.props.never, colour: s.colour };
  return {
    map: {
      _doc: 'The district zone map (P2-121): the building zones and blend belts of the final map\'s district files (harness/design/map/roads/districts/<ID>.json) in bake metres (origin India Gate, +x east, -z north), each zone with its building set of the district bible (harness/data/districts.json `bible`) and the archetype the generator follows there. Generated by `node tools/bake/areas/zonemap.mjs --write`; do not edit by hand: a wrong zone is curated in the bible (`zone_overrides`) or in the map design. The bake reads it through tools/bake/areas/zonemap.ts ZoneField: a block zone lies over a ground zone, gaps go to the nearest zone within fill_m, patches of one set under min_zone_ha merge into their neighbour. belts: the width over which the weights of two zones shift (0 = a seam with a visible reason, or one set on both sides); a pair the design does not list takes belt_m inside a district and the district belt (else district_belt_m) across two. rule_cells.json beside this file stays the OSM rule grid of P2-004: the access model reads it (who may use a road is part of the signed road map) and it is the fallback where no zone is. `summary` is the evidence the zone archetypes cite: footprints and OSM levels of the bake inside the zones of each archetype.',
      version: 1, cell_m: 10, fill_m: 600, min_zone_ha: bible.min_zone_ha, belt_m: bible.belt_m, district_belt_m: bible.district_belt_m, pilot: bible.pilot,
      districts: input.outlines.map((o) => ({ id: o.id, name: o.name, pilot: bible.pilot.includes(o.id), ring: o.poly.map(designToBake) })),
      zones, belts, districtBelts, sets: outSets, areas: Object.fromEntries(Object.entries(bible.areas ?? {}).map(([k, v]) => [k, v.kits])),
    },
    problems,
  };
}

// ------------------------------------------------------------------ the field

const inRing = (x: number, z: number, ring: readonly XZ[]): boolean => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as XZ;
    const b = ring[j] as XZ;
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

/** Whether a point lies in a zone as drawn: inside an odd number of its rings. */
export function inZoneRings(x: number, z: number, rings: readonly (readonly XZ[])[]): boolean {
  let c = false;
  for (const r of rings) if (inRing(x, z, r)) c = !c;
  return c;
}

export interface ZoneWeight {
  zone: number;
  w: number;
}
export interface SliverMerge {
  set: string;
  zone: string;
  into: string;
  ha: number;
  x: number;
  z: number;
}

export class ZoneField {
  readonly map: ZoneMapFile;
  readonly zones: readonly Zone[];
  readonly cellM: number;
  readonly x0: number;
  readonly z0: number;
  readonly w: number;
  readonly h: number;
  /** The home zone of every cell (index into zones, -1 where no zone is within fill_m). */
  readonly home: Int16Array;
  /** The zone the design draws at every cell before gaps and slivers (-1 where it draws none). */
  readonly drawn: Int16Array;
  /** Steps (cells, 4-neighbour) to the nearest cell of another zone, capped. */
  private readonly toEdge: Uint8Array;
  readonly merges: SliverMerge[] = [];
  /** Cells no zone covered, taken by the nearest zone (count), and the farthest such cell (m). */
  readonly filled = { cells: 0, maxM: 0 };
  private readonly widths = new Map<string, number>();
  private readonly districtWidths = new Map<string, number>();
  private readonly setOf: Int16Array;
  private readonly setIds: string[];
  private readonly reachCells: number;
  readonly maxBeltM: number;

  constructor(map: ZoneMapFile) {
    this.map = map;
    this.zones = map.zones;
    const c = (this.cellM = map.cell_m);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const z of map.zones) for (const r of z.rings) for (const p of r) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minZ = Math.min(minZ, p[1]);
      maxZ = Math.max(maxZ, p[1]);
    }
    if (!Number.isFinite(minX)) minX = maxX = minZ = maxZ = 0;
    this.x0 = Math.floor((minX - map.fill_m) / c) * c;
    this.z0 = Math.floor((minZ - map.fill_m) / c) * c;
    this.w = Math.ceil((maxX + map.fill_m - this.x0) / c) + 1;
    this.h = Math.ceil((maxZ + map.fill_m - this.z0) / c) + 1;
    const n = this.w * this.h;
    const home = (this.home = new Int16Array(n).fill(-1));
    this.setIds = Object.keys(map.sets);
    this.setOf = new Int16Array(map.zones.length);
    map.zones.forEach((z, i) => {
      this.setOf[i] = this.setIds.indexOf(z.set);
    });
    // the district of every cell (its outline), so a zone never takes ground inside another district's outline from that district's own zone
    const dIndex = new Map(map.districts.map((d, i) => [d.id, i]));
    const dist = new Int8Array(n).fill(-1);
    map.districts.forEach((d, i) => this.scan([d.ring], (k) => {
      if (dist[k] === -1) dist[k] = i;
    }));
    const zoneDistrict = map.zones.map((z) => dIndex.get(z.district) ?? -1);
    // ground zones in file order, then block zones: the later one lies on top
    const order = [...map.zones.keys()].filter((i) => (map.zones[i] as Zone).block === null).concat([...map.zones.keys()].filter((i) => (map.zones[i] as Zone).block !== null));
    for (const i of order) {
      const zd = zoneDistrict[i] as number;
      this.scan((map.zones[i] as Zone).rings, (k) => {
        const cur = home[k] as number;
        const cd = dist[k] as number;
        if (cur >= 0 && cd >= 0 && cd !== zd && zoneDistrict[cur] === cd) return;
        home[k] = i;
      });
    }
    this.drawn = home.slice();
    this.fillGaps(Math.round(map.fill_m / c));
    this.mergeSlivers(map.min_zone_ha);
    for (const b of map.belts) this.widths.set(pairKey(b.a, b.b), b.widthM);
    for (const b of map.districtBelts) this.districtWidths.set(pairKey(b.a, b.b), Math.max(b.widthM, this.districtWidths.get(pairKey(b.a, b.b)) ?? 0));
    this.maxBeltM = Math.max(map.belt_m, map.district_belt_m, ...map.belts.map((b) => b.widthM), ...map.districtBelts.map((b) => b.widthM));
    this.reachCells = Math.ceil(this.maxBeltM / 2 / c) + 1;
    this.toEdge = this.edgeSteps(Math.min(250, Math.ceil(this.reachCells * 1.5) + 2));
  }

  /** Calls `paint` with the index of every cell whose centre lies in the rings (even-odd). */
  private scan(rings: readonly (readonly XZ[])[], paint: (k: number) => void): void {
    const c = this.cellM;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const r of rings) for (const p of r) {
      minZ = Math.min(minZ, p[1]);
      maxZ = Math.max(maxZ, p[1]);
    }
    const j0 = Math.max(0, Math.floor((minZ - this.z0) / c));
    const j1 = Math.min(this.h - 1, Math.ceil((maxZ - this.z0) / c));
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const z = this.z0 + (j + 0.5) * c;
      xs.length = 0;
      for (const r of rings) {
        for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
          const a = r[i] as XZ;
          const b = r[k] as XZ;
          if (a[1] > z !== b[1] > z) xs.push(((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]);
        }
      }
      xs.sort((p, q) => p - q);
      for (let s = 0; s + 1 < xs.length; s += 2) {
        const i0 = Math.max(0, Math.ceil(((xs[s] as number) - this.x0) / c - 0.5));
        const i1 = Math.min(this.w - 1, Math.floor(((xs[s + 1] as number) - this.x0) / c - 0.5));
        for (let i = i0; i <= i1; i++) paint(j * this.w + i);
      }
    }
  }

  /** Cells no zone holds take the nearest zone, up to `steps` cells away (a breadth-first fill from every zone at once). */
  private fillGaps(steps: number): void {
    const { w, h, home } = this;
    let front: number[] = [];
    for (let k = 0; k < home.length; k++) if ((home[k] as number) >= 0) front.push(k);
    for (let s = 1; s <= steps && front.length; s++) {
      const next: number[] = [];
      for (const k of front) {
        const i = k % w;
        const j = (k - i) / w;
        const v = home[k] as number;
        if (i > 0 && home[k - 1] === -1) { home[k - 1] = v; next.push(k - 1); }
        if (i < w - 1 && home[k + 1] === -1) { home[k + 1] = v; next.push(k + 1); }
        if (j > 0 && home[k - w] === -1) { home[k - w] = v; next.push(k - w); }
        if (j < h - 1 && home[k + w] === -1) { home[k + w] = v; next.push(k + w); }
      }
      if (next.length) {
        this.filled.cells += next.length;
        this.filled.maxM = s * this.cellM;
      }
      front = next;
    }
  }

  /** Connected patches of one building set smaller than `minHa` join the neighbouring zone they share the longest edge with. */
  private mergeSlivers(minHa: number): void {
    const { w, h, home, setOf } = this;
    const minCells = (minHa * 10000) / (this.cellM * this.cellM);
    for (let pass = 0; pass < 4; pass++) {
      const seen = new Uint8Array(home.length);
      let merged = 0;
      for (let start = 0; start < home.length; start++) {
        if (seen[start] || (home[start] as number) < 0) continue;
        const set = setOf[home[start] as number] as number;
        const cells: number[] = [start];
        seen[start] = 1;
        const border = new Map<number, number>();
        let open = false;
        for (let q = 0; q < cells.length; q++) {
          const k = cells[q] as number;
          const i = k % w;
          const j = (k - i) / w;
          const look = (m: number, ok: boolean): void => {
            if (!ok) return;
            const v = home[m] as number;
            if (v < 0) {
              open = true;
              return;
            }
            if (setOf[v] === set) {
              if (!seen[m]) {
                seen[m] = 1;
                cells.push(m);
              }
            } else border.set(v, (border.get(v) ?? 0) + 1);
          };
          look(k - 1, i > 0);
          look(k + 1, i < w - 1);
          look(k - w, j > 0);
          look(k + w, j < h - 1);
        }
        if (cells.length >= minCells || !border.size) continue;
        // a patch on the rim of the map (open ground beyond it) is the end of the data, not speckle
        if (open && cells.length >= minCells / 2) continue;
        let best = -1;
        let bestN = 0;
        for (const [v, cnt] of [...border.entries()].sort((a, b) => a[0] - b[0])) if (cnt > bestN) { best = v; bestN = cnt; }
        const from = this.zones[home[start] as number] as Zone;
        let sx = 0;
        let sz = 0;
        for (const k of cells) {
          sx += k % w;
          sz += (k - (k % w)) / w;
          home[k] = best;
        }
        this.merges.push({ set: from.set, zone: from.id, into: (this.zones[best] as Zone).id, ha: Math.round((cells.length * this.cellM * this.cellM) / 100) / 100, x: Math.round(this.x0 + (sx / cells.length + 0.5) * this.cellM), z: Math.round(this.z0 + (sz / cells.length + 0.5) * this.cellM) });
        merged++;
      }
      if (!merged) break;
    }
  }

  /** Steps to the nearest cell of another zone (4-neighbour), capped at `cap`. */
  private edgeSteps(cap: number): Uint8Array {
    const { w, h, home } = this;
    const out = new Uint8Array(home.length).fill(cap);
    let front: number[] = [];
    for (let k = 0; k < home.length; k++) {
      const i = k % w;
      const j = (k - i) / w;
      const v = home[k];
      if ((i > 0 && home[k - 1] !== v) || (i < w - 1 && home[k + 1] !== v) || (j > 0 && home[k - w] !== v) || (j < h - 1 && home[k + w] !== v)) {
        out[k] = 1;
        front.push(k);
      }
    }
    for (let s = 2; s < cap && front.length; s++) {
      const next: number[] = [];
      for (const k of front) {
        const i = k % w;
        const j = (k - i) / w;
        if (i > 0 && (out[k - 1] as number) > s) { out[k - 1] = s; next.push(k - 1); }
        if (i < w - 1 && (out[k + 1] as number) > s) { out[k + 1] = s; next.push(k + 1); }
        if (j > 0 && (out[k - w] as number) > s) { out[k - w] = s; next.push(k - w); }
        if (j < h - 1 && (out[k + w] as number) > s) { out[k + w] = s; next.push(k + w); }
      }
      front = next;
    }
    return out;
  }

  private cell(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / this.cellM);
    const j = Math.floor((z - this.z0) / this.cellM);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }

  /** Index of the home zone of a point, -1 where the map has none. */
  homeIndex(x: number, z: number): number {
    const k = this.cell(x, z);
    return k < 0 ? -1 : (this.home[k] as number);
  }

  zoneAt(x: number, z: number): Zone | null {
    const i = this.homeIndex(x, z);
    return i < 0 ? null : (this.zones[i] as Zone);
  }

  /** The belt width between two zones (m): the design's, else the default of the bible; 0 for one set on both sides. */
  beltOf(a: number, b: number): number {
    const za = this.zones[a] as Zone;
    const zb = this.zones[b] as Zone;
    const listed = this.widths.get(pairKey(za.id, zb.id));
    if (listed !== undefined) return za.set === zb.set ? 0 : listed;
    if (za.set === zb.set) return 0;
    if (za.district !== zb.district) return this.districtWidths.get(pairKey(za.district, zb.district)) ?? this.map.district_belt_m;
    return this.map.belt_m;
  }

  /** The zones with a weight at a point (the home zone first, weights sum to 1); empty where the map has no zone. */
  weightsAt(x: number, z: number): ZoneWeight[] {
    const k = this.cell(x, z);
    if (k < 0) return [];
    const hz = this.home[k] as number;
    if (hz < 0) return [];
    // far from every other zone: the home zone alone (4-neighbour steps are never shorter than the straight line)
    if ((this.toEdge[k] as number) > this.reachCells * 1.5 + 1) return [{ zone: hz, w: 1 }];
    const c = this.cellM;
    const ci = k % this.w;
    const cj = (k - ci) / this.w;
    const R = this.reachCells;
    const near = new Map<number, number>();
    for (let j = Math.max(0, cj - R); j <= Math.min(this.h - 1, cj + R); j++) {
      const dz = this.z0 + (j + 0.5) * c - z;
      for (let i = Math.max(0, ci - R); i <= Math.min(this.w - 1, ci + R); i++) {
        const v = this.home[j * this.w + i] as number;
        if (v === hz || v < 0) continue;
        const dx = this.x0 + (i + 0.5) * c - x;
        const d = Math.hypot(dx, dz);
        const cur = near.get(v);
        if (cur === undefined || d < cur) near.set(v, d);
      }
    }
    const out: ZoneWeight[] = [];
    let others = 0;
    for (const [v, dc] of [...near.entries()].sort((a, b) => a[0] - b[0])) {
      const half = this.beltOf(hz, v) / 2;
      if (half <= 0) continue;
      // to the cell's near edge, not its centre
      const d = Math.max(0, dc - c / 2);
      if (d >= half) continue;
      const share = 0.5 * (1 - d / half);
      out.push({ zone: v, w: share });
      others += share;
    }
    const scale = others > 0.66 ? 0.66 / others : 1;
    for (const o of out) o.w *= scale;
    return [{ zone: hz, w: 1 - others * scale }, ...out];
  }

  /** A seam: two zones of two building sets with no belt between them (a wall, a rail line, the river: a hard line with a visible reason). */
  isSeam(a: number, b: number): boolean {
    return a !== b && a >= 0 && b >= 0 && (this.zones[a] as Zone).set !== (this.zones[b] as Zone).set && this.beltOf(a, b) === 0;
  }

  /** Whether a seam lies between two points or beside them: one's home zone and a zone with a weight at either have a seam between them. */
  seamBetween(ax: number, az: number, bx: number, bz: number): boolean {
    const ha = this.homeIndex(ax, az);
    const hb = this.homeIndex(bx, bz);
    const near = new Set<number>([ha, hb]);
    for (const w of this.weightsAt(ax, az)) near.add(w.zone);
    for (const w of this.weightsAt(bx, bz)) near.add(w.zone);
    // a zone whose weight a seam cut off is not in either list: look at the zones round the two points too
    const c = this.cellM;
    const R = this.reachCells;
    for (const [x, z] of [[ax, az], [bx, bz]] as [number, number][]) {
      const k = this.cell(x, z);
      if (k < 0) continue;
      const ci = k % this.w;
      const cj = (k - ci) / this.w;
      for (let j = Math.max(0, cj - R); j <= Math.min(this.h - 1, cj + R); j += 2) for (let i = Math.max(0, ci - R); i <= Math.min(this.w - 1, ci + R); i += 2) {
        if (Math.hypot((i - ci) * c, (j - cj) * c) <= R * c) near.add(this.home[j * this.w + i] as number);
      }
    }
    for (const v of near) if (this.isSeam(ha, v) || this.isSeam(hb, v)) return true;
    return false;
  }

  /** The archetypes at a point with their weights, as the generator's profile keys ("rule:<archetype>"), summing to 1. */
  archetypeMix(x: number, z: number, strays = false): Map<string, number> {
    const out = new Map<string, number>();
    for (const zw of this.weightsAt(x, z)) {
      const zone = this.zones[zw.zone] as Zone;
      // `strays`: for a building the map already has, a set whose archetype generates nothing names the archetype it follows
      const key = `rule:${(strays ? this.map.sets[zone.set]?.strays : null) ?? zone.archetype}`;
      out.set(key, (out.get(key) ?? 0) + zw.w);
    }
    return out;
  }

  /** The building sets with a weight at a point (the home zone's first). */
  setsAt(x: number, z: number): string[] {
    const out: string[] = [];
    for (const zw of this.weightsAt(x, z)) {
      const s = (this.zones[zw.zone] as Zone).set;
      if (!out.includes(s)) out.push(s);
    }
    return out;
  }

  /** Where the home zone's archetype generates nothing: the profile key a building the map has there follows, or null. */
  strayKey(x: number, z: number): string | null {
    const zone = this.zoneAt(x, z);
    const s = zone ? this.map.sets[zone.set]?.strays : null;
    return s ? `rule:${s}` : null;
  }

  /** Area of each zone on the raster (ha), by zone index. */
  areasHa(): number[] {
    const out = new Array<number>(this.zones.length).fill(0);
    for (let k = 0; k < this.home.length; k++) {
      const v = this.home[k] as number;
      if (v >= 0) out[v] = (out[v] as number) + 1;
    }
    return out.map((cells) => Math.round((cells * this.cellM * this.cellM) / 100) / 100);
  }
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

// ------------------------------------------------------------------ checks on the map

export interface Patch {
  set: string;
  zone: string;
  ha: number;
  x: number;
  z: number;
}

/** Connected patches of one building set inside the pilot districts' outlines that are smaller than `minHa` (speckle). */
export function smallPatches(field: ZoneField, minHa: number): Patch[] {
  const { w, h, home, cellM } = field;
  const map = field.map;
  const pilot = map.districts.filter((d) => d.pilot);
  const inPilot = (k: number): boolean => {
    const x = field.x0 + ((k % w) + 0.5) * cellM;
    const z = field.z0 + (Math.floor(k / w) + 0.5) * cellM;
    return pilot.some((d) => inRing(x, z, d.ring));
  };
  const seen = new Uint8Array(home.length);
  const out: Patch[] = [];
  const minCells = (minHa * 10000) / (cellM * cellM);
  for (let start = 0; start < home.length; start++) {
    if (seen[start] || (home[start] as number) < 0) continue;
    const set = (field.zones[home[start] as number] as Zone).set;
    const cells: number[] = [start];
    seen[start] = 1;
    let rim = false;
    for (let q = 0; q < cells.length; q++) {
      const k = cells[q] as number;
      const i = k % w;
      const j = (k - i) / w;
      for (const [m, ok] of [[k - 1, i > 0], [k + 1, i < w - 1], [k - w, j > 0], [k + w, j < h - 1]] as [number, boolean][]) {
        if (!ok) continue;
        const v = home[m] as number;
        if (v < 0) {
          rim = true;
          continue;
        }
        if (seen[m] || (field.zones[v] as Zone).set !== set) continue;
        seen[m] = 1;
        cells.push(m);
      }
    }
    if (cells.length >= minCells || rim) continue;
    const mid = cells[Math.floor(cells.length / 2)] as number;
    if (!cells.some(inPilot)) continue;
    out.push({ set, zone: (field.zones[home[start] as number] as Zone).id, ha: Math.round((cells.length * cellM * cellM) / 100) / 100, x: Math.round(field.x0 + ((mid % w) + 0.5) * cellM), z: Math.round(field.z0 + (Math.floor(mid / w) + 0.5) * cellM) });
  }
  return out;
}

export interface ZoneDiff {
  /** Cells of the pilot districts compared, and the cell size (m). */
  cells: number;
  cellM: number;
  toleranceM: number;
  /** Cells whose home zone is not the zone the design draws there, farther than the tolerance from that zone's edge. */
  offCells: number;
  offHa: number;
  /** The farthest such cell from the edge of the zone the design draws there (m): 0 when the map equals the design. */
  maxOffM: number;
  byReason: { sliver: number; gap: number };
  /** Design belts of the pilot districts: listed, the same in the map, and the list of the ones that differ. */
  belts: { design: number; same: number; differ: string[] };
  /** Half and half on the belt lines: the largest difference of the two weights at the sampled points of belts with a width. */
  beltLine: { samples: number; maxDiff: number; off: number };
}

/** Distance from a point to the nearest edge of a set of rings (m). */
export function ringsDistance(x: number, z: number, rings: readonly (readonly XZ[])[]): number {
  let best = Infinity;
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[j] as XZ;
      const b = r[i] as XZ;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    }
  }
  return best;
}

/**
 * The zone map against the district files of the pilot (acceptance 8): every cell of the pilot districts whose home
 * zone differs from the zone the design draws there counts when it lies more than `toleranceM` inside that zone; the
 * belts are compared pair by pair and the weights are sampled on the belt lines.
 */
export function diffAgainstDesign(field: ZoneField, design: readonly DesignDistrict[], toleranceM = 25): ZoneDiff {
  const { w, home, drawn, cellM } = field;
  const pilotIds = new Set(field.map.pilot);
  const index = new Map(field.zones.map((z, i) => [z.id, i]));
  let cells = 0;
  let offCells = 0;
  let maxOff = 0;
  const merged = new Set(field.merges.map((m) => m.zone));
  const byReason = { sliver: 0, gap: 0 };
  for (let k = 0; k < home.length; k++) {
    const d = drawn[k] as number;
    if (d < 0 || !pilotIds.has((field.zones[d] as Zone).district)) continue;
    cells++;
    if (home[k] === d) continue;
    const x = field.x0 + ((k % w) + 0.5) * cellM;
    const z = field.z0 + (Math.floor(k / w) + 0.5) * cellM;
    const dist = ringsDistance(x, z, (field.zones[d] as Zone).rings);
    if (dist <= toleranceM) continue;
    offCells++;
    maxOff = Math.max(maxOff, dist);
    if (merged.has((field.zones[d] as Zone).id)) byReason.sliver++;
    else byReason.gap++;
  }
  const differ: string[] = [];
  let listed = 0;
  let same = 0;
  let samples = 0;
  let maxDiff = 0;
  let off = 0;
  for (const dd of design) {
    if (!pilotIds.has(dd.district)) continue;
    for (const b of dd.belts) {
      const ia = index.get(`${dd.district}/${b.a}`);
      const ib = index.get(`${dd.district}/${b.b}`);
      if (ia === undefined || ib === undefined) continue;
      listed++;
      const za = field.zones[ia] as Zone;
      const zb = field.zones[ib] as Zone;
      const got = field.beltOf(ia, ib);
      const want = za.set === zb.set ? 0 : b.widthM;
      if (got === want) same++;
      else differ.push(`${za.id} to ${zb.id}: design ${b.widthM} m, map ${got} m`);
      if (!want || !b.line) continue;
      // on the line the two zones weigh the same where both are at home on their side of it
      for (let s = 2; s + 2 < b.line.length; s += 4) {
        // the ends of a run of the line reach past the shared edge (the design samples within 30 m): the middle counts
        const near = (i: number, j: number): boolean => Math.hypot((b.line as [number, number][])[i]![0] - (b.line as [number, number][])[j]![0], (b.line as [number, number][])[i]![1] - (b.line as [number, number][])[j]![1]) < 0.04;
        if (!near(s - 2, s - 1) || !near(s - 1, s) || !near(s, s + 1) || !near(s + 1, s + 2)) continue;
        const p = designToBake(b.line[s] as [number, number]);
        const ws = field.weightsAt(p[0], p[1]);
        const wa = ws.find((v) => v.zone === ia)?.w ?? 0;
        const wb = ws.find((v) => v.zone === ib)?.w ?? 0;
        if (wa <= 0 || wb <= 0 || ws.length > 2) continue; // a third zone meets here, or a block zone lies over the line
        samples++;
        const dlt = Math.abs(wa - wb);
        maxDiff = Math.max(maxDiff, dlt);
        if (dlt > (2 * (toleranceM + cellM)) / want) off++;
      }
    }
  }
  return { cells, cellM, toleranceM, offCells, offHa: Math.round((offCells * cellM * cellM) / 100) / 100, maxOffM: Math.round(maxOff), byReason, belts: { design: listed, same, differ }, beltLine: { samples, maxDiff: Math.round(maxDiff * 1000) / 1000, off } };
}
