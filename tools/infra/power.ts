// High-voltage lines and telecom towers from the map data (P2-658): the pure parts of tools/infra/power.mjs.
// The kinds (one table, written into game/data/power_telecom.json and read by game/world/infra/power_lines.gd, so the
// tower the game draws and the lamp the tool puts on its top come from the same numbers), the voltage of an OSM line,
// the thinning of a line's towers, a tower's heading, the rooftop mast share by building set and the beacon pick.

export type P2 = [number, number];

/** A lattice pylon kind: height (m), the leg spread at the foot and at the waist (m, square), the cross-arm levels
 *  [y, half length] (both sides), the insulator string length (m), the conductors per phase (bundle) and its spacing,
 *  the earth wire peaks [x, y], the conductor sag as a share of the span. Delhi double circuit (DTL, PGCIL): 400 kV
 *  about 50 m with twin bundles, 220 kV about 40 m, 132 kV about 30 m, three arm levels a side, one earth peak. */
export interface PylonKind { kv: number; h: number; base: number; waist: number; waistY: number; arms: [number, number][]; string: number; bundle: number; bundleM: number; earth: P2[]; sag: number }

export const PYLONS: Record<string, PylonKind> = {
  hv400: { kv: 400, h: 50, base: 12, waist: 2.6, waistY: 29, arms: [[30, 8.5], [38.5, 10.5], [47, 8.5]], string: 4.2, bundle: 2, bundleM: 0.45, earth: [[0, 50]], sag: 0.032 },
  hv220: { kv: 220, h: 40, base: 8.5, waist: 2.0, waistY: 22.5, arms: [[23.5, 6], [29.5, 7.5], [35.5, 6]], string: 2.8, bundle: 1, bundleM: 0, earth: [[0, 40]], sag: 0.03 },
  hv132: { kv: 132, h: 31, base: 6.2, waist: 1.6, waistY: 17.5, arms: [[18.5, 4.2], [23, 5.2], [27.5, 4.2]], string: 1.9, bundle: 1, bundleM: 0, earth: [[0, 31]], sag: 0.028 },
};

/** Ground telecom towers: four-legged tapering lattice in red and white bands, three heights (m). */
export const TELECOM: Record<string, { h: number; base: number; top: number }> = {
  tel30: { h: 30, base: 4.2, top: 1.4 },
  tel42: { h: 42, base: 5.4, top: 1.6 },
  tel54: { h: 54, base: 6.6, top: 1.8 },
};

/** The rooftop telecom pole (m): a pole with three sector panels and a small dish. */
export const ROOF_POLE_H = 6.5;

/** Beacons: a structure whose top is this high over its foot gets a lamp, at most one site within ALONE_M of another
 *  lamp site (the buildings' sites of game/data/beacons.json included): the owner's limit of 2026-11-28. */
export const BEACON_MIN_M = 45;
export const BEACON_ALONE_M = 500;

/** The kV of an OSM voltage tag: the highest of a semicolon list, 0 when none. */
export function voltageKv(tag: string | undefined | null): number {
  if (!tag) return 0;
  let best = 0;
  for (const p of String(tag).split(';')) {
    const v = Number(p.trim());
    if (Number.isFinite(v)) best = Math.max(best, v >= 1000 ? v / 1000 : v);
  }
  return best;
}

/** The pylon kind of a line of `kv` (400, 220 and 132 kV lines; others are left out), null when none. */
export function kindForKv(kv: number): string | null {
  if (kv >= 300) return 'hv400';
  if (kv >= 200) return 'hv220';
  if (kv >= 110) return 'hv132';
  return null;
}

/** The ground telecom kind of a height tag (m), else one picked by `u` (0..1). */
export function telecomKind(height: number, u: number): string {
  const h = Number.isFinite(height) && height > 0 ? height : u < 0.45 ? 30 : u < 0.8 ? 42 : 54;
  return h >= 48 ? 'tel54' : h >= 36 ? 'tel42' : 'tel30';
}

/** A line's vertices with any closer than `gap` m to the last kept dropped (the last vertex is always kept). */
export function thinLine(pts: readonly P2[], gap: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] as P2;
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) out.push(p);
    else if (i === pts.length - 1) out[out.length - 1] = p;
  }
  return out;
}

/** The heading of a tower at vertex i of a line: the yaw (rad) about +Y that turns local +Z to the mean of the in and
 *  out directions (x east, z south), so its arms (local X) stand square to the line. */
export function yawAt(pts: readonly P2[], i: number): number {
  let dx = 0;
  let dz = 0;
  for (const [a, b] of [[i - 1, i], [i, i + 1]] as [number, number][]) {
    const p = pts[a];
    const q = pts[b];
    if (!p || !q) continue;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    dx += (q[0] - p[0]) / L;
    dz += (q[1] - p[1]) / L;
  }
  return Math.atan2(dx, dz);
}

