// The plot edge plan, area dressing (P2-021): what an area's sheet asks for on its walks and water edges, by rule
// (harness/data/plot_edges.json `dress` per area, `vendors` pins): benches along the walks that meet a lawn, a stone
// coping along the water's edge (the Kartavya Path canals), and vendor carts near a pin (ice cream, tea on a bicycle,
// balloons). Runs after the road edges, before the finish, and takes its ground like every other item. Pure.
import { CL_GREEN, CL_OPEN, CL_WALK, CL_WATER, cellOf } from './raster.ts';
import { Path } from './edges.ts';
import type { XZ } from './model.ts';
import { MIN_WALL_M, hashStr, pick, rng, ruleOf } from './model.ts';
import { polyLength } from './check.ts';
import type { Ctx } from './ctx.ts';

/** Bench footprint: half depth along its front, half length across (m). */
export const BENCH_HALF: [number, number] = [0.4, 1.25];
/** Lamp post base (m). */
export const LAMP_HALF: [number, number] = [0.3, 0.3];
/** Vendor cart footprint (m). */
export const CART_HALF: [number, number] = [0.8, 0.9];

export function placeDress(c: Ctx): void {
  const { inp, g, cls, plan, stat, prop, nearFoot } = c;
  // ------------------------------------------------------------------ benches on the walks along a lawn
  for (const run of inp.greenRuns) {
    if (run.kind !== 'walk') continue;
    const path = new Path(run.pts);
    if (path.length < 12) continue;
    const r = rng(hashStr(`dress:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    let next = 6 + r() * 10;
    for (let s = 4; s <= path.length - 4; s += 1) {
      if (s < next) continue;
      const p = path.at(s);
      const dress = ruleOf(inp.rules, inp.areaAt(p.x, p.z)).dress;
      if (!dress?.bench_every_m) {
        next = s + 10;
        continue;
      }
      // on the walk 1.3 m from the lawn's edge, facing the lawn (the normal points into it)
      const x = p.x - p.nx * 1.3;
      const z = p.z - p.nz * 1.3;
      if (prop('bench', x, z, p.nx, p.nz, BENCH_HALF[0], BENCH_HALF[1], r(), 'dress', { walk: true, lane: true })) {
        next = s + dress.bench_every_m * (0.8 + r() * 0.4);
      } else {
        stat('refused_bench');
        next = s + 3;
      }
    }
  }
  // ------------------------------------------------------------------ lamp posts along the walks (before the benches
  // take the walk edge): on the walk 0.7 m from the lawn, about every `lamp_every_m`
  for (const run of inp.greenRuns) {
    if (run.kind !== 'walk') continue;
    const path = new Path(run.pts);
    if (path.length < 20) continue;
    let next = 3;
    for (let s = 2; s <= path.length - 2; s += 1) {
      if (s < next) continue;
      const p = path.at(s);
      const dress = ruleOf(inp.rules, inp.areaAt(p.x, p.z)).dress;
      if (!dress?.lamp_every_m) {
        next = s + 10;
        continue;
      }
      if (prop('lamp_lantern', p.x - p.nx * 0.7, p.z - p.nz * 0.7, p.nx, p.nz, LAMP_HALF[0], LAMP_HALF[1], 0.5, 'dress', { walk: true, lane: true })) next = s + dress.lamp_every_m;
      else next = s + 2;
    }
  }
  // ------------------------------------------------------------------ stone coping along the water's edge
  // along each OSM water outline in an area that asks for it, 0.3 m out on the bank (lawn, open ground or a walk)
  for (const w of inp.osm.water ?? []) {
    const ring = w.ring.slice();
    if (ring.length < 4) continue;
    const first = ring[0] as XZ;
    const last = ring[ring.length - 1] as XZ;
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
    const path = new Path(ring);
    if (path.length < MIN_WALL_M) continue;
    // which side of the outline is the bank: the side whose probes are not water, more often
    let left = 0;
    for (let s = 0; s < path.length; s += 2) {
      const p = path.at(s);
      const k = cellOf(g, p.x + p.nx * 1.5, p.z + p.nz * 1.5);
      if (k >= 0 && (cls[k] as number) !== CL_WATER) left++;
      else left--;
    }
    const side = left >= 0 ? 1 : -1;
    let cur: XZ[] = [];
    const flush = (): void => {
      if (cur.length >= 2 && polyLength(cur) >= MIN_WALL_M) {
        plan.walls.push({ k: 'canal_edge', pts: cur, by: 'dress', v: 0.5 });
        stat('edge_canal_m', (cur.length - 1) * 0.5);
      }
      cur = [];
    };
    for (let s = 0; s <= path.length; s += 0.5) {
      const p = path.at(s);
      const dress = ruleOf(inp.rules, inp.areaAt(p.x, p.z)).dress;
      const x = p.x + p.nx * 0.3 * side;
      const z = p.z + p.nz * 0.3 * side;
      const k = cellOf(g, x, z);
      const kc = k >= 0 ? (cls[k] as number) : -1;
      const bank = kc === CL_GREEN || kc === CL_OPEN || kc === CL_WALK || kc === CL_WATER;
      if (dress?.canal_edge && bank && !nearFoot(x, z, 0.2)) cur.push([x, z]);
      else flush();
    }
    flush();
  }
  // ------------------------------------------------------------------ vendor carts near their pins
  for (const pin of inp.vendors ?? []) {
    const r = rng(hashStr(`vendor:${pin.id}`) ^ inp.seed);
    let placed = 0;
    for (let t = 0; t < pin.count * 40 && placed < pin.count; t++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * pin.r;
      const x = pin.x + Math.cos(a) * d;
      const z = pin.z + Math.sin(a) * d;
      const k = cellOf(g, x, z);
      if (k < 0 || ((cls[k] as number) !== CL_WALK && (cls[k] as number) !== CL_OPEN)) continue;
      const yaw = r() * Math.PI * 2;
      const kind = pick(r(), pin.kinds);
      // police barricades here are the yellow and black A-frames (plot_kit.gd _barricade v >= 0.55), never the white
      // jersey block that reads as a slab at the gate (P2-021 verifier)
      const v = kind === 'barricade' ? 0.6 + r() * 0.4 : r();
      if (prop(kind, x, z, Math.sin(yaw), Math.cos(yaw), CART_HALF[0], CART_HALF[1], v, 'vendor', { walk: true, lane: true })) placed++;
    }
    stat(`vendors_${pin.id}`, placed);
  }
}
