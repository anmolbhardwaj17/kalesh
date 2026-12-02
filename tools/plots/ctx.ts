// The plot edge plan (P2-038), its working state: the taken cells, the exact footprints placed so far, the car parks,
// and the helpers every placement goes through (samples, fits, take, vehicle, prop, gate). Pure.
import { CL_GREEN, CL_OPEN, CL_ROAD, CL_WALK, cellOf, inRing, sampleField } from './raster.ts';
import type { Plan, PlanInput, Wall, XZ } from './model.ts';
import { LANE_CLEAR, LaneIndex, OCC_INSET, OCC_M, RunIndex, SIZES, STALL_D, STALL_W, rectCorners } from './model.ts';
import type { Footprint } from './check.ts';
import { footOverlap, inFoot } from './check.ts';
import { RaisedIndex } from './frontwalk.ts';

/** What a placement asks of the ground under it: clearance from the road edge and the buildings, a lawn allowed. */
export interface Fit {
  road?: number;
  build?: number;
  green?: boolean;
  /** May stand on a paved walk (benches, vendor carts; P2-021). */
  walk?: boolean;
  /** May stand on a road surface outside every lane: a kerbside lay-by (P2-292, harness/data/street_bays.json). */
  bay?: boolean;
  lane?: boolean;
}

