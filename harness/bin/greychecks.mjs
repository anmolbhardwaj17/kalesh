// The automatic checks of the grey test (P2-204, STAGE4_GREY_TEST.md "Automatic checks"): pure functions, no files.
// harness/bin/greytest.mjs --checks reads the reports and design files and calls these. Every row reads what an
// earlier grey task already measured (frame_bake.json, heights.json, edge_reach.json, drives.json, the latest
// grey_structures run); the two new checks (dead stretches, block sheet) are worked out here from the design data.
// A row: {name, result: 'pass' | 'fail' | 'report' | 'deferred' | 'missing', ok (true, false or null), detail,
// parts: [{id, ok, detail}], items: [the listed cells, stretches, crossings, legs, blocks], sources: [file names]}.
// ok null never fails the run (report-only rows and deferred rows); ok false does.

/** Speed classes of STAGE3_PLAY.md that count as drive-through road for dead stretches ("kind city and above"). */
export const DEAD_KINDS = ['express', 'fast', 'avenue', 'city'];
/** Limits of STAGE4 "Dead stretches": 600 m in the city, 900 m on an expressway. */
export const DEAD_LIMITS = { cityM: 600, expressM: 900 };
/** A beat of design_geo.mjs BEATS counts for road within this distance of it (the beats are hand placed in km). */
export const BEAT_RADIUS_M = 150;
/** The monsoon level of the Yamuna (design_geo.mjs HYDRO 'Loha Pul danger mark': trains stop above 205.3 m). */
export const MONSOON_LEVEL_M = 205.3;
/** A flagged flood place of HYDRO (kind 'flood' or 'danger') excuses road below the water within this distance. */
export const FLOOD_PLACE_M = 400;
/** The 250 m tile of the block sheet (block metres round India Gate, x east, z south). */
const TILE_M = 250;

const r0 = (v) => Math.round(v);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/** Game km (x east, y north) to block metres (x east, z south). */
export const kmToBlock = ([x, y]) => [x * 1000, -y * 1000];
/** Block metres to world metres (world = block + offset; lanes.json offset). */
export const blockToWorld = ([x, z], offset) => [x + offset[0], z + offset[1]];
/** The tile id of the block sheet for a point in block metres. */
export const tileOf = ([x, z]) => `${Math.floor(x / TILE_M)}_${Math.floor(z / TILE_M)}`;

function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
function lineLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
function pointInPoly([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The unit direction of a piece leaving node `n` (block metres), taken over its first 30 m. */
function leaving(piece, n) {
  const pts = piece.a === n ? piece.m : [...piece.m].reverse();
  const p0 = pts[0];
  let q = pts[pts.length - 1];
  let d = 0;
  for (let i = 1; i < pts.length; i++) { d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d >= 30) { q = pts[i]; break; } }
  const L = Math.hypot(q[0] - p0[0], q[1] - p0[1]) || 1;
  return [(q[0] - p0[0]) / L, (q[1] - p0[1]) / L];
}
const nameOf = (p) => (p.name || p.realName || '').trim();

/**
 * Strokes of the drive-through network: pieces of status `drive` and kind city or above (DEAD_KINDS), chained
 * through each node to the piece that runs on straightest (deflection under 45 degrees; the same name first). A node
 * where two strokes cross is not a break: the stroke runs on through it.
 * `network`: final_network.json ({nodes, pieces}, game km). Returns [{pieces: [ids], pts (block metres), kinds}].
 */
export function strokes(network) {
  // piece ids are not unique in final_network.json (one road id over several pieces): `uid` is the index
  const pieces = network.pieces.map((p, uid) => ({ ...p, uid })).filter((p) => p.status === 'drive' && DEAD_KINDS.includes(p.kind) && Array.isArray(p.pts) && p.pts.length >= 2)
    .map((p) => ({ ...p, m: p.pts.map(kmToBlock) }));
  const byNode = new Map();
  for (const p of pieces) for (const n of [p.a, p.b]) { if (!byNode.has(n)) byNode.set(n, []); byNode.get(n).push(p); }
  // at each node: pair the pieces that run on through it
  const next = new Map(); // `${id}@${node}` -> piece
  for (const [n, list] of byNode) {
    if (list.length < 2) continue;
    const pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a === b) continue;
      const da = leaving(a, n), db = leaving(b, n);
      const defl = 180 - (Math.acos(Math.max(-1, Math.min(1, da[0] * db[0] + da[1] * db[1]))) * 180) / Math.PI;
      if (defl > 45) continue;
      const same = nameOf(a) && nameOf(a) === nameOf(b) ? 0 : 1;
      pairs.push({ a, b, key: same * 1000 + defl });
    }
    pairs.sort((x, y) => x.key - y.key || x.a.uid - y.a.uid || x.b.uid - y.b.uid);
    const used = new Set();
    for (const { a, b } of pairs) {
      if (used.has(a.uid) || used.has(b.uid)) continue;
      used.add(a.uid); used.add(b.uid);
      next.set(`${a.uid}@${n}`, b); next.set(`${b.uid}@${n}`, a);
    }
  }
  const seen = new Set();
  const out = [];
  const walk = (start, fromNode) => {
    // follow the chain from `start`, entering it at `fromNode`
    const chain = [];
    let p = start, enter = fromNode;
    while (p && !seen.has(p.uid)) {
      seen.add(p.uid);
      const fwd = p.a === enter;
      chain.push({ p, fwd });
      const exit = fwd ? p.b : p.a;
      p = next.get(`${p.uid}@${exit}`);
      enter = exit;
    }
    return chain;
  };
  for (const p of pieces) {
    if (seen.has(p.uid)) continue;
    // go back to the start of its chain first (or round a loop once)
    let cur = p, enter = p.a;
    const back = new Set([p.uid]);
    for (;;) {
      const prev = next.get(`${cur.uid}@${enter}`);
      if (!prev || back.has(prev.uid) || seen.has(prev.uid)) break;
      back.add(prev.uid);
      enter = prev.a === enter ? prev.b : prev.a;
      cur = prev;
    }
    const chain = walk(cur, enter);
    const pts = [];
    for (const { p: q, fwd } of chain) {
      const m = fwd ? q.m : [...q.m].reverse();
      for (const v of m) if (!pts.length || Math.hypot(v[0] - pts[pts.length - 1][0], v[1] - pts[pts.length - 1][1]) > 0.01) pts.push(v);
    }
    out.push({ pieces: chain.map((c) => c.p.id), uids: chain.map((c) => c.p.uid), nodes: [chain[0].fwd ? chain[0].p.a : chain[0].p.b, ...chain.map((c) => (c.fwd ? c.p.b : c.p.a))], chain, pts });
  }
  return out;
}

