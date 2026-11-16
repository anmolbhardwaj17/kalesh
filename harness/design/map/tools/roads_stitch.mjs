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
import { mapDir, reportDir, here } from './svg.mjs';
import { DISTRICTS } from './design_geo.mjs';
import { EXITS, ARMS, LOOPS, edgePolygon } from './roads_edge_data.mjs';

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
// ---------------------------------------------------------------- 3c. rule I6 on the whole map: a main road, a street or a ramp whose end still touches nothing is cut back
// to its last junction, again and again. It stays in the map as a road that is shut at its mouth (backdrop), so the bake of the pilot is not changed: a closure stands at the junction.
const cutBack = [];
{ const reasonAt = (q) => EXITS.some((x) => dist(x.at, q) < 0.2) || ARMS.some((a) => dist([a[1], a[2]], q) < 0.12);
  const net0 = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8')); const okEnds = net0.destinations.map((q) => q.at).concat(net0.closures.map((q) => q.at)); for (const D of dumps) for (const q of (D.ends && D.ends.haveliDoor) || []) okEnds.push(q.at);
  const okg = new Map(); for (const q of okEnds) { const c = Math.floor(q[0] / 0.1) + '_' + Math.floor(q[1] / 0.1); if (!okg.has(c)) okg.set(c, []); okg.get(c).push(q); }
  const okNear = (q) => { const cx = Math.floor(q[0] / 0.1), cy = Math.floor(q[1] / 0.1); for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const o of okg.get(x + '_' + y) || []) if (dist(o, q) < 0.03) return true; return false; };
  for (let round = 0; round < 2; round++) { const cnt = new Map(); // a stub is short: two rounds, pieces of 150 m and less. A longer road with a loose end is not cut: it is listed as loose, for a decision for (const e of P) if (e.status === 'open' || e.status === 'drive') for (const q of [e.p[0], e.p[e.p.length - 1]]) cnt.set(K(q), (cnt.get(K(q)) || 0) + 1);
    let n = 0; for (const e of P) { if (e.status !== 'drive' || e.km > 0.15 || !MAINP0.has(e.pattern) || e.pattern === 'bazaar street' || e.nameKind === 'invented' || e.own || K(e.p[0]) === K(e.p[e.p.length - 1])) continue; for (const q of [e.p[0], e.p[e.p.length - 1]]) { if (cnt.get(K(q)) !== 1 || reasonAt(q) || okNear(q)) continue; e.wasStatus = e.status; e.status = 'backdrop'; e.cutBack = 'cut back to its last junction: its far end touched nothing (rule I6)'; cutBack.push(e); n++; break; } }
    if (!n) break; } }
// ---------------------------------------------------------------- 4. nodes
const nodeIdx = new Map(), nodes = []; const nid = (q) => { const k = K(q); if (!nodeIdx.has(k)) { nodeIdx.set(k, nodes.length); nodes.push({ at: [r3(q[0]), r3(q[1])], e: [] }); } return nodeIdx.get(k); };
P.forEach((e, i) => { e.i = i; e.na = nid(e.p[0]); e.nb = nid(e.p[e.p.length - 1]); nodes[e.na].e.push(i); nodes[e.nb].e.push(i); e.usable = e.status === 'open' || e.status === 'drive'; e.own2 = ownerOf(midOf(e.p)); });

// ---------------------------------------------------------------- 5. the district lines
const MAINP = new Set(['main road', 'street', 'ramp', 'forest road', 'bridge deck', 'bazaar street', 'walking street', 'ceremonial avenue']);
// 5a. a piece of one district that meets a piece of another: class, level and one-way sense must agree where a road runs straight on
const lineJoins = [], mismatches = [];
nodes.forEach((n, ni) => { const es = n.e.map((i) => P[i]); const ds = new Set(es.map((e) => e.d)); if (ds.size < 2) return; lineJoins.push(ni);
  const main = es.filter((e) => MAINP.has(e.pattern) && e.pattern !== 'ramp'); if (main.length !== 2 || main[0].d === main[1].d) return; const [a, b] = main;
  const dirOut = (e) => (e.na === ni ? 1 : -1); const flowOk = !(a.oneway && b.oneway) || dirOut(a) !== dirOut(b) || a.na === a.nb;
  const bad = []; if (a.cls !== b.cls) bad.push('class ' + a.cls + ' / ' + b.cls); if (a.oneway !== b.oneway) bad.push('one-way ' + a.oneway + ' / ' + b.oneway); if (!flowOk) bad.push('one-way sense'); if (Math.abs((a.w || 0) - (b.w || 0)) > 3.5 && a.cls === b.cls) bad.push('width ' + a.w + ' / ' + b.w);
  if (bad.length && (a.name || a.real) === (b.name || b.real)) mismatches.push({ at: n.at, road: a.name || a.real || '(unnamed)', districts: a.d + ' / ' + b.d, what: bad.join('; ') }); });
