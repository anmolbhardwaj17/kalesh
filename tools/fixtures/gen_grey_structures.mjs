#!/usr/bin/env node
// Writes harness/data/fixtures/grey_structures.json: the drives of scenario grey_structures (P2-192), read from the
// lane graph of the frame tile set (game/world/tiles_frame/, `npm run bake -- frame`; tools/fixtures/lanegraph.mjs).
//   structures  every run of frame lane pieces on a level that is not 0 (a flyover, a bridge, a viaduct, a ramp deck:
//               layer above 0; an underpass or a tunnel: layer below 0), one per carriageway (the widest lane), each
//               in its own direction of travel: a divided road gives one run each way. The drive starts RUN_UP_M
//               before the structure and ends RUN_OUT_M after it. `climbs`: the stretches of the drive that rise 2 m
//               or more at 2.5 percent or more (the ramps: the auto must hold 30 km/h on them).
//   beside      for a run above the ground: the route at ground level from the start of the drive to its end, on
//               lanes of layer 0 only (the at-grade road beside the flyover); null with the reason when there is none
//               (a bridge over a river or a railway has none by design: the design's structure kind says so).
//   offroad     a line across the open ground of the Southern Ridge, the Yamuna floodplain and the landfill
//               (harness/design/map/roads/ground.json areas SRIDGE, KHADAR, LANDFILL), for an off-road car and a walker.
// World metres [x, y, z] (east +X, north -Z). Rerun after a frame bake that changes game/world/tiles_frame.hash:
//   node tools/fixtures/gen_grey_structures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allows, dirOf, readLaneGraph, thin, lengthOf } from './lanegraph.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles_frame');
const OUT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_structures.json');
const MODE = 'auto';
const RUN_UP_M = 150;
const RUN_OUT_M = 50;
/** The auto is 1.4 m wide: it keeps to lanes of this width or more where a wider one exists (m). */
const LANE_M = 2.4;
const CLIMB_RISE_M = 2;
const CLIMB_PCT = 2.5;
/** An at-grade route beside a flyover is at most this many times as long as the way over it with its reaches. */
const BESIDE_FACTOR = 2;
/** How far before and after a flyover its at-grade road may leave and come back (m). */
const BESIDE_REACH_M = 500;

if (!fs.existsSync(path.join(TILES, 'index.json'))) {
  console.log(`no frame tile set in ${path.relative(ROOT, TILES)}: run npm run bake -- frame first`);
  process.exit(1);
}
const { index, pieces } = readLaneGraph(TILES);
const [offX, offZ] = index.offset;
const lanesFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'frame', 'lanes.json'), 'utf8'));
const net = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'final_network.json'), 'utf8'));
const ground = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'ground.json'), 'utf8'));
const designById = new Map(net.pieces.map((p) => [p.id, p]));
// the barriers of the edge layer (exits, closed arms, the map edge, shut mouths and closures): a drive that runs into
// one ends there by design (the ISBT bridge deck, the ramps of an exit) and is listed, not driven
const edgesFile = path.join(TILES, 'edges.json');
const barriers = fs.existsSync(edgesFile) ? JSON.parse(fs.readFileSync(edgesFile, 'utf8')).sites.filter((x) => x.stops !== false && x.kind !== 'wall') : [];
/** The barrier a point list runs into: a site whose barrier line (its width across `dir`) the line crosses. */
function barrierOn(pts) {
  for (const b of barriers) {
    const half = Math.max(1.5, (b.w || 3) / 2);
    // across the barrier: the normal of its direction
    const nx = -b.dir[1];
    const nz = b.dir[0];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      if (Math.min(Math.hypot(p[0] - b.x, p[2] - b.z), Math.hypot(q[0] - b.x, q[2] - b.z)) > half + Math.hypot(q[0] - p[0], q[2] - p[2])) continue;
      if (Math.abs((p[1] + q[1]) / 2 - b.y) > 4) continue;
      // the segment crosses the barrier's plane within its width
      const dp = (p[0] - b.x) * b.dir[0] + (p[2] - b.z) * b.dir[1];
      const dq = (q[0] - b.x) * b.dir[0] + (q[2] - b.z) * b.dir[1];
      if (dp > 0 === dq > 0) continue;
      const t = dp / (dp - dq);
      const side = (p[0] + (q[0] - p[0]) * t - b.x) * nx + (p[2] + (q[2] - p[2]) * t - b.z) * nz;
      if (Math.abs(side) <= half) return `${b.kind} ${b.id}${b.name ? ` (${b.name})` : ''}`;
    }
  }
  return null;
}