/** Points every `step` metres along a line, each with its distance along. */
function samples(pts, step) {
  const out = [{ at: pts[0], s: 0 }];
  let s = 0, carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = step - carry;
    while (t <= L) { out.push({ at: [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L], s: s + t }); t += step; }
    carry = L - (t - step);
    s += L;
  }
  if (out[out.length - 1].s < s) out.push({ at: pts[pts.length - 1], s });
  return out;
}

/**
 * Open fast roads by design (owner 2026-11-17: "I feel there should be some open places where they can drive fast",
 * "Everything doesn't have to be congested"): expressways and fast roads (the national highways, the Ring Road and
 * Outer Ring Road), any road off the ground (flyovers, elevated roads, tunnels, bridges), Pushta Road, and the
 * Lutyens avenues (district RL and the avenue class). A long run on them is wanted, not a fault.
 */
export const FAST_NAMES = /\b(NH-?\d+|Ring Road|Pushta Road|flyover|elevated|tunnel|bridge|setu|Barapullah|expressway)\b/i;
export function fastByDesign(p) {
  return p.kind === 'express' || p.kind === 'fast' || p.kind === 'avenue' || (p.level || 0) !== 0 || p.d === 'RL' || FAST_NAMES.test(`${p.name || ''} ${p.realName || ''}`);
}

/**
 * Dead stretches (STAGE4, STAGE3_PLAY.md section 11): a run of drive-through road with nothing to see, pass under,
 * stop at or be stopped by. A beat is (1) a corridor beat of design_geo.mjs BEATS within BEAT_RADIUS_M of the road,
 * (2) a block of the block sheet (walkable, mission set or hero strip) whose tile the road passes through, (3) a
 * junction with a road of kind city or above that is not a slip (cls *_link) and leaves at 30 degrees or more, the
 * roundabout of the Lutyens avenues, or the junction where the road ends (three or more roads meet), (4) a change of
 * level along the road (a flyover's ramp foot, a tunnel mouth).
 * A run is the road between two beats (or a road end); it is listed when it is over 600 m, or 900 m when most of it
 * is kind express. A listed run goes in `fast` when most of it is open fast road by design (fastByDesign), else in
 * `candidates` (a district street with nothing on it: a note for the district build, not a fault). The two
 * carriageways of a divided road are one run (`carriageways: 2`). Nothing here fails: STAGE4 reports the row.
 * `beats`: [[road, x km, y km, what]]; `blocks`: block_sheet.json blocks. Returns {limits, runs: [...], dead: [...]}.
 */
