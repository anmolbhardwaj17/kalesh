// P2-186 step 3: THE STITCH. One road map of the whole frame from the twelve district builds.
// Each district build (tools/roads_district.mjs <ID> <n> with STITCH_DUMP set) writes every piece it holds, with its line: the baked pilot streets, the pieces of the
// main network cut at its street mouths, the minor streets of the frame data, and what its table draws. A piece near a district line is held by two districts.
// This tool merges the twelve sets into one network, checks every district line, and writes:
//   roads/final_network.json   the final road map: every piece with its line, class, level, status, access and nodes; exits, arms, closures, gates, add patches, checks
//   roads/drive_times.json     (by tools/roads_times.mjs, which reads final_network.json)
// Rules: roads/ROAD_RULES.md section 21. Run: node harness/design/map/tools/roads_stitch.mjs <draft n> [--build]   (--build runs the twelve district builds first)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { mapDir, reportDir, here, dataRoot } from './svg.mjs';
import { DISTRICTS } from './design_geo.mjs';
import { EXITS, ARMS, LOOPS, edgePolygon } from './roads_edge_data.mjs';
import { gameName, FIXES, LEVEL_JUNCTIONS_KNOWN } from './roads_stitch_fixes.mjs';
import { laneTwoWay as laneSenseRule, noCarTwoWay as noCarSenseRule } from '../../../../tools/bake/roads/sense.mjs'; // P2-218: rule 21.5 is one function, shared with the pilot's lane model
import { GROUND_FIXES, closureBarrier } from './roads_ground.mjs'; // P2-215: the tracks of the open ground, and what spans the mouth of a closure (ROAD_RULES.md section 22)

const ver = process.argv[2] || '20';
const IDS = ['PD', 'ST', 'CP', 'IT', 'KG', 'RL', 'SS', 'JP', 'RG', 'HM', 'AR', 'GG'];
const dumpDir = path.join(reportDir, 'stitch_dump');
if (process.argv.includes('--build')) for (const id of IDS) { execFileSync('node', [path.join(here, 'roads_district.mjs'), id, ver], { env: { ...process.env, STITCH_DUMP: dumpDir }, stdio: ['ignore', 'ignore', 'inherit'] }); console.log('built', id); }

const r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const plen = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const K = (p) => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000); // a node is a point to the metre
const midOf = (p) => { const L = plen(p); let acc = 0; for (let i = 1; i < p.length; i++) { const d = dist(p[i], p[i - 1]); if (acc + d >= L / 2) { const t = d ? (L / 2 - acc) / d : 0; return [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])]; } acc += d; } return p[0]; };
const ownerOf = (p) => { const d = DISTRICTS.find((q) => inPoly(p, q.poly)); return d ? d.id : null; };
const EDGEP = edgePolygon();
const segDist = (p, a, b) => { const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (dist(a, b) ** 2 || 1e-12))); return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); };
const edgeDist = (p) => { let bd = 1e9; for (let i = 0; i < EDGEP.length; i++) bd = Math.min(bd, segDist(p, EDGEP[i], EDGEP[(i + 1) % EDGEP.length])); return bd; };

// ---------------------------------------------------------------- 1. read the twelve sets
const dumps = IDS.map((id) => JSON.parse(fs.readFileSync(path.join(dumpDir, id + '.json'), 'utf8')));
const OWN = /^[A-Z]{2}-[A-Z]+\d+/; // a piece only its own district holds: a drawn street, a U-turn gap
let raw = [];
for (const D of dumps) {
  for (const e of D.edges) { if (!e.p || e.p.length < 2) continue; raw.push({ ...e, d: D.id, p: e.p.map((q) => [r3(q[0]), r3(q[1])]), own: OWN.test(e.id) || !!e.added }); }
  for (const a of D.added || []) { if (!a.pts || a.pts.length < 2) continue; raw.push({ id: a.id, d: D.id, p: a.pts.map((q) => [r3(q[0]), r3(q[1])]), km: plen(a.pts), real: '', name: a.name || '', nameKind: 'invented', cls: 'residential', w: a.widthM || 3, oneway: false, lvl: 0, status: 'open', pattern: a.pattern || 'kucha', block: a.block || null, own: true, addedLane: true, court: a.court || null, why: a.why || null }); }
}
// ---------------------------------------------------------------- 1b. the main network is whole (rule 21.14, stitch pass 2)
// A district takes the main roads of its own ground. The district outlines do not tile the map: between the pilot and the Nizamuddin bridge, at Patel Chowk, north of
// Lala Lajpat Rai Path and at the Kashmere Gate strip there is ground no district holds, and a pilot district without the third source takes no main road at all.
// So a road of main_network.json that no district build holds, and that no kept piece already lies on, is added here as it is. Its end at the pilot outline is put on the
// baked road end it continues (within 4 m, as step 1 checked).
const netAdded = [];
{ const NET = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8')); const held = new Set(raw.map((e) => e.id));
  const live = raw.filter((e) => e.status !== 'cut'); const sg = new Map(); live.forEach((e, ei) => { for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; for (let x = Math.floor(Math.min(a[0], b[0]) / 0.05); x <= Math.floor(Math.max(a[0], b[0]) / 0.05); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / 0.05); y <= Math.floor(Math.max(a[1], b[1]) / 0.05); y++) { const c = x + '_' + y; if (!sg.has(c)) sg.set(c, []); sg.get(c).push([ei, i]); } } });
  const onAPiece = (q, lvl) => { const cx = Math.floor(q[0] / 0.05), cy = Math.floor(q[1] / 0.05); for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [ei, i] of sg.get(x + '_' + y) || []) { const e = live[ei]; if ((e.lvl || 0) === lvl && segDist(q, e.p[i - 1], e.p[i]) < 0.003) return true; } return false; };
  const bakedEnds = []; for (const e of live) if (!e.net && !e.frame && !e.minor && !e.own) bakedEnds.push(e.p[0], e.p[e.p.length - 1]);
  const polyDist = (p, poly) => { let bd = 1e9; for (let i = 0; i < poly.length; i++) bd = Math.min(bd, segDist(p, poly[i], poly[(i + 1) % poly.length])); return bd; };
  const nearestDistrict = (p) => ownerOf(p) || DISTRICTS.slice().sort((a, b) => polyDist(p, a.poly) - polyDist(p, b.poly))[0].id;
  for (const r of NET.roads) { if (held.has(r.id) || !r.pts || r.pts.length < 2) continue;
    // sample the line every 10 m: a road that a kept piece of the same level already lies on (the frame data of the Kashmere Gate strip holds the same roads) is not added
    let n = 0, cov = 0; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; const k = Math.max(1, Math.ceil(dist(a, b) / 0.01)); for (let j = 0; j <= k; j++) { n++; if (onAPiece([a[0] + (j / k) * (b[0] - a[0]), a[1] + (j / k) * (b[1] - a[1])], r.level || 0)) cov++; } }
    if (cov / n > 0.8) continue; // four fifths of it within 3 m of a kept piece: the same road. A ramp that leaves a road at a fork lies on it only for its first metres
    const p = r.pts.map((q) => [r3(q[0]), r3(q[1])]); (r.cut || []).forEach((c, i) => { if (c !== 'pilot') return; const q = i ? p[p.length - 1] : p[0]; let best = null, bd = 0.0045; for (const o of bakedEnds) { const d = dist(o, q); if (d < bd) { bd = d; best = o; } } if (best) { if (i) p[p.length - 1] = best; else p[0] = best; } });
    const real = r.name || r.osmName || ''; const name = gameName(real); const pattern = r.status === 'closed' ? 'closed deck' : r.cls === 'link' ? 'ramp' : r.cls === 'tertiary' ? 'street' : 'main road';
    const e = { id: r.id, d: nearestDistrict(p[Math.floor(p.length / 2)]), p, km: plen(p), real, cls: r.cls, w: r3(r.cls === 'link' ? 5 : Math.max(5, (r.oneway ? r.lanes : r.lanes * 2) * 3.4)), oneway: !!r.oneway, lvl: r.level || 0, net: true, osm: r.osmWay || null, netSource: r.source, netStatus: r.status, hand: !!r.hand, structure: r.structure || null, why: r.why || null, name, nameKind: name ? (r.source === 'invented' ? 'invented' : 'real') : '', block: null, pattern, status: r.status === 'closed' ? 'closed' : r.status === 'open' ? 'open' : 'drive', own: false, addedByTheStitch: 'a road of the main network that no district build held (rule 21.14)', coveredShare: Math.round((cov / n) * 100) };
    raw.push(e); netAdded.push(e); }
  // the baked pilot graph is whole too: a district takes the baked pieces within 60 m of its outline, and the outlines leave gaps inside the pilot (the Ring Road by
  // Raj Ghat, Ghata Masjid Road, the middle of Ansari Road, the far end of Bangla Sahib Road). A baked piece no district holds is added with the status of its class.
  const gFile = path.join(dataRoot, 'data/pilot_centre/graph_repaired.json');
  if (fs.existsSync(gFile)) { const G = JSON.parse(fs.readFileSync(gFile, 'utf8')); const MAINC = new Set(['trunk', 'primary', 'secondary']);
    // the repaired graph must be the whole pilot bake's (P2-191): a file left by a partial bake with other overrides lacks roads the lane model has, and gave 14 pieces more
    const lFile = path.join(dataRoot, 'data/pilot_centre/lanes.json'); if (fs.existsSync(lFile)) { const ge = new Set(G.edges.map((e) => e.id)); const strange = [...new Set(JSON.parse(fs.readFileSync(lFile, 'utf8')).strips.map((q) => q.edge).filter((id) => !id.startsWith('node/') && !ge.has(id)))]; if (strange.length) { console.error('STOP: data/pilot_centre/graph_repaired.json is not the whole pilot bake\'s: ' + strange.length + ' roads of lanes.json are not in it (' + strange.slice(0, 4).join(', ') + '). Run npm run bake -- pilot, or put the whole bake\'s file back.'); process.exit(1); } }
    for (const g of G.edges) { const cls = (g.road && g.road.cls) || 'path'; if (/^(footway|path|steps|cycleway|track)$/.test(cls) || held.has(g.id)) continue; const p = g.pts.map((q) => [r3(q.x / 1000), r3(-q.z / 1000)]); if (p.length < 2) continue;
      const main = MAINC.has(cls), street = cls === 'tertiary'; const real = g.name || ''; const name = main ? gameName(real) : ''; const w = g.road.width; const lvl = (g.pieces || []).some((q) => q.tunnel) ? -1 : (g.pieces || []).some((q) => q.bridge) ? 1 : 0;
      const e = { id: g.id, d: nearestDistrict(p[Math.floor(p.length / 2)]), p, km: plen(p), real, cls, w, oneway: !!g.oneway, lvl, name, nameKind: name ? 'real' : real ? 'unnamed in the game' : '', block: null, pattern: main ? 'main road' : street ? 'street' : /^(pedestrian|living_street|service)$/.test(cls) || w < 3 ? 'gali' : 'lane', status: main || street ? 'drive' : 'backdrop', own: false, addedByTheStitch: 'a baked piece of the pilot that no district build held (rule 21.14)' };
      raw.push(e); netAdded.push(e); } } }
const rawCount = raw.length, rawKm = raw.filter((e) => e.status !== 'cut').reduce((s, e) => s + plen(e.p), 0);

// ---------------------------------------------------------------- 2. cut every piece where another district cut it
// A junction of one district is a point on the line of the same piece in the next district. Every piece is cut at every end point of any piece that lies on its line.
const ends = new Map(), endIds = new Map(); for (const e of raw) for (const q of [e.p[0], e.p[e.p.length - 1]]) { ends.set(K(q), q); if (!endIds.has(K(q))) endIds.set(K(q), new Set()); endIds.get(K(q)).add(e.id); }
const grid = new Map(); const cell = (p) => Math.floor(p[0] / 0.05) + '_' + Math.floor(p[1] / 0.05);
for (const q of ends.values()) { const c = cell(q); if (!grid.has(c)) grid.set(c, []); grid.get(c).push(q); }
const near = (a, b) => { const out = []; const x0 = Math.floor(Math.min(a[0], b[0]) / 0.05), x1 = Math.floor(Math.max(a[0], b[0]) / 0.05), y0 = Math.floor(Math.min(a[1], b[1]) / 0.05), y1 = Math.floor(Math.max(a[1], b[1]) / 0.05); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (const q of grid.get(x + '_' + y) || []) out.push(q); return out; };
let cutsMade = 0; const pieces = [];
for (const e of raw) {
  // insert the end points of other pieces that lie on a segment of this one (a new T junction another district made), then cut at every vertex that is an end point
  const pts = [e.p[0]];
  for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const L = dist(a, b); const hits = [];
    if (L > 0.0015) for (const q of near(a, b)) { const t = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (L * L); if (t * L < 0.0012 || (1 - t) * L < 0.0012) continue; if (dist(q, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) < (endIds.get(K(q)).has(e.id) ? 0.003 : 0.0008)) hits.push([t, q]); } // a cut of the same road by another district may lie up to 3 m off this copy of its line
    hits.sort((x, y) => x[0] - y[0]); for (const [, q] of hits) if (K(q) !== K(pts[pts.length - 1])) pts.push(q); pts.push(b); }
  let s0 = 0; for (let i = 1; i < pts.length; i++) { if (i < pts.length - 1 && !ends.has(K(pts[i]))) continue; const p = pts.slice(s0, i + 1); if (i < pts.length - 1) cutsMade++; s0 = i; if (plen(p) < 0.0004) continue; pieces.push({ ...e, p, km: plen(p) }); }
}

