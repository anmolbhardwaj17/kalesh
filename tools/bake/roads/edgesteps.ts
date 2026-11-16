// Road edges that read as one surface (owner 2026-11-16, the Pusa Road shot: "this road looks so patchy and
// uneven"; OWNER_EYE.md). Measured on the finished lane model, in plan:
//   edge steps: the edge of the carriageway (the flush lanes between the kerbs) moves sideways by more than 0.3 m
//     faster than 1 in 10 along a strip (a width change is tapered over at least ten times the difference), or the
//     edges of two strips do not meet within 0.3 m at their joint;
//   slivers: a lane of the road surface (drive, gore, parking) that keeps a width under 0.5 m for more than 3 m (a
//     lane that tapers to nothing passes through such widths on its taper and is not a sliver; a median or a kerb of
//     0.3 m is a divider, not a sliver of road).
// The strip of a split or merge zone is one surface over two roads: its edges are those roads' outer edges, so it
// is not measured along itself, and its joints are measured edge to edge only where a single strip goes on from it
// (a section joint). Junction surfaces are checked on the mesh (the overlap and watertight gates); a notch between a
// junction surface and an arm shows here only when the arm's own edge moves. Pure.
import { coreRange } from './model.ts';
import type { Joint, Station, Strip, StripEnd } from './model.ts';

/** An edge that moves sideways by more than this (m) ... */
export const EDGE_STEP_M = 0.3;
/** ... faster than one in this many along the road is a step, not a taper. */
export const TAPER_RATIO = 10;
/** A lane narrower than this (m) for longer than SLIVER_RUN_M is a sliver. */
export const SLIVER_M = 0.5;
export const SLIVER_RUN_M = 3;

export interface EdgeStep {
  strip: string;
  where: 'along' | 'joint';
  side: 'left' | 'right';
  /** Sideways move (m) and the length it happens over (m). */
  moveM: number;
  overM: number;
  x: number;
  z: number;
  /** The other strip at a joint. */
  with?: string;
}

export interface Sliver {
  strip: string;
  lane: number;
  type: string;
  widthM: number;
  lengthM: number;
  x: number;
  z: number;
}

export interface EdgeStepCheck {
  strips: number;
  steps: number;
  slivers: number;
  worstStepM: number;
  list: EdgeStep[];
  sliverList: Sliver[];
}

const r2 = (v: number): number => Math.round(v * 100) / 100 + 0;
const at = (st: Station, b: number): { x: number; z: number } => ({ x: st.x + st.nx * b, z: st.z + st.nz * b });

