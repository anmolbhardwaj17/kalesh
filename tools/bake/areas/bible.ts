// The checks of the district bible (P2-121, harness/data/districts.json `bible`): the schema of every district row
// (building set, plot pattern, street section, planting, prop recipe, target frame ids), every block and zone type
// resolves to a building set of its district, a set only allows kits its archetype draws, the drawn areas list the
// kits their profiles draw, and no two market blocks share an identity. The types and `resolveSet` are in zonemap.ts.
// Pure.
import { resolveSet } from './zonemap.ts';
import type { Bible, DistrictBible, MarketIdentity } from './zonemap.ts';

export interface BlockRow {
  id: string;
  district: string;
  name: string;
  type: string;
  schedule?: string;
  anchor?: string;
}

/** Block schedules that make a block a market (its trade, prop and activity must be its own). */
export const MARKET_SCHEDULES = ['retail', 'wholesale', 'food'] as const;

const FIELDS: (keyof DistrictBible)[] = ['name', 'building_set', 'plot_pattern', 'street_section', 'planting', 'prop_recipe', 'target_frames'];

/**
 * Every problem of the district bible (the schema of acceptance 5 and the resolution of 9). `archetypes`: archetype
 * name to the kits its mix draws; `kits` the kit ids of the game; `species` the tree ids of the vegetation model;
 * `designTypes` the zone types of every district file as [district, zone id, type]; `areaKits` drawn area id to the
 * kits its merged profile draws.
 */