// 5b. a street that a district says runs on into the next district must find its other half
const onwardMiss = []; let onward = 0;
for (const D of dumps) for (const q of (D.ends && D.ends.onward) || []) { if (!/next district|runs on|district line/i.test(q.how || '')) continue; onward++; const ni = nodeIdx.get(K(q.at)); const n = ni == null ? null : nodes[ni]; if (!n || n.e.length < 2) onwardMiss.push({ district: D.id, at: q.at, street: q.street || '', how: q.how, piecesThere: n ? n.e.length : 0 }); }
// 5c. double roads: two kept pieces of different districts that lie on top of each other
const sgrid = new Map(); const scell = (x, y) => x + '_' + y; P.forEach((e) => { for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const x0 = Math.floor(Math.min(a[0], b[0]) / 0.05), x1 = Math.floor(Math.max(a[0], b[0]) / 0.05), y0 = Math.floor(Math.min(a[1], b[1]) / 0.05), y1 = Math.floor(Math.max(a[1], b[1]) / 0.05); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = scell(x, y); if (!sgrid.has(c)) sgrid.set(c, []); sgrid.get(c).push([e.i, i]); } } });
const doubles = []; let doubleKm = 0;
for (const e of P) { if (e.km < 0.012) continue; const m = midOf(e.p); const c = scell(Math.floor(m[0] / 0.05), Math.floor(m[1] / 0.05)); const seen = new Set();
  for (const [j, si] of sgrid.get(c) || []) { if (j <= e.i || seen.has(j)) continue; const o = P[j]; if (o.lvl !== e.lvl) continue; const a = o.p[si - 1], b = o.p[si]; if (segDist(m, a, b) > 0.002) continue;
    // parallel, and the ends of the shorter one lie on the other too
    const d1 = Math.min(...o.p.slice(1).map((q, k) => segDist(e.p[0], o.p[k], q))), d2 = Math.min(...o.p.slice(1).map((q, k) => segDist(e.p[e.p.length - 1], o.p[k], q))); if (d1 < 0.002 && d2 < 0.002) { seen.add(j); doubles.push({ at: m.map(r3), a: e.d + ' ' + e.id, b: o.d + ' ' + o.id, km: r3(e.km) }); doubleKm += e.km; } } }

// ---------------------------------------------------------------- 6. checks over the whole map
// 6a. crossings at one level with no junction
const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [a[0] + t * rx, a[1] + t * ry] : null; };
const flat = []; { const done = new Set();
  for (const [, list] of sgrid) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) { const [i, si] = list[x], [j, sj] = list[y]; if (i === j) continue; const k = i < j ? i + ':' + si + ':' + j + ':' + sj : j + ':' + sj + ':' + i + ':' + si; if (done.has(k)) continue; done.add(k); const a = P[i], b = P[j]; if (a.lvl !== b.lvl) continue;
    const X = segX(a.p[si - 1], a.p[si], b.p[sj - 1], b.p[sj]); if (!X) continue; if ([a.p[0], a.p[a.p.length - 1], b.p[0], b.p[b.p.length - 1]].some((q) => dist(q, X) < 0.003)) continue; // they meet at a node there
    flat.push({ at: X.map(r3), a: a.d + ' ' + a.id + ' ' + (a.name || a.real || a.pattern) + ' [' + a.status + ']', b: b.d + ' ' + b.id + ' ' + (b.name || b.real || b.pattern) + ' [' + b.status + ']', usable: a.usable && b.usable }); } }
