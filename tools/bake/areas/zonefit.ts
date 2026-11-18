// The zone-fit check (P2-121; audit plan S14, S15): what stands in a zone belongs to the zone.
//
// - A building: the kit that draws its type (game/world/kits/kits.json `types`) is a kit of a building set with a
//   weight at its centre (the home zone's set, and inside a belt the neighbour's), or a kit of a drawn area with a
//   weight there (the bible's `areas`: a drawn area is a hand-made refinement over the zones, with its own sheet). A
//   place of worship is exempt: it comes from the map or the registry and is a plain shell.
// - A plot piece (tools/plots: parked vehicles, stands, heaps, benches, walls, hedges): its kind is not on the `never`
//   list of every set with a weight there.
// - A tree: its species is on the planting list of a set with a weight there, or one the drawn area it stands in
//   names. A tree the map names by species (OSM) is a real tree and is not checked.
// - A layout study's facts (harness/design/areas/<area>_layout_facts.json, P2-147): each checkable fact holds inside
//   its area's outline.
// The bake runs the building part and the facts on buildings (areastage.ts, invariants ZONE-01 and ZONE-02); the plot
// pass and the vegetation pass run theirs on what they place. Pure.
import type { ZoneField } from './zonemap.ts';

export interface FitFailure {
  kind: 'building' | 'prop' | 'plant' | 'fact';
  id: string;
  x: number;
  z: number;
  zone: string;
  set: string;
  what: string;
}

export interface FitResult {
  checked: number;
  /** Things that stand where the map has no zone (not checked). */
  noZone: number;
  failures: FitFailure[];
  /** Checked things by the building set of their home zone. */
  bySet: Record<string, number>;
}

export interface FitBuilding {
  id: string;
  x: number;
  z: number;
  type: string;
  floors: number;
  worship?: boolean;
}
export interface FitProp {
  kind: string;
  x: number;
  z: number;
}
export interface FitPlant {
  species: string;
  x: number;
  z: number;
}

const r1 = (v: number): number => Math.round(v * 10) / 10 + 0;
/** Sixteen points round a place: eight directions at half and at the whole of a tolerance. */
const NEAR: [number, number][] = [0.5, 1].flatMap((r) => [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, z]) => [(x as number) * r, (z as number) * r] as [number, number]));
const empty = (): FitResult => ({ checked: 0, noZone: 0, failures: [], bySet: {} });

/** Buildings against the kits of their zone. `kitOf`: building type to kit id. */
export function buildingFit(buildings: Iterable<FitBuilding>, field: ZoneField, kitOf: Readonly<Record<string, string>>, areaKits?: (x: number, z: number) => readonly string[]): FitResult {
  const out = empty();
  for (const b of buildings) {
    if (b.worship) continue;
    const zone = field.zoneAt(b.x, b.z);
    if (!zone) {
      out.noZone++;
      continue;
    }
    out.checked++;
    out.bySet[zone.set] = (out.bySet[zone.set] ?? 0) + 1;
    const kit = kitOf[b.type];
    const sets = field.setsAt(b.x, b.z);
    if (kit !== undefined && sets.some((s) => field.map.sets[s]?.kits.includes(kit))) continue;
    // a drawn area with a weight here brings the kits of its own profile (the bible's `areas`)
    const extra = areaKits ? areaKits(b.x, b.z) : [];
    if (kit !== undefined && extra.includes(kit)) continue;
    out.failures.push({ kind: 'building', id: b.id, x: r1(b.x), z: r1(b.z), zone: zone.id, set: zone.set, what: `a ${b.type} (kit ${kit ?? 'none'}) in ${zone.name}: the set ${sets.join(' and ')} allows ${[...new Set([...sets.flatMap((s) => field.map.sets[s]?.kits ?? []), ...extra])].join(', ')}` });
  }
  return out;
}

