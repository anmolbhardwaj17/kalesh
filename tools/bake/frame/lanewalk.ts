// The walk over the built lanes of a tile folder (P2-193): what a vehicle can do on the lane pieces and junction
// paths the tiles hold, as a directed graph of states, and its strongly connected parts. A state is a lane piece in
// its direction of travel, or against it on a lane both ways. Moves:
//   1. links: `next` at the far end, `back` at the near end of a lane both ways. A link into a lane both ways enters
//      it at the end the link stands at.
//   2. a lane change: the drive lanes of one strip lie side by side with paint between them (no strip of the lane
//      model has a kerb or a median between two drive lanes), so a vehicle moves to a lane of its strip that runs
//      the same way beside it.
//   3. a turn-round where a two-way road ends: when no lane of a carriageway side has a way on at a strip end (a
//      dead end, a barrier, the map edge), the vehicle turns onto the lanes of the same strip that run back; a lane
//      nothing leads into is reached the same way. A lane both ways is driven back. Never across to another strip:
//      the two carriageways of a divided road are joined by junctions and median gaps only.
// Pure.
import type { BuiltLane } from './edgelanes.ts';

/** Lanes of one strip this near each other (centre lines, m) are neighbours: a lane change. */
export const CHANGE_M = 5.5;
/** The lanes of one strip lie within this of each other across the road (m). */
export const STRIP_REACH_M = 32;
/** A lane to turn onto has its end at least this far behind the dead end (m). */
const BACK_M = 0.5;
/** Two lane ends of one strip this near along the road are the same strip end (m). */
const SAME_END_M = 8;

/** The strip a lane piece belongs to ("s12" of the pilot, "fs12" of the frame), null for a junction path. */
export function stripOf(l: Pick<BuiltLane, 'of' | 'kind'>): string | null {
  if (l.kind !== 'lane') return null;
  const m = /^(f?s\d+)\.\d+$/.exec(l.of);
  return m ? (m[1] as string) : null;
}

type P = [number, number];
const startOf = (l: BuiltLane): P => [l.pts[0] as number, l.pts[2] as number];
const endOf = (l: BuiltLane): P => [l.pts[l.pts.length - 3] as number, l.pts[l.pts.length - 1] as number];
const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The nearest point of a lane piece to p: distance, the point and the unit direction of travel there. */
function nearOn(p: P, l: BuiltLane): { d: number; at: P; dir: P; fromStart: number; toEnd: number } {
  let best = Infinity;
  let dir: P = [1, 0];
  let at: P = [l.pts[0] as number, l.pts[2] as number];
  let run = 0;
  let pos = 0;
  for (let k = 0; k + 5 < l.pts.length; k += 3) {
    const ax = l.pts[k] as number;
    const az = l.pts[k + 2] as number;
    const vx = (l.pts[k + 3] as number) - ax;
    const vz = (l.pts[k + 5] as number) - az;
    const L2 = vx * vx + vz * vz;
    const L = Math.sqrt(L2);
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - az) * vz) / L2)) : 0;
    const d = Math.hypot(p[0] - ax - vx * t, p[1] - az - vz * t);
    if (d < best) {
      best = d;
      dir = L > 0 ? [vx / L, vz / L] : dir;
      at = [ax + vx * t, az + vz * t];
      pos = run + L * t;
    }
    run += L;
  }
  return { d: best, at, dir, fromStart: pos, toEnd: run - pos };
}

/** A lane change needs the two lanes side by side for this much of their length (m): lanes that only touch end to end at a barrier's cut are not beside each other. */
const BESIDE_M = 1;

/** How a lane piece of the same strip lies to a lane end e with travel direction de: beside it (the nearest point is across the road, not up or down it), and which way it runs. */
function besideEnd(e: P, de: P, q: BuiltLane): { sense: number } | null {
  const h = nearOn(e, q);
  if (h.d > STRIP_REACH_M) return null;
  if (Math.abs((h.at[0] - e[0]) * de[0] + (h.at[1] - e[1]) * de[1]) > SAME_END_M) return null;
  return { sense: h.dir[0] * de[0] + h.dir[1] * de[1] };
}

