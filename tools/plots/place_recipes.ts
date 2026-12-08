// The plot edge plan, street dressing by recipe (P2-013): the library props of tools/bake/areas/dressing.ts laid along
// the edges of the walks (footpaths, the Chowk, its median beds) and of the open ground at the road, with the plan's
// own ground rules: a footprint stays on its walk (or open ground), off every lane (a walking street's lane keeps its
// middle free), off the zebra crossings and their kerb ramps, the junction surfaces and the doorways, clear of the
// street lamp poles, of every item the plot pass placed before it and of its own kind. Runs last, so it never takes
// ground a pinned row, a wall or a parked vehicle needs. Calibrated per area to the profile's count per 100 m of
// street (dressing.ts layPlans). Then the seeded life points. Pure.
import { CL_OPEN, CL_WALK, cellOf } from './raster.ts';
import type { XZ } from './model.ts';
import { LaneIndex, rectCorners } from './model.ts';
import type { Footprint } from './check.ts';
import { footOverlap } from './check.ts';
import type { Ctx } from './ctx.ts';
import { lampFeet } from './place_rows.ts';
import type { DressData, Edge, FitFn, Placement, Try } from '../bake/areas/dressing.ts';
// @ts-ignore a plain .mjs module: typed under the tools config (allowJs), untyped under the root one
import { findPatterns } from '../walk/walk.mjs';
import { layPlans, lifePoints, metric, religiousOutside, streetLength } from '../bake/areas/dressing.ts';
import { layBeds, layMedian, layPoints } from '../bake/areas/dressing_fixed.ts';
import { layWires, type WireWorld } from '../bake/areas/dressing_wires.ts';
import { layMassStreet } from '../bake/areas/wire_mass.ts';
import type { Bed, ScreenRing } from '../bake/areas/dressing_fixed.ts';

/** A dressing footprint keeps this clear of a car lane's edge (m): the lane's edge is the kerb line. */
export const DRESS_LANE_CLEAR = 0.05;
/** A walking street's lane (no car mode) is kept free this far either side of its middle (m). */
export const FOOT_LANE_HALF = 0.9;
/** ... and of a street lamp pole's foot (m). */
export const POLE_PAD = 0.55;


/** A row, zigzag or parallel pair of one kind loses every DEROW_EVERY-th member (its gap then doubles: the run is cut). */
export const DEROW_EVERY = 7;
/** The blocked code of a landmark's quiet ground (dress_input.mjs, P2-371): only points with `quiet` stand there (P2-372). */
export const QUIET = 5;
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

/** Metres round a prop in which no other of its kind may be its twin (the walk shots' 60 m pose counts props to 160 m). */
export const DETWIN_M = 150;
/** Turn steps for a round kind (9 degrees: more than the clone check's 8 apart) and the absolute size steps (each 6.5
 * percent over the one before: more than its 6). */
const DETWIN_YAWS = 40;
const DETWIN_SCALES = [0.84, 0.895, 0.953, 1.015, 1.081, 1.151];
/** A kind with a front may turn at most this far off its laid turn (radians, 9 degrees) and change size by at most 8
 * percent: it keeps facing its street. */
const DETWIN_FRONT_TURN = (9 * Math.PI) / 180;
const DETWIN_FRONT_SIZE = 0.08;

/**
 * Gives every placement a turn and size that no other of its kind within DETWIN_M shares (the clone check's twin: one
 * mesh, the size within 6 percent and the turn within 8 degrees): a round kind (`sym`) any of DETWIN_YAWS turns and any
 * size step, a kind with a front its own turn or 9 degrees either side and the size steps within 8 percent of its own.
 * Laid in a space-filling order (neighbours along a street get different slots); a kind that carries another or stands
 * on one keeps its own. Returns how many changed.
 */
