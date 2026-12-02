// The plot edge plan (P2-038), its checks: footprints of placed items, the way a car can drive (reachField), the way
// out of one vehicle (exitOf), a gate's way through (gateHasWay) and checkPlan, the counts every plan must keep at zero.
// Pure.
import { CL_BUILDING, CL_GREEN, CL_OPEN, CL_ROAD, CL_WALK, cellOf, distanceField } from './raster.ts';
import type { Plan, PlanInput, Prop, XZ } from './model.ts';
import { DRIVEN, EXIT_M, LANE_CLEAR, LaneIndex, MIN_WALL_M, PASS_CLEAR, SIZES, TURN_CLEAR, VEHICLES } from './model.ts';
// ---------------------------------------------------------------------- footprints, ways out and the checks

export interface Footprint {
  x: number;
  z: number;
  /** Unit front (the item's -Z) and half sizes along it and across. */
  fx: number;
  fz: number;
  hu: number;
  hv: number;
}

/** The footprint of a placed vehicle (SIZES) or prop (its hu, hv), or null for an item with none (gates). */
export function footprintOf(p: Prop): Footprint | null {
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);
  const s = SIZES[p.k];
  if (s) return { x: p.x, z: p.z, fx, fz, hu: s[0] / 2, hv: s[1] / 2 };
  if (p.hu !== undefined && p.hv !== undefined) return { x: p.x, z: p.z, fx, fz, hu: p.hu, hv: p.hv };
  return null;
}

export function inFoot(f: Footprint, x: number, z: number, pad: number): boolean {
  const dx = x - f.x;
  const dz = z - f.z;
  return Math.abs(dx * f.fx + dz * f.fz) <= f.hu + pad && Math.abs(-dx * f.fz + dz * f.fx) <= f.hv + pad;
}

/** Do two footprints overlap by more than `tol` (separating axis test)? */
export function footOverlap(a: Footprint, b: Footprint, tol = 0.02): boolean {
  const axes: XZ[] = [[a.fx, a.fz], [-a.fz, a.fx], [b.fx, b.fz], [-b.fz, b.fx]];
  for (const [ax, az] of axes) {
    const ra = a.hu * Math.abs(a.fx * ax + a.fz * az) + a.hv * Math.abs(-a.fz * ax + a.fx * az);
    const rb = b.hu * Math.abs(b.fx * ax + b.fz * az) + b.hv * Math.abs(-b.fz * ax + b.fx * az);
    const d = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
    if (d >= ra + rb - tol) return false;
  }
  return true;
}

/** Footprints and wall points of a plan in 10 m buckets. */
export class ItemIndex {
  readonly cell = 10;
  readonly feet = new Map<string, [number, Footprint][]>();
  readonly walls = new Map<string, XZ[]>();
  readonly list: (Footprint | null)[];
  /** The plan's items (P2-774: a queue asks its head's way out). */
  readonly props: Prop[];
  /** Each item's queue row id (Prop.queue, P2-774). */
  readonly queues: (string | undefined)[];

  constructor(plan: Plan) {
    this.list = plan.props.map(footprintOf);
    this.props = plan.props;
    this.queues = plan.props.map((p) => p.queue);
    this.list.forEach((f, i) => {
      if (!f) return;
      const r = Math.hypot(f.hu, f.hv);
      for (let a = Math.floor((f.x - r) / this.cell); a <= Math.floor((f.x + r) / this.cell); a++) {
        for (let b = Math.floor((f.z - r) / this.cell); b <= Math.floor((f.z + r) / this.cell); b++) {
          const k = `${a},${b}`;
          let l = this.feet.get(k);
          if (!l) this.feet.set(k, (l = []));
          l.push([i, f]);
        }
      }
    });
    for (const w of plan.walls) {
      for (const p of w.pts) {
        const k = `${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`;
        let l = this.walls.get(k);
        if (!l) this.walls.set(k, (l = []));
        l.push(p);
      }
    }
  }

