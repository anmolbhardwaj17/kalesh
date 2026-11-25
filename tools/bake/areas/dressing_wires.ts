// Electric poles and the overhead cables strung between them (P2-353; blueprint chandni_chowk_main.json plots M1 to M6:
// "dense bundles along the fronts at 5 to 7 m on poles every 30 to 35 m, drops into every shop"; Street View 02, 03 and
// 05 of Netaji Subhash Marg, October 2025: poles at the market kerb, long spans along the fronts, lines across the
// road). Per ring of dressing.json `wires`: poles on the footpath line at the kerb, one every `pitch` metres (a refused
// place slides along its edge), each facing the road; between two neighbouring poles of one kerb a bay of the cable kind
// per run (height and face on the pole), stretched along its chord with the sag kept vertical (the bay's own sag,
// scaled); from some poles a drop to the facade behind them; and from a ring with `cross` a few poles across the road,
// each the end of one span from a pole of the other ring. Every span is checked against the bay's own hanging depth
// (`bayDepth`, from game/world/props/kinds/kit_cables.gd): its lowest point keeps `clear` metres over every lane and
// LOW_M over any ground, it never passes over a building or within `lampM` of a street lamp pole, and it ends on a pole
// or in a wall (WORLD_LOGIC 2: wires never end in the air). Pure.
import type { DressData, Edge, FitFn, Placement, Try, XZ } from './dressing.ts';
import { Line, hashStr, rng, yawOf } from './dressing.ts';

/** A cable run on its poles: height of the clamp (m over the pole's foot), its face (pole local z: negative the road
 * side) and whether the bay hangs end for end (its coil and loop at the other pole). */
export interface WireRun {
  y: number;
  z: number;
  flip?: boolean;
}

/** One ring's poles and cables (dressing.json `wires.<ring>`). */
export interface WireSpec {
  pole: string;
  cable: string;
  /** The cable kind's bay (BAY_M) and the height of its ends over its module floor (TOP), metres. */
  bay: number;
  top: number;
  /** Edges the poles stand on and metres in from the edge. */
  edges: string[];
  out: number;
  /** Metres between two poles along an edge (drawn in range); a ring without it lays poles only for its `cross` spans. */
  pitch?: [number, number];
  /** Metres a refused pole may move along its edge. */
  slide: number;
  /** Edges shorter than this get no pole (a lane's short return, a kerb nose). */
  minEdge?: number;
  runs?: WireRun[];
  /** A pole-to-pole chord's length range (m) and the bay's vertical scale drawn in `sag`. */
  span: [number, number];
  sag: [number, number];
  /** Every `every`-th pole drops a bay to the facade behind it: from its clamp at `y` on face `z` to the wall at `at` m
   * over the ground there (raised a step of 0.5 m at a time while the bay is too low, up to `roof` m under the
   * building's top: a long drop crosses a service lane over its clear height), a chord `reach` long, scaled by `sag`. */
  drops?: { every: number; y: number; z: number; at: number; roof: number; reach: [number, number]; sag: [number, number] };
  /** Lines across the road: `count` poles of this ring at least `apart` m apart, each the end of one span from a pole
   * of ring `from`, its chord within `angle` degrees of square to the street and `span` long, at `y` on both poles. */
  cross?: { from: string; count: number; apart: number; y: number; span: [number, number]; sag: [number, number]; angle: number };
  /** Least clear height (m) of a bay's lowest point over a lane. */
  clear: number;
  /** Least distance (m) of a chord from a street lamp pole, and of a pole from one (a pole never stands beside a lamp). */
  lampM: number;
  lampGap: number;
}

/** Least clear height of a bay over any ground (m): a tarp stall is 2.5 m. */
export const LOW_M = 3.0;

/** The cable bay's hanging depth under its chord at t (0 at its local -X end, 1 at +X), in its own metres (scale 1):
 * the deepest line's sag (the slack phone line, 1.05 m), the spare loop under bundle 1 between t 0.78 and 0.9 (1.1 m
 * under its bundle) and the coil under bundle 0 at t 0.11 (0.46 m under it). Mirrors kit_cables.gd LINES, BUNDLES,
 * _loop and _coil (tools/plots/wires.test.ts reads the kind's numbers). */
export function bayDepth(t: number): number {
  const bow = (s: number): number => s * 4 * t * (1 - t);
  let d = bow(1.05);
  if (t >= 0.78 && t <= 0.9) d = Math.max(d, bow(0.78) + 1.1 * Math.pow(Math.sin((Math.PI * (t - 0.78)) / 0.12), 0.8) + 0.01);
  if (t >= 0.08 && t <= 0.14) d = Math.max(d, bow(0.62) + 0.46);
  return d;
}