/** Plot pieces against the prop recipe of their zone. */
export function propFit(props: Iterable<FitProp>, field: ZoneField): FitResult {
  const out = empty();
  for (const p of props) {
    const zone = field.zoneAt(p.x, p.z);
    if (!zone) {
      out.noZone++;
      continue;
    }
    out.checked++;
    out.bySet[zone.set] = (out.bySet[zone.set] ?? 0) + 1;
    const sets = field.setsAt(p.x, p.z);
    if (sets.some((s) => !(field.map.sets[s]?.never ?? []).includes(p.kind))) continue;
    out.failures.push({ kind: 'prop', id: p.kind, x: r1(p.x), z: r1(p.z), zone: zone.id, set: zone.set, what: `a ${p.kind} in ${zone.name}: the prop recipe of ${sets.join(' and ')} never has one` });
  }
  return out;
}

/** Trees against the planting of their zone. */
export function plantFit(plants: Iterable<FitPlant>, field: ZoneField, areaSpecies?: (x: number, z: number) => readonly string[], nearM = 0): FitResult {
  const out = empty();
  for (const p of plants) {
    const zone = field.zoneAt(p.x, p.z);
    if (!zone) {
      out.noZone++;
      continue;
    }
    out.checked++;
    out.bySet[zone.set] = (out.bySet[zone.set] ?? 0) + 1;
    const sets = field.setsAt(p.x, p.z);
    if (sets.some((s) => (field.map.sets[s]?.species ?? []).includes(p.species))) continue;
    // inside a drawn area the species its own profile names may stand too
    if (areaSpecies && areaSpecies(p.x, p.z).includes(p.species)) continue;
    // a tree is planted with the species picked for its block of ground (the vegetation pass looks an area up once
    // per 10 m block), so on a zone line the planting of the zone up to `nearM` away counts
    if (nearM > 0 && NEAR.some(([dx, dz]) => field.setsAt(p.x + dx * nearM, p.z + dz * nearM).some((s) => (field.map.sets[s]?.species ?? []).includes(p.species)) || (areaSpecies?.(p.x + dx * nearM, p.z + dz * nearM).includes(p.species) ?? false))) continue;
    out.failures.push({ kind: 'plant', id: p.species, x: r1(p.x), z: r1(p.z), zone: zone.id, set: zone.set, what: `a ${p.species} in ${zone.name}: the planting of ${sets.join(' and ')} is ${[...new Set(sets.flatMap((s) => field.map.sets[s]?.species ?? []))].join(', ')}` });
  }
  return out;
}

// ------------------------------------------------------------------ layout study facts

/** What a fact checks. A fact with no check is listed and waits for a check of its own. */
export type FactCheck =
  | { kind: 'only_kits'; kits: string[] }
  | { kind: 'no_types'; types: string[] }
  | { kind: 'max_floors'; floors: number }
  | { kind: 'no_props'; kinds: string[] }
  | { kind: 'only_species'; species: string[] }
  | { kind: 'no_species'; species: string[] };

export interface Fact {
  id: string;
  /** The fact as the layout study says it. */
  text: string;
  /** The section of the study, or the owner's message, it comes from. */
  source: string;
  check: FactCheck | null;
}

export interface FactsFile {
  _doc?: string;
  /** The drawn area (harness/data/areas/areas.geojson id) the facts hold in. */
  area: string;
  study: string;
  facts: Fact[];
}

export const FACT_KINDS = ['only_kits', 'no_types', 'max_floors', 'no_props', 'only_species', 'no_species'] as const;

/** Problems of a facts file itself. */
export function checkFactsFile(f: FactsFile, label: string, areaIds: ReadonlySet<string>): string[] {
  const out: string[] = [];
  if (!areaIds.has(f.area)) out.push(`${label}: area ${f.area} is no drawn area`);
  if (typeof f.study !== 'string' || !f.study.endsWith('_layout.md')) out.push(`${label}: study must name the layout study file`);
  const seen = new Set<string>();
  for (const fact of f.facts ?? []) {
    if (!fact.id || seen.has(fact.id)) out.push(`${label}: fact id "${fact.id}" is missing or twice`);
    seen.add(fact.id);
    if (!fact.text || fact.text.length < 12 || !fact.source) out.push(`${label}: fact ${fact.id} needs its text and its source`);
    if (fact.check !== null && !(FACT_KINDS as readonly string[]).includes(fact.check?.kind)) out.push(`${label}: fact ${fact.id} has an unknown check kind`);
  }
  if (!(f.facts ?? []).length) out.push(`${label}: no facts`);
  return out;
}

