// The pilot in the one bake against the signed pilot bake (P2-243): the heights of every station of a pilot road in
// the one bake's solve, held against the pilot stage's own lane model and heights (its lanes.json and elevation.json:
// the bake the owner signed). A station is matched by its strip id and its place in plan; a road whose lane model
// came out with other stations is matched to the nearest station of the same road. Changes over the limit are joined
// into places, each with what stands near it (a join with a road of the final road map, a rail line of the design):
// the cause the report names. A place over the limit that no rule explains needs an entry in the explanations.
// Pure.

/** The pilot stage's lane model and heights as its bake wrote them (station: [x, z, ...]). */
export interface SignedPilot {
  strips: readonly { id: string; edge: string; st: readonly (readonly number[])[] }[];
  heights: readonly { id?: string; h: readonly number[] }[];
}

export interface DiffStrip {
  id: string;
  edge: string;
  st: readonly { x: number; z: number; h: number }[];
}

/** A place where the heights changed by more than the limit, world metres. */
export interface DiffPlace {
  at: [number, number];
  stations: number;
  maxM: number;
  /** The largest change, signed: plus is higher than the signed bake. */
  worst: { strip: string; x: number; z: number; signedM: number; nowM: number; changeM: number };
  strips: string[];
  /** The nearest join with a road of the final road map, and how far (m). */
  nearestJoin: { node: string; frameEdge: string; distM: number } | null;
  /** The cause a rule names, or the entry of the explanations that covers the place; null: not explained. */
  explainedBy: string | null;
}

/** An explanation written by hand: a place (world metres) and a radius, with what changed there and why. */
export interface DiffExplanation {
  at: [number, number];
  radiusM: number;
  why: string;
}

export interface PilotDiff {
  _doc: string;
  limitM: number;
  strips: { signed: number; now: number; sameStations: number; otherStations: number; onlyNow: number; onlySigned: number };
  stations: { compared: number; unmatched: number; meanAbsM: number; maxAbsM: number; bySize: Record<string, number> };
  overLimit: { stations: number; places: number; explained: number; unexplained: number; list: DiffPlace[] };
  /** Roads of the signed pilot whose strips have other stations now (the lane model changed there), with where. */
  planChanges: { strips: number; list: { strip: string; x: number; z: number; why: string }[] };
}

/** A change this near a join is the join's (m): a road that ended at the pilot outline was tied to the ground there and goes on now. */
export const JOIN_REACH_M = 400;
/** Stations this near each other in plan are one station (m). */
const SAME_M = 0.05;
/** A station of a road with other stations is matched to the nearest signed station of the road within this (m). */
const NEAR_M = 2.5;
/** Changed stations this near each other are one place (m). */
const PLACE_M = 120;

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const r1 = (v: number): number => Math.round(v * 10) / 10;