/** What the wires ask of the plot pass: the ground rules and the world around them. */
export interface WireWorld {
  fit: FitFn;
  /** Ground (walk top) height at a point (NaN unknown). */
  groundY: (x: number, z: number) => number;
  /** Is the point in a lane (a running lane, at height y)? */
  inLane: (x: number, z: number, y: number) => boolean;
  /** Metres to the nearest building there. */
  buildDist: (x: number, z: number) => number;
  /** The building's top at a point (world m, NaN off the buildings or unknown). */
  roofY?: (x: number, z: number) => number;
  /** Street lamp pole feet. */
  lamps: XZ[];
}

/** A pole laid: where, its front (unit, to the road), its foot height and its ring. */
export interface Pole {
  x: number;
  z: number;
  y: number;
  fx: number;
  fz: number;
  area: string;
  edge: string;
}

/** A clamp point on a pole: `h` over its foot on face `zl` (pole local z; its local +Z is the back, away from its front). */
export function attach(p: Pole, h: number, zl: number): [number, number, number] {
  return [p.x - p.fx * zl, p.y + h, p.z - p.fz * zl];
}

/** The ground under n + 1 points of a chord from (x0, z0) to (x1, z1): where the walk tops do not reach (a carriageway)
 * the nearest known ground along the chord on either side, interpolated (a road lies between its kerbs). */
export function groundAlong(world: WireWorld, x0: number, z0: number, x1: number, z1: number, n: number): number[] {
  const g = Array.from({ length: n + 1 }, (_, k) => world.groundY(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n));
  const known = g.map((v, k) => (Number.isFinite(v) ? k : -1)).filter((k) => k >= 0);
  if (!known.length) return g;
  return g.map((v, k) => {
    if (Number.isFinite(v)) return v;
    const lo = known.filter((q) => q < k).pop();
    const hi = known.find((q) => q > k);
    if (lo === undefined) return g[hi as number] as number;
    if (hi === undefined) return g[lo] as number;
    return (g[lo] as number) + (((g[hi] as number) - (g[lo] as number)) * (k - lo)) / (hi - lo);
  });
}

/** The bay hung from a to b (world points; its local -X end at a): the placement with its span [chord x, y, z over the
 * bay, vertical scale] (the game's basis x column and y scale, dressing.gd), or the reason it may not hang. */
export function hang(spec: WireSpec, a: [number, number, number], b: [number, number, number], sy: number, area: string, world: WireWorld, wallAtA = false): Placement | string {
  const cx = b[0] - a[0];
  const cy = b[1] - a[1];
  const cz = b[2] - a[2];
  const len = Math.hypot(cx, cz);
  if (len < 1) return 'short';
  // its lowest line over the lanes and the ground, never over a building (a wall end: its first metre meets the wall)
  const lampD = (x: number, z: number): number => world.lamps.reduce((m, l) => Math.min(m, Math.hypot(l[0] - x, l[1] - z)), Infinity);
  const ground = groundAlong(world, a[0], a[2], b[0], b[2], 40);
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const x = a[0] + cx * t;
    const z = a[2] + cz * t;
    const low = a[1] + cy * t - sy * bayDepth(t);
    const g = ground[k] as number;
    if (Number.isFinite(g)) {
      if (world.inLane(x, z, g) && low - g < spec.clear) return 'clear';
      if (low - g < LOW_M) return 'low';
    }
    const wallEnd = wallAtA && t * len < 1.0;
    if (!wallEnd && t > 0.02 && t < 0.98 && world.buildDist(x, z) < 0.6) return 'building';
    if (lampD(x, z) < spec.lampM) return 'lamp';
  }
  return {
    k: spec.cable,
    x: (a[0] + b[0]) / 2,
    z: (a[2] + b[2]) / 2,
    y: (a[1] + b[1]) / 2 - spec.top * sy,
    yaw: Math.atan2(-cz, cx),
    s: 1,
    area,
    cls: 'poles_and_wires',
    edge: 'wire:span',
    f: true,
    span: [cx / spec.bay, cy / spec.bay, cz / spec.bay, sy],
  };
}

/** A pole near arc length `s` of an edge, sliding up to `slide` m either way, off the street lamps by `lampGap`; its
 * ground taken when `take` (else only probed: `take` it with world.fit(pole.t)); null when nothing fits. */