// 6b. road ends. A main road or a street that ends at a node no other piece touches must be an exit, a pilot join that found its road, a closed arm or deck, a destination, or a listed end
const net = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8'));
const listedEnds = []; for (const D of dumps) { for (const q of (D.ends && D.ends.haveliDoor) || []) listedEnds.push([q.at, 'a door, a court or a gate (' + D.id + ')']);  for (const q of D.closures || []) listedEnds.push([q.at, 'a side closure (' + D.id + ')']); }
const lgrid = new Map(); for (const [at, what] of listedEnds) { const c = cell(at); if (!lgrid.has(c)) lgrid.set(c, []); lgrid.get(c).push([at, what]); }
const listedNear = (p, lim) => { const cx = Math.floor(p[0] / 0.05), cy = Math.floor(p[1] / 0.05); let best = null, bd = lim; for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [at, what] of lgrid.get(x + '_' + y) || []) { const d = dist(p, at); if (d < bd) { bd = d; best = what; } } return best; };
const looseMain = [], endsMain = [], endsLane = { listed: 0, atTheEdgeOfTrueScaleGround: 0, nothing: [] };
nodes.forEach((n, ni) => { if (n.e.length !== 1) return; const e = P[n.e[0]]; if (!e.usable) return; const p = n.at;
  const exit = EXITS.find((x) => dist(x.at, p) < 0.12); const arm = ARMS.find((a) => dist([a[1], a[2]], p) < 0.12); const dest = net.destinations.find((q) => dist(q.at, p) < 0.03); const clos = net.closures.find((q) => dist(q.at, p) < 0.03);
  const listed = listedNear(p, 0.02);
  if (MAINP.has(e.pattern) || e.net) { const why = exit ? 'exit ' + exit.id + ' ' + exit.name : clos ? (clos.kind || 'closure') + ': ' + (clos.listed || clos.name) : arm ? 'closed arm: ' + arm[0] : dest ? dest.why : listed ? listed : e.addedLane ? 'a court' : null;
    (why ? endsMain : looseMain).push({ at: p, road: e.name || e.real || '(unnamed ' + e.pattern + ')', cls: e.cls, pattern: e.pattern, district: e.d, id: e.id, why }); }
  else if (listed || e.addedLane || e.own) endsLane.listed++; else endsLane.nothing.push({ at: p, district: e.d, id: e.id, pattern: e.pattern, km: r3(e.km) }); });
// 6c. everything a player can use lies inside the edge
const outside = []; for (const e of P) { if (!e.usable && e.status !== 'set') continue; const far = e.p.filter((q) => !inPoly(q, EDGEP) && edgeDist(q) > 0.008); if (far.length) { const exit = EXITS.find((x) => e.p.some((q) => dist(x.at, q) < 0.15)); outside.push({ district: e.d, id: e.id, road: e.name || e.real || '(unnamed ' + e.pattern + ')', status: e.status, at: far[0], beyondM: Math.round(Math.max(...far.map(edgeDist)) * 1000), exit: exit ? exit.id : null }); } }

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
for (const e of P) { e.kind = kindOf(e); /* rule 21.5: a lane is two-way at walking pace, whatever its tag says. The one-way sense is kept on streets, main roads, ramps and decks */ if (e.oneway && e.kind === 'lane' && e.pattern !== 'u-turn gap' && e.cls !== 'link' && !['trunk', 'primary', 'secondary', 'tertiary', 'motorway'].includes(e.cls)) { e.oneway = false; e.wasOneway = true; laneTwoWay++; laneTwoWayKm += e.km; } e.access = { car: e.usable && CAR.has(e.pattern), auto: e.usable && AUTO.has(e.pattern), scooter: e.usable && SCOOT.has(e.pattern), foot: (e.usable || e.status === 'set') && !NOFOOT.has(e.pattern) && e.cls !== 'motorway' }; }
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
  for (const q of trapList) { const es = traps.filter((e) => q.idsAll.has(e.i)); const pts = es.flatMap((e) => [e.p[0], e.p[e.p.length - 1]]); const exit = EXITS.find((x) => pts.some((p) => dist(x.at, p) < 0.2)); const arm = ARMS.find((a) => pts.some((p) => dist([a[1], a[2]], p) < 0.2)); const closedNext = es.some((e) => [e.na, e.nb].some((n) => nodes[n].e.some((i) => P[i].status === 'closed' || P[i].status === 'set'))); const atEdge = pts.some((p) => edgeDist(p) < 0.03);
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
  else { e.access.car = true; e.carAllowed = why; repairs.carAllowed.push(e); } }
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
    if (m === n) continue; const key = Math.min(n, m) + ':' + Math.max(n, m); if (seenPair.has(key)) continue; seenPair.add(key);
    const cd = { n, m, km: d, road: A.name || A.real || B.name || B.real || '(unnamed main road)', d: A.d }; cands.push(cd); for (const [u, v] of [[n, m], [m, n]]) { if (!candAdj.has(u)) candAdj.set(u, []); candAdj.get(u).push([v, cd]); } }
}
const madeCrossings = [];
function makeCrossing(cd, why) { if (cd.made) return; cd.made = true; const a = nodes[cd.n].at, b = nodes[cd.m].at; const atJunction = nodes[cd.n].e.filter((i) => P[i].status !== 'cut').length > 2 || nodes[cd.m].e.filter((i) => P[i].status !== 'cut').length > 2;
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
// (3) a part of the auto or two-wheeler network that only narrower lanes reach is not that vehicle's road
for (const [veh, key] of [['auto', 'notForAutos'], ['scooter', 'notForTwoWheelers']]) { const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of P) if (e.access[veh]) { for (const n of [e.na, e.nb]) if (!par.has(n)) par.set(n, n); par.set(find(e.na), find(e.nb)); }
  const km = new Map(); for (const e of P) if (e.access[veh]) km.set(find(e.na), (km.get(find(e.na)) || 0) + e.km); const main = [...km].sort((a, b) => b[1] - a[1])[0][0];
  for (const e of P) if (e.access[veh] && find(e.na) !== main) { e.access[veh] = false; repairs[key].push(e); } }
