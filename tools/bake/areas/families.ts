// The district style catalogue (P2-951): each building zone of harness/data/zones.json `districtZones` (171 zones of
// the final map) gets one of the nine common level kit families K1 to K9, or `open` for land with no building kit
// (river, rail, parks, the Ridge, open ground). The data is harness/data/areas/families.json: `setFamily` maps every
// building set of the district bible to a family, `zoneFamily` overrides it for a zone whose real buildings belong to
// another family (each with its reason), and `zones` and `counts` are the resolved table that the bake reads (written
// by tools/bake/areas/families.mjs --write). The plain masses (P2-475) take a zone's height from its family's `sizes`;
// the map scale kit recipe (P2-959) takes its pieces from the family's `kit` (code stand-ins until `kit.state` is
// `made`). Pure: no file reads here (bake purity, P2-641); the data test is families.test.mjs.

export const FAMILY_IDS = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9'] as const;
export type FamilyId = (typeof FAMILY_IDS)[number];
export const OPEN = 'open';
export type FamilyOrOpen = FamilyId | typeof OPEN;
/** The eight common level piece slots every family fills (flow audit 2026-12-03 C.4). */
export const PIECE_SLOTS = ['gf_shop', 'gf_plain', 'up_window', 'up_balcony', 'corner', 'parapet', 'roof_room', 'entry'] as const;
export const KIT_STATES = ['blockout', 'in_progress', 'made'] as const;

export interface Piece {
  slot: (typeof PIECE_SLOTS)[number];
  id: string;
  desc: string;
  w_m: [number, number];
  h_m: [number, number];
}
export interface Sizes {
  floors: { p10: number; p50: number; p90: number };
  storey_m: number;
  ground_storey_m: number;
  frontage_m: [number, number];
  depth_m: [number, number];
  setback_m: [number, number];
  parapet_m: number;
  wall_m?: [number, number];
  evidence: string;
}
export interface Family {
  name: string;
  desc: string;
  sheet: string;
  /** the hand written dated photo board and measured size sheet (harness/design/families/K<n>.md), once made */
  board?: string;
  kit: { state: (typeof KIT_STATES)[number]; asset_set: string | null; stand_in: string[]; tasks: string[] };
  sizes: Sizes;
  pieces: Piece[];
  colours: { walls: Record<string, number>; trim: string[]; evidence: string };
  roof: { type: string; parts: string[] };
  sub_kits_later: string[];
}
export interface FamiliesDoc {
  version: number;
  roofTypes: Record<string, string>;
  families: Record<FamilyId, Family>;
  setFamily: Record<string, FamilyOrOpen>;
  zoneFamily: Record<string, { family: FamilyOrOpen; why: string }>;
  zones?: Record<string, FamilyOrOpen>;
  counts?: Record<string, number>;
  drawn_ha?: Record<string, number>;
}
export interface ZoneRow {
  id: string;
  set: string;
}

const isFamilyOrOpen = (f: unknown): f is FamilyOrOpen => f === OPEN || (FAMILY_IDS as readonly string[]).includes(f as string);

/** A zone's family: its own row in `zoneFamily`, else its set's; null when its set is not in the catalogue. */
export function familyOfZone(doc: Pick<FamiliesDoc, 'setFamily' | 'zoneFamily'>, z: ZoneRow): FamilyOrOpen | null {
  const own = doc.zoneFamily[z.id];
  if (own) return own.family;
  return doc.setFamily[z.set] ?? null;
}

/** Every zone's family, in the zones' order. Throws on a zone whose set has no family. */
export function resolveZones(doc: Pick<FamiliesDoc, 'setFamily' | 'zoneFamily'>, zones: ZoneRow[]): Record<string, FamilyOrOpen> {
  const out: Record<string, FamilyOrOpen> = {};
  for (const z of zones) {
    const f = familyOfZone(doc, z);
    if (f === null) throw new Error(`zone ${z.id}: set ${z.set} has no family in families.json setFamily`);
    out[z.id] = f;
  }
  return out;
}