export function pilotHeightDiff(signed: SignedPilot, now: readonly DiffStrip[], joins: readonly { node: string; frameEdge: string; x: number; z: number }[], offset: { x: number; z: number }, explanations: readonly DiffExplanation[] = [], limitM = 0.5): PilotDiff {
  const signedBy = new Map<string, number>();
  signed.strips.forEach((s, i) => signedBy.set(s.id, i));
  const byEdge = new Map<string, number[]>();
  signed.strips.forEach((s, i) => {
    const g = byEdge.get(s.edge);
    if (g) g.push(i);
    else byEdge.set(s.edge, [i]);
  });
  const seen = new Set<number>();
  const strips = { signed: signed.strips.length, now: now.length, sameStations: 0, otherStations: 0, onlyNow: 0, onlySigned: 0 };
  const bySize: Record<string, number> = { 'up to 0.05 m': 0, '0.05 to 0.1 m': 0, '0.1 to 0.2 m': 0, '0.2 to 0.5 m': 0, 'over 0.5 m': 0 };
  let compared = 0;
  let unmatched = 0;
  let sum = 0;
  let max = 0;
  const over: { strip: string; x: number; z: number; signedM: number; nowM: number; changeM: number }[] = [];
  const planChanges: PilotDiff['planChanges']['list'] = [];
  const add = (strip: string, x: number, z: number, was: number, is: number): void => {
    const d = is - was;
    const a = Math.abs(d);
    compared++;
    sum += a;
    max = Math.max(max, a);
    bySize[a <= 0.05 ? 'up to 0.05 m' : a <= 0.1 ? '0.05 to 0.1 m' : a <= 0.2 ? '0.1 to 0.2 m' : a <= 0.5 ? '0.2 to 0.5 m' : 'over 0.5 m']!++;
    if (a > limitM) over.push({ strip, x: r1(x + offset.x), z: r1(z + offset.z), signedM: r3(was), nowM: r3(is), changeM: r3(d) });
  };
  // the strips inside a split or a merge are named by a node number of their own lane model ("node/<n>"): they are
  // matched by place, against every signed strip of that kind
  const zoneOld = signed.strips.map((_, i) => i).filter((i) => (signed.strips[i] as SignedPilot['strips'][number]).edge.startsWith('node/'));
  const ZC = 8;
  const zoneGrid = new Map<string, [number, number][]>();
  for (const i of zoneOld) (signed.strips[i] as SignedPilot['strips'][number]).st.forEach((p, k) => {
    const key = `${Math.floor((p[0] as number) / ZC)},${Math.floor((p[1] as number) / ZC)}`;
    const g = zoneGrid.get(key);
    if (g) g.push([i, k]);
    else zoneGrid.set(key, [[i, k]]);
  });
  for (const s of now) {
    if (s.edge.startsWith('node/')) {
      let any = false;
      for (const p of s.st) {
        let best = Infinity;
        let h = NaN;
        let from = -1;
        const cx = Math.floor(p.x / ZC);
        const cz = Math.floor(p.z / ZC);
        for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const [i, k] of zoneGrid.get(`${cx + a},${cz + c}`) ?? []) {
          const q = (signed.strips[i] as SignedPilot['strips'][number]).st[k] as number[];
          const d = Math.hypot(p.x - (q[0] as number), p.z - (q[1] as number));
          if (d < best) {
            best = d;
            h = signed.heights[i]?.h[k] as number;
            from = i;
          }
        }
        if (best <= NEAR_M && Number.isFinite(h)) {
          add(s.id, p.x, p.z, h, p.h);
          seen.add(from);
          any = true;
        } else unmatched++;
      }
      if (any) strips.sameStations++;
      else {
        strips.onlyNow++;
        const m = s.st[Math.floor(s.st.length / 2)];
        if (m) planChanges.push({ strip: s.id, x: r1(m.x + offset.x), z: r1(m.z + offset.z), why: 'a split or merge strip where the signed lane model had none' });
      }
      continue;
    }
    const si = signedBy.get(s.id);
    const old = si !== undefined ? signed.strips[si] : undefined;
    const oldH = si !== undefined ? signed.heights[si]?.h : undefined;
    if (si !== undefined) seen.add(si);
    const same = old !== undefined && oldH !== undefined && old.st.length === s.st.length && s.st.every((p, i) => Math.hypot(p.x - ((old.st[i] as number[])[0] as number), p.z - ((old.st[i] as number[])[1] as number)) <= SAME_M);
    if (same && old && oldH) {
      strips.sameStations++;
      s.st.forEach((p, i) => add(s.id, p.x, p.z, oldH[i] as number, p.h));
      continue;
    }
    // other stations: every station against the nearest signed station of the same road
    const cands = byEdge.get(s.edge) ?? [];
    if (!cands.length) {
      strips.onlyNow++;
      unmatched += s.st.length;
      const m = s.st[Math.floor(s.st.length / 2)];
      if (m) planChanges.push({ strip: s.id, x: r1(m.x + offset.x), z: r1(m.z + offset.z), why: 'a strip of a road the signed lane model had no strip of' });
      continue;
    }
    strips.otherStations++;
    for (const c of cands) seen.add(c);
    const m = s.st[Math.floor(s.st.length / 2)];
    if (m) planChanges.push({ strip: s.id, x: r1(m.x + offset.x), z: r1(m.z + offset.z), why: old ? `${s.st.length} stations where the signed strip has ${old.st.length}, or stations moved in plan` : 'the road is cut into other strips than in the signed lane model' });
    for (const p of s.st) {
      let best = Infinity;
      let h = NaN;
      for (const c of cands) {
        const cs = signed.strips[c] as SignedPilot['strips'][number];
        const ch = signed.heights[c]?.h;
        if (!ch) continue;
        for (let i = 0; i < cs.st.length; i++) {
          const d = Math.hypot(p.x - ((cs.st[i] as number[])[0] as number), p.z - ((cs.st[i] as number[])[1] as number));
          if (d < best) {
            best = d;
            h = ch[i] as number;
          }
        }
      }
      if (best <= NEAR_M && Number.isFinite(h)) add(s.id, p.x, p.z, h, p.h);
      else unmatched++;
    }
  }
  signed.strips.forEach((_, i) => {
    if (!seen.has(i)) strips.onlySigned++;
  });
  // places: changed stations within PLACE_M of each other
  const cell = new Map<string, number[]>();
  over.forEach((o, i) => {
    const k = `${Math.floor(o.x / PLACE_M)},${Math.floor(o.z / PLACE_M)}`;
    const g = cell.get(k);
    if (g) g.push(i);
    else cell.set(k, [i]);
  });
  const group = new Int32Array(over.length).fill(-1);
  let groups = 0;
  for (let i = 0; i < over.length; i++) {
    if (group[i] !== -1) continue;
    const id = groups++;
    const stack = [i];
    group[i] = id;
    while (stack.length) {
      const k = stack.pop() as number;
      const o = over[k] as (typeof over)[number];
      const cx = Math.floor(o.x / PLACE_M);
      const cz = Math.floor(o.z / PLACE_M);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cell.get(`${cx + a},${cz + b}`) ?? []) {
        if (group[j] !== -1) continue;
        const q = over[j] as (typeof over)[number];
        if (Math.hypot(q.x - o.x, q.z - o.z) > PLACE_M) continue;
        group[j] = id;
        stack.push(j);
      }
    }
  }
  const places: DiffPlace[] = [];
  for (let g = 0; g < groups; g++) {
    const list = over.filter((_, i) => group[i] === g);
    const worst = list.reduce((a, b) => (Math.abs(b.changeM) > Math.abs(a.changeM) ? b : a));
    let nearest: DiffPlace['nearestJoin'] = null;
    for (const o of list) for (const j of joins) {
      const d = Math.hypot(j.x + offset.x - o.x, j.z + offset.z - o.z);
      if (!nearest || d < nearest.distM) nearest = { node: j.node, frameEdge: j.frameEdge, distM: r1(d) };
    }
    const ex = explanations.find((e) => list.some((o) => Math.hypot(o.x - e.at[0], o.z - e.at[1]) <= e.radiusM));
    const byRule = nearest && nearest.distM <= JOIN_REACH_M ? `at a join: the pilot road ended at the pilot outline, tied to the ground there, and goes on now as ${nearest.frameEdge} of the final road map (${nearest.distM} m away), so the one solve carries the slope of the road outside into it` : null;
    places.push({ at: [worst.x, worst.z], stations: list.length, maxM: Math.abs(worst.changeM), worst, strips: [...new Set(list.map((o) => o.strip))].slice(0, 12), nearestJoin: nearest, explainedBy: ex ? ex.why : byRule });
  }
  places.sort((a, b) => b.maxM - a.maxM || a.at[0] - b.at[0] || a.at[1] - b.at[1]);
  const explained = places.filter((p) => p.explainedBy !== null).length;
  return {
    _doc: 'The pilot in the one bake against the signed pilot bake (P2-243, tools/bake/frame/pilotdiff.ts): the height of every station of a pilot road in the one solve against the pilot stage\'s own heights (data/pilot_centre/elevation.json, the bake the owner signed). strips: how many kept their stations, how many came out with other stations (planChanges lists them). stations.bySize: the changes by size. overLimit: the changes over the limit joined into places (world metres), each with the cause a rule names (a join with a road of the final road map within 400 m) or the entry of harness/data/pilot_height_changes.json that explains it; unexplained must be 0.',
    limitM, strips, stations: { compared, unmatched, meanAbsM: r3(sum / Math.max(1, compared)), maxAbsM: r3(max), bySize },
    overLimit: { stations: over.length, places: places.length, explained, unexplained: places.length - explained, list: places },
    planChanges: { strips: planChanges.length, list: planChanges.slice(0, 400) },
  };
}

