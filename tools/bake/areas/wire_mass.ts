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
import { rng, yawOf } from './dressing.ts';
import { bayDepth, LOW_M } from './dressing_wires.ts';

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
  drops: [5, 7],
  dropAt: [3.6, 8.2],
  under: 0.8,
  spread: 10,
  dropSag: [0.14, 0.4],
  wallOut: 0.04,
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

/** The wall point of a front nearest (x, z), moved `along` m along it (clamped inside its ends), `out` m off it. */
export function wallPoint(f: MassFront, x: number, z: number, along: number, out: number): [number, number] {
  const dx = f.x1 - f.x0;
  const dz = f.z1 - f.z0;
  const L = Math.hypot(dx, dz) || 1;
  const ux = dx / L;
  const uz = dz / L;
  const s = Math.max(0.6, Math.min(L - 0.6, (x - f.x0) * ux + (z - f.z0) * uz + along));
  // the side of the wall the point (x, z) stands on
  let nx = -uz;
  let nz = ux;
  if ((x - f.x0) * nx + (z - f.z0) * nz < 0) { nx = -nx; nz = -nz; }
  return [f.x0 + ux * s + nx * out, f.z0 + uz * s + nz * out];
}

const range = (r: () => number, [lo, hi]: [number, number]): number => lo + (hi - lo) * r();
const count = (r: () => number, [lo, hi]: [number, number]): number => lo + Math.floor(r() * (hi - lo + 1));

/** The mass over poles in street order (each pole's neighbour is the next) and the fronts behind them. */
export function layMass(poles: MassPole[], fronts: MassFront[], spec: MassSpec, seed: number): MassPiece[] {
  const out: MassPiece[] = [];
  const r = rng(seed);
  const used: Set<number>[] = poles.map(() => new Set<number>());
  // the bays between neighbours: one thin bay and the rest fat bundles, each band in turn, ends drawn on each pole
  for (let i = 0; i + 1 < poles.length; i++) {
    const a = poles[i] as MassPole;
    const b = poles[i + 1] as MassPole;
    const n = count(r, spec.perPair);
    for (let k = 0; k < n; k++) {
      const band = k % spec.bands.length;
      const h = spec.bands[band] as number;
      const kind = k === 1 ? spec.thin : spec.bundle;
      const pa = clampAt(a, h + (r() * 2 - 1) * spec.jitter, spec.face + (r() * 2 - 1) * 0.03);
      const pb = clampAt(b, h + (r() * 2 - 1) * spec.jitter, spec.face + (r() * 2 - 1) * 0.03);
      const sy = range(r, spec.sag);
      // end for end at random: a bundle's swing and its tape sit at the other pole
      const p = r() < 0.5 ? bay(spec, kind, pa, pb, sy, 'bay') : bay(spec, kind, pb, pa, sy, 'bay');
      if (clearance(p, spec, Math.max(a.y, b.y)) < LOW_M) continue;
      out.push(p);
      used[i]?.add(band);
      used[i + 1]?.add(band);
    }
  }
  // the fan of drops from each pole to the nearest front
  poles.forEach((p, i) => {
    let best: MassFront | null = null;
    let bd = Infinity;
    for (const f of fronts) {
      const [wx, wz] = wallPoint(f, p.x, p.z, 0, 0);
      const d = Math.hypot(wx - p.x, wz - p.z);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) return;
    const n = count(r, spec.drops);
    for (let k = 0; k < n; k++) {
      const band = Math.floor(r() * spec.bands.length);
      const h = spec.bands[band] as number;
      const along = (k / Math.max(1, n - 1) - 0.5) * 2 * spec.spread + (r() * 2 - 1) * 1.5;
      const [wx, wz] = wallPoint(best, p.x, p.z, along, spec.wallOut);
      const kind = k % 2 ? spec.thin : spec.bundle;
      const sy = range(r, spec.dropSag);
      let wy = best.y + Math.min(range(r, spec.dropAt), best.h - spec.under);
      const a = clampAt(p, h + (r() * 2 - 1) * spec.jitter, spec.face);
      let d = bay(spec, kind, a, [wx, wy, wz], sy, 'drop');
      // raised half a metre at a time while it hangs too low (never over the roof's edge)
      while (clearance(d, spec, Math.min(p.y, best.y)) < LOW_M && wy + 0.5 <= best.y + best.h - spec.under) {
        wy += 0.5;
        d = bay(spec, kind, a, [wx, wy, wz], sy, 'drop');
      }
      if (clearance(d, spec, Math.min(p.y, best.y)) < LOW_M) continue;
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
