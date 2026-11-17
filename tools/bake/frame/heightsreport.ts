// The heights report of the grey test (P2-192, STAGE4_GREY_TEST.md automatic checks Ground, Road slope, Clear
// height, No step at a join; GREY_TEST_BRIEF.md section 2): what harness/reports/greytest/heights.json holds. Every
// stretch (a strip of the frame lane model) with its steepest grade against the brief's limit for its kind, every
// climb of 2 m or more (the ramps the grey_structures scenario drives), the crossings of two levels with the least
// clear height and every one that is short, the joins with the pilot, and the ground: its change in 25 m and 100 m
// and the steps between neighbouring cells. An exception is a failing item with a reason (harness/data/
// height_exceptions.json, matched by kind and strip); a failing item without one keeps the report red. Pure.
import type { ElevationChecks, Finding } from '../elevation/checks.ts';
import type { Station, Strip } from '../roads/model.ts';

/** The brief's limits. */
export const HEIGHT_LIMITS = {
  gradePct: { main: 6, ramp: 8, lane: 12 },
  clearM: { overRoad: 5.5, overRail: 6.5, tunnel: 5 },
  joinStepM: 0.15,
  ground: { in25M: 0.22, in100M: 0.8, cellStepM: 0.3 },
  autoOnRampsKmh: 30,
} as const;

const LANE_CLASSES = new Set(['unclassified', 'residential', 'living_street', 'service', 'pedestrian', 'road', 'track', 'footway', 'path', 'cycleway', 'steps']);
export type RoadKind = 'main' | 'ramp' | 'lane';
/** The brief's kind of a strip: a link is a ramp, a small road a lane, the rest main roads. */
export const kindOf = (s: Pick<Strip, 'cls' | 'link'>): RoadKind => (s.link ? 'ramp' : LANE_CLASSES.has(s.cls) ? 'lane' : 'main');

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

export interface Stretch {
  strip: string;
  name: string;
  cls: string;
  kind: RoadKind;
  lengthM: number;
  gradePct: number;
  limitPct: number;
  /** World metres of the steepest segment. */
  x: number;
  z: number;
}

export interface Climb {
  id: string;
  strip: string;
  name: string;
  kind: RoadKind;
  /** World metres, foot then top. */
  foot: [number, number, number];
  top: [number, number, number];
  riseM: number;
  lengthM: number;
  meanPct: number;
  maxPct: number;
  /** Stations run with the strip's order from foot to top. */
  forward: boolean;
}

export interface HeightException {
  kind: string;
  /** Strip ids (a prefix ending in * matches every strip that starts with it). */
  strips: string[];
  why: string;
  owner: string;
}

const matches = (e: HeightException, kind: string, strip: string): boolean => e.kind === kind && e.strips.some((p) => (p.endsWith('*') ? strip.startsWith(p.slice(0, -1)) : p === strip));

/** A grade this far over its limit is over it (percent): the solve holds a limit to a millimetre of height. */
const GRADE_TOL_PCT = 0.05;

/**
 * The grade of every strip against the brief's limits, segment by segment: a segment of a small road is a lane (12
 * percent); a segment of a link, or one that stands on a structure (`kinds`: fill, deck, cut or tunnel at either
 * station: the ramp of a flyover or an underpass), is a ramp (8 percent); every other segment is a main road at grade
 * (6 percent). A stretch carries its segment that is farthest over its limit (or nearest to it). Segments under
 * 0.05 m are skipped, as the checks do.
 */
