// The common road set (P2-957, flow audit 2026-12-03 C.6 W1): the 14 street kinds that stand on every Delhi road, by
// the road class of the lane model (tools/bake/roads/model.ts CLASS_DEFAULTS), with their spacing in metres and the
// dated photo each rule comes from. The data is harness/data/road_set.json; this file is its reader and its checks,
// pure (bake purity, P2-641): the placement pass (W7, P2-964) reads the file and calls `roadSetFor` per road edge.
//
// Resolution order for one edge: the class row, then the link rule (a slip road keeps only `link.keep`), then the
// divided rule (an entry with `only: "divided"` is none on a road with no median), then the zone family's adjustment
// (families.json K1 to K9: an adjustment replaces the class entry of its kind; it never turns a `none` on unless it
// names that class in `classes`, and with `classes` it applies to those classes only). Last, a `follow` entry (cables
// on the poles) is none where the kind it follows is none.

/** The 14 kinds, in the order the Blender lane makes them (delta M2). */
export const ROAD_SET_KINDS = [
  'lamp', 'electric_pole', 'cables', 'electric_box', 'bollard', 'cone', 'barricade',
  'signal', 'sign_post', 'road_sign', 'bus_stop', 'bin', 'railing', 'median_fence',
] as const;
export type RoadSetKind = (typeof ROAD_SET_KINDS)[number];

/** The Blender lane tasks that make the 14 kinds (RP-168); a kind names one of them. */
export const BLENDER_TASKS = ['P2-842', 'P2-837', 'P2-840', 'P2-852', 'P2-846', 'P2-848', 'P2-835', 'P2-867'] as const;

/** Sides a line or run stands on. median_or_alternate: on the median of a divided road, else both sides staggered. */
export const SIDES = ['both', 'alternate', 'one', 'median', 'median_or_alternate', 'kerb_both'] as const;
/** Points a `point` entry stands at: each arm of a junction (at its stop line, kerb side), a free crossing, the end of a
 * road that a vehicle may not pass, a junction corner (the footpath ends). */
