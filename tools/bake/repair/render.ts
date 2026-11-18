// A north-up debug picture of the issues on the repaired block graph (SVG text; the driver turns it into a PNG):
// x east to the right, z south downwards, so north is up with no flip. Footprints light grey, roads grey by class,
// water blue, the stage outline dashed. Each issue is drawn in one class (`classifyIssues`), and the legend counts
// are the counts of health.json `counts` (P2-245): repaired on their own green, fixed by a hand override purple,
// a repair switched off by hand lilac rings, explained blue rings, a road end at the stage edge that the one bake
// joined teal rings (closed), and only issues still open as queued: orange, or red and larger with a high impact.
// Pure.
import type { P2 } from '../geom.ts';
import type { BlockGraph } from '../graph/build.ts';
import type { Issue } from '../rules/types.ts';

const ROAD_WIDTH: Record<string, number> = { motorway: 7, trunk: 6, primary: 5, secondary: 4.5, tertiary: 3.5, unclassified: 2.5, residential: 2, living_street: 1.8, service: 1.4, pedestrian: 1.8, road: 2 };

/** The impact from which a queued issue counts as high impact (the engine's summary uses the same). */
export const HIGH_IMPACT = 0.7;

export type IssueClass = 'auto' | 'fixed_by_hand' | 'kept_by_hand' | 'settled_by_hand' | 'explained' | 'joined' | 'queued' | 'queued_high';

/** What an override did to its issues (health.json `overrides.records`): only the outcome and the issue ids are read. */
export interface OverrideOutcomeRecord {
  outcome: string;
  issues: readonly string[];
}

export interface IssueMapOptions {
  /** The override records of the bake: an overridden issue is fixed by hand (outcome fixed) or kept as drawn (kept). */
  overrides?: readonly OverrideOutcomeRecord[];
  /** Issue ids the one bake closed (R-STITCH-07 road ends a road of the final road map goes on from). */
  joined?: ReadonlySet<string>;
  pad?: number;
}

export interface IssueClassCounts {
  /** health.json counts.repairedAuto */
  auto: number;
  /** counts.fixedByOverrides */
  fixedByHand: number;
  /** counts.repairsSwitchedOff */
  keptByHand: number;
  /** Overridden with another outcome (none in a whole bake): drawn with the hand fixes, listed apart. */
  settledByHand: number;
  /** counts.explained */
  explained: number;
  /** counts.joinedInOneBake */
  joined: number;
  /** counts.leftOpen: every issue still open, high impact or not. */
  open: number;
  /** counts.highImpactOpen */
  highOpen: number;
}

/**
 * One class per issue, counted the way health.json counts them (report/health.ts mapCounts): an overridden issue is
 * fixed by hand when a fixed override names it, else kept by hand when a kept one does; with no override records every
 * overridden issue counts as fixed by hand. Only an open issue is queued.
 */
export function classifyIssues(issues: readonly Issue[], opts: Pick<IssueMapOptions, 'overrides' | 'joined'> = {}): { classes: IssueClass[]; counts: IssueClassCounts } {
  const fixed = new Set<string>();
  const kept = new Set<string>();
  for (const o of opts.overrides ?? []) {
    if (o.outcome === 'fixed') for (const id of o.issues) fixed.add(id);
    else if (o.outcome === 'kept') for (const id of o.issues) kept.add(id);
  }
  const counts: IssueClassCounts = { auto: 0, fixedByHand: 0, keptByHand: 0, settledByHand: 0, explained: 0, joined: 0, open: 0, highOpen: 0 };
  const classes = issues.map((i): IssueClass => {
    if (i.status === 'auto_repaired') {
      counts.auto++;
      return 'auto';
    }
    if (i.status === 'overridden') {
      if (!opts.overrides || fixed.has(i.id)) {
        counts.fixedByHand++;
        return 'fixed_by_hand';
      }
      if (kept.has(i.id)) {
        counts.keptByHand++;
        return 'kept_by_hand';
      }
      counts.settledByHand++;
      return 'settled_by_hand';
    }
    if (i.status === 'explained') {
      if (opts.joined?.has(i.id)) {
        counts.joined++;
        return 'joined';
      }
      counts.explained++;
      return 'explained';
    }
    counts.open++;
    if (i.impact >= HIGH_IMPACT) {
      counts.highOpen++;
      return 'queued_high';
    }
    return 'queued';
  });
  return { classes, counts };
}

/** The legend rows of the picture, in drawing order: colour, ring or dot, and the text with its count. */
export function legendRows(c: IssueClassCounts, withJoined: boolean): { colour: string; ring: boolean; text: string }[] {
  const rows = [
    { colour: '#2e9e4f', ring: false, text: `repaired on its own: ${c.auto}` },
    { colour: '#8e44ad', ring: false, text: `fixed by hand (override): ${c.fixedByHand}` },
    { colour: '#b48fd0', ring: true, text: `repair switched off by hand (override): ${c.keptByHand}` },
  ];
  if (c.settledByHand) rows.push({ colour: '#8e44ad', ring: true, text: `settled by hand, other outcome: ${c.settledByHand}` });
  rows.push({ colour: '#2b6cc4', ring: true, text: `explained, unchanged: ${c.explained}` });
  if (withJoined) rows.push({ colour: '#12a3a3', ring: true, text: `road end joined in the one bake (closed): ${c.joined}` });
  rows.push({ colour: '#f08c1a', ring: false, text: `queued, still open: ${c.open}` });
  rows.push({ colour: '#d62424', ring: false, text: `of them high impact: ${c.highOpen}` });
  return rows;
}

