// Lane links of the frame tile set, mended by rule (P2-193). The lane graph of a bake names what follows each lane
// (`next` at the far end, `back` at the near end of a lane both ways). Two kinds of link were missing or wrong in
// the tiles, and the lanes behind them were cut off from the rest:
//   1. a link the wrong way: where the one lane of a narrow street meets a two-lane section, the lane graph named
//      the lane that arrives there, not the lane that leaves (roads/laneout.ts `follow` pairs the joint's lanes
//      without their sense). Rule: a link names a lane that starts where the link stands; a link onto a one-way lane
//      that ends there moves to the lanes of the same strip that start there.
//   2. a join with other lane counts: where a pilot road goes on as a frame road with more or fewer lanes, lane
//      ends lie up to a lane width apart and the 1.2 m link of merge.ts found nothing. Rule: at the pilot outline
//      every lane that ends with nothing after it names the nearest lane of the other bake that starts beside it and
//      runs the same way, and every lane that starts there with nothing before it is named by the nearest lane that
//      ends beside it.
//   3. a join on a junction box: where the pilot's road end was swallowed into a junction of the pilot bake (or its
//      lanes start some metres inside the outline), the frame lanes stop at the box and no junction path leads on.
//      Rule: a link path is drawn from every such frame lane to every lane that leaves that junction, and from every
//      lane that enters it to every frame lane that starts there (never back along the road it came on); with no
//      junction, to the lane that starts straight ahead within 35 m.
//   4. a turn-back where a divided road stops: where a carriageway arrives at a junction and every path on leads into
//      a road the design shuts (or it has none), and the other carriageway of the road leaves that junction, the
//      design turns back there (ROAD_RULES.md 22.6: "a turn-back where the two carriageways of a divided road meet
//      and the road stops"; its network has a turn at every node). Rule: a link path through the junction from each
//      such lane to the lanes that leave it the other way within 45 m, and into a leaving lane nothing open leads
//      into, from the lanes that arrive the other way. Needs `open` (which lanes the design leaves open to a car).
// The pilot's own files are never changed: in the frame tile folder a pilot tile whose lanes got a link is written
// with a new header only (every array byte for byte). Pure.

export interface LinkLane {
  id: string;
  of: string;
  part: number;
  kind: 'lane' | 'path';
  next: string[];
  back?: string[];
  /** x, y, z per point, world metres, in the direction of travel. */
  pts: readonly number[];
  junction?: string;
  cls?: string;
  widthM?: number;
  layer?: number;
  modes?: string[];
}

/** A place where a frame road starts on a pilot road end (world metres), with the pilot junction that swallowed the end, if one did. */
export interface JoinSpot {
  x: number;
  z: number;
  junction: string | null;
}

/** A link path the bake adds across a join: a junction path of its own, filed with the frame lane it serves. */
export interface BridgePath {
  id: string;
  of: string;
  from: string;
  to: string;
  /** The frame lane piece whose tile holds the path. */
  with: string;
  junction: string;
  cls: string;
  widthM: number;
  layer: number;
  modes: string[];
  pts: number[];
}

export interface LinkChange {
  next: string[];
  back?: string[];
  /** New modes of the piece (the design's access, openroads.ts), when they change. */
  modes?: string[];
}

export interface LinkMend {
  /** New links of every lane piece that changed, by id. */
  changed: Map<string, LinkChange>;
  /** Links moved off a lane that arrives onto the lanes that leave: [lane, wrong, right...]. */
  turned: string[][];
  /** Links made across the pilot outline: [from, to, metres apart]. */
  joined: [string, string, number][];
  /** Wrong-way links with no lane of that strip leaving there (dropped). */
  dropped: [string, string][];
  /** Link paths added at joins on a junction box or across a gap. */
  bridges: BridgePath[];
  /** Joins listed by hand that found no lane at one of their ends (must be empty). */
  listedNotFound: string[];
}