export function deadStretches(network, beats, blocks, opts = {}) {
  const step = opts.stepM ?? 10;
  const beatR = opts.beatRadiusM ?? BEAT_RADIUS_M;
  const limits = { ...DEAD_LIMITS, ...(opts.limits || {}) };
  const beatPts = beats.map(([road, x, y, what]) => ({ road, what, at: kmToBlock([x, y]) }));
  const blockTiles = new Map();
  for (const b of blocks || []) if (['A', 'S', 'H'].includes(b.reach)) for (const t of b.tiles || []) if (!blockTiles.has(t)) blockTiles.set(t, b.id);
  // junction beats: nodes where a main road that is not a slip meets another at 30 degrees or more
  const main = network.pieces.map((p, uid) => ({ ...p, uid })).filter((p) => DEAD_KINDS.includes(p.kind) && !['backdrop', 'closed'].includes(p.status) && Array.isArray(p.pts) && p.pts.length >= 2)
    .map((p) => ({ ...p, m: p.pts.map(kmToBlock) }));
  const degree = new Map();
  for (const p of network.pieces) if (!['backdrop', 'closed'].includes(p.status)) for (const n of [p.a, p.b]) degree.set(n, (degree.get(n) || 0) + 1);
  const atNode = new Map();
  for (const p of main) for (const n of [p.a, p.b]) { if (!atNode.has(n)) atNode.set(n, []); atNode.get(n).push(p); }
  const out = [];
  for (const st of strokes(network)) {
    const own = new Set(st.uids);
    const marks = []; // {s, why}
    // (3) and (4) at the nodes along the stroke
    let s = 0;
    st.chain.forEach(({ p, fwd }, i) => {
      const enter = fwd ? p.a : p.b;
      if (i > 0) {
        const prev = st.chain[i - 1].p;
        if ((prev.level || 0) !== (p.level || 0)) marks.push({ s, why: `level ${prev.level || 0} to ${p.level || 0}` });
        const dir = leaving({ ...p, m: p.pts.map(kmToBlock) }, enter);
        const cross = (atNode.get(enter) || []).find((q) => {
          if (own.has(q.uid) || /_link$/.test(q.cls || '')) return false;
          const dq = leaving(q, enter);
          const ang = (Math.acos(Math.max(-1, Math.min(1, Math.abs(dir[0] * dq[0] + dir[1] * dq[1])))) * 180) / Math.PI;
          return ang >= 30;
        });
        if (cross) marks.push({ s, why: `junction with ${nameOf(cross) || cross.id}` });
      }
      s += lineLen(p.pts.map(kmToBlock));
    });
    const total = lineLen(st.pts);
    // (1) and (2) along the line
    for (const sm of samples(st.pts, step)) {
      const t = tileOf(sm.at);
      if (blockTiles.has(t)) marks.push({ s: sm.s, why: `block ${blockTiles.get(t)}` });
      for (const b of beatPts) if (Math.hypot(sm.at[0] - b.at[0], sm.at[1] - b.at[1]) <= beatR) marks.push({ s: sm.s, why: `beat: ${b.what}` });
    }
    marks.sort((a, b) => a.s - b.s);
    // the runs between beats
    // a stroke that ends at a junction (three or more roads that are not backdrop meet there) ends at a beat
    const endWhy = (n) => ((degree.get(n) || 0) >= 3 ? 'junction at its end' : 'road end');
    const cuts = [{ s: 0, why: endWhy(st.nodes[0]) }, ...marks, { s: total, why: endWhy(st.nodes[st.nodes.length - 1]) }];
    const kindAt = []; // [s0, s1, piece]
    { let a = 0; for (const { p } of st.chain) { const L = lineLen(p.pts.map(kmToBlock)); kindAt.push([a, a + L, p]); a += L; } }
    for (let i = 1; i < cuts.length; i++) {
      const s0 = cuts[i - 1].s, s1 = cuts[i].s;
      const len = s1 - s0;
      if (len < step) continue;
      let express = 0, fastM = 0; const names = new Map();
      for (const [a, b, p] of kindAt) {
        const o = Math.max(0, Math.min(b, s1) - Math.max(a, s0));
        if (!o) continue;
        if (p.kind === 'express') express += o;
        if (fastByDesign(p)) fastM += o;
        const nm = nameOf(p); if (nm) names.set(nm, (names.get(nm) || 0) + o);
      }
      const onExpress = express > len / 2;
      const limit = onExpress ? limits.expressM : limits.cityM;
      const name = [...names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      out.push({ road: name, lengthM: r0(len), limitM: limit, onExpress, list: fastM > len / 2 ? 'fast' : 'candidate', dead: len > limit, from: cuts[i - 1].why, to: cuts[i].why, pts: cut(st.pts, s0, s1), pieces: st.pieces });
    }
  }
  // the two carriageways of a divided road: one run
  const dead = out.filter((r) => r.dead).sort((a, b) => b.lengthM - a.lengthM);
  const kept = [];
  for (const r of dead) {
    const mid = r.pts[Math.floor(r.pts.length / 2)];
    const twin = kept.find((k) => Math.abs(k.lengthM - r.lengthM) <= Math.max(150, 0.3 * k.lengthM) && k.pts.some((q, i) => i > 0 && segDist(mid, k.pts[i - 1], q) <= 60));
    if (twin) { twin.carriageways = (twin.carriageways || 1) + 1; continue; }
    kept.push({ ...r, carriageways: 1 });
  }
  const runs = out.length;
  const listed = kept.map((r) => ({ ...r, pts: r.pts.map(([x, z]) => [r1(x), r1(z)]) }));
  const fast = listed.filter((r) => r.list === 'fast').map((r, i) => ({ id: `F${String(i + 1).padStart(2, '0')}`, ...r }));
  const candidates = listed.filter((r) => r.list === 'candidate').map((r, i) => ({ id: `C${String(i + 1).padStart(2, '0')}`, ...r }));
  return { limits, beatRadiusM: beatR, runs, runKm: r1(out.reduce((a, r) => a + r.lengthM, 0) / 1000), fast, candidates, dead: [...fast, ...candidates] };
}

/** The part of a line from s0 to s1 metres along it. */
function cut(pts, s0, s1) {
  const out = [];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lerp = (t) => [a[0] + ((b[0] - a[0]) * (t - s)) / (L || 1), a[1] + ((b[1] - a[1]) * (t - s)) / (L || 1)];
    if (s + L >= s0 && s <= s1) {
      if (!out.length) out.push(lerp(Math.max(s0, s)));
      if (s + L <= s1) out.push(b); else { out.push(lerp(s1)); break; }
    }
    s += L;
  }
  return out;
}