// ---------------------------------------------------------------- 3. one copy of each piece: the district that owns the ground decides
const groups = new Map();
for (const e of pieces) { if (e.own) continue; const a = K(e.p[0]), b = K(e.p[e.p.length - 1]); const k = e.lvl + '|' + (a < b ? a + '|' + b : b + '|' + a); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
const rank = { open: 5, drive: 4, set: 3, closed: 2, backdrop: 1, cut: 0 };
const kept = pieces.filter((e) => e.own); let usableWins = 0, usableWinsKm = 0, dupDropped = 0, tombstones = 0, onlyNeighbour = 0, onlyNeighbourKm = 0, statusDiffers = 0; const statusDiffList = [];
for (const list of groups.values()) {
  // pieces between the same two nodes that differ in length by more than 3 m (or 3%) are different roads
  const fam = []; for (const e of list) { const me = midOf(e.p); const f = fam.find((q) => Math.abs(q[0].km - e.km) <= Math.max(0.003, 0.03 * e.km) && dist(midOf(q[0].p), me) < 0.004 && !!q[0].oneway === !!e.oneway && (!e.oneway || K(q[0].p[0]) === K(e.p[0]))); if (f) f.push(e); else fam.push([e]); }
  for (const f of fam) { const own = ownerOf(midOf(f[0].p)); const mine = f.filter((e) => e.d === own);
    let pick = mine.sort((a, b) => rank[b.status] - rank[a.status])[0];
    if (!pick) { pick = f.slice().sort((a, b) => rank[b.status] - rank[a.status])[0]; if (own && pick.status !== 'cut') { onlyNeighbour++; onlyNeighbourKm += pick.km; pick.onlyNeighbour = own; } }
    const st = new Set(f.filter((e) => e.status !== 'cut').map((e) => (e.status === 'open' || e.status === 'drive' ? 'usable' : e.status))); if (st.size > 1) { statusDiffers++; if (statusDiffList.length < 40) statusDiffList.push({ at: midOf(pick.p).map(r3), name: pick.name || pick.real || '', by: f.map((e) => e.d + ':' + e.status).join(' ') }); }
    // A district sees only its own ground: a piece near its line that hangs on the next district's roads looks like an island or a stub to it, and it shuts or cuts the piece.
    // The district that sees the piece joined is right. So where the copies disagree, a copy that can be used wins (rule 21.3).
    if (rank[pick.status] < 4) { const u = f.filter((e) => rank[e.status] >= 4).sort((a, b) => rank[b.status] - rank[a.status])[0]; if (u) { usableWins++; usableWinsKm += u.km; u.wonOver = pick.d + ':' + pick.status; pick = u; } }
    dupDropped += f.length - 1; if (pick.status === 'cut') { tombstones++; continue; } pick.heldBy = [...new Set(f.map((e) => e.d))]; kept.push(pick); }
}
const P = kept.filter((e) => e.status !== 'cut');

// ---------------------------------------------------------------- 3a. the repair table (stitch pass 2; tools/roads_stitch_fixes.mjs; rules 21.15 to 21.19)
// What a rule cannot know is mended here by hand, one entry per repair, each with its reason: a slip the squeeze took away, a road shut at a junction, a level the
// map data does not carry. Every entry is written to final_network.json (repairs.byTheTable) with what it touched. An entry that finds nothing is reported, never skipped.
const fixLog = [], groundLog = [], stitchClosures = [], stitchArms = [], stitchPatches = [];
const projOn = (q, e) => { let best = null; for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const L2 = dist(a, b) ** 2 || 1e-12; const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L2)); const c = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; const d = dist(q, c); if (!best || d < best.d) best = { d, i, c }; } return best; };
const splitP = (e, i, c) => { // cut piece e at point c on its segment i (between p[i-1] and p[i]): two pieces in P in place of one
  const q = [r3(c[0]), r3(c[1])]; const A = { ...e, p: e.p.slice(0, i).concat([q]) }, B = { ...e, p: [q].concat(e.p.slice(i)) }; A.km = plen(A.p); B.km = plen(B.p); if (A.km < 0.0004 || B.km < 0.0004) return q; P.splice(P.indexOf(e), 1, A, B); return q; };
const liveLvl = (e, lv) => e.status !== 'cut' && (lv == null || lv.includes(e.lvl || 0));
const matchPieces = (m) => P.filter((e) => (m.id instanceof RegExp ? m.id.test(e.id) : m.id == null || e.id === m.id) && (m.d == null || e.d === m.d) && (m.name == null || m.name.test((e.name || '') + '|' + (e.real || ''))) && (m.lvl == null || (e.lvl || 0) === m.lvl) && (!m.near || projOn(m.near, e).d < (m.r || 0.012)) && (!m.box || e.p.every((q) => q[0] >= m.box[0] && q[0] <= m.box[2] && q[1] >= m.box[1] && q[1] <= m.box[3])));
const snapPt = (q, o = {}) => { // where an end of a drawn piece lands: a junction that is there (15 m), else a new T junction on the nearest line (30 m), else where it is drawn
  if (o.free) return [r3(q[0]), r3(q[1])]; const lv = o.lvl || null; const ok = (e) => liveLvl(e, lv) && e !== o.self && (!o.onto || o.onto.test(e.id)) && (o.any || e.status === 'open' || e.status === 'drive');
  let best = null, bd = o.node == null ? 0.015 : o.node; for (const e of P) if (ok(e)) for (const p of [e.p[0], e.p[e.p.length - 1]]) { const d = dist(q, p); if (d < bd) { bd = d; best = p; } } if (best) return best;
  let bl = null; bd = o.line == null ? 0.03 : o.line; for (const e of P) if (ok(e)) { if (Math.abs(e.p[0][0] - q[0]) > 2.5 || Math.abs(e.p[0][1] - q[1]) > 2.5) continue; const pr = projOn(q, e); if (pr.d < bd) { bd = pr.d; bl = { e, ...pr }; } }
  if (bl) return splitP(bl.e, bl.i, bl.c); return [r3(q[0]), r3(q[1])]; };
const junctionAt = (x, lv, only) => { let n = 0; for (const e of P.slice()) { if (!liveLvl(e, lv) || (only && !only(e))) continue; if (Math.abs(e.p[0][0] - x[0]) > 2.5 || Math.abs(e.p[0][1] - x[1]) > 2.5) continue; const pr = projOn(x, e); if (pr.d > 0.004) continue; if (dist(pr.c, e.p[0]) < 0.003) { e.p[0] = [r3(x[0]), r3(x[1])]; n++; continue; } if (dist(pr.c, e.p[e.p.length - 1]) < 0.003) { e.p[e.p.length - 1] = [r3(x[0]), r3(x[1])]; n++; continue; } splitP(e, pr.i, x); n++; } return n; };
// a piece that starts and ends at one node and is shorter than 30 m is not a road: a knot left where a stitch piece was made a junction
const loopsRemoved = []; for (let i = P.length - 1; i >= 0; i--) { const e = P[i]; if (e.km < 0.03 && K(e.p[0]) === K(e.p[e.p.length - 1])) { loopsRemoved.push({ id: e.id, district: e.d, at: e.p[0], lengthM: Math.round(e.km * 1000) }); P.splice(i, 1); } }
for (const F of FIXES.concat(GROUND_FIXES)) { const log = { id: F.id, what: F.what, where: F.where, why: F.why, touched: [] }; (F.ground ? groundLog : fixLog).push(log); // the ground table (P2-215) is run like the repair table: its tracks are drawn pieces
  for (const op of F.ops) {
    if (op.drop) { const es = matchPieces(op.drop); for (const e of es) { P.splice(P.indexOf(e), 1); log.touched.push({ removed: e.id, name: e.name || e.real || '', lengthM: Math.round(e.km * 1000), from: e.p[0], to: e.p[e.p.length - 1] }); } if (!es.length) log.touched.push({ notFound: String(op.drop.id), near: op.drop.near }); }
    else if (op.shut) { const es = matchPieces(op.shut); for (const e of es) { e.wasStatus = e.status; e.status = op.status || 'backdrop'; e.shutBy = F.id + ': ' + (op.why || F.why); if (op.pattern) e.pattern = op.pattern; log.touched.push({ shut: e.id, name: e.name || e.real || '', lengthM: Math.round(e.km * 1000), was: e.wasStatus, now: e.status }); } if (!es.length) log.touched.push({ notFound: String(op.shut.id), near: op.shut.near }); }
    else if (op.set) { const es = matchPieces(op.set); for (const e of es) { const was = {}; for (const [k, v] of Object.entries(op.to)) { was[k] = e[k]; if (k === 'reverse') { if (v) e.p = e.p.slice().reverse(); } else e[k] = v; } e.setBy = F.id; log.touched.push({ set: e.id, name: e.name || e.real || '', lengthM: Math.round(e.km * 1000), to: op.to, was }); } if (!es.length) log.touched.push({ notFound: String(op.set.id), near: op.set.near }); }
    else if (op.closure) { stitchClosures.push({ district: op.d || ownerOf(op.closure) || '', at: op.closure, kind: op.kind, leadsInto: op.leadsInto, arm: op.arm || '', armRealName: op.armRealName || '', widthM: op.widthM || 7, by: F.id, ...(op.replaces ? { replaces: op.replaces } : {}) }); log.touched.push({ closureAt: op.closure, kind: op.kind, ...(op.replaces ? { replaces: op.replaces } : {}) }); }
    else if (op.arm) { stitchArms.push(op.arm); log.touched.push({ closedArm: op.arm[0], at: [op.arm[1], op.arm[2]] }); }
    else if (op.junction) { const n = junctionAt(op.junction, op.lvl || [0], op.only); log.touched.push({ junctionAt: op.junction, piecesJoined: n }); }
    else if (op.moveEnd) { const es = matchPieces({ ...op.moveEnd, near: op.moveEnd.from, r: op.moveEnd.r || 0.004 }).filter((e) => dist(e.p[0], op.moveEnd.from) < 0.004 || dist(e.p[e.p.length - 1], op.moveEnd.from) < 0.004); for (const e of es) { const atA = dist(e.p[0], op.moveEnd.from) < 0.004; const to = snapPt(op.moveEnd.to, { ...(op.moveEnd.snap || {}), self: e }); const cur = P.find((q) => q.id === e.id && q.p === e.p) || e; if (op.moveEnd.replace) { if (atA) cur.p[0] = to; else cur.p[cur.p.length - 1] = to; } else if (atA) cur.p.unshift(to); else cur.p.push(to); cur.km = plen(cur.p); log.touched.push({ endMoved: e.id, name: e.name || e.real || '', from: op.moveEnd.from, to, byM: Math.round(dist(op.moveEnd.from, to) * 1000) }); } if (!es.length) log.touched.push({ notFound: 'an end at', near: op.moveEnd.from }); }
    else if (op.add) { const a = op.add; const pts = a.pts.map((q) => [r3(q[0]), r3(q[1])]); pts[0] = snapPt(pts[0], a.a || {}); pts[pts.length - 1] = snapPt(pts[pts.length - 1], a.b || {});
      const e = { id: a.id, d: a.d || ownerOf(pts[Math.floor(pts.length / 2)]) || 'IT', p: pts, km: plen(pts), real: a.real || '', name: a.name || '', nameKind: a.name ? a.nameKind || 'real' : '', cls: a.cls || 'link', w: a.w || (a.cls && a.cls !== 'link' ? 7 : 5), oneway: a.oneway !== false, lvl: a.lvl || 0, status: a.status || 'drive', pattern: a.pattern || (!a.cls || a.cls === 'link' ? 'ramp' : a.cls === 'tertiary' ? 'street' : 'main road'), block: null, own: true, drawnByTheStitch: F.id + ': ' + (a.why || F.why), source: a.source || 'invented', ...(a.structure ? { structure: a.structure } : {}), ...(a.track ? { groundTrack: F.id } : {}), ...(a.ends ? { ends: a.ends } : {}) };
      P.push(e); stitchPatches.push({ district: e.d, id: e.id, kind: a.kind || 'drawn slip', name: e.name, source: e.source, pattern: e.pattern, widthM: e.w, lengthKm: r3(e.km), why: a.why || F.why }); log.touched.push({ added: e.id, name: e.name, lengthM: Math.round(e.km * 1000), from: pts[0], to: pts[pts.length - 1], oneway: e.oneway, level: e.lvl }); }
  } }
const ALLARMS = ARMS.concat(stitchArms);
// ---------------------------------------------------------------- 3a2. no crossing at one level (rule 21.16)
// Where a line of the design (a hand-drawn road, a drawn street, an added lane, a join piece) crosses another piece at ground level, the two meet at a junction there.
// Where the crossing lies within 25 m of the loose end of the design line, the line is cut back to the crossing: its mouth moves onto the junction.
// A crossing of two pieces of the map data is not touched here: their levels are set in the table.
const crossingsMended = [];
{ const sx = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], qx = d[0] - c[0], qy = d[1] - c[1]; const den = rx * qy - ry * qx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * qy - (c[1] - a[1]) * qx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [a[0] + t * rx, a[1] + t * ry] : null; };
  const design = (e) => !!(e.own || e.hand || e.addedLane || e.drawnByTheStitch || e.joinPiece);
  for (let pass = 0; pass < 3; pass++) { const g = new Map(); for (const e of P) for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; for (let x = Math.floor(Math.min(a[0], b[0]) / 0.05); x <= Math.floor(Math.max(a[0], b[0]) / 0.05); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / 0.05); y <= Math.floor(Math.max(a[1], b[1]) / 0.05); y++) { const c = x + '_' + y; if (!g.has(c)) g.set(c, []); g.get(c).push([e, i]); } }
    const hits = []; const seen = new Set(); for (const list of g.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) { const [a, i] = list[x], [b, j] = list[y]; if (a === b || (a.lvl || 0) !== 0 || (b.lvl || 0) !== 0 || !(design(a) || design(b))) continue; const X = sx(a.p[i - 1], a.p[i], b.p[j - 1], b.p[j]); if (!X) continue; if ([a.p[0], a.p[a.p.length - 1], b.p[0], b.p[b.p.length - 1]].some((q) => dist(q, X) < 0.003)) continue; const k = K(X); if (seen.has(k)) continue; seen.add(k); hits.push({ X: [r3(X[0]), r3(X[1])], a: a.id, b: b.id, an: a.name || a.real || a.pattern, bn: b.name || b.real || b.pattern, d: a.d }); }
    if (!hits.length) break;
    for (const h of hits) { const n = junctionAt(h.X, [0]); const cnt = new Map(); for (const e of P) for (const q of [e.p[0], e.p[e.p.length - 1]]) cnt.set(K(q), (cnt.get(K(q)) || 0) + 1);
      // the short tail of a design line beyond the crossing, if it ends in nothing, goes: the mouth has moved onto the junction
      let how = 'made a junction'; for (const e of P.slice()) { if (!design(e) || e.km > 0.025) continue; const atA = K(e.p[0]) === K(h.X), atB = K(e.p[e.p.length - 1]) === K(h.X); if (!atA && !atB) continue; const far = atA ? e.p[e.p.length - 1] : e.p[0]; if (cnt.get(K(far)) === 1) { P.splice(P.indexOf(e), 1); how = 'the mouth of ' + (e.name || e.id) + ' moved onto the junction (a tail of ' + Math.round(e.km * 1000) + ' m beyond it removed)'; } }
      crossingsMended.push({ at: h.X, district: h.d, a: h.a + ' ' + h.an, b: h.b + ' ' + h.bn, how, piecesJoined: n }); } }
  // a short piece of an added lane that lies on the lane it starts on is a double: it goes, and the added lane starts at the junction
  for (const e of P.slice()) { if (!(e.addedLane || (e.own && OWN.test(e.id))) || e.km > 0.04) continue; const host = P.find((o) => o !== e && !design(o) && (o.lvl || 0) === (e.lvl || 0) && Math.abs(o.p[0][0] - e.p[0][0]) < 1 && Math.abs(o.p[0][1] - e.p[0][1]) < 1 && e.p.every((q) => projOn(q, o).d < 0.0025)); if (host) { P.splice(P.indexOf(e), 1); crossingsMended.push({ at: midOf(e.p).map(r3), district: e.d, a: e.id + ' ' + (e.name || ''), b: host.id, how: Math.round(e.km * 1000) + ' m of ' + (e.name || e.id) + ' lay on the lane it starts on: removed, the lane starts at the junction' }); } } }