/** Zones per family, K1 to K9 then open, every key present. */
export function countByFamily(resolved: Record<string, FamilyOrOpen>): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries([...FAMILY_IDS, OPEN].map((k) => [k, 0]));
  for (const f of Object.values(resolved)) out[f] = (out[f] as number) + 1;
  return out;
}

/** The problems of a catalogue against the zone list and the palette words (empty when sound). */
export function checkFamilies(doc: FamiliesDoc, zones: ZoneRow[], palette: Record<string, string>): string[] {
  const p: string[] = [];
  for (const id of FAMILY_IDS) {
    const f = doc.families?.[id];
    if (!f) {
      p.push(`family ${id} missing`);
      continue;
    }
    if (!f.name || !f.desc || !f.sheet) p.push(`${id}: name, desc and sheet are required`);
    if (!(KIT_STATES as readonly string[]).includes(f.kit?.state)) p.push(`${id}: kit.state must be one of ${KIT_STATES.join(', ')}`);
    if (f.kit?.state === 'made' && !f.kit.asset_set) p.push(`${id}: a made kit names its asset_set`);
    if (!Array.isArray(f.kit?.stand_in) || !f.kit.stand_in.length) p.push(`${id}: kit.stand_in names the code kits that stand in`);
    const pieces = f.pieces ?? [];
    if (pieces.length !== 8) p.push(`${id}: ${pieces.length} pieces, want 8`);
    const slots = new Set(pieces.map((x) => x.slot));
    for (const s of PIECE_SLOTS) if (!slots.has(s)) p.push(`${id}: no piece for slot ${s}`);
    const ids = new Set<string>();
    for (const x of pieces) {
      if (!x.id?.startsWith(`${id.toLowerCase()}_`)) p.push(`${id}: piece id ${x.id} must start with ${id.toLowerCase()}_`);
      if (ids.has(x.id)) p.push(`${id}: piece id ${x.id} twice`);
      ids.add(x.id);
      for (const k of ['w_m', 'h_m'] as const) {
        const r = x[k];
        if (!Array.isArray(r) || r.length !== 2 || !(r[0] > 0) || !(r[1] >= r[0])) p.push(`${id}: piece ${x.id} ${k} must be [min, max] metres`);
      }
      if (!x.desc) p.push(`${id}: piece ${x.id} has no desc`);
    }
    const s = f.sizes;
    if (!s || !(s.floors?.p10 >= 1) || !(s.floors.p50 >= s.floors.p10) || !(s.floors.p90 >= s.floors.p50)) p.push(`${id}: sizes.floors p10 <= p50 <= p90, at least 1`);
    if (s && !(s.storey_m >= 2.6 && s.storey_m <= 6)) p.push(`${id}: storey_m ${s?.storey_m} out of 2.6 to 6`);
    if (s && !(s.ground_storey_m >= s.storey_m * 0.9)) p.push(`${id}: ground_storey_m under the upper storey`);
    if (s && !s.evidence) p.push(`${id}: sizes.evidence is required`);
    const walls = Object.entries(f.colours?.walls ?? {});
    if (!walls.length) p.push(`${id}: colours.walls is empty`);
    const share = walls.reduce((a, [, v]) => a + v, 0);
    if (walls.length && Math.abs(share - 1) > 0.011) p.push(`${id}: colours.walls shares sum to ${share.toFixed(3)}, want 1`);
    for (const w of [...walls.map(([k]) => k), ...(f.colours?.trim ?? [])]) {
      const hex = palette[w];
      if (!hex) p.push(`${id}: colour ${w} is not a palette word (harness/data/areas/palette.json)`);
      else if (!baseColourOk(hex)) p.push(`${id}: colour ${w} ${hex} is outside the base colour range 30 to 240 sRGB`);
    }
    if (!doc.roofTypes?.[f.roof?.type]) p.push(`${id}: roof type ${f.roof?.type} is not in roofTypes`);
    if (!f.roof?.parts?.length) p.push(`${id}: roof.parts is empty`);
  }
  for (const [set, f] of Object.entries(doc.setFamily ?? {})) if (!isFamilyOrOpen(f)) p.push(`setFamily ${set}: ${f} is not K1 to K9 or open`);
  const sets = new Set(zones.map((z) => z.set));
  for (const s of sets) if (!(s in (doc.setFamily ?? {}))) p.push(`set ${s} has no family`);
  for (const s of Object.keys(doc.setFamily ?? {})) if (!sets.has(s)) p.push(`setFamily ${s} is not a set of any zone`);
  const byId = new Map(zones.map((z) => [z.id, z]));
  for (const [id, o] of Object.entries(doc.zoneFamily ?? {})) {
    const z = byId.get(id);
    if (!z) {
      p.push(`zoneFamily ${id} is not a zone`);
      continue;
    }
    if (!isFamilyOrOpen(o.family)) p.push(`zoneFamily ${id}: ${o.family} is not K1 to K9 or open`);
    if (!o.why) p.push(`zoneFamily ${id}: why is required`);
    const base = doc.setFamily?.[z.set];
    if (o.family === base) p.push(`zoneFamily ${id}: same family as its set, drop the row`);
    if ((o.family === OPEN) !== (base === OPEN)) p.push(`zoneFamily ${id}: an override never turns open land built or built land open (the set decides that)`);
  }
  return p;
}

