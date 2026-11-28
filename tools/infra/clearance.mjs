// The placement clearance check (P2-665, owner 2026-11-28: lamp poles rising through a flyover deck, a pylon leg on the
// footpath at the ITO bridge). Run: node tools/infra/clearance.mjs [--rule old|new] [--json <out>].
// Over the whole composite city (game/world/tiles_city/index.json):
// - lamps: the street lamp lattice of game/render/street_lamp_place.gd mirrored on the tiles' lane graph (car lanes of the
//   lamp classes at grade, a kerb point every SPACING m, no lane within 2.2 m, no junction path within 7 m, the ground
//   at the foot within 0.6 m of the lane, the zones' boxes left to their blueprint, one pole per 12 m cell; the old city
//   thinning and the wall ray are left out, so the count is an upper bound). With `--rule new` (the default) a pole is
//   also left out when the tile colliders meet its column or its arm (the game's rule, street_lamp_place.gd
//   overhead_free, the same numbers); `--rule old` places them as before P2-665. Each placed pole is then checked
//   against the drawn meshes: a pole whose column (from 0.4 m) or arm and head (from 1.5 m under its top), up to 0.5 m
//   over its top, meet a drawn surface (a deck, ramp, railing, roof) counts as through a deck.
// - pylons and ground masts (game/data/power_telecom.json towers and telecom), sampled every metre: the leg square on
//   bare ground or lawn only, and its clear ring PYLON_CLEAR_M wide with no road, footway, kerb, deck, rail bed or
//   building on it or over it (power.ts KEEP_OFF); a sample that fails counts the tower as on a road.
// - deck kit lamps (P2-673): the deck kit's poles (kit_road.gd lamps_of) under another deck; one there hangs as a soffit
//   fitting or is left out. `--rule old` places every pole as before P2-673.
// Prints the counts and the worst sites; exits 1 when any count is over 0.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEEP_OFF, PYLON_CLEAR_M, squareGrid } from './power.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORLD = path.join(ROOT, 'game', 'world');
const SIZE = 250;
const CELL = 4;
// street_lamp_place.gd and street_lamps.gd (keep in step)
const SPACING = 30;
const POLE_H = 8.5;
const ARM = 1.8;
const CLEAR_FROM = 0.4;
const CLEAR_TOP = 0.6;
const CLEAR_RAY = 2.5;
const ARM_BAND = 1.5;
const COLUMN_R = 0.3;
const CLASSES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
// tools/infra/power.mjs (keep in step)
const SOFT = new Set(['ground', 'lawn', 'bed']);

const argv = process.argv.slice(2);
const rule = argv.includes('--rule') ? argv[argv.indexOf('--rule') + 1] : 'new';
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const city = readJson(path.join(WORLD, 'tiles_city', 'index.json'));
const rows = new Map(city.tiles.map((t) => [`${t.x}_${t.z}`, t]));
const prefix = city.lanePrefix ?? {};

