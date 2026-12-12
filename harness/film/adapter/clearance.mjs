// The camera clearance of a plan (P2X-014): every frame of every game shot against the baked street geometry that
// the rig's collider check cannot see. reel_rig.gd fails a plate when a 0.2 m sphere touches a collider, but the
// overhead wire bays (kit_cables, wire_bundle: COLLISION {}) have no collider, so a fall through a street's wires
// rendered clean and showed as a striped smear (sat_to_street draft, frames 188 to 197). This reads the dress records
// of the bake (game/world/tiles/dress/<tile>.json, dressing.gd) and measures, per plate frame, the camera's distance
// to each hung bay (a record with a span: a sheared ribbon from its chord down to its floor) and each electric pole
// (a thin column), and names every frame closer than CLEAR_M.
//   pathPos(keys, t)                    the camera position at shot time t: the Catmull-Rom of game/cine/cam_path.gd
//   bayDistance(p, bay) / poleDistance  metres from a point to a bay ribbon or a pole column
//   geometryNear(records, origin, ...)  the bays and poles of a tile's records in world metres
//   shotClearance(shot, world, opts)    per plate frame the nearest piece; `hits` the frames under CLEAR_M
//   crownOf(rec, origin, species) / crownDistance  a tree of game/data/vegetation as a crown cylinder (P2X-014)
//   clearanceErrors(rows)               one refusal line per run of hit frames, naming frames, seconds, kind and metres
// Tree crowns have no collider either (a fall through a gulmohar crown filled frames 180 to 197 with leaves): a frame
// closer than CROWN.clear to a crown refuses, one within CROWN.warn is a warning row (`warnings`).
// CLI: node harness/film/adapter/clearance.mjs <plan.json> prints the table of each game shot.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The camera may come no closer than this to a wire bay or a pole (m). */
export const CLEAR_M = 0.3;
/** A cable bay's module (kit_cables.gd, wire_bundle.gd BAY_M) and the height of its ends over its floor (TOP), m. */
export const BAY_M = 8.0;
export const BAY_TOP = { kit_cables: 1.55, wire_bundle: 1.55 };
/** Half the width of a bay's bundles across its chord (m): the bundles, the coil and the loop hang within it. */
export const BAY_HALF_W = 0.25;
/** An electric pole as a column: radius and height over its foot (m; electric_pole.gd, its arms inside the radius). */
export const POLE = { kind: 'electric_pole', r: 0.25, h: 9.5 };
/** A tree crown (P2X-014, dp_requests.md item 2): a vertical cylinder holding the drawn crown. The camera may come
 * no closer than CROWN.clear (inside counts as 0), and frames within CROWN.warn are named as a warning. The crown
 * model of plant_meshes.gd (CROWN_C, CROWN_R, TRUNK_TOP, HEIGHT) and vegetation.gd: s = h / 12, radius = spread x
 * 1.15 + 0.045 h + 0.3 (leaf cards past the planted spread, the per-form lean, the sway), from y + 4.2 s - 0.8 to
 * y + (4.2 + 7.6 tall) s. */
export const CROWN = { clear: 0.5, warn: 1.5 };
/** Ground under a key: the median foot of the ground props within this (m) of it. */
const GROUND_R = 12;
const TILE_M = 250;

// ------------------------------------------------------------------ the camera path (game/cine/cam_path.gd)

const lerpK = (a, b, ta, tb, t) => (Math.abs(tb - ta) < 1e-9 ? a : a.map((x, i) => x + (b[i] - x) * ((t - ta) / (tb - ta))));
const phantom = (k, o) => ({ t: 2 * k.t - o.t, pos: k.pos.map((x, i) => 2 * x - o.pos[i]) });

/** The camera position at shot time t through keys [{t, pos}] sorted by t (CamPath.sample: knots at the key times). */
export function pathPos(keys, t) {
  if (!keys.length) return [0, 0, 0];
  if (keys.length === 1 || t <= keys[0].t) return keys[0].pos;
  if (t >= keys.at(-1).t) return keys.at(-1).pos;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const k1 = keys[i], k2 = keys[i + 1];
  const k0 = i > 0 ? keys[i - 1] : phantom(k1, k2);
  const k3 = i + 2 < keys.length ? keys[i + 2] : phantom(k2, k1);
  const a1 = lerpK(k0.pos, k1.pos, k0.t, k1.t, t), a2 = lerpK(k1.pos, k2.pos, k1.t, k2.t, t), a3 = lerpK(k2.pos, k3.pos, k2.t, k3.t, t);
  const b1 = lerpK(a1, a2, k0.t, k2.t, t), b2 = lerpK(a2, a3, k1.t, k3.t, t);
  return lerpK(b1, b2, k1.t, k2.t, t);
}