export function stretches(strips: readonly Strip[], kinds: readonly ArrayLike<number>[], offset: { x: number; z: number }): Stretch[] {
  return strips.map((s, si) => {
    const base = kindOf(s);
    const k = kinds[si];
    let worst = -Infinity;
    let grade = 0;
    let kind: RoadKind = base;
    let at: Station = s.st[0] as Station;
    let len = 0;
    for (let i = 0; i + 1 < s.st.length; i++) {
      const a = s.st[i] as Station;
      const b = s.st[i + 1] as Station;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      len += d;
      if (d < 0.05) continue;
      const g = (Math.abs(b.h - a.h) / d) * 100;
      const segKind: RoadKind = base === 'main' && k && ((k[i] as number) !== 0 || (k[i + 1] as number) !== 0) ? 'ramp' : base;
      const excess = g - HEIGHT_LIMITS.gradePct[segKind];
      if (excess > worst) {
        worst = excess;
        grade = g;
        kind = segKind;
        at = a;
      }
    }
    return { strip: s.id, name: s.name ?? '', cls: s.cls, kind, lengthM: r1(len), gradePct: r2(grade), limitPct: HEIGHT_LIMITS.gradePct[kind], x: r1(at.x + offset.x), z: r1(at.z + offset.z) };
  });
}

/** A climb: a run of a strip that rises CLIMB_MIN_M or more without falling back more than 0.3 m. */
export const CLIMB_MIN_M = 2;
export function climbs(strips: readonly Strip[], offset: { x: number; z: number }): Climb[] {
  const out: Climb[] = [];
  strips.forEach((s) => {
    const n = s.st.length;
    if (n < 2) return;
    const dist = [0];
    for (let i = 1; i < n; i++) dist.push((dist[i - 1] as number) + Math.hypot((s.st[i] as Station).x - (s.st[i - 1] as Station).x, (s.st[i] as Station).z - (s.st[i - 1] as Station).z));
    // runs that rise with the station order, then against it
    for (const forward of [true, false]) {
      const h = (i: number): number => (s.st[forward ? i : n - 1 - i] as Station).h;
      const d = (i: number): number => (forward ? (dist[i] as number) : (dist[n - 1] as number) - (dist[n - 1 - i] as number));
      let lo = 0;
      let hi = 0;
      const close = (): void => {
        const rise = h(hi) - h(lo);
        const len = d(hi) - d(lo);
        if (rise >= CLIMB_MIN_M && len > 1) {
          let max = 0;
          for (let i = lo; i < hi; i++) {
            const dd = d(i + 1) - d(i);
            if (dd >= 0.05) max = Math.max(max, (h(i + 1) - h(i)) / dd);
          }
          const P = (i: number): [number, number, number] => {
            const st = s.st[forward ? i : n - 1 - i] as Station;
            return [r1(st.x + offset.x), r2(st.h), r1(st.z + offset.z)];
          };
          out.push({ id: `${s.id}${forward ? '+' : '-'}${out.length}`, strip: s.id, name: s.name ?? '', kind: kindOf(s), foot: P(lo), top: P(hi), riseM: r2(rise), lengthM: r1(len), meanPct: r2((rise / len) * 100), maxPct: r2(max * 100), forward });
        }
      };
      for (let i = 1; i < n; i++) {
        if (h(i) > h(hi)) hi = i;
        else if (h(hi) - h(i) > 0.3 || h(i) < h(lo)) {
          close();
          lo = i;
          hi = i;
        }
      }
      close();
    }
  });
  return out;
}

export interface CellSteps {
  cells: number;
  over: number;
  worstM: number;
  /** Cells over the limit by size: over 0.3 m, over 1 m, over 3 m. */
  bySize: { over03: number; over1: number; over3: number };
  /** The worst cells. */
  list: { x: number; z: number; stepM: number; heightM: number }[];
}

/**
 * Kinks of the ground between neighbouring cells: how far a cell stands off the line between its two neighbours along
 * x and along z, doubled (an even slope has none; a step or a seam of d metres between two cells shows as d; a sharp
 * crest or pit shows too). The one ground is smooth over 90 m, so a kink over the limit is steep real relief (a
 * rock ridge, a quarry, the landfill) or a fold of the layout warp; the worst are listed with their place.
 */
