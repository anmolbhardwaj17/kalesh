// The paths of one arriving arm never cross (P2-1157). A junction serves crossing paths one at a time, so an arm whose
// lanes cross on their way to the exits drains like one lane: at a road split (f:jf4853, four lanes into two roads)
// every lane had a path into both exits, and lanes filled in for an exit's leaving lanes crossed the straight on. Here
// an arm whose planned paths cross has its lanes shared out again in order, kerb side lanes (the driver's left, Delhi
// keeps left) to the kerb side exit: each exit keeps the leaving lanes it reached, a U-turn stays as it is, turn lane
// designations win. Of the ways to share the lanes out, the one whose paths cross least (the planner's own path
// geometry when given, else the lane order) and that is nearest the share of each exit's leaving lanes is kept. Pure.
import type { P2 } from '../geom.ts';
import type { ArmLane, ArmView, PathGeom, Turn, TurnKind } from './connect.ts';
import { outsideRing } from './routes.ts';

/** True when the path of arm `from`, lane `a` into arm `toA` lane `la`, crosses its path from lane `b` into `toB` lane `lb`. */
export type ArmCross = (from: number, a: ArmLane, toA: number, la: ArmLane, b: ArmLane, toB: number, lb: ArmLane) => boolean;

export interface ArmCtx {
  /** Arriving lanes of each arm, kerb lane first, and leaving lanes, kerb lane first (connect.ts arriving, leaving). */
  ins: readonly ArmLane[][];
  outs: readonly ArmLane[][];
  /** Where the mouth of arm j lies seen from arm i's cut line, along its traffic: degrees, positive to the left (mouthSide). */
  side: (i: number, j: number) => number;
  crosses?: ArmCross;
}

/**
 * Where the mouth of arm j lies seen from arm i's cut line along its arriving traffic, in degrees, positive to the left:
 * the order of the exits across the arm's lanes. Not the turning angle: a road that leaves on the left and bends right
 * at once (a slip back) turns right but lies on the left, and its path crosses every lane that goes straight on.
 */
export function mouthSide(arms: readonly ArmView[], i: number, j: number): number {
  const a = arms[i] as ArmView;
  const b = arms[j] as ArmView;
  const hx = -a.ox;
  const hz = -a.oz;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // positive turns left: the same sense as connect.ts turnAngle
  return (Math.atan2(dx * hz - dz * hx, hx * dx + hz * dz) * 180) / Math.PI;
}

/** At most this many ways of sharing an arm's lanes out are tried (a wider arm takes the share of leaving lanes alone). */
const MAX_TRIES = 256;

/** The exits of arm i from the kerb side (the most to the left) to the fast side: by where their mouths lie, a U-turn last. */
function rankOf(c: ArmCtx, i: number, turns: readonly Turn[]): (j: number) => number {
  const u = new Set(turns.filter((t) => t.from === i && t.kind === 'u').map((t) => t.to));
  return (j: number): number => (u.has(j) ? -1000 : c.side(i, j));
}

/** Pairs of paths of arm i that cross in lane order: from two lanes, the one nearer the kerb into a leaving lane further from it. */
export function armInversions(c: ArmCtx, i: number, turns: readonly Turn[]): number {
  const rank = rankOf(c, i, turns);
  const ai = c.ins[i] as ArmLane[];
  const exits = [...new Set(turns.filter((t) => t.from === i).map((t) => t.to))].sort((x, y) => rank(y) - rank(x) || x - y);
  const base = new Map<number, number>();
  let at = 0;
  for (const j of exits) {
    base.set(j, at);
    at += (c.outs[j] as ArmLane[]).length + 1;
  }
  const of = turns.filter((t) => t.from === i).map((t) => [ai.findIndex((l) => l.k === t.fromLane), (base.get(t.to) as number) + (c.outs[t.to] as ArmLane[]).findIndex((l) => l.k === t.toLane)] as const);
  let n = 0;
  for (let x = 0; x < of.length; x++) {
    for (let y = x + 1; y < of.length; y++) {
      const [a1, t1] = of[x] as readonly [number, number];
      const [a2, t2] = of[y] as readonly [number, number];
      if ((a1 < a2 && t1 > t2) || (a2 < a1 && t2 > t1)) n++;
    }
  }
  return n;
}

const laneOf = (list: readonly ArmLane[], k: number): ArmLane => list.find((l) => l.k === k) as ArmLane;