  /** Is the point inside another item's footprint (not `self`, nor an item of the queue `queue`) or within `wallPad`
   * of a wall? */
  blocked(x: number, z: number, self: number, pad: number, wallPad: number, queue?: string): boolean {
    const k = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
    for (const [i, f] of this.feet.get(k) ?? []) if (i !== self && !(queue && this.queues[i] === queue) && inFoot(f, x, z, pad)) return true;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const p of this.walls.get(`${Math.floor(x / this.cell) + a},${Math.floor(z / this.cell) + b}`) ?? []) {
          if (Math.hypot(p[0] - x, p[1] - z) < wallPad) return true;
        }
      }
    }
    return false;
  }

  /** The index of an item of the queue `queue` (not `self`) whose footprint holds the point, or -1 (P2-774). */
  queueAt(x: number, z: number, self: number, queue: string): number {
    const k = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
    for (const [i, f] of this.feet.get(k) ?? []) if (i !== self && this.queues[i] === queue && inFoot(f, x, z, 0)) return i;
    return -1;
  }

  near(f: Footprint): [number, Footprint][] {
    const out = new Map<number, Footprint>();
    const r = Math.hypot(f.hu, f.hv);
    for (let a = Math.floor((f.x - r) / this.cell); a <= Math.floor((f.x + r) / this.cell); a++) {
      for (let b = Math.floor((f.z - r) / this.cell); b <= Math.floor((f.z + r) / this.cell); b++) {
        for (const [i, q] of this.feet.get(`${a},${b}`) ?? []) out.set(i, q);
      }
    }
    return [...out.entries()];
  }
}

export interface ReachField {
  /** Clearance (m) of each cell from the nearest obstacle (building, lawn, water, wall, vehicle, prop). */
  clr: Float32Array;
  /** 1 where a car (PASS_CLEAR) can get to from a drive lane. */
  reached: Uint8Array;
}

/** Where a car can drive: every cell of the grid a car fits through, joined to a carriageway cell of a drive lane. */
export function reachField(inp: PlanInput, plan: Plan): ReachField {
  const g = inp.grid;
  const N = g.w * g.h;
  const blocked = new Uint8Array(N);
  for (let c = 0; c < N; c++) {
    const k = inp.cls[c] as number;
    if (k !== CL_OPEN && k !== CL_WALK && k !== CL_ROAD) blocked[c] = 1;
  }
  for (const p of plan.props) {
    const f = footprintOf(p);
    if (!f) continue;
    const r = Math.hypot(f.hu, f.hv);
    const i0 = Math.max(0, Math.floor((f.x - r - g.x0) / g.res));
    const i1 = Math.min(g.w - 1, Math.floor((f.x + r - g.x0) / g.res));
    const j0 = Math.max(0, Math.floor((f.z - r - g.z0) / g.res));
    const j1 = Math.min(g.h - 1, Math.floor((f.z + r - g.z0) / g.res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inFoot(f, g.x0 + (i + 0.5) * g.res, g.z0 + (j + 0.5) * g.res, 0.2)) blocked[j * g.w + i] = 1;
  }
  for (const w of plan.walls) for (const [x, z] of w.pts) {
    const c = cellOf(g, x, z);
    if (c >= 0) blocked[c] = 1;
  }
  const clr = distanceField(g, (c) => blocked[c] === 1);
  for (let c = 0; c < N; c++) clr[c] = Math.max(0, (clr[c] as number) - 0.5 * g.res);
  const reached = new Uint8Array(N);
  const queue = new Int32Array(N);
  let head = 0;
  let tail = 0;
  for (const l of inp.lanes) {
    for (let k = 1; k < l.pts.length; k++) {
      const a = l.pts[k - 1] as [number, number, number];
      const b = l.pts[k] as [number, number, number];
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - l.half - g.x0) / g.res));
      const i1 = Math.min(g.w - 1, Math.floor((Math.max(a[0], b[0]) + l.half - g.x0) / g.res));
      const j0 = Math.max(0, Math.floor((Math.min(a[2], b[2]) - l.half - g.z0) / g.res));
      const j1 = Math.min(g.h - 1, Math.floor((Math.max(a[2], b[2]) + l.half - g.z0) / g.res));
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const l2 = dx * dx + dz * dz;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const c = j * g.w + i;
          if (reached[c] || inp.cls[c] !== CL_ROAD || (clr[c] as number) < PASS_CLEAR) continue;
          const x = g.x0 + (i + 0.5) * g.res;
          const z = g.z0 + (j + 0.5) * g.res;
          const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / l2)) : 0;
          if (Math.hypot(x - (a[0] + dx * t), z - (a[2] + dz * t)) > l.half) continue;
          reached[c] = 1;
          queue[tail++] = c;
        }
      }
    }
  }
  while (head < tail) {
    const c = queue[head++] as number;
    const i = c % g.w;
    const j = (c - i) / g.w;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const a = i + di;
        const b = j + dj;
        if ((di === 0 && dj === 0) || a < 0 || b < 0 || a >= g.w || b >= g.h) continue;
        const q = b * g.w + a;
        if (reached[q] || (clr[q] as number) < PASS_CLEAR) continue;
        reached[q] = 1;
        queue[tail++] = q;
      }
    }
  }
  return { clr, reached };
}