export function detwin(placed: Placement[], data: DressData, _seed: number, fits: (p: Placement) => boolean = () => true): number {
  const carried = new Set(Object.values(data.kinds).map((k) => k.on).filter((k): k is string => !!k));
  const step = (Math.PI * 2) / DETWIN_YAWS;
  const near = new Map<string, Placement[]>();
  const key = (k: string, i: number, j: number): string => `${k}|${i},${j}`;
  const C = DETWIN_M;
  let changed = 0;
  // a formal item (P2-310) keeps its designed turn and size
  const list = placed.filter((p) => data.kinds[p.k] && !data.kinds[p.k]?.on && !carried.has(p.k) && !RUN_KINDS.has(p.k) && !p.f);
  // a Morton order of 8 m cells: items close along a street come one after another
  const morton = (p: Placement): number => {
    const x = Math.max(0, Math.floor(p.x / 8) + 4096);
    const z = Math.max(0, Math.floor(p.z / 8) + 4096);
    let m = 0;
    for (let b = 0; b < 13; b++) m += (((x >> b) & 1) << (2 * b)) + (((z >> b) & 1) << (2 * b + 1));
    return m;
  };
  list.sort((a, b) => morton(a) - morton(b));
  for (const p of list) {
    const i0 = Math.floor(p.x / C);
    const j0 = Math.floor(p.z / C);
    const others: Placement[] = [];
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of near.get(key(p.k, i, j)) ?? []) if (Math.hypot(q.x - p.x, q.z - p.z) <= C) others.push(q);
    const twin = (yaw: number, s: number): boolean => others.some((q) => Math.max(q.s, s) / Math.min(q.s, s) - 1 <= 0.0625 && Math.abs(angle(q.yaw - yaw)) <= 0.15);
    if (twin(p.yaw, p.s)) {
      const sym = !!data.kinds[p.k]?.sym;
      const sizes = DETWIN_SCALES.filter((v) => sym || Math.abs(v / p.s - 1) <= DETWIN_FRONT_SIZE).sort((a, b) => Math.abs(a - p.s) - Math.abs(b - p.s));
      const k0 = Math.round(p.yaw / step);
      const yaws = sym ? Array.from({ length: DETWIN_YAWS }, (_, n) => (k0 + (n % 2 ? (n + 1) / 2 : -n / 2)) * step) : [p.yaw, p.yaw + DETWIN_FRONT_TURN, p.yaw - DETWIN_FRONT_TURN];
      let done = false;
      for (const yaw of yaws) {
        for (const sz of [p.s, ...sizes]) {
          if (twin(yaw, sz)) continue;
          const was = [p.yaw, p.s] as const;
          p.yaw = yaw;
          p.s = sz;
          // its footprint must still keep the ground rules (on its walk, off lanes, crossings and doorways)
          if (fits(p)) {
            done = true;
            break;
          }
          [p.yaw, p.s] = was;
        }
        if (done) break;
      }
      changed++;
    }
    let l = near.get(key(p.k, i0, j0));
    if (!l) near.set(key(p.k, i0, j0), (l = []));
    l.push(p);
  }
  return changed;
}
/** Parametric kinds laid as runs of bays: a fence's bays are one fence (tools/walk/io.mjs RUN_KINDS). */
const RUN_KINDS = new Set(['cc_median_fence', 'kit_cables', 'wall_railing']);
const angle = (a: number): number => {
  let d = a % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

/** Per area: placed props, and how many stand with a footprint point (corners and middle, 5 cm in) in a lane, on a
 * zebra crossing or its kerb ramps (blocked code 1), a junction surface (2), a doorway (3) or a fixed view's camera
 * spot (4). An audit of the final placements, the blueprint points and the beds included (P2-160, criterion 3). */
export interface DressAudit {
  n: number;
  lane: number;
  crossing: number;
  junction: number;
  doorway: number;
  view: number;
  /** Props of a kind with `kerb_m` (a bus shelter) whose footprint reaches a kerb stone or the carriageway, or comes
   * nearer to one than its `kerb_m` (P2-321, owner 2026-11-24): an overhang. */
  kerb: number;
}

/** Kerb clearance (P2-321): samples every 0.2 m over the footprint grown by `km` (its edges included) on the kerbs and
 * the carriageway: true when none is. */
export function kerbClear(onKerbway: (x: number, z: number) => boolean, x: number, z: number, fx: number, fz: number, hu: number, hv: number, km: number): boolean {
  const u = hu + km;
  const v = hv + km;
  const nu = Math.max(1, Math.ceil((2 * u) / 0.2));
  const nv = Math.max(1, Math.ceil((2 * v) / 0.2));
  for (let a = 0; a <= nu; a++) {
    for (let b = 0; b <= nv; b++) {
      const du = -u + (2 * u * a) / nu;
      const dv = -v + (2 * v * b) / nv;
      if (onKerbway(x + fx * du - fz * dv, z + fz * du + fx * dv)) return false;
    }
  }
  return true;
}

/** One prop the kerb audit found too near a kerb (P2-321): its kind, area, world place, how far its footprint keeps
 * off the kerbs and carriageway (m, 0: it stands on them) against its `kerb_m`. */
export interface KerbOverhang {
  k: string;
  area: string | null;
  x: number;
  z: number;
  clear: number;
  want: number;
}

/** The props of a kind with `kerb_m` too near a kerb or on the carriageway (5 cm slack on the setback). */
export function kerbOverhangs(placed: Placement[], data: DressData, onKerbway: (x: number, z: number) => boolean): KerbOverhang[] {
  const out: KerbOverhang[] = [];
  for (const p of placed) {
    const kd = data.kinds[p.k];
    if (!kd?.kerb_m) continue;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    const hu = kd.half[0] * p.s;
    const hv = kd.half[1] * p.s;
    if (kerbClear(onKerbway, p.x, p.z, fx, fz, hu, hv, Math.max(0, kd.kerb_m - 0.05))) continue;
    let clear = 0;
    for (let m = 0.05; m < kd.kerb_m; m += 0.05) {
      if (!kerbClear(onKerbway, p.x, p.z, fx, fz, hu, hv, m)) break;
      clear = m;
    }
    out.push({ k: p.k, area: p.area ?? null, x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, clear: Math.round(clear * 100) / 100, want: kd.kerb_m });
  }
  return out;
}

export function auditPlaced(placed: Placement[], data: DressData, inLane: (x: number, z: number, y: number) => boolean, blockedAt: (x: number, z: number) => number, overhangs: KerbOverhang[] = []): Record<string, DressAudit> {
  const out: Record<string, DressAudit> = {};
  const KEYS = ['', 'crossing', 'junction', 'doorway', 'view'] as const;
  for (const o of overhangs) (out[o.area ?? '(none)'] ??= { n: 0, lane: 0, crossing: 0, junction: 0, doorway: 0, view: 0, kerb: 0 }).kerb++;
  for (const p of placed) {
    const a = (out[p.area ?? '(none)'] ??= { n: 0, lane: 0, crossing: 0, junction: 0, doorway: 0, view: 0, kerb: 0 });
    a.n++;
    const kd = data.kinds[p.k];
    if (!kd || kd.hang) continue;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    const hu = Math.max(0, kd.half[0] * p.s - 0.05);
    const hv = Math.max(0, kd.half[1] * p.s - 0.05);
    let lane = false;
    const hit = new Set<number>();
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const x = p.x + fx * hu * u - fz * hv * v;
      const z = p.z + fz * hu * u + fx * hv * v;
      if (inLane(x, z, p.y ?? 0)) lane = true;
      const b = blockedAt(x, z);
      if (b > 0) hit.add(b);
    }
    if (lane) a.lane++;
    for (const b of hit) {
      const k = KEYS[b];
      if (k) a[k]++;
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
  /** Is a street lamp pole within POLE_PAD of the footprint (its box, front fx, fz, half sizes hu along it, hv across)?
   * The box, not its circle: a long bed or bench beside a pole keeps its place (P2-310). */
  const nearPole = (x: number, z: number, fx: number, fz: number, hu: number, hv: number): boolean => {
    const r = Math.hypot(hu, hv) + POLE_PAD;
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++) {
      for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
        for (const p of poleAt.get(`${i},${j}`) ?? []) {
          const dx = p[0] - x;
          const dz = p[1] - z;
          const u = Math.max(0, Math.abs(dx * fx + dz * fz) - hu);
          const v = Math.max(0, Math.abs(-dx * fz + dz * fx) - hv);
          if (Math.hypot(u, v) < POLE_PAD) return true;
        }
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
  const blockedAt = (x: number, z: number, quiet = false): boolean => {
    const k = cellOf(g, x, z);
    if (k < 0) return true;
    const b = d.blocked[k] as number;
    // (P2-372) a landmark's quiet ground (code 5) takes only the points that belong to it
    return b > 0 && !(quiet && b === QUIET);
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
        if (blockedAt(x, z, t.quiet)) return why('blocked');
        if (c.occAt(x, z)) return why('taken');
        if (lanes.clearance(x, z, y) < DRESS_LANE_CLEAR) return why('lane');
      }
      if (nearPole(t.x, t.z, t.fx, t.fz, t.hu, t.hv)) return why('pole');
      // a kind that keeps off the kerb (a bus shelter, P2-321): its footprint and kerb_m round it off every kerb stone
      // and the carriageway
      const km = d.data.kinds[t.kind]?.kerb_m ?? 0;
      if (km > 0 && d.onKerbway && !kerbClear(d.onKerbway, t.x, t.z, t.fx, t.fz, t.hu, t.hv, km)) return why('kerb');
      // never across the step of a raised front walk (P2-310): on it (lifted to its top) or off it
      if (raised?.straddles([...rectCorners(t.x, t.z, t.fx, t.fz, t.hu, t.hv), [t.x, t.z]])) return why('step');
      const vm = d.data.kinds[t.kind]?.view_m ?? 0;
      if (vm > 0 && (d.views ?? []).some(([vx, vz]) => Math.hypot(vx - t.x, vz - t.z) < vm)) return why('view');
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
  // the step lines of the raised front walks (P2-310) are edges of the open ground too (`open:step`): the Chowk's
  // bollards line them
  const raised = plan.raised;
  const stepEdges: Edge[] = (raised?.steps() ?? []).filter((pts) => pts.length >= 2).map((pts) => {
    const m = pts[Math.floor(pts.length / 2)] as XZ;
    return { kind: 'open:step', pts, area: d.areaOf?.(m[0], m[1]) ?? null };
  });
  if (stepEdges.length) stat('dress_step_edges', stepEdges.length);
  for (const e of [...d.edges, ...stepEdges]) {
    const a = e.area ?? '';
    let l = byArea.get(a);
    if (!l) byArea.set(a, (l = []));
    l.push(e);
  }
  // the blueprint points and the planted beds first (P2-160): they take their ground, and every pass of the recipes
  // after them starts from a fit that holds it (layPlans forgets a pass's ground between its calibration rounds)
  const first = fresh();
  const pinned = layPoints(d.points ?? [], d.data, first, inp.seed ^ 0x160);
  const beds: Bed[] = [];
  for (const b of d.beds ?? []) {
    const laid = layBeds(b.spec, byArea.get(b.ring) ?? [], b.count, d.data, first, depthAt, inp.seed ^ 0x161);
    stat(`dress_beds_${b.ring}`, laid.length);
    if (laid.length < b.count) stat(`dress_beds_short_${b.ring}`, b.count - laid.length);
    beds.push(...laid);
  }
  // the designed medians (P2-310): one symmetric module per piece of the strip, its beds counted with the others
  const medianItems: Placement[] = [];
  const medianTries: Try[] = [];
  const screenRings: ScreenRing[] = [];
  for (const m of d.medians ?? []) {
    const laid = layMedian(m.spec, byArea.get(m.ring) ?? [], d.data, first, depthAt);
    stat(`dress_median_pieces_${m.ring}`, laid.pieces);
    stat(`dress_beds_${m.ring}`, laid.beds.length);
    // the screened beds (P2-321): each closed all round, or counted open
    stat(`dress_screen_beds_${m.ring}`, laid.screenRings.length);
    stat(`dress_screen_beds_open_${m.ring}`, laid.screenRings.filter((r) => r.laid < r.want).length);
    screenRings.push(...laid.screenRings);
    medianItems.push(...laid.items);
    medianTries.push(...laid.tries);
    beds.push(...laid.beds);
  }
  // the electric poles and their cables (P2-353): the poles hold their ground before the recipes, the cables hang
  const walls = d.edges.filter((e) => e.kind.endsWith(':building'));
  const wireWorld: WireWorld = {
    fit: first,
    groundY: (x, z) => setY('foot', x, z),
    inLane: (x, z, y) => lanes.clearance(x, z, y) < DRESS_LANE_CLEAR,
    buildDist: (x, z) => c.field(inp.buildDist, x, z),
    roofY: (x, z) => {
      const k = inp.roofY ? cellOf(g, x, z) : -1;
      return k < 0 ? NaN : (inp.roofY?.[k] as number);
    },
    lamps: poles,
  };
  const wires = layWires(d.data.wires ?? {}, byArea, walls, d.data, wireWorld, inp.seed ^ 0x353);
  for (const [why, n] of Object.entries(wires.refused)) stat(`dress_wire_refused_${why}`, n);
  stat('dress_wire_poles', wires.poles.length);
  stat('dress_wire_spans', wires.spans.length);
  plan.dressPreview = d.preview ?? [];
  plan.dressWires = { poles: wires.poles.length, spans: wires.spans.length, refused: wires.refused, laneClearance: wires.clearance };
  const held = [...pinned.map((p) => p.t as Try), ...beds.map((b) => b.t), ...medianTries, ...wires.tries];
  const freshHeld = (): FitFn => {
    const f = fresh();
    for (const t of held) f(t, true);
    return f;
  };
  for (const p of pinned) delete p.t;
  let placed = layPlans(d.plans, byArea, d.data, freshHeld, inp.seed ^ 0x13);
  const bedItems = new Set(beds.flatMap((b) => b.items));
  placed = [...pinned, ...beds.flatMap((b) => b.items), ...medianItems.filter((p) => !bedItems.has(p)), ...wires.poles, ...wires.spans, ...placed];
  plan.dressScreenRings = screenRings;
  plan.dressBeds = beds.map((b) => ({ area: b.t.edge, ring: b.items[0]?.area ?? null, x: b.t.x, z: b.t.z, fenceM: Math.round(b.fenceM * 10) / 10, plants: b.items.filter((p) => p.k !== b.t.kind).length }));
  const bad = religiousOutside(placed, d.data, d.worship);
  if (bad.length) {
    stat('dress_religious_dropped', bad.length);
    placed = placed.filter((p) => !bad.includes(p));
  }
  // the clone and pattern check of the walk shots (P2-135) on the laid props: a run of one kind at one step (where
  // edge pieces join two groups, or a crowded edge packs a kind at its gap) loses every DEROW_EVERY-th member
  // (the blueprint points and the beds are laid by hand rule, not by spacing: left out of the search)
  const fixed = new Set<Placement>([...pinned, ...beds.flatMap((b) => b.items), ...medianItems, ...wires.poles, ...wires.spans, ...placed.filter((p) => p.f)]);
  const derowed = derow(placed.filter((p) => !fixed.has(p)), d.data, d.tileM ?? 250);
  if (derowed.size) {
    stat('dress_derowed', derowed.size);
    placed = placed.filter((p) => !derowed.has(p));
  }
  // a round kind's turn and size are free inside its range: no two of a kind near each other share both (the clone
  // check of the walk shots counts them as twins, P2-160)
  const footFits = (p: Placement): boolean => {
    const kd = d.data.kinds[p.k];
    if (!kd) return true;
    const set = (p.edge ?? 'open').split(':')[0] as string;
    const fx = -Math.sin(p.yaw);
    const fz = -Math.cos(p.yaw);
    const y = setY(set, p.x, p.z);
    for (const [x, z] of c.samples(p.x, p.z, fx, fz, kd.half[0] * p.s, kd.half[1] * p.s, 0.3, 0.02)) {
      if (!onSet(set, x, z) || blockedAt(x, z) || lanes.clearance(x, z, y) < DRESS_LANE_CLEAR) return false;
    }
    if (kd.kerb_m && d.onKerbway && !kerbClear(d.onKerbway, p.x, p.z, fx, fz, kd.half[0] * p.s, kd.half[1] * p.s, kd.kerb_m)) return false;
    return true;
  };
  stat('dress_detwinned', detwin(placed, d.data, inp.seed ^ 0x7a, footFits));
  // (a hung bay keeps its own height: its ends are on the poles)
  for (const p of placed) if (!p.span) p.y = setY((p.edge ?? 'open').split(':')[0] as string, p.x, p.z);
  plan.dress = placed;
  // (P2-1041) the wire mass of the trial streets, apart from the dressing (dress records `m`, drawn only with
  // --wire-mass=on): its poles only probe the ground, clear of everything placed, so the default street never moves
  const massWorld: WireWorld = { ...wireWorld, fit: (t: Try): boolean => first(t, false) && !placed.some((q) => !q.span && Math.hypot(q.x - t.x, q.z - t.z) < 0.9) };
  plan.dressMass = [];
  for (const [name, st] of Object.entries(d.data.wire_mass ?? {})) {
    if (name.startsWith('_')) continue;
    const m = layMassStreet(name, st, byArea, walls, massWorld, inp.seed ^ 0x1041);
    for (const [why, n] of Object.entries(m.refused)) stat(`dress_mass_refused_${why}`, n);
    stat(`dress_mass_poles_${name}`, m.poles.length);
    stat(`dress_mass_pieces_${name}`, m.pieces.length);
    stat(`dress_mass_edges_${name}`, m.edges);
    stat(`dress_mass_fronts_${name}`, m.fronts);
    plan.dressMass.push(...m.poles, ...m.pieces);
  }
  // the kerb audit (P2-321): every prop of a kind with kerb_m stands that far off the kerbs and the carriageway
  const overhangs = d.onKerbway ? kerbOverhangs(placed, d.data, d.onKerbway) : [];
  stat('dress_kerb_overhangs', overhangs.length);
  plan.dressOverhangs = overhangs;
  plan.dressAudit = auditPlaced(placed, d.data, (x, z, y) => lanes.clearance(x, z, y) < DRESS_LANE_CLEAR, (x, z) => {
    const k = cellOf(g, x, z);
    return k < 0 ? 0 : (d.blocked[k] as number);
  }, overhangs);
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
    if (kd && !kd.hang) l.push({ x: p.x, z: p.z, fx: -Math.sin(p.yaw), fz: -Math.cos(p.yaw), hu: kd.half[0] * p.s, hv: kd.half[1] * p.s });
  }
  const free = (x: number, z: number): boolean => {
    const k = classAt(x, z);
    if ((k !== CL_WALK && k !== CL_OPEN) || blockedAt(x, z) || c.occAt(x, z) || c.nearFoot(x, z, 0.2)) return false;
    // a person stands on a raised walk or off it, never on its step (P2-310)
    if (raised?.straddles([[x - 0.25, z - 0.25], [x + 0.25, z - 0.25], [x - 0.25, z + 0.25], [x + 0.25, z + 0.25]])) return false;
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
