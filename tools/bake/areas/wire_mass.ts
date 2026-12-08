// The Delhi overhead wire mass as a placement system (P2-1039; "Old Delhi Bazaar", Wikimedia Commons, 2026-02-07,
// add_01: dozens of wires at 6 to 12 m, fat bundles, fans from each pole head to the fronts, risers and coils strapped
// down the pole). No single asset carries the mass (decisions.md 2026-12-08 P2-840), so this lays Blender pieces
// (tools/assets/wires_blender.py) and nothing else: between two neighbouring poles several bays at different clamp
// bands, faces, sags and ends (the fat bundle bay and the thin kit_cables bay, each sheared along its chord with its
// sag kept vertical, as dressing_wires.ts hang and dressing.gd record_xf); at each band a pole uses, one clamp cluster;
// from each pole a fan of drops to the fronts behind it, each ending on the wall; down each shaft the coil and riser
// piece (its coils on the shaft's sides along the street, its riser on the back face, or the road face on every
// second pole). Every bay ends on a pole or a wall (WORLD_LOGIC 2), and its lowest line keeps LOW_M over the ground. Pure:
// the look-dev strip (tools/look/wire_strip.mjs) and, after the CP trial, dressing_wires.ts call it.
import type { Edge, Placement, XZ } from './dressing.ts';
import { rng, yawOf } from './dressing.ts';
import { bayDepth, groundAlong, layPoles, LOW_M, type WireSpec, type WireWorld } from './dressing_wires.ts';

/** A pole of the mass: its foot and its front (unit, toward the road). */
export interface MassPole {
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
}

/** A building front behind the poles: its wall line on the ground (the street side), the ground and the roof's height. */
export interface MassFront {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  h: number;
}

/** A placed piece: the kind, its origin, yaw (Godot rotation.y), scale and, for a bay, its span [chord x, y, z over
 * the bay, vertical scale] (dressing.gd record_xf's basis x column and y scale). */
export interface MassPiece {
  k: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  span?: [number, number, number, number];
  /** what the piece is in the mass: bay, drop, clamps or coil */
  role: 'bay' | 'drop' | 'clamps' | 'coil';
}

export interface MassSpec {
  /** the fat bundle bay and the thin bay (both 8 m modules, ends TOP over their floor) */
  bundle: string;
  thin: string;
  clamps: string;
  coil: string;
  bay: number;
  top: number;
  /** the clamp bands on a pole (m over its foot), the bays' jitter about them, and the face (pole local z) they hang on */
  bands: number[];
  jitter: number;
  face: number;
  /** bays per pole pair, and their vertical scale */
  perPair: [number, number];
  sag: [number, number];
  /** drops per pole, their wall end (m over the front's ground, and at most `under` m under its roof), how far along
   * the front either side of the pole's foot, and their vertical scale */
  drops: [number, number];
  dropAt: [number, number];
  under: number;
  spread: number;
  dropSag: [number, number];
  /** metres off the wall a drop ends (its last cable meets the plaster) */
  wallOut: number;
  /** (P2-1041) a drop whose place along its pole's front runs past that front's end moves to the nearest other front
   * there (a street's fronts are many short wall pieces; the strip's two long fronts never need it) */
  resnap?: boolean;
  /** (P2-1041) the longest pole to pole chord a bay hangs on (m): two poles farther apart are not neighbours (a street
   * where a pole found no ground leaves a gap, never one bay sheared across it) */
  maxSpan?: number;
  /** (P2-1042) the tangle: the share of bays whose far end clamps at another band, or on the pole's other face (their
   * lines cross the others' in side view and in plan), the share of thin bays, and the share of the top band's bays hung
   * slack with their vertical scale */
  cross?: number;
  thinShare?: number;
  slackShare?: number;
  slack?: [number, number];
  /** (P2-1042) the share of drops that cross the road to the front across it (service lines run across the street, the
   * bays along it), their wall end over that front's ground */
  across?: number;
  acrossAt?: [number, number];
}

