// The plot edge plan (P2-038), the finish: every gate leads somewhere, every parked car can drive out (the exit pass),
// the back faces of the CP blocks, two-wheeler rows along the building fronts, the frontage coverage, and a last exit
// pass after the bikes. Pure.
import { CL_GREEN, CL_OPEN } from './raster.ts';
import { Path } from './edges.ts';
import type { Prop, Wall, XZ } from './model.ts';
import { DRIVEN, EXIT_M, SIZES, hashStr, rng, ruleOf } from './model.ts';
import type { Footprint } from './check.ts';
import { ItemIndex, exitOf, footprintOf, gateHasWay, reachField } from './check.ts';
import type { Ctx } from './ctx.ts';

export function placeFinish(c: Ctx): void {
  const { inp, roadDist, buildDist, plan, occAt, stat, clsAt, field, samples, take, addFoot, vehicle, prop, roadRuns } = c;
  // ------------------------------------------------------------------ every gate leads somewhere
  // A gate with no way to walk or drive through it (a building, a lawn bed or a parked row behind it) is taken out
  // and its gap closed with the wall it stands in, so no gate opens onto a dead end.
  {
    const rf = reachField(inp, plan);
    const idx = new ItemIndex(plan);
    const keep: Prop[] = [];
    for (const p of plan.props) {
      if ((p.k !== 'gate' && p.k !== 'gate_light' && p.k !== 'site_gate') || gateHasWay(inp, p, idx, rf)) {
        keep.push(p);
        continue;
      }
      stat(`gates_closed_${p.by}`);
      const fx = -Math.sin(p.yaw);
      const fz = -Math.cos(p.yaw);
      let best: Wall | null = null;
      let bd = 4;
      for (const w of plan.walls) for (const q of w.pts) {
        const d = Math.hypot(q[0] - p.x, q[1] - p.z);
        if (d < bd) {
          bd = d;
          best = w;
        }
      }
      if (best) {
        const fill: XZ[] = [];
        for (let t = -2.6; t <= 2.6 + 1e-6; t += 0.5) fill.push([p.x - fz * t, p.z + fx * t]);
        if (fill.every(([x, z]) => {
          const k = clsAt(x, z);
          // (the gate kept its way free of parked items: only the ground matters here)
          return k === CL_OPEN || k === CL_GREEN;
        })) plan.walls.push({ k: best.k, pts: fill, by: best.by, v: best.v, gate: true });
      }
    }
    plan.props = keep;
  }
  // ------------------------------------------------------------------ every parked car can drive out
  // A car stays only when a free corridor of its width runs EXIT_M out of its front or its back (or its side, for a
  // stand's queue along the kerb), with room to turn at its end, and that point joins a drive lane by a way a car fits
  // through (reachField). A car that cannot is taken away, or now and then left as scrap (flat tyres, no plates). The
  // way out of every car that stays is kept free of the bikes and props placed after.
  const exitPass = (reserve: boolean): void => {
    const rf = reachField(inp, plan);
    const idx = new ItemIndex(plan);
    const r = rng((reserve ? 0x5c7a9 : 0x9a7c5) ^ inp.seed);
    const keep: Prop[] = [];
    for (let i = 0; i < plan.props.length; i++) {
      const p = plan.props[i] as Prop;
      if (!DRIVEN.has(p.k)) {
        keep.push(p);
        continue;
      }
      const why: Record<string, number> = {};
      const out = exitOf(inp, p, i, idx, rf, why);
      if (!out) for (const [k, n] of Object.entries(why)) stat(`exit_why_${p.by}_${k}`, n);
      if (out) {
        keep.push(p);
        if (!reserve) continue;
        const fp = footprintOf(p) as Footprint;
        const mid = fp.hu + 0.2 + EXIT_M / 2;
        const along = Math.abs(out[0] * fp.fx + out[1] * fp.fz) > 0.5;
        const half = along ? fp.hu : fp.hv;
        const wide = along ? fp.hv : fp.hu;
        const m2 = half + 0.2 + EXIT_M / 2;
        void mid;
        take(samples(fp.x + out[0] * m2, fp.z + out[1] * m2, out[0], out[1], EXIT_M / 2, wide + 0.1, 0.4, 0));
        addFoot({ x: fp.x + out[0] * m2, z: fp.z + out[1] * m2, fx: out[0], fz: out[1], hu: EXIT_M / 2, hv: wide + 0.1 });
      } else if (r() < 0.03) {
        stat('scrap');
        keep.push({ ...p, k: 'scrap' });
      } else stat(`no_exit_removed_${p.by}`);
    }
    plan.props = keep;
  };
  exitPass(true);

  // ------------------------------------------------------------------ the back sides of the CP blocks
  // The Middle Circle faces of both block rings are backs (owner 2026-11-15): plain rear walls with service doors,
  // so along them stand bins and generator sets (the bikes come next, the cars park on the Middle Circle verges).
  for (const run of inp.runs) {
    if (run.kind !== 'building' || !inp.backFaces?.length) continue;
    const path = new Path(run.pts);
    if (path.length < 8) continue;
    const r = rng(hashStr(`back:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    for (let s = 3 + r() * 6; s < path.length - 3; s += 11 + r() * 10) {
      const p = path.at(s);
      const area = inp.areaAt(p.x, p.z);
      const bf = inp.backFaces.find((b) => {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        return d >= b.r0 && d <= b.r1 && area !== null && b.areas.includes(area);
      });
      if (!bf) continue;
      const k = r() < 0.6 ? 'bins' : 'generator';
      const half = k === 'bins' ? [0.45, 0.9] : [0.65, 1.2];
      // the item's front faces away from the wall; its long side along it
      // beyond the raised footpath strip along the back wall
      const strip = ruleOf(inp.rules, area).footpath_strip;
      const c = (strip ? strip.back_width + 0.35 : 0.35) + (half[0] as number);
      if (prop(k, p.x + p.nx * c, p.z + p.nz * c, p.nx, p.nz, half[0] as number, half[1] as number, r(), 'service', { road: 1.0 })) stat(`back_${k}`);
    }
  }

  // ------------------------------------------------------------------ two-wheeler rows along the building fronts
  for (const run of inp.runs) {
    if (run.kind !== 'building') continue;
    const path = new Path(run.pts);
    if (path.length < 6) continue;
    const r = rng(hashStr(`tw:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    let s = 1.5 + r() * 6;
    while (s < path.length - 1.5) {
      const p0 = path.at(s);
      const rule = ruleOf(inp.rules, inp.areaAt(p0.x, p0.z));
      const tw = rule.two_wheelers;
      if (!tw) {
        s += 6;
        continue;
      }
      if (r() > tw.fill) {
        s += 3 + r() * 8;
        continue;
      }
      // a group of 3 to 12 bikes nose to the wall (or tail to it), about 1 m apart
      const n = 3 + Math.floor(r() * 10);
      for (let i = 0; i < n && s < path.length - 1.5; i++) {
        const p = path.at(s);
        if (path.turn(s - 1, s + 1) < 0.4) {
          const kind = r() < 0.55 ? 'scooter' : 'moto';
          const len = (SIZES[kind] as [number, number])[0];
          const c = tw.offset_m + len / 2;
          const nose = r() < 0.75 ? -1 : 1;
          const tilt = (r() - 0.5) * 0.16;
          const fx = p.nx * Math.cos(tilt) - p.tx * Math.sin(tilt);
          const fz = p.nz * Math.cos(tilt) - p.tz * Math.sin(tilt);
          vehicle(kind, p.x + p.nx * c, p.z + p.nz * c, fx * nose, fz * nose, r(), 'two_wheeler', { road: 0.6 });
        }
        // a bike is 0.75 m wide: 1 m apart they stand close but never touch, even a little askew
        s += 1.0 + r() * 0.1;
      }
      s += 2 + r() * 10;
    }
  }

  // ------------------------------------------------------------------ frontage coverage per area
  for (const run of roadRuns) {
    const path = new Path(run.pts);
    for (let s = 1; s < path.length - 1; s += 2) {
      const p = path.at(s);
      const area = inp.areaAt(p.x, p.z) ?? 'default';
      const rule = ruleOf(inp.rules, area === 'default' ? null : area);
      let what = 'bare';
      let wallNear = false;
      let parkNear = false;
      for (let o = 0.2; o <= 6 && !wallNear && !parkNear; o += 0.8) {
        if (occAt(p.x + p.nx * o, p.z + p.nz * o)) {
          if (o <= 2.5) wallNear = true;
          else parkNear = true;
        }
      }
      const bd = field(buildDist, p.x + p.nx * 0.5, p.z + p.nz * 0.5);
      const rd = field(roadDist, p.x + p.nx * 3, p.z + p.nz * 3);
      if (wallNear) what = 'wall_or_parked';
      else if (parkNear) what = 'parking';
      else if (bd < 4.5) what = 'shopfront';
      else if (rd < 2.5) what = 'strip';
      else if (rule.frontage === 'open') what = 'open_by_profile';
      plan.frontage[area] ??= {};
      (plan.frontage[area] as Record<string, number>)[what] = ((plan.frontage[area] as Record<string, number>)[what] ?? 0) + 2;
    }
  }
  // the bikes and props placed after the exit pass may narrow a way out further along: one more pass settles it
  exitPass(false);
}