/** Each channel of a #rrggbb swatch within 30 to 240 sRGB (OWNER_EYE.md "How assets are made"). */
export function baseColourOk(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  return [m[1], m[2], m[3]].every((c) => {
    const v = parseInt(c as string, 16);
    return v >= 30 && v <= 240;
  });
}

/** The game's copy of the kit rows (P2-959): what the map scale kit recipe (game/world/kits/kit_recipe.gd) reads. */
export const KIT_GAME_FILE = 'game/data/kit_families.json';
export interface KitGameRow {
  state: (typeof KIT_STATES)[number];
  asset_set: string | null;
  stand_in: string[];
  storey_m: number;
  ground_storey_m: number;
  parapet_m: number;
  /** slot -> the family's piece id (its Blender model in game/assets/library/<id>/ once made) */
  pieces: Record<string, string>;
  /** the wall colours: [#rrggbb, share], shares summing to 1 */
  walls: [string, number][];
}

/**
 * The kit rows the game reads, from families.json and the palette (written by families.mjs --write next to the
 * sheets). One family row of families.json (kit.state, kit.asset_set) is all a swap from blockout to a made kit
 * changes here: every other family's row stays byte for byte the same.
 */
export function kitGameRows(doc: Pick<FamiliesDoc, 'families'>, palette: Record<string, string>): { _doc: string; version: number; families: Record<string, KitGameRow> } {
  const families: Record<string, KitGameRow> = {};
  for (const id of FAMILY_IDS) {
    const f = doc.families[id];
    families[id] = {
      state: f.kit.state,
      asset_set: f.kit.asset_set,
      stand_in: [...f.kit.stand_in],
      storey_m: f.sizes.storey_m,
      ground_storey_m: f.sizes.ground_storey_m,
      parapet_m: f.sizes.parapet_m,
      pieces: Object.fromEntries(f.pieces.map((p) => [p.slot, p.id])),
      walls: Object.entries(f.colours.walls).map(([w, s]) => [(palette[w] ?? '#808080').toLowerCase(), s]),
    };
  }
  return {
    _doc:
      'The kit rows of the nine families for the map scale kit recipe (P2-959, game/world/kits/kit_recipe.gd). Written by node tools/bake/areas/families.mjs --write from harness/data/areas/families.json and palette.json: do not edit by hand. state blockout: the code kits of stand_in lay every piece; state made: a slot whose piece has its Blender model in game/assets/library/<id>/ lays that model, the rest keep the stand-in.',
    version: 1,
    families,
  };
}
