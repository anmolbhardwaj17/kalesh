// Look judge (P2-136, system audit S8 and S24, target system 7): pure logic of the blind review packet and its report.
// The CLI is harness/bin/judge.mjs; the agent is .claude/agents/look-judge.md; the formats are in
// harness/design/BENCHMARK.md "Look judge". What lives here: the zone's neighbours and the boundary views across each
// shared edge, the district transition belts a zone touches (STAGE2_DISTRICTS.md "Transitions between districts") and
// the drive across each as a chase camera at play speed, the walk view pick, the blind pairs, the checks of the judge's
// two answer files and the report they make.
// World metres: x east, z south (north is -Z), y up. Tiles are "x_z" of the 250 m grid (block tiles, the tile index's
// offset added), as in tools/walk/walk.mjs, whose raster, sight and player helpers this reuses.
import { K, cellAt, surfaceAt, sightBlocked, playerSpot, rng } from '../walk/walk.mjs';
import { LEDGER_CLASSES } from '../benchmark/ledger.mjs';
import { LINES, SEVERITIES } from '../benchmark/board.mjs';

/** A zone is a neighbour when one of its tiles is within this many tiles (8 way) of one of ours. */
export const NEIGHBOUR_TILES = 1;
/** A transition belt touches a zone when the other district has a zone within this many tiles (750 m). */
export const BELT_TILES = 3;
/** The boundary views: the camera this far back from the shared edge (first that stands on open ground, a footpath or a
 * road with a clear line), slid along the edge by `side`, looking `across` m past it, eye on foot. */
export const BOUNDARY = { back: [30, 20, 40, 12, 50], side: [0, 15, -15, 30, -30, 45, -45], across: 35, eyeH: 1.7, tH: 1.5, fov: 60, settle: 2.5 };
/** The transition drive: a chase camera on the road route, a frame every `everyS` at `kmh` (play speed in town), from
 * `inside` m into our zone to `inside` m into the other district's zone, at most `maxFrames` (the spacing grows). */
export const DRIVE = { kmh: 45, everyS: 0.5, maxFrames: 80, back: 8, eyeH: 3.2, ahead: 18, tH: 1.4, inside: 120, fov: 65, settle: 1.2, search: 120 };
/** Walk views in a packet by default (spread over the distances, both lights and the stops). */
export const WALK_VIEWS = 24;
/** Judge severities: the board's three plus `later` (owner 2026-11-18, decisions "The look-judge judges against what is
 * being built now"): a thing a later task brings, named with that task's id. Never a blocker, never final while open. */
export const JUDGE_SEVERITIES = [...SEVERITIES, 'later'];
const DONE_STATES = new Set(['done', 'cancelled', 'dropped', 'superseded']);

/**
 * The zone's scope: what is judged now and what comes later. `tasks`: the backlog's tasks ({ id, title, desc, accept,
 * status, agent }); a later task is an open builder task whose title, desc or accept names the zone id. `review`: the id of the task under
 * review (or null). Returns { stage, review: { id, title, accept } | null, later: [{ id, title }], rule }. Only ids,
 * titles and the reviewed task's acceptance get in: never notes, summaries or attempts.
 */
export function scopeOf({ zone, tasks = [], review = null }) {
  const re = new RegExp(`(^|[^\\w-])${String(zone.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w-]|$)`);
  const touches = (t) => re.test([t.title, t.desc, ...(t.accept || [])].join(' '));
  const r = review ? tasks.find((t) => t.id === review) : null;
  const later = tasks.filter((t) => t.id !== review && !DONE_STATES.has(t.status) && (t.agent || 'builder') === 'builder' && touches(t)).map((t) => ({ id: t.id, title: t.title })).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  return {
    stage: `${zone.state || 'blockout'} ${zone.tier || ''}`.trim(),
    review: r ? { id: r.id, title: r.title, accept: [...(r.accept || [])] } : null,
    later,
    rule: 'Fail a view only for what is in scope (the task under review) or already built. A missing thing that a later task brings is a finding of severity later with that task id: never a blocker, it does not change the view bar. Something in scope that is missing or wrong still fails. The zone is never final while a later finding stands.',
  };
}

/** An area counts for a zone when it covers this share of the zone's 25 m samples. */
export const AREA_SHARE = 0.1;