function layPole(spec: WireSpec, edge: Edge, line: Line, s: number, world: WireWorld, take = true): (Pole & { t: Try }) | null {
  for (let k = 0; k <= Math.ceil(spec.slide / 0.5) * 2; k++) {
    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5;
    const at = s + off;
    if (at < 0.6 || at > line.length - 0.6) continue;
    const p = line.at(at);
    const x = p.x + p.nx * spec.out;
    const z = p.z + p.nz * spec.out;
    // its front to the road: the edge's outside is the right of travel
    const fx = p.tz;
    const fz = -p.tx;
    if (world.lamps.some((l) => Math.hypot(l[0] - x, l[1] - z) < spec.lampGap)) continue;
    const t: Try = { kind: spec.pole, edge: edge.kind, x, z, fx, fz, hu: 0.24, hv: 0.24, ex: p.x, ez: p.z, nx: p.nx, nz: p.nz, keep: 0 };
    if (!world.fit(t, take)) continue;
    return { x, z, y: world.groundY(x, z), fx, fz, area: edge.area ?? '', edge: edge.kind, t };
  }
  return null;
}

/** The pole as a placement (formal: a designed line, never derowed or detwinned). */
export function polePlacement(spec: WireSpec, p: Pole): Placement {
  return { k: spec.pole, x: p.x, z: p.z, y: p.y, yaw: yawOf(p.fx, p.fz), s: 1, area: p.area, cls: 'poles_and_wires', edge: p.edge, f: true };
}

/** Why spans were refused, by reason (stats). */
export type Refusals = Record<string, number>;

/** The poles of a ring along its kerbs: one every pitch (drawn, seeded) on one lattice along the ring's street axis
 * (the main direction of its kerb edges), so the step holds across a lane mouth or a break in the kerb; each lattice
 * place takes the kerb point at its place along the axis, sliding along its edge where the ground refuses. */
export function layPoles(spec: WireSpec, ring: string, edges: Edge[], world: WireWorld, seed: number): (Pole & { t: Try })[] {
  const out: (Pole & { t: Try })[] = [];
  if (!spec.pitch) return out;
  const [p0, p1] = spec.pitch;
  const lines = edges.filter((e) => spec.edges.includes(e.kind)).map((e) => ({ e, line: new Line(e.pts) })).filter((l) => l.line.length >= (spec.minEdge ?? 12));
  if (!lines.length) return out;
  // the street axis: the length-weighted mean direction of the kerb pieces (signs folded), and each piece's samples on it
  let ax = 0;
  let az = 0;
  for (const { line } of lines) {
    for (let s = 0; s < line.length; s += 2) {
      const q = line.at(s);
      // fold the direction onto one half plane, doubled angle: both kerb directions add up
      ax += q.tx * q.tx - q.tz * q.tz;
      az += 2 * q.tx * q.tz;
    }
  }
  const th = Math.atan2(az, ax) / 2;
  const ux = Math.cos(th);
  const uz = Math.sin(th);
  const samples: { u: number; l: (typeof lines)[number]; s: number }[] = [];
  for (const l of lines) for (let s = 0.6; s <= l.line.length - 0.6; s += 0.5) {
    const q = l.line.at(s);
    samples.push({ u: q.x * ux + q.z * uz, l, s });
  }
  samples.sort((a, b) => a.u - b.u);
  const r = rng(hashStr(`wires:${ring}`) ^ seed);
  const u1 = (samples[samples.length - 1] as { u: number }).u;
  for (let u = (samples[0] as { u: number }).u + 2 + r() * p0 * 0.3; u <= u1; u += p0 + r() * (p1 - p0)) {
    // the kerb samples nearest this place along the axis, nearest first, within the slide
    const near = samples.filter((q) => Math.abs(q.u - u) <= spec.slide).sort((a, b) => Math.abs(a.u - u) - Math.abs(b.u - u));
    for (const q of near) {
      const p = layPole({ ...spec, slide: 0 }, q.l.e, q.l.line, q.s, world);
      if (p) {
        out.push(p);
        break;
      }
    }
  }
  return out;
}

/** The pole's along-the-street axis (its local +X). */
const axisOf = (p: Pole): [number, number] => [-p.fz, p.fx];

/** Neighbouring poles of one kerb: each pole with the nearest pole ahead of it along its axis, the chord in `span` and
 * within 25 degrees of both poles' axes (never across the road). */
export function neighbours(spec: WireSpec, poles: Pole[]): [Pole, Pole][] {
  const out: [Pole, Pole][] = [];
  const cos25 = Math.cos((25 * Math.PI) / 180);
  for (const a of poles) {
    const [ax, az] = axisOf(a);
    let best: Pole | null = null;
    let bestD = Infinity;
    for (const b of poles) {
      if (b === a) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= bestD || d < 1e-6) continue;
      if ((dx * ax + dz * az) / d < cos25) continue;
      const [bx, bz] = axisOf(b);
      if (Math.abs((dx * bx + dz * bz) / d) < cos25) continue;
      best = b;
      bestD = d;
    }
    // the next pole along the kerb, or none: a line never passes a pole to reach the one after it
    if (best && bestD >= spec.span[0] && bestD <= spec.span[1]) out.push([a, best]);
  }
  return out;
}

