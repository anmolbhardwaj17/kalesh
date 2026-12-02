// The plot edge plan, pinned rows (P2-161): parked vehicles on a line the area study drew (a blueprint's parking
// pattern: the auto rank of a stand, a parallel row at a kerb, bike rows of 4 to 10, angled stalls), laid first so
// nothing else takes their ground. A row is data (harness/data/plot_edges.json `rows`): two ends, the kinds, how the
// vehicles face the line, how many at most and how many the study expects at least. Every vehicle goes through the
// same checks as the rest of the plan (open ground or, where the row says so, a paved walk; clear of every lane's
// edge, of the items placed before it and of the street lamp poles, which stand 1.3 m past a lamp road's edge every
// 30 m: a row at a kerb leaves a gap at a pole instead of keeping off the whole kerb). Seeded per row id. Pure.
import type { Wall, XZ } from './model.ts';
import { Path } from './edges.ts';
import { SIZES, hashStr, pick, rng } from './model.ts';
import type { Ctx } from './ctx.ts';

/** Street lamp poles (game/render/street_lamp_place.gd kerb_points): one every this many metres from half of it. */
const LAMP_SPACING = 30;
/** ... this far past the lane's edge (m), on both sides of a lane (the runtime drops the side with a lane on it). */
const LAMP_OUT = 1.3;
/** A parked body keeps this clear of a pole's foot (m). */
const LAMP_PAD = 0.4;
/** A vehicle that does not fit is tried again this much further along the row (m). */
const NUDGE = 0.4;

/** Where street lamp poles may stand: the candidate feet beside every lamp lane (a superset of what the game keeps). */
export function lampFeet(lanes: { pts: [number, number, number][]; half: number; lamp?: boolean }[]): XZ[] {
  const out: XZ[] = [];
  for (const l of lanes) {
    if (!l.lamp) continue;
    let next = LAMP_SPACING / 2;
    let walk = 0;
    for (let i = 1; i < l.pts.length; i++) {
      const a = l.pts[i - 1] as [number, number, number];
      const b = l.pts[i] as [number, number, number];
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const off = Math.max(l.half * 2, 2.5) / 2 + LAMP_OUT;
      while (next <= walk + len) {
        const f = (next - walk) / len;
        const x = a[0] + dx * f;
        const z = a[2] + dz * f;
        // both sides of the lane (left of a heading t is (t.z, -t.x) in x, z)
        out.push([x + (dz / len) * off, z - (dx / len) * off], [x - (dz / len) * off, z + (dx / len) * off]);
        next += LAMP_SPACING;
      }
      walk += len;
    }
  }
  return out;
}

/** A pinned wall line (P2-275, plot_edges.json `walls`): its kind, its points (world metres), a point on its inside
 * (the gates face it), the gates as metres along it and the finish draw. */
export interface PinnedWall {
  id: string;
  kind: string;
  pts: XZ[];
  inside: XZ | null;
  gates_m?: number[];
  /** The gate prop at each gate (plot_kit.gd); null leaves the opening between the railing's own piers. */
  gate_kind?: string | null;
  v?: number;
}

/** Half the width a gate leaves open in a pinned wall (m), as the compound walls' gates. */
const GATE_HALF_M = 2.6;

/**
 * The pinned wall lines, laid before anything else: each piece between its gates, the gates with their kept ways, the
 * ground under them taken. Pure (through the context).
 */
export function placePinnedWalls(c: Ctx): void {
  const { inp, plan, stat, take, gate, samples } = c;
  const walls = (inp as { walls?: PinnedWall[] }).walls ?? [];
  for (const w of walls) {
    if (w.pts.length < 2) continue;
    const path = new Path(w.pts);
    const gates = (w.gates_m ?? []).filter((g) => g > GATE_HALF_M && g < path.length - GATE_HALF_M).sort((a, b) => a - b);
    const v = w.v ?? 0.5;
    const cuts = [0, ...gates.flatMap((g) => [g - GATE_HALF_M, g + GATE_HALF_M]), path.length];
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const s0 = cuts[k] as number;
      const s1 = cuts[k + 1] as number;
      if (s1 - s0 < 1) continue;
      const pts: XZ[] = [];
      for (let s = s0; s < s1; s += 2) pts.push([path.at(s).x, path.at(s).z]);
      pts.push([path.at(s1).x, path.at(s1).z]);
      const piece: Wall = { k: w.kind, pts, by: 'pinned', v, gate: gates.length > 0 };
      plan.walls.push(piece);
      for (let s = s0; s <= s1; s += 0.5) {
        const p = path.at(s);
        take(samples(p.x, p.z, p.tx, p.tz, 0.4, 0.4, 0.4, 0));
      }
      stat(`pinned_wall_m`, s1 - s0);
    }
    for (const g of gates) {
      const p = path.at(g);
      // the gate faces the inside point
      const flip = w.inside && (w.inside[0] - p.x) * p.nx + (w.inside[1] - p.z) * p.nz < 0;
      const q = flip ? { ...p, nx: -p.nx, nz: -p.nz } : p;
      const kind = w.gate_kind === undefined ? (w.kind === 'fort_fence' ? 'gate_light' : 'gate') : w.gate_kind;
      if (kind) gate(kind, q, v, 'pinned');
      else {
        // an open way: the same ground kept free on both sides as a gate keeps
        take(samples(q.x + q.nx * 3, q.z + q.nz * 3, q.nx, q.nz, 3.0, 1.6, 0.4, 0));
        take(samples(q.x - q.nx * 2, q.z - q.nz * 2, q.nx, q.nz, 2.0, 1.6, 0.4, 0));
      }
      stat('pinned_gates');
    }
  }
}