/** A frame lane end this near a join spot belongs to that join; a link path reaches this far (m). */
const SPOT_M = 15;
const BRIDGE_M = 35;
/** Through a junction box of the pilot a link path reaches this far (m): a box that swallowed a short road is long. */
const BOX_M = 60;
/** The two carriageways of a divided road meet at a junction within this (m). */
const TURN_BACK_M = 45;
/** A lane end this near (m) is the end the link stands at. */
const AT_M = 3;
/** Lanes of one strip start within this of a link's place (m). */
const STRIP_START_M = 6;
/** Across a join: lane ends beside each other within this along the road and across it, and in height (m). */
const JOIN_ALONG_M = 2.5;
const JOIN_ACROSS_M = 7;
const JOIN_HEIGHT_M = 0.5;

type P = [number, number];
const startOf = (l: LinkLane): P => [l.pts[0] as number, l.pts[2] as number];
const endOf = (l: LinkLane): P => [l.pts[l.pts.length - 3] as number, l.pts[l.pts.length - 1] as number];
const dist = (a: P, b: P): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (x: number, z: number): P => {
  const L = Math.hypot(x, z) || 1;
  return [x / L, z / L];
};
const dirStart = (l: LinkLane): P => unit((l.pts[3] as number) - (l.pts[0] as number), (l.pts[5] as number) - (l.pts[2] as number));
const dirEnd = (l: LinkLane): P => {
  const n = l.pts.length;
  return unit((l.pts[n - 3] as number) - (l.pts[n - 6] as number), (l.pts[n - 1] as number) - (l.pts[n - 4] as number));
};
const stripName = (l: LinkLane): string | null => {
  if (l.kind !== 'lane') return null;
  const m = /^(f?s\d+)\.\d+$/.exec(l.of);
  return m ? (m[1] as string) : null;
};

/**
 * The links to change. `side` tells the two bakes apart (the pilot's lanes and the frame's): a join is only made
 * between lanes of different sides. The lanes are not changed; apply `changed` to the tiles.
 */
/** A join listed by hand (roads/grey_repairs.json `joins`): a link path from the lane that ends nearest `from` to the lane that starts nearest `to`, world x and z. */
export interface ListedJoin {
  from: [number, number];
  to: [number, number];
  reason: string;
}

/** A listed join finds its lane ends within this (m). */
const LISTED_M = 10;