// ---------------------------------------------------------------- 3a3. the shut middle of a street (rule 21.19)
// A district shuts a street that looks like an island to it. Where a street ends loose and the same street runs on as a chain of shut pieces to a piece that is
// open, the chain is opened: the street is whole again. 800 m at most, the same real name all the way.
const middlesOpened = [];
{ const STREETC = new Set(['trunk', 'primary', 'secondary', 'tertiary']); const at = new Map(); for (const e of P) for (const q of [e.p[0], e.p[e.p.length - 1]]) { const k = K(q); if (!at.has(k)) at.set(k, []); at.get(k).push(e); }
  const usable = (e) => e.status === 'open' || e.status === 'drive';
  for (const e0 of P.slice()) { if (!usable(e0) || !STREETC.has(e0.cls) || !e0.real) continue; for (const q0 of [e0.p[0], e0.p[e0.p.length - 1]]) { if (at.get(K(q0)).filter(usable).length !== 1) continue; const chain = []; let cur = q0, prev = e0, km = 0, ok = false;
      for (let guard = 0; guard < 60 && km < 0.8; guard++) { const nx = at.get(K(cur)).find((o) => o !== prev && o.status === 'backdrop' && o.real === e0.real && STREETC.has(o.cls) && !chain.includes(o)); if (!nx) break; chain.push(nx); km += nx.km; cur = K(cur) === K(nx.p[0]) ? nx.p[nx.p.length - 1] : nx.p[0]; prev = nx; if (at.get(K(cur)).some((o) => usable(o) && !chain.includes(o) && o !== e0)) { ok = true; break; } }
      if (!ok || !chain.length) continue; for (const c of chain) { c.wasStatus = 'backdrop'; c.status = 'drive'; c.pattern = c.cls === 'tertiary' ? 'street' : 'main road'; c.openedMiddle = 'the shut middle of ' + (e0.name || e0.real) + ': its two ends were open (rule 21.19)'; middlesOpened.push(c); } } } }
// ---------------------------------------------------------------- 3b. joins: a main road end that touches nothing and has its way on a few metres off
// Three kinds of join were made within a tolerance by the steps before: a frame road at the pilot outline (4 m), a frame street at a baked node (15 m), and a piece at
// a district line. In one network a gap is a gap: the end of a main road, a street or a ramp that no other piece touches is moved onto the node its way on starts at
// when that node is within 30 m (same level, and the one-way sense must run on). Between 30 and 100 m, on a road of the same name, a straight join piece is added.
const joinsMade = [], joinPieces = [];
const MAINP0 = new Set(['main road', 'street', 'ramp', 'forest road', 'bridge deck', 'bazaar street']);
for (let pass = 0; pass < 3; pass++) { const idx = new Map(), at = [], es = []; const id0 = (q) => { const k = K(q); if (!idx.has(k)) { idx.set(k, at.length); at.push(q); es.push([]); } return idx.get(k); };
  const use = P.filter((e) => e.status === 'open' || e.status === 'drive'); for (const e of use) { e._a = id0(e.p[0]); e._b = id0(e.p[e.p.length - 1]); es[e._a].push(e); es[e._b].push(e); }
  const g3 = new Map(); at.forEach((q, n) => { const c = Math.floor(q[0] / 0.1) + '_' + Math.floor(q[1] / 0.1); if (!g3.has(c)) g3.set(c, []); g3.get(c).push(n); });
  let did = 0;
  for (let n = 0; n < at.length; n++) { if (es[n].length !== 1) continue; const e = es[n][0]; if (!MAINP0.has(e.pattern) || e._a === e._b || e.addedLane) continue; const q = at[n]; const isEnd = e._b === n; if (EXITS.some((x) => dist(x.at, q) < 0.15)) continue;
    if (process.env.JOINDBG && dist(q, process.env.JOINDBG.split(',').map(Number)) < 0.003) console.log('JOINDBG end', q, e.id, e.name, 'isEnd', isEnd, 'pass', pass);
    let best = null; const cx = Math.floor(q[0] / 0.1), cy = Math.floor(q[1] / 0.1);
    for (let x = cx - 3; x <= cx + 3; x++) for (let y = cy - 3; y <= cy + 3; y++) for (const m of g3.get(x + '_' + y) || []) { if (m === n || m === e._a || m === e._b) continue; const d = dist(q, at[m]); if (d > 0.25) continue; if (process.env.JOINDBG && dist(q, process.env.JOINDBG.split(',').map(Number)) < 0.003) console.log('JOINDBG near', at[m], d.toFixed(3), es[m].map((o) => o.id + ':' + o.lvl + ':' + (o.name || o.real)).join(' ')); const os = es[m].filter((o) => o !== e && (o.lvl === e.lvl || o.cls === 'link' || e.cls === 'link' || ((o.name || o.real) && (o.name || o.real) === (e.name || e.real)))); if (!os.length) continue;
      const hd = (pts0, rev) => { const pts = rev ? pts0.slice().reverse() : pts0; const a = pts[0]; let b = pts[1]; for (let k = 1; k < pts.length; k++) { b = pts[k]; if (dist(a, b) > 0.06) break; } const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }; const hdEnd = (pts) => { const h = hd(pts, true); return [-h[0], -h[1]]; };
      const myH = isEnd ? hdEnd(e.p) : hd(e.p, false); // the way the traffic runs at this end
      // the way on must carry the traffic on in about the same direction: the other carriageway is not the way on
      const flow = os.some((o) => { if (isEnd) { if (o._a === m) { const h = hd(o.p, false); return h[0] * myH[0] + h[1] * myH[1] > 0; } if (!o.oneway && o._b === m) { const h = hd(o.p, true); return h[0] * myH[0] + h[1] * myH[1] > 0; } return false; }
        if (o._b === m) { const h = hdEnd(o.p); return h[0] * myH[0] + h[1] * myH[1] > 0; } if (!o.oneway && o._a === m) { const h = hd(o.p, false); return -(h[0] * myH[0] + h[1] * myH[1]) > 0; } return false; });
      if (process.env.JOINDBG && dist(q, process.env.JOINDBG.split(',').map(Number)) < 0.003) console.log('JOINDBG test', at[m], 'flow', flow, 'myH', myH, 'os', os.map((o) => o.id + ' a' + (o._a === m) + ' b' + (o._b === m) + ' ow' + o.oneway).join(' '));
      if (!flow && e.oneway) continue; const same = os.some((o) => (o.name || o.real) && (o.name || o.real) === (e.name || e.real)); if (d > 0.03 && !same) continue;
      // the way on must lie ahead of the end, not beside it (the other carriageway is not the way on)
      const out = isEnd ? myH : [-myH[0], -myH[1]]; const ahead = ((at[m][0] - q[0]) * out[0] + (at[m][1] - q[1]) * out[1]) / (d || 1); if (d > 0.012 && ahead < 0.2 && !(same && flow && d <= 0.045 && ahead > -0.35)) continue; // a way on of the same name that carries the traffic on may lie up to 45 m to the side: the frame carriageway and the baked one do not always line up at the pilot outline if (d > 0.1 && (ahead < 0.85 || !e.oneway || !['motorway', 'trunk', 'primary', 'secondary'].includes(e.cls))) continue; // 100 to 250 m: only a one-way main carriageway, straight on, onto the same road
      if (process.env.JOINDBG && dist(q, process.env.JOINDBG.split(',').map(Number)) < 0.003) console.log('JOINDBG cand', at[m], 'd', d.toFixed(3), 'same', same, 'flow', flow, 'ahead', ahead.toFixed(2)); const score = d + (same ? 0 : 0.015); if (!best || score < best.score) best = { m, d, score, same }; }
    if (!best) continue; const to = at[best.m]; did++;
    if (best.d <= 0.03) { if (best.d > 0.0015) { if (isEnd) e.p.push(to); else e.p.unshift(to); } else { if (isEnd) e.p[e.p.length - 1] = to; else e.p[0] = to; } e.km = plen(e.p); joinsMade.push({ at: q, to, gapM: Math.round(best.d * 1000), road: e.name || e.real || '(unnamed ' + e.pattern + ')', district: e.d, id: e.id }); }
    else if (joinPieces.some((o) => K(o.p[0]) === K(isEnd ? q : to) && K(o.p[1]) === K(isEnd ? to : q))) { /* the other district's copy of this end is joined already */ }
    else { const jp = { id: 'JN' + String(joinPieces.length + 1).padStart(3, '0'), d: e.d, p: isEnd ? [q, to] : [to, q], km: best.d, real: e.real || '', name: e.name || '', nameKind: e.nameKind || '', cls: e.cls, w: e.w, oneway: !!e.oneway, lvl: e.lvl, status: 'drive', pattern: e.pattern, block: null, own: true, joinPiece: 'a straight join of ' + Math.round(best.d * 1000) + ' m: the road ended short of its way on' }; P.push(jp); joinPieces.push(jp); }
  }
  if (!did) break; }
