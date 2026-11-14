// The plot edge plan (P2-038), first placements: OSM car parks (rows across the lot), OSM walls, fences and hedges with
// their gates, auto, e-rickshaw and taxi stands, barricaded roadworks, construction sites, petrol pumps. Pure.
import { CL_BUILDING, CL_GREEN, CL_OPEN, cellOf, inRing } from './raster.ts';
import { Path } from './edges.ts';
import type { Stand, XZ } from './model.ts';
import { AISLE_W, MIN_WALL_M, SIZES, STALL_D, STALL_W, carMix, centroid, hashStr, nearestOn, pick, rectCorners, ringArea, rng, ruleOf } from './model.ts';
import { polyLength } from './check.ts';
import type { Ctx } from './ctx.ts';

export function placePieces(c: Ctx): void {
  const { inp, g, roadDist, buildDist, plan, occAt, stat, clsAt, field, samples, fits, take, addFoot, addLot, nearFoot, vehicle, prop, gate, stallLines, samplesOfRing, runIndex } = c;
  // ------------------------------------------------------------------ raised footpath strips along the building fronts
  // Where the area asks for one (CP: owner 2026-11-15, cp_inner_circle_layout.md section 3: a paved strip of 2 to 3 m
  // with bollards and a tactile line in front of the colonnade), a strip about 15 cm up behind a kerb runs along every
  // building front that faces open ground; nothing parks or stands on it. Its line is the building edge, the ground on
  // its left; the game builds the slab, the kerb, the ramps at its ends, the bollards and the tactile line.
  for (const run of inp.runs) {
    if (run.kind !== 'building') continue;
    const path = new Path(run.pts);
    if (path.length < MIN_WALL_M) continue;
    let cur: XZ[] = [];
    let curW = 0;
    const flush = (): void => {
      if (cur.length >= 2 && polyLength(cur) >= MIN_WALL_M) {
        plan.walls.push({ k: curW > 2 ? 'strip' : 'strip_narrow', pts: cur, by: 'strip', v: 0 });
        const sp = new Path(cur);
        for (let s = 0; s < sp.length; s += 1.0) {
          const q = sp.at(s);
          const c = curW / 2;
          take(samples(q.x + q.nx * c, q.z + q.nz * c, q.tx, q.tz, 0.6, c, 0.4, 0));
          addFoot({ x: q.x + q.nx * c, z: q.z + q.nz * c, fx: q.tx, fz: q.tz, hu: 0.55, hv: c + 0.15 });
        }
        stat('strip_m', polyLength(cur));
      }
      cur = [];
    };
    for (let s = 0; s <= path.length; s += 0.5) {
      const p = path.at(s);
      const rule = ruleOf(inp.rules, inp.areaAt(p.x, p.z));
      const fs = rule.footpath_strip;
      const back = (inp.backFaces ?? []).some((b) => {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        return d >= b.r0 && d <= b.r1;
      });
      const w = fs ? (back ? fs.back_width : fs.width) : 0;
      // open ground the whole width out (a strip never runs over a footpath, a road or a lawn)
      let ok = w > 0 && path.turn(s - 1, s + 1) < 0.5;
      for (let o = 0.3; ok && o <= w; o += 0.5) ok = clsAt(p.x + p.nx * o, p.z + p.nz * o) === CL_OPEN;
      if (ok && cur.length && w !== curW) flush();
      if (ok) {
        curW = w;
        // a hair off the building line, so the strip's line is on the ground
        cur.push([p.x + p.nx * 0.05, p.z + p.nz * 0.05]);
      } else flush();
    }
    flush();
  }

  // ------------------------------------------------------------------ OSM car parks: rows across the lot
  for (const lot of inp.osm.lots) {
    if (lot.ring.length < 4) continue;
    const r = rng(hashStr(`lot:${lot.id}`) ^ inp.seed);
    const area = inp.areaAt(...centroid(lot.ring));
    const rule = ruleOf(inp.rules, area);
    // the lot's long axis from its longest edge
    let best = 0;
    let ux = 1;
    let uz = 0;
    for (let i = 1; i < lot.ring.length; i++) {
      const a = lot.ring[i - 1] as XZ;
      const b = lot.ring[i] as XZ;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > best) {
        best = l;
        ux = (b[0] - a[0]) / l;
        uz = (b[1] - a[1]) / l;
      }
    }
    const vx = -uz;
    const vz = ux;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, z] of lot.ring) {
      u0 = Math.min(u0, x * ux + z * uz);
      u1 = Math.max(u1, x * ux + z * uz);
      v0 = Math.min(v0, x * vx + z * vz);
      v1 = Math.max(v1, x * vx + z * vz);
    }
    // modules across v: row, aisle, row, row, aisle, row ...
    const bands: { at: number; face: number; row: boolean }[] = [];
    let v = v0 + 0.4;
    let side = 1;
    while (v + STALL_D <= v1 + 0.5) {
      bands.push({ at: v, face: side, row: true });
      v += STALL_D;
      if (side === 1) {
        bands.push({ at: v, face: 0, row: false });
        v += AISLE_W;
        side = -1;
      } else side = 1;
    }
    let n = 0;
    for (const b of bands) {
      if (!b.row) continue;
      let prevOk = false;
      for (let u = u0 + 1.0 + STALL_W / 2; u + STALL_W / 2 <= u1 - 0.5; u += STALL_W) {
        const cx = ux * u + vx * (b.at + STALL_D / 2);
        const cz = uz * u + vz * (b.at + STALL_D / 2);
        if (!inRing(cx, cz, lot.ring)) {
          prevOk = false;
          continue;
        }
        const pts = samples(cx, cz, vx, vz, STALL_D / 2 - 0.1, STALL_W / 2 - 0.05, 0.6);
        if (!fits(pts, { road: 0.3, build: 0.6 })) {
          prevOk = false;
          continue;
        }
        n++;
        plan.lotQuads.push(rectCorners(cx, cz, vx, vz, STALL_D / 2, STALL_W / 2));
        addLot({ x: cx, z: cz, fx: vx, fz: vz, hu: STALL_D / 2, hv: STALL_W / 2 });
        stallLines(cx, cz, vx, vz, ux, uz, prevOk);
        prevOk = true;
        if (r() < 0.85 * (rule.kerb_parking?.fill ?? 0.8)) {
          const kind = pick(r(), carMix(rule.mix));
          const face = b.face * (r() < 0.75 ? 1 : -1);
          vehicle(kind, cx + vx * (r() - 0.5) * 0.2, cz + vz * (r() - 0.5) * 0.2, -vx * face, -vz * face, r(), 'lot', {});
        }
        take(pts);
      }
    }
    if (n > 0) {
      stat('osm_lots');
      stat('stalls', n);
    }
  }

  // ------------------------------------------------------------------ OSM walls, fences and hedges, with gates
  for (const w of inp.osm.walls) {
    const area = inp.areaAt(...(w.pts[Math.floor(w.pts.length / 2)] as XZ));
    const rule = ruleOf(inp.rules, area);
    const kind = w.kind === 'hedge' ? 'hedge' : w.kind === 'fence' ? 'railing' : (rule.wall ?? 'compound');
    const v = (hashStr(w.id) % 997) / 997;
    const path = new Path(w.pts);
    // the gates first (on the line, not inside a building), then the pieces between them
    const gates: { s: number; p: ReturnType<Path['at']> }[] = [];
    for (const q of w.gates) {
      const gs = nearestOn(path, q[0], q[1]);
      const p = path.at(gs);
      if (Math.hypot(p.x - q[0], p.z - q[1]) > 3 || clsAt(p.x, p.z) === CL_BUILDING) continue;
      gates.push({ s: gs, p });
    }
    const pieces: { pts: XZ[]; s0: number; s1: number }[] = [];
    let cur: XZ[] = [];
    let s0 = 0;
    for (let s = 0; s <= path.length; s += 0.5) {
      const p = path.at(s);
      const nearGate = gates.some((q) => Math.abs(q.s - s) < 2.2);
      const k = clsAt(p.x, p.z);
      const c = cellOf(g, p.x, p.z);
      const ok = !nearGate && (k === CL_OPEN || k === CL_GREEN) && c >= 0 && !occAt(p.x, p.z) && !nearFoot(p.x, p.z, 0.3);
      if (ok) {
        if (!cur.length) s0 = s;
        cur.push([p.x, p.z]);
      } else if (cur.length) {
        pieces.push({ pts: cur, s0, s1: s - 0.5 });
        cur = [];
      }
    }
    if (cur.length) pieces.push({ pts: cur, s0, s1: path.length });
    for (const pc of pieces) {
      const atGate = gates.some((q) => Math.abs(q.s - pc.s0) < 2.8 || Math.abs(q.s - pc.s1) < 2.8);
      // no stub of wall: a piece under MIN_WALL_M stays only when it ends at a gate pier
      if (polyLength(pc.pts) < MIN_WALL_M && !(atGate && polyLength(pc.pts) >= 1)) {
        stat('osm_wall_stubs_dropped');
        continue;
      }
      take(pc.pts);
      plan.walls.push({ k: kind, pts: pc.pts, by: 'osm_wall', v, gate: atGate });
      stat('osm_wall_m', (pc.pts.length - 1) * 0.5);
    }
    for (const q of gates) {
      gate(kind === 'hedge' ? 'gate_light' : 'gate', q.p, v, 'osm_wall');
      stat('osm_gates');
    }
  }

  // ------------------------------------------------------------------ stands: autos, e-rickshaws, taxis
  const allStands: Stand[] = [...inp.stands];
  for (const t of inp.osm.taxi) allStands.push({ id: `osm_taxi_${t.id}`, x: t.x, z: t.z, kinds: { taxi: 1 }, count: 5 });
  for (const st of allStands) {
    const r = rng(hashStr(`stand:${st.id}`) ^ inp.seed);
    const near = runIndex.nearest(st.x, st.z, 45);
    if (!near) {
      stat('stand_missed');
      continue;
    }
    const path = near.path;
    let placed = 0;
    // walk both ways from the nearest point, laying vehicles nose to tail along the edge
    for (const dir of [1, -1]) {
      let s = near.s + (dir === 1 ? 0 : -3.4);
      for (let tries = 0; tries < 40 && placed < st.count; tries++) {
        const kind = pick(r(), st.kinds);
        const len = (SIZES[kind] as [number, number])[0];
        const wid = (SIZES[kind] as [number, number])[1];
        const sc = s + dir * (len / 2);
        if (sc < 2 || sc > path.length - 2) break;
        const p = path.at(sc);
        if (path.turn(sc - 2, sc + 2) > 0.3) {
          s += dir * 1.5;
          continue;
        }
        const off = 0.55 + wid / 2;
        const fx = p.tx * dir;
        const fz = p.tz * dir;
        if (vehicle(kind, p.x + p.nx * off, p.z + p.nz * off, fx, fz, r(), 'stand', { road: 0.2 })) placed++;
        s += dir * (len + 0.5 + r() * 0.4);
      }
    }
    if (placed > 0) {
      stat('stands');
      // the stand's board on a pole, at its head
      const p = near.path.at(near.s);
      prop('stand_sign', p.x + p.nx * 0.35 - p.tx * 1.2, p.z + p.nz * 0.35 - p.tz * 1.2, -p.nx, -p.nz, 0.15, 0.15, r(), 'stand', { road: 0.1 });
    } else stat('stand_missed');
  }

  // ------------------------------------------------------------------ roadworks: a barricaded trench at a road edge
  for (const rw of inp.roadworks) {
    const r = rng(hashStr(`rw:${rw.id}`) ^ inp.seed);
    const near = runIndex.nearest(rw.x, rw.z, 60);
    if (!near) {
      stat('roadworks_missed');
      continue;
    }
    const path = near.path;
    const s0 = Math.max(3, Math.min(near.s - rw.length_m / 2, path.length - rw.length_m - 3));
    const s1 = Math.min(path.length - 3, s0 + rw.length_m);
    if (s1 - s0 < 8) {
      stat('roadworks_missed');
      continue;
    }
    const inner: XZ[] = [];
    const outer: XZ[] = [];
    for (let s = s0; s <= s1 + 1e-6; s += 1.0) {
      const p = path.at(s);
      inner.push([p.x + p.nx * 0.5, p.z + p.nz * 0.5]);
      outer.push([p.x + p.nx * 3.2, p.z + p.nz * 3.2]);
    }
    const ring = [...inner, ...outer.reverse()];
    plan.dirt.push(ring);
    // barricades round the dug strip, a heap of earth and pipes inside, a sign at each end
    const span = s1 - s0;
    for (let s = s0; s <= s1 + 1e-6; s += 1.6) {
      const p = path.at(s);
      plan.props.push({ k: 'barricade', x: p.x + p.nx * 0.35, z: p.z + p.nz * 0.35, yaw: Math.atan2(-p.nx, -p.nz), v: r(), by: 'roadworks' });
    }
    for (const s of [s0, s1]) {
      const p = path.at(s);
      for (let o = 0.9; o <= 3.0; o += 1.4) plan.props.push({ k: 'barricade', x: p.x + p.nx * o, z: p.z + p.nz * o, yaw: Math.atan2(-p.tx, -p.tz), v: r(), by: 'roadworks' });
    }
    const pm = path.at(s0 + span * 0.45);
    plan.props.push({ k: 'earth_heap', x: pm.x + pm.nx * 2.2, z: pm.z + pm.nz * 2.2, yaw: Math.atan2(-pm.tx, -pm.tz), v: r(), by: 'roadworks' });
    const pp = path.at(s0 + span * 0.75);
    plan.props.push({ k: 'pipes', x: pp.x + pp.nx * 2.0, z: pp.z + pp.nz * 2.0, yaw: Math.atan2(-pp.tx, -pp.tz), v: r(), by: 'roadworks' });
    const pt = path.at(s0 + span * 0.2);
    plan.props.push({ k: 'trench', x: pt.x + pt.nx * 1.6, z: pt.z + pt.nz * 1.6, yaw: Math.atan2(-pt.tx, -pt.tz), v: r(), by: 'roadworks' });
    const ps = path.at(s0 - 1.5);
    plan.props.push({ k: 'work_sign', x: ps.x + ps.nx * 0.6, z: ps.z + ps.nz * 0.6, yaw: Math.atan2(ps.tx, ps.tz), v: r(), by: 'roadworks' });
    take(ring.length ? samplesOfRing(ring) : []);
    stat('roadworks');
  }

  // ------------------------------------------------------------------ construction sites (OSM landuse=construction)
  for (const site of inp.osm.sites) {
    if (site.ring.length < 4) continue;
    const r = rng(hashStr(`site:${site.id}`) ^ inp.seed);
    plan.dirt.push(site.ring);
    const path = new Path(site.ring);
    // hoarding round it: corrugated sheet on the faces near a road, green mesh elsewhere; a site gate near a road
    let gateS = -1;
    let gateD = Infinity;
    for (let s = 0; s < path.length; s += 2) {
      const p = path.at(s);
      const d = field(roadDist, p.x, p.z);
      if (d < gateD) {
        gateD = d;
        gateS = s;
      }
    }
    let cur: XZ[] = [];
    let curK = '';
    let curS0 = 0;
    let curS1 = 0;
    const siteStyle = r();
    const flush = (): void => {
      // a piece ends at the gate when one of its ends is the gate's post
      const atGate = gateS >= 0 && (Math.abs(curS0 - gateS) < 3.8 || Math.abs(curS1 - gateS) < 3.8);
      if (cur.length >= 2 && (polyLength(cur) >= MIN_WALL_M || (atGate && polyLength(cur) >= 1))) {
        plan.walls.push({ k: curK, pts: cur, by: 'site', v: siteStyle, gate: atGate });
        take(cur);
        stat('site_fence_m', (cur.length - 1) * 0.5);
      }
      cur = [];
    };
    for (let s = 0; s <= path.length; s += 0.5) {
      const p = path.at(s);
      if (!cur.length) curS0 = s;
      curS1 = s;
      const k = clsAt(p.x, p.z);
      const c = cellOf(g, p.x, p.z);
      const gate = gateS >= 0 && Math.abs(s - gateS) < 3.2;
      const ok = !gate && (k === CL_OPEN || k === CL_GREEN) && c >= 0 && !occAt(p.x, p.z) && !nearFoot(p.x, p.z, 0.3);
      const kind = field(roadDist, p.x, p.z) < 12 ? 'site_sheet' : 'site_mesh';
      if (!ok || (cur.length && kind !== curK)) flush();
      if (ok) {
        curK = kind;
        cur.push([p.x, p.z]);
      }
    }
    flush();
    if (gateS >= 0) {
      const p = path.at(gateS);
      plan.props.push({ k: 'site_gate', x: p.x, z: p.z, yaw: Math.atan2(p.nx, p.nz), v: r(), by: 'site' });
    }
    // the site inside: sand, bricks, steel, a mixer, a hut, a pit
    const [cx, cz] = centroid(site.ring);
    let mnx = Infinity;
    let mxx = -Infinity;
    let mnz = Infinity;
    let mxz = -Infinity;
    for (const [x, z] of site.ring) {
      mnx = Math.min(mnx, x);
      mxx = Math.max(mxx, x);
      mnz = Math.min(mnz, z);
      mxz = Math.max(mxz, z);
    }
    const areaM2 = Math.abs(ringArea(site.ring));
    const want = Math.max(4, Math.min(16, Math.round(areaM2 / 350)));
    const kinds = ['sand_heap', 'bricks', 'rebar', 'mixer', 'site_hut', 'sand_heap', 'bricks', 'cement_bags', 'pit', 'rebar'];
    let got = 0;
    for (let t = 0; t < want * 6 && got < want; t++) {
      const x = t === 0 ? cx : mnx + r() * (mxx - mnx);
      const z = t === 0 ? cz : mnz + r() * (mxz - mnz);
      if (!inRing(x, z, site.ring)) continue;
      const k = kinds[got % kinds.length] as string;
      const a = r() * Math.PI * 2;
      const half = k === 'site_hut' ? [1.8, 1.4] : k === 'pit' ? [2.2, 1.6] : [1.3, 1.0];
      if (prop(k, x, z, Math.sin(a), Math.cos(a), half[0] as number, half[1] as number, r(), 'site', { green: true, road: 1.0 })) got++;
    }
    stat('sites');
  }

  // ------------------------------------------------------------------ petrol pumps (OSM amenity=fuel)
  for (const f of inp.osm.fuel) {
    const r = rng(hashStr(`fuel:${f.id}`) ^ inp.seed);
    const near = runIndex.nearest(f.x, f.z, 40);
    let ux = 1;
    let uz = 0;
    if (near) {
      const p = near.path.at(near.s);
      ux = p.tx;
      uz = p.tz;
    }
    // try the pin, then steps toward the road, for a canopy of 15 x 9 m on open ground
    let done = false;
    for (let step = 0; step < 8 && !done; step++) {
      let cx = f.x;
      let cz = f.z;
      if (near && step > 0) {
        const p = near.path.at(near.s);
        const t = step / 8;
        cx = f.x + (p.x + p.nx * 7 - f.x) * t;
        cz = f.z + (p.z + p.nz * 7 - f.z) * t;
      }
      const pts = samples(cx, cz, ux, uz, 7.5, 4.5, 1.0);
      let open = 0;
      for (const [x, z] of pts) if (clsAt(x, z) === CL_OPEN && !occAt(x, z)) open++;
      if (open < pts.length * 0.85) continue;
      // the four columns stand on open ground, clear of the footpath
      const cols = rectCorners(cx, cz, ux, uz, 5, 2.4);
      if (!cols.every(([x, z]) => clsAt(x, z) === CL_OPEN && field(roadDist, x, z) >= 1.5 && field(buildDist, x, z) >= 0.5)) continue;
      take(pts);
      plan.props.push({ k: 'fuel_canopy', x: cx, z: cz, yaw: Math.atan2(-uz, ux), v: r(), by: 'fuel' });
      plan.slabs.push(rectCorners(cx, cz, ux, uz, 11, 8));
      // the cashier's kiosk behind the canopy
      const nx = -uz;
      const nz = ux;
      const sideN = near ? (near.path.at(near.s).nx * nx + near.path.at(near.s).nz * nz > 0 ? 1 : -1) : 1;
      prop('fuel_kiosk', cx + nx * 8.2 * sideN, cz + nz * 8.2 * sideN, -nx * sideN, -nz * sideN, 2.2, 1.6, r(), 'fuel', { road: 0.5 });
      stat('fuel');
      done = true;
    }
    if (!done) stat('fuel_missed');
  }
}