/** The fields every walkable block needs (STAGE2_DISTRICTS.md: purpose, anchor, schedule and one or more uses). */
export const BLOCK_FIELDS = ['purpose', 'anchor', 'schedule', 'uses'];
const filled = (v) => (Array.isArray(v) ? v.some((x) => String(x ?? '').trim()) : String(v ?? '').trim().length > 0);

/** Block sheet: every walkable block (reach A) with a purpose, an anchor, a schedule and one or more uses. */
export function blockSheetCheck(blocks) {
  const walkable = (blocks || []).filter((b) => b.reach === 'A');
  const missing = [];
  for (const b of walkable) {
    const lack = BLOCK_FIELDS.filter((f) => !filled(b[f]));
    if (lack.length) missing.push({ id: b.id, name: b.name || '', missing: lack });
  }
  return { blocks: (blocks || []).length, walkable: walkable.length, missingFields: missing.reduce((a, m) => a + m.missing.length, 0), missing };
}

/**
 * Water: no road below the monsoon level of the Yamuna inside the floodplain, except at the flagged places of
 * HYDRO (kind flood or danger). `stations`: [{id, x, z (block metres), h, deck}] from the elevation solve.
 * `floodplain`: polygon in game km; `places`: HYDRO rows. A deck (a bridge or a flyover) is over the water, not in it.
 */
export function waterCheck(stations, floodplain, places, opts = {}) {
  const level = opts.levelM ?? MONSOON_LEVEL_M;
  const near = opts.placeM ?? FLOOD_PLACE_M;
  const flagged = places.filter((p) => p[3] === 'flood' || p[3] === 'danger').map((p) => ({ name: p[0], at: kmToBlock([p[1], p[2]]) }));
  const poly = floodplain.map(kmToBlock);
  const below = new Map(); // strip id -> worst
  let inPlain = 0, excused = 0;
  for (const st of stations) {
    if (!pointInPoly([st.x, st.z], poly)) continue;
    inPlain++;
    if (st.deck || !(st.h < level)) continue;
    const place = flagged.find((f) => Math.hypot(f.at[0] - st.x, f.at[1] - st.z) <= near);
    if (place) { excused++; continue; }
    const w = below.get(st.id);
    if (!w || st.h < w.h) below.set(st.id, { strip: st.id, x: r0(st.x), z: r0(st.z), h: r2(st.h), underM: r2(level - st.h) });
  }
  const list = [...below.values()].sort((a, b) => b.underM - a.underM);
  return { levelM: level, flaggedPlaces: flagged.length, stationsInTheFloodplain: inPlain, excusedAtFlaggedPlaces: excused, stripsBelow: list.length, list };
}

/**
 * Bridges: the deck of every road bridge over the river stands above the monsoon level. `structures`: the records of
 * grey_structures.json (world metres, points [x, y, z]); `river`: design_geo.mjs RIVER (game km, widthKm).
 */
