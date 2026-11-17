// The design's access wins in the frame tile set (P2-193, ROAD_RULES.md 21.3 "the copy that can be used wins").
// The pilot bake has its own access model: it shuts some lanes to a vehicle and stands lines of bollards across the
// arms of a junction (mesh/barriers.ts transitionLines; where a closed way runs through, the lines go across the car
// arms, so Janpath is cut where it crosses Kartavya Path). The final road map says which roads a car, an auto and a
// two-wheeler may use. Where it leaves a road open to a vehicle and the tiles shut it, the tiles follow the map:
//   1. a lane of a piece the design leaves open to a vehicle carries that vehicle;
//   2. a junction path between two such lanes carries it too;
//   3. the line of bollards that shut such a path to cars or autos is taken out (its posts and bars, drawn and solid).
// A line of bollards stops a car and an auto alike (gaps under 1.3 m). On a road the design gives the auto and not the
// car the line is taken out too (P2-218): the edge layer stands access posts in that mouth whose gap lets an auto and
// a two-wheeler through and stops a car (edgechecks.ts openMouths: a car goes wherever an auto goes where nothing is
// built). The two-wheeler passes any line of posts and follows the design everywhere.
// The other way round (the design shuts a road to a vehicle that the tiles let in) nothing is changed here: that
// needs something built (posts), and is listed by the reach check. The pilot's own tile folder is never changed. Pure.
import type { TileContent } from '../tile/codec.ts';
import type { LinkLane } from './lanelinks.ts';

/** The lane modes this rule decides and the design's name for each. */
export const ACCESS_MODES: readonly [string, string][] = [['car', 'car'], ['auto', 'auto'], ['two_wheeler', 'scooter']];
/** A line of bollards stands within this of the lane end it shuts (m): a few metres inside the arm, across its lanes. */
export const LINE_REACH_M = 8.5;

export interface AccessFix {
  /** New modes of every lane piece and path piece that changes, by id. */
  modes: Map<string, string[]>;
  /** World x, z of the lane ends where a line of bollards is taken out. */
  points: [number, number][];
  opened: { lanes: number; paths: number; byMode: Record<string, number> };
}

/**
 * What to open. `usable(i, designMode)`: true when the design leaves the piece of lane i open to that vehicle, false
 * when it shuts it, null when the lane has no piece of its own (a junction path, the strip inside a split).
 */