/** The mass of an Old Delhi market street (add_01). */
export const MASS: MassSpec = {
  bundle: 'wire_bundle',
  thin: 'kit_cables',
  clamps: 'wire_clamps',
  coil: 'wire_coil',
  bay: 8,
  top: 1.55,
  bands: [7.85, 7.05, 6.3],
  jitter: 0.08,
  face: -0.12,
  perPair: [4, 6],
  sag: [0.7, 1.6],
  drops: [8, 11],
  dropAt: [3.0, 7.2],
  under: 0.8,
  spread: 10,
  dropSag: [0.14, 0.4],
  wallOut: 0.04,
  cross: 0.4,
  thinShare: 0.35,
  slackShare: 0.3,
  slack: [1.7, 2.3],
  across: 0.3,
  acrossAt: [5.8, 8.6],
};

/** The deepest any line of a bay kind hangs under its chord at t (0 to 1), in its own metres: wire_bundle's slack line
 * (1.5 m, wires_blender.py LINES), kit_cables' bayDepth. */
export function depthOf(kind: string, t: number): number {
  return kind === 'kit_cables' ? bayDepth(t) : 1.5 * 4 * t * (1 - t);
}

/** The bay of `kind` hung from a to b (its local -X end at a), with vertical scale sy. */
export function bay(spec: MassSpec, kind: string, a: number[], b: number[], sy: number, role: 'bay' | 'drop'): MassPiece {
  const cx = (b[0] as number) - (a[0] as number);
  const cy = (b[1] as number) - (a[1] as number);
  const cz = (b[2] as number) - (a[2] as number);
  return {
    k: kind, role,
    x: ((a[0] as number) + (b[0] as number)) / 2,
    y: ((a[1] as number) + (b[1] as number)) / 2 - spec.top * sy,
    z: ((a[2] as number) + (b[2] as number)) / 2,
    yaw: Math.atan2(-cz, cx),
    s: 1,
    span: [cx / spec.bay, cy / spec.bay, cz / spec.bay, sy],
  };
}

/** The lowest point of a bay over a flat ground `g` (m; negative: under it). */
export function clearance(p: MassPiece, spec: MassSpec, g: number): number {
  const sp = p.span as [number, number, number, number];
  const hx = spec.bay / 2;
  let low = Infinity;
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    low = Math.min(low, p.y + spec.top * sp[3] + sp[1] * hx * (2 * t - 1) - sp[3] * depthOf(p.k, t));
  }
  return low - g;
}

/** A clamp point on a pole at h over its foot, on face zl (negative: the road side). */
const clampAt = (p: MassPole, h: number, zl: number): number[] => [p.x - p.fx * zl, p.y + h, p.z - p.fz * zl];

/** The wall point of a front nearest (x, z), moved `along` m along it (clamped inside its ends), `out` m off it on the
 * side of (x, z), or of `ref` when given. */
export function wallPoint(f: MassFront, x: number, z: number, along: number, out: number, ref?: [number, number]): [number, number] {
  const dx = f.x1 - f.x0;
  const dz = f.z1 - f.z0;
  const L = Math.hypot(dx, dz) || 1;
  const ux = dx / L;
  const uz = dz / L;
  const s = Math.max(0.6, Math.min(L - 0.6, (x - f.x0) * ux + (z - f.z0) * uz + along));
  // the side of the wall the point (x, z) stands on
  let nx = -uz;
  let nz = ux;
  const [rx, rz] = ref ?? [x, z];
  if ((rx - f.x0) * nx + (rz - f.z0) * nz < 0) { nx = -nx; nz = -nz; }
  return [f.x0 + ux * s + nx * out, f.z0 + uz * s + nz * out];
}