// the one lane model (P2-243): a lane "s<strip>.<lane>:<stretch>" is a road of the final road map when its strip's
// edge is one (data/frame/frame_edges.json), else a road of the pilot's map data; "jf..." is a junction of the design
const frameEdgeIds = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'frame', 'frame_edges.json'), 'utf8')).edges));
const frameStrip = (id) => {
  const m = /^s(\d+)\./.exec(id);
  const s = m ? lanesFile.strips[Number(m[1])] : null;
  return s && frameEdgeIds.has(s.edge) ? s : null;
};
const isFrame = (p) => /^jf/.test(p.id) || frameStrip(p.id) !== null;
const usable = (p) => p && p.pts.length >= 2 && allows(p, MODE);
const prev = new Map();
for (const p of pieces.values()) for (const n of p.next) {
  const list = prev.get(n);
  if (list) list.push(p.id);
  else prev.set(n, [p.id]);
}
/** The strip of a lane piece of the final road map ("s<strip>.<lane>:<stretch>"), or null for a junction path or a pilot road. */
const stripOf = (id) => frameStrip(id);
/** The lanes at ground level beside a lane piece: the pieces of the same strip and stretch ("s<strip>.<lane>:<stretch>") of a road of the final road map, itself too. */
const byStretch = new Map();
for (const p of pieces.values()) {
  const m = /^(s\d+)\.\d+(:\d+)$/.exec(p.id);
  if (!m || !frameStrip(p.id) || p.kind !== 'lane' || p.layer !== 0 || p.pts.length < 2 || !allows(p, MODE)) continue;
  const key = m[1] + m[2];
  const list = byStretch.get(key);
  if (list) list.push(p.id);
  else byStretch.set(key, [p.id]);
}
/** Lanes at ground level on a 60 m grid, for the roads that run beside a drive (a service road, the other half of a split). */
const GRID = 60;
const grid = new Map();
for (const p of pieces.values()) {
  if (p.kind !== 'lane' || p.layer !== 0 || p.pts.length < 2 || !allows(p, MODE)) continue;
  const cells = new Set(p.pts.map((q) => `${Math.floor(q[0] / GRID)}_${Math.floor(q[2] / GRID)}`));
  for (const c of cells) {
    const list = grid.get(c);
    if (list) list.push(p);
    else grid.set(c, [p]);
  }
}
const headingOf = (p) => {
  const a = p.pts[0];
  const b = p.pts[p.pts.length - 1];
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(b[0] - a[0]) / l, (b[2] - a[2]) / l];
};
/** Lanes at ground level within BESIDE_SIDE_M of a piece that run its way (within 60 degrees). */
const BESIDE_SIDE_M = 45;
const nearLanes = (id) => {
  const p = pieces.get(id);
  if (!p) return [];
  const h = headingOf(p);
  const out = new Set();
  for (const q of [p.pts[0], p.pts[Math.floor(p.pts.length / 2)], p.pts[p.pts.length - 1]]) {
    const cx = Math.floor(q[0] / GRID);
    const cz = Math.floor(q[2] / GRID);
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (const o of grid.get(`${x}_${z}`) ?? []) {
      if (out.has(o.id)) continue;
      const g = headingOf(o);
      if (g[0] * h[0] + g[1] * h[1] < 0.5) continue;
      if (o.pts.some((r) => Math.hypot(r[0] - q[0], r[2] - q[2]) <= BESIDE_SIDE_M)) out.add(o.id);
    }
  }
  return [...out].sort();
};
const siblings = (id) => {
  const m = /^(s\d+)\.\d+(:\d+)$/.exec(id);
  return m ? byStretch.get(m[1] + m[2]) ?? [] : [];
};
/** The design piece of a strip: its edge id is the piece id, or a chain "<first>~<n>". */
const designOf = (strip) => (strip ? designById.get(String(strip.edge).split('~')[0]) ?? null : null);