/** Pairs of paths of arm i, from two lanes into two lanes, whose lines cross (the given geometry), or null without one. */
function geoCrossings(c: ArmCtx, i: number, turns: readonly Turn[]): number | null {
  if (!c.crosses) return null;
  const ai = c.ins[i] as ArmLane[];
  const of = turns.filter((t) => t.from === i);
  let n = 0;
  for (let x = 0; x < of.length; x++) {
    const p = of[x] as Turn;
    for (let y = x + 1; y < of.length; y++) {
      const q = of[y] as Turn;
      if (p.fromLane === q.fromLane || (p.to === q.to && p.toLane === q.toLane)) continue;
      if (c.crosses(i, laneOf(ai, p.fromLane), p.to, laneOf(c.outs[p.to] as ArmLane[], p.toLane), laneOf(ai, q.fromLane), q.to, laneOf(c.outs[q.to] as ArmLane[], q.toLane))) n++;
    }
  }
  return n;
}

/** Pairs of paths of arm i that cross: by the geometry when given, else by the lane order. */
export function armCrossingCount(c: ArmCtx, i: number, turns: readonly Turn[]): number {
  return geoCrossings(c, i, turns) ?? armInversions(c, i, turns);
}

/** Every order of a short list. */
function permutations<T>(list: readonly T[]): T[][] {
  if (list.length <= 1) return [[...list]];
  const out: T[][] = [];
  list.forEach((x, k) => {
    for (const rest of permutations([...list.slice(0, k), ...list.slice(k + 1)])) out.push([x, ...rest]);
  });
  return out;
}

/** Every way to cut `n` lanes into `m` blocks of one lane or more, in order (sizes), up to `cap` of them. */
function compositions(n: number, m: number, cap: number): number[][] {
  const out: number[][] = [];
  const walk = (left: number, parts: number[]): void => {
    if (out.length >= cap) return;
    if (parts.length === m - 1) {
      if (left >= 1) out.push([...parts, left]);
      return;
    }
    for (let s = 1; s <= left - (m - 1 - parts.length); s++) walk(left - s, [...parts, s]);
  };
  if (m >= 1 && n >= m) walk(n, []);
  return out;
}

interface Exit {
  j: number;
  kind: TurnKind;
  /** Positions of the leaving lanes this arm reached, kerb side first. */
  targets: number[];
  paths: number;
  /** Positions of the arriving lanes marked for this movement, or null (no designations). */
  cand: number[] | null;
}

/**
 * The turns with arm i's lanes shared out again so its paths cross least, or null when they do not cross (or no way of
 * sharing them out crosses less). The new turns stand where the arm's first turn stood, so every other arm's paths keep
 * their places (and their ids).
 */