for (const e of P) { delete e._a; delete e._b; }
// ---------------------------------------------------------------- 3b2. rule 21.7 for one-way roads: a node where every road ends, with the way on a few metres off
// Two one-way pieces that end at one node, and 5 m on a node where two one-way pieces start: the two nodes are one junction. Up to 12 m the node is moved onto the other.
// From 12 to 60 m, where the way on lies ahead and carries the traffic on, a straight join piece is added.
const nodeMerges = [];
for (let pass = 0; pass < 2; pass++) { const at = new Map(); const reg = (q) => { const k = K(q); if (!at.has(k)) at.set(k, { q, inn: [], out: [], two: [], other: 0 }); return at.get(k); };
  for (const e of P) { if (e.status !== 'open' && e.status !== 'drive') continue; const A = reg(e.p[0]), B = reg(e.p[e.p.length - 1]); if (!MAINP0.has(e.pattern)) { A.other++; B.other++; continue; } if (e.oneway) { A.out.push(e); B.inn.push(e); } else { A.two.push(e); B.two.push(e); } }
  const list = [...at.values()]; const hdEnd = (e) => { const p = e.p; const a = p[p.length - 1]; let b = p[p.length - 2]; for (let k = p.length - 2; k >= 0; k--) { b = p[k]; if (dist(a, b) > 0.03) break; } const l = dist(a, b) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; }; const hdStart = (e) => { const p = e.p; const a = p[0]; let b = p[1]; for (let k = 1; k < p.length; k++) { b = p[k]; if (dist(a, b) > 0.03) break; } const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  let did = 0;
  for (const n of list) { const sink = n.inn.length && !n.out.length && !n.two.length, source = n.out.length && !n.inn.length && !n.two.length; if (!sink && !source) continue; if (EXITS.some((x) => dist(x.at, n.q) < 0.2) || ALLARMS.some((a) => dist([a[1], a[2]], n.q) < 0.12)) continue;
    const mine = sink ? n.inn : n.out; const h = sink ? hdEnd(mine[0]) : hdStart(mine[0]); const back = new Set(mine.map((e) => K(sink ? e.p[0] : e.p[e.p.length - 1]))); let best = null;
    for (const m of list) { if (m === n) continue; const d = dist(n.q, m.q); if (d > 0.06 || back.has(K(m.q))) continue; const cand = (sink ? m.out : m.inn).concat(m.two).filter((o) => (o.lvl || 0) === (mine[0].lvl || 0) || o.cls === 'link' || mine[0].cls === 'link'); if (!cand.length) continue;
      const flow = Math.max(...cand.map((o) => { const ho = sink ? (o.oneway || K(o.p[0]) === K(m.q) ? hdStart(o) : hdEnd(o).map((v) => -v)) : (o.oneway || K(o.p[o.p.length - 1]) === K(m.q) ? hdEnd(o) : hdStart(o).map((v) => -v)); return ho[0] * h[0] + ho[1] * h[1]; }));
      const dir = sink ? [(m.q[0] - n.q[0]) / (d || 1), (m.q[1] - n.q[1]) / (d || 1)] : [(n.q[0] - m.q[0]) / (d || 1), (n.q[1] - m.q[1]) / (d || 1)]; const ahead = dir[0] * h[0] + dir[1] * h[1];
      if (d <= 0.012 ? flow < -0.2 : flow < 0.5 || ahead < 0.5) continue; if (!best || d < best.d) best = { m, d }; }
    if (!best) continue; did++; const to = best.m.q;
    if (best.d <= 0.012) { for (const e of mine) { if (sink) { if (best.d > 0.0015) e.p.push(to); else e.p[e.p.length - 1] = to; } else if (best.d > 0.0015) e.p.unshift(to); else e.p[0] = to; e.km = plen(e.p); } nodeMerges.push({ at: n.q, onto: to, gapM: Math.round(best.d * 1000), what: (sink ? 'roads that ended' : 'roads that started') + ' with no way ' + (sink ? 'on' : 'in'), roads: [...new Set(mine.map((e) => e.name || e.real || '(unnamed ' + e.pattern + ')'))].join(', '), district: mine[0].d, ids: mine.map((e) => e.id) }); }
    else if (joinPieces.some((o) => (K(o.p[0]) === K(n.q) && K(o.p[1]) === K(to)) || (K(o.p[0]) === K(to) && K(o.p[1]) === K(n.q)))) { /* joined already from the other end */ }
    else { const e = mine[0]; const jp = { id: 'JN' + String(joinPieces.length + 1).padStart(3, '0'), d: e.d, p: sink ? [n.q, to] : [to, n.q], km: best.d, real: e.real || '', name: e.name || '', nameKind: e.nameKind || '', cls: e.cls, w: e.w, oneway: true, lvl: e.lvl, status: 'drive', pattern: e.pattern, block: null, own: true, joinPiece: 'a straight join of ' + Math.round(best.d * 1000) + ' m: ' + (sink ? 'the road ended short of its way on' : 'the road started short of its way in') }; P.push(jp); joinPieces.push(jp); } }
  if (!did) break; }
// ---------------------------------------------------------------- 3c. rule I6 on the whole map (rule 21.20): a street end that still touches nothing is cut back
// to its last junction when that is 150 m or less away, and a side closure of section 10 stands at the junction. A baked piece stays in the map as a road shut at its
// mouth (backdrop: the bake of the pilot is not changed). A piece of the frame or the main network is removed. A longer road with a loose end is not cut by rule:
// it is a join that is missing, and the table mends it or the check lists it.
const cutBack = [];
{ const net0 = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8')); const okEnds = net0.destinations.map((q) => [q.at, 0.03]).concat(net0.closures.map((q) => [q.at, 0.03])).concat(stitchClosures.map((q) => [q.at, 0.005])); for (const D of dumps) { for (const q of (D.ends && D.ends.haveliDoor) || []) okEnds.push([q.at, 0.005]); for (const q of D.closures || []) okEnds.push([q.at, 0.005]); }
  const okNear = (q) => okEnds.some(([o, r]) => dist(o, q) < r) || EXITS.some((x) => dist(x.at, q) < 0.2) || ALLARMS.some((a) => dist([a[1], a[2]], q) < 0.12);
  const kindFor = (e) => (e.d === 'RL' || e.d === 'RG' ? 'a security post and a boom' : e.d === 'KG' ? 'a compound gate of Civil Lines, shut, with a guard' : e.d === 'ST' || e.d === 'PD' ? 'a police barricade and a parked tempo: the street narrows into the bazaar behind it' : 'a colony gate with a guard hut');
  for (let round = 0; round < 40; round++) { const at = new Map(); for (const e of P) if (e.status === 'open' || e.status === 'drive') for (const q of [e.p[0], e.p[e.p.length - 1]]) { const k = K(q); if (!at.has(k)) at.set(k, []); at.get(k).push(e); }
    let did = false;
    for (const e0 of P) { if ((e0.status !== 'open' && e0.status !== 'drive') || !MAINP0.has(e0.pattern) || e0.addedLane || e0.drawn || OWN.test(e0.id) || e0.drawnByTheStitch) continue;
      for (const q0 of [e0.p[0], e0.p[e0.p.length - 1]]) { if (at.get(K(q0)).length !== 1 || okNear(q0)) continue; const chain = [e0]; let km = e0.km; let cur = K(q0) === K(e0.p[0]) ? e0.p[e0.p.length - 1] : e0.p[0]; let e = e0;
        for (let guard = 0; guard < 30 && at.get(K(cur)).length === 2 && km <= 0.15; guard++) { const nx = at.get(K(cur)).find((o) => o !== e); if (!nx || !MAINP0.has(nx.pattern)) break; chain.push(nx); km += nx.km; cur = K(cur) === K(nx.p[0]) ? nx.p[nx.p.length - 1] : nx.p[0]; e = nx; }
        if (km > 0.15 || at.get(K(cur)).length < 3) continue;
        for (const c of chain) { const baked = !c.net && !c.frame && !c.minor && !c.own; c.cutBack = 'cut back to its last junction: its far end touched nothing (rule 21.20)'; cutBack.push({ ...c, done: baked ? 'shut at its mouth (backdrop): a baked piece' : 'removed', junction: cur }); if (baked) { c.wasStatus = c.status; c.status = 'backdrop'; } else P.splice(P.indexOf(c), 1); }
        stitchClosures.push({ district: e0.d, at: cur, kind: kindFor(e0), leadsInto: 'ground the map does not build: backdrop', arm: e.id, armRealName: e.real || e.name || '', widthM: e.w || 7, by: 'rule 21.20' }); did = true; break; }
      if (did) break; }
    if (!did) break; } }
// ---------------------------------------------------------------- 4. nodes
const nodeIdx = new Map(), nodes = []; const nid = (q) => { const k = K(q); if (!nodeIdx.has(k)) { nodeIdx.set(k, nodes.length); nodes.push({ at: [r3(q[0]), r3(q[1])], e: [] }); } return nodeIdx.get(k); };
P.forEach((e, i) => { e.i = i; e.na = nid(e.p[0]); e.nb = nid(e.p[e.p.length - 1]); nodes[e.na].e.push(i); nodes[e.nb].e.push(i); e.usable = e.status === 'open' || e.status === 'drive'; e.own2 = ownerOf(midOf(e.p)); });

// (sections 5 and 6, the checks, run after the repairs of section 7b: stitch pass 2)
const MAINP = new Set(['main road', 'street', 'ramp', 'forest road', 'bridge deck', 'bazaar street', 'walking street', 'ceremonial avenue']);
const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [a[0] + t * rx, a[1] + t * ry] : null; };
// ---------------------------------------------------------------- 7. access, speed kind, and the networks of each vehicle
const AUTO = new Set(['sector road', 'dirt track', 'mall lane', 'village lane', 'farm lane', 'bridge deck', 'ramp', 'forest road', 'forest track', 'farm track', 'main road', 'street', 'bazaar street', 'lane', 'forecourt road', 'ghat road', 'colony road', 'service lane', 'u-turn gap']);
const SCOOT = new Set([...AUTO, 'gali', 'kucha', 'bazaar lane', 'market lane', 'basti lane', 'walking street']); // a two-wheeler may use the walking street at walking pace from one lane mouth to the next: the lanes north and south of it meet it at staggered mouths
const CAR = new Set(['main road', 'street', 'u-turn gap', 'forecourt road', 'colony road', 'service lane', 'ramp', 'bridge deck', 'forest road', 'forest track', 'sector road', 'mall lane', 'farm lane', 'dirt track']);
const NOFOOT = new Set(['closed deck', 'airside road', 'yard lane']);
const SLOW = new Set(['forecourt road', 'mall lane', 'forest track', 'farm track', 'dirt track', 'gali', 'lane', 'village lane', 'basti lane', 'ghat road', 'bazaar street', 'bazaar lane', 'walking street', 'u-turn gap', 'service lane', 'kucha', 'katra lane', 'market lane', 'farm lane', 'colony road', 'stall walk', 'foot path', 'ceremonial avenue']);
const kindOf = (e) => { const nm = (e.name || '') + ' ' + (e.real || '');
  if (e.cls === 'motorway') return 'express';
  if (/Upper Ridge Road|Sardar Patel Marg|Mother Teresa Crescent/.test(nm) && e.cls !== 'link') return 'avenue';
  if (e.pattern === 'ceremonial avenue') return 'city';
  if (SLOW.has(e.pattern)) return 'lane';
  if (e.pattern === 'ramp' || e.cls === 'link') return 'street';
  if (e.cls === 'trunk' || e.cls === 'primary' || /Flyover|Tunnel|Vikas Marg/i.test(nm) || (e.lvl !== 0 && (e.cls === 'secondary' || e.cls === 'tertiary') && e.pattern === 'main road')) return 'fast';
  if (e.cls === 'secondary') return 'city';
  if (e.cls === 'tertiary' || e.cls === 'unclassified' || e.pattern === 'street' || e.pattern === 'sector road' || e.pattern === 'bridge deck') return 'street';
  return 'lane'; };
let laneTwoWay = 0, laneTwoWayKm = 0;
for (const e of P) { e.kind = kindOf(e); /* rule 21.5: a lane is two-way at walking pace, whatever its tag says. The one-way sense is kept on streets, main roads, ramps and decks */ if (laneSenseRule({ oneway: e.oneway, kind: e.kind, pattern: e.pattern, cls: e.cls })) { e.oneway = false; e.wasOneway = true; laneTwoWay++; laneTwoWayKm += e.km; } e.access = { car: e.usable && CAR.has(e.pattern), auto: e.usable && AUTO.has(e.pattern), scooter: e.usable && SCOOT.has(e.pattern), foot: (e.usable || e.status === 'set') && !NOFOOT.has(e.pattern) && e.cls !== 'motorway' }; }
function network(veh) { // undirected parts, and strong parts with the one-way sense
  const ok = (e) => e.access[veh]; const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of P) if (ok(e)) { for (const n of [e.na, e.nb]) if (!par.has(n)) par.set(n, n); par.set(find(e.na), find(e.nb)); }
  const km = new Map(); for (const e of P) if (ok(e)) km.set(find(e.na), (km.get(find(e.na)) || 0) + e.km); const parts = [...km].sort((a, b) => b[1] - a[1]); const main = parts[0][0];
  const islands = parts.slice(1).map(([root, k]) => { const es = P.filter((e) => ok(e) && find(e.na) === root); return { km: r3(k), pieces: es.length, at: midOf(es[0].p).map(r3), district: es[0].d, what: [...new Set(es.map((e) => e.name || e.real || e.pattern))].slice(0, 4).join(', ') }; });
  // strong part: from a seed in the main part, what can be reached and what can reach it
  const out = new Map(), inn = new Map(); const add = (m, a, b) => { if (!m.has(a)) m.set(a, []); m.get(a).push(b); };
  for (const e of P) if (ok(e) && find(e.na) === main) { add(out, e.na, e.nb); add(inn, e.nb, e.na); if (!(e.oneway && veh !== 'foot')) { add(out, e.nb, e.na); add(inn, e.na, e.nb); } }
  const seed = nodeIdx.get(K(P.find((e) => ok(e) && /Inner Circle|Connaught/.test((e.name || '') + (e.real || '')))?.p[0] || P.find(ok).p[0]));
  const sweep = (m) => { const s = new Set([seed]); const st = [seed]; while (st.length) { const u = st.pop(); for (const v of m.get(u) || []) if (!s.has(v)) { s.add(v); st.push(v); } } return s; };
  const fw = sweep(out), bw = sweep(inn);
  const traps = P.filter((e) => ok(e) && find(e.na) === main && !(fw.has(e.na) && bw.has(e.na) && fw.has(e.nb) && bw.has(e.nb)));
  // group the trapped pieces
  const tp = new Map(); const tf = (x) => { while (tp.get(x) !== x) { tp.set(x, tp.get(tp.get(x))); x = tp.get(x); } return x; }; for (const e of traps) { for (const n of [e.na, e.nb]) if (!tp.has(n)) tp.set(n, n); tp.set(tf(e.na), tf(e.nb)); }
  const tg = new Map(); for (const e of traps) { const r = tf(e.na); if (!tg.has(r)) tg.set(r, []); tg.get(r).push(e); }
  const trapList = [...tg.values()].map((es) => ({ km: r3(es.reduce((s, e) => s + e.km, 0)), pieces: es.length, at: midOf(es.sort((a, b) => b.km - a.km)[0].p).map(r3), district: es[0].d, what: [...new Set(es.map((e) => e.name || e.real || e.pattern))].slice(0, 3).join(', '), cannot: es.every((e) => !fw.has(e.na) || !fw.has(e.nb)) ? 'be reached' : es.every((e) => !bw.has(e.na) || !bw.has(e.nb)) ? 'be left' : 'be reached or left', ids: es.slice(0, 6).map((e) => e.id), idsAll: new Set(es.map((e) => e.i)) })).sort((a, b) => b.km - a.km);
  for (const q of trapList) { const es = traps.filter((e) => q.idsAll.has(e.i)); const pts = es.flatMap((e) => [e.p[0], e.p[e.p.length - 1]]); const exit = EXITS.find((x) => pts.some((p) => dist(x.at, p) < 0.2)); const arm = ALLARMS.find((a) => pts.some((p) => dist([a[1], a[2]], p) < 0.2)); const closedNext = es.some((e) => [e.na, e.nb].some((n) => nodes[n].e.some((i) => P[i].status === 'closed' || P[i].status === 'set'))); const atEdge = pts.some((p) => edgeDist(p) < 0.03);
    q.byDesign = exit ? 'runs to or from exit ' + exit.id + ' (' + exit.name + '): traffic of the border, the player is turned back before it' : arm ? 'runs to or from the closed arm "' + arm[0] + '"' : closedNext ? 'runs to or from a closed deck or a mission set' : atEdge ? 'runs to or from the map edge' : null; delete q.idsAll; }
  return { km: r3(parts[0][1]), kmAll: r3([...km.values()].reduce((a, b) => a + b, 0)), parts: parts.length, islands, trapKm: r3(traps.reduce((s, e) => s + e.km, 0)), traps: trapList, mainRoot: main, find, fw, bw };
}

// ---------------------------------------------------------------- 7b. one network for each vehicle, with the one-way sense (rule 20.31 on the whole map; rule 21.4)
// A district shuts every lane and service way outside its walkable blocks at its mouth. Some of those are the slip between a flyover and the road beside it, a tunnel
// mouth, the forecourt lane of a station: the only way on for a one-way road. The checks of the districts did not use the one-way sense, so nobody saw it.
// Here: (1) a part of a vehicle's network that the main part cannot reach is joined through the shortest chain of shut pieces of 3 m and more, or it stops being that
// vehicle's road; (2) a one-way road that cannot be reached, or cannot be left, gets the shortest chain of shut pieces that mends it. Each piece opened is listed.
const FOOTONLY = new Set(['katra lane', 'stall walk', 'foot path', 'closed deck', 'airside road', 'yard lane', 'ceremonial avenue']);
const repairs = { opened: [], carAllowed: [], notForCars: [], notForAutos: [], notForTwoWheelers: [], left: [] };
const openable = (e) => !e.access.car && e.status !== 'closed' && e.status !== 'set' && !FOOTONLY.has(e.pattern) && e.cls !== 'pedestrian' && (e.w || 0) >= 2.9 && e.cls !== 'motorway';
function openPiece(e, why) { if (e.status === 'backdrop') { e.wasStatus = 'backdrop'; e.wasPattern = e.pattern; e.status = 'drive'; e.usable = true; if (!CAR.has(e.pattern)) e.pattern = e.cls === 'service' || e.cls === 'residential' || e.cls === 'unclassified' || e.cls === 'living_street' ? 'service lane' : e.pattern === 'gali' || e.pattern === 'lane' ? 'street' : e.pattern; e.kind = kindOf(e); e.access = { car: true, auto: true, scooter: true, foot: e.cls !== 'motorway' }; e.opened = why; repairs.opened.push(e); }
  else { e.access.car = true; e.access.auto = true; e.access.scooter = true; /* what a car may use, an auto and a two-wheeler may use */ e.carAllowed = why; repairs.carAllowed.push(e); } }