// runs: chains of frame pieces off level 0, from a lane no such piece leads into
const raised = (p) => usable(p) && isFrame(p) && p.layer !== 0;
const starts = [...pieces.values()].filter((p) => raised(p) && p.kind === 'lane' && !(prev.get(p.id) ?? []).some((id) => raised(pieces.get(id)))).sort((a, b) => (a.id < b.id ? -1 : 1));
/** Is the step from lane piece `a` onto `b` a turn-back (the link at a dead end onto the lane that comes the other way: the headings differ by more than 120 degrees)? An auto cannot turn round in a 3.5 m lane, so a run-up never passes one (P2-230: S038 began on a dead-end service lane and stuck at its end). */
const turnsBack = (a, b) => {
  const pa = a.pts, pb = b.pts;
  if (pa.length < 2 || pb.length < 2) return false;
  const d1 = dirOf(pa[pa.length - 2], pa[pa.length - 1]);
  // a link path starts along the lane it leaves and turns within its own length: it is read at its end
  const link = b.kind === 'path' || b.len < 20;
  const d2 = link ? dirOf(pb[pb.length - 2], pb[pb.length - 1]) : dirOf(pb[0], pb[1]);
  return d1[0] * d2[0] + d1[1] * d2[1] < -0.5;
};
const best = (list, from) => list.slice().sort((a, b) => {
  // the lane that goes straight on, then the widest, then by id
  const dir = (p, q) => {
    const e = p.pts[p.pts.length - 1];
    const d = p.pts[p.pts.length - 2];
    // a junction path starts along the lane it leaves, whatever it turns to: it is judged by where it ends (P2-230:
    // a run-out took a turn of 140 degrees at a forecourt junction of Terminal 3 and the auto ran 8 m off it)
    const path = q.kind === 'path' && q.pts.length >= 2;
    const s = path ? q.pts[q.pts.length - 2] : q.pts[0];
    const t = path ? q.pts[q.pts.length - 1] : q.pts[1];
    const l1 = Math.hypot(e[0] - d[0], e[2] - d[2]) || 1;
    const l2 = Math.hypot(t[0] - s[0], t[2] - s[2]) || 1;
    return ((e[0] - d[0]) * (t[0] - s[0]) + (e[2] - d[2]) * (t[2] - s[2])) / (l1 * l2);
  };
  return Math.round((dir(from, b) - dir(from, a)) * 10) || (b.widthM >= LANE_M) - (a.widthM >= LANE_M) || (a.id < b.id ? -1 : 1);
})[0];
const runs = [];
for (const s of starts) {
  const ids = [s.id];
  const seen = new Set(ids);
  let p = s;
  for (;;) {
    // (a run ends at a turn-back: the lane that comes the other way is the other carriageway's run)
    const nexts = p.next.map((id) => pieces.get(id)).filter((q) => raised(q) && !seen.has(q.id) && !turnsBack(p, q));
    if (!nexts.length) break;
    p = best(nexts, p);
    ids.push(p.id);
    seen.add(p.id);
  }
  const strips = ids.map((id) => stripOf(id)).filter(Boolean);
  if (!strips.length) continue;
  const minW = Math.min(...ids.map((id) => pieces.get(id)).filter((q) => q.kind === 'lane').map((q) => q.widthM || 0));
  runs.push({ ids, first: strips[0].id, last: strips[strips.length - 1].id, minW, len: ids.reduce((n, id) => n + pieces.get(id).len, 0), layer: s.layer });
}
// one run per carriageway: of the runs that start on one strip, the one in the widest lane (then the longest)
const byStrip = new Map();
for (const r of runs) {
  const old = byStrip.get(r.first);
  if (!old || (r.minW >= LANE_M) > (old.minW >= LANE_M) || ((r.minW >= LANE_M) === (old.minW >= LANE_M) && r.len > old.len)) byStrip.set(r.first, r);
}
// a run whose pieces all lie in a longer run of the same lanes is that run's tail: left out
const kept = [...byStrip.values()].sort((a, b) => b.len - a.len).filter((r, i, all) => !all.slice(0, i).some((o) => r.ids.every((id) => o.ids.includes(id))));