export function untangleArm(c: ArmCtx, i: number, turns: readonly Turn[], marked: ((kind: TurnKind) => number[]) | null): Turn[] | null {
  const ai = c.ins[i] as ArmLane[];
  if (ai.length < 2) return null;
  const inv0 = armInversions(c, i, turns);
  const geo0 = geoCrossings(c, i, turns);
  if (inv0 === 0 && !geo0) return null;
  const rank = rankOf(c, i, turns);
  const mine = turns.filter((t) => t.from === i && t.kind !== 'u');
  const uTurns = turns.filter((t) => t.from === i && t.kind === 'u');
  const pos = (k: number): number => ai.findIndex((l) => l.k === k);
  const firstSeen: number[] = [];
  for (const t of mine) if (!firstSeen.includes(t.to)) firstSeen.push(t.to);
  const info = new Map<number, Exit>(firstSeen.map((j) => {
    const of = mine.filter((t) => t.to === j);
    const bo = c.outs[j] as ArmLane[];
    const kind = (of[0] as Turn).kind;
    return [j, {
      j, kind, paths: of.length,
      targets: [...new Set(of.map((t) => bo.findIndex((l) => l.k === t.toLane)))].sort((a, b) => a - b),
      cand: marked ? marked(kind).map(pos).filter((p) => p >= 0).sort((a, b) => a - b) : null,
    }];
  }));
  const ranked = [...firstSeen].sort((x, y) => rank(y) - rank(x) || x - y);
  // the exits in the order their mouths lie; where the lines still cross in that order (a mouth that lies where its
  // road does not lead), every other order of up to four exits
  const orders = [ranked, ...(geo0 && ranked.length <= 4 ? permutations(ranked).filter((o) => o.some((j, k) => j !== ranked[k])) : [])];
  type Scored = { turns: Turn[]; score: number[] };
  const scoreOf = (ts: Turn[], dev: number): number[] => [geoCrossings(c, i, ts) ?? 0, armInversions(c, i, ts), dev];
  let best: Scored = { turns: turns as Turn[], score: [geo0 ?? 0, inv0, Infinity] };
  const better = (a: number[], b: number[]): boolean => {
    for (let k = 0; k < a.length; k++) if ((a[k] as number) !== (b[k] as number)) return (a[k] as number) < (b[k] as number);
    return false;
  };
  let tries = 0;
  for (const order of orders) {
    const exits = order.map((j) => info.get(j) as Exit);
    // exits with several paths take blocks of lanes; an exit with one path takes the lane between the blocks at its place
    const multi = exits.filter((e) => e.paths > 1);
    const blocks = multi.length ? multi : exits;
    const singles = exits.filter((e) => !blocks.includes(e));
    const pooled = marked ? [...new Set(blocks.flatMap((e) => e.cand ?? []))].sort((a, b) => a - b) : ai.map((_, k) => k);
    const pool = pooled.length ? pooled : ai.map((_, k) => k);
    const M = blocks.length;
    const W = blocks.reduce((s, e) => s + e.targets.length, 0);
    const share = blocks.map((e) => (pool.length * e.targets.length) / W);
    const nearestOf = (cand: number[], want: number): number => cand.reduce((b, x) => (Math.abs(x - want) < Math.abs(b - want) ? x : b), cand[0] as number);
    // the block lanes of each way to share the pool out
    const ways: number[][][] = [];
    if (pool.length >= M) {
      for (const sizes of compositions(pool.length, M, MAX_TRIES)) {
        let at = 0;
        ways.push(sizes.map((n) => {
          const b = pool.slice(at, at + n);
          at += n;
          return b;
        }));
      }
    } else ways.push(blocks.map((_, k) => [pool[Math.floor((k * pool.length) / M)] as number]));
    const build = (lanes: Map<Exit, number[]>): Turn[] => {
      const made: { e: Exit; a: number; b: number }[] = [];
      for (const e of exits) {
        const ls = lanes.get(e) as number[];
        const k = ls.length;
        const p = e.targets.length;
        if (k >= p) ls.forEach((a, t) => made.push({ e, a, b: e.targets[Math.floor((t * p) / k)] as number }));
        else e.targets.forEach((b, u) => made.push({ e, a: ls[Math.floor((u * k) / p)] as number, b }));
      }
      // a lane the blocks left out (turn designations) goes the way of the nearest lane on its kerb side, else after it
      const order = new Map(exits.map((e, k) => [e, k]));
      const key = (m: { e: Exit; b: number }): number => (order.get(m.e) as number) * 10000 + m.b;
      for (let a = 0; a < ai.length; a++) {
        if (made.some((m) => m.a === a) || uTurns.some((t) => pos(t.fromLane) === a)) continue;
        const below = made.filter((m) => m.a < a).sort((x, y) => y.a - x.a || key(y) - key(x))[0];
        const above = made.filter((m) => m.a > a).sort((x, y) => x.a - y.a || key(x) - key(y))[0];
        const like = below ?? above;
        if (like) made.push({ e: like.e, a, b: like.b });
      }
      const fresh: Turn[] = [];
      const seen = new Set<string>();
      for (const j of firstSeen) {
        for (const m of made.filter((x) => x.e.j === j).sort((x, y) => x.a - y.a || x.b - y.b)) {
          const t: Turn = { from: i, to: j, fromLane: (ai[m.a] as ArmLane).k, toLane: ((c.outs[j] as ArmLane[])[m.b] as ArmLane).k, kind: m.e.kind };
          const id = `${t.fromLane}>${t.to}:${t.toLane}`;
          if (seen.has(id)) continue;
          seen.add(id);
          fresh.push(t);
        }
      }
      const res: Turn[] = [];
      let put = false;
      for (const t of turns) {
        if (t.from !== i || t.kind === 'u') res.push(t);
        else if (!put) {
          res.push(...fresh);
          put = true;
        }
      }
      return res;
    };
    for (const way of ways) {
      const lanes = new Map<Exit, number[]>();
      let dev = 0;
      blocks.forEach((e, k) => {
        let b = way[k] as number[];
        dev += Math.abs(b.length - (share[k] as number));
        if (e.cand && e.cand.length) {
          const kept = b.filter((p) => (e.cand as number[]).includes(p));
          b = kept.length ? kept : [nearestOf(e.cand, b[Math.floor(b.length / 2)] as number)];
        }
        lanes.set(e, b);
      });
      // each single exit: the last lane of the block before it, or the first of the block after it
      const options = singles.map((e) => {
        const k = exits.indexOf(e);
        const before = exits.slice(0, k).reverse().find((x) => blocks.includes(x));
        const after = exits.slice(k + 1).find((x) => blocks.includes(x));
        const want = [before ? ((lanes.get(before) as number[]).at(-1) as number) : null, after ? ((lanes.get(after) as number[])[0] as number) : null].filter((v): v is number => v !== null);
        const opts = [...new Set((want.length ? want : [0]).map((w) => (e.cand && e.cand.length ? nearestOf(e.cand, w) : w)))];
        return opts;
      });
      const combos = options.reduce((n, o) => n * o.length, 1);
      for (let pick = 0; pick < combos && tries < MAX_TRIES * 4; pick++, tries++) {
        let rest = pick;
        singles.forEach((e, k) => {
          const o = options[k] as number[];
          lanes.set(e, [o[rest % o.length] as number]);
          rest = Math.floor(rest / o.length);
        });
        const ts = build(lanes);
        const sc = scoreOf(ts, dev + pick * 1e-3);
        if (better(sc, best.score)) best = { turns: ts, score: sc };
      }
    }
  }
  return best.turns === turns ? null : best.turns;
}