export interface FactInput {
  buildings?: Iterable<FitBuilding>;
  props?: Iterable<FitProp>;
  plants?: Iterable<FitPlant>;
  kitOf?: Readonly<Record<string, string>>;
}

/**
 * Breaches of the facts of the layout studies. `inArea(area, x, z)`: whether a point lies in a drawn area. A fact is
 * checked on the kinds of things the caller gives (the bake gives buildings, the plot pass props, the vegetation pass
 * trees); `checked` counts the facts that had something to look at.
 */
export function factBreaches(files: readonly FactsFile[], input: FactInput, inArea: (area: string, x: number, z: number) => boolean): { facts: number; checked: number; unchecked: string[]; failures: FitFailure[] } {
  const failures: FitFailure[] = [];
  const buildings = input.buildings ? [...input.buildings] : null;
  const props = input.props ? [...input.props] : null;
  const plants = input.plants ? [...input.plants] : null;
  let facts = 0;
  let checked = 0;
  const unchecked: string[] = [];
  for (const file of files) {
    for (const fact of file.facts) {
      facts++;
      const c = fact.check;
      if (!c) {
        unchecked.push(`${file.area}/${fact.id}`);
        continue;
      }
      const fail = (id: string, x: number, z: number, what: string): void => {
        failures.push({ kind: 'fact', id: `${file.area}/${fact.id}`, x: r1(x), z: r1(z), zone: file.area, set: '', what: `${what} breaks the layout study fact "${fact.text}" (${fact.source}); it is ${id}` });
      };
      const here = <T extends { x: number; z: number }>(list: readonly T[]): T[] => list.filter((t) => inArea(file.area, t.x, t.z));
      if (c.kind === 'only_kits' || c.kind === 'no_types' || c.kind === 'max_floors') {
        if (!buildings) continue;
        checked++;
        for (const b of here(buildings)) {
          if (b.worship) continue;
          if (c.kind === 'only_kits' && !c.kits.includes(input.kitOf?.[b.type] ?? '')) fail(b.id, b.x, b.z, `a ${b.type} (kit ${input.kitOf?.[b.type] ?? 'none'})`);
          else if (c.kind === 'no_types' && c.types.includes(b.type)) fail(b.id, b.x, b.z, `a ${b.type}`);
          else if (c.kind === 'max_floors' && b.floors > c.floors) fail(b.id, b.x, b.z, `a building of ${b.floors} floors`);
        }
      } else if (c.kind === 'no_props') {
        if (!props) continue;
        checked++;
        for (const p of here(props)) if (c.kinds.includes(p.kind)) fail(p.kind, p.x, p.z, `a ${p.kind}`);
      } else {
        if (!plants) continue;
        checked++;
        for (const p of here(plants)) {
          if (c.kind === 'only_species' ? !c.species.includes(p.species) : c.species.includes(p.species)) fail(p.species, p.x, p.z, `a ${p.species}`);
        }
      }
    }
  }
  return { facts, checked, unchecked, failures };
}

/** The record a pass writes (harness/reports/map/zoning/fit_<part>.json) and the dashboard reads. */
export interface FitRecord {
  part: 'buildings' | 'props' | 'plants';
  stage: string;
  checked: number;
  noZone: number;
  failures: number;
  bySet: Record<string, number>;
  facts: { files: number; facts: number; checked: number; unchecked: string[]; failures: number };
  /** The first failures (all of them are counted). */
  list: FitFailure[];
}

export function fitRecord(part: FitRecord['part'], stage: string, fit: FitResult, facts: { files: number; facts: number; checked: number; unchecked: string[]; failures: FitFailure[] }): FitRecord {
  return {
    part, stage, checked: fit.checked, noZone: fit.noZone, failures: fit.failures.length, bySet: Object.fromEntries(Object.entries(fit.bySet).sort((a, b) => (a[0] < b[0] ? -1 : 1))),
    facts: { files: facts.files, facts: facts.facts, checked: facts.checked, unchecked: facts.unchecked, failures: facts.failures.length }, list: [...fit.failures, ...facts.failures].slice(0, 3000),
  };
}