export function accessFix(lanes: readonly LinkLane[], usable: (i: number, designMode: string) => boolean | null): AccessFix {
  const ids = new Map<string, number>();
  lanes.forEach((l, i) => ids.set(l.id, i));
  const cur = lanes.map((l) => (l.modes ?? []).slice());
  const touched = new Set<number>();
  const opened = { lanes: 0, paths: 0, byMode: {} as Record<string, number> };
  const bump = (m: string): void => {
    opened.byMode[m] = (opened.byMode[m] ?? 0) + 1;
  };
  // 1. lanes
  lanes.forEach((l, i) => {
    if (l.kind !== 'lane' || !l.modes) return;
    let any = false;
    for (const [m, dm] of ACCESS_MODES) {
      if ((cur[i] as string[]).includes(m) || usable(i, dm) !== true) continue;
      (cur[i] as string[]).push(m);
      bump(m);
      any = true;
    }
    if (any) {
      touched.add(i);
      opened.lanes++;
    }
  });
  // 2. paths: every piece of a path between two lanes that carry the vehicle
  const groups = new Map<string, number[]>();
  lanes.forEach((l, i) => {
    if (l.kind !== 'path') return;
    const g = groups.get(l.of);
    if (g) g.push(i);
    else groups.set(l.of, [i]);
  });
  const fromOf = new Map<string, number[]>();
  lanes.forEach((l, i) => {
    if (l.kind !== 'lane') return;
    for (const n of [...l.next, ...(l.back ?? [])]) {
      const j = ids.get(n);
      if (j === undefined || (lanes[j] as LinkLane).kind !== 'path') continue;
      const of = (lanes[j] as LinkLane).of;
      const g = fromOf.get(of);
      if (g) g.push(i);
      else fromOf.set(of, [i]);
    }
  });
  const points: [number, number][] = [];
  const near = (p: [number, number]): boolean => points.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5);
  for (const [of, g] of [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    g.sort((a, b) => (lanes[a] as LinkLane).part - (lanes[b] as LinkLane).part);
    const last = lanes[g[g.length - 1] as number] as LinkLane;
    const to = last.next.map((n) => ids.get(n)).find((j) => j !== undefined && (lanes[j] as LinkLane).kind === 'lane');
    const from = fromOf.get(of) ?? [];
    if (to === undefined || !from.length || !(lanes[g[0] as number] as LinkLane).modes) continue;
    let any = false;
    for (const [m, dm] of ACCESS_MODES) {
      if ((cur[g[0] as number] as string[]).includes(m)) continue;
      // both lanes carry the vehicle, and the design does not shut either to it
      const shut = (i: number): boolean => usable(i, dm) === false;
      const f = from.filter((i) => (cur[i] as string[]).includes(m) && !shut(i));
      if (!f.length || !(cur[to] as string[]).includes(m) || shut(to)) continue;
      for (const i of g) {
        (cur[i] as string[]).push(m);
        touched.add(i);
      }
      bump(m);
      any = true;
      if (m === 'two_wheeler') continue;
      // the posts stand in the mouths of the two arms
      const T = lanes[to] as LinkLane;
      for (const p of [...f.map((i) => (lanes[i] as LinkLane)).map((L) => (L.next.some((n) => (lanes[ids.get(n) as number] as LinkLane | undefined)?.of === of) ? [L.pts[L.pts.length - 3] as number, L.pts[L.pts.length - 1] as number] : [L.pts[0] as number, L.pts[2] as number]) as [number, number]), [T.pts[0] as number, T.pts[2] as number] as [number, number]]) {
        if (!near(p)) points.push([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
      }
    }
    if (any) opened.paths++;
  }
  const modes = new Map<string, string[]>();
  for (const i of [...touched].sort((a, b) => a - b)) modes.set((lanes[i] as LinkLane).id, cur[i] as string[]);
  return { modes, points, opened };
}

/**
 * Takes the bollards near the given world points out of a tile: the triangles of every mesh of material `bollard`
 * with a vertex within LINE_REACH_M of a point, and the collider faces made of the same vertices. Returns the number
 * of triangles taken out (0: the tile is not changed).
 */
export function dropBollards(t: TileContent, points: readonly [number, number][]): number {
  const [ox, , oz] = t.origin;
  const local = points.filter((p) => p[0] > t.tx * t.size - 60 && p[0] < (t.tx + 1) * t.size + 60 && p[1] > t.tz * t.size - 60 && p[1] < (t.tz + 1) * t.size + 60);
  if (!local.length) return 0;
  const hit = (x: number, z: number): boolean => local.some((p) => Math.hypot(p[0] - (x + ox), p[1] - (z + oz)) < LINE_REACH_M);
  const key = (x: number, y: number, z: number): string => `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
  const gone = new Set<string>();
  let n = 0;
  for (const m of t.meshes) {
    if (m.material !== 'bollard') continue;
    const keep: number[] = [];
    for (let k = 0; k + 2 < m.idx.length; k += 3) {
      const tri = [m.idx[k] as number, m.idx[k + 1] as number, m.idx[k + 2] as number];
      if (tri.some((v) => hit(m.pos[v * 3] as number, m.pos[v * 3 + 2] as number))) {
        for (const v of tri) gone.add(key(m.pos[v * 3] as number, m.pos[v * 3 + 1] as number, m.pos[v * 3 + 2] as number));
        n++;
      } else keep.push(...tri);
    }
    m.idx = keep;
  }
  if (!n) return 0;
  // a bollard mesh with nothing left is taken out whole
  t.meshes = t.meshes.filter((m) => m.material !== 'bollard' || m.idx.length > 0);
  for (const c of t.colliders) {
    const keep: number[] = [];
    for (let f = 0; f + 8 < c.faces.length; f += 9) {
      let all = true;
      for (let v = 0; v < 9 && all; v += 3) if (!gone.has(key(c.faces[f + v] as number, c.faces[f + v + 1] as number, c.faces[f + v + 2] as number))) all = false;
      if (!all) for (let v = 0; v < 9; v++) keep.push(c.faces[f + v] as number);
    }
    c.faces = keep;
  }
  return n;
}

/**
 * The same rule on the bollard mesh before it is cut into tiles (P2-243: one bake, so the lines are taken out at
 * the source and no tile is written twice). `pos` and `idx` are a triangle list in block metres; `points` the lane
 * ends in block metres. Returns the mesh without the triangles of the lines at those points and how many went.
 */
export function withoutBollardLines<T extends { pos: number[]; nrm: number[]; idx: number[] }>(mesh: T, points: readonly [number, number][]): { mesh: T; triangles: number } {
  if (!points.length) return { mesh, triangles: 0 };
  const hit = (v: number): boolean => points.some((p) => Math.hypot(p[0] - (mesh.pos[v * 3] as number), p[1] - (mesh.pos[v * 3 + 2] as number)) < LINE_REACH_M);
  const idx: number[] = [];
  let n = 0;
  for (let k = 0; k + 2 < mesh.idx.length; k += 3) {
    const tri = [mesh.idx[k] as number, mesh.idx[k + 1] as number, mesh.idx[k + 2] as number];
    if (tri.some(hit)) n++;
    else idx.push(...tri);
  }
  return n ? { mesh: { ...mesh, idx }, triangles: n } : { mesh, triangles: 0 };
}