/** The way out of a vehicle: the unit direction of a free corridor to a reachable turning point, or null. */
export function exitOf(inp: PlanInput, p: Prop, self: number, idx: ItemIndex, rf: ReachField, why?: Record<string, number>): XZ | null {
  const f = footprintOf(p);
  if (!f) return null;
  const g = inp.grid;
  const dirs: XZ[] = [[f.fx, f.fz], [-f.fx, -f.fz]];
  // a stand's queue along the kerb pulls out sideways, and so does a pinned row (P2-161: a rank, a parallel row)
  if (p.by === 'stand' || p.by === 'row') dirs.push([-f.fz, f.fx], [f.fz, -f.fx]);
  // (P2-774) a queue rank empties in order: a vehicle drives forward past the ones ahead of it (only its own queue
  // may stand in its way, the side rail keeps it in line); when the corridor to the head is clear, it leaves as the
  // head does
  if (p.queue) {
    let head = -1;
    let clear = 0;
    let ok = true;
    let done = false;
    for (let t = f.hu + 0.3; t <= f.hu + 80 && ok && !done; t += 0.5) {
      let hit = -1;
      for (const lat of [-f.hv * 0.5, 0, f.hv * 0.5]) {
        const x = f.x + f.fx * t - f.fz * lat;
        const z = f.z + f.fz * t + f.fx * lat;
        const c = cellOf(g, x, z);
        const k = c < 0 ? 0 : (inp.cls[c] as number);
        if ((k !== CL_OPEN && k !== CL_WALK && k !== CL_ROAD) || idx.blocked(x, z, self, 0.05, 0.35, p.queue)) {
          // past the last car it met the way ahead is the head's to find; before it, the queue's way is shut
          if (!(head >= 0 && clear > 0)) ok = false;
          done = true;
          break;
        }
        const q = idx.queueAt(x, z, self, p.queue);
        if (q >= 0) hit = q;
      }
      if (!ok || done) break;
      if (hit >= 0) { head = hit; clear = 0; } else clear += 0.5;
      // (a gap in the rank, where a lamp's foot kept a place free, is still the same queue)
      if (clear >= 10) break;
    }
    // the head itself has nothing of its queue ahead, so this ends at it and asks its own way out
    if (ok && head >= 0 && exitOf(inp, idx.props[head] as Prop, head, idx, rf)) return [f.fx, f.fz];
  }
  for (const [dx, dz] of dirs) {
    const along = Math.abs(dx * f.fx + dz * f.fz) > 0.5;
    const half = along ? f.hu : f.hv;
    const wide = along ? f.hv : f.hu;
    let free = true;
    for (let t = half + 0.3; t <= half + EXIT_M + 1e-6 && free; t += 0.5) {
      for (const lat of [-wide, 0, wide]) {
        const x = f.x + dx * t - dz * lat;
        const z = f.z + dz * t + dx * lat;
        const c = cellOf(g, x, z);
        const k = c < 0 ? 0 : (inp.cls[c] as number);
        if ((k !== CL_OPEN && k !== CL_WALK && k !== CL_ROAD) || idx.blocked(x, z, self, 0.1, 0.35)) {
          free = false;
          if (why) {
            const r = k !== CL_OPEN && k !== CL_WALK && k !== CL_ROAD ? `cls${k}` : idx.blocked(x, z, self, 0.1, 0) ? 'item' : 'wall';
            why[r] = (why[r] ?? 0) + 1;
          }
          break;
        }
      }
    }
    if (!free) continue;
    const c = cellOf(g, f.x + dx * (half + EXIT_M), f.z + dz * (half + EXIT_M));
    if (c >= 0 && rf.reached[c] && (rf.clr[c] as number) >= TURN_CLEAR) return [dx, dz];
    if (why) {
      const r = c < 0 ? 'out' : !rf.reached[c] ? 'unreached' : 'turn';
      why[r] = (why[r] ?? 0) + 1;
    }
  }
  return null;
}