/** Walks back from a piece along the lanes that lead into it, up to `m` metres: piece ids, nearest last. */
function approach(id, m) {
  const out = [];
  let p = pieces.get(id);
  let got = 0;
  const seen = new Set([id]);
  while (got < m) {
    // (a lane that both ways share is also named by the path that arrives at its far end, to be driven backwards:
    // only a piece that ends where this one starts leads into it. P2-230: the Terminal 3 underpass ramps were
    // entered at the wrong end, driven as one straight jump to their start, and turned round there)
    const cands = (prev.get(p.id) ?? []).map((x) => pieces.get(x)).filter((q) => usable(q) && !seen.has(q.id) && !turnsBack(q, p) && Math.hypot(q.pts[q.pts.length - 1][0] - p.pts[0][0], q.pts[q.pts.length - 1][2] - p.pts[0][2]) < 3);
    if (!cands.length) break;
    // the lane this one goes straight on from, wide enough where there is a choice
    const q = cands.sort((a, b) => (b.widthM >= LANE_M || b.kind !== 'lane') - (a.widthM >= LANE_M || a.kind !== 'lane') || (b.layer === 0) - (a.layer === 0) || b.len - a.len || (a.id < b.id ? -1 : 1))[0];
    out.unshift(q.id);
    seen.add(q.id);
    got += q.len;
    p = q;
  }
  return out;
}
function runOut(id, m) {
  const out = [];
  let p = pieces.get(id);
  let got = 0;
  const seen = new Set([id]);
  while (got < m) {
    const cands = p.next.map((x) => pieces.get(x)).filter((q) => usable(q) && !seen.has(q.id) && !turnsBack(p, q));
    if (!cands.length) break;
    p = best(cands, p);
    out.push(p.id);
    seen.add(p.id);
    got += p.len;
  }
  return out;
}
const pointsOf = (ids) => {
  const all = [];
  for (const id of ids) for (const q of pieces.get(id).pts) {
    const last = all[all.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) > 0.05) all.push(q);
  }
  return thin(all, 0.2);
};
/** The climbs of a point list: [{fromM, toM, riseM, meanPct}] along its length. */
function climbsOf(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const out = [];
  let lo = 0;
  let hi = 0;
  const close = () => {
    const rise = pts[hi][1] - pts[lo][1];
    const len = cum[hi] - cum[lo];
    if (rise >= CLIMB_RISE_M && len > 1 && (rise / len) * 100 >= CLIMB_PCT) out.push({ fromM: Math.round(cum[lo]), toM: Math.round(cum[hi]), riseM: Math.round(rise * 100) / 100, meanPct: Math.round((rise / len) * 1000) / 10 });
  };
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][1] > pts[hi][1]) hi = i;
    else if (pts[hi][1] - pts[i][1] > 0.3 || pts[i][1] < pts[lo][1]) {
      close();
      lo = i;
      hi = i;
    }
  }
  close();
  return out;
}
/** Dijkstra over `next` on pieces `accept` allows, from a to the nearest piece of the set `goal`, giving up past `maxM` metres. */
function routeOn(a, goal, accept, maxM) {
  const dist = new Map([[a, 0]]);
  const from = new Map();
  const open = [[0, a]];
  const done = new Set();
  let b = null;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [d, id] = open.splice(k, 1)[0];
    if (done.has(id)) continue;
    done.add(id);
    if (goal.has(id)) { b = id; break; }
    if (d > maxM) continue;
    for (const n of pieces.get(id).next) {
      const q = pieces.get(n);
      if (!q || done.has(n) || !usable(q) || !accept(q)) continue;
      const nd = d + q.len;
      if (nd < (dist.get(n) ?? Infinity)) {
        dist.set(n, nd);
        from.set(n, id);
        open.push([nd, n]);
      }
    }
  }
  if (b === null) return null;
  const ids = [b];
  while (ids[0] !== a) ids.unshift(from.get(ids[0]));
  return ids;
}