const NETS = { car: network('car'), auto: network('auto'), scooter: network('scooter'), foot: network('foot') };


// ---------------------------------------------------------------- 8. what the frame bake needs: one list of each kind
const addPatches = [], closuresAll = [], gatesAll = [], uturnsAll = [], exceptions = [], footLayers = [], levelCrossings = [], arches = [];
for (const id of IDS) { const j = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/districts', id + '.json'), 'utf8'));
  for (const d of j.drawn || []) if (!d.notBuilt) addPatches.push({ district: id, id: d.id, kind: d.drawnRamp ? 'drawn ramp' : 'drawn street', name: d.name || d.realName || '', source: d.source, pattern: d.pattern, widthM: d.widthM, lengthKm: d.lengthKm, why: d.why });
  for (const a of j.added || []) addPatches.push({ district: id, id: a.id, kind: 'added lane and court', name: a.name, source: 'invented', pattern: a.pattern, widthM: a.widthM, lengthKm: a.lengthKm, why: a.why });
  for (const u of j.uturnGaps || []) { uturnsAll.push({ district: id, ...u }); addPatches.push({ district: id, id: u.id, kind: 'U-turn gap', name: u.name, source: 'invented', why: u.why }); }
  for (const a of j.arches || []) { arches.push({ district: id, ...a }); addPatches.push({ district: id, id: a.id || a.name, kind: 'gateway arch', name: a.name || a.street || '', source: 'invented', why: a.why || a.how || '' }); }
  for (const L of j.footLayers || []) { footLayers.push({ district: id, id: L.id, name: L.name, kind: L.kind, level: L.level, heightM: L.heightM, lengthKm: L.lengthKm, source: L.source, pts: L.pts }); if (!/bake|metro\.json/i.test(L.source || '')) addPatches.push({ district: id, id: L.id, kind: 'foot layer', name: L.name, source: L.source || 'design', lengthKm: L.lengthKm, why: L.why }); }
  for (const c of j.closures || []) closuresAll.push({ district: id, ...c });
  for (const g of j.gates || []) gatesAll.push({ district: id, ...g });
  for (const x of j.levelCrossings || []) levelCrossings.push({ district: id, ...x });
  for (const w of j.waysIn || []) if (w.listedException) exceptions.push({ district: id, block: w.block, vehicleWaysIn: w.vehicle, footWaysIn: w.foot, why: w.listedException });
  if (id === 'KG') for (const pl of j.places || []) if (/^Yard Phatak: /.test(pl.name)) levelCrossings.push({ district: id, name: 'Yard Phatak', at: pl.at, what: 'the level crossing on the yard lane below the old bridge (a mission set)' });
  for (const w of j.waysInExceptions || []) exceptions.push({ district: id, ...w });
}
// closed arms: the junction each stands at, and a mouth of 30 m up the arm (ROAD_RULES.md section 17, point 8)
const closedArms = ARMS.map(([name, x, y, how]) => { let best = null, bd = 0.6; nodes.forEach((n, ni) => { if (!n.e.some((i) => P[i].usable && (P[i].net || MAINP.has(P[i].pattern)))) return; const d = dist(n.at, [x, y]); if (d < bd) { bd = d; best = ni; } });
  if (best == null) return { name, how, at: [x, y], junction: null }; const j = nodes[best].at; const L = dist(j, [x, y]) || 1; const u = L > 0.02 ? [(x - j[0]) / L, (y - j[1]) / L] : null;
  // the arm leaves between the roads that are there: if the listed point is on the junction, it leaves opposite the mean of the roads
  let dir = u; if (!dir) { let sx = 0, sy = 0; for (const i of nodes[best].e) { const e = P[i]; const q = e.na === best ? e.p[1] : e.p[e.p.length - 2]; const l = dist(q, j) || 1; sx += (q[0] - j[0]) / l; sy += (q[1] - j[1]) / l; } const l = Math.hypot(sx, sy) || 1; dir = [-sx / l, -sy / l]; }
  return { name, how, junction: j, listedAt: [x, y], junctionIsM: Math.round(bd * 1000), mouth: [j, [r3(j[0] + dir[0] * 0.03), r3(j[1] + dir[1] * 0.03)]], closureStandsM: 30 }; });