export function placeRows(c: Ctx): void {
  const { inp, plan, stat, vehicle } = c;
  const rows = inp.rows ?? [];
  if (!rows.length) return;
  const feet = lampFeet(inp.lanes);
  const buckets = new Map<string, XZ[]>();
  for (const f of feet) {
    const k = `${Math.floor(f[0] / 10)},${Math.floor(f[1] / 10)}`;
    let l = buckets.get(k);
    if (!l) buckets.set(k, (l = []));
    l.push(f);
  }
  /** True when a pole's foot lies in the footprint (centre, front, half sizes) padded by LAMP_PAD. */
  const onPole = (cx: number, cz: number, fx: number, fz: number, hu: number, hv: number): boolean => {
    const r = Math.hypot(hu, hv) + LAMP_PAD;
    for (let i = Math.floor((cx - r) / 10); i <= Math.floor((cx + r) / 10); i++) {
      for (let j = Math.floor((cz - r) / 10); j <= Math.floor((cz + r) / 10); j++) {
        for (const [x, z] of buckets.get(`${i},${j}`) ?? []) {
          const dx = x - cx;
          const dz = z - cz;
          if (Math.abs(dx * fx + dz * fz) <= hu + LAMP_PAD && Math.abs(-dx * fz + dz * fx) <= hv + LAMP_PAD) return true;
        }
      }
    }
    return false;
  };
  for (const row of rows) {
    const r = rng(hashStr(`row:${row.id}`) ^ inp.seed);
    const L = Math.hypot(row.b[0] - row.a[0], row.b[1] - row.a[1]);
    if (L < 0.5) continue;
    const tx = (row.b[0] - row.a[0]) / L;
    const tz = (row.b[1] - row.a[1]) / L;
    // the vehicles' front against the line: along it, square to it (toward its left), or turned by an angle
    const ang = row.face === 'along' ? 0 : row.face === 'across' ? Math.PI / 2 : (Number(row.face) * Math.PI) / 180;
    const fx0 = tx * Math.cos(ang) + tz * Math.sin(ang);
    const fz0 = tz * Math.cos(ang) - tx * Math.sin(ang);
    const gap = row.gap ?? (row.face === 'along' ? [0.6, 1.0] : [0.22, 0.34]);
    let placed = 0;
    let s = 0;
    for (let guard = 0; guard < 400 && placed < row.count; guard++) {
      const kind = pick(r(), row.kinds);
      const size = SIZES[kind];
      if (!size) throw new Error(`plot_edges.json rows ${row.id}: no vehicle kind ${kind}`);
      const [len, wid] = size;
      // the room one vehicle takes along the line: its length nose to tail, its width side by side, and for an
      // angled stall the width across its slant
      const sin = Math.abs(Math.sin(ang));
      const cos = Math.abs(Math.cos(ang));
      const room = Math.min(cos > 1e-3 ? len / cos : Infinity, sin > 1e-3 ? wid / sin : Infinity);
      if (s + room > L + 1e-6) break;
      const flip = r() < (row.flip ?? 0) ? -1 : 1;
      // a little out of line and a little askew, as people park
      const side = (r() - 0.5) * (row.face === 'along' ? 0.16 : 0.3);
      const tilt = (r() - 0.5) * (row.face === 'along' ? 0.05 : 0.14);
      const fx = (fx0 * Math.cos(tilt) - fz0 * Math.sin(tilt)) * flip;
      const fz = (fz0 * Math.cos(tilt) + fx0 * Math.sin(tilt)) * flip;
      const v = r();
      const g = gap[0] + r() * (gap[1] - gap[0]);
      const at = s + room / 2;
      // across the row a vehicle is pushed along its own front (in and out of the row), along it sideways
      const ox = row.face === 'along' ? -tz * side : fx0 * side;
      const oz = row.face === 'along' ? tx * side : fz0 * side;
      const cx = row.a[0] + tx * at + ox;
      const cz = row.a[1] + tz * at + oz;
      if (onPole(cx, cz, fx, fz, len / 2, wid / 2)) {
        stat('row_pole_gap');
        s += NUDGE;
        continue;
      }
      if (vehicle(kind, cx, cz, fx, fz, v, 'row', row.on === 'walk' ? { walk: true } : row.on === 'bay' ? { bay: true } : {}, true, row.queue ? row.id : undefined)) {
        placed++;
        s += room + g;
      } else s += NUDGE;
    }
    stat('rows');
    stat(`row_${row.id}`, placed);
    if (placed < (row.min ?? 1)) {
      stat('row_short');
      plan.stats[`row_short_${row.id}`] = placed;
    }
  }
}
