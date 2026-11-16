// The checks of the grey world's edges (P2-193): what the built edge layer (edges.ts) does to the built lanes of the
// tile folder. Counts against the data, the place of each piece, barriers across a road they should not shut, the
// map edge (every road crossing the edge line is at an exit or a listed arm; nothing outside the edge is reached),
// the reach of the car, auto and two-wheeler networks over the lanes the barriers leave open, every block of the
// block sheet reached, and road ends with nothing standing at them (bare stubs). Pure.
import type { P2 } from '../geom.ts';
import { pointInRing } from '../geom.ts';
import type { BuiltLane, LaneGrid } from './edgelanes.ts';
import type { EdgeLayer, EdgeSite } from './edges.ts';

export const REACH_MODES = ['car', 'auto', 'two_wheeler'] as const;
export type ReachMode = (typeof REACH_MODES)[number];
/** A lane end this near a site or a listed road end has something standing at it (m). */
export const END_REACH_M = 25;
/** A vehicle turns round at a dead end onto a lane that starts this near the end (m). */
const TURN_M = 15;
const TILE = 250;
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export interface ReachInput {
  layer: EdgeLayer;
  grid: LaneGrid;
  ring: P2[];
  offset: P2;
  blocks: { id: string; tiles: string[] }[];
  /** Listed road ends, world x and z. */
  roadEnds: P2[];
}

const lenOf = (l: BuiltLane): number => {
  let s = 0;
  for (let i = 3; i < l.pts.length; i += 3) s += Math.hypot((l.pts[i] as number) - (l.pts[i - 3] as number), (l.pts[i + 2] as number) - (l.pts[i - 1] as number));
  return s;
};
const endOf = (l: BuiltLane): P2 => ({ x: l.pts[l.pts.length - 3] as number, z: l.pts[l.pts.length - 1] as number });
const startOf = (l: BuiltLane): P2 => ({ x: l.pts[0] as number, z: l.pts[2] as number });

