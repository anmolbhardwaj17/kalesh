// Steps 4, 5 and 9 of the body intake (P2-335): numbers measured from the file. The wheels (before they are removed:
// the platform's wheels go in their place), the arches (a circle fitted to the inside of each arch over its wheel), the
// hinges of the parts that open (a door on the front edge of its box at its outermost point, a bonnet on its rear edge,
// a tailgate on its top edge), the body's needs (body_needs.gd) and the mounts every body gives (body_pack.gd
// REQUIRED_MOUNTS). Frame here: the fitted file (front -Z, centred, on the ground); the intake moves it to pack space.

/** The four wheels from the triangles of the wheel nodes: one box per quadrant (left or right, front or rear). */
export function wheelsOf(parts, re) {
  const q = new Map();
  for (const p of parts) {
    if (!re.test(p.label)) continue;
    for (let i = 0; i < p.pos.length; i += 3) {
      const k = `${p.pos[i] < 0 ? 'l' : 'r'}${p.pos[i + 2] < 0 ? 'f' : 'r'}`;
      let b = q.get(k);
      if (!b) q.set(k, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
      for (let a = 0; a < 3; a++) {
        b[a] = Math.min(b[a], p.pos[i + a]);
        b[a + 3] = Math.max(b[a + 3], p.pos[i + a]);
      }
    }
  }
  const out = {};
  for (const k of ['lf', 'rf', 'lr', 'rr']) {
    const b = q.get(k);
    if (!b) throw new Error(`wheels_missing:${k}`);
    // the tyre's tread: x of the outer face less half the width; the centre at half the height; r from height and length
    const r = ((b[4] - b[1]) + (b[5] - b[2])) / 4;
    out[k] = { centre: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], r, width: b[3] - b[0], box: b };
  }
  return out;
}

/** A circle fitted (least squares, in the y-z plane) to the nearest body points round the top of a wheel. */
export function archOf(pts, wheel) {
  const [cx, cy, cz] = wheel.centre;
  const halfW = wheel.width / 2;
  // the nearest point in 5 degree bins from 80 degrees ahead of the top to 80 behind
  const bins = new Map();
  for (const p of pts) {
    if (Math.abs(p[0] - cx) > halfW) continue;
    const dy = p[1] - cy;
    const dz = p[2] - cz;
    const d = Math.hypot(dy, dz);
    if (d < wheel.r * 0.9 || d > wheel.r + 0.3) continue;
    const ang = (Math.atan2(dz, dy) * 180) / Math.PI;
    if (Math.abs(ang) > 80) continue;
    const b = Math.round(ang / 5);
    const cur = bins.get(b);
    if (!cur || d < cur.d) bins.set(b, { d, y: p[1], z: p[2] });
  }
  const P = [...bins.values()];
  if (P.length < 6) return { centre: [cx, cy, cz], r: wheel.r + 0.05, up: 0, points: P.length };
  // algebraic circle fit: y^2 + z^2 + D y + E z + F = 0
  let s = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const B = [0, 0, 0];
  for (const p of P) {
    const row = [p.y, p.z, 1];
    const rhs = -(p.y * p.y + p.z * p.z);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j];
      B[i] += row[i] * rhs;
    }
  }
  void s;
  const [D, E, F] = solve3(A, B);
  const y0 = -D / 2;
  const z0 = -E / 2;
  const r = Math.sqrt(Math.max(0, y0 * y0 + z0 * z0 - F));
  const minClear = Math.min(...P.map((p) => p.d));
  // a fit that is not an arch over this wheel (too small, or its centre far off the wheel's): the nearest clearance
  // round the wheel centre instead
  if (!(r > wheel.r + 0.01) || Math.abs(y0 - cy) > 0.15 || Math.abs(z0 - cz) > 0.1) return { centre: [cx, cy, cz], r: minClear, up: 0, along: 0, points: P.length, minClear, fallback: true };
  return { centre: [cx, y0, z0], r, up: y0 - cy, along: z0 - cz, points: P.length, minClear };
}

function solve3(A, B) {
  const M = A.map((r, i) => [...r, B[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

/** The box of a point list: [lo, hi]. */
export function boxOf(pts) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], p[a]);
    hi[a] = Math.max(hi[a], p[a]);
  }
  return [lo, hi];
}