// ------------------------------------------------------------------ the geometry

/** Metres from p to a bay: { a, b } its chord ends (world, at the clamps), `drop` how far its floor hangs under the chord. */
export function bayDistance(p, bay) {
  const [ax, ay, az] = bay.a, [bx, by, bz] = bay.b;
  const cx = bx - ax, cz = bz - az;
  const len2 = cx * cx + cz * cz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((p[0] - ax) * cx + (p[2] - az) * cz) / len2)) : 0;
  const qx = ax + cx * t, qz = az + cz * t;
  const top = ay + (by - ay) * t;
  const floor = top - bay.drop;
  const across = Math.max(0, Math.hypot(p[0] - qx, p[2] - qz) - BAY_HALF_W);
  const up = p[1] > top ? p[1] - top : p[1] < floor ? floor - p[1] : 0;
  return Math.hypot(across, up);
}

/** Metres from p to a pole column at foot [x, y, z]. */
export function poleDistance(p, pole) {
  const across = Math.max(0, Math.hypot(p[0] - pole.at[0], p[2] - pole.at[2]) - POLE.r);
  const up = p[1] > pole.at[1] + POLE.h ? p[1] - pole.at[1] - POLE.h : p[1] < pole.at[1] ? pole.at[1] - p[1] : 0;
  return Math.hypot(across, up);
}

/** A tree record of game/data/vegetation/<tile>.json `t` ([species, x, y, z, yaw, h, spread, form], tile metres)
 * as a crown cylinder in world metres; `species` the index.json table (its `tall`). */
export function crownOf(rec, origin, species = []) {
  const [si, x, y, z, , h, spread] = rec.map(Number);
  const sp = species[si] || {};
  const tall = Number.isFinite(Number(sp.tall)) ? Number(sp.tall) : 1;
  const s = h / 12;
  const wy = origin[1] + y;
  return { kind: `tree crown (${sp.id || `species ${si}`})`, at: [origin[0] + x, wy, origin[2] + z], r: spread * 1.15 + 0.045 * h + 0.3, y0: wy + 4.2 * s - 0.8, y1: wy + (4.2 + 7.6 * tall) * s };
}

/** Metres from p to a crown cylinder (0 inside). */
export function crownDistance(p, c) {
  const across = Math.max(0, Math.hypot(p[0] - c.at[0], p[2] - c.at[2]) - c.r);
  const up = p[1] > c.y1 ? p[1] - c.y1 : p[1] < c.y0 ? c.y0 - p[1] : 0;
  return Math.hypot(across, up);
}

/**
 * The bays and poles of a tile's dress records ([kind, x, y, z, yaw, scale, formal, span]; tile metres) in world
 * metres. A bay record stands at its chord's middle, its floor at y; its span [cx, cy, cz, sy] is the chord over one
 * bay module and the vertical scale (dressing_wires.ts hang, dressing.gd record_xf). Also the ground props' feet.
 */
export function geometryNear(records, origin) {
  const bays = [], poles = [], feet = [];
  for (const d of records) {
    const [k, x, y, z] = d;
    const wx = origin[0] + x, wy = origin[1] + y, wz = origin[2] + z;
    const span = Array.isArray(d[7]) && d[7].length === 4 ? d[7] : null;
    if (span) {
      const [cx, cy, cz, sy] = span.map(Number);
      const top = (BAY_TOP[k] ?? 1.55) * sy;
      const h = [(cx * BAY_M) / 2, (cy * BAY_M) / 2, (cz * BAY_M) / 2];
      bays.push({ kind: k, a: [wx - h[0], wy + top - h[1], wz - h[2]], b: [wx + h[0], wy + top + h[1], wz + h[2]], drop: top });
    } else {
      feet.push([wx, wy, wz]);
      if (k === POLE.kind) poles.push({ kind: k, at: [wx, wy, wz] });
    }
  }
  return { bays, poles, feet };
}

/** The ground height at (x, z): the median foot of the ground props within r (default GROUND_R), else `fallback`. */
export function groundAt(feet, x, z, fallback, r = GROUND_R) {
  const ys = feet.filter((f) => Math.hypot(f[0] - x, f[2] - z) <= r).map((f) => f[1]).sort((a, b) => a - b);
  return ys.length ? ys[Math.floor(ys.length / 2)] : fallback;
}