/** The first point where the ray from (x, z) along (dx, dz) crosses a building edge, within `max` metres. */
export function facadeHit(x: number, z: number, dx: number, dz: number, max: number, walls: Edge[]): { d: number; x: number; z: number } | null {
  let best: { d: number; x: number; z: number } | null = null;
  for (const e of walls) {
    for (let i = 1; i < e.pts.length; i++) {
      const a = e.pts[i - 1] as XZ;
      const b = e.pts[i] as XZ;
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - x) * ez - (a[1] - z) * ex) / den;
      const u = ((a[0] - x) * dz - (a[1] - z) * dx) / den;
      if (t <= 0.3 || t > max || u < 0 || u > 1) continue;
      if (!best || t < best.d) best = { d: t, x: x + dx * t, z: z + dz * t };
    }
  }
  return best;
}

export interface WiresLaid {
  poles: Placement[];
  /** The poles' footprints (the recipes after them keep off them). */
  tries: Try[];
  spans: Placement[];
  refused: Refusals;
  /** Per span the least clearance (m) of its lowest line over a lane (null: over no lane), for the report. */
  clearance: number[];
}

/** The least clear height of a hung bay over the lanes it crosses (null: it crosses none). */
export function laneClearance(p: Placement, spec: WireSpec, world: WireWorld): number | null {
  const sp = p.span as [number, number, number, number];
  const hx = spec.bay / 2;
  let best: number | null = null;
  const ground = groundAlong(world, p.x - sp[0] * hx, p.z - sp[2] * hx, p.x + sp[0] * hx, p.z + sp[2] * hx, 40);
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const x = p.x + sp[0] * hx * (2 * t - 1);
    const z = p.z + sp[2] * hx * (2 * t - 1);
    const low = (p.y ?? 0) + spec.top * sp[3] + sp[1] * hx * (2 * t - 1) - sp[3] * bayDepth(t);
    const g = ground[k] as number;
    if (!Number.isFinite(g) || !world.inLane(x, z, g)) continue;
    best = best === null ? low - g : Math.min(best, low - g);
  }
  return best;
}

/**
 * Lays the poles and cables of every ring of `wires` (rings with `cross` after the rings they cross from): the poles
 * hold their ground through `world.fit`, the spans are checked by `hang`. `walls` are the building edges of the plot
 * pass (`<set>:building`).
 */