// exits: the node each stands at, and its U-turn line 60 to 100 m before it
const exits = EXITS.map((x) => { let best = null, bd = 0.4; nodes.forEach((n, ni) => { if (!n.e.some((i) => P[i].usable && (P[i].net || MAINP.has(P[i].pattern)))) return; const d = dist(n.at, x.at); if (d < bd) { bd = d; best = ni; } }); const u = uturnsAll.find((q) => q.at && dist(q.at, x.at) < 0.5 && /exit|naka|toll|border/i.test((q.name || '') + (q.why || '')));
  return { id: x.id, name: x.name, road: x.road, at: best == null ? x.at : nodes[best].at, listedAt: x.at, roadEndIsM: best == null ? null : Math.round(bd * 1000), uTurnLine: u ? { id: u.id, at: u.at } : null }; });

// ---------------------------------------------------------------- 9. write
const sumKm = (f) => r3(P.filter(f).reduce((s, e) => s + e.km, 0));
const byD = (f) => Object.fromEntries(IDS.map((id) => [id, r3(P.filter((e) => e.d === id && f(e)).reduce((s, e) => s + e.km, 0))]));
const srcOf = (e) => (e.pattern === 'u-turn gap' ? 'U-turn gap' : e.own && e.addedLane ? 'added lane' : OWN.test(e.id) ? 'drawn street' : e.net ? 'main network' : e.frame || e.minor ? 'frame map data' : 'baked pilot');
const stats = { piecesRead: rawCount, kmRead: r3(rawKm), cutsMadeWhereAnotherDistrictCutThePiece: cutsMade, copiesDropped: dupDropped, piecesTheOwningDistrictCut: tombstones, pieces: P.length, nodes: nodes.length, km: sumKm(() => true), kmByStatus: { open: sumKm((e) => e.status === 'open'), drive: sumKm((e) => e.status === 'drive'), backdrop: sumKm((e) => e.status === 'backdrop'), set: sumKm((e) => e.status === 'set'), closed: sumKm((e) => e.status === 'closed') },
  kmBySource: Object.fromEntries(['baked pilot', 'main network', 'frame map data', 'drawn street', 'added lane', 'U-turn gap'].map((s) => [s, sumKm((e) => srcOf(e) === s)])), kmUsableByKind: Object.fromEntries(['express', 'fast', 'avenue', 'city', 'street', 'lane'].map((k) => [k, sumKm((e) => e.usable && e.kind === k)])),
  kmUsableByDistrict: byD((e) => e.usable), kmRaised: sumKm((e) => e.lvl > 0), kmBelow: sumKm((e) => e.lvl < 0), oneWayKm: sumKm((e) => e.usable && e.oneway) };