/** District names of the transitions table (STAGE2_DISTRICTS.md) to the block codes. */
export const DISTRICT_NAMES = {
  'purani dilli': 'PD', station: 'ST', cp: 'CP', 'connaught place': 'CP', ito: 'IT', 'ito and the riverfront': 'IT',
  'raisina and lutyens': 'RL', 'kashmere gate': 'KG', 'jamna paar': 'JP', 'south spine': 'SS', 'hauz khas and mehrauli': 'HM',
  'airport road': 'AR', gurugram: 'GG', ridge: 'RG', 'the ridge': 'RG',
};
export const districtCode = (name) => DISTRICT_NAMES[String(name || '').trim().toLowerCase()] || null;

const r2 = (v) => Math.round(v * 100) / 100;
const tileXZ = (t) => String(t).split('_').map(Number);
const okTiles = (z) => (z?.tiles || []).map(tileXZ).filter((p) => p.length === 2 && p.every(Number.isFinite));

/** Chebyshev distance in tiles between two zones (0 when they share a tile). */
export function tileDist(a, b) {
  let m = Infinity;
  for (const [x1, z1] of okTiles(a)) for (const [x2, z2] of okTiles(b)) m = Math.min(m, Math.max(Math.abs(x1 - x2), Math.abs(z1 - z2)));
  return m;
}

/** The neighbours of a zone: [{id, name, district, tier, dist}] within `reach` tiles, nearest first. */
export function neighboursOf(zone, zones, reach = NEIGHBOUR_TILES) {
  return (zones || []).filter((z) => z.id !== zone.id).map((z) => ({ id: z.id, name: z.name, district: z.district, tier: z.tier, dist: tileDist(zone, z) }))
    .filter((z) => z.dist <= reach).sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));
}

/**
 * Where a zone meets a neighbour: {point: [x, z], normal: [nx, nz] (from the zone into the neighbour), kind, edges}. The
 * shared tile edges (kind edge; the one nearest their middle), else a shared corner (corner), else a shared tile (overlap,
 * at its centre, the normal between the two zones' middles). geo: {size, offset} of the tile index.
 */
export function boundarySite(zone, nb, { size = 250, offset = [0, 0] } = {}) {
  const A = okTiles(zone), B = okTiles(nb);
  const W = (tx, tz) => [tx * size + offset[0], tz * size + offset[1]];
  const mid = (ts) => { const c = ts.map(([x, z]) => W(x + 0.5, z + 0.5)); return [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length]; };
  const edges = [], corners = [], shared = [];
  for (const [ax, az] of A) for (const [bx, bz] of B) {
    const dx = bx - ax, dz = bz - az;
    if (dx === 0 && dz === 0) shared.push([ax, az]);
    else if (Math.abs(dx) + Math.abs(dz) === 1) edges.push({ p: W(ax + 0.5 + dx / 2, az + 0.5 + dz / 2), n: [dx, dz] });
    else if (Math.abs(dx) === 1 && Math.abs(dz) === 1) corners.push({ p: W(ax + 0.5 + dx / 2, az + 0.5 + dz / 2), n: [dx / Math.SQRT2, dz / Math.SQRT2] });
  }
  const pick = (list, kind) => {
    const m = [list.reduce((s, e) => s + e.p[0], 0) / list.length, list.reduce((s, e) => s + e.p[1], 0) / list.length];
    const best = [...list].sort((a, b) => Math.hypot(a.p[0] - m[0], a.p[1] - m[1]) - Math.hypot(b.p[0] - m[0], b.p[1] - m[1]))[0];
    return { point: best.p.map(r2), normal: best.n, kind, edges: list.length };
  };
  if (edges.length) return pick(edges, 'edge');
  if (corners.length) return pick(corners, 'corner');
  if (shared.length) {
    const [ma, mb] = [mid(A), mid(B)];
    const l = Math.hypot(mb[0] - ma[0], mb[1] - ma[1]) || 1;
    return { point: W(shared[0][0] + 0.5, shared[0][1] + 0.5).map(r2), normal: [(mb[0] - ma[0]) / l, (mb[1] - ma[1]) / l], kind: 'overlap', edges: shared.length };
  }
  return null;
}