export function layWires(wires: Record<string, WireSpec>, byArea: Map<string, Edge[]>, walls: Edge[], data: DressData, world: WireWorld, seed: number): WiresLaid {
  const out: WiresLaid = { poles: [], tries: [], spans: [], refused: {}, clearance: [] };
  const no = (why: string): void => {
    out.refused[why] = (out.refused[why] ?? 0) + 1;
  };
  const polesOf = new Map<string, (Pole & { t: Try })[]>();
  const order = Object.keys(wires).sort((a, b) => Number(!!wires[a]?.cross) - Number(!!wires[b]?.cross));
  for (const ring of order) {
    const spec = wires[ring] as WireSpec;
    if (!data.kinds[spec.pole]) continue;
    const r = rng(hashStr(`wires:${ring}`) ^ seed);
    const sagOf = (s: [number, number]): number => s[0] + r() * (s[1] - s[0]);
    const add = (p: Placement | string): boolean => {
      if (typeof p === 'string') {
        no(p);
        return false;
      }
      out.spans.push(p);
      const c = laneClearance(p, spec, world);
      if (c !== null) out.clearance.push(Math.round(c * 100) / 100);
      return true;
    };
    const first = out.spans.length;
    const poles = layPoles(spec, ring, byArea.get(ring) ?? [], world, seed);
    // along the kerb: one bay a run between neighbours, each bay end for end at random (its coil and loop at either pole)
    for (const [a, b] of neighbours(spec, poles)) {
      for (const run of spec.runs ?? []) {
        const turn = r() < 0.5 !== !!run.flip;
        const [p, q] = turn ? [b, a] : [a, b];
        add(hang(spec, attach(p, run.y, run.z), attach(q, run.y, run.z), sagOf(spec.sag), ring, world));
      }
    }
    // the drops: from a pole's back face to the wall behind it, the bay's loop at the pole (end for end)
    if (spec.drops) {
      const dr = spec.drops;
      poles.forEach((p, i) => {
        if (i % dr.every !== 0) return;
        const hit = facadeHit(p.x, p.z, -p.fx, -p.fz, dr.reach[1], walls);
        if (!hit || hit.d < dr.reach[0]) return no('drop_no_wall');
        const g = world.groundY(hit.x, hit.z);
        if (!Number.isFinite(g)) return no('drop_no_ground');
        // the wall's top a metre inside it: the clamp stays under the roof (an unknown top allows only `at`)
        const top = world.roofY?.(hit.x - p.fx, hit.z - p.fz) ?? NaN;
        const highest = Number.isFinite(top) ? top - dr.roof : g + dr.at;
        const sy = sagOf(dr.sag);
        let why = 'drop_under_roof';
        for (let h = g + dr.at; h <= highest + 1e-6; h += 0.5) {
          // 0.25 m into the wall: the clamp end sits in its face, never short of it
          const wall: [number, number, number] = [hit.x - p.fx * 0.25, h, hit.z - p.fz * 0.25];
          const span = hang(spec, wall, attach(p, dr.y, dr.z), sy, ring, world, true);
          if (typeof span !== 'string') {
            add(span);
            return;
          }
          why = `drop_${span}`;
        }
        no(why);
      });
    }
    // across the road: this ring's poles stand where a span from the other ring's poles lands square enough
    const cr = spec.cross;
    if (cr) {
      const from = polesOf.get(cr.from) ?? [];
      const used: Pole[] = [];
      const cosA = Math.cos((cr.angle * Math.PI) / 180);
      const edges = (byArea.get(ring) ?? []).filter((e) => spec.edges.includes(e.kind));
      for (const src of from) {
        if (used.length >= cr.count) break;
        if (used.some((u) => Math.hypot(u.x - src.x, u.z - src.z) < cr.apart)) continue;
        // the nearest place on this ring's kerbs straight across from the pole (along its front)
        const hit = facadeHit(src.x, src.z, src.fx, src.fz, cr.span[1], edges);
        if (!hit || hit.d < cr.span[0] * 0.7) {
          no('cross_no_kerb');
          continue;
        }
        for (const e of edges) {
          const line = new Line(e.pts);
          let best = -1;
          let bestD = Infinity;
          for (let s = 0; s <= line.length; s += 0.5) {
            const q = line.at(s);
            const d = Math.hypot(q.x - hit.x, q.z - hit.z);
            if (d < bestD) {
              bestD = d;
              best = s;
            }
          }
          if (bestD > 1.5) continue;
          const pole = layPole(spec, e, line, best, world, false);
          if (!pole) {
            no('cross_no_pole');
            break;
          }
          const dx = pole.x - src.x;
          const dz = pole.z - src.z;
          const d = Math.hypot(dx, dz);
          if (d < cr.span[0] || d > cr.span[1] || Math.abs((dx * src.fx + dz * src.fz) / d) < cosA) {
            no('cross_angle');
            break;
          }
          // the line leaves the source pole's road face and reaches this pole's road face, end for end at random
          const ends = r() < 0.5 ? [src, pole] : [pole, src];
          const span = hang(spec, attach(ends[0] as Pole, cr.y, -0.08), attach(ends[1] as Pole, cr.y, -0.08), sagOf(cr.sag), ring, world);
          if (typeof span !== 'string' && world.fit(pole.t, true)) {
            add(span);
            poles.push(pole);
            used.push(src);
          } else if (typeof span === 'string') no(span);
          break;
        }
      }
    }
    // a pole no line reached stands for nothing: it leaves the street (its ground stays taken, so nothing moves in)
    const used = new Set<Pole>();
    const near = (q: [number, number, number], p: Pole): boolean => Math.hypot(q[0] - p.x, q[2] - p.z) < 0.5;
    for (const sp of out.spans.slice(first)) {
      const c = sp.span as [number, number, number, number];
      const hx = spec.bay / 2;
      const ends: [number, number, number][] = [[sp.x - c[0] * hx, 0, sp.z - c[2] * hx], [sp.x + c[0] * hx, 0, sp.z + c[2] * hx]];
      for (const p of [...poles, ...(cr ? (polesOf.get(cr.from) ?? []) : [])]) if (ends.some((e) => near(e, p))) used.add(p);
    }
    const kept = poles.filter((p) => used.has(p));
    for (let k = kept.length; k < poles.length; k++) no('pole_without_line');
    polesOf.set(ring, kept);
    for (const p of kept) {
      out.poles.push(polePlacement(spec, p));
      out.tries.push(p.t);
    }
  }
  return out;
}