/** A strip of a lane model as the lane compare reads it. */
export interface LaneDiffStrip {
  id: string;
  edge: string;
  lanes: readonly { type: string; dir: number; width: number }[];
  st: readonly { x: number; z: number; b: readonly number[] }[];
}

export interface PilotLaneDiff {
  _doc: string;
  strips: number;
  same: number;
  changed: number;
  /** Changed strips by how far their middle lies from the nearest join (m). */
  byDistance: Record<string, number>;
  /** Changed strips farther than JOIN_REACH_M from every join: must be 0. */
  farFromAJoin: number;
  list: { strip: string; x: number; z: number; joinM: number; what: string }[];
}

/**
 * The pilot's roads in the one lane model against the pilot's own lane model (the model built on the pilot graph
 * alone, the signed one): a strip is the same when it has the same lanes and the same stations to a millimetre.
 * A strip may differ where a road of the final road map goes on from a pilot road (a taper at the join, a strip
 * cut at another place); farther than JOIN_REACH_M from every join none may.
 */
export function pilotLaneDiff(alone: readonly LaneDiffStrip[], now: readonly LaneDiffStrip[], pilotEdges: ReadonlySet<string>, joins: readonly { x: number; z: number }[], offset: { x: number; z: number }): PilotLaneDiff {
  const byId = new Map(now.map((s) => [s.id, s]));
  const lanesOf = (s: LaneDiffStrip): string => s.lanes.map((l) => `${l.type}${l.dir}:${l.width.toFixed(3)}`).join(' ');
  const out: PilotLaneDiff = {
    _doc: 'The pilot\'s roads in the one lane model against the pilot\'s own lane model (tools/bake/frame/pilotdiff.ts pilotLaneDiff): strips of pilot edges with the same lanes and the same stations to a millimetre, and the ones that differ, by how far they lie from the nearest pilot road end a road of the final road map goes on from. farFromAJoin must be 0: the one bake starts the lane model\'s rounds from the pilot\'s own settled state and never changes a pilot road\'s lanes (roads/netctx.ts SettledLanes). World metres.',
    strips: 0, same: 0, changed: 0, byDistance: { 'to 50 m': 0, '50 to 150 m': 0, '150 to 400 m': 0, 'over 400 m': 0 }, farFromAJoin: 0, list: [],
  };
  for (const s of alone) {
    if (!pilotEdges.has(s.edge)) continue;
    out.strips++;
    const t = byId.get(s.id);
    let what = '';
    if (!t) what = 'no strip of this name';
    else if (lanesOf(s) !== lanesOf(t)) what = `lanes ${lanesOf(s)} are ${lanesOf(t)} now`;
    else if (s.st.length !== t.st.length) what = `${s.st.length} stations are ${t.st.length} now`;
    else {
      let d = 0;
      for (let i = 0; i < s.st.length; i++) {
        const p = s.st[i] as LaneDiffStrip['st'][number];
        const q = t.st[i] as LaneDiffStrip['st'][number];
        d = Math.max(d, Math.hypot(p.x - q.x, p.z - q.z));
        for (let k = 0; k < p.b.length; k++) d = Math.max(d, Math.abs((p.b[k] as number) - (q.b[k] ?? Infinity)));
      }
      if (d > 0.001) what = `stations or lane borders moved by up to ${Math.round(d * 100) / 100} m`;
    }
    if (!what) {
      out.same++;
      continue;
    }
    out.changed++;
    const m = s.st[Math.floor(s.st.length / 2)] ?? { x: 0, z: 0 };
    let near = Infinity;
    for (const j of joins) near = Math.min(near, Math.hypot(j.x - m.x, j.z - m.z));
    // a long strip that reaches a join is at the join, wherever its middle lies
    for (const p of [s.st[0], s.st[s.st.length - 1]]) if (p) for (const j of joins) near = Math.min(near, Math.hypot(j.x - p.x, j.z - p.z));
    out.byDistance[near <= 50 ? 'to 50 m' : near <= 150 ? '50 to 150 m' : near <= JOIN_REACH_M ? '150 to 400 m' : 'over 400 m']!++;
    if (near > JOIN_REACH_M) out.farFromAJoin++;
    out.list.push({ strip: s.id, x: r1(m.x + offset.x), z: r1(m.z + offset.z), joinM: Math.round(near), what });
  }
  out.list.sort((a, b) => b.joinM - a.joinM || (a.strip < b.strip ? -1 : 1));
  out.list = out.list.slice(0, 200);
  return out;
}