export const POINTS = ['junction_arm', 'junction_corner', 'crossing', 'road_end'] as const;
export const BASES = ['photo', 'practice', 'estimate'] as const;
export const LICENCES = ['CC0', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0'] as const;

export interface LineEntry { mode: 'line'; every_m: number; side: (typeof SIDES)[number]; off_kerb_m: number }
export interface RunEntry { mode: 'run'; share: number; side: (typeof SIDES)[number]; reach_m?: number; near?: 'junction' | 'any' }
export interface PointEntry { mode: 'point'; at: (typeof POINTS)[number]; count: number; share: number; with?: string[] }
export interface FollowEntry { mode: 'follow'; of: RoadSetKind; bundles: number }
export interface NoneEntry { mode: 'none' }
export type Placement = (LineEntry | RunEntry | PointEntry | FollowEntry | NoneEntry) & {
  /** Where the number comes from: counted on the photo, Delhi or IRC practice, or an estimate to be measured later. */
  basis?: (typeof BASES)[number];
  photo?: string;
  only?: 'divided';
  why?: string;
};

export interface KindRow {
  name: string;
  /** The code kind of game/world/props/kinds/ that stands in as blockout until the Blender model lands. */
  code_kind: string;
  blender_task: (typeof BLENDER_TASKS)[number];
  /** blockout: the code kind is placed (as blockout only); made: `asset` is the approved library id. The swap is this row. */
  state: 'blockout' | 'made';
  asset: string | null;
  photos: string[];
  desc: string;
}
export interface Photo {
  url: string;
  title: string;
  date: string;
  basis: 'exif' | 'upload' | 'stated';
  author: string;
  lic: (typeof LICENCES)[number];
  place: string;
  /** false: not a Delhi or NCR photo (a stand-in until a dated Delhi one is found). */
  delhi: boolean;
  shows: RoadSetKind[];
  file?: string;
}
export interface ClassRow { why: string; kinds: Record<RoadSetKind, Placement> }
export interface FamilyAdjust { [kind: string]: Placement & { classes?: string[] } }
export interface RoadSetDoc {
  version: number;
  kinds: Record<RoadSetKind, KindRow>;
  photos: Record<string, Photo>;
  classes: Record<string, ClassRow>;
  /** The order the Blender lane makes the tasks in (delta M2), each of BLENDER_TASKS once. */
  make_order: { tasks: string[]; why: string };
  link: { keep: RoadSetKind[]; why: string };
  families: Record<string, FamilyAdjust & { why?: string }>;
}

export interface EdgeInfo { link?: boolean; divided?: boolean; family?: string | null }

const NONE: Placement = { mode: 'none' };

/** The resolved placement of every kind on one road edge, or null for a class the file has no row for. */
export function roadSetFor(doc: RoadSetDoc, cls: string, edge: EdgeInfo = {}): Record<RoadSetKind, Placement> | null {
  const row = doc.classes[cls];
  if (!row) return null;
  const out = {} as Record<RoadSetKind, Placement>;
  const fam = edge.family ? doc.families[edge.family] : undefined;
  for (const k of ROAD_SET_KINDS) {
    let p: Placement = row.kinds[k] ?? NONE;
    if (edge.link && !doc.link.keep.includes(k)) p = NONE;
    if (p.only === 'divided' && !edge.divided) p = NONE;
    const adj = fam?.[k] as (Placement & { classes?: string[] }) | undefined;
    const linkDropped = edge.link === true && !doc.link.keep.includes(k);
    // with `classes`: only those classes, and it may turn a none on; without: every class whose entry is not none
    const applies = adj && !linkDropped && (adj.classes ? adj.classes.includes(cls) : p.mode !== 'none');
    if (adj && applies) {
      const { classes: _c, ...rest } = adj;
      p = rest.only === 'divided' && !edge.divided ? NONE : rest;
    }
    out[k] = p;
  }
  // a kind that follows another (cables on the poles) goes with it
  for (const k of ROAD_SET_KINDS) {
    const p = out[k];
    if (p.mode === 'follow' && out[p.of].mode === 'none') out[k] = NONE;
  }
  return out;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Problems with the file: every class has a row with all 14 kinds, numbers in range, photos cited and licensed, each
 * kind names its Blender task and an existing code kind. Empty when sound. */
export function checkRoadSet(doc: RoadSetDoc, opts: { classes: readonly string[]; codeKinds: readonly string[]; families?: readonly string[] }): string[] {
  const out: string[] = [];
  const codeKinds = new Set(opts.codeKinds);
  for (const k of ROAD_SET_KINDS) {
    const r = doc.kinds?.[k];
    if (!r) { out.push(`kind ${k}: no row`); continue; }
    if (!(BLENDER_TASKS as readonly string[]).includes(r.blender_task)) out.push(`kind ${k}: blender_task ${r.blender_task} is not a road set Blender task`);
    if (!codeKinds.has(r.code_kind)) out.push(`kind ${k}: code kind ${r.code_kind} is not in blockout_kinds.json`);
    if (r.state === 'made' && !r.asset) out.push(`kind ${k}: made but no asset id`);
    if (!r.photos?.length) out.push(`kind ${k}: no photo`);
    for (const p of r.photos ?? []) if (!doc.photos[p]) out.push(`kind ${k}: photo ${p} not in photos`);
  }
  for (const k of Object.keys(doc.kinds ?? {})) if (!(ROAD_SET_KINDS as readonly string[]).includes(k)) out.push(`kind ${k}: not one of the 14`);
  for (const [id, ph] of Object.entries(doc.photos ?? {})) {
    if (!(LICENCES as readonly string[]).includes(ph.lic)) out.push(`photo ${id}: licence ${ph.lic} not CC0, CC BY or CC BY-SA`);
    if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(ph.date)) out.push(`photo ${id}: no date`);
    if (!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(ph.url)) out.push(`photo ${id}: url is not a Commons file page`);
    for (const k of ph.shows ?? []) if (!(ROAD_SET_KINDS as readonly string[]).includes(k)) out.push(`photo ${id}: shows unknown kind ${k}`);
  }
  for (const k of ROAD_SET_KINDS) {
    const shown = Object.values(doc.photos ?? {}).some((ph) => ph.shows?.includes(k));
    if (!shown) out.push(`kind ${k}: no photo shows it`);
  }
  const checkPlacement = (where: string, p: Placement): void => {
    if (p.photo && !doc.photos[p.photo]) out.push(`${where}: photo ${p.photo} not in photos`);
    if (p.basis && !(BASES as readonly string[]).includes(p.basis)) out.push(`${where}: basis ${p.basis}`);
    if (p.mode !== 'none' && !p.basis) out.push(`${where}: no basis`);
    if (p.mode !== 'none' && !p.photo) out.push(`${where}: no photo`);
    switch (p.mode) {
      case 'line':
        if (!num(p.every_m) || p.every_m < 5 || p.every_m > 2000) out.push(`${where}: every_m ${p.every_m} outside 5 to 2000`);
        if (!(SIDES as readonly string[]).includes(p.side)) out.push(`${where}: side ${p.side}`);
        if (!num(p.off_kerb_m) || p.off_kerb_m < -1 || p.off_kerb_m > 6) out.push(`${where}: off_kerb_m ${p.off_kerb_m}`);
        break;
      case 'run':
        if (!num(p.share) || p.share <= 0 || p.share > 1) out.push(`${where}: share ${p.share} outside (0, 1]`);
        if (!(SIDES as readonly string[]).includes(p.side)) out.push(`${where}: side ${p.side}`);
        break;
      case 'point':
        if (!(POINTS as readonly string[]).includes(p.at)) out.push(`${where}: at ${p.at}`);
        if (!num(p.count) || p.count < 1) out.push(`${where}: count ${p.count}`);
        if (!num(p.share) || p.share <= 0 || p.share > 1) out.push(`${where}: share ${p.share} outside (0, 1]`);
        for (const c of p.with ?? []) if (!opts.classes.includes(c)) out.push(`${where}: with ${c} is not a road class`);
        break;
      case 'follow':
        if (!(ROAD_SET_KINDS as readonly string[]).includes(p.of)) out.push(`${where}: follows unknown kind ${p.of}`);
        if (!num(p.bundles) || p.bundles < 1) out.push(`${where}: bundles ${p.bundles}`);
        break;
      case 'none':
        break;
      default:
        out.push(`${where}: mode ${(p as { mode: string }).mode}`);
    }
  };
  for (const cls of opts.classes) {
    const row = doc.classes?.[cls];
    if (!row) { out.push(`class ${cls}: no row`); continue; }
    for (const k of ROAD_SET_KINDS) {
      const p = row.kinds?.[k];
      if (!p) { out.push(`class ${cls}: no entry for ${k}`); continue; }
      checkPlacement(`class ${cls} ${k}`, p);
      if (p.mode === 'follow') {
        const of = row.kinds[p.of];
        if (!of || of.mode === 'none') out.push(`class ${cls} ${k}: follows ${p.of}, which this class does not place`);
      }
    }
  }
  for (const cls of Object.keys(doc.classes ?? {})) if (!opts.classes.includes(cls)) out.push(`class ${cls}: not a road class of the lane model`);
  const order = doc.make_order?.tasks ?? [];
  if (order.length !== BLENDER_TASKS.length || BLENDER_TASKS.some((t) => !order.includes(t))) out.push(`make_order: must list each of ${BLENDER_TASKS.join(', ')} once`);
  for (const k of doc.link?.keep ?? []) if (!(ROAD_SET_KINDS as readonly string[]).includes(k)) out.push(`link keeps unknown kind ${k}`);
  for (const [f, adj] of Object.entries(doc.families ?? {})) {
    if (opts.families && !opts.families.includes(f)) out.push(`family ${f}: not a family of families.json`);
    for (const [k, p] of Object.entries(adj)) {
      if (k === 'why') continue;
      if (!(ROAD_SET_KINDS as readonly string[]).includes(k)) { out.push(`family ${f}: unknown kind ${k}`); continue; }
      const pl = p as Placement & { classes?: string[] };
      checkPlacement(`family ${f} ${k}`, pl);
      for (const c of pl.classes ?? []) if (!opts.classes.includes(c)) out.push(`family ${f} ${k}: class ${c} is not a road class`);
    }
  }
  return out;
}