/** A tile's drawn triangles (with material) and collider triangles in CELL m bins, and its lanes (world metres). */
const cache = new Map();
function tile(id) {
  if (cache.has(id)) return cache.get(id);
  const row = rows.get(id);
  let out = null;
  if (row) {
    const buf = fs.readFileSync(path.join(WORLD, row.file));
    const hl = buf.readUInt32LE(8);
    const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
    const base = 12 + hl;
    const [ox, oy, oz] = head.origin;
    const f32 = (at, n) => new Float32Array(buf.buffer.slice(buf.byteOffset + base + at, buf.byteOffset + base + at + n * 4));
    const u32 = (at, n) => new Uint32Array(buf.buffer.slice(buf.byteOffset + base + at, buf.byteOffset + base + at + n * 4));
    const drawn = new Map();
    const solid = new Map();
    const bin = (cells, t) => {
      const i0 = Math.floor(Math.min(t[0], t[3], t[6]) / CELL); const i1 = Math.floor(Math.max(t[0], t[3], t[6]) / CELL);
      const j0 = Math.floor(Math.min(t[2], t[5], t[8]) / CELL); const j1 = Math.floor(Math.max(t[2], t[5], t[8]) / CELL);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 6000) return;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = i * 100003 + j;
        const l = cells.get(k);
        if (l) l.push(t); else cells.set(k, [t]);
      }
    };
    for (const m of head.meshes) {
      const pos = f32(m.pos, m.vertices * 3);
      const idx = u32(m.idx, m.indices);
      for (let q = 0; q + 2 < idx.length; q += 3) {
        const a = idx[q] * 3; const b = idx[q + 1] * 3; const c = idx[q + 2] * 3;
        bin(drawn, [pos[a] + ox, pos[a + 1] + oy, pos[a + 2] + oz, pos[b] + ox, pos[b + 1] + oy, pos[b + 2] + oz, pos[c] + ox, pos[c + 1] + oy, pos[c + 2] + oz, m.material]);
      }
    }
    for (const c of head.colliders) {
      const f = f32(c.faces, c.triangles * 9);
      for (let q = 0; q + 8 < f.length; q += 9) bin(solid, [f[q] + ox, f[q + 1] + oy, f[q + 2] + oz, f[q + 3] + ox, f[q + 4] + oy, f[q + 5] + oz, f[q + 6] + ox, f[q + 7] + oy, f[q + 8] + oz, 'col']);
    }
    out = { drawn, solid };
  }
  cache.set(id, out);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return out;
}
/** The surfaces at (x, z) of `which` (drawn or solid) from the tile there and its neighbours: [{y, mat}]. */
function at(x, z, which) {
  const tx = Math.floor(x / SIZE); const tz = Math.floor(z / SIZE);
  const hits = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const id = `${tx + dx}_${tz + dz}`;
    if ((dx || dz) && !((rows.get(id)?.overhangM ?? 0) > 0)) continue;
    const t = tile(id);
    if (!t) continue;
    for (const tri of t[which].get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz, mat] = tri;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      hits.push({ y: ay + u * (by - ay) + v * (cy - ay), mat });
    }
  }
  return hits;
}
/** The probes of a pole at `foot` with its arm along `out` (street_lamp_place.gd overhead_free): [x, z, band from over the
 *  foot]; the column (its foot and four points COLUMN_R round it) from CLEAR_FROM, the arm and head from POLE_H - ARM_BAND. */
function probes(foot, out) {
  const side = [out[1], -out[0]];
  const col = [[0, 0], [out[0] * COLUMN_R, out[1] * COLUMN_R], [-out[0] * COLUMN_R, -out[1] * COLUMN_R], [side[0] * COLUMN_R, side[1] * COLUMN_R], [-side[0] * COLUMN_R, -side[1] * COLUMN_R]]
    .map(([dx, dz]) => [foot[0] + dx, foot[2] + dz, CLEAR_FROM]);
  return [...col, ...[0.5, 1, 1.15].map((k) => [foot[0] + out[0] * ARM * k, foot[2] + out[1] * ARM * k, POLE_H - ARM_BAND])];
}
/** The lowest surface of `which` in a probe's band (from its start to `top` over the foot), or null. */
function overhead(foot, out, which, top) {
  let worst = null;
  for (const [x, z, from] of probes(foot, out)) {
    for (const s of at(x, z, which)) {
      const dy = s.y - foot[1];
      if (dy > from && dy < top && (!worst || dy < worst.dy)) worst = { dy, mat: s.mat, x, z };
    }
  }
  return worst;
}

