// Measured road widths (P2-046, MAP_REPAIR.md "Measured widths"). harness/data/road_widths.json lists named roads
// whose kerb to kerb width was read from above (Esri World Imagery, tools/inspector/widthsheet.mjs) and from street
// photos. The survey stands in for a width tag the map lacks or has wrong: it runs first in the repair step, before
// any rule, so the rules see it like a tag (the gali rule no longer narrows the road to its walls; a building that
// stands in the measured width gives way instead). An entry holds for every edge of that name, or only for the edges
// with a point inside its circle. A hero road with a spec file is left alone: its spec decides. Idempotent: an edge
// that carries the survey mark is not touched again (the bake's second run applies nothing). Pure.
import type { P2 } from '../geom.ts';
import type { GraphEdge } from '../graph/build.ts';
import type { HeroSpec } from '../roads/hero.ts';
import type { RepairState } from './apply.ts';
import { mark } from './apply.ts';

/** One measured point of a road: where it was read and the kerb to kerb width there. */
export interface WidthPoint {
  id: string;
  lat: number;
  lon: number;
  /** Kerb to kerb in metres, as read at this point. */
  width: number;
}

/** One entry of harness/data/road_widths.json. */
export interface WidthEntry {
  id: string;
  /** The OSM street name (exact). */
  name: string;
  /** Kerb to kerb width of one carriageway in metres (each carriageway of a divided road). */
  width: number;
  /** Lane count of that carriageway; absent: the count the road has. */
  lanes?: number;
  /** Only the edges with a point within radius_m of this point. */
  near?: { lat: number; lon: number; radius_m: number };
  points: WidthPoint[];
  reference: { source: string; fetched: string; sheet?: string; note?: string };
}

/** An entry with its circle in block metres. */
export interface WidthSurvey extends WidthEntry {
  centre?: P2;
}

export interface WidthChange {
  id: string;
  edge: string;
  before: { width: number; widthFrom: string; lanes: number };
  after: { width: number; lanes: number };
}

/** The survey with its circles in block metres. */
export function surveyToBlock(entries: readonly WidthEntry[], project: (lat: number, lon: number) => P2): WidthSurvey[] {
  return entries.map((e) => (e.near ? { ...e, centre: project(e.near.lat, e.near.lon) } : { ...e }));
}

/** Problems of a survey file: an empty list when every entry can be applied. */
export function surveyProblems(entries: readonly WidthEntry[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (!e.id || seen.has(e.id)) out.push(`${e.id || '(no id)'}: missing or repeated id`);
    seen.add(e.id);
    if (!e.name) out.push(`${e.id}: no road name`);
    if (!(e.width >= 1.8 && e.width <= 30)) out.push(`${e.id}: width ${e.width} m outside 1.8 to 30`);
    if (e.lanes !== undefined && !(Number.isInteger(e.lanes) && e.lanes >= 1 && e.lanes <= 8)) out.push(`${e.id}: lanes ${e.lanes} not 1 to 8`);
    if (e.lanes !== undefined && e.width / e.lanes < 1.8) out.push(`${e.id}: ${e.width} m for ${e.lanes} lanes is under 1.8 m a lane`);
    if (!e.points?.length) out.push(`${e.id}: no measured point`);
    if (!e.reference?.source || !e.reference?.fetched) out.push(`${e.id}: no reference source and date`);
  }
  return out;
}

const heroCovers = (specs: readonly HeroSpec[], e: GraphEdge): boolean =>
  specs.some((s) => e.pieces.every((p) => s.covers.osmWays.includes(Number(p.way.replace('way/', '')))));

/** Applies the survey to the repair state; returns what changed (nothing on a graph that already holds it). */
export function applyWidthSurvey(state: RepairState, survey: readonly WidthSurvey[], heroSpecs: readonly HeroSpec[] = []): WidthChange[] {
  const out: WidthChange[] = [];
  for (const s of survey) {
    for (const e of state.graph.edges) {
      if (e.name !== s.name || heroCovers(heroSpecs, e)) continue;
      const c = s.centre;
      if (c && s.near && !e.pts.some((p) => Math.hypot(p.x - c.x, p.z - c.z) <= s.near!.radius_m)) continue;
      const r = e.road;
      // applied once per edge: a later repair of the same edge (a lane fit) is not undone by a second run
      if (state.marks[e.id]?.['survey'] === s.id) continue;
      // a piece of a surveyed edge that a join or a cut renamed carries the section already
      if (r.widthFrom === 'tag' && Math.abs(r.width - s.width) < 1e-6 && (s.lanes === undefined || r.lanes === s.lanes)) continue;
      const before = { width: r.width, widthFrom: r.widthFrom, lanes: r.lanes };
      if (state.marks[e.id]?.['width_was'] === undefined) mark(state, e.id, { width_was: r.width });
      r.width = s.width;
      r.widthFrom = 'tag';
      if (s.lanes !== undefined) {
        r.lanes = s.lanes;
        r.lanesFrom = 'ahead';
      }
      mark(state, e.id, { width_from: 'survey', survey: s.id, by: `survey:${s.id}` });
      out.push({ id: s.id, edge: e.id, before, after: { width: r.width, lanes: r.lanes } });
    }
  }
  return out;
}