/** The tiles' geometry around a set of xz points, read from a bake folder (index.json, dress/<id>.json). null: no bake. */
export function readWorld(tilesDir, points, reach = 60, { vegDir = path.resolve(tilesDir, '..', '..', 'data', 'vegetation'), wet = () => false } = {}) {
  const indexFile = path.join(tilesDir, 'index.json');
  if (!fs.existsSync(indexFile)) return null;
  const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  const size = Number(index.size) || TILE_M;
  const ids = new Set();
  for (const [x, z] of points) for (const dx of [-reach, 0, reach]) for (const dz of [-reach, 0, reach]) ids.add(`${Math.floor((x + dx) / size)}_${Math.floor((z + dz) / size)}`);
  const world = { bays: [], poles: [], feet: [], crowns: [], tiles: [], ground0: null };
  const vegIndex = path.join(vegDir, 'index.json');
  const species = fs.existsSync(vegIndex) ? JSON.parse(fs.readFileSync(vegIndex, 'utf8')).species || [] : null;
  for (const id of ids) {
    const t = (index.tiles || []).find((r) => r.id === id);
    const f = path.join(tilesDir, 'dress', `${id}.json`);
    const vf = path.join(vegDir, `${id}.json`);
    // the trees of the tile; the ones the game skips in the river sheet's water (vegetation.gd wet_near) are skipped
    if (t && species && fs.existsSync(vf)) {
      for (const rec of JSON.parse(fs.readFileSync(vf, 'utf8')).t || []) if (!wet(t.origin[0] + rec[1], t.origin[2] + rec[3])) world.crowns.push(crownOf(rec, t.origin, species));
    }
    if (!t || !fs.existsSync(f)) continue;
    const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
    const g = geometryNear([...(rec.d || []), ...(rec.m || [])], t.origin);
    world.bays.push(...g.bays); world.poles.push(...g.poles); world.feet.push(...g.feet);
    world.tiles.push(id);
    if (world.ground0 === null) world.ground0 = t.origin[1];
  }
  return world;
}

// ------------------------------------------------------------------ the check

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Per plate frame the camera's nearest bay or pole: rows [{ frame, shot_frame, t, pos, kind, d }] and `hits`, the rows
 * under CLEAR_M. The shot is the storyboard shot as captured (withHandles: keys from 0, ease linear, its duration with
 * the handles); `head` handle frames come first, so shot_frame = frame - head. Ground relative keys stand on the ground
 * the props' feet give (the rig lifts them onto the colliders the same way).
 */
export function shotClearance(shot, world, { fps = 30, head = 0, clear = CLEAR_M, crown = CROWN } = {}) {
  const keys = [...(shot.keys || [])].map((k) => ({ t: Number(k.t), pos: k.pos.map(Number) })).sort((a, b) => a.t - b.t);
  if (shot.ground_rel) for (const k of keys) k.pos = [k.pos[0], k.pos[1] + groundAt(world.feet, k.pos[0], k.pos[2], world.ground0 ?? 0), k.pos[2]];
  const n = Math.max(1, Math.round(Number(shot.duration_s) * fps));
  const rows = [];
  const t0 = keys[0]?.t ?? 0, t1 = keys.at(-1)?.t ?? 0;
  for (let f = 0; f < n; f++) {
    const t = t0 + (f / n) * (t1 - t0);
    const p = pathPos(keys, t);
    // the piece with the least margin over its own limit (wires and poles `clear`, crowns crown.clear)
    let best = { kind: null, d: Infinity, limit: clear };
    const take = (cand) => { if (cand.d - cand.limit < best.d - best.limit) best = cand; };
    for (const b of world.bays) take({ kind: `${b.kind} bay`, d: bayDistance(p, b), limit: clear, at: [r2((b.a[0] + b.b[0]) / 2), r2((b.a[1] + b.b[1]) / 2), r2((b.a[2] + b.b[2]) / 2)] });
    for (const q of world.poles) take({ kind: q.kind, d: poleDistance(p, q), limit: clear, at: q.at.map(r2) });
    let tree = { d: Infinity };
    for (const c of world.crowns || []) { const d = crownDistance(p, c); if (d < tree.d) tree = { kind: c.kind, d, limit: crown.clear, at: c.at.map(r2) }; }
    if (Number.isFinite(tree.d)) take(tree);
    rows.push({ frame: f, shot_frame: f - head, t: r2((f - head) / fps), pos: p.map(r2), kind: best.kind, d: Number.isFinite(best.d) ? r2(best.d) : null, limit: best.limit, at: best.at || null,
      crown: Number.isFinite(tree.d) ? { kind: tree.kind, d: r2(tree.d), at: tree.at } : null });
  }
  const crownRows = rows.filter((r) => r.crown);
  return {
    id: shot.id, rows, hits: rows.filter((r) => r.d !== null && r.d < r.limit), min: rows.reduce((m, r) => (r.d !== null && r.d < m.d ? r : m), { d: Infinity }),
    crown: crownRows.reduce((m, r) => (r.crown.d < m.d ? { ...r.crown, frame: r.frame, shot_frame: r.shot_frame, t: r.t, pos: r.pos } : m), { d: Infinity }),
    warnings: crownRows.filter((r) => r.crown.d < crown.warn && !(r.kind === r.crown.kind && r.d < r.limit)),
  };
}