const checks = {
  districtLines: { nodesWhereTwoDistrictsMeet: lineJoins.length, mismatchOfClassLevelOrOneWay: mismatches.length, mismatches: mismatches.slice(0, 60), streetsThatRunOnIntoTheNextDistrict: onward, ofThoseWithNoOtherHalf: onwardMiss.length, noOtherHalf: onwardMiss.slice(0, 40), doubleRoads: doubles.length, doubleRoadKm: r3(doubleKm), doubles: doubles.slice(0, 40), piecesHeldOnlyByANeighbour: onlyNeighbour, piecesHeldOnlyByANeighbourKm: r3(onlyNeighbourKm), endsMovedOntoTheirWayOn: joinsMade.length, worstGapClosedM: joinsMade.reduce((m2, q) => Math.max(m2, q.gapM), 0), endsMoved: joinsMade.slice(0, 80), mainPiecesCutBack: cutBack.length, mainKmCutBack: r3(cutBack.reduce((s2, e) => s2 + e.km, 0)), cutBack: (() => { const g = new Map(); for (const e of cutBack) { const k = e.d + '|' + (e.name || e.real || '(unnamed ' + e.pattern + ')'); if (!g.has(k)) g.set(k, { district: e.d, road: e.name || e.real || '(unnamed ' + e.pattern + ')', pieces: 0, km: 0, at: e.p[0] }); const q = g.get(k); q.pieces++; q.km = r3(q.km + e.km); } return [...g.values()].sort((a, b) => b.km - a.km); })(), joinPiecesAdded: joinPieces.length, joinPieces: joinPieces.map((e) => ({ id: e.id, district: e.d, road: e.name || e.real || '(unnamed)', from: e.p[0], to: e.p[1], lengthM: Math.round(e.km * 1000) })), copiesWhoseStatusDiffers: statusDiffers, ofThoseTheUsableCopyWon: usableWins, usableCopyWonKm: r3(usableWinsKm), statusDiffers: statusDiffList },
  looseRoadEnds: looseMain.length, loose: looseMain, mainRoadEndsWithAReason: endsMain.length, mainRoadEnds: endsMain, laneEnds: { listedDoorGateOrClosure: endsLane.listed, inNothing: endsLane.nothing.length, nothing: endsLane.nothing.slice(0, 80) },
  sameLevelCrossings: flat.length, sameLevelCrossingsBetweenUsablePieces: flat.filter((q) => q.usable).length, crossings: flat.slice(0, 80),
  usablePiecesBeyondTheEdge: outside.length, beyondTheEdge: outside.slice(0, 80),
  networks: Object.fromEntries(Object.entries(NETS).map(([v, n]) => [v, { km: n.kmAll, mainPartKm: n.km, parts: n.parts, islands: n.islands.slice(0, 40), islandKm: r3(n.islands.reduce((s, q) => s + q.km, 0)), oneWayTrapKm: v === 'foot' ? 0 : n.trapKm, oneWayTrapKmByDesign: v === 'foot' ? 0 : r3(n.traps.filter((q) => q.byDesign).reduce((s2, q) => s2 + q.km, 0)), oneWayTrapKmOpen: v === 'foot' ? 0 : r3(n.traps.filter((q) => !q.byDesign).reduce((s2, q) => s2 + q.km, 0)), oneWayTrapsOpen: v === 'foot' ? 0 : n.traps.filter((q) => !q.byDesign).length, oneWayTraps: v === 'foot' ? [] : n.traps.slice(0, 80) }])),
};
const repList = (l) => { const g = new Map(); for (const e of l) { const k = e.d + '|' + (e.name || e.real || '(unnamed ' + (e.wasPattern || e.pattern) + ')') + '|' + (e.opened || e.carAllowed || e.notForCars || ''); if (!g.has(k)) g.set(k, { district: e.d, road: e.name || e.real || '(unnamed ' + (e.wasPattern || e.pattern) + ')', why: e.opened || e.carAllowed || e.notForCars || undefined, pieces: 0, km: 0, at: midOf(e.p).map(r3), ids: [] }); const q = g.get(k); q.pieces++; q.km = r3(q.km + e.km); if (q.ids.length < 12) q.ids.push(e.id); } return [...g.values()].sort((a, b) => b.km - a.km); };
const repairsOut = { shutPiecesOpened: { pieces: repairs.opened.length, km: r3(repairs.opened.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.opened) }, lanesACarMayUse: { pieces: repairs.carAllowed.length, km: r3(repairs.carAllowed.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.carAllowed) }, streetsNoCarCanReach: { pieces: repairs.notForCars.length, km: r3(repairs.notForCars.reduce((s2, e) => s2 + e.km, 0)), list: repList(repairs.notForCars) }, lanesNoAutoCanReach: { pieces: repairs.notForAutos.length, km: r3(repairs.notForAutos.reduce((s2, e) => s2 + e.km, 0)) }, lanesNoTwoWheelerCanReach: { pieces: repairs.notForTwoWheelers.length, km: r3(repairs.notForTwoWheelers.reduce((s2, e) => s2 + e.km, 0)) },
  medianCrossingsMade: { all: madeCrossings.length, atAJunction: madeCrossings.filter((e) => e.atJunction).length, list: madeCrossings.map((e) => ({ id: e.id, district: e.d, road: e.onRoad, at: midOf(e.p).map(r3), lengthM: Math.round(e.km * 1000), atAJunction: e.atJunction, why: e.madeBy })) } };