/** How much of a drive's start is left out when it begins on a lane that is born there (m): the length of a lane taper. */
const BORN_LANE_SKIP_M = 45;
/** The point list without its first `m` metres (unchanged when it is not at least four times as long). */
function skipStart(pts, m) {
  if (lengthOf(pts) < 4 * m) return pts;
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    if (s + l >= m) {
      const t = l ? (m - s) / l : 0;
      const p = pts[i - 1].map((v, k) => Math.round((v + (pts[i][k] - v) * t) * 1000) / 1000);
      return [p, ...pts.slice(i)];
    }
    s += l;
  }
  return pts;
}
const NO_GROUND_ROUTE = new Set(['bridge', 'viaduct', 'rail bridge']);
const structures = [];
for (const r of kept) {
  const before = approach(r.ids[0], RUN_UP_M);
  const after = runOut(r.ids[r.ids.length - 1], RUN_OUT_M);
  const ids = [...before, ...r.ids, ...after];
  // a drive that begins on a lane no lane leads into begins where that lane is born: a taper that opens from nothing
  // at the edge of the carriageway, with the barrier on its centre line (P2-230: the second ramp of the ISBT stack).
  // It starts BORN_LANE_SKIP_M further on, where the lane has its width
  const born = !before.length && !(prev.get(r.ids[0]) ?? []).some((x) => usable(pieces.get(x)));
  const pts = born ? skipStart(pointsOf(ids), BORN_LANE_SKIP_M) : pointsOf(ids);
  const strips = [...new Set(r.ids.map((id) => stripOf(id)).filter(Boolean))];
  const designs = strips.map((s) => designOf(s)).filter(Boolean);
  const named = designs.find((d) => d.structure?.name) ?? designs.find((d) => d.structure) ?? designs[0] ?? null;
  const kind = r.layer > 0 ? (named?.structure?.kind ?? 'flyover') : (named?.structure?.kind ?? 'underpass');
  const label = `${named?.structure?.name || named?.name || strips[0].name || strips[0].edge} (${strips[0].edge}${strips.length > 1 ? ` to ${strips[strips.length - 1].edge}` : ''})`;
  const rec = {
    id: `S${String(structures.length + 1).padStart(3, '0')}`, label, kind, layer: r.layer, status: designs.some((d) => d.status === 'closed') ? 'closed' : named?.status ?? null, barrier: barrierOn(pts), strips: strips.map((s) => s.id), lanes: r.ids.length,
    structureM: Math.round(r.len), lengthM: Math.round(lengthOf(pts)), runUpM: Math.round(before.reduce((n, id) => n + pieces.get(id).len, 0)), yRange: [Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[1]))].map((v) => Math.round(v * 100) / 100),
    climbs: climbsOf(pts), points: pts, beside: null, besideWhy: '',
  };
  if (r.layer > 0) {
    if (NO_GROUND_ROUTE.has(kind)) rec.besideWhy = `a ${kind}: no road at ground level beside it by design`;
    else if (!before.length || !after.length) rec.besideWhy = 'the drive has no lane before or after the structure to leave from or come back to';
    else {
      // the road at ground level beside the flyover: from a lane at ground level before it (the nearest one such a
      // route leaves from, looking back up to BESIDE_REACH_M: before the ramp leaves the road) to a lane at ground
      // level after it, on lanes of layer 0 that are not the drive's own
      // (the lane graph has no lane changes: the road beside leaves from a lane next to the drive's own, so every
      // lane of the same strip and stretch is a start, and every lane beside the lanes after the structure an end)
      const own = new Set(r.ids);
      const beside = (list) => [...new Set(list.flatMap((id) => [...siblings(id), ...nearLanes(id)]))].filter((id) => !own.has(id));
      const back = beside(approach(r.ids[0], BESIDE_REACH_M).reverse());
      const goal = new Set(beside(runOut(r.ids[r.ids.length - 1], BESIDE_REACH_M)));
      let way = null;
      for (const a of back) {
        if (goal.has(a)) continue;
        way = goal.size ? routeOn(a, goal, (q) => q.layer === 0 && !own.has(q.id), (r.len + 2 * BESIDE_REACH_M) * BESIDE_FACTOR) : null;
        if (way) break;
      }
      if (way) {
        const bp = pointsOf(way);
        rec.beside = { lengthM: Math.round(lengthOf(bp)), lanes: way.length, points: bp };
      } else rec.besideWhy = back.length && goal.size ? `no route on lanes at ground level from the ${back.length} lanes up to ${BESIDE_REACH_M} m before the structure to a lane after it` : 'no lane at ground level before or after the structure';
    }
  }
  structures.push(rec);
}