export function checkBible(bible: Bible, blocks: readonly BlockRow[], designTypes: readonly [string, string, string][], archetypes: ReadonlyMap<string, readonly string[]>, kits: readonly string[], species: readonly string[], targetFrames?: ReadonlySet<string>, areaKits?: ReadonlyMap<string, readonly string[]>): string[] {
  const out: string[] = [];
  const sets = new Map(bible.sets.map((s) => [s.id, s]));
  if (sets.size !== bible.sets.length) out.push('bible.sets: a set id is listed twice');
  for (const s of bible.sets) {
    const kitsOf = archetypes.get(s.archetype);
    if (!kitsOf) out.push(`set ${s.id}: archetype ${s.archetype} has no archetype file`);
    else {
      for (const k of kitsOf) if (!s.kits.includes(k)) out.push(`set ${s.id}: its archetype ${s.archetype} draws kit ${k}, which the set does not allow`);
      if (!kitsOf.length && !s.strays) out.push(`set ${s.id}: archetype ${s.archetype} generates nothing, so the set needs a strays archetype for the buildings the map has there`);
    }
    if (s.strays !== undefined) {
      const sk = archetypes.get(s.strays);
      if (!sk || !sk.length) out.push(`set ${s.id}: strays archetype ${s.strays} has no building mix`);
      else for (const k of sk) if (!s.kits.includes(k)) out.push(`set ${s.id}: its strays archetype ${s.strays} draws kit ${k}, which the set does not allow`);
    }
    for (const k of s.kits) if (!kits.includes(k)) out.push(`set ${s.id}: kit ${k} is not in kits.json`);
    if (!s.match.length && !Object.values(bible.zone_overrides).some((o) => o.set === s.id)) out.push(`set ${s.id}: no type pattern and no zone override names it`);
    for (const m of s.match) {
      try {
        new RegExp(m, 'i');
      } catch {
        out.push(`set ${s.id}: pattern ${m} is not a regular expression`);
      }
    }
    if (!s.name || !s.plot_pattern || !s.planting?.note || !s.props?.note || !/^#[0-9a-f]{6}$/i.test(s.colour ?? '')) out.push(`set ${s.id}: needs a name, a plot pattern, planting and prop notes and a colour`);
    for (const sp of s.planting?.species ?? []) if (!species.includes(sp)) out.push(`set ${s.id}: tree species ${sp} is not in the vegetation model`);
    if (s.max_floors !== undefined && !(Number.isInteger(s.max_floors) && s.max_floors >= 1 && s.max_floors <= 60)) out.push(`set ${s.id}: max_floors must be a whole number from 1 to 60`);
  }
  const districtIds = new Set([...blocks.map((b) => b.district), ...designTypes.map((t) => t[0])]);
  for (const d of [...districtIds].sort()) {
    const row = bible.districts[d];
    if (!row) {
      out.push(`district ${d}: no row in the bible`);
      continue;
    }
    for (const f of FIELDS) {
      const v = row[f];
      if (Array.isArray(v) ? !v.length || v.some((x) => typeof x !== 'string' || !x) : typeof v !== 'string' || v.length < 3) out.push(`district ${d}: ${f} is empty`);
    }
    for (const s of row.building_set ?? []) if (!sets.has(s)) out.push(`district ${d}: building set ${s} is not a set of the bible`);
    if (row.max_floors !== undefined && !(Number.isInteger(row.max_floors) && row.max_floors >= 1 && row.max_floors <= 60)) out.push(`district ${d}: max_floors must be a whole number from 1 to 60`);
    for (const t of row.target_frames ?? []) {
      if (!new RegExp(`^${d}\\.(dawn|day|evening|night)\\.[0-9]{2}$`).test(t)) out.push(`district ${d}: target frame id ${t} is not <district>.<light>.<nn>`);
      // the board fills district by district (P2-143): a district with no row on it yet keeps its planned slots
      else if (targetFrames && [...targetFrames].some((x) => x.startsWith(`${d}.`)) && !targetFrames.has(t)) out.push(`district ${d}: target frame ${t} is not on the target board`);
    }
  }
  for (const d of Object.keys(bible.districts)) if (!districtIds.has(d)) out.push(`bible.districts: ${d} is no district of the map`);
  for (const p of bible.pilot) if (!bible.districts[p]) out.push(`bible.pilot: ${p} is no district`);
  // every block building type and every zone type resolves, to a set of its own district
  for (const b of blocks) {
    const s = resolveSet(bible, b.type, `${b.district}/${b.id}`);
    if (!s) out.push(`block ${b.id}: building type "${b.type}" resolves to no building set`);
    else if (!(bible.districts[b.district]?.building_set ?? []).includes(s)) out.push(`block ${b.id}: building type "${b.type}" resolves to ${s}, which is not in the building set of district ${b.district}`);
  }
  for (const [d, id, type] of designTypes) {
    const s = resolveSet(bible, type, `${d}/${id}`);
    if (!s) out.push(`zone ${d}/${id}: type "${type}" resolves to no building set`);
    else if (!(bible.districts[d]?.building_set ?? []).includes(s)) out.push(`zone ${d}/${id}: type "${type}" resolves to ${s}, which is not in the building set of district ${d}`);
  }
  for (const [k, o] of Object.entries(bible.zone_overrides)) {
    if (!sets.has(o.set)) out.push(`zone_overrides ${k}: ${o.set} is not a set`);
    if (!o.why || o.why.length < 20) out.push(`zone_overrides ${k}: needs its reason`);
  }
  for (const [id, a] of Object.entries(bible.areas ?? {})) {
    for (const k of a.kits) if (!kits.includes(k)) out.push(`areas ${id}: kit ${k} is not in kits.json`);
    if (!a.why || a.why.length < 20) out.push(`areas ${id}: needs its reason`);
    const drawn = areaKits?.get(id);
    if (areaKits && !drawn) out.push(`areas ${id}: no drawn area has this id`);
    for (const k of drawn ?? []) if (!a.kits.includes(k)) out.push(`areas ${id}: its profile draws kit ${k}, which the bible does not list for it`);
  }
  for (const id of areaKits?.keys() ?? []) if (!bible.areas?.[id]) out.push(`areas: the drawn area ${id} has no row in the bible`);
  out.push(...marketProblems(bible.markets, blocks));
  return out;
}

/** Market blocks: each has an identity, and no two share one (trade, prop and activity). */
export function marketProblems(markets: Readonly<Record<string, MarketIdentity>>, blocks: readonly BlockRow[]): string[] {
  const out: string[] = [];
  const ids = new Set(blocks.map((b) => b.id));
  const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const seen = new Map<string, string>();
  const one = new Map<string, Map<string, string>>([['trade', new Map()], ['prop', new Map()], ['activity', new Map()]]);
  for (const [id, m] of Object.entries(markets)) {
    if (!ids.has(id)) out.push(`markets: ${id} is no block`);
    if (!m.trade || !m.prop || !m.activity) {
      out.push(`market ${id}: needs a trade, a prop and an activity`);
      continue;
    }
    const key = `${norm(m.trade)}|${norm(m.prop)}|${norm(m.activity)}`;
    const other = seen.get(key);
    if (other) out.push(`markets ${other} and ${id} share one identity (${m.trade}; ${m.prop}; ${m.activity})`);
    seen.set(key, id);
    // one identity is three things of its own: a trade, a prop or an activity said twice is the same market twice
    for (const f of ['trade', 'prop', 'activity'] as const) {
      const map = one.get(f) as Map<string, string>;
      const prev = map.get(norm(m[f]));
      if (prev) out.push(`markets ${prev} and ${id} have the same ${f} (${m[f]})`);
      map.set(norm(m[f]), id);
    }
  }
  for (const b of blocks) if ((MARKET_SCHEDULES as readonly string[]).includes(b.schedule ?? '') && !markets[b.id]) out.push(`block ${b.id} (${b.name}) is a market block (schedule ${b.schedule}) with no market identity`);
  return out;
}