/** (P2-1041) A drop's wall end when the fronts are short pieces: the place `along` m along the pole's nearest front
 * (unclamped), then the nearest point of whichever front is nearest that place, off it on the pole's side. */
function resnapped(fronts: MassFront[], best: MassFront, p: MassPole, along: number, out: number): [MassFront, number, number] {
  const L = Math.hypot(best.x1 - best.x0, best.z1 - best.z0) || 1;
  const ux = (best.x1 - best.x0) / L;
  const uz = (best.z1 - best.z0) / L;
  const s = (p.x - best.x0) * ux + (p.z - best.z0) * uz + along;
  const qx = best.x0 + ux * s;
  const qz = best.z0 + uz * s;
  let f = best;
  let bd = Infinity;
  for (const g of fronts) {
    const [wx, wz] = wallPoint(g, qx, qz, 0, 0);
    const d = Math.hypot(wx - qx, wz - qz);
    if (d < bd) { bd = d; f = g; }
  }
  const [wx, wz] = wallPoint(f, qx, qz, 0, out, [p.x, p.z]);
  return [f, wx, wz];
}

/** (P2-1042) Whether two poles are neighbours along one kerb: the chord within `max` m and within 25 degrees of both
 * poles' axes (their local x, across their fronts), so a bay never spans the road like a gantry (dressing_wires.ts
 * neighbours keeps the same rule). */
export function alongStreet(a: MassPole, b: MassPole, max: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d > max || d < 1e-6) return false;
  const cos25 = Math.cos((25 * Math.PI) / 180);
  return Math.abs((dx * -a.fz + dz * a.fx) / d) >= cos25 && Math.abs((dx * -b.fz + dz * b.fx) / d) >= cos25;
}

const range = (r: () => number, [lo, hi]: [number, number]): number => lo + (hi - lo) * r();
const count = (r: () => number, [lo, hi]: [number, number]): number => lo + Math.floor(r() * (hi - lo + 1));