export function bridgeDecks(structures, river, offset, opts = {}) {
  const level = opts.levelM ?? MONSOON_LEVEL_M;
  const line = river.line.map((p) => blockToWorld(kmToBlock(p), offset));
  const half = (river.widthKm * 1000) / 2;
  const out = [];
  for (const s of structures) {
    if (!(s.layer > 0) || !Array.isArray(s.points)) continue;
    const over = s.points.filter((p) => line.some((q, i) => i > 0 && segDist([p[0], p[2]], line[i - 1], q) <= half));
    if (!over.length) continue;
    const low = Math.min(...over.map((p) => p[1]));
    out.push({ id: s.id, label: s.label, kind: s.kind, overTheRiverPoints: over.length, lowestDeckM: r2(low), aboveTheWaterM: r2(low - level), ok: low > level });
  }
  return out;
}

const KIND_OF = (txt) => { const m = /\[([^\]]+)\]/.exec(txt || ''); return m ? m[1] : null; };

/** The structure drives of the latest grey_structures run: {driven, of, blocked: [{id, kind, text}], beside, slow climbs}. */
export function structureRun(scenario) {
  if (!scenario) return null;
  const sum = scenario.summary || {};
  const reason = String(scenario.script?.reason || '');
  const blocked = (sum.blocked || []).map((t) => ({ id: String(t).split(' ')[0], kind: KIND_OF(t), text: String(t) }));
  const besideBlocked = (sum.beside?.blocked || []).map((t) => ({ id: String(t).split(' ')[0], text: String(t) }));
  const m = /the auto fell under (\d+) km\/h on (\d+) climbs?: ([^|]*)/.exec(reason);
  const slow = m ? m[3].split(';').map((x) => x.trim()).filter(Boolean) : [];
  const log = (scenario.script?.log || []).map(String);
  const slowest = log.find((l) => /slowest five climbs/.test(l));
  let slowestList = [];
  if (slowest) { try { slowestList = JSON.parse(slowest.slice(slowest.indexOf('['))); } catch { slowestList = []; } }
  return { ok: !!scenario.ok, structures: sum.structures ?? null, driven: sum.driven ?? null, blocked, closed: sum.closed || [], beside: { driven: sum.beside?.driven ?? null, blocked: besideBlocked }, slowClimbs: m ? Number(m[2]) : 0, minKmh: m ? Number(m[1]) : 30, slowListed: slow, slowestFive: slowestList };
}

const row = (name, ok, detail, extra = {}) => ({ name, result: ok === true ? 'pass' : ok === false ? 'fail' : 'report', ok, detail, parts: [], items: [], sources: [], ...extra });
const missingRow = (name, what) => ({ name, result: 'missing', ok: false, detail: `no ${what}`, parts: [], items: [], sources: [] });
const part = (id, ok, detail) => ({ id, ok, detail });
const inv = (frame, id) => (frame?.invariants || []).find((i) => i.id === id) || null;
const fromInv = (frame, id) => { const i = inv(frame, id); return i ? part(id, !!i.ok, i.detail) : part(id, false, 'not in frame_bake.json'); };
// a note of the frame bake (framestage.ts `note`): it is listed in `findings` only when it fails
const fromNote = (frame, id) => {
  const f = (frame?.findings || []).find((x) => x.id === id);
  if (f) return part(id, false, f.detail);
  const i = inv(frame, id);
  return i ? part(id, !!i.ok, i.detail) : part(id, true, 'not among the findings of the bake');
};
const allOk = (parts) => parts.every((p) => p.ok !== false);

/**
 * Every row of STAGE4 "Automatic checks", in its order. `r`: {frame, heights, edge, drives, structures (a scenario
 * result), structFixture, seamBaseline, dead, blockSheet, water, decks, deferred: {name: reason}}.
 */