export function cellSteps(g: { x0: number; z0: number; cell: number; cols: number; rows: number; h: ArrayLike<number> }, inside: (x: number, z: number) => boolean, offset: { x: number; z: number }, limit: number): CellSteps {
  const out: CellSteps = { cells: 0, over: 0, worstM: 0, bySize: { over03: 0, over1: 0, over3: 0 }, list: [] };
  const at = (c: number, r: number): number => g.h[r * g.cols + c] as number;
  const all: { x: number; z: number; stepM: number; heightM: number }[] = [];
  for (let r = 1; r + 1 < g.rows; r++) {
    for (let c = 1; c + 1 < g.cols; c++) {
      const x = g.x0 + c * g.cell;
      const z = g.z0 + r * g.cell;
      if (!inside(x, z)) continue;
      const h = at(c, r);
      const step = 2 * Math.max(Math.abs(h - (at(c - 1, r) + at(c + 1, r)) / 2), Math.abs(h - (at(c, r - 1) + at(c, r + 1)) / 2));
      if (!Number.isFinite(step)) continue;
      out.cells++;
      out.worstM = Math.max(out.worstM, step);
      if (step > 0.3) out.bySize.over03++;
      if (step > 1) out.bySize.over1++;
      if (step > 3) out.bySize.over3++;
      if (step > limit) {
        out.over++;
        all.push({ x: r1(x + offset.x), z: r1(z + offset.z), stepM: r2(step), heightM: r1(h) });
      }
    }
  }
  out.worstM = r2(out.worstM);
  out.list = all.sort((a, b) => b.stepM - a.stepM || a.x - b.x || a.z - b.z).slice(0, 40);
  return out;
}

export interface HeightsInput {
  strips: readonly Strip[];
  /** Per strip and station: 0 at grade, 1 fill, 2 deck, 3 cut, 4 tunnel (elevation/structures.ts). */
  kinds: readonly ArrayLike<number>[];
  checks: ElevationChecks;
  joins: readonly { pilotNode: string; edge: string; planM: number; heightM: number | null; ok: boolean }[];
  offset: { x: number; z: number };
  exceptions: readonly HeightException[];
}

export interface Listed<T> {
  count: number;
  explained: number;
  open: number;
  list: (T & { exception?: string })[];
}

function listed<T>(items: readonly T[], kind: string, stripOf: (t: T) => string, exceptions: readonly HeightException[]): Listed<T> {
  let explained = 0;
  const list = items.map((t): T & { exception?: string } => {
    const e = exceptions.find((x) => matches(x, kind, stripOf(t)));
    if (e) explained++;
    return (e ? { ...t, exception: e.why } : { ...t }) as T & { exception?: string };
  });
  return { count: items.length, explained, open: items.length - explained, list };
}

export interface HeightsReport {
  grade: { stretches: number; byKind: Record<RoadKind, { stretches: number; steepestPct: number; limitPct: number }>; over: Listed<Stretch>; classLimits: { _doc: string; violations: number; steepestPct: number; list: (Finding & { exception?: string })[]; explained: number; open: number } };
  curves: { violations: number; explained: number; open: number; list: (Finding & { exception?: string })[] };
  climbs: { count: number; steepestMeanPct: number; list: Climb[] };
  clearance: ElevationChecks['clearance'] & { short: Listed<Finding> };
  /** Junction arms whose cuts lie edge to edge (elevation/besidearms.ts): the cuts held to one height, the most any stands off beyond its step, the cuts left out by a `beside` row, and the ones still apart (open: they keep the report red). */
  besideArms: { held: number; overM: number; listed: number; apart: Finding[] };
  joins: { count: number; limitM: number; worstM: number; over: number };
  ok: boolean;
}

