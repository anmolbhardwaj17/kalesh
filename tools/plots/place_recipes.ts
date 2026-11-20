// The plot edge plan, street dressing by recipe (P2-013): the library props of tools/bake/areas/dressing.ts laid along
// the edges of the walks (footpaths, the Chowk, its median beds) and of the open ground at the road, with the plan's
// own ground rules: a footprint stays on its walk (or open ground), off every lane (a walking street's lane keeps its
// middle free), off the zebra crossings and their kerb ramps, the junction surfaces and the doorways, clear of the
// street lamp poles, of every item the plot pass placed before it and of its own kind. Runs last, so it never takes
// ground a pinned row, a wall or a parked vehicle needs. Calibrated per area to the profile's count per 100 m of
// street (dressing.ts layPlans). Then the seeded life points. Pure.
import { CL_OPEN, CL_WALK, cellOf } from './raster.ts';
import type { XZ } from './model.ts';
import { LaneIndex } from './model.ts';
import type { Footprint } from './check.ts';
import { footOverlap } from './check.ts';
import type { Ctx } from './ctx.ts';
import { lampFeet } from './place_rows.ts';
import type { DressData, Edge, FitFn, Placement, Try } from '../bake/areas/dressing.ts';
// @ts-ignore a plain .mjs module: typed under the tools config (allowJs), untyped under the root one
import { findPatterns } from '../walk/walk.mjs';
import { layPlans, lifePoints, metric, religiousOutside, streetLength } from '../bake/areas/dressing.ts';

/** A dressing footprint keeps this clear of a car lane's edge (m): the lane's edge is the kerb line. */
export const DRESS_LANE_CLEAR = 0.05;
/** A walking street's lane (no car mode) is kept free this far either side of its middle (m). */
export const FOOT_LANE_HALF = 0.9;
/** ... and of a street lamp pole's foot (m). */
export const POLE_PAD = 0.55;


/** A row, zigzag or parallel pair of one kind loses every DEROW_EVERY-th member (its gap then doubles: the run is cut). */
export const DEROW_EVERY = 7;
/** Metres of the neighbouring tiles each tile's search takes in. */
export const DEROW_MARGIN = 20;

/**
 * The placements that break rows: per kind and tile, the same search as the walk shots' pattern check (findPatterns,
 * tools/walk/walk.mjs), and from each find every DEROW_EVERY-th member, until a tile has none (at most 6 passes). A kind
 * that carries another or stands on one (a sapling on its planter) is left as it is.
 */
export function derow(placed: Placement[], data: DressData, tileM: number): Set<Placement> {
  const out = new Set<Placement>();
  const carried = new Set(Object.values(data.kinds).map((k) => k.on).filter((k): k is string => !!k));
  // per kind and tile, with DEROW_MARGIN m of the tiles round it (a row across a tile edge is found too)
  const groups = new Map<string, Placement[]>();
  for (const p of placed) {
    if (data.kinds[p.k]?.on || carried.has(p.k)) continue;
    const i0 = Math.floor((p.x - DEROW_MARGIN) / tileM);
    const i1 = Math.floor((p.x + DEROW_MARGIN) / tileM);
    const j0 = Math.floor((p.z - DEROW_MARGIN) / tileM);
    const j1 = Math.floor((p.z + DEROW_MARGIN) / tileM);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const key = `${p.k}|${i},${j}`;
        let l = groups.get(key);
        if (!l) groups.set(key, (l = []));
        l.push(p);
      }
    }
  }
  for (const list of groups.values()) {
    let live = list.filter((p) => !out.has(p));
    for (let pass = 0; pass < 6 && live.length >= 8; pass++) {
      const pts = live.map((p, i) => ({ id: i, x: p.x, z: p.z }));
      const finds = findPatterns(pts) as { ids: number[] }[];
      if (!finds.length) break;
      for (const f of finds) for (let i = DEROW_EVERY - 1; i < f.ids.length; i += DEROW_EVERY) out.add(live[f.ids[i] as number] as Placement);
      // a find shorter than DEROW_EVERY loses its middle member
      for (const f of finds) if (f.ids.length < DEROW_EVERY) out.add(live[f.ids[f.ids.length >> 1] as number] as Placement);
      live = live.filter((p) => !out.has(p));
    }
  }
  return out;
}