/** A hinge from a part's points and its edge (front, rear, top): {kind, pivot, axis, limits_deg, edge}. */
export function hingeOf(pts, mount) {
  const [lo, hi] = boxOf(pts);
  const edge = mount.edge || 'front';
  if (edge === 'top') {
    // the top edge: the highest points, the pivot at their middle, turning the bottom out and up (axis -X)
    const top = pts.filter((p) => p[1] > hi[1] - 0.04);
    const z = top.reduce((s, p) => s + p[2], 0) / Math.max(1, top.length);
    return { kind: 'hinge', pivot: [0, hi[1] - 0.01, z], axis: [-1, 0, 0], limits_deg: mount.limits_deg || [0, 80], edge };
  }
  const front = edge === 'front';
  const zl = front ? lo[2] : hi[2];
  const near = pts.filter((p) => Math.abs(p[2] - zl) <= 0.05);
  const door = mount.door;
  if (door) {
    // the outermost point of the front edge; the axis up for a right door (its rear swings out to +X)
    let best = near[0];
    for (const p of near) if (Math.abs(p[0]) > Math.abs(best[0])) best = p;
    return { kind: 'hinge', pivot: [best[0], (lo[1] + hi[1]) / 2, zl], axis: best[0] > 0 ? [0, 1, 0] : [0, -1, 0], limits_deg: mount.limits_deg || [0, 68], edge };
  }
  let best = near[0];
  for (const p of near) if (p[1] > best[1]) best = p;
  return { kind: 'hinge', pivot: [0, best[1], zl], axis: front ? [-1, 0, 0] : [1, 0, 0], limits_deg: mount.limits_deg || [0, 55], edge };
}

/**
 * A sliding door's mount (P2-451, map mount {kind: 'slide', dir, out_m, travel_m}): the track starts at the door's front
 * bottom edge on its outermost side (pivot), runs along `dir` (unit, pack frame: [0, 0, 1] straight back), and the door
 * first steps out `out_m` away from the body (to the door's own side) before it slides `travel_m` along the track.
 */
export function slideOf(pts, mount) {
  const [lo, hi] = boxOf(pts);
  const d = mount.dir || [0, 0, 1];
  const n = Math.hypot(d[0], d[1], d[2]) || 1;
  const axis = d.map((v) => v / n);
  const near = pts.filter((p) => Math.abs(p[2] - lo[2]) <= 0.05);
  let best = near[0] || lo;
  for (const p of near) if (Math.abs(p[0]) > Math.abs(best[0])) best = p;
  const side = (lo[0] + hi[0]) / 2 < 0 ? -1 : 1;
  return { kind: 'slide', pivot: [best[0], lo[1], lo[2]], axis, out_m: mount.out_m ?? 0.05, side, travel_m: mount.travel_m ?? 0.7 };
}

/** Damage by part kind (game/vehicles/platform/packs/mule_suv.gd DAMAGE): max dent m, how it breaks, hold N, mass kg. */
export const DAMAGE = {
  bumper: [0.06, 'hang_fall', 1500, 6.0], bonnet: [0.12, 'flap_fly', 3000, 14.0], door: [0.08, 'swing_fall', 4000, 22.0],
  tailgate: [0.08, 'bounce_fall', 4000, 25.0], wing: [0.08, 'dent_only', 8000, 5.0], quarter: [0.08, 'dent_only', 8000, 9.0],
  roof: [0.1, 'dent_only', 9000, 15.0], sill: [0.04, 'dent_only', 9000, 4.0], pillar: [0.02, 'dent_only', 9000, 3.0],
  glass_screen: [0.0, 'crack_stay', 5000, 12.0], glass: [0.0, 'crack_shatter', 1500, 3.0], lamp: [0.0, 'crack_dead', 800, 1.2],
  lens: [0.0, 'crack_dead', 800, 0.3], ind: [0.0, 'crack_dead', 400, 0.2], mirror: [0.0, 'fold_fall', 300, 1.5],
  grille: [0.03, 'crack_fall', 600, 2.0], plate: [0.0, 'hang_fall', 200, 0.5], clad: [0.03, 'fall', 400, 1.0],
  arch_liner: [0.0, 'none', 9000, 0.8], interior: [0.0, 'none', 9000, 40.0], roof_rails: [0.0, 'none', 9000, 3.0],
  wipers: [0.0, 'none', 9000, 0.6], handle: [0.0, 'none', 9000, 0.2],
};
export function damageOf(id, own) {
  let kind = '';
  for (const k of Object.keys(DAMAGE)) if (id.startsWith(k) && k.length > kind.length) kind = k;
  if (id === 'glass_screen') kind = 'glass_screen';
  const d = DAMAGE[kind] || [0.0, 'none', 9000, 1.0];
  return { dent_m: d[0], breaks: d[1], hold_n: d[2], mass_kg: d[3], ...(own || {}) };
}