const STAND = new Set([K.OPEN, K.WALK, K.ROAD]);
const covered = (r, c) => !!r.deck && Number.isFinite(r.deck[c]) && r.deck[c] > (Number.isFinite(r.y[c]) ? r.y[c] : -Infinity) + 2;
const headingOf = (dx, dz) => { const h = Math.atan2(dx, -dz); return Math.round((h < 0 ? h + 2 * Math.PI : h) * 1000) / 1000; };

/**
 * A view across a boundary site: the camera `back` m on our side (dir 'out': in the zone looking into the neighbour;
 * 'in': the other way), on open ground, a footpath or a road not under a deck, looking `across` m past the line; the
 * least blocked try when none is clear. Null when no try stands anywhere (no raster there).
 */
export function poseAcross(r, site, dir = 'out', B = BOUNDARY) {
  const s = dir === 'out' ? 1 : -1;
  const n = [site.normal[0] * s, site.normal[1] * s];
  const t = [-n[1], n[0]];
  let best = null;
  for (const back of B.back) for (const side of B.side) {
    const cx = site.point[0] - n[0] * back + t[0] * side, cz = site.point[1] - n[1] * back + t[1] * side;
    const c = cellAt(r.grid, cx, cz);
    if (c < 0 || !STAND.has(r.cls[c]) || covered(r, c)) continue;
    const cg = surfaceAt(r, cx, cz);
    if (cg == null) continue;
    const tx = site.point[0] + n[0] * B.across + t[0] * side, tz = site.point[1] + n[1] * B.across + t[1] * side;
    const tg = surfaceAt(r, tx, tz) ?? cg;
    const cam = [cx, cg + B.eyeH, cz], target = [tx, tg + B.tH, tz];
    const h = headingOf(tx - cx, tz - cz);
    const player = playerSpot(r, cx, cz, h);
    if (!player) continue;
    const blocked = sightBlocked(r, cam, target);
    const cand = { dir, back, side, heading: h, cam: cam.map(r2), target: target.map(r2), camGround: r2(cg), eyeH: B.eyeH, player, blocked };
    if (!best || blocked < best.blocked) best = cand;
    if (blocked === 0) return best;
  }
  return best;
}

/** The shot job of a pose (harness/verify/scripts/benchmark_shots.js), like walk.mjs jobOf with its own fov and settle. */
export function poseJob(key, pose, hour, { fov = 60, settle = 2.5, pair = true } = {}) {
  return { key, hour, ground: true, eyeH: pose.eyeH, pos: [pose.cam[0], 0, pose.cam[2]], target: [pose.target[0], r2(pose.target[1] - pose.camGround - pose.eyeH), pose.target[2]], player: pose.player, pair, fov, settle };
}