/** Where two segments cross: the parameters along each, or null. Touching at an end counts (the caller drops end points). */
function segCross(a: P2, b: P2, c: P2, d: P2): [number, number] | null {
  const rx = b.x - a.x;
  const rz = b.z - a.z;
  const sx = d.x - c.x;
  const sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = c.x - a.x;
  const qz = c.z - a.z;
  const t = (qx * sz - qz * sx) / den;
  const u = (qx * rz - qz * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

/** True when two path lines cross away from their ends (END_M from either end of either path). */
export function pathsCross(p: readonly P2[], q: readonly P2[], endM = 0.5): boolean {
  const along = (pts: readonly P2[]): number[] => {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push((s[i - 1] as number) + Math.hypot((pts[i] as P2).x - (pts[i - 1] as P2).x, (pts[i] as P2).z - (pts[i - 1] as P2).z));
    return s;
  };
  const sp = along(p);
  const sq = along(q);
  const lp = sp[sp.length - 1] as number;
  const lq = sq[sq.length - 1] as number;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1] as P2;
    const b = p[i] as P2;
    for (let k = 1; k < q.length; k++) {
      const c = q[k - 1] as P2;
      const d = q[k] as P2;
      // boxes first
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.z, b.z) < Math.min(c.z, d.z) || Math.max(c.z, d.z) < Math.min(a.z, b.z)) continue;
      const hit = segCross(a, b, c, d);
      if (!hit) continue;
      const at = (sp[i - 1] as number) + hit[0] * ((sp[i] as number) - (sp[i - 1] as number));
      const bt = (sq[k - 1] as number) + hit[1] * ((sq[k] as number) - (sq[k - 1] as number));
      if (at > endM && at < lp - endM && bt > endM && bt < lq - endM) return true;
    }
  }
  return false;
}

/** A built path of a junction with the other shapes it may take (netstrips.ts buildPaths). */
export interface ShapedPath {
  t: { from: number; fromLane: number; to: number; toLane: number };
  geo: PathGeom;
  alts: () => PathGeom[];
}

/** Arcs, a line along the roads and a direct path are drawn per lane pair: this many rounds of changing one path's shape at most. */
const SHAPE_ROUNDS = 24;

/**
 * Two paths of one arm whose lines cross although their lanes keep order (the shapes differ: a plain arc beside a path
 * along the roads of a junction of several nodes) take the shapes that cross least, then keep most of their length on
 * the planned surface (`ring`). Changes `geo` in place. Pure apart from that.
 */
