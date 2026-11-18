// The material audit's bake gate (P2-083, STYLE_BIBLE.md "Hard rule: every surface is a material"). The bake names the
// material of every face it writes into a tile (cutter.ts MATERIAL_ORDER); the game draws each name with the library
// material the registry game/data/materials.json gives it (`tile`, and `tile_cover` where a tile folder has the plots
// cover). This gate reads the registry and fails the bake, before a tile is written, when a name the tiles may carry
// would draw as a flat colour: no library material, no albedo detail layer, no wear layer, or no depth layer that the
// registry does not list as debt. The only exceptions are the registry's named ones (an entry with `exempt` and its
// reason: light emitters, light and haze overlays, people). What a frame really shows is measured in the game
// (verify --only material_audit, part of verify --quick); this is the part that needs no frame. Pure: the driver
// reads the file (main.ts readMaterialRegistry); tests in materialgate.test.ts.
import type { InvariantResult } from '../report/health.ts';

export interface MaterialEntry {
  class?: string;
  family?: string;
  detail?: string;
  depth?: string;
  wear?: readonly string[];
  tile?: readonly string[];
  tile_cover?: readonly string[];
  exempt?: string;
  debt?: Readonly<Record<string, string>>;
}

export interface MaterialRegistry {
  materials: Readonly<Record<string, MaterialEntry>>;
}

export const MATERIAL_GATE_ID = 'MAT-01.tile_materials_are_library_materials';
const DETAIL = ['procedural', 'image', 'both'];

/** What is wrong with one registry entry as a drawn surface, [] when it carries every layer (or is a named exception). */
export function entryProblems(id: string, e: MaterialEntry): string[] {
  if (e.exempt !== undefined) return e.exempt.trim().length >= 12 ? [] : [`${id}: an exception must say why`];
  const out: string[] = [];
  const debt = e.debt ?? {};
  if (!DETAIL.includes(e.detail ?? '')) out.push(`${id}: a flat colour (no albedo detail layer)`);
  if (!(e.wear ?? []).length && debt.wear === undefined) out.push(`${id}: no wear layer`);
  if ((e.depth ?? 'none') === 'none' && debt.depth === undefined) out.push(`${id}: no depth layer`);
  return out;
}

/** The problems of the tile material names against the registry: one sentence each, [] when every name is covered. */
export function materialGateProblems(reg: MaterialRegistry, names: readonly string[]): string[] {
  const by = new Map<string, string[]>();
  for (const [id, e] of Object.entries(reg.materials)) {
    for (const n of [...(e.tile ?? []), ...(e.tile_cover ?? [])]) by.set(n, [...(by.get(n) ?? []), id]);
  }
  const out: string[] = [];
  for (const name of names) {
    const ids = by.get(name) ?? [];
    if (!ids.length) {
      out.push(`tile material '${name}' has no library material (it would draw as a flat colour)`);
      continue;
    }
    for (const id of ids) for (const p of entryProblems(id, reg.materials[id] as MaterialEntry)) out.push(`tile material '${name}': ${p}`);
  }
  return out;
}

/**
 * The bake invariant. `hasGame`: the root holds the game (game/project.godot); a root without it (a scratch root of a
 * test) has no registry to check and passes, a game without its registry fails.
 */
export function materialInvariant(reg: MaterialRegistry | null, names: readonly string[], hasGame = true): InvariantResult {
  if (reg === null) {
    return hasGame
      ? { id: MATERIAL_GATE_ID, ok: false, detail: 'game/data/materials.json is missing: the material library registry' }
      : { id: MATERIAL_GATE_ID, ok: true, detail: 'no game under this root: not checked' };
  }
  const problems = materialGateProblems(reg, names);
  return problems.length
    ? { id: MATERIAL_GATE_ID, ok: false, detail: `${problems.length} problems: ${problems.slice(0, 6).join('; ')}` }
    : { id: MATERIAL_GATE_ID, ok: true, detail: `${names.length} tile material names, each a library material with detail, depth and wear (or a named exception)` };
}