console.log('median crossings made', madeCrossings.length, 'of', cands.length, 'candidates | at a junction', madeCrossings.filter((e) => e.atJunction).length);
console.log('repairs: shut pieces opened', repairsOut.shutPiecesOpened.pieces, repairsOut.shutPiecesOpened.km, 'km | lanes a car may use', repairsOut.lanesACarMayUse.pieces, repairsOut.lanesACarMayUse.km, 'km | streets no car can reach', repairsOut.streetsNoCarCanReach.pieces, repairsOut.streetsNoCarCanReach.km, 'km | no auto', repairsOut.lanesNoAutoCanReach.km, 'km | no two-wheeler', repairsOut.lanesNoTwoWheelerCanReach.km, 'km');
const out = { _doc: 'THE FINAL ROAD MAP of Kalesh (P2-186 step 3, the stitch). One network of the whole frame: the built pilot, the main network outside it, the streets of the twelve districts. Game km from India Gate, x east, y north (game metres = km x 1000, z = -y). pieces: one record per piece between two nodes. a, b: node numbers (nodes[n].at). pts: the centre line. level: 0 ground, 1 or 2 raised, -1 below. status: open (walkable block or a named street), drive (drive-through), backdrop (it exists and is closed at its mouth), set (mission set: closed in free roam), closed. access: who may use it in free roam. kind: the speed class of STAGE3_PLAY.md (express, fast, avenue, city, street, lane). d: the district that holds the piece. src: where its line comes from. oneway: travel runs from a to b. Heights are not here: a road takes its height from the one ground model and the elevation solve; level and structure say which road is above. Made by tools/roads_stitch.mjs from the district builds; rules in roads/ROAD_RULES.md section 21. Metro: roads/metro.json. Rail, water, green: roads/main_network.json (rail), roads/frame_layers.json, the bake inside the pilot. The edge: roads/edge.json.',
  made: new Date().toISOString().slice(0, 10), draft: ver, pilotBake: '05c52eb0ac566f', stats: { ...stats, lanesMadeTwoWay: laneTwoWay, lanesMadeTwoWayKm: r3(laneTwoWayKm) }, checks, repairs: repairsOut, exits, closedArms, loops: LOOPS.map((l) => l.name), sideClosures: closuresAll.length, uturnGaps: uturnsAll, levelCrossings, waysInExceptions: exceptions, addPatches, gates: gatesAll, closures: closuresAll, footLayers,
  nodes: nodes.map((n) => n.at),
  pieces: P.map((e) => ({ id: e.id, d: e.d, src: srcOf(e), name: e.name || '', nameKind: e.nameKind || '', realName: e.real || '', cls: e.cls, pattern: e.pattern, kind: e.kind, widthM: e.w, oneway: !!e.oneway, level: e.lvl || 0, ...(e.structure ? { structure: e.structure } : {}), status: e.status, access: e.access, ...(e.block ? { block: e.block } : {}), ...(e.netSource ? { line: e.netSource } : {}), ...(e.hand ? { hand: true } : {}), ...(e.onlyNeighbour ? { groundOf: e.onlyNeighbour } : {}), ...(e.opened ? { opened: e.opened, was: e.wasPattern + ', backdrop' } : {}), ...(e.carAllowed ? { carAllowed: e.carAllowed } : {}), ...(e.madeBy ? { madeBy: e.madeBy, onRoad: e.onRoad } : {}), ...(e.joinPiece ? { joinPiece: e.joinPiece } : {}), ...(e.cutBack ? { cutBack: e.cutBack } : {}), a: e.na, b: e.nb, km: r3(e.km), pts: e.p })) };