/** The transitions table of STAGE2_DISTRICTS.md: [{from, to, fromCode, toCode, crosses, change}]. */
export function parseTransitions(md) {
  const text = String(md || '');
  const at = text.indexOf('## Transitions between districts');
  if (at < 0) return [];
  const rows = [];
  for (const line of text.slice(at).split('\n').slice(1)) {
    if (/^## /.test(line)) break;
    const m = /^\|([^|]+)\|([^|]+)\|([^|]+)\|\s*$/.exec(line.trim());
    if (!m || /^\s*-+\s*$/.test(m[1]) || /From, to/i.test(m[1])) continue;
    const [from, to] = m[1].split(/\s+to\s+/).map((s) => s.trim());
    if (!to) continue;
    rows.push({ from, to, fromCode: districtCode(from), toCode: districtCode(to), crosses: m[2].trim(), change: m[3].trim() });
  }
  return rows;
}

/**
 * The belts of the transitions table a zone touches: its district is one end and the other district has a zone within
 * `reach` tiles. { touched: [{id: 't01', from, to, crosses, change, other, otherName, dist}], far: [{from, to, dist}] }.
 */
export function beltsOf(zone, zones, rows, reach = BELT_TILES) {
  const touched = [], far = [];
  for (const row of rows || []) {
    const otherCode = row.fromCode === zone.district ? row.toCode : row.toCode === zone.district ? row.fromCode : null;
    if (!otherCode) continue;
    const near = (zones || []).filter((z) => z.district === otherCode).map((z) => ({ z, d: tileDist(zone, z) })).sort((a, b) => a.d - b.d || a.z.id.localeCompare(b.z.id))[0];
    if (near && near.d <= reach) touched.push({ id: `t${String(touched.length + 1).padStart(2, '0')}`, from: row.from, to: row.to, crosses: row.crosses, change: row.change, other: near.z.id, otherName: near.z.name, dist: near.d });
    else far.push({ from: row.from, to: row.to, dist: near ? near.d : null });
  }
  return { touched, far };
}

/** The drive's two ends: `inside` m back into our zone from its tile nearest the other zone, and as far into the other. */
export function driveEnds(zone, other, { size = 250, offset = [0, 0] } = {}, inside = DRIVE.inside) {
  let best = null;
  for (const [ax, az] of okTiles(zone)) for (const [bx, bz] of okTiles(other)) {
    const d = Math.hypot(bx - ax, bz - az);
    if (!best || d < best.d) best = { d, a: [(ax + 0.5) * size + offset[0], (az + 0.5) * size + offset[1]], b: [(bx + 0.5) * size + offset[0], (bz + 0.5) * size + offset[1]] };
  }
  if (!best) return null;
  const l = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
  const u = [(best.b[0] - best.a[0]) / l, (best.b[1] - best.a[1]) / l];
  return { a: [best.a[0] - u[0] * inside, best.a[1] - u[1] * inside].map(r2), b: [best.b[0] + u[0] * inside, best.b[1] + u[1] * inside].map(r2) };
}

/** The road cell nearest a point within `max` m (ring search), as its cell centre [x, z], or null. */
export function nearestRoad(r, x, z, max = DRIVE.search) {
  const g = r.grid;
  for (let d = 0; d <= max; d++) {
    let best = null;
    for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      const c = cellAt(g, x + dx * g.res, z + dz * g.res);
      if (c < 0 || r.cls[c] !== K.ROAD) continue;
      const dd = Math.hypot(dx, dz);
      if (!best || dd < best.dd) best = { dd, c };
    }
    if (best) return [g.x0 + ((best.c % g.w) + 0.5) * g.res, g.z0 + (Math.floor(best.c / g.w) + 0.5) * g.res];
  }
  return null;
}

/** The shortest road route between two points (8 way over road cells): [[x, z], ...] from a to b, or null. */
export function roadRoute(r, a, b) {
  const g = r.grid;
  const s = cellAt(g, a[0], a[1]), e = cellAt(g, b[0], b[1]);
  if (s < 0 || e < 0 || r.cls[s] !== K.ROAD || r.cls[e] !== K.ROAD) return null;
  const prev = new Int32Array(g.w * g.h).fill(-1);
  prev[s] = s;
  const q = new Int32Array(g.w * g.h);
  let head = 0, tail = 0;
  q[tail++] = s;
  while (head < tail) {
    const c = q[head++];
    if (c === e) break;
    const i = c % g.w, j = (c - i) / g.w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h) continue;
      const n = nj * g.w + ni;
      if (prev[n] !== -1 || r.cls[n] !== K.ROAD) continue;
      prev[n] = c;
      q[tail++] = n;
    }
  }
  if (prev[e] === -1) return null;
  const out = [];
  for (let c = e; ; c = prev[c]) { out.push([g.x0 + ((c % g.w) + 0.5) * g.res, g.z0 + (Math.floor(c / g.w) + 0.5) * g.res]); if (c === s) break; }
  return out.reverse();
}

/** Points every `step` m along a polyline: [{x, z, s}] (s the distance from the start), the last point kept. */
export function resample(line, step) {
  if (!line?.length) return [];
  const out = [{ x: line[0][0], z: line[0][1], s: 0 }];
  let s = 0, next = step;
  for (let i = 1; i < line.length; i++) {
    const [x0, z0] = line[i - 1], [x1, z1] = line[i];
    const L = Math.hypot(x1 - x0, z1 - z0);
    while (L > 0 && s + L >= next) { const t = (next - s) / L; out.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, s: next }); next += step; }
    s += L;
  }
  if (s - out[out.length - 1].s > step * 0.25) out.push({ x: line.at(-1)[0], z: line.at(-1)[1], s });
  return out;
}