/** The mass over poles in street order (each pole's neighbour is the next) and the fronts behind them. */
export function layMass(poles: MassPole[], fronts: MassFront[], spec: MassSpec, seed: number, fits: (p: MassPiece) => boolean = () => true): MassPiece[] {
  const out: MassPiece[] = [];
  const r = rng(seed);
  const used: Set<number>[] = poles.map(() => new Set<number>());
  const nb = spec.bands.length;
  // the bays between neighbours along the street: thin and fat mixed, each band in turn, ends drawn on each pole; a
  // share crosses to another band or the other face at its far end, a share of the top band hangs slack
  for (let i = 0; i + 1 < poles.length; i++) {
    const a = poles[i] as MassPole;
    const b = poles[i + 1] as MassPole;
    const n = count(r, spec.perPair);
    if (!alongStreet(a, b, spec.maxSpan ?? Infinity)) continue;
    for (let k = 0; k < n; k++) {
      const band = k % nb;
      const h = spec.bands[band] as number;
      const kind = k === 1 || (k > 1 && r() < (spec.thinShare ?? 0)) ? spec.thin : spec.bundle;
      const crossing = k > 0 && r() < (spec.cross ?? 0);
      // a crossing bay's far end: another band (its line runs across the others), or the same band on the other face
      const bandB = crossing && r() < 0.65 ? (band + 1 + Math.floor(r() * (nb - 1))) % nb : band;
      const faceB = crossing && bandB === band ? -spec.face : spec.face;
      const pa = clampAt(a, h + (r() * 2 - 1) * spec.jitter, spec.face + (r() * 2 - 1) * 0.03);
      const pb = clampAt(b, (spec.bands[bandB] as number) + (r() * 2 - 1) * spec.jitter, faceB + (r() * 2 - 1) * 0.03);
      const slack = band === 0 && k >= nb && r() < (spec.slackShare ?? 0) * 2;
      const sy = slack && spec.slack ? range(r, spec.slack) : range(r, spec.sag);
      // end for end at random: a bundle's swing and its tape sit at the other pole
      const p = r() < 0.5 ? bay(spec, kind, pa, pb, sy, 'bay') : bay(spec, kind, pb, pa, sy, 'bay');
      if (clearance(p, spec, Math.max(a.y, b.y)) < LOW_M || !fits(p)) continue;
      out.push(p);
      used[i]?.add(band);
      used[i + 1]?.add(bandB);
    }
  }
  // the fan of drops from each pole to the nearest front behind it and, for a share, to the nearest front across the
  // road (a front is behind the pole when its wall lies against the pole's front, the road side)
  poles.forEach((p, i) => {
    let own: MassFront | null = null;
    let across: MassFront | null = null;
    let od = Infinity;
    let ad = Infinity;
    for (const f of fronts) {
      const [wx, wz] = wallPoint(f, p.x, p.z, 0, 0);
      const d = Math.hypot(wx - p.x, wz - p.z);
      const ahead = (wx - p.x) * p.fx + (wz - p.z) * p.fz;
      if (ahead > 3) { if (d < ad) { ad = d; across = f; } } else if (d < od) { od = d; own = f; }
    }
    const n = count(r, spec.drops);
    for (let k = 0; k < n; k++) {
      const band = Math.floor(r() * nb);
      const h = spec.bands[band] as number;
      const over = !!across && r() < (spec.across ?? 0);
      const best = over ? across : own;
      if (!best) continue;
      const along = (k / Math.max(1, n - 1) - 0.5) * 2 * spec.spread + (r() * 2 - 1) * 1.5;
      const [f, wx, wz] = spec.resnap ? resnapped(fronts, best, p, along, spec.wallOut) : [best, ...wallPoint(best, p.x, p.z, along, spec.wallOut, [p.x, p.z])] as [MassFront, number, number];
      // a drop across the road is mostly a fat bundle (a lone thin line over a lane reads as dashes from 10 m, P2-057)
      const kind = (over ? r() < 0.25 : k % 2 || r() < (spec.thinShare ?? 0)) ? spec.thin : spec.bundle;
      const sy = range(r, spec.dropSag);
      let wy = f.y + Math.min(range(r, over && spec.acrossAt ? spec.acrossAt : spec.dropAt), f.h - spec.under);
      const a = clampAt(p, h + (r() * 2 - 1) * spec.jitter, spec.face);
      let d = bay(spec, kind, a, [wx, wy, wz], sy, 'drop');
      const ok = (q: MassPiece): boolean => clearance(q, spec, Math.min(p.y, f.y)) >= LOW_M && fits(q);
      // raised half a metre at a time while it hangs too low (never over the roof's edge)
      while (!ok(d) && wy + 0.5 <= f.y + f.h - spec.under) {
        wy += 0.5;
        d = bay(spec, kind, a, [wx, wy, wz], sy, 'drop');
      }
      if (!ok(d)) continue;
      out.push(d);
      used[i]?.add(band);
    }
  });
  // a clamp cluster at every band a pole uses, along the street (its local x to the next pole), the coil down its shaft
  poles.forEach((p, i) => {
    const yaw = yawOf(p.fx, p.fz);
    for (const band of [...(used[i] as Set<number>)].sort()) {
      out.push({ k: spec.clamps, role: 'clamps', x: p.x, y: p.y + (spec.bands[band] as number), z: p.z, yaw: yaw + (band % 2 ? Math.PI : 0), s: 1 });
    }
    out.push({ k: spec.coil, role: 'coil', x: p.x, y: p.y, z: p.z, yaw: yaw + (i % 2 ? Math.PI : 0), s: 1 });
  });
  return out;
}