/**
 * The automatic checks of a plan (owner notes 2026-11-15): parked vehicles never overlap each other, a wall, a prop,
 * a building, a kerb or footpath, or a lane (nor the street lamps' line); every vehicle that drives can drive out to a
 * lane; no wall piece under MIN_WALL_M that does not end at a gate pier; every gate has a way in and out; no wall on a
 * footpath, a road or a building. Every count but `scrap` must be zero.
 */
export function checkPlan(inp: PlanInput, plan: Plan): Record<string, number> {
  const g = inp.grid;
  const out: Record<string, number> = {
    vehicle_overlap: 0, vehicle_wall: 0, vehicle_prop: 0, vehicle_off_ground: 0, vehicle_in_lane: 0, vehicle_no_exit: 0,
    scrap: 0, wall_stubs: 0, wall_on_path: 0, gate_no_way: 0,
    // (P2-161) pinned rows that hold fewer vehicles than their study expects (place_rows.ts)
    row_short: plan.stats.row_short ?? 0,
  };
  const idx = new ItemIndex(plan);
  const lanes = new LaneIndex(inp.lanes);
  // (P2-161) a pinned row is checked against the lanes' own edges: it keeps off the lamp poles one by one
  const laneEdges = new LaneIndex(inp.lanes.map((l) => ({ ...l, lamp: false })));
  // the raised footpath strips: nothing parks on them (their width from the area rule at their first point)
  const strips = new Map<string, { a: XZ; b: XZ; w: number }[]>();
  for (const w of plan.walls) {
    if (w.k !== 'strip' && w.k !== 'strip_narrow') continue;
    const width = w.k === 'strip' ? 2.6 : 1.6;
    for (let k = 1; k < w.pts.length; k++) {
      const a = w.pts[k - 1] as XZ;
      const b = w.pts[k] as XZ;
      for (let i = Math.floor((Math.min(a[0], b[0]) - 3) / 10); i <= Math.floor((Math.max(a[0], b[0]) + 3) / 10); i++) {
        for (let j = Math.floor((Math.min(a[1], b[1]) - 3) / 10); j <= Math.floor((Math.max(a[1], b[1]) + 3) / 10); j++) {
          const key = `${i},${j}`;
          let l = strips.get(key);
          if (!l) strips.set(key, (l = []));
          l.push({ a, b, w: width });
        }
      }
    }
  }
  const onStrip = (x: number, z: number): boolean => (strips.get(`${Math.floor(x / 10)},${Math.floor(z / 10)}`) ?? []).some(({ a, b, w }) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0;
    if (t < 0 || t > 1) return false;
    // the strip lies on the left of its line (the ground side)
    const side = (-dz * (x - a[0]) + dx * (z - a[1])) / Math.sqrt(l2);
    return side > 0 && side < w;
  });
  const rf = reachField(inp, plan);
  const clsAt = (x: number, z: number): number => {
    const c = cellOf(g, x, z);
    return c < 0 ? 0 : (inp.cls[c] as number);
  };
  plan.props.forEach((p, i) => {
    if (!VEHICLES.has(p.k)) return;
    const f = footprintOf(p) as Footprint;
    if (p.k === 'scrap') out.scrap = (out.scrap ?? 0) + 1;
    for (const [j, q] of idx.near(f)) {
      if (j === i) continue;
      if (footOverlap(f, q)) {
        if (VEHICLES.has((plan.props[j] as Prop).k)) {
          if (j > i) out.vehicle_overlap = (out.vehicle_overlap ?? 0) + 1;
        } else out.vehicle_prop = (out.vehicle_prop ?? 0) + 1;
      }
    }
    let wall = false;
    let off = false;
    let lane = false;
    const y = (() => {
      const c = cellOf(g, f.x, f.z);
      return c < 0 ? NaN : (inp.height[c] as number);
    })();
    for (let a = -1; a <= 1.0001; a += 0.25) {
      for (let b = -1; b <= 1.0001; b += 0.5) {
        const x = f.x + f.fx * a * (f.hu - 0.08) - f.fz * b * (f.hv - 0.08);
        const z = f.z + f.fz * a * (f.hu - 0.08) + f.fx * b * (f.hv - 0.08);
        const k = clsAt(x, z);
        if ((k !== CL_OPEN && !(p.on === 'walk' && k === CL_WALK) && !(p.on === 'bay' && k === CL_ROAD)) || (strips.size && onStrip(x, z))) off = true;
        if ((p.by === 'row' ? laneEdges : lanes).clearance(x, z, y) < LANE_CLEAR - 1e-6) lane = true;
        if (idx.blocked(x, z, i, -1e9, 0.1) && !idx.blocked(x, z, i, -1e9, 0)) wall = true;
      }
    }
    if (wall) out.vehicle_wall = (out.vehicle_wall ?? 0) + 1;
    if (off) {
      out.vehicle_off_ground = (out.vehicle_off_ground ?? 0) + 1;
      plan.stats[`check_off_ground_${p.k}_${p.by}`] = (plan.stats[`check_off_ground_${p.k}_${p.by}`] ?? 0) + 1;
    }
    if (DRIVEN.has(p.k) && !exitOf(inp, p, i, idx, rf)) plan.stats[`check_no_exit_${p.by}`] = (plan.stats[`check_no_exit_${p.by}`] ?? 0) + 1;
    if (lane) out.vehicle_in_lane = (out.vehicle_in_lane ?? 0) + 1;
    if (DRIVEN.has(p.k) && !exitOf(inp, p, i, idx, rf)) out.vehicle_no_exit = (out.vehicle_no_exit ?? 0) + 1;
  });
  for (const w of plan.walls) {
    let len = 0;
    for (let k = 1; k < w.pts.length; k++) len += Math.hypot((w.pts[k] as XZ)[0] - (w.pts[k - 1] as XZ)[0], (w.pts[k] as XZ)[1] - (w.pts[k - 1] as XZ)[1]);
    if (len < MIN_WALL_M - 1e-6 && !w.gate) {
      out.wall_stubs = (out.wall_stubs ?? 0) + 1;
      plan.stats[`check_wall_stub_${w.by}`] = (plan.stats[`check_wall_stub_${w.by}`] ?? 0) + 1;
    }
    // (a band kerb is the kerb between the road and a car park, a strip's line is the building front, a canal coping
    // the water's edge (P2-021): all stand on an edge by design; a raised front walk's back points lie under its
    // fronts' walls, P2-310; an auto rank's queue rail stands in its lay-by beside the moving lane, P2-774)
    if (w.k !== 'band_kerb' && w.k !== 'pipe_rail' && w.k !== 'strip' && w.k !== 'strip_narrow' && w.k !== 'strip_chowk' && w.k !== 'canal_edge' && w.pts.some(([x, z]) => {
      const k = clsAt(x, z);
      return k === CL_WALK || k === CL_ROAD || k === CL_BUILDING;
    })) out.wall_on_path = (out.wall_on_path ?? 0) + 1;
  }
  for (const p of plan.props) {
    if (p.k !== 'gate' && p.k !== 'gate_light' && p.k !== 'site_gate') continue;
    if (!gateHasWay(inp, p, idx, rf)) {
      out.gate_no_way = (out.gate_no_way ?? 0) + 1;
      plan.stats[`check_gate_no_way_${p.by}`] = (plan.stats[`check_gate_no_way_${p.by}`] ?? 0) + 1;
    }
  }
  return out;
}