export function heightsReport(input: HeightsInput): HeightsReport {
  const { strips, checks, offset, exceptions } = input;
  const world = (f: Finding): Finding => ({ ...f, x: r1(f.x + offset.x), z: r1(f.z + offset.z) });
  const all = stretches(strips, input.kinds, offset);
  const byKind = { main: { stretches: 0, steepestPct: 0, limitPct: HEIGHT_LIMITS.gradePct.main }, ramp: { stretches: 0, steepestPct: 0, limitPct: HEIGHT_LIMITS.gradePct.ramp }, lane: { stretches: 0, steepestPct: 0, limitPct: HEIGHT_LIMITS.gradePct.lane } };
  for (const s of all) {
    byKind[s.kind].stretches++;
    byKind[s.kind].steepestPct = Math.max(byKind[s.kind].steepestPct, s.gradePct);
  }
  const over = listed(all.filter((s) => s.gradePct > s.limitPct + GRADE_TOL_PCT), 'grade', (s) => s.strip, exceptions);
  const classGrades = listed(checks.findings.filter((f) => f.kind === 'grade').map(world), 'classGrade', (f) => f.strip, exceptions);
  const curves = listed(checks.findings.filter((f) => f.kind === 'curve').map(world), 'curve', (f) => f.strip, exceptions);
  const short = listed(checks.findings.filter((f) => f.kind === 'clearance').map(world), 'clearance', (f) => f.strip, exceptions);
  const apart = checks.findings.filter((f) => f.kind === 'junction' && f.why.startsWith('two arms of the junction lie edge to edge')).map(world);
  const cl = climbs(strips, offset).sort((a, b) => b.meanPct - a.meanPct);
  const worstJoin = Math.max(0, ...input.joins.map((j) => j.heightM ?? 0));
  const joinsOver = input.joins.filter((j) => (j.heightM ?? Infinity) > HEIGHT_LIMITS.joinStepM).length;
  return {
    grade: {
      stretches: all.length, byKind, over,
      classLimits: { _doc: 'The elevation solve\'s own class limits, stricter than the brief (5 percent on trunk and primary, 6 on secondary and links, 7 on tertiary, 6 in and out of a tunnel): every segment over them.', violations: checks.grade.violations, steepestPct: checks.grade.steepestPct, list: classGrades.list.slice(0, 60), explained: classGrades.explained, open: classGrades.open },
    },
    curves: { violations: checks.curves.violations, explained: curves.explained, open: curves.open, list: curves.list.slice(0, 40) },
    climbs: { count: cl.length, steepestMeanPct: cl[0]?.meanPct ?? 0, list: cl },
    clearance: { ...checks.clearance, short },
    besideArms: { held: checks.steps.besideArms, overM: checks.steps.besideOverM, listed: checks.steps.besideListed, apart },
    joins: { count: input.joins.length, limitM: HEIGHT_LIMITS.joinStepM, worstM: worstJoin, over: joinsOver },
    ok: over.open === 0 && short.open === 0 && joinsOver === 0 && apart.length === 0,
  };
}

/** The smallest plan radius of a strip between `s0` and `s1` metres along its source edge: the circle through three stations 10 m or more apart. */
export function minPlanRadius(st: readonly Station[], s0 = -Infinity, s1 = Infinity): number | null {
  let best: number | null = null;
  const pts: Station[] = [];
  for (const x of st) {
    if (x.s < s0 - 1e-6 || x.s > s1 + 1e-6) continue;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x.x - last.x, x.z - last.z) >= 10) pts.push(x);
  }
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = pts[i - 1] as Station;
    const b = pts[i] as Station;
    const c = pts[i + 1] as Station;
    const ab = Math.hypot(b.x - a.x, b.z - a.z);
    const bc = Math.hypot(c.x - b.x, c.z - b.z);
    const ca = Math.hypot(a.x - c.x, a.z - c.z);
    if (ab < 3 || bc < 3) continue;
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
    if (area < 1e-6) continue;
    const r = (ab * bc * ca) / (4 * area);
    if (best === null || r < best) best = r;
  }
  return best === null ? null : Math.round(best);
}