/** The lanes a site's barrier shuts: every lane on its level that crosses its line. */
export function shutLanes(site: EdgeSite, grid: LaneGrid): number[] {
  const ax = -site.dir[1];
  const az = site.dir[0];
  const w = site.widthM / 2;
  return grid.crossings(site.x - ax * w, site.z - az * w, site.x + ax * w, site.z + az * w).filter((h) => Math.abs(h.y - site.y) < 3).map((h) => h.lane);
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

export function reachCheck(inp: ReachInput): Record<string, unknown> {
  const { layer, grid, ring, offset } = inp;
  const lanes = grid.lanes;
  const ids = new Map<string, number>();
  lanes.forEach((l, i) => ids.set(l.id, i));
  // the lanes the barriers shut (a mission set's barrier shuts too: the debug key opens them)
  const shutBy = new Map<number, string>();
  for (const s of layer.sites) if (s.stops) for (const li of shutLanes(s, grid)) if (!shutBy.has(li)) shutBy.set(li, s.id);
  const outside = lanes.map((l) => !pointInRing(endOf(l), ring) && !pointInRing(startOf(l), ring));
  const len = lanes.map(lenOf);
  // junction paths no lane leads into: the frame tiles link their lanes to each other through a junction and write
  // the paths beside (frame/merge.ts renameFrameLanes); such a path is a spare connector, not a road
  const fed = new Set<number>();
  for (const l of lanes) for (const n of [...l.next, ...l.back]) fed.add(ids.get(n) ?? -1);
  const spare = lanes.map((l, i) => l.kind === 'path' && !fed.has(i) && !l.back.length);
  const res: Record<string, unknown> = {
    _doc: 'Reach over the built lanes of the tile folder with the barriers of the edge layer: a lane that crosses a barrier on its level is shut. A vehicle turns round at a dead end onto a lane that starts within 15 m (the other carriageway or the same street back). parts: strongly connected parts. main: the largest. behindABarrier: parts that hold a lane next to a shut one (backdrop, sets, the far side of an exit), by design. loose: other parts (lanes no barrier explains, km and a place each). blocks: the 82 blocks of the block sheet, reached when a lane of the main part runs through one of the block\'s tiles.',
    shutLanes: shutBy.size,
    spareJunctionPaths: spare.filter(Boolean).length,
  };
  const modes: Record<string, unknown> = {};
  for (const mode of REACH_MODES) {
    const use = (v: number): boolean => {
      const l = lanes[v] as BuiltLane;
      return l.modes.includes(mode) && !shutBy.has(v) && !outside[v] && !spare[v];
    };
    const succ: number[][] = lanes.map(() => []);
    lanes.forEach((l, i) => {
      for (const n of [...l.next, ...l.back]) {
        const j = ids.get(n);
        if (j === undefined) continue;
        (succ[i] as number[]).push(j);
        // a lane both ways: back the way it came
        if (l.back.length || (lanes[j] as BuiltLane).back.length) (succ[j] as number[]).push(i);
      }
    });
    // turning round at a dead end
    let turns = 0;
    lanes.forEach((l, i) => {
      if (!use(i) || (succ[i] as number[]).some((j) => use(j))) return;
      const e = endOf(l);
      for (const h of grid.near(e.x, e.z, TURN_M)) {
        if (h.lane === i || !use(h.lane)) continue;
        const s = startOf(lanes[h.lane] as BuiltLane);
        if (Math.hypot(s.x - e.x, s.z - e.z) > TURN_M) continue;
        (succ[i] as number[]).push(h.lane);
        turns++;
      }
    });
    const { part, parts } = strongParts(lanes.length, (v) => succ[v] as number[], use);
    const size = new Map<number, { lanes: number; km: number; at: P2; nearShut: boolean }>();
    lanes.forEach((l, i) => {
      const p = part[i] as number;
      if (p < 0) return;
      const s = size.get(p) ?? { lanes: 0, km: 0, at: startOf(l), nearShut: false };
      s.lanes++;
      s.km += (len[i] as number) / 1000;
      size.set(p, s);
    });
    // a part is behind a barrier when one of its lanes leads into or comes from a shut lane, or ends near one
    lanes.forEach((l, i) => {
      const p = part[i] as number;
      if (p < 0) return;
      const s = size.get(p) as { nearShut: boolean };
      if (s.nearShut) return;
      if ([...l.next, ...l.back].some((n) => shutBy.has(ids.get(n) ?? -1))) s.nearShut = true;
      else {
        const e = endOf(l);
        if (grid.near(e.x, e.z, 30).some((h) => shutBy.has(h.lane))) s.nearShut = true;
      }
    });
    const sorted = [...size.entries()].sort((a, b) => b[1].km - a[1].km);
    const main = sorted[0];
    const mainPart = main ? main[0] : -1;
    const loose = sorted.slice(1).filter(([, s]) => !s.nearShut);
    const behind = sorted.slice(1).filter(([, s]) => s.nearShut);
    const inMain = new Set<string>();
    lanes.forEach((l, i) => {
      if (part[i] !== mainPart) return;
      for (let k = 0; k < l.pts.length; k += 3) inMain.add(`${Math.floor(((l.pts[k] as number) - offset.x) / TILE)}_${Math.floor(((l.pts[k + 2] as number) - offset.z) / TILE)}`);
    });
    const missed = inp.blocks.filter((b) => !b.tiles.some((t) => inMain.has(t))).map((b) => b.id);
    const used = lanes.filter((_, i) => use(i)).length;
    // the lanes outside the main part: reached from it but no way back (a trap), leading into it but never reached,
    // or neither (an island)
    const pred: number[][] = lanes.map(() => []);
    succ.forEach((s, i) => s.forEach((j) => (pred[j] as number[]).push(i)));
    const walk = (adj: number[][]): Uint8Array => {
      const seen = new Uint8Array(lanes.length);
      const q: number[] = [];
      lanes.forEach((_, i) => {
        if (part[i] === mainPart) {
          seen[i] = 1;
          q.push(i);
        }
      });
      while (q.length) for (const j of adj[q.pop() as number] as number[]) if (use(j) && !seen[j]) { seen[j] = 1; q.push(j); }
      return seen;
    };
    const fwd = walk(succ);
    const bwd = walk(pred);
    const kinds = { trap: 0, neverReached: 0, island: 0 };
    const kindKm = { trap: 0, neverReached: 0, island: 0 };
    const islands: { lane: string; at: [number, number]; cls: string }[] = [];
    lanes.forEach((l, i) => {
      if (!use(i) || part[i] === mainPart) return;
      const k = fwd[i] && !bwd[i] ? 'trap' : bwd[i] && !fwd[i] ? 'neverReached' : 'island';
      kinds[k]++;
      kindKm[k] += (len[i] as number) / 1000;
      if (k === 'island' && islands.length < 30 && !(size.get(part[i] as number)?.nearShut)) islands.push({ lane: l.id, at: [r1(startOf(l).x), r1(startOf(l).z)], cls: l.cls });
    });
    modes[mode] = {
      lanes: used, parts, turnsAtDeadEnds: turns,
      outsideMain: { lanes: kinds, km: { trap: r1(kindKm.trap), neverReached: r1(kindKm.neverReached), island: r1(kindKm.island) }, islandsNotBehindABarrier: islands },
      main: main ? { lanes: main[1].lanes, km: r1(main[1].km), share: r3(main[1].lanes / Math.max(1, used)) } : null,
      behindABarrier: { parts: behind.length, lanes: behind.reduce((n, [, s]) => n + s.lanes, 0), km: r1(behind.reduce((n, [, s]) => n + s.km, 0)) },
      loose: { parts: loose.length, lanes: loose.reduce((n, [, s]) => n + s.lanes, 0), km: r1(loose.reduce((n, [, s]) => n + s.km, 0)), list: loose.slice(0, 40).map(([, s]) => ({ lanes: s.lanes, km: r3(s.km), at: [r1(s.at.x), r1(s.at.z)] })) },
      blocks: { all: inp.blocks.length, reached: inp.blocks.length - missed.length, missed },
    };
  }
  res['modes'] = modes;
  // bare stubs: a lane end with no lane on after it, where no site and no listed road end stands within 25 m
  const stubs: { lane: string; at: [number, number]; cls: string; modes: string[] }[] = [];
  const sitePts = layer.sites.map((s) => ({ x: s.x, z: s.z }));
  lanes.forEach((l, i) => {
    if (l.kind !== 'lane' || l.next.length || outside[i] || shutBy.has(i)) return;
    if (!l.modes.some((m) => (REACH_MODES as readonly string[]).includes(m))) return;
    const e = endOf(l);
    // a lane that runs on into another lane's start (a tile seam with no link, the other carriageway) is not an end
    if (grid.near(e.x, e.z, 2).some((h) => h.lane !== i)) return;
    if (sitePts.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < END_REACH_M)) return;
    if (inp.roadEnds.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < END_REACH_M)) return;
    stubs.push({ lane: l.id, at: [r1(e.x), r1(e.z)], cls: l.cls, modes: l.modes });
  });
  res['bareStubs'] = { count: stubs.length, list: stubs.slice(0, 60) };
  return res;
}

/** The map edge check: every crossing of the edge line by a built road, what it belongs to, and the lanes outside the edge that the main network reaches. */
export function edgeCheck(layer: EdgeLayer): Record<string, unknown> {
  const edge = layer.sites.filter((s) => s.kind === 'edge');
  const leaks = edge.filter((s) => s.at === 'leak');
  const byAt: Record<string, number> = {};
  for (const s of edge) byAt[s.at ?? ''] = (byAt[s.at ?? ''] ?? 0) + 1;
  return {
    _doc: 'Every place a built lane crosses the map edge line (roads/edge.json polygon). Each gets a shut barrier on the line, on its own level; at: the exit or the closed arm it belongs to (within 400 m or 120 m), or leak.',
    crossings: edge.length, byAt, leaks: leaks.length, leakList: leaks.map((s) => ({ id: s.id, at: [s.x, s.z], y: s.y, note: s.note, stretch: s.name })),
    list: edge.map((s) => ({ id: s.id, at: s.at, x: s.x, y: s.y, z: s.z, widthM: s.widthM, note: s.note })),
  };
}