export function mendLinks(lanes: readonly LinkLane[], side: (l: LinkLane) => string, spots: readonly JoinSpot[] = [], open: ((id: string) => boolean) | null = null, listed: readonly ListedJoin[] = []): LinkMend {
  const work = lanes.map((l) => ({ ...l, next: l.next.slice(), ...(l.back ? { back: l.back.slice() } : {}) }));
  const ids = new Map<string, number>();
  work.forEach((l, i) => ids.set(l.id, i));
  const groups = new Map<string, number[]>();
  const strips = new Map<string, number[]>();
  work.forEach((l, i) => {
    const g = groups.get(l.of);
    if (g) g.push(i);
    else groups.set(l.of, [i]);
    const s = stripName(l);
    if (!s) return;
    const sg = strips.get(s);
    if (sg) sg.push(i);
    else strips.set(s, [i]);
  });
  for (const g of groups.values()) g.sort((a, b) => (work[a] as LinkLane).part - (work[b] as LinkLane).part);
  const touched = new Set<number>();
  const turned: string[][] = [];
  const dropped: [string, string][] = [];
  // 1. links the wrong way
  work.forEach((l, i) => {
    const fix = (list: string[], at: P): void => {
      for (let k = 0; k < list.length; k++) {
        const t = ids.get(list[k] as string);
        if (t === undefined) continue;
        const T = work[t] as LinkLane;
        if (T.back || T.kind !== 'lane' || T.of === l.of) continue;
        const g = groups.get(T.of) as number[];
        if (dist(at, startOf(work[g[0] as number] as LinkLane)) <= AT_M || dist(at, endOf(work[g[g.length - 1] as number] as LinkLane)) > AT_M) continue;
        const right = (strips.get(stripName(T) ?? '') ?? [])
          .filter((j) => (work[j] as LinkLane).part === 0 && !(work[j] as LinkLane).back && dist(at, startOf(work[j] as LinkLane)) < STRIP_START_M)
          .sort((a, b) => dist(at, startOf(work[a] as LinkLane)) - dist(at, startOf(work[b] as LinkLane)) || ((work[a] as LinkLane).id < (work[b] as LinkLane).id ? -1 : 1))
          .map((j) => (work[j] as LinkLane).id);
        const wrong = list[k] as string;
        const add = right.filter((x) => !list.includes(x));
        list.splice(k, 1, ...add);
        k += add.length - 1;
        touched.add(i);
        if (right.length) turned.push([l.id, wrong, ...right]);
        else dropped.push([l.id, wrong]);
      }
    };
    fix(l.next, endOf(l));
    if (l.back) fix(l.back, startOf(l));
  });
  // 2. joins across the outline
  const joined: [string, string, number][] = [];
  const CELL = 20;
  const cells = new Map<string, number[]>();
  const lanesOnly = work.map((_, i) => i).filter((i) => (work[i] as LinkLane).kind === 'lane');
  for (const i of lanesOnly) {
    for (const p of [startOf(work[i] as LinkLane), endOf(work[i] as LinkLane)]) {
      const k = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`;
      const c = cells.get(k);
      if (c) {
        if (!c.includes(i)) c.push(i);
      } else cells.set(k, [i]);
    }
  }
  const nearIdx = (p: P): number[] => {
    const out = new Set<number>();
    const cx = Math.floor(p[0] / CELL);
    const cz = Math.floor(p[1] / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of cells.get(`${cx + a},${cz + b}`) ?? []) out.add(i);
    return [...out].sort((a, b) => a - b);
  };
  interface End { at: P; y: number; dir: P; list: string[] | null; lane: number }
  /** Where a vehicle leaves a lane piece: its far end, and the near end of a lane both ways. */
  const leaves = (i: number): End[] => {
    const l = work[i] as LinkLane;
    const g = groups.get(l.of) as number[];
    const out: End[] = [];
    if (g[g.length - 1] === i) out.push({ at: endOf(l), y: l.pts[l.pts.length - 2] as number, dir: dirEnd(l), list: l.next, lane: i });
    if (l.back && g[0] === i) {
      const d = dirStart(l);
      out.push({ at: startOf(l), y: l.pts[1] as number, dir: [-d[0], -d[1]], list: l.back, lane: i });
    }
    return out;
  };
  /** Where a vehicle enters a lane piece: its near end, and the far end of a lane both ways. */
  const enters = (i: number): End[] => {
    const l = work[i] as LinkLane;
    const g = groups.get(l.of) as number[];
    const out: End[] = [];
    if (g[0] === i) out.push({ at: startOf(l), y: l.pts[1] as number, dir: dirStart(l), list: null, lane: i });
    if (l.back && g[g.length - 1] === i) {
      const d = dirEnd(l);
      out.push({ at: endOf(l), y: l.pts[l.pts.length - 2] as number, dir: [-d[0], -d[1]], list: null, lane: i });
    }
    return out;
  };
  const gap = (dep: End, arr: End): number => {
    const vx = arr.at[0] - dep.at[0];
    const vz = arr.at[1] - dep.at[1];
    const along = Math.abs(vx * dep.dir[0] + vz * dep.dir[1]);
    const across = Math.abs(-vx * dep.dir[1] + vz * dep.dir[0]);
    if (along > JOIN_ALONG_M || across > JOIN_ACROSS_M || Math.abs(arr.y - dep.y) > JOIN_HEIGHT_M) return Infinity;
    if (dep.dir[0] * arr.dir[0] + dep.dir[1] * arr.dir[1] < 0.7) return Infinity;
    return along + across;
  };
  const firstId = (i: number): string => (work[(groups.get((work[i] as LinkLane).of) as number[])[0] as number] as LinkLane).id;
  for (const i of lanesOnly) {
    const l = work[i] as LinkLane;
    for (const dep of leaves(i)) {
      if (!dep.list || dep.list.length) continue;
      let best = -1;
      let bd = Infinity;
      for (const j of nearIdx(dep.at)) {
        if (side(work[j] as LinkLane) === side(l)) continue;
        for (const arr of enters(j)) {
          const d = gap(dep, arr);
          if (d < bd) {
            bd = d;
            best = j;
          }
        }
      }
      if (best < 0) continue;
      dep.list.push(firstId(best));
      touched.add(i);
      joined.push([l.id, (work[best] as LinkLane).id, Math.round(bd * 100) / 100]);
    }
  }
  // a lane that starts at a join with nothing before it: the nearest lane of the other bake that ends beside it
  const named = new Set<string>();
  for (const l of work) {
    for (const n of l.next) named.add(n);
    for (const n of l.back ?? []) named.add(n);
  }
  for (const i of lanesOnly) {
    const l = work[i] as LinkLane;
    if (l.back || l.part !== 0 || named.has(l.id)) continue;
    const arr = enters(i)[0];
    if (!arr) continue;
    let best: End | null = null;
    let bd = Infinity;
    for (const j of nearIdx(arr.at)) {
      if (side(work[j] as LinkLane) === side(l)) continue;
      for (const dep of leaves(j)) {
        const d = gap(dep, arr);
        if (d < bd) {
          bd = d;
          best = dep;
        }
      }
    }
    if (!best || !best.list || best.list.includes(l.id)) continue;
    best.list.push(l.id);
    touched.add(best.lane);
    named.add(l.id);
    joined.push([(work[best.lane] as LinkLane).id, l.id, Math.round(bd * 100) / 100]);
  }
  // 3. link paths at joins on a junction box or across a gap
  const bridges: BridgePath[] = [];
  const curve = (a: End, b: End): number[] => {
    const L = dist(a.at, b.at);
    const c1: P = [a.at[0] + (a.dir[0] * L) / 3, a.at[1] + (a.dir[1] * L) / 3];
    const c2: P = [b.at[0] - (b.dir[0] * L) / 3, b.at[1] - (b.dir[1] * L) / 3];
    const n = Math.max(2, Math.ceil(L / 2));
    const out: number[] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const w = [(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3] as const;
      const r = (v: number): number => Math.round(v * 1000) / 1000;
      out.push(r(w[0] * a.at[0] + w[1] * c1[0] + w[2] * c2[0] + w[3] * b.at[0]), r(a.y + (b.y - a.y) * u), r(w[0] * a.at[1] + w[1] * c1[1] + w[2] * c2[1] + w[3] * b.at[1]));
    }
    return out;
  };
  spots.forEach((spot, si) => {
    const at: P = [spot.x, spot.z];
    const near = nearIdx(at).filter((i) => side(work[i] as LinkLane) === 'frame');
    // the frame lanes that stop here with nothing after them, and the ones that start here with nothing before
    const stops: End[] = [];
    const starts: End[] = [];
    for (const i of near) {
      for (const dep of leaves(i)) if (dep.list && dep.list.length === 0 && dist(dep.at, at) < SPOT_M) stops.push(dep);
      const l = work[i] as LinkLane;
      if (!l.back && l.part === 0 && !named.has(l.id)) for (const arr of enters(i)) if (dist(arr.at, at) < SPOT_M) starts.push(arr);
    }
    if (!stops.length && !starts.length) return;
    // the other bake's lanes that leave from here and that arrive here
    let outs: End[] = [];
    let ins: End[] = [];
    if (spot.junction) {
      const paths = work.map((_, i) => i).filter((i) => (work[i] as LinkLane).kind === 'path' && (work[i] as LinkLane).junction === spot.junction);
      const pathIds = new Set(paths.map((i) => (work[i] as LinkLane).id));
      const outSet = new Set<number>();
      for (const i of paths) for (const nx of (work[i] as LinkLane).next) {
        const j = ids.get(nx);
        if (j !== undefined && (work[j] as LinkLane).kind === 'lane') outSet.add(j);
      }
      outs = [...outSet].sort((a, b) => a - b).flatMap((j) => enters(j).slice(0, 1));
      work.forEach((l, i) => {
        if (l.kind !== 'lane') return;
        if (l.next.some((x) => pathIds.has(x))) ins.push(...leaves(i).filter((d) => d.list === l.next));
        else if (l.back?.some((x) => pathIds.has(x))) ins.push(...leaves(i).filter((d) => d.list === l.back));
      });
    } else {
      const cx = Math.floor(at[0] / CELL);
      const cz = Math.floor(at[1] / CELL);
      const around = new Set<number>();
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const i of cells.get(`${cx + a},${cz + b}`) ?? []) if (side(work[i] as LinkLane) !== 'frame') around.add(i);
      const list = [...around].sort((a, b) => a - b);
      outs = list.flatMap((j) => enters(j));
      ins = list.flatMap((j) => leaves(j));
    }
    const ok = (dep: End, arr: End): boolean => {
      const vx = arr.at[0] - dep.at[0];
      const vz = arr.at[1] - dep.at[1];
      const d = Math.hypot(vx, vz);
      if (d < 0.5 || d > (spot.junction ? BOX_M : BRIDGE_M) || Math.abs(arr.y - dep.y) > 1.5) return false;
      const dot = dep.dir[0] * arr.dir[0] + dep.dir[1] * arr.dir[1];
      // never back along the road it came on; with no junction only straight ahead
      if (spot.junction) return dot > -0.7 && vx * dep.dir[0] + vz * dep.dir[1] > -2;
      return dot > 0.7 && vx * dep.dir[0] + vz * dep.dir[1] > 0 && Math.abs(-vx * dep.dir[1] + vz * dep.dir[0]) < JOIN_ACROSS_M;
    };
    let n = 0;
    const add = (dep: End, arr: End, frameLane: number): void => {
      const from = work[dep.lane] as LinkLane;
      const to = work[arr.lane] as LinkLane;
      if (!dep.list) return;
      const of = `jx${si}.${n++}`;
      const id = `${of}:0`;
      const modes = (from.modes ?? []).filter((m) => (to.modes ?? []).includes(m));
      bridges.push({ id, of, from: from.id, to: firstId(arr.lane), with: (work[frameLane] as LinkLane).id, junction: spot.junction ?? `join${si}`, cls: from.cls ?? '', widthM: from.widthM ?? 3.5, layer: from.layer ?? 0, modes, pts: curve(dep, arr) });
      dep.list.push(id);
      touched.add(dep.lane);
      named.add(to.id);
    };
    for (const dep of stops) {
      const cands = outs.filter((arr) => ok(dep, arr));
      if (spot.junction) for (const arr of cands) add(dep, arr, dep.lane);
      else if (cands.length) add(dep, cands.sort((a, b) => dist(dep.at, a.at) - dist(dep.at, b.at))[0] as End, dep.lane);
    }
    for (const arr of starts) {
      const cands = ins.filter((dep) => ok(dep, arr));
      if (spot.junction) for (const dep of cands) add(dep, arr, arr.lane);
      else if (cands.length) add(cands.sort((a, b) => dist(a.at, arr.at) - dist(b.at, arr.at))[0] as End, arr, arr.lane);
    }
  });
  // 4. turn-backs where a divided road stops at a junction
  if (open) {
    const byJunction = new Map<string, number[]>();
    work.forEach((l, i) => {
      if (l.kind !== 'path' || !l.junction) return;
      const g = byJunction.get(l.junction);
      if (g) g.push(i);
      else byJunction.set(l.junction, [i]);
    });
    /** The lane a path piece finally leads onto. */
    const target = (i: number): number => {
      let cur = i;
      for (let guard = 0; guard < 64; guard++) {
        const nx = (work[cur] as LinkLane).next.map((x) => ids.get(x)).filter((x): x is number => x !== undefined);
        const same = nx.find((j) => (work[j] as LinkLane).of === (work[cur] as LinkLane).of);
        if (same === undefined) return nx[0] ?? -1;
        cur = same;
      }
      return -1;
    };
    const car = (i: number): boolean => i >= 0 && ((work[i] as LinkLane).modes ?? ['car']).includes('car') && open((work[i] as LinkLane).id);
    let n = 0;
    for (const [jid, paths] of [...byJunction.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const firsts = paths.filter((i) => (work[i] as LinkLane).part === 0);
      const firstIds = new Set(firsts.map((i) => (work[i] as LinkLane).id));
      // the lanes that arrive at the junction (they name its paths) and the lanes that leave it (its paths end on them)
      // a path that both its lanes allow a car on but that is itself shut to the car has a line of bollards of the
      // bake across it: no turn-back is drawn there (the posts stand in the arm's mouth, the junction is not reached)
      const noCar = (p: number): boolean => !((work[p] as LinkLane).modes ?? ['car']).includes('car');
      const arrive: { dep: End; ways: number[]; barred: boolean }[] = [];
      work.forEach((l, i) => {
        if (l.kind !== 'lane') return;
        for (const dep of leaves(i)) {
          if (!dep.list || !dep.list.some((x) => firstIds.has(x))) continue;
          const named = dep.list.map((x) => ids.get(x)).filter((x): x is number => x !== undefined);
          arrive.push({ dep, ways: named.map((p) => ((work[p] as LinkLane).kind === 'path' ? (noCar(p) ? -1 : target(p)) : p)), barred: named.some((p) => (work[p] as LinkLane).kind === 'path' && noCar(p) && car(target(p))) });
        }
      });
      const leaveSet = new Set<number>();
      const barredInto = new Set<number>();
      for (const p of firsts) {
        const to = target(p);
        if (to < 0 || (work[to] as LinkLane).kind !== 'lane') continue;
        leaveSet.add(to);
        if (noCar(p)) barredInto.add(to);
      }
      const leave = [...leaveSet].sort((a, b) => a - b).filter(car).flatMap((j) => enters(j).slice(0, 1));
      if (!arrive.length || !leave.length) continue;
      const fed = new Set<number>();
      for (const a of arrive) if (car(a.dep.lane)) for (const w of a.ways) if (w >= 0 && car(w)) fed.add(w);
      const back = (dep: End, arr: End): boolean => dist(dep.at, arr.at) < TURN_BACK_M && dep.dir[0] * arr.dir[0] + dep.dir[1] * arr.dir[1] < -0.5 && stripName(work[dep.lane] as LinkLane) !== stripName(work[arr.lane] as LinkLane) && Math.abs(arr.y - dep.y) < 1.5;
      const made = new Set<string>();
      const add = (dep: End, arr: End): void => {
        const from = work[dep.lane] as LinkLane;
        const to = work[arr.lane] as LinkLane;
        const key = `${from.id}>${to.id}`;
        if (!dep.list || made.has(key)) return;
        made.add(key);
        const of = `jt${n++}.0`;
        const id = `${of}:0`;
        bridges.push({ id, of, from: from.id, to: firstId(arr.lane), with: from.id, junction: jid, cls: from.cls ?? '', widthM: from.widthM ?? 3.5, layer: from.layer ?? 0, modes: (from.modes ?? []).filter((m) => (to.modes ?? []).includes(m)), pts: curve(dep, arr) });
        dep.list.push(id);
        touched.add(dep.lane);
      };
      for (const a of arrive) {
        if (!car(a.dep.lane) || a.barred) continue;
        // (i) the carriageway has no way on for a car here
        if (!a.ways.some((w) => w >= 0 && car(w))) for (const arr of leave) if (!barredInto.has(arr.lane) && back(a.dep, arr)) add(a.dep, arr);
      }
      // (ii) a lane that leaves with nothing open leading into it
      for (const arr of leave) {
        if (fed.has(arr.lane) || barredInto.has(arr.lane)) continue;
        for (const a of arrive) if (car(a.dep.lane) && !a.barred && back(a.dep, arr)) add(a.dep, arr);
      }
    }
  }
  // 5. joins listed by hand: one link path each, from every lane that ends at `from` to every lane that starts at `to`
  const notFound: string[] = [];
  listed.forEach((j, k) => {
    const deps = lanesOnly.flatMap((i) => leaves(i)).filter((d) => dist(d.at, j.from) < LISTED_M);
    const arrs = lanesOnly.flatMap((i) => enters(i)).filter((a) => dist(a.at, j.to) < LISTED_M);
    if (!deps.length || !arrs.length) {
      notFound.push(`${j.from.join(',')} to ${j.to.join(',')}: ${deps.length} lanes end at its start, ${arrs.length} start at its end`);
      return;
    }
    let n = 0;
    for (const dep of deps) for (const arr of arrs) {
      if (!dep.list || dep.lane === arr.lane) continue;
      const from = work[dep.lane] as LinkLane;
      const to = work[arr.lane] as LinkLane;
      const of = `jr${k}.${n++}`;
      const id = `${of}:0`;
      bridges.push({ id, of, from: from.id, to: firstId(arr.lane), with: from.id, junction: `listed${k}`, cls: from.cls ?? '', widthM: from.widthM ?? 3.5, layer: from.layer ?? 0, modes: (from.modes ?? []).filter((m) => (to.modes ?? []).includes(m)), pts: curve(dep, arr) });
      dep.list.push(id);
      touched.add(dep.lane);
    }
  });
  const changed = new Map<string, LinkChange>();
  for (const i of [...touched].sort((a, b) => a - b)) {
    const l = work[i] as LinkLane;
    changed.set(l.id, { next: l.next, ...(l.back ? { back: l.back } : {}) });
  }
  return { changed, turned, joined, dropped, bridges, listedNotFound: notFound };
}

/**
 * A KTL1 tile with the links of some of its lanes replaced: only the header is written again (the arrays after it
 * are addressed from the header's end and stay byte for byte). Returns null when no lane of the tile is in `changed`.
 */
export function patchLaneLinks(bytes: Uint8Array, changed: ReadonlyMap<string, LinkChange>): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headLen = view.getUint32(8, true);
  let text = '';
  for (let i = 0; i < headLen; i++) text += String.fromCharCode(bytes[12 + i] as number);
  const header = JSON.parse(text) as { lanes?: { list?: { id: string; next: string[]; back?: string[]; modes?: string[] }[] } };
  let n = 0;
  for (const l of header.lanes?.list ?? []) {
    const c = changed.get(l.id);
    if (!c) continue;
    l.next = c.next;
    if (c.back !== undefined && l.back !== undefined) l.back = c.back;
    if (c.modes) l.modes = c.modes;
    n++;
  }
  if (n === 0) return null;
  // the codec's own header text: no character past ASCII, padded to four bytes
  let json = JSON.stringify(header).replace(/[\u0080-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
  while (json.length % 4 !== 0) json += ' ';
  const out = new Uint8Array(12 + json.length + (bytes.length - 12 - headLen));
  out.set(bytes.subarray(0, 8), 0);
  new DataView(out.buffer).setUint32(8, json.length, true);
  for (let i = 0; i < json.length; i++) out[12 + i] = json.charCodeAt(i) & 0xff;
  out.set(bytes.subarray(12 + headLen), 12 + json.length);
  return out;
}

/** The lanes of a KTL1 tile in world metres, read from its header and lane points only (no mesh is decoded). */
export function readTileLanes(bytes: Uint8Array): LinkLane[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headLen = view.getUint32(8, true);
  let text = '';
  for (let i = 0; i < headLen; i += 8192) text += String.fromCharCode(...bytes.subarray(12 + i, 12 + Math.min(headLen, i + 8192)));
  const header = JSON.parse(text) as { origin: [number, number, number]; lanes?: { pts: number; list?: (Omit<LinkLane, 'pts'> & { start: number; count: number })[] } };
  const base = 12 + headLen + (header.lanes?.pts ?? 0);
  const [ox, oy, oz] = header.origin;
  return (header.lanes?.list ?? []).map((l) => {
    const pts: number[] = [];
    for (let i = 0; i < l.count; i++) {
      const at = base + (l.start + i) * 12;
      pts.push(Math.round((ox + view.getFloat32(at, true)) * 1000) / 1000, Math.round((oy + view.getFloat32(at + 4, true)) * 1000) / 1000, Math.round((oz + view.getFloat32(at + 8, true)) * 1000) / 1000);
    }
    return { id: l.id, of: l.of, part: l.part, kind: l.kind, next: l.next, ...(l.back ? { back: l.back } : {}), pts, ...(l.junction ? { junction: l.junction } : {}), ...(l.cls !== undefined ? { cls: l.cls } : {}), ...(l.widthM !== undefined ? { widthM: l.widthM } : {}), ...(l.layer !== undefined ? { layer: l.layer } : {}), ...(l.modes ? { modes: l.modes } : {}) };
  });
}