/** The chase camera frames of a route: [{i, s, t, heading, cam, target, camGround, eyeH, player}] and the spacing. */
export function driveFrames(r, route, D = DRIVE) {
  // a cell route zigzags across the carriageway (8 way steps): drive its moving average over 21 m instead
  const fine = resample(route, 1);
  const W = 10;
  const smooth = fine.map((p, i) => {
    const lo = Math.max(0, i - W), hi = Math.min(fine.length - 1, i + W);
    let x = 0, z = 0;
    for (let k = lo; k <= hi; k++) { x += fine[k].x; z += fine[k].z; }
    return [x / (hi - lo + 1), z / (hi - lo + 1)];
  });
  route = smooth.length > 1 ? smooth : route;
  let length = 0;
  for (let i = 1; i < route.length; i++) length += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  const play = (D.kmh / 3.6) * D.everyS;
  const step = Math.max(play, length / Math.max(1, D.maxFrames - 1));
  const pts = resample(route, step);
  const at = (s) => { const p = pts.reduce((b, q) => (Math.abs(q.s - s) < Math.abs(b.s - s) ? q : b), pts[0]); return p; };
  const frames = pts.map((p, i) => {
    const a = at(p.s - 10), b = at(p.s + 10);
    let dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    let cx = p.x - dx * D.back, cz = p.z - dz * D.back;
    const c = cellAt(r.grid, cx, cz);
    if (c < 0 || !STAND.has(r.cls[c])) { cx = p.x; cz = p.z; }
    const cg = surfaceAt(r, cx, cz) ?? surfaceAt(r, p.x, p.z) ?? 0;
    const tx = p.x + dx * D.ahead, tz = p.z + dz * D.ahead;
    const tg = surfaceAt(r, tx, tz) ?? cg;
    const h = headingOf(dx, dz);
    return { i, s: r2(p.s), t: r2(p.s / (D.kmh / 3.6)), heading: h, cam: [cx, cg + D.eyeH, cz].map(r2), target: [tx, tg + D.tH, tz].map(r2), camGround: r2(cg), eyeH: D.eyeH, player: playerSpot(r, cx, cz, h) ?? [r2(cx - dx * 30), 0, r2(cz - dz * 30)] };
  });
  return { frames, length: r2(length), step: r2(step), seconds: r2(length / (D.kmh / 3.6)) };
}

/** Which areas of areas.geojson a zone covers: [{id, share}] over a 25 m sample grid, share at least AREA_SHARE. */
export function zoneAreas(rect, areaAt, share = AREA_SHARE) {
  const c = {};
  let n = 0;
  for (let x = rect.x0 + 12.5; x < rect.x1; x += 25) for (let z = rect.z0 + 12.5; z < rect.z1; z += 25) { n++; const a = areaAt(x, z); if (a) c[a] = (c[a] || 0) + 1; }
  return Object.entries(c).map(([id, k]) => ({ id, share: Math.round((k / Math.max(1, n)) * 100) / 100 })).filter((a) => a.share >= share).sort((a, b) => b.share - a.share);
}