/** (P2-1041) A street the mass is laid on (dressing.json `wire_mass.<name>`): the plot pass's edges of `area` of the
 * `edges` kinds inside `box` (world [x0, z0, x1, z1]) and, when `band` is given, at `r` metres round its centre `c`
 * (a circle's one side); the poles on them as dressing_wires.ts layPoles lays a ring's (`out`, `pitch`, `slide`,
 * `minEdge`, `lampGap`); the fronts the building edges inside the box (and `frontBand`), cut into chords of at most
 * `chord` m, within `reach` m of a pole, `frontH` m tall where the roof raster does not know; every bay and drop keeps
 * `clear` m over a lane (dressing_wires.ts `clear`). Off by default: the game draws the mass only with --wire-mass=on. */
export interface MassStreet {
  area: string;
  pole: string;
  edges: string[];
  box: [number, number, number, number];
  band?: { c: [number, number]; r: [number, number] };
  frontBand?: [number, number];
  out: number;
  pitch: [number, number];
  slide: number;
  minEdge?: number;
  lampGap: number;
  reach: number;
  chord: number;
  frontH: number;
  clear: number;
  /** (P2-1042) the poles stand on one kerb only: the kerb runs whose middle lies on this side (a world direction) of
   * the runs' centre. Delhi's poles keep to one side of a lane; its service drops cross it. */
  side?: [number, number];
  /** (P2-1042) the fronts found from the building distance field, not the building edges: from every kerb run, every
   * `chord` m, out to the first building within `wallReach` m on either side (a street of kit buildings, which the plot
   * pass's building edges do not carry) */
  wallReach?: number;
  /** (P2-1042) spec fields this street sets over MASS (drops, heights, the tangle) */
  mass?: Partial<MassSpec>;
}

export interface MassLaid {
  poles: Placement[];
  pieces: Placement[];
  refused: Record<string, number>;
  /** the street's kerb runs and the fronts the drops may end on (counts, for the report) */
  edges: number;
  fronts: number;
}

const inBox = (b: [number, number, number, number], x: number, z: number): boolean => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];

/** The runs of an edge's points inside the box and band (each run its own edge). */
export function clipEdges(edges: Edge[], box: [number, number, number, number], band?: { c: [number, number]; r: [number, number] }): Edge[] {
  const ok = (p: XZ): boolean => inBox(box, p[0], p[1]) && (!band || ((d) => d >= band.r[0] && d <= band.r[1])(Math.hypot(p[0] - band.c[0], p[1] - band.c[1])));
  const out: Edge[] = [];
  for (const e of edges) {
    // a metre apart at most: a long straight piece keeps its part inside the box
    const pts: XZ[] = [];
    e.pts.forEach((q, i) => {
      const a = e.pts[i - 1];
      if (a) {
        const n = Math.ceil(Math.hypot(q[0] - a[0], q[1] - a[1]));
        for (let k = 1; k < n; k++) pts.push([a[0] + ((q[0] - a[0]) * k) / n, a[1] + ((q[1] - a[1]) * k) / n]);
      }
      pts.push(q);
    });
    let run: XZ[] = [];
    for (const p of [...pts, null]) {
      if (p && ok(p)) { run.push(p); continue; }
      if (run.length >= 2) out.push({ ...e, pts: run });
      run = [];
    }
  }
  return out;
}

/** Fronts from building edges: chords of at most `chord` m along each run (an arc's chord stays near its wall). */
export function frontsOf(walls: Edge[], chord: number): { x0: number; z0: number; x1: number; z1: number }[] {
  const out: { x0: number; z0: number; x1: number; z1: number }[] = [];
  for (const e of walls) {
    let a = e.pts[0] as XZ;
    let acc = 0;
    for (let i = 1; i < e.pts.length; i++) {
      const p = e.pts[i - 1] as XZ;
      const q = e.pts[i] as XZ;
      acc += Math.hypot(q[0] - p[0], q[1] - p[1]);
      const last = i === e.pts.length - 1;
      const next = e.pts[i + 1] as XZ | undefined;
      const over = next ? acc + Math.hypot(next[0] - q[0], next[1] - q[1]) > chord : true;
      if (over || last) {
        if (Math.hypot(q[0] - a[0], q[1] - a[1]) >= 2) out.push({ x0: a[0], z0: a[1], x1: q[0], z1: q[1] });
        a = q;
        acc = 0;
      }
    }
  }
  return out;
}