const seedNode = () => { let b = -1, bd = 1e9; for (const e of P) if (e.access.car && e.kind !== 'lane') for (const n of [e.na, e.nb]) { const d = dist(nodes[n].at, [-0.95, 2.21]); if (d < bd) { bd = d; b = n; } } return b; };
function dij(sources, isTarget, directed, maxCost) { // over car pieces (nearly free) and openable pieces (their length; three times that if the piece is open to others already)
  const D = new Map(), prev = new Map(); const heap = []; const push = (c, n) => { heap.push([c, n]); let i = heap.length - 1; while (i > 0) { const p2 = (i - 1) >> 1; if (heap[p2][0] <= heap[i][0]) break; [heap[p2], heap[i]] = [heap[i], heap[p2]]; i = p2; } };
  const pop = () => { const t = heap[0]; const l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  for (const n of sources) { D.set(n, 0); push(0, n); }
  while (heap.length) { const [c, u] = pop(); if (c > (D.get(u) ?? 1e9)) continue; if (c > maxCost) break; if (isTarget(u) && c >= 0 && !sources.has(u)) { const path = []; for (let x = u; prev.has(x); x = prev.get(x)[0]) path.push(prev.get(x)[1]); return { cost: c, path }; }
    for (const i of nodes[u].e) { const e = P[i]; const fwd = e.na === u; if (directed && e.oneway && !fwd && e.na !== e.nb) continue; const use = e.access.car ? 0.0001 * e.km : openable(e) ? e.km * (e.usable ? 3 : 1) : -1; if (use < 0) continue; const v = fwd ? e.nb : e.na; const nc = c + use; if (nc < (D.get(v) ?? 1e9)) { D.set(v, nc); prev.set(v, [u, e]); push(nc, v); } }
    if (directed) for (const [v, cd] of candAdj.get(u) || []) { const nc = c + (cd.made ? 0.0001 : 0.25 + cd.km); if (nc < (D.get(v) ?? 1e9)) { D.set(v, nc); prev.set(v, [u, cd]); push(nc, v); } } }
  return null; }
// Candidate median crossings (ROAD_RULES.md section 11, "U-turn gap"): at a node on one carriageway of a divided road, the point straight across on the other carriageway.
// The squeeze took many cross streets away, and with them the way from one carriageway to the other. A crossing is made only where it mends a one-way trap.
const candAdj = new Map(); const cands = [];
{ const oneW = P.filter((e) => e.access.car && e.oneway && e.lvl === 0 && e.cls !== 'link' && e.pattern !== 'ramp' && (e.net || MAINP.has(e.pattern)) && e.km > 0.008);
  const g2 = new Map(); for (const e of oneW) for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const x0 = Math.floor(Math.min(a[0], b[0]) / 0.08), x1 = Math.floor(Math.max(a[0], b[0]) / 0.08), y0 = Math.floor(Math.min(a[1], b[1]) / 0.08), y1 = Math.floor(Math.max(a[1], b[1]) / 0.08); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = x + '_' + y; if (!g2.has(c)) g2.set(c, []); g2.get(c).push([e, i]); } }
  const unit = (a, b) => { const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const splitAt = (B, i, c) => { // cut B at point c on its segment i: B keeps the first part
    const nn = nid(c); const second = { ...B, p: [c].concat(B.p.slice(i)), i: P.length }; B.p = B.p.slice(0, i).concat([c]); B.km = plen(B.p); second.km = plen(second.p); second.na = nn; second.nb = B.nb; nodes[B.nb].e = nodes[B.nb].e.map((x) => (x === B.i ? second.i : x)); B.nb = nn; nodes[nn].e.push(B.i, second.i); P.push(second); return nn; };
  const seenPair = new Set();
  for (const A of oneW.slice()) for (const [n, q, t] of [[A.na, A.p[0], unit(A.p[0], A.p[1])], [A.nb, A.p[A.p.length - 1], unit(A.p[A.p.length - 2], A.p[A.p.length - 1])]]) {
    let best = null; const cx = Math.floor(q[0] / 0.08), cy = Math.floor(q[1] / 0.08);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [B, i] of g2.get(x + '_' + y) || []) { if (B === A || B.na === n || B.nb === n) continue; const a = B.p[i - 1], b = B.p[i]; if (!a || !b) continue; const L = dist(a, b); if (L < 1e-6) continue; const tt = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (L * L))); const c = [r3(a[0] + tt * (b[0] - a[0])), r3(a[1] + tt * (b[1] - a[1]))]; const d = dist(q, c); if (d < 0.005 || d > 0.07) continue;
      const tb = unit(a, b); if (t[0] * tb[0] + t[1] * tb[1] > -0.75) continue; const across = unit(q, c); if (Math.abs(across[0] * t[0] + across[1] * t[1]) > 0.45) continue; const na = A.name || A.real, nb2 = B.name || B.real; if (na && nb2 && na !== nb2) continue; if (!best || d < best.d) best = { B, i, c, d }; }
    if (!best) continue; const { B, c, d } = best; let i = best.i;
    // nothing else may lie between the two
    let blocked = false; for (const e of P) { if (e === A || e === B || e.lvl !== 0 || e.status === 'cut') continue; if (Math.abs(e.p[0][0] - q[0]) > 1.5 || Math.abs(e.p[0][1] - q[1]) > 1.5) continue; for (let k = 1; k < e.p.length && !blocked; k++) if (segX(q, c, e.p[k - 1], e.p[k])) blocked = true; if (blocked) break; } if (blocked) continue;
    let m = dist(c, B.p[0]) < 0.012 ? B.na : dist(c, B.p[B.p.length - 1]) < 0.012 ? B.nb : null; if (m == null) { i = 1; let bd = 1e9; for (let k = 1; k < B.p.length; k++) { const dd = segDist(c, B.p[k - 1], B.p[k]); if (dd < bd) { bd = dd; i = k; } } m = splitAt(B, i, c); if (oneW.indexOf(P[P.length - 1]) < 0) { /* the new second part joins the search grid lazily: not needed */ } }
    if (m === n) continue; if (edgeDist(nodes[n].at) < 0.02 || edgeDist(nodes[m].at) < 0.02) continue; /* not at the booths of an exit, not on the edge line */ const key = Math.min(n, m) + ':' + Math.max(n, m); if (seenPair.has(key)) continue; seenPair.add(key);
    const cd = { n, m, km: d, road: A.name || A.real || B.name || B.real || '(unnamed main road)', d: A.d }; cands.push(cd); for (const [u, v] of [[n, m], [m, n]]) { if (!candAdj.has(u)) candAdj.set(u, []); candAdj.get(u).push([v, cd]); } }
}
const madeCrossings = [];
const madeTwoWay = [];
function makeCrossing(cd, why) { if (cd.made) return; cd.made = true;
  // a piece that already joins the two nodes is the crossing: it is made two-way, no second piece is laid on it (stitch pass 2: no double road)
  { const ex = nodes[cd.n].e.map((i) => P[i]).find((e) => e.usable && ((e.na === cd.n && e.nb === cd.m) || (e.na === cd.m && e.nb === cd.n)) && e.km < 0.09); if (ex) { if (ex.oneway) { ex.oneway = false; ex.wasOneway = true; ex.madeTwoWayBy = why; madeTwoWay.push(ex); } return; } } const a = nodes[cd.n].at, b = nodes[cd.m].at; const atJunction = nodes[cd.n].e.filter((i) => P[i].status !== 'cut').length > 2 || nodes[cd.m].e.filter((i) => P[i].status !== 'cut').length > 2;
  const e = { id: 'MX' + String(madeCrossings.length + 1).padStart(3, '0'), d: cd.d, p: [a, b], km: dist(a, b), real: '', name: '', nameKind: '', cls: 'secondary', w: 15, oneway: false, lvl: 0, status: 'drive', pattern: 'u-turn gap', block: null, own: true, usable: true, i: P.length, na: cd.n, nb: cd.m, madeBy: why, onRoad: cd.road, atJunction };
  e.kind = 'lane'; e.access = { car: true, auto: true, scooter: true, foot: true }; P.push(e); nodes[cd.n].e.push(e.i); nodes[cd.m].e.push(e.i); madeCrossings.push(e); }
// (1) islands of the car network
{ const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of P) if (e.access.car) { for (const n of [e.na, e.nb]) if (!par.has(n)) par.set(n, n); par.set(find(e.na), find(e.nb)); }
  const km = new Map(); for (const e of P) if (e.access.car) km.set(find(e.na), (km.get(find(e.na)) || 0) + e.km); const order = [...km].sort((a, b) => b[1] - a[1]); const main = order[0][0];
  const mainNodes = new Set(); for (const [n] of par) if (find(n) === main) mainNodes.add(n);
  for (const [root, k] of order.slice(1)) { const src = new Set(); for (const [n] of par) if (find(n) === root) src.add(n); const es = P.filter((e) => e.access.car && find(e.na) === root);
    const r = k >= 0.15 ? dij(src, (n) => mainNodes.has(n), false, 0.5) : null;
    if (r) { for (const e of r.path) if (!e.access.car) openPiece(e, 'joins ' + (es[0].name || es[0].real || 'a street') + ' to the roads cars use'); for (const n of src) mainNodes.add(n); }
    else for (const e of es) { e.access.car = false; e.notForCars = 'no road for a car leads to it'; repairs.notForCars.push(e); } } }
// (2) one-way roads that cannot be reached or cannot be left
for (let round = 0; round < 600; round++) {
  const out = new Map(), inn = new Map(); const add = (m, a, b) => { if (!m.has(a)) m.set(a, []); m.get(a).push(b); };
  for (const e of P) if (e.access.car) { add(out, e.na, e.nb); add(inn, e.nb, e.na); if (!e.oneway) { add(out, e.nb, e.na); add(inn, e.na, e.nb); } }
  const seed = seedNode(); const sweep = (m) => { const S = new Set([seed]); const st = [seed]; while (st.length) { const u = st.pop(); for (const v of m.get(u) || []) if (!S.has(v)) { S.add(v); st.push(v); } } return S; };
  const fw = sweep(out), bw = sweep(inn); const carNodes = new Set([...out.keys(), ...inn.keys()]);
  const reachOnly = new Set([...carNodes].filter((n) => fw.has(n) && !bw.has(n))), leaveOnly = new Set([...carNodes].filter((n) => bw.has(n) && !fw.has(n))), neither = new Set([...carNodes].filter((n) => !bw.has(n) && !fw.has(n)));
  if (!reachOnly.size && !leaveOnly.size && !neither.size) break;
  const skip = repairs.skip || (repairs.skip = new Set());
  const cands = [];
  { const src = new Set([...reachOnly].filter((n) => !skip.has('r' + n))); if (src.size) { const r = dij(src, (n) => bw.has(n), true, 1.5); if (r) cands.push({ ...r, kind: 'out', src }); else for (const n of src) skip.add('r' + n); } }
  { const tgt = new Set([...leaveOnly, ...neither].filter((n) => !skip.has('l' + n))); if (tgt.size) { const r = dij(new Set(fw), (n) => tgt.has(n), true, 1.5); if (r) cands.push({ ...r, kind: 'in', tgt }); else for (const n of tgt) skip.add('l' + n); } }
  if (!cands.length) break; const best = cands.sort((a, b) => a.cost - b.cost)[0]; let did = 0;
  for (const e of best.path) { const why = best.kind === 'out' ? 'the way on for a one-way road that could not be left' : 'the way in to a one-way road that could not be reached'; if (e.n != null && e.m != null && !e.p) { if (!e.made) { makeCrossing(e, why); did++; } } else if (!e.access.car) { openPiece(e, why); did++; } }
  if (!did) { /* the path is free already: nothing to open. Mark its ends so the search moves on */ const end = best.path.length ? best.path.find((q) => q.p) : null; if (end) { skip.add('r' + end.na); skip.add('r' + end.nb); skip.add('l' + end.na); skip.add('l' + end.nb); } else break; }
}
// (2a) rule 21.17: a short dead end is two-way. A one-way road that the repairs above could not mend, and that ends at a door, a closure or a block with no way on
// (or starts there with no way in), is two-way back to its last junction when that is 300 m or less: what drives in must drive out. Not at an exit or a closed
// arm: there the traffic of the border flows on and the player is turned back. A carriageway of a divided road is not mended this way: it gets its turn-back above.
const deadEndsTwoWay = [];
{ const out = new Map(), inn = new Map(); const add = (m, x, y) => { if (!m.has(x)) m.set(x, []); m.get(x).push(y); }; for (const e of P) if (e.access.car) { add(out, e.na, e.nb); add(inn, e.nb, e.na); if (!e.oneway) { add(out, e.nb, e.na); add(inn, e.na, e.nb); } }
  const seed = seedNode(); const sweep = (m) => { const S = new Set([seed]); const st = [seed]; while (st.length) { const u = st.pop(); for (const v of m.get(u) || []) if (!S.has(v)) { S.add(v); st.push(v); } } return S; }; const fw = sweep(out), bw = sweep(inn); const strong = (e) => fw.has(e.na) && bw.has(e.na) && fw.has(e.nb) && bw.has(e.nb);
  const carAt = (n) => nodes[n].e.map((i) => P[i]).filter((e) => e.access.car); const designed = (q) => EXITS.some((x) => dist(x.at, q) < 0.25) || ALLARMS.some((a) => dist([a[1], a[2]], q) < 0.2) || edgeDist(q) < 0.03;
  for (let n = 0; n < nodes.length; n++) { const es = carAt(n); if (es.length !== 1 || !es[0].oneway || es[0].na === es[0].nb || strong(es[0]) || designed(nodes[n].at)) continue; let e = es[0], from = n, km = 0; const chain = [];
    for (let guard = 0; guard < 40 && e && e.oneway && !strong(e); guard++) { chain.push(e); km += e.km; const nx = e.na === from ? e.nb : e.na; const next = carAt(nx).filter((o) => o !== e); if (next.length !== 1) break; from = nx; e = next[0]; }
    if (km > 0.3) continue; for (const c of chain) { c.oneway = false; c.wasOneway = true; c.deadEndTwoWay = true; deadEndsTwoWay.push(c); } } }