export function issuesSvg(g: BlockGraph, issues: readonly Issue[], opts: IssueMapOptions = {}): string {
  const pad = opts.pad ?? 150;
  const xs = g.outline.map((p) => p.x);
  const zs = g.outline.map((p) => p.z);
  const minX = Math.floor(Math.min(...xs) - pad);
  const minZ = Math.floor(Math.min(...zs) - pad);
  const w = Math.ceil(Math.max(...xs) + pad - minX);
  const h = Math.ceil(Math.max(...zs) + pad - minZ);
  const f = (v: number): string => (Math.round(v * 10) / 10).toString();
  const line = (pts: readonly P2[]): string => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.z)}`).join('');
  const poly = (rings: readonly (readonly P2[])[]): string => rings.map((r) => `${line(r)}Z`).join('');
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minZ} ${w} ${h}" width="${w}" height="${h}">`);
  out.push(`<rect x="${minX}" y="${minZ}" width="${w}" height="${h}" fill="#f7f5f0"/>`);
  out.push(`<path d="${poly(g.features.water.flatMap((a) => a.rings))}" fill="#b9d6ee" fill-rule="evenodd"/>`);
  out.push(`<path d="${poly(g.footprints.map((b) => b.ring))}" fill="#dedad2" stroke="none"/>`);
  const byWidth = new Map<number, string[]>();
  for (const e of g.edges) {
    const width = (ROAD_WIDTH[e.road.cls] ?? 2) * (e.road.link ? 0.7 : 1);
    const list = byWidth.get(width);
    if (list) list.push(line(e.pts));
    else byWidth.set(width, [line(e.pts)]);
  }
  for (const [width, paths] of [...byWidth].sort((a, b) => a[0] - b[0])) out.push(`<path d="${paths.join('')}" fill="none" stroke="#8a8a86" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(`<path d="${line(g.outline)}Z" fill="none" stroke="#555" stroke-width="4" stroke-dasharray="30 15"/>`);
  const { classes, counts } = classifyIssues(issues, opts);
  // drawn bottom to top: what is settled first, what is still open on top
  const order: IssueClass[] = ['auto', 'kept_by_hand', 'explained', 'joined', 'fixed_by_hand', 'settled_by_hand', 'queued', 'queued_high'];
  const marks = new Map<IssueClass, string[]>(order.map((k) => [k, []]));
  issues.forEach((i, k) => {
    const cx = f(i.x);
    const cy = f(i.z);
    const cls = classes[k] as IssueClass;
    const mark = {
      auto: `<circle cx="${cx}" cy="${cy}" r="9" fill="#2e9e4f" fill-opacity="0.75"/>`,
      fixed_by_hand: `<circle cx="${cx}" cy="${cy}" r="14" fill="#8e44ad" fill-opacity="0.85"/>`,
      kept_by_hand: `<circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="#b48fd0" stroke-width="5"/>`,
      settled_by_hand: `<circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="#8e44ad" stroke-width="5"/>`,
      explained: `<circle cx="${cx}" cy="${cy}" r="16" fill="none" stroke="#2b6cc4" stroke-width="5"/>`,
      joined: `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="#12a3a3" stroke-width="6"/>`,
      queued: `<circle cx="${cx}" cy="${cy}" r="15" fill="#f08c1a" fill-opacity="0.85"/>`,
      queued_high: `<circle cx="${cx}" cy="${cy}" r="30" fill="#d62424" fill-opacity="0.85" stroke="#fff" stroke-width="4"/>`,
    }[cls];
    (marks.get(cls) as string[]).push(mark);
  });
  for (const k of order) out.push((marks.get(k) as string[]).join(''));
  // north arrow and the legend, top left
  const ax = minX + 120;
  const az = minZ + 60;
  out.push(`<path d="M${ax} ${az}l-40 120h80z" fill="#222"/><text x="${ax}" y="${az + 200}" font-size="90" text-anchor="middle" font-family="sans-serif" fill="#222">N</text>`);
  const rows = legendRows(counts, opts.joined !== undefined);
  out.push(`<rect x="${minX + 240}" y="${minZ + 40}" width="2000" height="${rows.length * 110 + 50}" fill="#fff" fill-opacity="0.9" stroke="#999" stroke-width="3"/>`);
  rows.forEach(({ colour, ring, text }, k) => {
    const y = minZ + 120 + k * 110;
    const dot = ring ? `<circle cx="${minX + 310}" cy="${y}" r="28" fill="none" stroke="${colour}" stroke-width="10"/>` : `<circle cx="${minX + 310}" cy="${y}" r="32" fill="${colour}"/>`;
    out.push(`${dot}<text x="${minX + 370}" y="${y + 30}" font-size="90" font-family="sans-serif" fill="#222">${text}</text>`);
  });
  out.push('</svg>');
  return out.join('\n');
}