/** The least clear height of a placed bay or drop over the lanes it crosses (Infinity: over none). */
function overLanes(p: Placement, world: WireWorld, top: number, half: number): number {
  const sp = p.span as [number, number, number, number];
  const x0 = p.x - sp[0] * half;
  const z0 = p.z - sp[2] * half;
  const x1 = p.x + sp[0] * half;
  const z1 = p.z + sp[2] * half;
  const g = groundAlong(world, x0, z0, x1, z1, 40);
  let low = Infinity;
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const gy = g[k] as number;
    if (!Number.isFinite(gy) || !world.inLane(x, z, gy)) continue;
    const y = (p.y ?? 0) + top * sp[3] + sp[1] * half * (2 * t - 1) - sp[3] * depthOf(p.k, t);
    low = Math.min(low, y - gy);
  }
  return low;
}

/** (P2-1042) Fronts from the building distance field: from each kerb run, every `step` m, the first point out to
 * `reach` m on either side where a building stands (buildDist under 0.6 m), joined into wall pieces while neighbours
 * stand within 1.6 steps of each other on the same side. */
export function fieldFronts(kerbs: Edge[], world: WireWorld, step: number, reach: number): { x0: number; z0: number; x1: number; z1: number }[] {
  const out: { x0: number; z0: number; x1: number; z1: number }[] = [];
  for (const e of kerbs) {
    const pts = e.pts as XZ[];
    let len = 0;
    const seg: { a: XZ; b: XZ; s: number; l: number }[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as XZ;
      const b = pts[i] as XZ;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > 1e-6) seg.push({ a, b, s: len, l });
      len += l;
    }
    for (const sgn of [1, -1]) {
      let prev: [number, number] | null = null;
      for (let s = 0.5; s <= len - 0.5; s += step) {
        const g = seg.find((q) => s <= q.s + q.l) ?? seg[seg.length - 1];
        if (!g) break;
        const t = (s - g.s) / g.l;
        const x = g.a[0] + (g.b[0] - g.a[0]) * t;
        const z = g.a[1] + (g.b[1] - g.a[1]) * t;
        const nx = (-(g.b[1] - g.a[1]) / g.l) * sgn;
        const nz = ((g.b[0] - g.a[0]) / g.l) * sgn;
        let hit: [number, number] | null = null;
        for (let d = 0.5; d <= reach; d += 0.5) {
          if (world.buildDist(x + nx * d, z + nz * d) < 0.6) { hit = [x + nx * d, z + nz * d]; break; }
        }
        if (hit && prev && Math.hypot(hit[0] - prev[0], hit[1] - prev[1]) <= step * 1.6) out.push({ x0: prev[0], z0: prev[1], x1: hit[0], z1: hit[1] });
        prev = hit;
      }
    }
  }
  return out;
}

/** The mass of one street: its poles and pieces as placements (formal, the bays hung by their spans), each pole a
 * probe of `world.fit` (the caller decides whether it takes its ground). */