/** Walk shot rows picked for a packet: up to n, spread evenly over each (distance, light) group and its stops. */
export function pickWalk(rows, n = WALK_VIEWS) {
  const list = (rows || []).filter((r) => r.shot);
  if (list.length <= n) return list;
  const groups = new Map();
  for (const r of list) { const k = `${r.d}_${r.light}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const keys = [...groups.keys()].sort();
  const per = Math.floor(n / keys.length);
  let extra = n - per * keys.length;
  const out = [];
  keys.forEach((k, gi) => {
    const g = groups.get(k).sort((a, b) => a.stop - b.stop);
    const want = Math.min(g.length, per + (extra-- > 0 ? 1 : 0));
    const stride = g.length / want;
    for (let i = 0; i < want; i++) out.push(g[Math.min(g.length - 1, Math.floor(i * stride + ((gi % 2) * stride) / 2))]);
  });
  return [...new Set(out)].sort((a, b) => a.stop - b.stop || a.d - b.d || a.light.localeCompare(b.light));
}

/** For each pair, whether the candidate is shown as b (true) or a (false): seeded, so a packet rebuilds the same. */
export function blindOrder(n, seed) {
  const rand = rng(seed);
  return Array.from({ length: n }, () => rand() < 0.5);
}

/** A seeded shuffle (Fisher-Yates): a new array of the same items. */
export function shuffle(list, seed) {
  const rand = rng(seed);
  const out = [...(list || [])];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The numbered headings of WORLD_LOGIC.md ("1. Light and shadow" ...): every one is answered in a report. */
export function logicHeadings(md) {
  return String(md || '').split('\n').map((l) => /^## (\d+\. .+?)\s*$/.exec(l)).filter(Boolean).map((m) => m[1]);
}

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isBool = (v) => v === true || v === false;
const isScore = (v) => typeof v === 'number' && v >= 0 && v <= 10 && Math.round(v * 2) === v * 2;

/** Problems of compare.json against the packet's pairs ([] when every pair is answered). */
export function checkCompare(compare, pairs) {
  const out = [];
  const got = new Map((compare?.pairs || []).map((p) => [p.id, p]));
  for (const p of pairs || []) {
    const c = got.get(p.id);
    if (!c) { out.push(`pair ${p.id}: not answered`); continue; }
    if (!['a', 'b', 'same'].includes(c.closer)) out.push(`pair ${p.id}: closer is a, b or same (which picture is closer to the target)`);
    if (!isText(c.weakest?.a) || !isText(c.weakest?.b)) out.push(`pair ${p.id}: weakest.a and weakest.b name where each picture is weakest`);
  }
  for (const id of got.keys()) if (!(pairs || []).some((p) => p.id === id)) out.push(`pair ${id} is not in the packet`);
  return out;
}

/**
 * Problems of judgement.json against the packet ([] when it can be recorded). packet: {views: [{id}], boundaries: [{id,
 * shots}], transitions: [{id, frames}], objects: [{id}], headings, missing: [{what, blocksFinal}], shotKeys}.
 */
export function checkJudgement(j, packet) {
  const out = [];
  if (!j || typeof j !== 'object') return ['judgement.json is missing or not an object'];
  const viewIds = new Set((packet.views || []).map((v) => v.id));
  const known = new Set([...viewIds, ...(packet.boundaries || []).map((b) => b.id), ...(packet.transitions || []).map((t) => t.id), ...(packet.shotKeys || [])]);
  const views = new Map((j.views || []).map((v) => [v.id, v]));
  for (const v of packet.views || []) {
    const a = views.get(v.id);
    if (!a) { out.push(`view ${v.id}: not answered`); continue; }
    if (!isBool(a.bar)) out.push(`view ${v.id}: bar is true or false (does it meet the final bar)`);
    if (!isText(a.weakest)) out.push(`view ${v.id}: weakest names where it is weakest`);
  }
  for (const id of views.keys()) if (!viewIds.has(id)) out.push(`view ${id} is not in the packet`);
  (j.findings || []).forEach((f, i) => {
    const at = `finding ${i + 1}`;
    if (!known.has(f.view)) out.push(`${at}: view ${f.view} is not in the packet`);
    if (!LEDGER_CLASSES.includes(f.class)) out.push(`${at}: class ${f.class} is not a ledger class (${LEDGER_CLASSES.join(', ')})`);
    if (!JUDGE_SEVERITIES.includes(f.severity)) out.push(`${at}: severity is ${JUDGE_SEVERITIES.join(', ')}`);
    if (f.severity === 'later') {
      const ids = (packet.scope?.later || []).map((t) => t.id);
      if (!ids.includes(f.task)) out.push(`${at}: a later finding names the later task that brings it (task: ${ids.length ? ids.join(', ') : 'none planned for this zone, so it is not later'})`);
    }
    if (!isText(f.note)) out.push(`${at}: note says what and where`);
  });
  if (j.verdict === 'final' && (j.findings || []).some((f) => f.severity === 'later')) out.push('verdict final with a later finding: the zone is not final while something planned for it is still missing');
  const logic = new Map((j.logic || []).map((l) => [l.heading, l]));
  for (const h of packet.headings || []) {
    const l = logic.get(h);
    if (!l) { out.push(`WORLD_LOGIC "${h}": not answered`); continue; }
    if (!isBool(l.ok) || !isText(l.answer)) out.push(`WORLD_LOGIC "${h}": ok (true or false) and an answer`);
  }
  const objIds = new Set((packet.objects || []).map((o) => o.id));
  (j.objects || []).forEach((o, i) => {
    const at = `object ${i + 1} (${o.id})`;
    if (!objIds.has(o.id)) out.push(`${at}: not a catalog object of this packet`);
    if (o.view !== undefined && !known.has(o.view)) out.push(`${at}: view ${o.view} is not in the packet`);
    const s = Object.entries(o.scores || {});
    if (!s.length) out.push(`${at}: scores per line`);
    for (const [k, v] of s) { if (!LINES.includes(k)) out.push(`${at}: ${k} is not a scorecard line`); else if (!isScore(v)) out.push(`${at}: ${k} is 0 to 10 in halves`); }
  });
  const bmap = new Map((j.boundaries || []).map((b) => [b.id, b]));
  for (const b of packet.boundaries || []) {
    const a = bmap.get(b.id);
    if (!b.shots) { if (a && a.pass === true) out.push(`boundary ${b.id}: not shot, so it cannot pass`); continue; }
    if (!a) { out.push(`boundary ${b.id} (${b.neighbour}): not answered`); continue; }
    if (!isBool(a.oneLevel) || !isBool(a.kitChange) || !isBool(a.pass) || !isText(a.note)) { out.push(`boundary ${b.id}: oneLevel, kitChange, pass (true or false) and a note`); continue; }
    if (a.pass !== (a.oneLevel && !a.kitChange)) out.push(`boundary ${b.id}: pass is true only with one fidelity level and no change of kit, palette or wear at the line`);
  }
  const tmap = new Map((j.transitions || []).map((t) => [t.id, t]));
  for (const t of packet.transitions || []) {
    const a = tmap.get(t.id);
    if (!t.frames) { if (a && a.pass === true) out.push(`transition ${t.id}: no drive frames, so it cannot pass`); continue; }
    if (!a) { out.push(`transition ${t.id} (${t.from} to ${t.to}): not answered`); continue; }
    if (![a.line, a.blend, a.marker, a.oneCity, a.pass].every(isBool) || !isText(a.note)) { out.push(`transition ${t.id}: line, blend, marker, oneCity, pass (true or false) and a note`); continue; }
    if (a.pass !== (!a.line && a.blend && a.marker && a.oneCity)) out.push(`transition ${t.id}: pass is true only with no line, the 100 to 250 m blend, the marker present and one city feel`);
  }
  if (!['final', 'not_final'].includes(j.verdict)) out.push('verdict is final or not_final');
  if (!Array.isArray(j.reasons) || !j.reasons.length || !j.reasons.every(isText)) out.push('reasons: at least one plain line');
  if (j.verdict === 'final' && !out.length) {
    const why = finalBlocks(j, packet);
    if (why.length) out.push(`verdict final is not allowed: ${why.join('; ')}`);
  }
  return out;
}

/** What stops a final verdict in a valid judgement: views under the bar, blocker or gap findings, logic that fails,
 * boundaries or transitions that do not pass (or were not shot), inputs missing that a final verdict needs. */
export function finalBlocks(j, packet) {
  const why = [];
  const under = (j.views || []).filter((v) => v.bar !== true).map((v) => v.id);
  if (under.length) why.push(`${under.length} views under the bar (${under.slice(0, 5).join(', ')})`);
  const bad = (j.findings || []).filter((f) => f.severity === 'blocker' || f.severity === 'gap');
  if (bad.length) why.push(`${bad.length} blocker or gap findings`);
  const logic = (j.logic || []).filter((l) => l.ok !== true).map((l) => l.heading);
  if (logic.length) why.push(`WORLD_LOGIC fails: ${logic.join(', ')}`);
  const bmap = new Map((j.boundaries || []).map((b) => [b.id, b]));
  const bfail = (packet.boundaries || []).filter((b) => bmap.get(b.id)?.pass !== true).map((b) => `${b.id} (${b.neighbour})`);
  if (bfail.length) why.push(`boundary views not passed: ${bfail.join(', ')}`);
  const tmap = new Map((j.transitions || []).map((t) => [t.id, t]));
  const tfail = (packet.transitions || []).filter((t) => tmap.get(t.id)?.pass !== true).map((t) => `${t.id} (${t.from} to ${t.to})`);
  if (tfail.length) why.push(`transition drives not passed: ${tfail.join(', ')}`);
  const miss = (packet.missing || []).filter((m) => m.blocksFinal).map((m) => m.what);
  if (miss.length) why.push(`inputs a final verdict needs are missing: ${miss.join('; ')}`);
  return why;
}

const worstOf = (scores) => Object.entries(scores || {}).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0] || [null, null];

/**
 * The report (harness/data/judge/<zone>/<date>.json) from a valid compare.json and judgement.json. key (sealed, never in
 * the packet): {zone, name, build, dirty, inputs, baseline, pairs: [{id, view, candidate: 'a'|'b'}], views: [{id, kind,
 * source, light, d, flags}], boundaries, transitions, missing}. Comparisons are unblinded here: closer yes when the
 * judge picked the candidate's picture, no when it picked the last accepted state's or said same.
 */
export function makeReport({ key, compare, judgement, at }) {
  const pairOf = new Map((key.pairs || []).map((p) => [p.view, p]));
  const cmp = new Map((compare?.pairs || []).map((p) => [p.id, p]));
  const jv = new Map((judgement.views || []).map((v) => [v.id, v]));
  const views = (key.views || []).map((v) => {
    const p = pairOf.get(v.id);
    const c = p ? cmp.get(p.id) : null;
    const base = p ? (p.candidate === 'a' ? 'b' : 'a') : null;
    const a = jv.get(v.id) || {};
    return {
      id: v.id, kind: v.kind, source: v.source, light: v.light ?? null, d: v.d ?? null, flags: v.flags || [],
      closer: c ? (c.closer === p.candidate ? 'yes' : 'no') : null, same: c ? c.closer === 'same' : null,
      compare: c ? { pair: p.id, candidate: c.weakest[p.candidate], accepted: c.weakest[base] } : null,
      bar: a.bar ?? null, weakest: a.weakest ?? null,
    };
  });
  const jb = new Map((judgement.boundaries || []).map((b) => [b.id, b]));
  const jt = new Map((judgement.transitions || []).map((t) => [t.id, t]));
  const objects = (judgement.objects || []).map((o) => { const [line, min] = worstOf(o.scores); return { ...o, worst: line, min }; })
    .sort((a, b) => a.min - b.min || a.id.localeCompare(b.id));
  const closer = views.filter((v) => v.closer === 'yes').length;
  return {
    _doc: 'Look judge report (P2-136; format in harness/design/BENCHMARK.md "Look judge"). Written only by node harness/bin/judge.mjs record from the judge\'s compare.json and judgement.json. zones.mjs final reads zone, at, verdict, reasons, boundaries and transitions.',
    zone: key.zone, name: key.name, at, verdict: judgement.verdict, reasons: judgement.reasons,
    packet: key.packet, build: key.build, buildDirty: !!key.dirty, judge: key.inputs || {}, baseline: key.baseline || null,
    counts: { views: views.length, compared: views.filter((v) => v.closer !== null).length, closer, notCloser: views.filter((v) => v.closer === 'no').length, underBar: views.filter((v) => v.bar === false).length, findings: (judgement.findings || []).length },
    views,
    findings: judgement.findings || [],
    logic: (judgement.logic || []).map((l) => ({ heading: l.heading, ok: l.ok, answer: l.answer, ...(l.views ? { views: l.views } : {}) })),
    objects,
    boundaries: (key.boundaries || []).map((b) => { const a = jb.get(b.id) || {}; return { id: b.id, neighbour: b.neighbour, name: b.name, shots: b.shots || 0, oneLevel: a.oneLevel ?? null, kitChange: a.kitChange ?? null, pass: b.shots ? a.pass === true : false, note: a.note || (b.shots ? null : 'not shot') }; }),
    transitions: (key.transitions || []).map((t) => { const a = jt.get(t.id) || {}; return { id: t.id, from: t.from, to: t.to, crosses: t.crosses, other: t.other, frames: t.frames || 0, line: a.line ?? null, blend: a.blend ?? null, marker: a.marker ?? null, oneCity: a.oneCity ?? null, pass: t.frames ? a.pass === true : false, note: a.note || (t.frames ? null : 'no drive frames') }; }),
    missing: key.missing || [],
  };
}