// (2b) rule 21.18: what still cannot be reached or left is not a road. After the joins, the table and the repairs above, a one-way piece that a car cannot reach
// or cannot leave is the stub of a road the map does not have: a carriageway cut where it left the map, the ramp of an arm that was removed. It is taken out
// (a piece of the main network or the frame), or shut at its mouth as backdrop (a baked piece: the bake is not changed). Not at an exit, a closed arm, a closed deck
// or a mission set: those are by design. Every piece is listed.
const stubsRemoved = [];
const rebuildNodes = () => { nodes.length = 0; nodeIdx.clear(); P.forEach((e, i) => { e.i = i; e.na = nid(e.p[0]); e.nb = nid(e.p[e.p.length - 1]); nodes[e.na].e.push(i); nodes[e.nb].e.push(i); }); };
for (let round = 0; round < 6; round++) { const out = new Map(), inn = new Map(); const add = (m, a, b) => { if (!m.has(a)) m.set(a, []); m.get(a).push(b); };
  for (const e of P) if (e.access.car) { add(out, e.na, e.nb); add(inn, e.nb, e.na); if (!e.oneway) { add(out, e.nb, e.na); add(inn, e.na, e.nb); } }
  const seed = seedNode(); const sweep = (m) => { const S = new Set([seed]); const st = [seed]; while (st.length) { const u = st.pop(); for (const v of m.get(u) || []) if (!S.has(v)) { S.add(v); st.push(v); } } return S; }; const fw = sweep(out), bw = sweep(inn);
  const bad = P.filter((e) => e.access.car && !(fw.has(e.na) && bw.has(e.na) && fw.has(e.nb) && bw.has(e.nb))); if (!bad.length) break;
  const tp = new Map(); const tf = (x) => { while (tp.get(x) !== x) { tp.set(x, tp.get(tp.get(x))); x = tp.get(x); } return x; }; for (const e of bad) { for (const n of [e.na, e.nb]) if (!tp.has(n)) tp.set(n, n); tp.set(tf(e.na), tf(e.nb)); }
  const tg = new Map(); for (const e of bad) { const r = tf(e.na); if (!tg.has(r)) tg.set(r, []); tg.get(r).push(e); } let did = 0;
  for (const es of tg.values()) { const pts = es.flatMap((e) => [e.p[0], e.p[e.p.length - 1]]); const byDesign = EXITS.some((x) => pts.some((p) => dist(x.at, p) < 0.2)) || ALLARMS.some((a) => pts.some((p) => dist([a[1], a[2]], p) < 0.2)) || es.some((e) => [e.na, e.nb].some((n) => nodes[n].e.some((i) => P[i].status === 'closed' || P[i].status === 'set'))) || pts.some((p) => edgeDist(p) < 0.03); if (byDesign) continue;
    for (const e of es) { did++; const baked = !e.net && !e.frame && !e.minor && !e.own; stubsRemoved.push({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', cls: e.cls, level: e.lvl || 0, lengthM: Math.round(e.km * 1000), from: e.p[0], to: e.p[e.p.length - 1], cannot: !(fw.has(e.na) && fw.has(e.nb)) ? (!(bw.has(e.na) && bw.has(e.nb)) ? 'be reached or left' : 'be reached') : 'be left', done: baked ? 'shut at its mouth (backdrop): a baked piece' : 'removed' });
      if (baked) { e.wasStatus = e.status; e.status = 'backdrop'; e.usable = false; e.access = { car: false, auto: false, scooter: false, foot: false }; e.shutBy = 'rule 21.18: a car could not reach or leave it'; } else e.removed = true; } }
  if (!did) break; for (let i = P.length - 1; i >= 0; i--) if (P[i].removed) P.splice(i, 1); rebuildNodes(); }
// (2c) a street no car may use is two-way for the vehicles that may (rule 21.5: at walking pace)
let noCarTwoWay = 0; for (const e of P) if (noCarSenseRule({ oneway: e.oneway, car: e.access.car, others: e.access.auto || e.access.scooter })) { e.oneway = false; e.wasOneway = true; noCarTwoWay++; }
// (2d) rule 21.21: a lane that ends at a district line where the next ground holds no lane ends at a gate (section 10)
const laneGates = []; { const listedAt = []; for (const D of dumps) { for (const q of (D.ends && D.ends.haveliDoor) || []) listedAt.push(q.at); for (const q of D.closures || []) listedAt.push(q.at); } for (const q of stitchClosures) listedAt.push(q.at);
  nodes.forEach((n) => { if (n.e.length !== 1) return; const e = P[n.e[0]]; if (!e.usable || MAINP.has(e.pattern) || e.net || e.addedLane || e.own) return; if (listedAt.some((q) => dist(q, n.at) < 0.02)) return; const narrow = e.pattern === 'gali' || (e.w || 0) < 3;
    const c = { district: e.d, at: n.at, kind: narrow ? 'a handcart and a water drum where the gali narrows' : 'a gate at the mohalla mouth', leadsInto: 'the next district holds no lane here: backdrop', arm: e.id, armRealName: e.real || '', widthM: e.w || 3, by: 'rule 21.21' }; stitchClosures.push(c); laneGates.push(c); }); }
// (3) a part of the auto or two-wheeler network that only narrower lanes reach is not that vehicle's road
for (const [veh, key] of [['auto', 'notForAutos'], ['scooter', 'notForTwoWheelers']]) { const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of P) if (e.access[veh]) { for (const n of [e.na, e.nb]) if (!par.has(n)) par.set(n, n); par.set(find(e.na), find(e.nb)); }
  const km = new Map(); for (const e of P) if (e.access[veh]) km.set(find(e.na), (km.get(find(e.na)) || 0) + e.km); const main = [...km].sort((a, b) => b[1] - a[1])[0][0];
  for (const e of P) if (e.access[veh] && find(e.na) !== main) { e.access[veh] = false; repairs[key].push(e); } }
const NETS = { car: network('car'), auto: network('auto'), scooter: network('scooter'), foot: network('foot') };


// ---------------------------------------------------------------- 5. the district lines
// 5a. a piece of one district that meets a piece of another: class, level and one-way sense must agree where a road runs straight on
const lineJoins = [], mismatches = [];
nodes.forEach((n, ni) => { const es = n.e.map((i) => P[i]); const ds = new Set(es.map((e) => e.d)); if (ds.size < 2) return; lineJoins.push(ni);
  const main = es.filter((e) => MAINP.has(e.pattern) && e.pattern !== 'ramp'); if (main.length !== 2 || main[0].d === main[1].d) return; const [a, b] = main;
  const dirOut = (e) => (e.na === ni ? 1 : -1); const flowOk = !(a.oneway && b.oneway) || dirOut(a) !== dirOut(b) || a.na === a.nb;
  const bad = []; if (a.cls !== b.cls) bad.push('class ' + a.cls + ' / ' + b.cls); if (a.oneway !== b.oneway) bad.push('one-way ' + a.oneway + ' / ' + b.oneway); if (!flowOk) bad.push('one-way sense'); if (Math.abs((a.w || 0) - (b.w || 0)) > 3.5 && a.cls === b.cls) bad.push('width ' + a.w + ' / ' + b.w);
  if (bad.length && (a.name || a.real) === (b.name || b.real)) mismatches.push({ at: n.at, road: a.name || a.real || '(unnamed)', districts: a.d + ' / ' + b.d, what: bad.join('; ') }); });
// 5b. a street that a district says runs on into the next district must find its other half
const onwardMiss = []; let onward = 0, onwardClosed = 0;
for (const D of dumps) for (const q of (D.ends && D.ends.onward) || []) { if (!/next district|runs on|district line/i.test(q.how || '')) continue; onward++; const ni = nodeIdx.get(K(q.at)); const n = ni == null ? null : nodes[ni]; const usableThere = n ? n.e.filter((i) => P[i].usable).length : 0; const closedThere = EXITS.some((x) => dist(x.at, q.at) < 0.2) || ALLARMS.some((a) => dist([a[1], a[2]], q.at) < 0.2) || stitchClosures.some((c) => dist(c.at, q.at) < 0.03) || dumps.some((D2) => (D2.closures || []).some((c) => dist(c.at, q.at) < 0.03) || ((D2.ends && D2.ends.haveliDoor) || []).some((c) => dist(c.at, q.at) < 0.03)); if (usableThere === 0 || closedThere) { onwardClosed++; continue; } if (!n || n.e.length < 2) onwardMiss.push({ district: D.id, at: q.at, street: q.street || '', how: q.how, piecesThere: n ? n.e.length : 0 }); }
// 5c. double roads: two kept pieces of different districts that lie on top of each other
const sgrid = new Map(); const scell = (x, y) => x + '_' + y; P.forEach((e) => { for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const x0 = Math.floor(Math.min(a[0], b[0]) / 0.05), x1 = Math.floor(Math.max(a[0], b[0]) / 0.05), y0 = Math.floor(Math.min(a[1], b[1]) / 0.05), y1 = Math.floor(Math.max(a[1], b[1]) / 0.05); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = scell(x, y); if (!sgrid.has(c)) sgrid.set(c, []); sgrid.get(c).push([e.i, i]); } } });
const doubles = []; let doubleKm = 0;
for (const e of P) { if (e.km < 0.012) continue; const m = midOf(e.p); const c = scell(Math.floor(m[0] / 0.05), Math.floor(m[1] / 0.05)); const seen = new Set();
  for (const [j, si] of sgrid.get(c) || []) { if (j <= e.i || seen.has(j)) continue; const o = P[j]; if (o.lvl !== e.lvl) continue; const a = o.p[si - 1], b = o.p[si]; if (segDist(m, a, b) > 0.002) continue;
    // parallel, and the ends of the shorter one lie on the other too
    const d1 = Math.min(...o.p.slice(1).map((q, k) => segDist(e.p[0], o.p[k], q))), d2 = Math.min(...o.p.slice(1).map((q, k) => segDist(e.p[e.p.length - 1], o.p[k], q))); if (d1 < 0.002 && d2 < 0.002) { seen.add(j); doubles.push({ at: m.map(r3), a: e.d + ' ' + e.id, b: o.d + ' ' + o.id, km: r3(e.km) }); doubleKm += e.km; } } }

// ---------------------------------------------------------------- 6. checks over the whole map
// 6a. crossings at one level with no junction
const flat = []; { const done = new Set();
  for (const [, list] of sgrid) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) { const [i, si] = list[x], [j, sj] = list[y]; if (i === j) continue; const k = i < j ? i + ':' + si + ':' + j + ':' + sj : j + ':' + sj + ':' + i + ':' + si; if (done.has(k)) continue; done.add(k); const a = P[i], b = P[j]; if (a.lvl !== b.lvl) continue;
    const X = segX(a.p[si - 1], a.p[si], b.p[sj - 1], b.p[sj]); if (!X) continue; if ([a.p[0], a.p[a.p.length - 1], b.p[0], b.p[b.p.length - 1]].some((q) => dist(q, X) < 0.003)) continue; // they meet at a node there
    flat.push({ at: X.map(r3), a: a.d + ' ' + a.id + ' ' + (a.name || a.real || a.pattern) + ' [' + a.status + ']', b: b.d + ' ' + b.id + ' ' + (b.name || b.real || b.pattern) + ' [' + b.status + ']', usable: a.usable && b.usable }); } }
// 6b. road ends. A main road or a street that ends at a node no other piece touches must be an exit, a pilot join that found its road, a closed arm or deck, a destination, or a listed end
const net = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8'));
const listedEnds = []; for (const D of dumps) { for (const q of (D.ends && D.ends.haveliDoor) || []) listedEnds.push([q.at, 'a door, a court or a gate (' + D.id + ')']);  for (const q of D.closures || []) listedEnds.push([q.at, 'a side closure (' + D.id + ')']); }
for (const q of stitchClosures) listedEnds.push([q.at, 'a closure of the stitch table: ' + q.kind]);
const lgrid = new Map(); for (const [at, what] of listedEnds) { const c = cell(at); if (!lgrid.has(c)) lgrid.set(c, []); lgrid.get(c).push([at, what]); }
const listedNear = (p, lim) => { const cx = Math.floor(p[0] / 0.05), cy = Math.floor(p[1] / 0.05); let best = null, bd = lim; for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [at, what] of lgrid.get(x + '_' + y) || []) { const d = dist(p, at); if (d < bd) { bd = d; best = what; } } return best; };
const looseMain = [], endsMain = [], endsLane = { listed: 0, atTheEdgeOfTrueScaleGround: 0, nothing: [] };
nodes.forEach((n, ni) => { if (n.e.length !== 1) return; const e = P[n.e[0]]; if (!e.usable) return; const p = n.at;
  const exit = EXITS.find((x) => dist(x.at, p) < 0.12); const arm = ALLARMS.find((a) => dist([a[1], a[2]], p) < 0.12); const dest = net.destinations.find((q) => dist(q.at, p) < 0.03); const clos = net.closures.find((q) => dist(q.at, p) < 0.03);
  const listed = listedNear(p, MAINP.has(e.pattern) || e.net ? 0.005 : 0.02);
  if (MAINP.has(e.pattern) || e.net) { const why = exit ? 'exit ' + exit.id + ' ' + exit.name : clos ? (clos.kind || 'closure') + ': ' + (clos.listed || clos.name) : arm ? 'closed arm: ' + arm[0] : dest ? dest.why : listed ? listed : e.addedLane ? 'a court' : null;
    (why ? endsMain : looseMain).push({ at: p, road: e.name || e.real || '(unnamed ' + e.pattern + ')', cls: e.cls, pattern: e.pattern, district: e.d, id: e.id, why }); }
  else if (listed || e.addedLane || e.own) endsLane.listed++; else endsLane.nothing.push({ at: p, district: e.d, id: e.id, pattern: e.pattern, km: r3(e.km) }); });
// 6c. everything a player can use lies inside the edge
const outside = []; for (const e of P) { if (!e.usable && e.status !== 'set') continue; const far = e.p.filter((q) => !inPoly(q, EDGEP) && edgeDist(q) > 0.008); if (far.length) { const exit = EXITS.find((x) => e.p.some((q) => dist(x.at, q) < 0.15)); outside.push({ district: e.d, id: e.id, road: e.name || e.real || '(unnamed ' + e.pattern + ')', status: e.status, at: far[0], beyondM: Math.round(Math.max(...far.map(edgeDist)) * 1000), exit: exit ? exit.id : null }); } }