/** The point a fraction f of the way along a lane piece. */
const pointAt = (l: BuiltLane, f: number): P => {
  let total = 0;
  for (let k = 0; k + 5 < l.pts.length; k += 3) total += Math.hypot((l.pts[k + 3] as number) - (l.pts[k] as number), (l.pts[k + 5] as number) - (l.pts[k + 2] as number));
  let left = total * f;
  for (let k = 0; k + 5 < l.pts.length; k += 3) {
    const L = Math.hypot((l.pts[k + 3] as number) - (l.pts[k] as number), (l.pts[k + 5] as number) - (l.pts[k + 2] as number));
    if (left <= L && L > 0) return [(l.pts[k] as number) + (((l.pts[k + 3] as number) - (l.pts[k] as number)) * left) / L, (l.pts[k + 2] as number) + (((l.pts[k + 5] as number) - (l.pts[k + 2] as number)) * left) / L];
    left -= L;
  }
  return endOf(l);
};

export interface Walk {
  lanes: readonly BuiltLane[];
  /** Per state (2i: piece i its own way, 2i + 1: against it): the states its links lead to. */
  links: number[][];
  /** Per state: the lane changes. */
  changes: number[][];
  /** Lane pieces by strip. */
  strips: Map<string, number[]>;
  /** Per junction path piece: the lane piece the path ends on (-1 for a lane, or a path that leads nowhere). */
  pathTo: Int32Array;
  /** Links that name a lane which does not start where the link stands (a one-way lane entered at its far end), as [from, to, metres]. */
  wrongWay: [string, string, number][];
}

/** The states and moves that do not depend on which lanes are in use: links and lane changes. */
export function buildWalk(lanes: readonly BuiltLane[]): Walk {
  const ids = new Map<string, number>();
  lanes.forEach((l, i) => ids.set(l.id, i));
  const groups = new Map<string, number[]>();
  lanes.forEach((l, i) => {
    const g = groups.get(l.of);
    if (g) g.push(i);
    else groups.set(l.of, [i]);
  });
  for (const g of groups.values()) g.sort((a, b) => (lanes[a] as BuiltLane).part - (lanes[b] as BuiltLane).part);
  const links: number[][] = lanes.flatMap(() => [[], []]);
  const wrongWay: [string, string, number][] = [];
  const enter = (from: number, at: P, name: string): number => {
    const t = ids.get(name);
    if (t === undefined) return -1;
    const T = lanes[t] as BuiltLane;
    const F = lanes[from] as BuiltLane;
    if (!T.both) {
      // a one-way lane is entered at its start; a link that stands at its end is a link the wrong way
      const g = groups.get(T.of) as number[];
      const d0 = dist(at, startOf(T));
      if (T.kind === 'lane' && T.of !== F.of && d0 > 3 && dist(at, endOf(lanes[g[g.length - 1] as number] as BuiltLane)) <= 3) {
        wrongWay.push([F.id, T.id, Math.round(d0 * 10) / 10]);
        return -1;
      }
      return 2 * t;
    }
    if (T.of === F.of) return T.part > F.part ? 2 * t : 2 * t + 1;
    const g = groups.get(T.of) as number[];
    const first = g[0] as number;
    const last = g[g.length - 1] as number;
    return dist(at, startOf(lanes[first] as BuiltLane)) <= dist(at, endOf(lanes[last] as BuiltLane)) ? 2 * first : 2 * last + 1;
  };
  lanes.forEach((l, i) => {
    for (const n of l.next) {
      const t = enter(i, endOf(l), n);
      if (t >= 0) (links[2 * i] as number[]).push(t);
    }
    if (l.both) for (const n of l.back) {
      const t = enter(i, startOf(l), n);
      if (t >= 0) (links[2 * i + 1] as number[]).push(t);
    }
  });
  const strips = new Map<string, number[]>();
  lanes.forEach((l, i) => {
    const s = stripOf(l);
    if (!s) return;
    const g = strips.get(s);
    if (g) g.push(i);
    else strips.set(s, [i]);
  });
  const changes: number[][] = lanes.flatMap(() => [[], []]);
  for (const list of strips.values()) {
    for (const i of list) {
      const p = lanes[i] as BuiltLane;
      const samples = [pointAt(p, 0.1), pointAt(p, 0.5), pointAt(p, 0.9)];
      for (const j of list) {
        const q = lanes[j] as BuiltLane;
        if (j === i || q.of === p.of) continue;
        for (const s of samples) {
          const h = nearOn(s, q);
          if (h.d >= CHANGE_M || h.fromStart < BESIDE_M || h.toEnd < BESIDE_M) continue;
          const dot = nearOn(s, p).dir[0] * h.dir[0] + nearOn(s, p).dir[1] * h.dir[1];
          for (const ps of p.both ? [0, 1] : [0]) {
            for (const qs of q.both ? [0, 1] : [0]) {
              if ((ps ? -1 : 1) * (qs ? -1 : 1) * dot <= 0.5) continue;
              const a = changes[2 * i + ps] as number[];
              if (!a.includes(2 * j + qs)) a.push(2 * j + qs);
              // and back: the neighbour's sample points may all lie past this piece
              const b = changes[2 * j + qs] as number[];
              if (!b.includes(2 * i + ps)) b.push(2 * i + ps);
            }
          }
        }
      }
    }
  }
  const pathTo = new Int32Array(lanes.length).fill(-1);
  lanes.forEach((l, i) => {
    if (l.kind !== 'path') return;
    let cur = l;
    for (let guard = 0; guard < 64; guard++) {
      const nx = cur.next.map((x) => ids.get(x)).filter((x): x is number => x !== undefined);
      const same = nx.find((j) => (lanes[j] as BuiltLane).of === cur.of);
      if (same === undefined) {
        pathTo[i] = nx[0] ?? -1;
        return;
      }
      cur = lanes[same] as BuiltLane;
    }
  });
  return { lanes, links, changes, strips, pathTo, wrongWay };
}