/** Near: the frames round a hit where the piece is still this close (m) fill the frame as a smear. */
export const NEAR_M = 1.0;

/** One line per run of consecutive hit frames of a shot: frames, shot seconds, the nearest kind and metres, and the
 * frames round it within NEAR_M (rows: every row of the shot, to find them; optional). */
export function clearanceErrors(id, hits, clear = CLEAR_M, rows = []) {
  const runs = [];
  for (const h of hits) {
    const last = runs.at(-1);
    if (last && h.frame === last.at(-1).frame + 1) last.push(h); else runs.push([h]);
  }
  const near = (r) => r && r.d !== null && r.d < NEAR_M;
  return runs.map((run) => {
    const a = run[0], b = run.at(-1);
    const w = run.reduce((m, r) => (r.d < m.d ? r : m));
    const kinds = [...new Set(run.map((r) => r.kind))].join(', ');
    let i = rows.findIndex((r) => r.frame === a.frame), j = rows.findIndex((r) => r.frame === b.frame);
    if (i >= 0) { while (near(rows[i - 1])) i--; while (near(rows[j + 1])) j++; }
    const within = i >= 0 ? `, within ${NEAR_M} m from shot frame ${rows[i].shot_frame} to ${rows[j].shot_frame}` : '';
    return `shot ${id} shot frames ${a.shot_frame} to ${b.shot_frame} (${a.t} to ${b.t} s): the camera passes ${w.d} m from a ${kinds} at ${w.at.join(', ')} (camera ${w.pos.join(', ')})${within}; keep it ${w.limit ?? clear} m clear: move the keys`;
  });
}

// ------------------------------------------------------------------ CLI

async function main([planFile, ...rest]) {
  if (!planFile) { console.error('usage: node harness/film/adapter/clearance.mjs <plan.json> [--all]'); return 2; }
  const { create } = await import('./index.mjs');
  const plan = JSON.parse(fs.readFileSync(path.resolve(planFile), 'utf8'));
  const adapter = create({ quiet: true });
  const r = adapter.clearance(plan);
  if (!r.checked) { console.log(`clearance: ${r.why}`); return 0; }
  for (const s of r.shots) {
    console.log(`clearance ${s.id}: ${s.rows.length} plate frames, nearest ${s.min.d} m (${s.min.kind}) at shot frame ${s.min.shot_frame} (${s.min.t} s); ${s.hits.length} frames under their limit (${CLEAR_M} m wires and poles, ${CROWN.clear} m crowns)`);
    if (Number.isFinite(s.crown.d)) console.log(`  closest crown: ${s.crown.d} m, ${s.crown.kind} at ${s.crown.at.join(', ')}, shot frame ${s.crown.shot_frame} (${s.crown.t} s), camera ${s.crown.pos.join(', ')}; ${s.warnings.length} frames within ${CROWN.warn} m`);
    for (const x of s.warnings) console.log(`  WARN frame ${String(x.frame).padStart(4)}  shot ${String(x.shot_frame).padStart(4)}  ${x.t.toFixed(2).padStart(6)} s  ${x.crown.d} m from a ${x.crown.kind}`);
    const show = rest.includes('--all') ? s.rows : s.rows.filter((x) => x.d !== null && x.d < 2);
    for (const x of show) console.log(`  frame ${String(x.frame).padStart(4)}  shot ${String(x.shot_frame).padStart(4)}  ${x.t.toFixed(2).padStart(6)} s  cam ${x.pos.join(', ')}  ${x.d} m ${x.kind} ${x.at ? x.at.join(', ') : ''}`);
  }
  for (const e of r.errors) console.log(`REFUSED ${e}`);
  return r.errors.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((code) => process.exit(code)); // no top-level await: index.mjs imports this file