// ---------------------------------------------------------------- 8. what the frame bake needs: one list of each kind
const addPatches = [], closuresAll = [], gatesAll = [], uturnsAll = [], exceptions = [], footLayers = [], levelCrossings = [], arches = [];
for (const id of IDS) { const j = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/districts', id + '.json'), 'utf8'));
  for (const d of j.drawn || []) if (!d.notBuilt) addPatches.push({ district: id, id: d.id, kind: d.drawnRamp ? 'drawn ramp' : 'drawn street', name: d.name || d.realName || '', source: d.source, pattern: d.pattern, widthM: d.widthM, lengthKm: d.lengthKm, why: d.why });
  for (const a of j.added || []) addPatches.push({ district: id, id: a.id, kind: 'added lane and court', name: a.name, source: 'invented', pattern: a.pattern, widthM: a.widthM, lengthKm: a.lengthKm, why: a.why });
  for (const u of j.uturnGaps || []) { uturnsAll.push({ district: id, ...u }); addPatches.push({ district: id, id: u.id, kind: 'U-turn gap', name: u.name, source: 'invented', why: u.why }); }
  for (const a of j.arches || []) { arches.push({ district: id, ...a }); addPatches.push({ district: id, id: a.id || a.name, kind: 'gateway arch', name: a.name || a.street || '', source: 'invented', why: a.why || a.how || '' }); }
  for (const L of j.footLayers || []) { footLayers.push({ district: id, id: L.id, name: L.name, kind: L.kind, level: L.level, heightM: L.heightM, lengthKm: L.lengthKm, source: L.source, pts: L.pts }); if (!/bake|metro\.json/i.test(L.source || '')) addPatches.push({ district: id, id: L.id, kind: 'foot layer', name: L.name, source: L.source || 'design', lengthKm: L.lengthKm, why: L.why }); }
  for (const c of j.closures || []) { if (stitchClosures.some((q) => q.replaces && dist(q.replaces, c.at) < 0.002)) continue; closuresAll.push({ district: id, ...c }); } // a closure the table moved with its lane end (`replaces`, P2-239) is not built twice
  for (const g of j.gates || []) gatesAll.push({ district: id, ...g });
  for (const x of j.levelCrossings || []) levelCrossings.push({ district: id, ...x });
  for (const w of j.waysIn || []) if (w.listedException) exceptions.push({ district: id, block: w.block, vehicleWaysIn: w.vehicle, footWaysIn: w.foot, why: w.listedException });
  if (id === 'KG') for (const pl of j.places || []) if (/^Yard Phatak: /.test(pl.name)) levelCrossings.push({ district: id, name: 'Yard Phatak', at: pl.at, what: 'the level crossing on the yard lane below the old bridge (a mission set)' });
  for (const w of j.waysInExceptions || []) exceptions.push({ district: id, ...w });
}
// closed arms: the junction each stands at, and a mouth of 30 m up the arm (ROAD_RULES.md section 17, point 8)
const closedArms = ALLARMS.map(([name, x, y, how]) => { let best = null, bd = 0.6; nodes.forEach((n, ni) => { if (!n.e.some((i) => P[i].usable && (P[i].net || MAINP.has(P[i].pattern)))) return; const d = dist(n.at, [x, y]); if (d < bd) { bd = d; best = ni; } });
  if (best == null) return { name, how, at: [x, y], junction: null }; const j = nodes[best].at; const L = dist(j, [x, y]) || 1; const u = L > 0.02 ? [(x - j[0]) / L, (y - j[1]) / L] : null;
  // the arm leaves between the roads that are there: if the listed point is on the junction, it leaves opposite the mean of the roads
  let dir = u; if (!dir) { let sx = 0, sy = 0; for (const i of nodes[best].e) { const e = P[i]; const q = e.na === best ? e.p[1] : e.p[e.p.length - 2]; const l = dist(q, j) || 1; sx += (q[0] - j[0]) / l; sy += (q[1] - j[1]) / l; } const l = Math.hypot(sx, sy) || 1; dir = [-sx / l, -sy / l]; }
  return { name, how, junction: j, listedAt: [x, y], junctionIsM: Math.round(bd * 1000), mouth: [j, [r3(j[0] + dir[0] * 0.03), r3(j[1] + dir[1] * 0.03)]], closureStandsM: 30 }; });
// exits: the node each stands at, and its U-turn line 60 to 100 m before it
const exits = EXITS.map((x) => { let best = null, bd = 0.4; nodes.forEach((n, ni) => { if (!n.e.some((i) => P[i].usable && (P[i].net || MAINP.has(P[i].pattern)))) return; const d = dist(n.at, x.at); if (d < bd) { bd = d; best = ni; } });
  // P2-215: an exit stands on its road. Where the nearest main junction is more than 60 m from the listed point, the nearest END of a main road within 400 m is taken
  // (exit X2 had landed on a junction of the Bhogal road, 107 m from its listed point, while Mathura Road ends at the edge 246 m from it)
  if (best == null || bd > 0.06) { let b2 = null, d2 = 0.4; nodes.forEach((n, ni) => { if (n.e.length !== 1 || !P[n.e[0]].usable || !(P[n.e[0]].net || MAINP.has(P[n.e[0]].pattern)) || P[n.e[0]].pattern === 'ramp') return; const d = dist(n.at, x.at); if (d < d2) { d2 = d; b2 = ni; } }); if (b2 != null) { best = b2; bd = d2; } }
  const u = uturnsAll.find((q) => q.at && dist(q.at, x.at) < 0.5 && /exit|naka|toll|border/i.test((q.name || '') + (q.why || '')));
  return { id: x.id, name: x.name, road: x.road, at: best == null ? x.at : nodes[best].at, listedAt: x.at, roadEndIsM: best == null ? null : Math.round(bd * 1000), uTurnLine: u ? { id: u.id, at: u.at } : null }; });

// ---------------------------------------------------------------- 8b. rule 22.6 (P2-215): something stands in every mouth
// Where a piece nobody may use (a backdrop lane, a mission set, a closed deck) leaves a road a player can use, a closure object stands in its mouth. The district builds
// list most of them. The stitch moved junctions, opened and shut pieces after that: a mouth that has no closure of its own, no gate and no closed arm gets one here.
const mouthClosures = [];
{ const have = closuresAll.concat(stitchClosures); const cg = new Map(); const ck = (p) => Math.floor(p[0] / 0.05) + '_' + Math.floor(p[1] / 0.05); const put = (c) => { const k = ck(c.at); if (!cg.has(k)) cg.set(k, []); cg.get(k).push(c); }; have.forEach(put);
  const nearC = (q) => { const out = []; const x = Math.floor(q[0] / 0.05), y = Math.floor(q[1] / 0.05); for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const c of cg.get(i + '_' + j) || []) if (dist(c.at, q) < 0.012) out.push(c); return out; };
  nodes.forEach((n) => { const N = n.e.filter((i) => !P[i].usable); if (!N.length || !n.e.some((i) => P[i].usable)) return;
    if (gatesAll.some((g) => g.at && dist(g.at, n.at) < 0.03) || closedArms.some((a) => a.junction && (dist(a.junction, n.at) < 0.06 || (a.mouth || []).some((m) => dist(m, n.at) < 0.03)))) return;
    const here = nearC(n.at); for (const i of N) { const e = P[i]; if (here.some((c) => c.arm === e.id) || mouthClosures.some((c) => c.arm === e.id && dist(c.at, n.at) < 0.012)) continue;
      const kind = e.status === 'closed' ? 'works barricade with its reason on a board, at the mouth' : e.status === 'set' ? 'a wall and a shut gate (it opens in its mission)' : (e.w || 3) < 3 || e.pattern === 'gali' ? 'the lane narrows past a handcart and a water drum' : e.pattern === 'service lane' ? 'a boom and a guard hut at the service lane mouth' : 'a lane gate with a chain, shut';
      const c = { district: e.d, at: n.at, arm: e.id, armRealName: e.real || '', widthM: e.w || 3, kind, leadsInto: e.status === 'backdrop' ? 'backdrop' : e.status === 'set' ? 'a mission set' : 'a closed deck', by: 'rule 22.6' }; mouthClosures.push(c); put(c); } }); }
const allClosures = closuresAll.concat(stitchClosures).concat(mouthClosures).map((c) => ({ ...c, barrier: closureBarrier(c.kind), stopsAWalker: true })); // rule 22.5: a closure spans the mouth

// ---------------------------------------------------------------- 9. write
const short = (o) => JSON.stringify(o).slice(0, 260);
const sumKm = (f) => r3(P.filter(f).reduce((s, e) => s + e.km, 0));
const byD = (f) => Object.fromEntries(IDS.map((id) => [id, r3(P.filter((e) => e.d === id && f(e)).reduce((s, e) => s + e.km, 0))]));
const srcOf = (e) => (e.pattern === 'u-turn gap' ? 'U-turn gap' : e.groundTrack ? 'ground track' : e.drawnByTheStitch ? 'drawn by the stitch' : e.joinPiece ? 'join piece' : e.own && e.addedLane ? 'added lane' : OWN.test(e.id) ? 'drawn street' : e.net ? 'main network' : e.frame || e.minor ? 'frame map data' : 'baked pilot');
// 6.0 levels at a junction (rule 21.23, P2-191): a junction where pieces of different levels meet, with a piece outside the built pilot among them. A piece of another
// level begins at a joint of its own road, after a ramp piece at level 0; where it begins at a ground junction the frame bake may lift the junction over the road
// beside it. The known ones (tools/roads_stitch_fixes.mjs LEVEL_JUNCTIONS_KNOWN) build without a stacked surface; one that is not known is new and counts as a failure.
const BUILT_STATUS = new Set(['open', 'drive', 'set', 'closed']);
const levelJunctions = []; for (const n of nodes) { const es = n.e.map((i) => P[i]).filter((e) => e && BUILT_STATUS.has(e.status)); if (es.length < 3 || new Set(es.map((e) => e.lvl || 0)).size < 2 || es.every((e) => srcOf(e) === 'baked pilot')) continue;
  levelJunctions.push({ at: n.at, pieces: es.map((e) => e.id + ' level ' + (e.lvl || 0)), known: LEVEL_JUNCTIONS_KNOWN.some((q) => dist(q, n.at) < 0.002) }); }
const levelJunctionsNew = levelJunctions.filter((q) => !q.known);
const stats = { piecesRead: rawCount, kmRead: r3(rawKm), cutsMadeWhereAnotherDistrictCutThePiece: cutsMade, copiesDropped: dupDropped, piecesTheOwningDistrictCut: tombstones, pieces: P.length, nodes: nodes.length, km: sumKm(() => true), kmByStatus: { open: sumKm((e) => e.status === 'open'), drive: sumKm((e) => e.status === 'drive'), backdrop: sumKm((e) => e.status === 'backdrop'), set: sumKm((e) => e.status === 'set'), closed: sumKm((e) => e.status === 'closed') },
  kmBySource: Object.fromEntries(['baked pilot', 'main network', 'frame map data', 'drawn street', 'added lane', 'U-turn gap', 'drawn by the stitch', 'join piece', 'ground track'].map((s) => [s, sumKm((e) => srcOf(e) === s)])), kmUsableByKind: Object.fromEntries(['express', 'fast', 'avenue', 'city', 'street', 'lane'].map((k) => [k, sumKm((e) => e.usable && e.kind === k)])),
  kmUsableByDistrict: byD((e) => e.usable), kmRaised: sumKm((e) => e.lvl > 0), kmBelow: sumKm((e) => e.lvl < 0), oneWayKm: sumKm((e) => e.usable && e.oneway) };