/** Strongly connected parts of a directed graph (iterative Tarjan); part index per node, -1 for nodes left out. */
export function strongParts(n: number, succ: (v: number) => readonly number[], use: (v: number) => boolean): { part: Int32Array; parts: number } {
  const index = new Int32Array(n).fill(-1);
  const low = new Int32Array(n);
  const part = new Int32Array(n).fill(-1);
  const onStack = new Uint8Array(n);
  const stack: number[] = [];
  let idx = 0;
  let parts = 0;
  for (let s = 0; s < n; s++) {
    if (!use(s) || index[s] !== -1) continue;
    const work: [number, number][] = [[s, 0]];
    index[s] = low[s] = idx++;
    stack.push(s);
    onStack[s] = 1;
    while (work.length) {
      const top = work[work.length - 1] as [number, number];
      const v = top[0];
      const out = succ(v);
      if (top[1] < out.length) {
        const w = out[top[1]++] as number;
        if (!use(w)) continue;
        if (index[w] === -1) {
          index[w] = low[w] = idx++;
          stack.push(w);
          onStack[w] = 1;
          work.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v] as number, index[w] as number);
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) low[parent[0]] = Math.min(low[parent[0]] as number, low[v] as number);
      if (low[v] === index[v]) {
        for (;;) {
          const w = stack.pop() as number;
          onStack[w] = 0;
          part[w] = parts;
          if (w === v) break;
        }
        parts++;
      }
    }
  }
  return { part, parts };
}

export interface TurnRound {
  /** Lane piece the vehicle turns from and the one it turns onto. */
  from: number;
  to: number;
  /** ends: no lane of that side of the strip has a way on there. noWayIn: nothing leads into the lane it turns onto. */
  why: 'ends' | 'noWayIn';
  at: P;
}

export interface Reach {
  /** Part per state, -1 for a state not in use. */
  part: Int32Array;
  parts: number;
  /** The part with the most lane length. */
  main: number;
  /** Per lane piece: in the main part (either way of a lane both ways). */
  inMain: Uint8Array;
  /** Per lane piece outside the main part: reached from it (1), leads into it (2), both bits never together. */
  side: Uint8Array;
  turns: TurnRound[];
  /** States of lanes both ways that are driven back at a dead end. */
  reversed: number[];
  succ: number[][];
  /** True when the piece is in use and, for a junction path, leads onto a lane in use. */
  live: (lane: number) => boolean;
}