export function untangleShapes(paths: ShapedPath[], ring: readonly P2[] | null): number {
  const byArm = new Map<number, number[]>();
  paths.forEach((p, k) => {
    const l = byArm.get(p.t.from);
    if (l) l.push(k);
    else byArm.set(p.t.from, [k]);
  });
  const off = (g: PathGeom): number => (ring ? outsideRing(g.pts, ring) : 0);
  let changed = 0;
  for (const list of byArm.values()) {
    const pairOk = (x: number, y: number): boolean => {
      const p = paths[x] as ShapedPath;
      const q = paths[y] as ShapedPath;
      return p.t.fromLane === q.t.fromLane || (p.t.to === q.t.to && p.t.toLane === q.t.toLane);
    };
    const crossOf = (k: number, g: PathGeom): number => {
      let n = 0;
      for (const y of list) if (y !== k && !pairOk(k, y) && pathsCross(g.pts, (paths[y] as ShapedPath).geo.pts)) n++;
      return n;
    };
    const total = (): number => {
      let n = 0;
      for (const k of list) n += crossOf(k, (paths[k] as ShapedPath).geo);
      return n / 2;
    };
    if (total() === 0) continue;
    const alts = new Map<number, PathGeom[]>();
    const altsOf = (k: number): PathGeom[] => {
      let a = alts.get(k);
      if (!a) {
        a = (paths[k] as ShapedPath).alts();
        alts.set(k, a);
      }
      return a;
    };
    // one shape for every path of the arm first (the same kind of line beside each other), then one path at a time
    const kinds = Math.max(0, ...list.map((k) => altsOf(k).length));
    const now = list.map((k) => (paths[k] as ShapedPath).geo);
    let best = { n: total(), off: now.reduce((s, g) => s + off(g), 0), geos: now };
    for (let c = 0; c < kinds; c++) {
      list.forEach((k) => {
        const a = altsOf(k)[c];
        if (a) (paths[k] as ShapedPath).geo = a;
      });
      const n = total();
      const o = list.reduce((s, k) => s + off((paths[k] as ShapedPath).geo), 0);
      if (n < best.n || (n === best.n && o < best.off - 1e-6)) best = { n, off: o, geos: list.map((k) => (paths[k] as ShapedPath).geo) };
      list.forEach((k, x) => ((paths[k] as ShapedPath).geo = now[x] as PathGeom));
    }
    list.forEach((k, x) => ((paths[k] as ShapedPath).geo = best.geos[x] as PathGeom));
    for (let round = 0; round < SHAPE_ROUNDS && best.n > 0; round++) {
      let move: { k: number; g: PathGeom; gain: number; off: number } | null = null;
      for (const k of list) {
        const cur = crossOf(k, (paths[k] as ShapedPath).geo);
        if (cur === 0) continue;
        for (const g of altsOf(k)) {
          const gain = cur - crossOf(k, g);
          const o = off(g) - off((paths[k] as ShapedPath).geo);
          if (gain > 0 && (!move || gain > move.gain || (gain === move.gain && o < move.off))) move = { k, g, gain, off: o };
        }
      }
      if (!move) break;
      (paths[move.k] as ShapedPath).geo = move.g;
      best.n -= move.gain;
    }
    if (list.some((k, x) => (paths[k] as ShapedPath).geo !== now[x])) changed++;
  }
  return changed;
}

/**
 * The paths of a junction as built (netstrips.ts): shapes that cross least first; an arm whose built paths still cross
 * has its lanes shared out again by the built lines (the planner's lines are the plain arcs, a junction of several nodes
 * builds paths along its roads), then the shapes once more. The strips are cut already: only paths change here.
 */
export function untangleBuilt<M extends ShapedPath & { t: Turn }>(made: M[], c: Omit<ArmCtx, 'crosses'>, marked: readonly (((kind: TurnKind) => number[]) | null)[], shape: (t: Turn) => M, ring: readonly P2[] | null): M[] {
  untangleShapes(made, ring);
  const key = (t: Turn): string => `${t.from}:${t.fromLane}>${t.to}:${t.toLane}`;
  const built = new Map<string, M>(made.map((m) => [key(m.t), m]));
  const lineOf = (t: Turn): PathGeom => {
    let m = built.get(key(t));
    if (!m) {
      m = shape(t);
      built.set(key(t), m);
    }
    return m.geo;
  };
  const crosses: ArmCross = (from, a, ta, la, b, tb, lb) => pathsCross(lineOf({ from, fromLane: a.k, to: ta, toLane: la.k, kind: 'straight' }).pts, lineOf({ from, fromLane: b.k, to: tb, toLane: lb.k, kind: 'straight' }).pts);
  const ctx: ArmCtx = { ...c, crosses };
  let turns = made.map((m) => m.t);
  let changed = false;
  const arms = new Set(turns.map((t) => t.from));
  for (const i of arms) {
    const r = untangleArm(ctx, i, turns, marked[i] ?? null);
    if (!r) continue;
    turns = r;
    changed = true;
  }
  if (!changed) return made;
  const out = turns.map((t) => {
    const m = built.get(key(t)) ?? shape(t);
    return { ...m, t };
  });
  untangleShapes(out, ring);
  return out;
}