const checks = {
  districtLines: { nodesWhereTwoDistrictsMeet: lineJoins.length, mismatchOfClassLevelOrOneWay: mismatches.length, mismatches: mismatches.slice(0, 60), streetsThatRunOnIntoTheNextDistrict: onward, ofThoseThatEndAtAClosureOrWereJoinedCutBackOrShut: onwardClosed, ofThoseWithNoOtherHalf: onwardMiss.length, noOtherHalf: onwardMiss.slice(0, 40), doubleRoads: doubles.length, doubleRoadKm: r3(doubleKm), doubles: doubles.slice(0, 40), piecesHeldOnlyByANeighbour: onlyNeighbour, piecesHeldOnlyByANeighbourKm: r3(onlyNeighbourKm), endsMovedOntoTheirWayOn: joinsMade.length, worstGapClosedM: joinsMade.reduce((m2, q) => Math.max(m2, q.gapM), 0), endsMoved: joinsMade.slice(0, 80), mainPiecesCutBack: cutBack.length, mainKmCutBack: r3(cutBack.reduce((s2, e) => s2 + e.km, 0)), cutBack: (() => { const g = new Map(); for (const e of cutBack) { const k = e.d + '|' + (e.name || e.real || '(unnamed ' + e.pattern + ')'); if (!g.has(k)) g.set(k, { district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', pieces: 0, km: 0, at: e.p[0] }); const q = g.get(k); q.pieces++; q.km = r3(q.km + e.km); } return [...g.values()].sort((a, b) => b.km - a.km); })(), joinPiecesAdded: joinPieces.length, joinPieces: joinPieces.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed)', from: e.p[0], to: e.p[1], lengthM: Math.round(e.km * 1000) })), copiesWhoseStatusDiffers: statusDiffers, ofThoseTheUsableCopyWon: usableWins, usableCopyWonKm: r3(usableWinsKm), statusDiffers: statusDiffList },
  looseRoadEnds: looseMain.length, loose: looseMain, mainRoadEndsWithAReason: endsMain.length, mainRoadEnds: endsMain, laneEnds: { listedDoorGateOrClosure: endsLane.listed, inNothing: endsLane.nothing.length, nothing: endsLane.nothing.slice(0, 80) },
  sameLevelCrossings: flat.length, sameLevelCrossingsBetweenUsablePieces: flat.filter((q) => q.usable).length, crossings: flat.slice(0, 80),
  levelJunctions: levelJunctions.length, levelJunctionsNew: levelJunctionsNew.length, levelJunctionsKnownNotFound: LEVEL_JUNCTIONS_KNOWN.filter((q) => !levelJunctions.some((j) => dist(q, j.at) < 0.002)).length, levelJunctionList: levelJunctions,
  usablePiecesBeyondTheEdge: outside.length, beyondTheEdge: outside.slice(0, 80),
  networks: Object.fromEntries(Object.entries(NETS).map(([v, n]) => [v, { km: n.kmAll, mainPartKm: n.km, parts: n.parts, islands: n.islands.slice(0, 40), islandKm: r3(n.islands.reduce((s, q) => s + q.km, 0)), oneWayTrapKm: v === 'foot' ? 0 : n.trapKm, oneWayTrapKmByDesign: v === 'foot' ? 0 : r3(n.traps.filter((q) => q.byDesign).reduce((s2, q) => s2 + q.km, 0)), oneWayTrapKmOpen: v === 'foot' ? 0 : r3(n.traps.filter((q) => !q.byDesign).reduce((s2, q) => s2 + q.km, 0)), oneWayTrapsOpen: v === 'foot' ? 0 : n.traps.filter((q) => !q.byDesign).length, oneWayTraps: v === 'foot' ? [] : n.traps.slice(0, 80) }])),
};
const repList = (l) => { const g = new Map(); for (const e of l) { const k = e.d + '|' + (e.name || e.real || '(unnamed ' + (e.wasPattern || e.pattern) + ')') + '|' + (e.opened || e.carAllowed || e.notForCars || ''); if (!g.has(k)) g.set(k, { district: e.d, road: e.name || e.real || '(unnamed ' + (e.wasPattern || e.pattern) + ')', why: e.opened || e.carAllowed || e.notForCars || undefined, pieces: 0, km: 0, at: midOf(e.p).map(r3), ids: [] }); const q = g.get(k); q.pieces++; q.km = r3(q.km + e.km); if (q.ids.length < 12) q.ids.push(e.id); } return [...g.values()].sort((a, b) => b.km - a.km); };
const grp = (l, key, lim = 400) => l.slice(0, lim);
const repairsOut = { mainNetworkMadeWhole: { rule: '21.14', pieces: netAdded.length, km: r3(netAdded.reduce((s2, e) => s2 + e.km, 0)), list: netAdded.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', cls: e.cls, level: e.lvl, lengthM: Math.round(e.km * 1000), from: e.p[0], to: e.p[e.p.length - 1] })) },
  byTheTable: { entries: fixLog.length, list: fixLog }, groundTable: { rule: '22', entries: groundLog.length, list: groundLog }, closuresAtMouthsThatHadNone: { rule: '22.6', all: mouthClosures.length, list: mouthClosures.slice(0, 400).map((c) => ({ district: c.district, at: c.at, arm: c.arm, kind: c.kind })) }, knotsRemoved: { pieces: loopsRemoved.length, list: loopsRemoved }, shutMiddlesOpened: { rule: '21.19', pieces: middlesOpened.length, km: r3(middlesOpened.reduce((s2, e) => s2 + e.km, 0)), list: [...new Set(middlesOpened.map((e) => e.d + ': ' + (e.name || e.real)))] },
  cutBackToTheLastJunction: { rule: '21.20', pieces: cutBack.length, km: r3(cutBack.reduce((s2, e) => s2 + e.km, 0)), list: cutBack.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', lengthM: Math.round(e.km * 1000), done: e.done, closureAt: e.junction })) }, crossingsMended: { rule: '21.16', all: crossingsMended.length, list: crossingsMended }, nodesMerged: { rule: '21.7', all: nodeMerges.length, list: nodeMerges },
  deadEndsMadeTwoWay: { rule: '21.17', pieces: deadEndsTwoWay.length, km: r3(deadEndsTwoWay.reduce((s2, e) => s2 + e.km, 0)), list: deadEndsTwoWay.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', lengthM: Math.round(e.km * 1000), at: midOf(e.p).map(r3) })) },
  crossoversMadeTwoWay: { pieces: madeTwoWay.length, list: madeTwoWay.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', lengthM: Math.round(e.km * 1000), at: midOf(e.p).map(r3), why: e.madeTwoWayBy })) },
  gatesAtLaneEnds: { rule: '21.21', all: laneGates.length, list: laneGates.map((c) => ({ district: c.district, at: c.at, kind: c.kind, lane: c.arm })) }, streetsNoCarMayUseMadeTwoWay: noCarTwoWay,
  stubsRemoved: { rule: '21.18', pieces: stubsRemoved.length, km: r3(stubsRemoved.reduce((s2, q) => s2 + q.lengthM / 1000, 0)), list: stubsRemoved },
  shutPiecesOpened: { pieces: repairs.opened.length, km: r3(repairs.opened.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.opened) }, lanesACarMayUse: { pieces: repairs.carAllowed.length, km: r3(repairs.carAllowed.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.carAllowed) }, streetsNoCarCanReach: { pieces: repairs.notForCars.length, km: r3(repairs.notForCars.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.notForCars) }, lanesNoAutoCanReach: { pieces: repairs.notForAutos.length, km: r3(repairs.notForAutos.reduce((s2, e) => s2 + e.km, 0)) }, lanesNoTwoWheelerCanReach: { pieces: repairs.notForTwoWheelers.length, km: r3(repairs.notForTwoWheelers.reduce((s2, e) => s2 + e.km, 0)) },
  medianCrossingsMade: { all: madeCrossings.length, atAJunction: madeCrossings.filter((e) => e.atJunction).length, list: madeCrossings.map((e) => ({ id: e.id, district: e.d, road: e.onRoad, at: midOf(e.p).map(r3), lengthM: Math.round(e.km * 1000), atAJunction: e.atJunction, why: e.madeBy })) } };
console.log('main network made whole:', netAdded.length, 'pieces', r3(netAdded.reduce((s2, e) => s2 + e.km, 0)), 'km | table entries', fixLog.length, '| crossings mended', crossingsMended.length, '| nodes merged', nodeMerges.length, '| dead ends two-way', deadEndsTwoWay.length, r3(deadEndsTwoWay.reduce((s2, e) => s2 + e.km, 0)), 'km | crossovers made two-way', madeTwoWay.length, '| stubs removed', stubsRemoved.length, r3(stubsRemoved.reduce((s2, q) => s2 + q.lengthM / 1000, 0)), 'km');
for (const F of fixLog.concat(groundLog)) for (const t of F.touched) if (t.notFound) console.log('  TABLE: NOT FOUND', F.id, JSON.stringify(t));
console.log('ground table entries', groundLog.length, '| tracks', groundLog.flatMap((F) => F.touched.filter((t) => t.added)).map((t) => t.added + ' ' + t.lengthM + ' m').join(', '), '| closures put in mouths that had none (rule 22.6):', mouthClosures.length);
if (process.env.VERBOSE) { for (const e of cutBack) console.log('  cut back', e.id, e.d, e.name || e.real, Math.round(e.km * 1000) + ' m', e.done, 'closure at', JSON.stringify(e.junction)); console.log('  shut middles opened', middlesOpened.length, [...new Set(middlesOpened.map((e) => e.d + ': ' + (e.name || e.real)))].join('; ')); for (const q of crossingsMended) console.log('  crossing mended', short(q)); for (const q of nodeMerges) console.log('  nodes merged', short(q)); for (const e of joinPieces) console.log('  join piece', e.id, e.name || e.real, Math.round(e.km * 1000) + ' m', JSON.stringify(e.p), e.joinPiece); for (const q of stubsRemoved) console.log('  stub', short(q)); for (const e of deadEndsTwoWay) console.log('  dead end two-way', e.id, e.name || e.real, Math.round(e.km * 1000), JSON.stringify(midOf(e.p).map(r3))); for (const e of madeTwoWay) console.log('  crossover two-way', e.id, e.name || e.real, JSON.stringify(midOf(e.p).map(r3))); }
console.log('median crossings made', madeCrossings.length, 'of', cands.length, 'candidates | at a junction', madeCrossings.filter((e) => e.atJunction).length);
console.log('repairs: shut pieces opened', repairsOut.shutPiecesOpened.pieces, repairsOut.shutPiecesOpened.km, 'km | lanes a car may use', repairsOut.lanesACarMayUse.pieces, repairsOut.lanesACarMayUse.km, 'km | streets no car can reach', repairsOut.streetsNoCarCanReach.pieces, repairsOut.streetsNoCarCanReach.km, 'km | no auto', repairsOut.lanesNoAutoCanReach.km, 'km | no two-wheeler', repairsOut.lanesNoTwoWheelerCanReach.km, 'km');
const out = { _doc: 'THE FINAL ROAD MAP of Kalesh (P2-186 step 3, the stitch). One network of the whole frame: the built pilot, the main network outside it, the streets of the twelve districts. Game km from India Gate, x east, y north (game metres = km x 1000, z = -y). pieces: one record per piece between two nodes. a, b: node numbers (nodes[n].at). pts: the centre line. level: 0 ground, 1 or 2 raised, -1 below. status: open (walkable block or a named street), drive (drive-through), backdrop (it exists and is closed at its mouth), set (mission set: closed in free roam), closed. access: who may use it in free roam. kind: the speed class of STAGE3_PLAY.md (express, fast, avenue, city, street, lane). d: the district that holds the piece. src: where its line comes from. oneway: travel runs from a to b. Heights are not here: a road takes its height from the one ground model and the elevation solve; level and structure say which road is above. Made by tools/roads_stitch.mjs from the district builds; rules in roads/ROAD_RULES.md section 21. Metro: roads/metro.json. Rail, water, green: roads/main_network.json (rail), roads/frame_layers.json, the bake inside the pilot. The edge: roads/edge.json.',
  made: new Date().toISOString().slice(0, 10), draft: ver, pilotBake: '04c7b6d34127ff', /* P2-218: the lane sense rebake of 0420ffcc60fb55 (rule 21.5 is one function, tools/bake/roads/sense.mjs: 100 pilot pieces two-way as the design says; the graph and its piece ids are the same). 0420ffcc60fb55: rails-only rebake of 09cf6cb5301cec (Loha Pul decked lines, abutments only where a bridge meets an embankment; the same lane pieces). P2-231: heights-only rebake of 14b2ae000ff4d5 (side by side rule on, Loha Pul upper deck, dead end walls); before it P2-190: heights-only rebake of 05c52eb0ac566f (the same graph_repaired.json, the same lane pieces in plan) */ stats: { ...stats, lanesMadeTwoWay: laneTwoWay, lanesMadeTwoWayKm: r3(laneTwoWayKm) }, checks, repairs: repairsOut, exits, closedArms, loops: LOOPS.map((l) => l.name), sideClosures: allClosures.length, uturnGaps: uturnsAll, levelCrossings, waysInExceptions: exceptions, addPatches: addPatches.concat(stitchPatches).concat(madeCrossings.map((e) => ({ district: e.d, id: e.id, kind: e.atJunction ? 'median crossing at a junction' : 'U-turn gap (median crossing)', name: e.onRoad, source: 'invented', why: e.madeBy }))), gates: gatesAll, closures: allClosures, footLayers,
  nodes: nodes.map((n) => n.at),
  pieces: P.map((e) => ({ id: e.id, d: e.d, src: srcOf(e), name: e.name || '', nameKind: e.nameKind || '', realName: e.real || '', cls: e.cls, pattern: e.pattern, kind: e.kind, widthM: e.w, oneway: !!e.oneway, level: e.lvl || 0, ...(e.structure ? { structure: e.structure } : {}), status: e.status, access: e.access, ...(e.block ? { block: e.block } : {}), ...(e.netSource ? { line: e.netSource } : {}), ...(e.hand ? { hand: true } : {}), ...(e.onlyNeighbour ? { groundOf: e.onlyNeighbour } : {}), ...(e.opened ? { opened: e.opened, was: e.wasPattern + ', backdrop' } : {}), ...(e.carAllowed ? { carAllowed: e.carAllowed } : {}), ...(e.madeBy ? { madeBy: e.madeBy, onRoad: e.onRoad } : {}), ...(e.joinPiece ? { joinPiece: e.joinPiece } : {}), ...(e.drawnByTheStitch ? { drawnByTheStitch: e.drawnByTheStitch } : {}), ...(e.groundTrack ? { groundTrack: e.groundTrack } : {}), ...(e.ends ? { ends: e.ends } : {}), ...(e.addedByTheStitch ? { addedByTheStitch: e.addedByTheStitch } : {}), ...(e.shutBy ? { shutBy: e.shutBy, was: e.wasStatus } : {}), ...(e.setBy ? { setBy: e.setBy } : {}), ...(e.deadEndTwoWay ? { deadEndTwoWay: true } : {}), ...(e.madeTwoWayBy ? { madeTwoWayBy: e.madeTwoWayBy } : {}), ...(e.wasOneway ? { wasOneway: true } : {}), ...(e.cutBack ? { cutBack: e.cutBack } : {}), ...(e.openedMiddle ? { openedMiddle: e.openedMiddle } : {}), a: e.na, b: e.nb, km: r3(e.km), pts: e.p })) };
fs.writeFileSync(path.join(mapDir, 'roads/final_network.json'), JSON.stringify(out));
console.log('read', rawCount, 'pieces', r3(rawKm), 'km | cuts made', cutsMade, '| copies dropped', dupDropped, '| cut by the owner', tombstones, '| kept', P.length, 'pieces', stats.km, 'km,', nodes.length, 'nodes');
console.log('km by status', JSON.stringify(stats.kmByStatus), '| by source', JSON.stringify(stats.kmBySource));
console.log('district lines: nodes', lineJoins.length, '| mismatches', mismatches.length, '| run on', onward, 'no other half', onwardMiss.length, '| double roads', doubles.length, r3(doubleKm), 'km | held only by a neighbour', onlyNeighbour, r3(onlyNeighbourKm), 'km | status differs', statusDiffers, 'usable copy won', usableWins, r3(usableWinsKm), 'km');
for (const m of mismatches.slice(0, 12)) console.log('  mismatch', short(m)); for (const m of onwardMiss.slice(0, 8)) console.log('  no other half', short(m)); for (const m of doubles.slice(0, 8)) console.log('  double', short(m));
console.log('joins: ends moved onto their way on', joinsMade.length, 'worst gap', joinsMade.reduce((m2, q) => Math.max(m2, q.gapM), 0), 'm | join pieces added', joinPieces.length, joinPieces.map((e) => (e.name || e.real || '?') + ' ' + Math.round(e.km * 1000) + ' m').join(', '));
{ const g = new Map(); for (const e of cutBack) { const k = e.d + ' ' + (e.name || e.real || e.pattern); g.set(k, (g.get(k) || 0) + e.km); } console.log('cut back (rule I6):', cutBack.length, 'pieces', r3(cutBack.reduce((s2, e) => s2 + e.km, 0)), 'km:', [...g].sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(2)).join('; ')); }
console.log('loose main road ends', looseMain.length, '| with a reason', endsMain.length, '| lane ends listed', endsLane.listed, 'in nothing', endsLane.nothing.length); for (const m of looseMain.slice(0, 25)) console.log('  loose', short(m)); for (const m of endsLane.nothing.slice(0, 10)) console.log('  lane end', short(m));
console.log('junctions of two levels', levelJunctions.length, '| new (not in the known list)', levelJunctionsNew.length); for (const q of levelJunctionsNew) console.log('  NEW level junction', JSON.stringify(q));
console.log('crossings at one level', flat.length, 'between usable pieces', flat.filter((q) => q.usable).length); for (const m of flat.slice(0, 14)) console.log('  crossing', short(m));
console.log('usable pieces beyond the edge', outside.length); for (const m of outside.slice(0, 14)) console.log('  beyond', short(m));
for (const [v, n] of Object.entries(NETS)) { console.log('network', v, 'km', n.kmAll, 'main part', n.km, 'parts', n.parts, 'island km', r3(n.islands.reduce((s, q) => s + q.km, 0)), v === 'foot' ? '' : '| one-way trap km ' + n.trapKm + ' in ' + n.traps.length + ' | by design ' + r3(n.traps.filter((q) => q.byDesign).reduce((s2, q) => s2 + q.km, 0)) + ' km | OPEN ' + r3(n.traps.filter((q) => !q.byDesign).reduce((s2, q) => s2 + q.km, 0)) + ' km in ' + n.traps.filter((q) => !q.byDesign).length); for (const q of n.islands.slice(0, v === 'car' ? 14 : 5)) console.log('   island', short(q)); if (v !== 'foot') for (const q of n.traps.filter((t) => !t.byDesign).slice(0, v === 'car' ? 40 : 4)) console.log('   trap', short(q)); }
console.log('exits', exits.map((x) => x.id + ' ' + x.roadEndIsM + ' m' + (x.uTurnLine ? ' U' : '')).join(', '), '| arms', closedArms.map((a) => a.junctionIsM).join(','), '| add patches', addPatches.length, '| side closures', closuresAll.length, '| gates', gatesAll.length);
console.log('wrote roads/final_network.json', Math.round(fs.statSync(path.join(mapDir, 'roads/final_network.json')).size / 1e6 * 10) / 10, 'MB');