export function checkEdgeSteps(strips: readonly Strip[], joints: readonly Joint[]): EdgeStepCheck {
  const list: EdgeStep[] = [];
  const sliverList: Sliver[] = [];
  let worst = 0;
  const edges = (s: Strip, st: Station): [number, number] => {
    const [f, l] = coreRange(s.lanes);
    return [st.b[f] as number, st.b[l + 1] as number];
  };
  strips.forEach((s) => {
    if (!s.lanes.some((l) => l.type === 'drive') || s.st.length < 2 || s.kind === 'zone') return;
    // along the strip: runs where an edge moves faster than the taper ratio
    for (const [k, side] of [[0, 'left'], [1, 'right']] as [0 | 1, 'left' | 'right'][]) {
      let run = 0;
      let over = 0;
      let from = 0;
      const flush = (i: number): void => {
        if (Math.abs(run) > EDGE_STEP_M) {
          const st = s.st[Math.floor((from + i) / 2)] as Station;
          const p = at(st, edges(s, st)[k]);
          list.push({ strip: s.id, where: 'along', side, moveM: r2(Math.abs(run)), overM: r2(over), x: r2(p.x), z: r2(p.z) });
          worst = Math.max(worst, Math.abs(run));
        }
        run = 0;
        over = 0;
      };
      for (let i = 0; i + 1 < s.st.length; i++) {
        const a = s.st[i] as Station;
        const b = s.st[i + 1] as Station;
        const ds = Math.hypot(b.x - a.x, b.z - a.z);
        const db = edges(s, b)[k] - edges(s, a)[k];
        // a little over the ratio is the taper's own rounding
        if (ds > 0 && Math.abs(db) / ds > 1.08 / TAPER_RATIO && (run === 0 || Math.sign(db) === Math.sign(run))) {
          if (run === 0) from = i;
          run += db;
          over += ds;
        } else flush(i);
      }
      flush(s.st.length - 1);
    }
    // slivers: a lane under SLIVER_M that is not on its way to nothing
    s.lanes.forEach((ln, k) => {
      if (ln.type !== 'drive' && ln.type !== 'gore' && ln.type !== 'parking') return;
      let len = 0;
      let wsum = 0;
      let n = 0;
      let lo = Infinity;
      let hi = 0;
      let start: Station | null = null;
      const done = (): void => {
        // a lane on its way to nothing changes width along the run; a sliver keeps its width
        if (start && len > SLIVER_RUN_M && hi - lo < 0.15) sliverList.push({ strip: s.id, lane: k, type: ln.type, widthM: r2(wsum / Math.max(1, n)), lengthM: r2(len), x: r2(start.x), z: r2(start.z) });
        len = 0;
        wsum = 0;
        n = 0;
        lo = Infinity;
        hi = 0;
        start = null;
      };
      for (let i = 0; i + 1 < s.st.length; i++) {
        const a = s.st[i] as Station;
        const b = s.st[i + 1] as Station;
        const wa = (a.b[k] as number) - (a.b[k + 1] as number);
        const wb = (b.b[k] as number) - (b.b[k + 1] as number);
        const ds = Math.hypot(b.x - a.x, b.z - a.z);
        if (wa > 0.02 && wb > 0.02 && wa < SLIVER_M && wb < SLIVER_M) {
          if (!start) start = a;
          len += ds;
          wsum += (wa + wb) / 2;
          n++;
          lo = Math.min(lo, wa, wb);
          hi = Math.max(hi, wa, wb);
        } else done();
      }
      done();
    });
  });
  // joints: the carriageway edges of the two strip ends meet
  const endSt = (s: Strip, end: StripEnd): Station => (end === 'start' ? s.st[0] : s.st[s.st.length - 1]) as Station;
  for (const j of joints) {
    const a = strips[j.a.strip];
    const b = strips[j.b.strip];
    if (!a || !b || j.kind !== 'section' || a.kind === 'zone' || b.kind === 'zone' || !a.lanes.some((l) => l.type === 'drive') || !b.lanes.some((l) => l.type === 'drive')) continue;
    const sa = endSt(a, j.a.end);
    const sb = endSt(b, j.b.end);
    const ea = edges(a, sa).map((v) => at(sa, v));
    const eb = edges(b, sb).map((v) => at(sb, v));
    const d = (p: { x: number; z: number }, q: { x: number; z: number }): number => Math.hypot(p.x - q.x, p.z - q.z);
    const same = Math.max(d(ea[0] as { x: number; z: number }, eb[0] as { x: number; z: number }), d(ea[1] as { x: number; z: number }, eb[1] as { x: number; z: number }));
    const flip = Math.max(d(ea[0] as { x: number; z: number }, eb[1] as { x: number; z: number }), d(ea[1] as { x: number; z: number }, eb[0] as { x: number; z: number }));
    const pairs = same <= flip ? [[0, 0], [1, 1]] : [[0, 1], [1, 0]];
    for (const [p, q] of pairs as [number, number][]) {
      const gap = d(ea[p] as { x: number; z: number }, eb[q] as { x: number; z: number });
      if (gap <= EDGE_STEP_M) continue;
      list.push({ strip: a.id, with: b.id, where: 'joint', side: p === 0 ? 'left' : 'right', moveM: r2(gap), overM: 0, x: r2((ea[p] as { x: number }).x), z: r2((ea[p] as { z: number }).z) });
      worst = Math.max(worst, gap);
    }
  }
  list.sort((p, q) => q.moveM - p.moveM || (p.strip < q.strip ? -1 : 1));
  return { strips: strips.length, steps: list.length, slivers: sliverList.length, worstStepM: r2(worst), list, sliverList };
}