/** Length of a polyline (m). */
export function polyLength(pts: XZ[]): number {
  let n = 0;
  for (let k = 1; k < pts.length; k++) n += Math.hypot((pts[k] as XZ)[0] - (pts[k - 1] as XZ)[0], (pts[k] as XZ)[1] - (pts[k - 1] as XZ)[1]);
  return n;
}

/** A gate joins two sides: both must be a way to walk or drive (ground, a footpath, a road, a park lawn) free of any
 * item, and one of them a way a car can reach from a lane (a light gate in a railing or hedge is for walkers). */
export function gateHasWay(inp: PlanInput, p: Prop, idx: ItemIndex, rf: ReachField): boolean {
  const g = inp.grid;
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);
  const clsAt = (x: number, z: number): number => {
    const c = cellOf(g, x, z);
    return c < 0 ? 0 : (inp.cls[c] as number);
  };
  const side = (d: number): boolean => {
    for (const lat of [-0.8, 0, 0.8]) {
      const x = p.x + fx * d - fz * lat;
      const z = p.z + fz * d + fx * lat;
      const k = clsAt(x, z);
      if ((k !== CL_OPEN && k !== CL_WALK && k !== CL_ROAD && k !== CL_GREEN) || idx.blocked(x, z, -1, 0, 0.3)) return false;
    }
    return true;
  };
  const drive = [3, -3].some((d) => {
    const c = cellOf(g, p.x + fx * d, p.z + fz * d);
    return c >= 0 && rf.reached[c] === 1;
  });
  return side(2.5) && side(-2.5) && (drive || p.k === 'gate_light');
}