export function makeCtx(inp: PlanInput) {
  const { grid: g, cls, roadDist, buildDist } = inp;
  // what is taken, on its own finer sparse grid (OCC_M): items sample their footprint OCC_INSET inside its edge, so two
  // items that only touch never share a cell
  const occSet = new Set<number>();
  const ow = Math.ceil((g.w * g.res) / OCC_M);
  const occKey = (x: number, z: number): number => Math.floor((z - g.z0) / OCC_M) * ow + Math.floor((x - g.x0) / OCC_M);
  const occAt = (x: number, z: number): boolean => occSet.has(occKey(x, z));
  const lanes = new LaneIndex(inp.lanes);
  // the lanes' own edges, without the street lamps' band (P2-161: a pinned row at a kerb keeps off the poles one by one)
  const laneEdges = new LaneIndex(inp.lanes.map((l) => ({ ...l, lamp: false })));
  const plan: Plan = { props: [], walls: [], lines: [], lotQuads: [], dirt: [], slabs: [], stats: {}, frontage: {}, laneRefusals: 0, checks: {}, raised: new RaisedIndex() };
  /** Would a footprint stand across the step of a raised front walk (P2-310)? Half on the walk, half off it. */
  const acrossStep = (pts: XZ[]): boolean => (plan.raised as RaisedIndex).straddles(pts);
  const stat = (k: string, n = 1): void => {
    plan.stats[k] = (plan.stats[k] ?? 0) + n;
  };
  const clsAt = (x: number, z: number): number => {
    const c = cellOf(g, x, z);
    return c < 0 ? 0 : (cls[c] as number);
  };
  const field = (f: Float32Array, x: number, z: number): number => {
    const v = sampleField(g, f, x, z);
    return Number.isNaN(v) ? 0 : v;
  };
  const heightAt = (x: number, z: number): number => {
    const c = cellOf(g, x, z);
    return c < 0 ? NaN : (inp.height[c] as number);
  };

  /** Samples of a rectangle (every `step` metres, `inset` inside its edges). */
  const samples = (cx: number, cz: number, ux: number, uz: number, hu0: number, hv0: number, step = 0.5, inset = OCC_INSET): XZ[] => {
    const out: XZ[] = [];
    const hu = Math.max(0.05, hu0 - inset);
    const hv = Math.max(0.05, hv0 - inset);
    step = Math.min(step, OCC_M * 1.2);
    const nu = Math.max(1, Math.ceil((2 * hu) / step));
    const nv = Math.max(1, Math.ceil((2 * hv) / step));
    for (let a = 0; a <= nu; a++) {
      for (let b = 0; b <= nv; b++) {
        const du = -hu + (2 * hu * a) / nu;
        const dv = -hv + (2 * hv * b) / nv;
        out.push([cx + ux * du - uz * dv, cz + uz * du + ux * dv]);
      }
    }
    return out;
  };

  /** True when every sample of the rectangle is open ground (or a lawn when allowed), free, and clear enough. */
  const fits = (pts: XZ[], f: Fit, occ = true): boolean => {
    for (const [x, z] of pts) {
      const c = cellOf(g, x, z);
      if (c < 0) return false;
      const k = cls[c] as number;
      if (k !== CL_OPEN && !(f.green && k === CL_GREEN) && !(f.walk && k === CL_WALK) && !(f.bay && k === CL_ROAD)) return false;
      if (occ && occAt(x, z)) return false;
      if (f.road !== undefined && (roadDist[c] as number) < f.road) return false;
      if (f.build !== undefined && (buildDist[c] as number) < f.build) return false;
    }
    return true;
  };
  const take = (pts: XZ[]): void => {
    for (const [x, z] of pts) occSet.add(occKey(x, z));
  };
  /** Clearance of a vehicle footprint from every lane at its level; false (and counted) when it reaches into one. */
  const laneFree = (corners: XZ[], cx: number, cz: number, index: LaneIndex = lanes): boolean => {
    const y = heightAt(cx, cz);
    const pts: XZ[] = [...corners, [cx, cz]];
    for (let i = 0; i < 4; i++) {
      const a = corners[i] as XZ;
      const b = corners[(i + 1) % 4] as XZ;
      pts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
    for (const [x, z] of pts) {
      if (index.clearance(x, z, y) < LANE_CLEAR) {
        plan.laneRefusals++;
        return false;
      }
    }
    return true;
  };
  // exact footprints of what is placed (vehicles and props) and the wall points, in 5 m buckets: a new item may not
  // overlap any of them (the taken-cells grid alone lets two footprints overlap by up to its inset)
  const live = new Map<string, Footprint[]>();
  const wallPts = new Map<string, XZ[]>();
  let wallsDone = 0;
  const bk = (x: number, z: number): string => `${Math.floor(x / 5)},${Math.floor(z / 5)}`;
  const clashes = (f: Footprint, wallPad: number): boolean => {
    for (; wallsDone < plan.walls.length; wallsDone++) {
      for (const q of (plan.walls[wallsDone] as Wall).pts) {
        const k = bk(q[0], q[1]);
        let l = wallPts.get(k);
        if (!l) wallPts.set(k, (l = []));
        l.push(q);
      }
    }
    const r = Math.hypot(f.hu, f.hv) + 0.6;
    for (let a = Math.floor((f.x - r) / 5); a <= Math.floor((f.x + r) / 5); a++) {
      for (let b = Math.floor((f.z - r) / 5); b <= Math.floor((f.z + r) / 5); b++) {
        for (const q of live.get(`${a},${b}`) ?? []) if (footOverlap(f, q, -0.05)) return true;
        for (const q of wallPts.get(`${a},${b}`) ?? []) if (inFoot(f, q[0], q[1], wallPad)) return true;
      }
    }
    return false;
  };
  const addFoot = (f: Footprint): void => {
    const r = Math.hypot(f.hu, f.hv);
    const seen = new Set<string>();
    for (let a = Math.floor((f.x - r) / 5); a <= Math.floor((f.x + r) / 5); a++) {
      for (let b = Math.floor((f.z - r) / 5); b <= Math.floor((f.z + r) / 5); b++) {
        const k = `${a},${b}`;
        if (seen.has(k)) continue;
        seen.add(k);
        let l = live.get(k);
        if (!l) live.set(k, (l = []));
        l.push(f);
      }
    }
  };
  // the car park surfaces (stalls and aisles): no wall may stand on them, a parked row needs its way out
  const lotLive = new Map<string, Footprint[]>();
  const addLot = (f: Footprint): void => {
    const r = Math.hypot(f.hu, f.hv);
    const seen = new Set<string>();
    for (let a = Math.floor((f.x - r) / 5); a <= Math.floor((f.x + r) / 5); a++) {
      for (let b = Math.floor((f.z - r) / 5); b <= Math.floor((f.z + r) / 5); b++) {
        const k = `${a},${b}`;
        if (seen.has(k)) continue;
        seen.add(k);
        let l = lotLive.get(k);
        if (!l) lotLive.set(k, (l = []));
        l.push(f);
      }
    }
  };
  /** Is a point within `pad` of a placed footprint or a car park (walls never run through a parked car, a prop or a
   * parked row)? */
  const nearFoot = (x: number, z: number, pad: number): boolean => {
    for (const q of live.get(bk(x, z)) ?? []) if (inFoot(q, x, z, pad)) return true;
    for (const q of lotLive.get(bk(x, z)) ?? []) if (inFoot(q, x, z, pad)) return true;
    return false;
  };
  /** Places a vehicle of kind k at c facing (fx, fz); checks the ground and the lanes. `pinned` (a row of the area
   * study, P2-161): the lanes' own edges count, not the lamp band, and `f.walk` stays on the placed item. */
  const vehicle = (k: string, cx: number, cz: number, fx: number, fz: number, v: number, by: string, f: Fit = {}, pinned = false, queue?: string): boolean => {
    const s = SIZES[k] as [number, number];
    const hu = s[0] / 2 + 0.1;
    const hv = s[1] / 2 + 0.08;
    // the whole footprint on open ground (never on a kerb, a footpath, a lawn or a building), the inner part free
    const full = samples(cx, cz, fx, fz, hu, hv, 0.2, 0.06);
    const pts = samples(cx, cz, fx, fz, hu, hv, 0.6);
    if (!fits(full, f, false)) return void stat(`refused_${by}_ground`), false;
    if (acrossStep(full)) return void stat(`refused_${by}_step`), false;
    if (!fits(pts, f)) return void stat(`refused_${by}_taken`), false;
    const fp: Footprint = { x: cx, z: cz, fx, fz, hu: s[0] / 2, hv: s[1] / 2 };
    if (clashes(fp, 0.15)) return void stat(`refused_${by}_clash`), false;
    if (!laneFree(rectCorners(cx, cz, fx, fz, hu, hv), cx, cz, pinned ? laneEdges : lanes)) return void stat(`refused_${by}_lane`), false;
    take(pts);
    addFoot(fp);
    // the local frame faces -Z: rotation.y = atan2(-fx, -fz)
    plan.props.push({ k, x: cx, z: cz, yaw: Math.atan2(-fx, -fz), v, by, ...(pinned && f.walk ? { on: 'walk' as const } : pinned && f.bay ? { on: 'bay' as const } : {}), ...(queue ? { queue } : {}) });
    stat(`v_${k}`);
    return true;
  };
  const prop = (k: string, cx: number, cz: number, fx: number, fz: number, hu: number, hv: number, v: number, by: string, f: Fit = {}): boolean => {
    const pts = samples(cx, cz, fx, fz, hu, hv, 0.5);
    if (!fits(samples(cx, cz, fx, fz, hu, hv, 0.4, 0.05), f, false) || !fits(pts, f)) return false;
    if (acrossStep(samples(cx, cz, fx, fz, hu, hv, 0.4, 0.05))) return false;
    const fp: Footprint = { x: cx, z: cz, fx, fz, hu, hv };
    if (clashes(fp, 0.05)) return false;
    take(pts);
    addFoot(fp);
    plan.props.push({ k, x: cx, z: cz, yaw: Math.atan2(-fx, -fz), v, by, hu, hv });
    stat(`p_${k}`);
    return true;
  };

  /** A gate at a point of a wall line, its front toward the ground side (p.n): it keeps a 3 m wide way 6 m deep free
   * on both sides, so nothing parks in front of it. */
  const gate = (k: string, p: { x: number; z: number; tx: number; tz: number; nx: number; nz: number }, v: number, by: string): void => {
    plan.props.push({ k, x: p.x, z: p.z, yaw: Math.atan2(-p.nx, -p.nz), v, by });
    take(samples(p.x + p.nx * 3, p.z + p.nz * 3, p.nx, p.nz, 3.0, 1.6, 0.4, 0));
    take(samples(p.x - p.nx * 2, p.z - p.nz * 2, p.nx, p.nz, 2.0, 1.6, 0.4, 0));
    addFoot({ x: p.x + p.nx * 3, z: p.z + p.nz * 3, fx: p.nx, fz: p.nz, hu: 3.0, hv: 1.6 });
    addFoot({ x: p.x - p.nx * 2, z: p.z - p.nz * 2, fx: p.nx, fz: p.nz, hu: 2.0, hv: 1.6 });
  };
  /** Is the way through a gate open: the ground 4 m inside is free open ground, and so is the way out to the road edge. */
  const gateWay = (p: { x: number; z: number; tx: number; tz: number; nx: number; nz: number }): boolean => {
    for (let d = 1.0; d <= 6.0; d += 0.5) {
      for (const lat of [-1.2, 0, 1.2]) {
        const x = p.x + p.nx * d + p.tx * lat;
        const z = p.z + p.nz * d + p.tz * lat;
        const k = clsAt(x, z);
        if ((k !== CL_OPEN && k !== CL_GREEN) || occAt(x, z)) return false;
      }
    }
    return true;
  };

  const roadRuns = inp.runs.filter((r) => r.kind === 'walk' || r.kind === 'road');
  const runIndex = new RunIndex(roadRuns);
  /** The two separator lines of a stall (the left one is shared with the stall before when that one was placed). */
  function stallLines(cx: number, cz: number, nx: number, nz: number, tx: number, tz: number, shared: boolean): void {
    const hd = STALL_D / 2 - 0.15;
    for (const side of shared ? [1] : [-1, 1]) {
      const ox = cx + tx * side * (STALL_W / 2);
      const oz = cz + tz * side * (STALL_W / 2);
      plan.lines.push({ a: [ox - nx * hd, oz - nz * hd], b: [ox + nx * hd, oz + nz * hd], c: 0 });
    }
  }
  function samplesOfRing(ring: XZ[]): XZ[] {
    const out: XZ[] = [];
    let mnx = Infinity;
    let mxx = -Infinity;
    let mnz = Infinity;
    let mxz = -Infinity;
    for (const [x, z] of ring) {
      mnx = Math.min(mnx, x);
      mxx = Math.max(mxx, x);
      mnz = Math.min(mnz, z);
      mxz = Math.max(mxz, z);
    }
    for (let x = mnx; x <= mxx; x += 0.5) for (let z = mnz; z <= mxz; z += 0.5) if (inRing(x, z, ring)) out.push([x, z]);
    return out;
  }
  return { inp, g, cls, roadDist, buildDist, plan, lanes, laneEdges, occAt, acrossStep, stat, clsAt, field, heightAt, samples, fits, take, laneFree, clashes, addFoot, addLot, nearFoot, vehicle, prop, gate, gateWay, stallLines, samplesOfRing, roadRuns, runIndex };
}

export type Ctx = ReturnType<typeof makeCtx>;
