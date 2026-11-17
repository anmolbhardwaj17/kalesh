// Lane links of the tile set, mended by rule (P2-193) before the tiles are cut. The lane graph of a bake names what
// follows each lane (`next` at the far end, `back` at the near end of a lane both ways). Links that are missing or
// wrong cut the lanes behind them off from the rest:
//   1. a link the wrong way: where the one lane of a narrow street meets a two-lane section, the lane graph named
//      the lane that arrives there, not the lane that leaves (roads/laneout.ts `follow` pairs the joint's lanes
//      without their sense). Rule: a link names a lane that starts where the link stands; a link onto a one-way lane
//      that ends there moves to the lanes of the same strip that start there.
//   2. a turn-back where a divided road stops: where a carriageway arrives at a junction and every path on leads into
//      a road the design shuts (or it has none), and the other carriageway of the road leaves that junction, the
//      design turns back there (ROAD_RULES.md 22.6: "a turn-back where the two carriageways of a divided road meet
//      and the road stops"; its network has a turn at every node). Rule: a link path through the junction from each
//      such lane to the lanes that leave it the other way within 45 m, and into a leaving lane nothing open leads
//      into, from the lanes that arrive the other way. Needs `open` (which lanes the design leaves open to a car).
//   3. a join listed by hand (roads/grey_repairs.json `joins`): one link path each.
// Until P2-243 the tile set was made of two bakes, and two more rules joined the lanes of the pilot bake and the
// frame bake across the pilot outline (other lane counts at a join, a frame road that started on a pilot junction
// box). The whole map is one lane model now: a pilot road and the road of the design that goes on from it are strips
// that meet at a joint, linked by the lane model itself. Pure.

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

/** A link path the rules add: a junction path of its own, filed with the lane it serves. */
export interface BridgePath {
  id: string;
  of: string;
  from: string;
  to: string;
  /** The lane piece whose tile holds the path. */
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
  /** Wrong-way links with no lane of that strip leaving there (dropped). */
  dropped: [string, string][];
  /** Link paths added: turn-backs (jt...) and the joins listed by hand (jr...). */
  bridges: BridgePath[];
  /** Joins listed by hand that found no lane at one of their ends (must be empty). */
  listedNotFound: string[];
}

/** The two carriageways of a divided road meet at a junction within this (m). */
const TURN_BACK_M = 45;
/** A lane end this near (m) is the end the link stands at. */
const AT_M = 3;
/** Lanes of one strip start within this of a link's place (m). */
const STRIP_START_M = 6;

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

/** A join listed by hand (roads/grey_repairs.json `joins`): a link path from the lane that ends nearest `from` to the lane that starts nearest `to`, world x and z. */
export interface ListedJoin {
  from: [number, number];
  to: [number, number];
  reason: string;
}

/** A listed join finds its lane ends within this (m). */
const LISTED_M = 10;

/** The links to change. The lanes are not changed; apply `changed` to them before the tiles are cut. */
export function mendLinks(lanes: readonly LinkLane[], open: ((id: string) => boolean) | null = null, listed: readonly ListedJoin[] = []): LinkMend {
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
  // where a vehicle leaves and enters every lane piece
  const lanesOnly = work.map((_, i) => i).filter((i) => (work[i] as LinkLane).kind === 'lane');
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
  const firstId = (i: number): string => (work[(groups.get((work[i] as LinkLane).of) as number[])[0] as number] as LinkLane).id;
  // link paths: a curve from the end of one lane to the start of another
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
  // 2. turn-backs where a divided road stops at a junction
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
  // 3. joins listed by hand: one link path each, from every lane that ends at `from` to every lane that starts at `to`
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
  return { changed, turned, dropped, bridges, listedNotFound: notFound };
}