// the underpasses the design keeps under railway bridges (harness/data/designed_underpasses.json: Minto Bridge, Tilak
// Bridge, SPM Marg): dips of the pilot's roads on level 0, so no run above finds them. One drive per carriageway that
// passes within the underpass's radius, in its widest lane, from 150 m before the bridge.
const designedFile = path.join(ROOT, 'harness', 'data', 'designed_underpasses.json');
const designed = fs.existsSync(designedFile) ? JSON.parse(fs.readFileSync(designedFile, 'utf8')).underpasses : [];
const designedDrives = [];
for (const u of designed) {
  const ux = u.at[0] * 1000 + offX;
  const uz = -u.at[1] * 1000 + offZ;
  // the lane pieces under the bridge, the widest first, then the nearest
  const under = [...pieces.values()].filter((q) => q.kind === 'lane' && q.layer === 0 && usable(q) && q.widthM >= LANE_M).map((q) => ({ q, d: Math.min(...q.pts.map((t) => Math.hypot(t[0] - ux, t[2] - uz))) })).filter((x) => x.d <= u.radiusM / 2).sort((a, b) => b.q.widthM - a.q.widthM || a.d - b.d || (a.q.id < b.q.id ? -1 : 1));
  const taken = new Set();
  let n = 0;
  for (const { q } of under) {
    // one drive per carriageway: a piece of a strip and stretch another drive passed (any of its lanes) is that carriageway again
    const lanesOfStretch = (id) => [id, ...(/^(s\d+)\.\d+(:\d+)$/.test(id) ? [...pieces.keys()].filter((k) => k.replace(/\.\d+:/, '.:') === id.replace(/\.\d+:/, '.:')) : [])];
    if (lanesOfStretch(q.id).some((id) => taken.has(id))) continue;
    const before = approach(q.id, RUN_UP_M);
    const after = runOut(q.id, RUN_UP_M);
    const ids = [...before, q.id, ...after];
    for (const id of ids) for (const k of lanesOfStretch(id)) taken.add(k);
    const pts = pointsOf(ids);
    n++;
    const rec = {
      id: `U${String(designedDrives.length + 1).padStart(2, '0')}`, label: `${u.name}, carriageway ${n} (${q.id})`, kind: 'underpass', layer: -1, designed: u.id, status: 'open', barrier: barrierOn(pts), strips: [q.id.split('.')[0]], lanes: ids.length,
      structureM: Math.round(q.len), lengthM: Math.round(lengthOf(pts)), runUpM: Math.round(before.reduce((m, id) => m + pieces.get(id).len, 0)), yRange: [Math.min(...pts.map((t) => t[1])), Math.max(...pts.map((t) => t[1]))].map((v) => Math.round(v * 100) / 100),
      climbs: climbsOf(pts), points: pts, beside: null, besideWhy: '',
    };
    designedDrives.push(rec);
  }
  if (!n) console.log(`  designed underpass ${u.id}: no lane of ${LANE_M} m or more within ${u.radiusM / 2} m of its place`);
}
structures.push(...designedDrives);