export function checkRows(expected, r) {
  const rows = [];
  const H = r.heights, F = r.frame, E = r.edge, Dr = r.drives, S = structureRun(r.structures);
  const kinds = new Map((r.structFixture?.structures || []).map((s) => [s.id, s.kind]));
  const count = (pred) => [...kinds.values()].filter(pred).length;
  const build = {
    Ground: () => {
      if (!H || !F) return missingRow('Ground', 'heights.json or frame_bake.json');
      const g = H.ground || {};
      const seams = F.seams || null;
      const base = r.seamBaseline;
      const parts = [
        part('noise', g.noise ? !!g.noise.ok : false, g.noise ? `${g.noise.in25M} m in 25 m, ${g.noise.in100M} m in 100 m (limits ${g.noise.limits?.in25M} and ${g.noise.limits?.in100M})` : 'no ground noise in heights.json'),
        part('cell_steps', g.cellSteps ? g.cellSteps.over === 0 : false, g.cellSteps ? `${g.cellSteps.over} of ${g.cellSteps.cells} cells step over ${g.cellSteps.limitM} m (worst ${g.cellSteps.worstM} m)` : 'no cell steps in heights.json'),
        fromInv(F, 'FRAME-02.ground_seam'),
        fromInv(F, 'FRAME-18.road_under_ground'),
        fromInv(F, 'FRAME-19.ground_gaps'),
        seams ? part('seams', base ? seams.pairs <= base.pairs && seams.siteCount <= base.places : null, `${seams.pairs} see-through seam pairs in ${seams.siteCount} places${base ? `, recorded ${base.pairs} in ${base.places} (harness/data/seam_baseline.json, bake ${base.bake})` : ', no harness/data/seam_baseline.json here: reported, target 0'}`)
          : part('seams', null, 'not measured by this bake (frame_bake.json has no seams)'),
      ];
      const items = [...(g.noiseBySquareKm?.list || []).slice(0, 20).map((c) => ({ what: 'rough square km', ...c })), ...(g.cellSteps?.list || []).slice(0, 20).map((c) => ({ what: 'cell step', ...c }))];
      return row('Ground', allOk(parts), parts.filter((p) => p.ok === false).map((p) => `${p.id}: ${p.detail}`).join('; ') || 'the one ground within its limits', { parts, items, sources: ['heights.json', 'frame_bake.json'] });
    },
    'Road slope': () => {
      if (!H) return missingRow('Road slope', 'heights.json');
      const o = H.grade?.over || {};
      const open = (o.list || []).filter((x) => !x.exception);
      return row('Road slope', (o.open ?? open.length) === 0, `${H.grade?.stretches} stretches; ${o.count ?? 0} over the grade limits (main ${H.limits?.gradePct?.main}%, ramps ${H.limits?.gradePct?.ramp}%, lanes ${H.limits?.gradePct?.lane}%), ${o.explained ?? 0} explained, ${o.open ?? open.length} open`, { items: (o.list || []).slice(0, 40), sources: ['heights.json'] });
    },
    'Auto on ramps': () => {
      if (!S) return missingRow('Auto on ramps', 'grey_structures run (verify --only grey_structures)');
      return row('Auto on ramps', S.slowClimbs === 0, S.slowClimbs ? `the auto fell under ${S.minKmh} km/h on ${S.slowClimbs} climbs (the run lists ${S.slowListed.length})` : `the auto held ${S.minKmh} km/h or more on every climb; slowest: ${S.slowestFive[0] || 'none listed'}`, { items: S.slowListed.length ? S.slowListed : S.slowestFive, sources: [r.structuresFile] });
    },
    'Clear height': () => {
      if (!H) return missingRow('Clear height', 'heights.json');
      const c = H.clearance || {}, sh = c.short || {};
      return row('Clear height', (sh.open ?? 0) === 0, `${c.roadCrossings} road crossings (lowest ${c.minRoadM} m), ${c.roadOverRail} over rail (lowest ${c.minRoadOverRailM} m), ${c.tunnelStations} tunnel stations; ${sh.count ?? 0} short, ${sh.explained ?? 0} explained in height_exceptions.json, ${sh.open ?? 0} open`, { items: (sh.list || []).map((x) => ({ strip: x.strip, x: x.x, z: x.z, clearM: r2(x.value), limitM: x.limit, why: x.why, exception: x.exception ? String(x.exception).slice(0, 160) : undefined })), sources: ['heights.json'] });
    },
    'No step at a join': () => {
      if (!H || !F) return missingRow('No step at a join', 'heights.json or frame_bake.json');
      // one bake for the whole map (P2-243): a pilot road and the design road that goes on from it are strips of one
      // lane model, joined like any two strips; the old report had a join list of two bakes (FRAME-07.joins)
      const oneBake = (F.invariants || []).some((i) => i.id === 'FRAME-13.one_bake');
      const parts = oneBake
        ? [fromInv(F, 'FRAME-13.one_bake'), fromInv(F, 'FRAME-08.no_steps'), fromInv(F, 'FRAME-07.pilot_heights')]
        : [part('joins', (H.joins?.over ?? 1) === 0, `${H.joins?.count} joins with the pilot, worst ${H.joins?.worstM} m (limit ${H.joins?.limitM} m)`), fromInv(F, 'FRAME-07.joins'), fromInv(F, 'FRAME-08.no_steps')];
      return row('No step at a join', allOk(parts), parts.map((p) => p.detail).join('; '), { parts, items: (H.joins?.list || []).filter((j) => j.ok === false), sources: ['heights.json', 'frame_bake.json'] });
    },
    'Tunnel routes': () => {
      if (!S) return missingRow('Tunnel routes', 'grey_structures run');
      const b = S.blocked.filter((x) => x.kind === 'tunnel' || x.kind === 'underpass');
      const n = count((k) => k === 'tunnel' || k === 'underpass');
      return row('Tunnel routes', b.length === 0, `${n} tunnel and underpass drives, ${b.length} blocked`, { items: b.map((x) => x.text), sources: [r.structuresFile] });
    },
    'Flyover routes': () => {
      if (!S) return missingRow('Flyover routes', 'grey_structures run');
      const b = S.blocked.filter((x) => x.kind === 'flyover' || x.kind === 'viaduct');
      const n = count((k) => k === 'flyover' || k === 'viaduct');
      return row('Flyover routes', b.length === 0 && S.beside.blocked.length === 0, `${n} flyover and viaduct drives, ${b.length} blocked; at-grade route beside: ${S.beside.driven} driven, ${S.beside.blocked.length} blocked`, { items: [...b.map((x) => x.text), ...S.beside.blocked.map((x) => `beside: ${x.text}`)], sources: [r.structuresFile] });
    },
    'Map edge': () => {
      if (!E) return missingRow('Map edge', 'edge_reach.json');
      const c = E.counts || {};
      const push = E.push || null;
      const short = push ? (push.results || []).filter((x) => x && (x.ok === false || /short/.test(String(x.result || x.status || '')))) : [];
      const parts = [
        part('leaks', (E.edge?.leaks ?? 1) === 0, `${E.edge?.crossings} roads cross the edge, ${E.edge?.leaks} leaks`),
        E.edgeLeaks ? part('wall_gaps', E.edgeLeaks.open === 0, `${E.edgeLeaks.open} of ${E.edgeLeaks.drivable} drivable points of the edge line with no wall or barrier (${E.edgeLeaks.openM} m in ${E.edgeLeaks.placeCount} places, FRAME-23.edge_leaks)`) : part('wall_gaps', null, 'not measured by this bake (edge_reach.json has no edgeLeaks)'),
        part('exits', c.exits ? c.exits.built === c.exits.data : false, `exits ${c.exits?.built} built of ${c.exits?.data}`),
        part('closed_arms', c.closedArms ? c.closedArms.built === c.closedArms.data : false, `closed arms ${c.closedArms?.built} built of ${c.closedArms?.data}`),
        part('closures', c.closures ? c.closures.built === c.closures.data : false, `closures ${c.closures?.built} built of ${c.closures?.data}`),
        push ? part('push', !!push.ok, `grey_edges_push: ${Object.entries(push.tally || {}).map(([k, v]) => `${k} ${v}`).join(', ')}`) : part('push', null, 'grey_edges_push not merged into edge_reach.json (frameedges.ts --push)'),
      ];
      return row('Map edge', allOk(parts), parts.map((p) => p.detail).join('; '), { parts, items: [...(E.edge?.leakList || []), ...(E.edgeLeaks?.places || []).slice(0, 20).map((p) => ({ what: 'edge wall gap', ...p })), ...short.slice(0, 20)], sources: ['edge_reach.json'] });
    },
    Bridges: () => {
      if (!S) return missingRow('Bridges', 'grey_structures run');
      const b = S.blocked.filter((x) => x.kind === 'bridge' || x.kind === 'rail bridge');
      const n = count((k) => k === 'bridge' || k === 'rail bridge');
      const low = (r.decks || []).filter((d) => !d.ok);
      const parts = [part('driven', b.length === 0, `${n} bridge drives, ${b.length} blocked`), part('decks', r.decks ? low.length === 0 : null, r.decks ? `${r.decks.length} decks over the river, lowest ${r.decks.length ? Math.min(...r.decks.map((d) => d.lowestDeckM)) : '-'} m (water ${MONSOON_LEVEL_M} m), ${low.length} under` : 'no structure fixture')];
      return row('Bridges', allOk(parts), parts.map((p) => p.detail).join('; '), { parts, items: [...b.map((x) => x.text), ...low], extra: { decks: r.decks }, sources: [r.structuresFile, 'grey_structures.json'] });
    },
    Water: () => {
      if (!r.water) return missingRow('Water', 'elevation solve (data/frame/elevation.json, data/frame/lanes.json)');
      const w = r.water;
      return row('Water', w.stripsBelow === 0, `${w.stationsInTheFloodplain} road stations in the floodplain; ${w.stripsBelow} strips under the monsoon level ${w.levelM} m away from the ${w.flaggedPlaces} flagged places (${w.excusedAtFlaggedPlaces} stations at a flagged place); x, z of each strip are block metres round India Gate (world = block + lanes.json offset)`, { items: w.list.slice(0, 40), sources: ['data/frame/elevation.json', 'data/frame/lanes.json'] });
    },
    Reach: () => {
      if (!F || !E) return missingRow('Reach', 'frame_bake.json or edge_reach.json');
      const stubs = E.reach?.bareStubs || {};
      const parts = [fromNote(F, 'FRAME-16.lane_graph_reach'), fromNote(F, 'FRAME-17.reach_with_barriers'), part('bare_stubs', (stubs.count ?? 1) === 0, `${stubs.count} bare stubs`)];
      return row('Reach', allOk(parts), parts.map((p) => `${p.id}: ${p.ok ? 'ok' : `open: ${p.detail.slice(0, 260)}`}`).join('; '), { parts, items: (stubs.list || []).slice(0, 40), sources: ['frame_bake.json', 'edge_reach.json'] });
    },
    'Dead stretches': () => {
      const d = r.dead;
      if (!d) return missingRow('Dead stretches', 'final_network.json');
      // a report, never a fail (owner 2026-11-17: open places to drive fast are wanted)
      const item = ({ pts, pieces, ...x }) => ({ ...x, at: pts[Math.floor(pts.length / 2)], firstPiece: pieces[0] });
      const top = (l) => l.slice(0, 5).map((x) => `${x.road || 'unnamed'} ${x.lengthM} m`).join(', ') + (l.length > 5 ? ', ...' : '');
      return row('Dead stretches', null, `${d.runs} runs (${d.runKm} km of drive-through road of kind city and above); over ${d.limits.cityM} m (city) or ${d.limits.expressM} m (expressway) with no beat: ${d.fast.length} open fast runs by design (${top(d.fast)}) and ${d.candidates.length} city street candidates for the district build (${top(d.candidates)}). Reported, never failed (owner 2026-11-17). Item at is in block metres round India Gate (x east, z south)`, { items: [...d.fast.map(item), ...d.candidates.map(item)], fast: d.fast.length, candidates: d.candidates.length, sources: ['final_network.json', 'design_geo.mjs BEATS', 'block_sheet.json'] });
    },
    'Travel budget': () => {
      if (!Dr?.summary) return missingRow('Travel budget', 'drives.json (node harness/bin/greydrives.mjs)');
      const s = Dr.summary;
      const runs = s.endToEndByCar?.runs || [];
      const e2e = runs.filter((x) => x.driven);
      const offTarget = e2e.filter((x) => x.inTarget === false);
      // judged on the retimed legs (road map minutes) when the report has them, else on the sketch (decisions.md 2026-11-18)
      const med = s.autoLegsInThePilot?.medianPctRoadMap ?? s.autoLegsInThePilot?.medianPct;
      const sketch = s.autoLegsInThePilot?.medianPct;
      const parts = [
        part('end_to_end', e2e.length ? offTarget.length === 0 : false, e2e.length ? `end to end by car: ${e2e.map((x) => `${x.id} ${x.driven.min} min`).join(', ')} (target ${s.endToEndByCar.target}); ${runs.length - e2e.length} not driven` : 'no end to end run driven'),
        part('auto_20pct', med == null ? false : med < 20, `auto legs inside the pilot: median ${med}% over the ${s.autoLegsInThePilot?.medianPctRoadMap != null ? `retimed legs (${sketch}% over the sketch)` : 'design'} (decision point 20%)`),
        part('legs_over_budget', null, `${(s.travelBudget?.over || []).length} legs over the budget (${s.travelBudget?.rule}): reported, not failed (owner 2026-11-17)`),
      ];
      return row('Travel budget', allOk(parts), parts.map((p) => p.detail).join('; '), { parts, items: [...offTarget.map((x) => ({ what: 'end to end', ...x })), ...(s.travelBudget?.over || []).map((x) => ({ what: 'leg over budget', ...x }))], sources: ['drives.json'] });
    },
    'Block sheet': () => {
      const b = r.blockSheet;
      if (!b) return missingRow('Block sheet', 'block_sheet.json');
      return row('Block sheet', b.missingFields === 0 && b.walkable > 0, `${b.walkable} walkable blocks of ${b.blocks}; ${b.missingFields} missing fields (${BLOCK_FIELDS.join(', ')})`, { items: b.missing, sources: ['block_sheet.json'] });
    },
  };
  for (const e of expected) {
    const name = e.name;
    if (r.deferred && r.deferred[name]) { rows.push({ name, result: 'deferred', ok: null, detail: r.deferred[name], parts: [], items: [], sources: [] }); continue; }
    const f = build[name];
    rows.push(f ? f() : { name, result: 'missing', ok: false, detail: 'no check for this row', parts: [], items: [], sources: [] });
  }
  return rows;
}