/** The leg feet of a lattice of spread `base` at (x, z) with yaw: [x, z] x 4. */
export function feet(x: number, z: number, yaw: number, base: number): P2[] {
  const h = base / 2;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([u, v]) => [x + (u as number) * c + (v as number) * s, z - (u as number) * s + (v as number) * c] as P2);
}

/** (P2-665, owner 2026-11-28: a pylon leg at the edge of the footpath by the ITO bridge) A tower keeps this far (m) past
 *  its leg square clear of KEEP_OFF: no road, footway, kerb, median, deck, ramp, rail bed, platform or building within
 *  it, nor over it. Its leg square itself stands on bare ground or lawn only (power.mjs SOFT). */
export const PYLON_CLEAR_M = 2;
export const KEEP_OFF = new Set(['road', 'footpath', 'kerb', 'median', 'marking', 'gore', 'walkway', 'barrier', 'fob', 'underside', 'pier',
  'fascia', 'abutment', 'retaining', 'joint', 'railbed', 'platform', 'chowk', 'parking', 'bollard', 'planter', 'building', 'landmark',
  'landmark_red', 'ceiling']);

/** Points every `step` m or less over the square of half side `half` round (x, z) turned by yaw, edges and corners
 *  included: the samples of a leg square and of its clear ring. */
export function squareGrid(x: number, z: number, yaw: number, half: number, step: number): P2[] {
  const n = Math.max(1, Math.ceil((2 * half) / step));
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const u = -half + (2 * half * i) / n;
    const v = -half + (2 * half * j) / n;
    out.push([x + u * c + v * s, z - u * s + v * c]);
  }
  return out;
}

/** A stable 0..1 hash of a point. */
export function hash01(x: number, z: number, salt = 0): number {
  const s = Math.sin(x * 12.9898 + z * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** The share of mid-rise roofs (12 to 45 m) of a building set that carry a telecom pole (Delhi: cell sites on many
 *  market and colony roofs, none on the Lutyens and heritage sets). */
export const ROOF_SHARE: Record<string, number> = {
  commercial_midrise: 0.06, mixed_midrise: 0.06, government_colony_market: 0.05, urban_village: 0.04, hotel_strip: 0.04,
  institutional_offices: 0.04, colonial_cbd: 0.03, government_quarters: 0.03, hospital_campus: 0.03, old_city_bazaar: 0.03,
  old_city_lanes: 0.02, basti: 0.02, walled_compounds: 0.02, transit: 0.02,
};
export const ROOF_MIN_M = 12;
export const ROOF_MAX_M = 45;

/** True when a roof of `h` m in set `set` at c carries a pole. */
export function roofPole(set: string, h: number, c: P2): boolean {
  if (h < ROOF_MIN_M || h > ROOF_MAX_M) return false;
  return hash01(c[0], c[1], 658) < (ROOF_SHARE[set] ?? 0);
}

/** Point in a polygon (x, z). */
export function inside(poly: readonly P2[], p: P2): boolean {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as P2;
    const b = poly[j] as P2;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) r = !r;
  }
  return r;
}

/** The beacon pick: of the candidates [{c, top}] (top: height over the foot), those of BEACON_MIN_M or more, tallest
 *  first, each kept only when no kept site and no `taken` site lies within BEACON_ALONE_M. Returns the kept indices. */
export function pickBeacons(cand: readonly { c: P2; top: number }[], taken: readonly P2[]): number[] {
  const order = cand.map((_, i) => i).filter((i) => (cand[i] as { top: number }).top >= BEACON_MIN_M)
    .sort((a, b) => (cand[b] as { top: number }).top - (cand[a] as { top: number }).top || hash01(...(cand[a] as { c: P2 }).c) - hash01(...(cand[b] as { c: P2 }).c));
  const kept: number[] = [];
  const at: P2[] = [...taken];
  for (const i of order) {
    const c = (cand[i] as { c: P2 }).c;
    if (at.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < BEACON_ALONE_M)) continue;
    kept.push(i);
    at.push(c);
  }
  return kept;
}

/** The lowest point of a conductor hung between a and b (heights ya, yb, plan length L, sag share s): a parabola with a
 *  mid sag of s L under the chord, as power_lines.gd draws it. Returns [t, y] of the lowest point (t 0..1). */
export function lowPoint(ya: number, yb: number, L: number, s: number): [number, number] {
  const d = s * L;
  // y(t) = ya + (yb - ya) t - 4 d t (1 - t); dy/dt = (yb - ya) - 4 d + 8 d t
  const t = d > 0 ? Math.max(0, Math.min(1, (4 * d - (yb - ya)) / (8 * d))) : 0;
  return [t, ya + (yb - ya) * t - 4 * d * t * (1 - t)];
}
