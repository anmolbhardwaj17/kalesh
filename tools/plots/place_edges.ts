// The plot edge plan (P2-038), the road edges: parking rows along them (pinned lots and the areas' kerb parking) with
// a booth per lot, compound walls with gates and guard huts, lawn edges (railings, chain bollards, hedges). Pure.
import { CL_GREEN, CL_OPEN, cellOf } from './raster.ts';
import { Path } from './edges.ts';
import type { Wall, XZ } from './model.ts';
import { AISLE_W, KERB_GAP, MIN_WALL_M, SIZES, STALL_D, STALL_W, carMix, hashStr, pick, rectCorners, rng, ruleOf } from './model.ts';
import { polyLength } from './check.ts';
import type { Ctx } from './ctx.ts';

/** The entry and exit gaps of a deep car park band: this wide (m), one every DRIVE_EVERY_M along the road edge. */
/** Wall kinds that are an iron railing on a painted plinth (plot_kit.gd _plinth_railing, P2-275). */
const PLINTH_RAILINGS: ReadonlySet<string> = new Set(['fort_fence', 'temple_railing']);
const DRIVE_GAP_M = 7.5;
const DRIVE_EVERY_M = 45;
/** A kerbed island with a tree takes every this many stall places of the deeper rows. */
const ISLAND_EVERY = 9;

function fposmod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