// ---- the lane graph of the whole city
const pieces = [];
const grid = new Map();
const lanesOf = (row) => {
  const buf = fs.readFileSync(path.join(WORLD, row.file));
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const L = head.lanes;
  if (!L || !L.list) return [];
  const base = 12 + hl;
  const pts = new Float32Array(buf.buffer.slice(buf.byteOffset + base + L.pts, buf.byteOffset + base + L.pts + L.points * 12));
  const [ox, oy, oz] = head.origin;
  return L.list.map((l) => {
    const p = [];
    for (let i = l.start; i < l.start + l.count; i++) p.push([pts[i * 3] + ox, pts[i * 3 + 1] + oy, pts[i * 3 + 2] + oz]);
    return { id: (prefix[row.id] ?? '') + l.id, kind: l.kind ?? 'lane', cls: l.cls ?? '', layer: l.layer ?? 0, width: l.widthM ?? 0, modes: l.modes ?? ['car'], pts: p };
  });
};
for (const row of city.tiles) {
  for (const p of lanesOf(row)) {
    const i = pieces.length;
    pieces.push(p);
    const seen = new Set();
    for (let k = 0; k + 1 < p.pts.length; k++) {
      const a = p.pts[k]; const b = p.pts[k + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 16));
      for (let s = 0; s <= n; s++) {
        const key = `${Math.floor((a[0] + (b[0] - a[0]) * s / n) / 32)},${Math.floor((a[2] + (b[2] - a[2]) * s / n) / 32)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const l = grid.get(key);
        if (l) l.push(i); else grid.set(key, [i]);
      }
    }
  }
}
/** The nearest piece accepted by `ok` within `reach` in plan and `maxDy` in height (lanes.gd closest). */
function closest(x, y, z, reach, ok, maxDy) {
  let best = Infinity;
  const seen = new Set();
  for (let i = Math.floor((x - reach) / 32); i <= Math.floor((x + reach) / 32); i++) for (let j = Math.floor((z - reach) / 32); j <= Math.floor((z + reach) / 32); j++) {
    for (const pi of grid.get(`${i},${j}`) ?? []) {
      if (seen.has(pi)) continue;
      seen.add(pi);
      const p = pieces[pi];
      if (!ok(p)) continue;
      for (let k = 0; k + 1 < p.pts.length; k++) {
        const a = p.pts[k]; const b = p.pts[k + 1];
        const abx = b[0] - a[0]; const abz = b[2] - a[2];
        const l2 = abx * abx + abz * abz;
        const f = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - a[0]) * abx + (z - a[2]) * abz) / l2)) : 0;
        const qy = a[1] + (b[1] - a[1]) * f;
        if (Math.abs(qy - y) > maxDy) continue;
        const d = Math.hypot(a[0] + abx * f - x, a[2] + abz * f - z);
        if (d < best) best = d;
      }
    }
  }
  return best < reach ? best : null;
}
/** Meshes.kerb_points: [foot, out (unit toward the road)] every `spacing` m on both sides. */
function kerbPoints(pts, width, spacing) {
  const out = [];
  let next = spacing * 0.5;
  let walk = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]; const b = pts[i + 1];
    const dx = b[0] - a[0]; const dz = b[2] - a[2];
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const t = [dx / len, dz / len];
    const left = [t[1], -t[0]]; // UP x t (east +X, north -Z)
    while (next <= walk + len) {
      const f = (next - walk) / len;
      const off = Math.max(width, 2.5) * 0.5 + 1.3;
      const q = [a[0] + dx * f, a[1] + (b[1] - a[1]) * f, a[2] + dz * f];
      out.push([[q[0] + left[0] * off, q[1], q[2] + left[1] * off], [-left[0], -left[1]]]);
      out.push([[q[0] - left[0] * off, q[1], q[2] - left[1] * off], [left[0], left[1]]]);
      next += spacing;
    }
    walk += len;
  }
  return out;
}

// the zones' boxes (their lamps come from the blueprint)
const OFF = readJson(path.join(WORLD, 'tiles', 'index.json')).offset ?? [0, 0];
const zones = (readJson(path.join(ROOT, 'game', 'data', 'street_lamps_fixed.json')).zones ?? []).map((z) => {
  const [a, b, c, d] = z.box_km;
  const x0 = a * 1000 + OFF[0]; const x1 = c * 1000 + OFF[0]; const z0 = -b * 1000 + OFF[1]; const z1 = -d * 1000 + OFF[1];
  return [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)];
});
const inZone = (x, z) => zones.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);

const t0 = Date.now();
const lamps = { rule, candidates: 0, placed: 0, leftOverhead: 0, throughDeck: 0, byMat: {}, worst: [] };
const taken = new Set();
// tile by tile, so the tile cache holds the neighbours
const order = pieces.map((p, i) => i).filter((i) => {
  const p = pieces[i];
  return p.kind === 'lane' && p.layer === 0 && p.modes.includes('car') && CLASSES.has(p.cls);
});
for (const pi of order) {
  const p = pieces[pi];
  for (const [q, out] of kerbPoints(p.pts, p.width, SPACING)) {
    lamps.candidates++;
    const cell = `${Math.floor(q[0] / 12)},${Math.floor(q[2] / 12)}`;
    if (taken.has(cell) || inZone(q[0], q[2])) continue;
    if (closest(q[0], q[1], q[2], 2.2, (o) => o.layer === 0, 3) !== null) continue;
    if (closest(q[0], q[1], q[2], 7, (o) => o.kind === 'path', 3) !== null) continue;
    // ground_at from 6 m over the lane, tiles only: the first collider surface down
    let g = -Infinity;
    for (const s of at(q[0], q[2], 'solid')) if (s.y <= q[1] + 6 && s.y > g) g = s.y;
    if (!Number.isFinite(g) || Math.abs(g - q[1]) > 0.6) continue;
    const foot = [q[0], g, q[2]];
    if (rule === 'new' && overhead(foot, out, 'solid', POLE_H + CLEAR_TOP + CLEAR_RAY)) { lamps.leftOverhead++; continue; }
    taken.add(cell);
    lamps.placed++;
    const hit = overhead(foot, out, 'drawn', POLE_H + 0.5);
    if (hit) {
      lamps.throughDeck++;
      lamps.byMat[hit.mat] = (lamps.byMat[hit.mat] ?? 0) + 1;
      if (lamps.worst.length < 12) lamps.worst.push({ at: [Math.round(foot[0]), Math.round(foot[1] * 10) / 10, Math.round(foot[2])], over: Math.round(hit.dy * 10) / 10, mat: hit.mat, cls: p.cls });
    }
  }
}

// ---- the deck kit's own lamps (game/world/infra/kit_road.gd lamps_of: a 9.5 m pole on the barrier every 36 m, its arm
// 2.2 m in over the carriageway; P2-673: one whose column or arm meets another deck of the tile's records (overs) hangs
// as a soffit fitting under that deck when it stands HANG_MIN over the road, else is left out) under another deck:
// from the infra records of the set each tile streams. Only the poles are checked against the drawn meshes.
const KIT_EVERY = 36;
const KIT_H = 9.5;
const KIT_ARM = 2.2;
const HANG_MIN = 4.6;
// kit_road.gd (keep in step): SLAB, RAIL_HALF, RAIL_BED, METRO_DEPTH
const SLAB = 0.85;
const RAIL_HALF = 2.6;
const RAIL_BED = 1.15;
const METRO_DEPTH = 2.2;
/** kit_road.gd overs: plan strips [ax, az, bx, bz, half width, underside y at a, at b, solid face over it, depth] over the decks of a tile. */
export function overs(recs) {
  const out = [];
  for (const s of recs.soffits ?? []) {
    const p = s.p;
    for (let i = 0; i + 11 < p.length; i += 6) {
      const wa = Math.hypot(p[i + 3] - p[i], p[i + 5] - p[i + 2]);
      const wb = Math.hypot(p[i + 9] - p[i + 6], p[i + 11] - p[i + 8]);
      out.push([(p[i] + p[i + 3]) / 2, (p[i + 2] + p[i + 5]) / 2, (p[i + 6] + p[i + 9]) / 2, (p[i + 8] + p[i + 11]) / 2, Math.max(wa, wb) / 2, Math.min(p[i + 1], p[i + 4]), Math.min(p[i + 7], p[i + 10]), SLAB, SLAB + 0.5]);
    }
  }
  for (const t of recs.tracks ?? []) {
    if (!t.b) continue;
    const p = t.p;
    for (let i = 0; i + 9 < p.length; i += 5) if (p[i + 4] === 2 || p[i + 9] === 2) out.push([p[i], p[i + 2], p[i + 5], p[i + 7], RAIL_HALF, p[i + 1] - RAIL_BED, p[i + 6] - RAIL_BED, RAIL_BED - 0.12, RAIL_BED + 0.3]);
  }
  for (const m of recs.metro ?? []) {
    const p = m.p;
    for (let i = 0; i + 7 < p.length; i += 4) out.push([p[i], p[i + 2], p[i + 4], p[i + 6], m.twin ? 4.6 : 2.8, p[i + 1] - METRO_DEPTH, p[i + 5] - METRO_DEPTH, 0.3, METRO_DEPTH + 0.5]);
  }
  for (const f of recs.fobs ?? []) {
    const p = f.p;
    for (let i = 0; i + 3 < p.length; i += 2) out.push([p[i], p[i + 1], p[i + 2], p[i + 3], f.w / 2, f.h - 1, f.h - 1, 0.3, 1.2]);
  }
  return out;
}
/** kit_road.gd under: the lowest underside y of `ov` over (x, z) between `from` and `to` over y, or NaN. */
export function under(x, y, z, ov, from, to) {
  let best = NaN;
  for (const [ax, az, bx, bz, h, ya, yb, , depth] of ov) {
    const dx = bx - ax; const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const f = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    if (Math.hypot(ax + dx * f - x, az + dz * f - z) > h + 0.3) continue;
    const u = ya + (yb - ya) * f;
    if (u + depth - y > from && u - y < to && !(best <= u)) best = u;
  }
  return best;
}
/**
 * kit_road.gd stations (P2-725): the lamp stations of one edge's points [x, y, z, top, foot, out x, out z] as
 * [segment index, share along it], on a world grid of x (a run within 45 degrees of east and west) or z, the grid of
 * the side facing south or west half a spacing on; at least 0.6 of a spacing apart along the edge.
 */
export function stations(q) {
  const out = [];
  if (q.length < 2) return out;
  const zrun = Math.abs(q[q.length - 1][2] - q[0][2]) > Math.abs(q[q.length - 1][0] - q[0][0]);
  const ax = zrun ? 2 : 0;
  const phase = KIT_EVERY * ((zrun ? -q[0][5] : q[0][6]) > 0 ? 0.5 : 0);
  let walk = 0;
  let last = -Infinity;
  for (let i = 0; i + 1 < q.length; i++) {
    const a = q[i]; const b = q[i + 1];
    const ga = a[ax];
    const gb = b[ax];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (Math.abs(gb - ga) > 1e-5) {
      const fs = [];
      for (let k = Math.ceil((Math.min(ga, gb) - phase) / KIT_EVERY); phase + k * KIT_EVERY < Math.max(ga, gb); k++) fs.push((phase + k * KIT_EVERY - ga) / (gb - ga));
      fs.sort((x, y) => x - y);
      for (const f of fs) if (walk + f * len - last >= KIT_EVERY * 0.6) { out.push([i, f]); last = walk + f * len; }
    }
    walk += len;
  }
  return out;
}
const deckLamps = { placed: 0, hung: 0, leftOut: 0, throughDeck: 0, byMat: {}, worst: [] };
for (const [file, sets] of [['tiles/infra.json', new Set(['pilot', 'rim'])], ['tiles_frame/infra.json', new Set(['frame', 'framerim'])]]) {
  if (!fs.existsSync(path.join(WORLD, file))) continue;
  const infra = readJson(path.join(WORLD, file));
  for (const [id, recs] of Object.entries(infra.tiles ?? {})) {
    if (!sets.has(rows.get(id)?.set)) continue;
    const ov = rule === 'new' ? overs(recs) : [];
    for (const e of recs.edges ?? []) {
      const v = String(e.v);
      if (v.startsWith('FOB') || v === 'BRI-MIN') continue;
      const q = [];
      for (let i = 0; i + 6 < e.p.length; i += 7) q.push(e.p.slice(i, i + 7));
      for (const [i, f] of stations(q)) {
        const a = q[i]; const b = q[i + 1];
        {
          const h = Math.max(0.05, a[3] - a[1]) + (Math.max(0.05, b[3] - b[1]) - Math.max(0.05, a[3] - a[1])) * f;
          if (h > 0.6) {
            const o = [a[5], a[6]];
            const road = a[1] + (b[1] - a[1]) * f;
            const foot = [a[0] + (b[0] - a[0]) * f - o[0] * 0.12, road + h, a[2] + (b[2] - a[2]) * f - o[1] * 0.12];
            let u = under(foot[0], foot[1], foot[2], ov, 0.4, KIT_H + 0.5);
            for (const k of [0.5, 1]) if (Number.isNaN(u)) u = under(foot[0] - o[0] * KIT_ARM * k, foot[1], foot[2] - o[1] * KIT_ARM * k, ov, KIT_H - 1.5, KIT_H + 0.5);
            if (!Number.isNaN(u)) {
              let uh = NaN;
              for (const k of [1.14, 0.5, 0]) if (Number.isNaN(uh)) uh = under(foot[0] - o[0] * (KIT_ARM + 0.3) * k, road, foot[2] - o[1] * (KIT_ARM + 0.3) * k, ov, 0.4, 40);
              if (!Number.isNaN(uh) && uh - road >= HANG_MIN) deckLamps.hung++; else deckLamps.leftOut++;
            } else {
              deckLamps.placed++;
              let hit = null;
              for (const [x, z, from] of [[foot[0], foot[2], 0.4], [foot[0] - o[0] * KIT_ARM, foot[2] - o[1] * KIT_ARM, KIT_H - 1.5]]) {
                for (const s2 of at(x, z, 'drawn')) {
                  const dy = s2.y - foot[1];
                  if (dy > from && dy < KIT_H + 0.5 && (!hit || dy < hit.dy)) hit = { dy, mat: s2.mat };
                }
              }
              if (hit) {
                deckLamps.throughDeck++;
                deckLamps.byMat[hit.mat] = (deckLamps.byMat[hit.mat] ?? 0) + 1;
                if (deckLamps.worst.length < 8) deckLamps.worst.push({ at: foot.map((c) => Math.round(c * 10) / 10), over: Math.round(hit.dy * 10) / 10, mat: hit.mat, v });
              }
            }
          }
        }
      }
    }
  }
}

// ---- pylons and ground masts
const power = readJson(path.join(ROOT, 'game', 'data', 'power_telecom.json'));
const pylons = { towers: 0, onRoad: 0, byMat: {}, worst: [] };
for (const [list, kinds] of [[power.towers, power.pylons], [power.telecom, power.telecomKinds]]) {
  for (const [kind, x, y, z, yaw] of list) {
    pylons.towers++;
    let bad = null;
    const half = kinds[kind].base / 2;
    // the leg square on bare ground only; its clear ring off roads, footways, decks and buildings
    for (const [fx, fz, ok] of [...squareGrid(x, z, yaw, half, 1).map((p) => [...p, SOFT]), ...squareGrid(x, z, yaw, half + PYLON_CLEAR_M, 1).map((p) => [...p, null])]) {
      for (const s of at(fx, fz, 'drawn')) if (ok ? !ok.has(s.mat) : KEEP_OFF.has(s.mat)) { bad = { mat: s.mat, d: Math.round(Math.hypot(fx - x, fz - z) * 10) / 10 }; break; }
      if (bad) break;
    }
    if (bad) {
      pylons.onRoad++;
      pylons.byMat[bad.mat] = (pylons.byMat[bad.mat] ?? 0) + 1;
      if (pylons.worst.length < 12) pylons.worst.push({ kind, at: [Math.round(x), Math.round(y), Math.round(z)], mat: bad.mat, fromCentreM: bad.d });
    }
  }
}

const res = { compositeHash: city.compositeHash, powerHash: power.compositeHash, seconds: Math.round((Date.now() - t0) / 100) / 10, lamps, deckLamps, pylons };
if (jsonOut) { fs.mkdirSync(path.dirname(jsonOut), { recursive: true }); fs.writeFileSync(jsonOut, JSON.stringify(res, null, 1)); }
console.log(`clearance (rule ${rule}): lamp poles ${lamps.placed} placed of ${lamps.candidates} kerb points, ${lamps.leftOverhead} left out under a deck; THROUGH A DECK ${lamps.throughDeck} ${JSON.stringify(lamps.byMat)}`);
for (const w of lamps.worst) console.log(`  pole at ${w.at.join(', ')} (${w.cls}): ${w.mat} ${w.over} m over its foot`);
console.log(`clearance: deck kit lamp poles ${deckLamps.placed}, soffit fittings ${deckLamps.hung}, left out ${deckLamps.leftOut}; POLE UNDER ANOTHER DECK ${deckLamps.throughDeck} ${JSON.stringify(deckLamps.byMat)}`);
for (const w of deckLamps.worst) console.log(`  ${w.v} lamp at ${w.at.join(', ')}: ${w.mat} ${w.over} m over its foot`);
console.log(`clearance: pylons and masts ${pylons.towers}; ON A ROAD, FOOTWAY OR DECK (legs + ${PYLON_CLEAR_M} m) ${pylons.onRoad} ${JSON.stringify(pylons.byMat)}`);
for (const w of pylons.worst) console.log(`  ${w.kind} at ${w.at.join(', ')}: ${w.mat} ${w.fromCentreM} m from its centre`);
console.log(`clearance: ${res.seconds} s`);
process.exit(lamps.throughDeck || deckLamps.throughDeck || pylons.onRoad ? 1 : 0);