/** The walk over the lanes in use: turn-rounds for those lanes, strong parts, the main part and what lies outside it. */
export function reachOf(walk: Walk, use: (lane: number) => boolean, lengthOf: (lane: number) => number, extra: readonly [number, number][] = [], stub: (lane: number, from: number) => boolean = () => false): Reach {
  const { lanes, links, changes, strips, pathTo } = walk;
  const n = lanes.length * 2;
  // a junction path is a way only onto a lane in use: a path into a shut lane leads nowhere
  const live = (i: number): boolean => use(i) && ((lanes[i] as BuiltLane).kind !== 'path' || ((pathTo[i] as number) >= 0 && use(pathTo[i] as number)));
  const us = (v: number): boolean => live(v >> 1) && (!(v & 1) || (lanes[v >> 1] as BuiltLane).both);
  const succ: number[][] = links.map((l, v) => (us(v) ? [...l.filter(us), ...(changes[v] as number[]).filter(us)] : []));
  // moves the caller knows of (the turn-back at an exit's booth row)
  for (const [a, b] of extra) if (us(a) && us(b) && !(succ[a] as number[]).includes(b)) (succ[a] as number[]).push(b);
  // a way on into the stub of a shut one-way road in front of its barrier is no way on (P2-218: at Loha Pul the only
  // ways on from a service lane led into the 5 m of a gated carriageway; the vehicle turns round at the junction)
  // (`stub(lane, from)`: the caller says so for a lane `from` of an open road only; from the last metres of a shut
  // road in front of its own barrier the rule would turn the vehicle onto the part behind the barrier)
  const intoStub = (w: number, from: number): boolean => {
    const j = w >> 1;
    const t = (lanes[j] as BuiltLane).kind === 'path' ? (pathTo[j] as number) : j;
    return t >= 0 && stub(t, from);
  };
  const hasOn = (v: number): boolean => (links[v] as number[]).some((w) => us(w) && !intoStub(w, v >> 1));
  // what leads into a state: a link from a lane in use, or from a junction path that a lane in use leads onto. A
  // path whose own lane is shut or cut off leads nothing in (P2-218: the path out of a gated carriageway kept the
  // lane it ends on from being turned onto, and that lane was never reached)
  const hasIn = new Uint8Array(n);
  const isLane = (v: number): boolean => (lanes[v >> 1] as BuiltLane).kind === 'lane';
  const feed = (dead: Uint8Array | null): void => {
    hasIn.fill(0);
    const fed = new Uint8Array(n);
    const queue: number[] = [];
    for (let v = 0; v < n; v++) {
      if (!us(v) || !isLane(v) || (dead && dead[v])) continue;
      for (const w of links[v] as number[]) {
        if (!us(w)) continue;
        hasIn[w] = 1;
        if (!isLane(w) && !fed[w]) {
          fed[w] = 1;
          queue.push(w);
        }
      }
    }
    while (queue.length) {
      for (const w of links[queue.pop() as number] as number[]) {
        if (!us(w)) continue;
        hasIn[w] = 1;
        if (!isLane(w) && !fed[w]) {
          fed[w] = 1;
          queue.push(w);
        }
      }
    }
  };
  feed(null);
  // a one-way lane that nothing leads into, that no lane of its strip can turn onto (rule ii below) and that no lane
  // with a way in changes onto is never entered (the last metres of a shut carriageway between its barrier and the
  // junction): what it links to is not led into by it
  {
    const turnOnto = (a: number): boolean => {
      const A = lanes[a] as BuiltLane;
      const st = stripOf(A);
      if (!st) return false;
      const s0 = startOf(A);
      const ds = nearOn(s0, A).dir;
      for (const q of strips.get(st) ?? []) {
        const Q = lanes[q] as BuiltLane;
        if (Q.both || !live(q) || Q.of === A.of) continue;
        const b = besideEnd(s0, ds, Q);
        if (b && b.sense < -0.5) return true;
      }
      return false;
    };
    const dead = new Uint8Array(n);
    let any = false;
    for (let v = 0; v < n; v += 2) {
      const i = v >> 1;
      if (!us(v) || !isLane(v) || (lanes[i] as BuiltLane).both || hasIn[v] || turnOnto(i)) continue;
      dead[v] = 1;
      any = true;
    }
    if (any) {
      // a lane change from a lane that has a way in brings it to life, round by round
      for (let again = true; again;) {
        again = false;
        for (let v = 0; v < n; v += 2) {
          if (dead[v] || !us(v)) continue;
          for (const w of changes[v] as number[]) if (dead[w]) {
            dead[w] = 0;
            again = true;
          }
        }
      }
      if (dead.some((d) => d === 1)) feed(dead);
    }
  }
  const turns: TurnRound[] = [];
  const reversed: number[] = [];
  for (const list of strips.values()) {
    const oneWay = list.filter((i) => !(lanes[i] as BuiltLane).both && live(i));
    for (const a of oneWay) {
      const A = lanes[a] as BuiltLane;
      // (i) the carriageway side ends at this lane end
      if (!hasOn(2 * a)) {
        const e = endOf(A);
        const de = nearOn(e, A).dir;
        let ends = true;
        const back: number[] = [];
        for (const q of oneWay) {
          const Q = lanes[q] as BuiltLane;
          if (Q.of === A.of) continue;
          const b = besideEnd(e, de, Q);
          if (!b) continue;
          if (b.sense > 0.5) {
            // a lane the same way beside this end: it must end here too, with no way on
            const qe = endOf(Q);
            if (Math.abs((qe[0] - e[0]) * de[0] + (qe[1] - e[1]) * de[1]) > SAME_END_M || hasOn(2 * q)) ends = false;
          } else if (b.sense < -0.5) {
            // the lane to turn onto runs back from here: its end lies behind this end. One that ends level with it
            // lies past the dead end (the far side of a barrier that cut both lanes). A stub of a few metres in
            // front of a gate still has its way back.
            // It also starts here: a part that starts far ahead comes from past the dead end (the far side again,
            // where the barrier's line is skew and its end lies a little behind).
            const qe = endOf(Q);
            const qs = startOf(Q);
            if ((qe[0] - e[0]) * de[0] + (qe[1] - e[1]) * de[1] < -BACK_M && (qs[0] - e[0]) * de[0] + (qs[1] - e[1]) * de[1] <= SAME_END_M) back.push(q);
          }
        }
        if (ends) for (const b of back) {
          (succ[2 * a] as number[]).push(2 * b);
          turns.push({ from: a, to: b, why: 'ends', at: e });
        }
      }
      // (ii) nothing leads into the lanes that start here: reached by turning round from the lanes that arrive
      if (!hasIn[2 * a]) {
        const s = startOf(A);
        const ds = nearOn(s, A).dir;
        let none = true;
        const from: number[] = [];
        for (const q of oneWay) {
          const Q = lanes[q] as BuiltLane;
          if (Q.of === A.of) continue;
          const b = besideEnd(s, ds, Q);
          if (!b) continue;
          if (b.sense > 0.5) {
            const qs = startOf(Q);
            if (Math.abs((qs[0] - s[0]) * ds[0] + (qs[1] - s[1]) * ds[1]) > SAME_END_M || hasIn[2 * q]) none = false;
          } else if (b.sense < -0.5) {
            // the lane to turn from arrives here: its start lies ahead of this start (it comes back towards it); one
            // that starts level with it comes from the far side
            const qs = startOf(Q);
            const qe = endOf(Q);
            if ((qs[0] - s[0]) * ds[0] + (qs[1] - s[1]) * ds[1] > BACK_M && (qe[0] - s[0]) * ds[0] + (qe[1] - s[1]) * ds[1] >= -SAME_END_M) from.push(q);
          }
        }
        if (none) for (const b of from) {
          if ((succ[2 * b] as number[]).includes(2 * a)) continue;
          (succ[2 * b] as number[]).push(2 * a);
          turns.push({ from: b, to: a, why: 'noWayIn', at: s });
        }
      }
    }
  }
  // a lane both ways is driven back where it has no way on, and entered backwards where nothing leads in
  lanes.forEach((l, i) => {
    if (!l.both || !live(i)) return;
    for (const v of [2 * i, 2 * i + 1]) {
      if (!hasOn(v) || !hasIn[v ^ 1]) {
        if (!(succ[v] as number[]).includes(v ^ 1)) {
          (succ[v] as number[]).push(v ^ 1);
          if (!hasOn(v)) reversed.push(v);
        }
      }
    }
  });
  const { part, parts } = strongParts(n, (v) => succ[v] as number[], us);
  const size = new Map<number, number>();
  for (let v = 0; v < n; v += 2) {
    const i = v >> 1;
    const seen = new Set<number>();
    for (const w of [v, v + 1]) {
      const p = part[w] as number;
      if (p < 0 || seen.has(p)) continue;
      seen.add(p);
      size.set(p, (size.get(p) ?? 0) + lengthOf(i));
    }
  }
  let main = -1;
  let best = -1;
  for (const [p, s] of size) if (s > best || (s === best && p < main)) {
    best = s;
    main = p;
  }
  const pred: number[][] = succ.map(() => []);
  succ.forEach((s, v) => s.forEach((w) => (pred[w] as number[]).push(v)));
  const flood = (adj: number[][]): Uint8Array => {
    const seen = new Uint8Array(n);
    const q: number[] = [];
    for (let v = 0; v < n; v++) if (part[v] === main && main >= 0) {
      seen[v] = 1;
      q.push(v);
    }
    while (q.length) for (const w of adj[q.pop() as number] as number[]) if (us(w) && !seen[w]) {
      seen[w] = 1;
      q.push(w);
    }
    return seen;
  };
  const fwd = flood(succ);
  const bwd = flood(pred);
  const inMain = new Uint8Array(lanes.length);
  const side = new Uint8Array(lanes.length);
  lanes.forEach((_, i) => {
    if (!live(i)) return;
    if (part[2 * i] === main || part[2 * i + 1] === main) inMain[i] = 1;
    else side[i] = (fwd[2 * i] || fwd[2 * i + 1] ? 1 : 0) | (bwd[2 * i] || bwd[2 * i + 1] ? 2 : 0);
  });
  return { part, parts, main, inMain, side, turns, reversed, succ, live };
}