export function placeEdges(c: Ctx): void {
  const { inp, g, cls, roadDist, buildDist, plan, occAt, stat, field, samples, fits, take, addLot, nearFoot, vehicle, prop, gate, gateWay, stallLines, roadRuns, runIndex } = c;
  // ------------------------------------------------------------------ parking rows along the road edges
  for (const run of roadRuns) {
    const path = new Path(run.pts);
    if (path.length < 10) continue;
    const r = rng(hashStr(`run:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    // per row: was the stall before this one placed (for the shared separator line)
    const prevOk: boolean[] = [];
    // a deep band (two rows or more) is a car park off the carriageway: a low kerb along the road edge keeps it apart,
    // broken by an entry and exit gap of DRIVE_GAP_M every DRIVE_EVERY_M (owner 2026-11-15); row 0 leaves the gap free
    const kerb: XZ[][] = [];
    let kcur: XZ[] = [];
    const kflush = (): void => {
      if (kcur.length >= 2) kerb.push(kcur);
      kcur = [];
    };
    const phase = r() * DRIVE_EVERY_M;
    let island = 0;
    let aisleStart = -Infinity;
    let aisleLast = false;
    for (let s = 4 + STALL_W / 2; s <= path.length - 4 - STALL_W / 2; s += STALL_W) {
      const p = path.at(s);
      // pinned lots first, then the area's kerb parking
      const lot = inp.lots.find((l) => Math.hypot(l.x - p.x, l.z - p.z) <= l.r);
      const area = inp.areaAt(p.x, p.z);
      const rule = ruleOf(inp.rules, area);
      const kp = rule.kerb_parking;
      // on a back face ring (the Middle Circle) one row along each kerb: the real parking there is a lane along the kerb
      const back = (inp.backFaces ?? []).some((b) => {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        return d >= b.r0 && d <= b.r1;
      });
      const rows = lot ? lot.rows : kp ? (back ? Math.min(kp.rows, 1) : kp.rows) : 0;
      if (rows <= 0) {
        prevOk.length = 0;
        kflush();
        aisleLast = false;
        continue;
      }
      if (path.turn(s - 3.5, s + 3.5) > 0.3) {
        prevOk.length = 0;
        kflush();
        aisleLast = false;
        continue;
      }
      const deep = rows >= 2;
      // every stretch of aisle starts with a driveway to the road (and gets one every DRIVE_EVERY_M), so no aisle is an
      // island whose cars cannot drive out (they were taken away and left the band half empty, verifier 2026-11-15)
      let aisleOk = false;
      if (deep) {
        const ac = KERB_GAP + STALL_D + AISLE_W / 2;
        aisleOk = fits(samples(p.x + p.nx * ac, p.z + p.nz * ac, p.nx, p.nz, AISLE_W / 2 - 0.2, STALL_W / 2 - 0.1, 0.8), { build: 0.5 });
      }
      if (aisleOk && !aisleLast) aisleStart = s;
      aisleLast = aisleOk;
      const gap = deep && (fposmod(s - phase, DRIVE_EVERY_M) < DRIVE_GAP_M || (aisleOk && s - aisleStart < DRIVE_GAP_M));
      const fill = lot ? lot.fill : (kp?.fill ?? 0);
      const mix = kp?.kinds && !lot ? kp.kinds : carMix(rule.mix);
      // offsets from the edge: row 0 at the kerb, then aisle, then rows back to back, aisle, row
      let off = KERB_GAP;
      for (let row = 0; row < rows; row++) {
        if (row === 1 || row === 3) {
          // an aisle before rows 1 and 3: it must be open ground too
          const ac = off + AISLE_W / 2;
          const apts = samples(p.x + p.nx * ac, p.z + p.nz * ac, p.nx, p.nz, AISLE_W / 2 - 0.2, STALL_W / 2 - 0.1, 0.8);
          if (!fits(apts, { build: 0.5 })) break;
          plan.lotQuads.push(rectCorners(p.x + p.nx * ac, p.z + p.nz * ac, p.nx, p.nz, AISLE_W / 2, STALL_W / 2 + 0.02));
          addLot({ x: p.x + p.nx * ac, z: p.z + p.nz * ac, fx: p.nx, fz: p.nz, hu: AISLE_W / 2, hv: STALL_W / 2 });
          off += AISLE_W;
        }
        const c = off + STALL_D / 2;
        const cx = p.x + p.nx * c;
        const cz = p.z + p.nz * c;
        const pts = samples(cx, cz, p.nx, p.nz, STALL_D / 2 - 0.1, STALL_W / 2 - 0.05, 0.6);
        if (row === 0 && gap) {
          // the driveway through row 0 to the aisle: asphalt, no stall
          if (!fits(pts, { road: 0.15, build: 0.6 })) break;
          plan.lotQuads.push(rectCorners(cx, cz, p.nx, p.nz, STALL_D / 2, STALL_W / 2 + 0.02));
          addLot({ x: cx, z: cz, fx: p.nx, fz: p.nz, hu: STALL_D / 2, hv: STALL_W / 2 });
          prevOk[row] = false;
          off += STALL_D;
          continue;
        }
        if (row >= 1 && ++island % ISLAND_EVERY === 0) {
          // a kerbed island with a tree in place of a stall now and then
          if (prop('island', cx, cz, p.nx, p.nz, STALL_D / 2 - 0.2, STALL_W / 2 - 0.15, r(), lot ? 'lot' : 'kerb', { build: 0.6 })) {
            prevOk[row] = false;
            off += STALL_D;
            continue;
          }
        }
        if (!fits(pts, { road: row === 0 ? 0.15 : 0.5, build: 0.6 })) {
          prevOk[row] = false;
          break;
        }
        plan.lotQuads.push(rectCorners(cx, cz, p.nx, p.nz, STALL_D / 2, STALL_W / 2 + 0.02));
        addLot({ x: cx, z: cz, fx: p.nx, fz: p.nz, hu: STALL_D / 2, hv: STALL_W / 2 });
        stallLines(cx, cz, p.nx, p.nz, p.tx, p.tz, prevOk[row] === true);
        prevOk[row] = true;
        stat(lot ? 'lot_stalls' : 'kerb_stalls');
        if (r() < fill) {
          // three scooters share a stall now and then
          if (r() < 0.06) {
            for (let q = -1; q <= 1; q++) vehicle(r() < 0.5 ? 'scooter' : 'moto', cx + p.tx * q * 0.78, cz + p.tz * q * 0.78, p.nx, p.nz, r(), lot ? 'lot' : 'kerb', {});
          } else {
            const kind = pick(r(), mix);
            // nose in to the kerb on row 0 mostly; the deeper rows face their aisle
            const nose = row === 0 ? (r() < 0.7 ? -1 : 1) : row === 1 || row === 3 ? (r() < 0.8 ? -1 : 1) : r() < 0.8 ? 1 : -1;
            const j = (r() - 0.5) * 0.25;
            // in and out of the stall a little, never past its ends
            const play = Math.max(0, (STALL_D - (SIZES[kind] as [number, number])[0]) / 2 - 0.05);
            const dd = (r() - 0.5) * 2 * play;
            const v = r();
            const by = lot ? 'lot' : 'kerb';
            // a car whose corner would touch the kerb or come near a lane tries again pushed to the back of its stall,
            // then as a smaller car (a full band reads right; an empty marked stall reads as a hole)
            // (row 0 may stand up to 0.6 m deeper than its stall: the road edge is only known to the 1 m raster, and
            // the aisle or the open ground behind has room; the footprint checks still hold)
            const tries: [string, number][] = [[kind, dd], [kind, play]];
            if (row === 0) tries.push([kind, play + 0.3], [kind, play + 0.6]);
            for (const k2 of ['hatch', 'van']) if (k2 !== kind) tries.push([k2, Math.max(0, (STALL_D - (SIZES[k2] as [number, number])[0]) / 2 - 0.05)]);
            for (const [k2, d2] of tries) {
              if (vehicle(k2, cx + p.tx * j + p.nx * d2, cz + p.tz * j + p.nz * d2, p.nx * nose, p.nz * nose, v, by, {})) break;
            }
          }
        }
        take(pts);
        off += STALL_D;
      }
      // the low kerb of a deep band runs only along its stalls: a kerb with no car park behind it (where row 0 did not
      // fit) stood alone on the paving
      if (deep && !gap && prevOk[0] === true) {
        for (const ds of [-STALL_W / 2, 0]) {
          const q = path.at(s + ds);
          kcur.push([q.x + q.nx * 0.14, q.z + q.nz * 0.14]);
        }
      } else kflush();
    }
    kflush();
    for (const k of kerb) {
      const len = polyLength(k);
      if (len < MIN_WALL_M) continue;
      plan.walls.push({ k: 'band_kerb', pts: k, by: 'kerb', v: 0, gate: true });
      take(k);
      stat('band_kerb_m', len);
    }
  }
  // a booth at each pinned lot that got stalls: on the kerb edge of its first row
  for (const lot of inp.lots) {
    const near = runIndex.nearest(lot.x, lot.z, lot.r);
    if (!near) continue;
    const r = rng(hashStr(`booth:${lot.id}`) ^ inp.seed);
    for (let k = 0; k < 30; k++) {
      const s = near.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.5;
      const p = near.path.at(s);
      if (prop('booth', p.x + p.nx * 1.0, p.z + p.nz * 1.0, -p.nx, -p.nz, 0.75, 0.75, r(), 'lot', { road: 0.2 })) break;
    }
  }

  // ------------------------------------------------------------------ compound walls with gates and guard huts
  // One continuous wall per street side of a plot frontage: short soft breaks (a building corner coming near, a lane
  // that is not there) are bridged, hard ones (a parked row, a footpath, a turn at a lane mouth) end the wall. Gates
  // stand where a way into the compound is free (shifted up to 12 m to find one), their piers end the pieces; a piece
  // under MIN_WALL_M that does not end at a gate is left out. Every piece of one street side shares its finish.
  for (const run of roadRuns) {
    const path = new Path(run.pts);
    if (path.length < 12) continue;
    const r = rng(hashStr(`wall:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    const style = r();
    const off = run.kind === 'walk' ? 0.35 : 1.8;
    let cur: XZ[] = [];
    let soft: XZ[] = [];
    let curArea: string | null = null;
    const flush = (): void => {
      soft = [];
      if (cur.length >= 2 && polyLength(cur) >= MIN_WALL_M) {
        const rule = ruleOf(inp.rules, curArea);
        const kind = rule.wall ?? 'compound';
        const wp = new Path(cur);
        // gates: about one every 45 to 90 m, at least one on a wall of 25 m or more, each where the way in is free
        const gates: number[] = [];
        if (wp.length >= 25) {
          let s = 8 + r() * Math.min(22, wp.length / 3);
          while (s < wp.length - 4) {
            let best = -1;
            for (let k = 0; k <= 24 && best < 0; k++) {
              const t = s + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
              if (t < 3.5 || t > wp.length - 3.5 || gates.some((q) => Math.abs(q - t) < 12)) continue;
              if (gateWay(wp.at(t))) best = t;
            }
            if (best >= 0) gates.push(best);
            s = Math.max(s, best) + 45 + r() * 45;
          }
          if (!gates.length) stat('compound_walls_without_way_in');
        }
        let piece: XZ[] = [];
        let pieceAtGate = false;
        const emit = (endsAtGate: boolean): void => {
          const len = polyLength(piece);
          if (piece.length >= 2 && (len >= MIN_WALL_M || ((pieceAtGate || endsAtGate) && len >= 1))) {
            plan.walls.push({ k: kind, pts: piece, by: 'compound', v: style, gate: pieceAtGate || endsAtGate });
            take(piece);
            stat('compound_wall_m', len);
          } else if (piece.length >= 2) stat('compound_wall_stubs_dropped');
          piece = [];
        };
        let inGate = false;
        for (let i = 0; i < cur.length; i++) {
          const s = i * 0.5;
          const g2 = gates.some((gs) => Math.abs(s - gs) < 2.6);
          if (g2 && !inGate) emit(true);
          if (!g2) {
            if (inGate) pieceAtGate = true;
            piece.push(cur[i] as XZ);
          }
          if (!g2 && inGate) inGate = false;
          if (g2) {
            inGate = true;
            pieceAtGate = false;
          }
        }
        emit(false);
        for (const gs of gates) {
          const p = wp.at(gs);
          gate(kind === 'railing' || kind === 'fort_fence' ? 'gate_light' : 'gate', p, style, 'compound');
          stat('compound_gates');
          // an open ground or a temple court has no guard hut at its gate (P2-275)
          if (!PLINTH_RAILINGS.has(kind) && r() < 0.5) {
            const side = r() < 0.5 ? 1 : -1;
            prop('guard_hut', p.x + p.nx * 2.3 + p.tx * side * 4.2, p.z + p.nz * 2.3 + p.tz * side * 4.2, -p.nx, -p.nz, 0.9, 0.9, r(), 'compound', { green: true });
          }
        }
        // cars parked inside the compound along the wall, nose to it, now and then (clear of the gates' ways)
        for (let s = 3; s < wp.length - 3; s += STALL_W + 0.2) {
          // the Lal Qila ground is open earth: no cars along its fence (P2-275)
          if (kind === 'fort_fence' || gates.some((gs) => Math.abs(s - gs) < 5) || r() > 0.25) continue;
          const p = wp.at(s);
          const c = 0.75 + STALL_D / 2;
          vehicle(pick(r(), carMix(rule.mix)), p.x + p.nx * c, p.z + p.nz * c, -p.nx, -p.nz, r(), 'compound', { build: 1.0 });
        }
      }
      cur = [];
    };
    for (let s = 1.5; s <= path.length - 1.5; s += 0.5) {
      const p = path.at(s);
      const area = inp.areaAt(p.x, p.z);
      const rule = ruleOf(inp.rules, area);
      const x = p.x + p.nx * off;
      const z = p.z + p.nz * off;
      const c = cellOf(g, x, z);
      // hard: the ground must be open and free, the street side walled by its area, no sharp turn (a lane mouth)
      let hard = c >= 0 && rule.frontage !== 'open' && path.turn(s - 1.5, s + 1.5) < 0.5;
      if (hard) {
        const k = cls[c] as number;
        hard = (k === CL_OPEN || k === CL_GREEN) && !occAt(x, z) && !nearFoot(x, z, 0.3);
      }
      // soft: a plot behind, deep enough for a compound
      let ok = hard;
      if (ok) {
        const bd = field(buildDist, x, z);
        ok = bd >= (rule.frontage === 'auto' ? 8 : 3) && field(roadDist, x + p.nx * 4, z + p.nz * 4) >= 2.5;
      }
      if (ok && cur.length && area !== curArea) flush();
      if (ok) {
        if (!cur.length) curArea = area;
        // a soft break of 3 m or less is bridged: the wall runs on
        if (soft.length) cur.push(...soft);
        soft = [];
        cur.push([x, z]);
      } else if (hard && cur.length && soft.length < 6) soft.push([x, z]);
      else if (cur.length) flush();
    }
    flush();
  }

  // an iron railing on a plinth runs on across the short breaks between the road runs it was built along (P2-275: the
  // Lal Qila fence stood in 5 m panels with 2 m gaps where the real one is one long fence; a gate's 5.2 m stays open)
  joinRailings(plan.walls);

  // ------------------------------------------------------------------ lawn edges: railings, chain bollards, hedges
  for (const run of inp.greenRuns) {
    if (run.kind !== 'walk' && run.kind !== 'road') continue;
    const path = new Path(run.pts);
    if (path.length < 8) continue;
    const r = rng(hashStr(`green:${run.pts[0]?.[0]},${run.pts[0]?.[1]}`) ^ inp.seed);
    let cur: XZ[] = [];
    let curK = '';
    let gapAt = 20 + r() * 25;
    const style = r();
    const flush = (): void => {
      if (cur.length >= 2 && polyLength(cur) >= MIN_WALL_M) {
        plan.walls.push({ k: curK, pts: cur, by: 'green_edge', v: style });
        take(cur);
        stat(`edge_${curK}_m`, (cur.length - 1) * 0.5);
      }
      cur = [];
    };
    for (let s = 1.0; s <= path.length - 1.0; s += 0.5) {
      const p = path.at(s);
      const rule = ruleOf(inp.rules, inp.areaAt(p.x, p.z));
      const kind = rule.green_edge ?? 'none';
      const off = kind === 'hedge' ? 0.55 : 0.3;
      const x = p.x + p.nx * off;
      const z = p.z + p.nz * off;
      const c = cellOf(g, x, z);
      let ok = kind !== 'none' && c >= 0 && (cls[c] as number) === CL_GREEN && !occAt(x, z) && !nearFoot(x, z, 0.3);
      // an opening into the lawn now and then
      if (s >= gapAt) {
        if (s < gapAt + 2.5) ok = false;
        else gapAt = s + 35 + r() * 30;
      }
      if (ok && cur.length && kind !== curK) flush();
      if (ok) {
        curK = kind;
        cur.push([x, z]);
      } else flush();
    }
    flush();
  }
}

/** Pieces of a plinth railing whose ends lie this near each other are one fence (m). */
const RAILING_JOIN_M = 3.2;

/**
 * Joins the pieces of a plinth railing kind whose ends lie within RAILING_JOIN_M of each other and run on in about the
 * same direction, in place (a gate leaves 5.2 m open, so it is never closed). Pure.
 */
export function joinRailings(walls: Wall[]): void {
  const pick = (): [number, number, boolean, boolean] | null => {
    for (let i = 0; i < walls.length; i++) {
      const a = walls[i] as Wall;
      if (!PLINTH_RAILINGS.has(a.k) || a.pts.length < 2) continue;
      for (let j = 0; j < walls.length; j++) {
        const b = walls[j] as Wall;
        if (i === j || b.k !== a.k || b.pts.length < 2) continue;
        for (const ae of [false, true]) {
          for (const bs of [true, false]) {
            const p = (ae ? a.pts[a.pts.length - 1] : a.pts[0]) as XZ;
            const q = (bs ? b.pts[0] : b.pts[b.pts.length - 1]) as XZ;
            const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
            if (d > RAILING_JOIN_M || d < 1e-6) continue;
            // the direction each piece runs at that end, toward the gap: both must point along the gap
            const pa = (ae ? a.pts[a.pts.length - 2] : a.pts[1]) as XZ;
            const qb = (bs ? b.pts[1] : b.pts[b.pts.length - 2]) as XZ;
            const ux = (p[0] - pa[0]) / (Math.hypot(p[0] - pa[0], p[1] - pa[1]) || 1);
            const uz = (p[1] - pa[1]) / (Math.hypot(p[0] - pa[0], p[1] - pa[1]) || 1);
            const vx = (qb[0] - q[0]) / (Math.hypot(qb[0] - q[0], qb[1] - q[1]) || 1);
            const vz = (qb[1] - q[1]) / (Math.hypot(qb[0] - q[0], qb[1] - q[1]) || 1);
            const gx = (q[0] - p[0]) / d;
            const gz = (q[1] - p[1]) / d;
            if (ux * gx + uz * gz > 0.9 && vx * gx + vz * gz > 0.9) return [i, j, ae, bs];
          }
        }
      }
    }
    return null;
  };
  for (let m = pick(); m; m = pick()) {
    const [i, j, ae, bs] = m;
    const a = walls[i] as Wall;
    const b = walls[j] as Wall;
    const ap = ae ? a.pts : a.pts.slice().reverse();
    const bp = bs ? b.pts : b.pts.slice().reverse();
    a.pts = [...ap, ...bp];
    walls.splice(j, 1);
  }
}