export function layMassStreet(name: string, st: MassStreet, byArea: Map<string, Edge[]>, walls: Edge[], world: WireWorld, seed: number, base: MassSpec = { ...MASS, resnap: true, maxSpan: 40 }): MassLaid {
  const spec: MassSpec = { ...base, ...(st.mass ?? {}) };
  const refused: Record<string, number> = {};
  const no = (why: string, n = 1): void => { refused[why] = (refused[why] ?? 0) + n; };
  const kerbs = clipEdges((byArea.get(st.area) ?? []).filter((e) => st.edges.includes(e.kind)), st.box, st.band);
  let edges = kerbs;
  if (st.side) {
    // the runs' centre, and the runs whose middle lies on `side` of it
    const all = kerbs.flatMap((e) => e.pts);
    const cx = all.reduce((t, q) => t + q[0], 0) / Math.max(1, all.length);
    const cz = all.reduce((t, q) => t + q[1], 0) / Math.max(1, all.length);
    const [sx, sz] = st.side;
    edges = kerbs.filter((e) => {
      const m = e.pts[Math.floor(e.pts.length / 2)] as XZ;
      return (m[0] - cx) * sx + (m[1] - cz) * sz > 0;
    });
  }
  const ring = { pole: st.pole, cable: spec.thin, bay: spec.bay, top: spec.top, edges: st.edges, out: st.out, pitch: st.pitch, slide: st.slide, minEdge: st.minEdge, span: [0, 0], sag: [1, 1], clear: st.clear, lampM: 0, lampGap: st.lampGap } as WireSpec;
  // a mass pole only probes its ground: the dressing never gives way to it
  const laid = layPoles(ring, `mass:${name}`, edges, { ...world, fit: (t) => world.fit(t, false) }, seed);
  const poles: MassPole[] = laid.map((p) => ({ x: p.x, y: p.y, z: p.z, fx: p.fx, fz: p.fz }));
  if (poles.length < 2) { no('mass_no_poles'); return { poles: [], pieces: [], refused, edges: edges.length, fronts: 0 }; }
  const fb = st.frontBand && st.band ? { c: st.band.c, r: st.frontBand } : undefined;
  const near = (x: number, z: number): boolean => poles.some((p) => Math.hypot(p.x - x, p.z - z) <= st.reach);
  const found = st.wallReach ? fieldFronts(kerbs, world, st.chord, st.wallReach) : frontsOf(clipEdges(walls, st.box, fb), st.chord);
  const fronts: MassFront[] = found.filter((f) => near((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2)).map((f) => {
    const mx = (f.x0 + f.x1) / 2;
    const mz = (f.z0 + f.z1) / 2;
    const g = world.groundY(mx, mz);
    const y = Number.isFinite(g) ? g : (poles.reduce((a, b) => (Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a)) as MassPole).y;
    // the roof a metre and a half inside the wall (away from the nearest pole)
    const pn = poles.reduce((a, b) => (Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a));
    const d = Math.hypot(mx - pn.x, mz - pn.z) || 1;
    const top = world.roofY?.(mx + ((mx - pn.x) / d) * 1.5, mz + ((mz - pn.z) / d) * 1.5) ?? NaN;
    return { ...f, y, h: Number.isFinite(top) && top - y > 3 ? top - y : st.frontH };
  });
  if (!fronts.length) no('mass_no_fronts');
  const half = spec.bay / 2;
  const pieces: Placement[] = [];
  const place = (m: MassPiece): Placement => ({ k: m.k, x: m.x, y: m.y, z: m.z, yaw: m.yaw, s: m.s, area: st.area, cls: 'poles_and_wires', edge: `wire:mass_${m.role}`, f: true, ...(m.span ? { span: m.span } : {}) });
  // a bay or drop keeps `clear` m over every lane it crosses (a drop is raised until it does)
  const overOk = (m: MassPiece): boolean => !m.span || overLanes(place(m), world, spec.top, half) >= st.clear;
  for (const m of layMass(poles, fronts, spec, seed, overOk)) {
    if (!overOk(m)) { no(`mass_${m.role}_clear`); continue; }
    pieces.push(place(m));
  }
  return { poles: laid.map((p) => ({ k: st.pole, x: p.x, z: p.z, y: p.y, yaw: yawOf(p.fx, p.fz), s: 1, area: st.area, cls: 'poles_and_wires', edge: 'wire:mass_pole', f: true })), pieces, refused, edges: edges.length, fronts: fronts.length };
}