fs.writeFileSync(path.join(mapDir, 'roads/final_network.json'), JSON.stringify(out));
const short = (o) => JSON.stringify(o).slice(0, 230);
console.log('read', rawCount, 'pieces', r3(rawKm), 'km | cuts made', cutsMade, '| copies dropped', dupDropped, '| cut by the owner', tombstones, '| kept', P.length, 'pieces', stats.km, 'km,', nodes.length, 'nodes');
console.log('km by status', JSON.stringify(stats.kmByStatus), '| by source', JSON.stringify(stats.kmBySource));
console.log('district lines: nodes', lineJoins.length, '| mismatches', mismatches.length, '| run on', onward, 'no other half', onwardMiss.length, '| double roads', doubles.length, r3(doubleKm), 'km | held only by a neighbour', onlyNeighbour, r3(onlyNeighbourKm), 'km | status differs', statusDiffers, 'usable copy won', usableWins, r3(usableWinsKm), 'km');
for (const m of mismatches.slice(0, 12)) console.log('  mismatch', short(m)); for (const m of onwardMiss.slice(0, 8)) console.log('  no other half', short(m)); for (const m of doubles.slice(0, 8)) console.log('  double', short(m));
console.log('joins: ends moved onto their way on', joinsMade.length, 'worst gap', joinsMade.reduce((m2, q) => Math.max(m2, q.gapM), 0), 'm | join pieces added', joinPieces.length, joinPieces.map((e) => (e.name || e.real || '?') + ' ' + Math.round(e.km * 1000) + ' m').join(', '));
{ const g = new Map(); for (const e of cutBack) { const k = e.d + ' ' + (e.name || e.real || e.pattern); g.set(k, (g.get(k) || 0) + e.km); } console.log('cut back (rule I6):', cutBack.length, 'pieces', r3(cutBack.reduce((s2, e) => s2 + e.km, 0)), 'km:', [...g].sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(2)).join('; ')); }
console.log('loose main road ends', looseMain.length, '| with a reason', endsMain.length, '| lane ends listed', endsLane.listed, 'in nothing', endsLane.nothing.length); for (const m of looseMain.slice(0, 25)) console.log('  loose', short(m)); for (const m of endsLane.nothing.slice(0, 10)) console.log('  lane end', short(m));
console.log('crossings at one level', flat.length, 'between usable pieces', flat.filter((q) => q.usable).length); for (const m of flat.slice(0, 14)) console.log('  crossing', short(m));
console.log('usable pieces beyond the edge', outside.length); for (const m of outside.slice(0, 14)) console.log('  beyond', short(m));
for (const [v, n] of Object.entries(NETS)) { console.log('network', v, 'km', n.kmAll, 'main part', n.km, 'parts', n.parts, 'island km', r3(n.islands.reduce((s, q) => s + q.km, 0)), v === 'foot' ? '' : '| one-way trap km ' + n.trapKm + ' in ' + n.traps.length + ' | by design ' + r3(n.traps.filter((q) => q.byDesign).reduce((s2, q) => s2 + q.km, 0)) + ' km | OPEN ' + r3(n.traps.filter((q) => !q.byDesign).reduce((s2, q) => s2 + q.km, 0)) + ' km in ' + n.traps.filter((q) => !q.byDesign).length); for (const q of n.islands.slice(0, v === 'car' ? 14 : 5)) console.log('   island', short(q)); if (v !== 'foot') for (const q of n.traps.filter((t) => !t.byDesign).slice(0, v === 'car' ? 40 : 4)) console.log('   trap', short(q)); }
console.log('exits', exits.map((x) => x.id + ' ' + x.roadEndIsM + ' m' + (x.uTurnLine ? ' U' : '')).join(', '), '| arms', closedArms.map((a) => a.junctionIsM).join(','), '| add patches', addPatches.length, '| side closures', closuresAll.length, '| gates', gatesAll.length);
console.log('wrote roads/final_network.json', Math.round(fs.statSync(path.join(mapDir, 'roads/final_network.json')).size / 1e6 * 10) / 10, 'MB');