export function placeRecipes(c: Ctx): void {
  const d = c.inp.dress;
  if (!d) return;
  const { g, cls, inp, plan, stat } = c;
  // lanes: a car lane at its width, a walking street's lane only round its middle
  const lanes = new LaneIndex(inp.lanes.map((l) => ({ ...l, lamp: false, half: l.foot ? Math.min(l.half, FOOT_LANE_HALF) : l.half })));
  const poles = lampFeet(inp.lanes);
  const poleAt = new Map<string, XZ[]>();
  for (const p of poles) {
    const k = `${Math.floor(p[0] / 8)},${Math.floor(p[1] / 8)}`;
    let l = poleAt.get(k);
    if (!l) poleAt.set(k, (l = []));
    l.push(p);
  }
  const nearPole = (x: number, z: number, r: number): boolean => {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) {
      for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
        for (const p of poleAt.get(`${i},${j}`) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < r) return true;
      }
    }
    return false;
  };
  const yAt = (x: number, z: number): number => {
    const k = cellOf(g, x, z);
    if (k < 0) return NaN;
    const w = d.walkY[k] as number;
    return Number.isFinite(w) ? w : c.heightAt(x, z);
  };
  const classAt = (x: number, z: number): number => {
    const k = cellOf(g, x, z);
    return k < 0 ? -1 : (cls[k] as number);
  };
  /** Is the point on the set's ground: a walk set's exact triangles, open ground by the class raster. */
  const onSet = (set: string, x: number, z: number): boolean => {
    if (set === 'open') return classAt(x, z) === CL_OPEN;
    if (d.onSet) return Number.isFinite(d.onSet(set, x, z));
    return classAt(x, z) === CL_WALK;
  };
  const setY = (set: string, x: number, z: number): number => {
    const y = set !== 'open' && d.onSet ? d.onSet(set, x, z) : NaN;
    return Number.isFinite(y) ? y : yAt(x, z);
  };
  const blockedAt = (x: number, z: number): boolean => {
    const k = cellOf(g, x, z);
    return k < 0 || (d.blocked[k] as number) > 0;
  };
  /** The walk depth at an edge point: metres inward to the end of its set (at most 30). */
  const depthAt = (x: number, z: number, nx: number, nz: number, set: string): number => {
    for (let s = 0.25; s <= 30; s += 0.25) if (!onSet(set, x + nx * s, z + nz * s)) return s;
    return 30;
  };

  const fresh = (): FitFn => {
    const own = new Map<string, (Footprint & { k: string })[]>();
    const bk = (x: number, z: number): string => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
    return (t: Try, take = true): boolean => {
      const why = (w: string): false => {
        stat(`dress_refused_${w}`);
        if (process.env.DRESS_WHY && t.kind === process.env.DRESS_WHY) stat(`why_${t.kind}_${w}`);
        return false;
      };
      const set = t.edge.split(':')[0] as string;
      if (t.depth) {
        const dd = depthAt(t.ex, t.ez, t.nx, t.nz, set);
        if (dd < t.depth[0] || dd > t.depth[1]) return why('depth');
      }
      const pts = c.samples(t.x, t.z, t.fx, t.fz, t.hu, t.hv, 0.3, 0.02);
      const y = setY(set, t.x, t.z);
      for (const [x, z] of pts) {
        if (!onSet(set, x, z)) return why('ground');
        if (blockedAt(x, z)) return why('blocked');
        if (c.occAt(x, z)) return why('taken');
        if (lanes.clearance(x, z, y) < DRESS_LANE_CLEAR) return why('lane');
      }
      if (nearPole(t.x, t.z, Math.hypot(t.hu, t.hv) + POLE_PAD)) return why('pole');
      // the walk past its inner side stays free for walkers
      if (t.keep > 0) {
        const reach = Math.abs(t.fx * t.nx + t.fz * t.nz) * t.hu + Math.abs(-t.fz * t.nx + t.fx * t.nz) * t.hv;
        for (const f of [0.5, 1]) {
          const x = t.x + t.nx * (reach + t.keep * f);
          const z = t.z + t.nz * (reach + t.keep * f);
          if (!onSet(set, x, z) || blockedAt(x, z)) return why('keep');
        }
      }
      const fp: Footprint = { x: t.x, z: t.z, fx: t.fx, fz: t.fz, hu: t.hu, hv: t.hv };
      if (c.clashes(fp, 0.05)) return why('clash');
      // the kind's own spacing: never closer than its gap to another of its kind (a corner where two edges meet)
      const gap = d.data.kinds[t.kind]?.gap ?? 0;
      const r = Math.max(Math.hypot(t.hu, t.hv) + 2, gap);
      for (let i = Math.floor((t.x - r) / 4); i <= Math.floor((t.x + r) / 4); i++) {
        for (let j = Math.floor((t.z - r) / 4); j <= Math.floor((t.z + r) / 4); j++) {
          for (const q of own.get(`${i},${j}`) ?? []) {
            if (footOverlap(fp, q, 0.04)) return why('own');
            if (gap > 0 && q.k === t.kind && Math.hypot(q.x - t.x, q.z - t.z) < gap) return why('gap');
          }
        }
      }
      if (!take) return true;
      const k = bk(t.x, t.z);
      let l = own.get(k);
      if (!l) own.set(k, (l = []));
      l.push({ ...fp, k: t.kind });
      return true;
    };
  };

  const byArea = new Map<string, Edge[]>();
  for (const e of d.edges) {
    const a = e.area ?? '';
    let l = byArea.get(a);
    if (!l) byArea.set(a, (l = []));
    l.push(e);
  }
  let placed = layPlans(d.plans, byArea, d.data, fresh, inp.seed ^ 0x13);
  const bad = religiousOutside(placed, d.data, d.worship);
  if (bad.length) {
    stat('dress_religious_dropped', bad.length);
    placed = placed.filter((p) => !bad.includes(p));
  }
  // the clone and pattern check of the walk shots (P2-135) on the laid props: a run of one kind at one step (where
  // edge pieces join two groups, or a crowded edge packs a kind at its gap) loses every DEROW_EVERY-th member
  const derowed = derow(placed, d.data, d.tileM ?? 250);
  if (derowed.size) {
    stat('dress_derowed', derowed.size);
    placed = placed.filter((p) => !derowed.has(p));
  }
  for (const p of placed) p.y = setY((p.edge ?? 'open').split(':')[0] as string, p.x, p.z);
  plan.dress = placed;
  for (const p of placed) stat(`dress_${p.k}`);
  plan.dressMetric = metric(d.plans, placed);
  // the life points keep to the walk or the open ground, off the lanes, crossings, junctions and doorways, and off
  // everything placed
  const taken = new Map<string, Footprint[]>();
  for (const p of placed) {
    const k = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
    let l = taken.get(k);
    if (!l) taken.set(k, (l = []));
    const kd = d.data.kinds[p.k];
    if (kd) l.push({ x: p.x, z: p.z, fx: -Math.sin(p.yaw), fz: -Math.cos(p.yaw), hu: kd.half[0] * p.s, hv: kd.half[1] * p.s });
  }
  const free = (x: number, z: number): boolean => {
    const k = classAt(x, z);
    if ((k !== CL_WALK && k !== CL_OPEN) || blockedAt(x, z) || c.occAt(x, z) || c.nearFoot(x, z, 0.2)) return false;
    if (lanes.clearance(x, z, yAt(x, z)) < 0.3) return false;
    for (let i = Math.floor(x / 4) - 1; i <= Math.floor(x / 4) + 1; i++) {
      for (let j = Math.floor(z / 4) - 1; j <= Math.floor(z / 4) + 1; j++) {
        for (const q of taken.get(`${i},${j}`) ?? []) {
          const dx = x - q.x;
          const dz = z - q.z;
          if (Math.abs(dx * q.fx + dz * q.fz) <= q.hu + 0.25 && Math.abs(-dx * q.fz + dz * q.fx) <= q.hv + 0.25) return false;
        }
      }
    }
    return true;
  };
  const life = lifePoints(d.edges, streetLength(d.edges), d.data, d.valuesOf, placed, free, inp.seed ^ 0x2f);
  // every tile with a footpath has its life points: a quiet tile (a low profile level, a short footpath) gets one
  // person standing on its longest footpath edge
  const T = d.tileM ?? 250;
  const tileOf = (x: number, z: number): string => `${Math.floor(x / T)}_${Math.floor(z / T)}`;
  const has = new Set(life.map((p) => tileOf(p.x, p.z)));
  // the footpath edges by every tile they pass through
  const byTile = new Map<string, Edge[]>();
  for (const e of d.edges) {
    if (!e.kind.startsWith('foot:')) continue;
    for (const p of e.pts) {
      const k = tileOf(p[0], p[1]);
      if (has.has(k)) continue;
      let l = byTile.get(k);
      if (!l) byTile.set(k, (l = []));
      if (!l.includes(e)) l.push(e);
    }
  }
  for (const [k, list] of byTile) {
    let done = false;
    for (const e of list) {
      for (let i = 1; i < e.pts.length && !done; i++) {
        const a = e.pts[i - 1] as XZ;
        const b = e.pts[i] as XZ;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 1e-3) continue;
        const nx = -(b[1] - a[1]) / l;
        const nz = (b[0] - a[0]) / l;
        for (let s = 0.5; s < l && !done; s += 1) {
          for (const off of [0.8, 0.5, 1.2]) {
            const x = a[0] + ((b[0] - a[0]) * s) / l + nx * off;
            const z = a[1] + ((b[1] - a[1]) * s) / l + nz * off;
            if (tileOf(x, z) !== k || !free(x, z)) continue;
            life.push({ k: 'person', x, z, yaw: Math.atan2(-nx, -nz), area: e.area });
            stat('life_fallback');
            done = true;
            break;
          }
        }
      }
      if (done) break;
    }
    if (!done) stat('life_tile_without_room');
  }
  plan.life = life;
  stat('life_points', life.length);
}