// open ground: a line of 240 m through the label point of each area, turned until it stays inside the area's outline
const inRing = (p, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
const offroad = [];
for (const id of ['SRIDGE', 'KHADAR', 'LANDFILL']) {
  const a = ground.areas.find((x) => x.id === id);
  if (!a) continue;
  const inside = (p) => a.rings.some((r) => inRing(p, r));
  let line = null;
  for (let half = 0.12; half >= 0.03 && !line; half -= 0.03) {
    for (let k = 0; k < 12 && !line; k++) {
      const ang = (k * Math.PI) / 12;
      const pts = [];
      for (let t = -half; t <= half + 1e-9; t += 0.02) pts.push([a.labelAt[0] + Math.cos(ang) * t, a.labelAt[1] + Math.sin(ang) * t]);
      if (pts.every(inside)) line = pts;
    }
  }
  if (!line) {
    offroad.push({ id, name: a.name, error: 'no straight line of 60 m through the label point stays inside the area' });
    continue;
  }
  const world = line.map((q) => [Math.round((q[0] * 1000 + offX) * 10) / 10, 0, Math.round((-q[1] * 1000 + offZ) * 10) / 10]);
  offroad.push({ id, name: a.name, lengthM: Math.round(lengthOf(world)), car: world, walk: world.slice(0, 4) });
}

const out = {
  _doc: 'Drives of scenario grey_structures (P2-192), made by tools/fixtures/gen_grey_structures.mjs from the lane graph of the frame tile set. World metres [x, y, z]. structures: every run of frame lanes off level 0, one per carriageway, with the at-grade route beside each one above the ground and the climbs of the drive. Records with `designed` are the drives through the underpasses the design keeps under railway bridges (harness/data/designed_underpasses.json), one per carriageway. offroad: lines across the open ground of the Southern Ridge, the floodplain and the landfill.',
  bakeHash: index.bakeHash, mode: MODE, runUpM: RUN_UP_M,
  counts: { runs: runs.length, structures: structures.length, designedUnderpassDrives: designedDrives.length, above: structures.filter((s) => s.layer > 0).length, below: structures.filter((s) => s.layer < 0).length, withBeside: structures.filter((s) => s.beside).length, climbs: structures.reduce((n, s) => n + s.climbs.length, 0), driveM: structures.reduce((n, s) => n + s.lengthM + (s.beside?.lengthM ?? 0), 0) },
  structures, offroad,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');
// the spot drives (scenario grey_spot, minutes not an hour): only the sites a heights fix touches, a few hundred metres
// each: the designed underpasses, a flyover's ramp feet, the U-turn underpasses of Mathura Road (the deepest junctions
// under the ground), and a car and a walker across the place of the ground crack by NH-48 (P2-192, world -5999, 4911)
// P2-230: the sites the stitch repairs T34 and T35 mended (the NH-48 slip at Shankar Chowk, the Moti Bagh deck start)
const SPOT_SITES = [{ name: 'AIIMS flyover ramp feet', x: -839, z: 4189, r: 60, layer: 1 }, { name: 'Mathura Road U-turn underpasses', x: 1705, z: 1680, r: 150, layer: -1 },
  { name: 'NH-48 slip at Shankar Chowk (T34)', x: -5637, z: 5862, r: 15, layer: 1, maxM: 1400 }, { name: 'Moti Bagh flyover (T35)', x: -3030, z: 3075, r: 40, layer: 1 },
  { name: 'ISBT stack, the split of the two ramps (T38)', x: 993, z: -5622, r: 12, layer: 1, maxM: 1200 },
  // the junction arms held to one height (elevation/besidearms.ts): the Nizamuddin bridge head, Lala Lajpat Rai Path at the Oberoi flyover, the AIIMS flyover start, the flyover R1511
  { name: 'Nizamuddin bridge head', x: 3521, z: 1924, r: 20, layer: 1 }, { name: 'Lala Lajpat Rai Path', x: 1698, z: 2420, r: 12, layer: 1 }, { name: 'AIIMS flyover start', x: -1031, z: 4011, r: 12, layer: 1 }, { name: 'Flyover R1511', x: -6497, z: 6999, r: 12, layer: 1 },
  // the drives the generator mended: no turn-back in a run-up (R0636), straight on through a junction (the Terminal 3 underpass loops)
  { name: 'R0636 underpass', x: -6214, z: 6687, r: 20, layer: -1 }, { name: 'Terminal 3 underpass loops', x: -6440, z: 3850, r: 60, layer: -1 }, { name: 'Terminal 3 forecourt underpass', x: -6410, z: 3990, r: 25, layer: -1, maxM: 1600 },
  // P2-231: Loha Pul, the road deck under the rail's upper deck (the pilot's rail bridge end wall stood across it)
  { name: 'Loha Pul at Kashmere Gate', x: 2152, z: -4997, r: 25, layer: 1, maxM: 1200 }, // P2-218: both carriageways (S017 is 1036 m with its run-up, over the 1000 m of the other sites)
  // P2-239: the Mehmaanpur decks with their ramps and slips moved (repair T39), both carriageways; the far foot of the NH-48 flyover over Shankar Chowk (T40), both carriageways
  { name: 'Mehmaanpur flyover (T39)', x: -4810, z: 4086, r: 40, layer: 1 }, { name: 'NH-48 far foot at Cyber City (T40)', x: -6181, z: 6547, r: 30, layer: 1, maxM: 1600 }];
const spotStructures = structures.filter((s2) => s2.designed || SPOT_SITES.some((t) => Math.sign(s2.layer) === t.layer && s2.lengthM < (t.maxM ?? 1000) && s2.points.some((q) => Math.hypot(q[0] - t.x, q[2] - t.z) < t.r)));
const crack = { id: 'CRACK', name: 'The ground by NH-48 where the crack was (world -5999, 4911)', lengthM: 80, car: [-6040, -6020, -6000, -5980, -5960].map((x) => [x, 0, 4905]), walk: [-6040, -6020, -6000, -5980].map((x) => [x, 0, 4905]) };
const SPOT = path.join(ROOT, 'harness', 'data', 'fixtures', 'grey_spot.json');
fs.writeFileSync(SPOT, JSON.stringify({
  _doc: 'Spot drives of scenario grey_spot (P2-192): the records of grey_structures.json at the sites a heights fix touches (the designed underpasses, the AIIMS flyover ramp feet, the U-turn underpasses of Mathura Road) and a line across the place of the ground crack by NH-48. Made by tools/fixtures/gen_grey_structures.mjs with the full list.',
  bakeHash: index.bakeHash, mode: MODE, runUpM: RUN_UP_M,
  counts: { structures: spotStructures.length, driveM: spotStructures.reduce((n, s2) => n + s2.lengthM + (s2.beside?.lengthM ?? 0), 0) },
  structures: spotStructures, offroad: [crack],
}) + '\n');
console.log(`${path.relative(ROOT, SPOT)}: ${spotStructures.length} spot drives (${spotStructures.map((s2) => s2.id).join(' ')}), ${(spotStructures.reduce((n, s2) => n + s2.lengthM + (s2.beside?.lengthM ?? 0), 0) / 1000).toFixed(1)} km, and the crack site`);
for (const s of structures.filter((x) => x.barrier || x.status === 'closed')) console.log(`  ends at a barrier, not driven: ${s.id} ${s.label}: ${s.barrier ?? 'status closed in the design'}`);
console.log(`${path.relative(ROOT, OUT)}: bake ${index.bakeHash}; ${structures.length} structure drives (${out.counts.above} above the ground, ${out.counts.below} below) of ${runs.length} lane runs, ${out.counts.withBeside} with an at-grade route beside, ${out.counts.climbs} climbs, ${(out.counts.driveM / 1000).toFixed(1)} km to drive; open ground: ${offroad.map((o) => `${o.id} ${o.error ?? `${o.lengthM} m`}`).join(', ')}`);
for (const s of structures.filter((x) => x.layer > 0 && !x.beside)) console.log(`  no at-grade route: ${s.id} ${s.label} [${s.kind}]: ${s.besideWhy}`);
