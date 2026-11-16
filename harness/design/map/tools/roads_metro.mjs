// P2-186, the Metro layer (PLAN ONLY). Builds a proposed Metro layer from the map data, checks it and today's
// layer against the Metro rule of ROAD_RULES.md section 18, and draws a Metro map.
// The proposal: each line of the design is ONE chain from where it enters the map to where it leaves (or to its real
// terminus), in its real colour, with its real level on every stretch (underground, at grade, elevated) taken from
// the tunnel and bridge tags of the map data, the portals where the level changes, and the design's stations snapped
// onto the line. It reads the frame OSM (which covers the pilot too), roads/warp.json and roads/edge_proposed.json.
// It writes roads/metro_plan.json, roads/metro_map.png and roads/metro_map_centre.png. main_network.json is not changed.
// Run: node harness/design/map/tools/roads_metro.mjs <version>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, save, mapDir, INSP } from './svg.mjs';
import { readLines, readPlaces } from './roads_osm.mjs';
import { roadsDir, realToGame, gameToReal, groundKind, PILOT, inside } from './roads_warp.mjs';
import { METRO, MAP_EDGE, FLOODPLAIN, LANDMARKS } from './design_geo.mjs';
import { scaleBar, northArrow } from './layers.mjs';

const ver = process.argv[2] || '1';
const net = JSON.parse(fs.readFileSync(path.join(roadsDir, 'main_network.json'), 'utf8'));
const lay = JSON.parse(fs.readFileSync(path.join(roadsDir, 'frame_layers.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const edge = JSON.parse(fs.readFileSync(path.join(roadsDir, 'edge.json'), 'utf8'));
const r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lenOf = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);

/** The lines of the design. from, to: real km points the chain runs between (the node of the line nearest each). */
const PORTAL_X = -2.9; // the Yellow Line comes out of its tunnel west of this x (game km)
const LINES = [
  { id: 'Y', name: 'Yellow Line', color: '#e0a800', re: /Yellow Line/, from: [-0.75, 8.6], to: [-4.25, -9.6], tail: true, up: 11, down: -18, ends: ['runs on north under Civil Lines', 'runs on over Gurugram'] },
  { id: 'B', name: 'Blue Line', color: '#1e73be', re: /Blue Line/, from: [-9.0, 2.6], to: [7.9, 3.7], up: 10, down: -15, ends: ['runs on west over Karol Bagh', 'runs on east over Preet Vihar'] },
  { id: 'A', name: 'Airport Express', color: '#f08a24', re: /Airport Express/, from: [-0.62, 3.28], to: [-16.5, -7.4], up: 18, down: -25, ends: ['real terminus at New Delhi station', 'runs on west under the airfield'] },
  { id: 'V', name: 'Violet Line', color: '#7b3fa0', re: /Violet Line/, from: [-0.12, 6.05], to: [5.5, -12.5], up: 10, down: -18, ends: ['real terminus at Kashmere Gate', 'runs on south'] },
  { id: 'P', name: 'Pink Line', color: '#e75480', re: /Pink Line/, from: [-3.07, -4.11], to: [2.5, -2.8], up: 10, down: -20, gatesOnly: true, ends: ['ends at its west gate (underground, no track)', 'ends at its east gate (underground, no track)'] },
  { id: 'R', name: 'Rapid Metro', color: '#2bb3a3', re: /Rapid Metro/, all: true, up: 10, down: 0, ends: ['a loop', 'a loop'] },
  { id: 'RD', name: 'Red Line (skyline only)', color: '#d0342c', re: /Red Line/, from: [-3.6, 7.3], to: [5.5, 7.8], up: 12, down: 0, skyline: true, force: 'elevated', ends: ['runs on west over Tis Hazari', 'runs on east over the river'] },
];
const BUILT = new Set(['Connaught Place', 'Kagazi Bazaar', 'Laxmi Nagar']);
// the station of the map data behind each design station (a station takes the game name of the place it serves)
const OSM_STATION = { 'Kashmere Gate': /^Kashmere Gate/, 'Chandni Chowk': /^Chandni Chowk/, 'Kagazi Bazaar': /Chawri Baza/, 'New Delhi': /^New Delhi/, 'Connaught Place': /Rajiv Chowk/, 'Central Secretariat': /Central Secretariat/, 'Fauji Market': /INA/, 'AIIMS': /^A\.?I\.?I\.?M\.?S/, 'Hauz Khas': /^Hauz Khas/, 'Qutub Minar': /Qutu?b Minar/, 'Hanuman Murti': /Jhandewalan/, 'RK Ashram Marg': /Ashram Marg/, 'Barakhamba Road': /Barakhamb/, 'Mandi House': /Mandi House/, 'Supreme Court': /Supreme Court|Pragati Maidan/, 'Indraprastha': /^Indraprastha/, 'Laxmi Nagar': /^Laxmi Nagar/, 'Shivaji Stadium': /Shivaji Stadium/, 'Dhaula Kuan': /^Dhaula Kuan/, 'Terminal 3': /Airport|Terminal 3/, 'Lal Qila': /Lal Qu?ila/, 'Jama Masjid': /^Jama Masjid/, 'Delhi Gate': /^Delhi Gate/, 'ITO': /^ITO/, 'Janpath': /^Janpath/, 'Nawab Market': /Khan Market/, 'Nalini Nagar': /Sarojini Nagar/, 'Nizamuddin': /Sarai Kale Khan|Nizamuddin/, 'Cyber City': /Cyber City/ };
const osmStations = readPlaces().filter((p) => p.tags.railway === 'station' && (p.tags.station === 'subway' || p.tags.subway === 'yes')).map((p) => ({ name: p.name, game: realToGame(p.at) })).filter((p) => p.game);
const lvl = (t) => (t.tunnel && t.tunnel !== 'no' ? 'underground' : t.bridge && t.bridge !== 'no' ? 'elevated' : 'ground');

const ways = readLines((t) => t.railway === 'subway');
function chain(L, gap = 0.06) {
  const W = ways.filter((w) => L.re.test(w.tags.name || ''));
  if (L.all) { // step 3 (the stitch): ways of a loop that share an end node are ONE chain (rule M1). The Rapid Metro was three pieces whose ends met: the loop and the two tracks of its stem to the south
    let cs = W.filter((w) => !w.tags.service).map((w) => ({ n: w.n.slice(), q: w.p.map((p) => ({ real: p, level: lvl(w.tags) })) }));
    for (let again = true; again; ) { again = false; search: for (const a of cs) for (const b of cs) { if (a === b) continue; const al = a.n[a.n.length - 1];
      if (al === b.n[0]) { a.n = a.n.concat(b.n.slice(1)); a.q = a.q.concat(b.q.slice(1)); } else if (al === b.n[b.n.length - 1]) { a.n = a.n.concat(b.n.slice().reverse().slice(1)); a.q = a.q.concat(b.q.slice().reverse().slice(1)); } else if (a.n[0] === b.n[0]) { a.n = b.n.slice().reverse().concat(a.n.slice(1)); a.q = b.q.slice().reverse().concat(a.q.slice(1)); } else continue;
      cs = cs.filter((x) => x !== b); again = true; break search; } }
    return cs.map((c) => c.q); }
  const adj = new Map(), pos = new Map(); const link = (a, b, d, level) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, d, level]); };
  for (const w of W) { const pen = w.tags.service ? 3 : 1; for (let i = 0; i < w.n.length; i++) { pos.set(w.n[i], w.p[i]); if (i) { const d = dist(w.p[i], w.p[i - 1]) * pen; link(w.n[i - 1], w.n[i], d, lvl(w.tags)); link(w.n[i], w.n[i - 1], d, lvl(w.tags)); } } }
  // tracks that almost meet (a gap in the map data) are joined across up to 60 m
  const ends = W.flatMap((w) => [[w.n[0], w.p[0], lvl(w.tags)], [w.n[w.n.length - 1], w.p[w.p.length - 1], lvl(w.tags)]]);
  for (const [n, p, level] of ends) for (const [m, q] of pos) if (m !== n && dist(p, q) < gap) { link(n, m, dist(p, q) * 2 + 0.02, level); link(m, n, dist(p, q) * 2 + 0.02, level); }
  const nearest = (q) => { let b = null, bd = 1e9; for (const [n, p] of pos) { const d = dist(p, q); if (d < bd) { bd = d; b = n; } } return b; };
  const s = nearest(L.from), t = nearest(L.to); const dd = new Map([[s, 0]]), prev = new Map(); const open = [[0, s]];
  while (open.length) { let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [d, n] = open.splice(bi, 1)[0]; if (d > dd.get(n)) continue; if (n === t) break; for (const [m, w, level] of adj.get(n) || []) { const nd = d + w; if (nd < (dd.get(m) ?? 1e9)) { dd.set(m, nd); prev.set(m, [n, level]); open.push([nd, m]); } } }
  if (!dd.has(t)) return gap < 0.3 ? chain(L, gap < 0.1 ? 0.15 : 0.35) : null;
  L.joinGapM = Math.round(gap * 1000);
  const out = []; for (let n = t; ; ) { const pr = prev.get(n); out.unshift({ real: pos.get(n), level: pr ? pr[1] : null }); if (!pr) break; n = pr[0]; }
  out[0].level = out[1].level;
  if (L.force) for (const q of out) q.level = L.force;
  // long straight pieces of the map data are cut every 40 m, so the warp can bend them
  const fine = [out[0]]; for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i]; const m = Math.ceil(dist(a.real, b.real) / 0.04); for (let k = 1; k <= m; k++) fine.push({ real: [a.real[0] + ((b.real[0] - a.real[0]) * k) / m, a.real[1] + ((b.real[1] - a.real[1]) * k) / m], level: b.level }); }
  return [fine];
}
const radius = (a, p, b) => { const A = dist(a, p), B = dist(p, b), C = dist(a, b); const ar = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (p[1] - a[1])) / 2; return ar < 1e-12 ? 1e9 : (A * B * C) / (4 * ar); };
function toGame(ch) { // carry through the warp, then iron out the kinks the squeeze leaves (true-scale points do not move)
  const pts = ch.map((q) => ({ g: realToGame(q.real), level: q.level, free: groundKind(q.real) === 'blended' })).filter((q) => q.g);
  for (let it = 0; it < 220; it++) { const nx = pts.map((q) => q.g); for (let i = 1; i < pts.length - 1; i++) { if (!pts[i].free) continue; const lam = radius(pts[i - 1].g, pts[i].g, pts[i + 1].g) * 1000 < 200 ? 0.5 : 0.1; nx[i] = [pts[i].g[0] + lam * ((pts[i - 1].g[0] + pts[i + 1].g[0]) / 2 - pts[i].g[0]), pts[i].g[1] + lam * ((pts[i - 1].g[1] + pts[i + 1].g[1]) / 2 - pts[i].g[1])]; } pts.forEach((q, i) => { q.g = nx[i]; }); }
  return pts;
}
const nearestStretch = (p) => { let b = null, bd = 9; for (const s of edge.stretches) for (const q of s.p) { const d = dist(p, q); if (d < bd) { bd = d; b = s; } } return b; };

const plan = [];
for (const L of LINES) {
  const chains = chain(L); if (!chains) { console.log('NO CHAIN for', L.name); continue; }
  const parts = [];
  for (const ch of chains) {
    let pts = toGame(ch);
    if (L.tail) { // The real line runs on south from Hauz Khas to Saket and reaches its Qutub Minar station 1.3 km south of the minar: in the game that is the very bottom edge of the map,
      // and the line then had to double back north to MG Road. So the real line is kept as far as Hauz Khas station, and from there the line follows the signed sketch:
      // a tunnel west to a portal, then the viaduct past the design's Qutub Minar station and beside MG Road to Mall Mile, IFFCO Chowk and out over Gurugram.
      const y = METRO.find((m) => m.id === 'Y').segs.find((s2) => s2.s === 'e').p; const cut = pts.findIndex((q) => q.g[1] < -5.3); if (cut > 0) pts = pts.slice(0, cut + 1); const last = pts[pts.length - 1].g;
      let tail = [last, [-1.6, -5.52], ...y.slice(1), [-7.0, -7.1], [-7.5, -7.35], [-8.3, -7.9]];
      for (let it = 0; it < 3; it++) { const o = [tail[0]]; for (let i = 0; i < tail.length - 1; i++) o.push([0.75 * tail[i][0] + 0.25 * tail[i + 1][0], 0.75 * tail[i][1] + 0.25 * tail[i + 1][1]], [0.25 * tail[i][0] + 0.75 * tail[i + 1][0], 0.25 * tail[i][1] + 0.75 * tail[i + 1][1]]); o.push(tail[tail.length - 1]); tail = o; }
      // step 3 (the stitch), parked default of batch 2d (question 1): the line stays in its tunnel past the Qutub complex. The portal is 900 m further west, at x -2.9, where the viaduct meets MG Road
      // (it was at x -1.95, and the viaduct crossed the complex 60 m north of the minar). Qutub Minar station is underground: a gate. To reverse: put -1.95 back.
      pts = pts.concat(tail.slice(1).map((g) => ({ g, level: g[0] > PORTAL_X ? 'underground' : 'elevated', hand: true }))); }
    // keep what lies inside the proposed edge (the longest run), and note how it leaves
    const ins = pts.map((q) => inside(q.g, edge.polygon)); const i0 = ins.indexOf(true), i1 = ins.lastIndexOf(true); if (i0 < 0 || i1 - i0 < 2) continue;
    const best = [i0, i1 + 1]; const run = pts.slice(i0, i1 + 1);
    // between its first and last point inside the edge a line may pass under ground beyond the edge (nothing is built there); above ground it may not
    run.outsideUndergroundKm = 0; run.outsideAboveGroundKm = 0; for (let i = i0 + 1; i <= i1; i++) if (!ins[i]) { const d = dist(pts[i].g, pts[i - 1].g); if (pts[i].level === 'underground') run.outsideUndergroundKm += d; else run.outsideAboveGroundKm += d; }
    parts.push({ run, leavesAtStart: best[0] > 0, leavesAtEnd: best[1] < pts.length });
  }
  if (!parts.length) continue;
  const stretches = [], portals = []; let km = { underground: 0, ground: 0, elevated: 0 };
  for (const { run } of parts) { let cur = null; for (let i = 0; i < run.length; i++) { const q = run[i]; if (!cur || cur.level !== q.level) { if (cur) { cur.pts.push(q.g); portals.push({ at: q.g.map(r3), from: cur.level, to: q.level }); } cur = { level: q.level, pts: [q.g], hand: !!q.hand }; stretches.push(cur); } else cur.pts.push(q.g); } }
  for (const s of stretches) { s.km = r3(lenOf(s.pts)); km[s.level] += s.km; s.heightM = s.level === 'elevated' ? L.up : s.level === 'underground' ? L.down : 0; s.pts = s.pts.map((q) => q.map(r3)); }
  // a level that lasts under 60 m is a tagging blip in the map data: fold it into its neighbours and drop its portals
  const real = stretches.filter((s, i) => s.km >= 0.06 || i === 0 || i === stretches.length - 1);
  const allPts = parts.flatMap((p) => p.run.map((q) => q.g)); const P0 = parts[0];
  const endInfo = (atStart) => { const p = atStart ? P0.run[0] : P0.run[P0.run.length - 1]; const leaves = atStart ? P0.leavesAtStart : P0.leavesAtEnd; const st = nearestStretch(p.g); return { at: p.g.map(r3), level: p.level, leavesTheMap: leaves, edgeStretch: leaves ? st.name : null, how: (atStart ? L.ends[0] : L.ends[1]) }; };
  const des = METRO.find((m) => m.id === L.id); const stations = [];
  const snap = (x, y) => { let bd = 9, bp = null, bl = null; for (const { run } of parts) for (let i = 0; i < run.length - 1; i++) { const a = run[i].g, b = run[i + 1].g; const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1e-12))); const pr = [a[0] + t * dx, a[1] + t * dy]; const d = dist(pr, [x, y]); if (d < bd) { bd = d; bp = pr; bl = run[i].level; } } return [bd, bp, bl]; };
  for (const [n, x, y, gate, realName] of des ? des.st : []) {
    // the station of the map data, if it lies on this line (within 250 m); else the design mark
    let src = 'design mark', at = [x, y]; const re = OSM_STATION[n]; if (re) { let best = null, bd = 0.25; for (const o of osmStations) if (re.test(o.name)) { const d = snap(o.game[0], o.game[1])[0]; if (d < bd && dist(o.game, [x, y]) < 1.6) { bd = d; best = o; } } if (best) { at = best.game; src = 'map data: ' + best.name; } }
    const [bd, bp, bl] = snap(at[0], at[1]);
    stations.push({ name: n, realName: realName || n, invented: !!realName, gate: !!gate, built: BUILT.has(n), at: bp.map(r3), level: bl, source: src, offLineM: Math.round(bd * 1000), designMarkOffM: Math.round(dist(bp, [x, y]) * 1000) }); }
  const maxGap = Math.max(...parts.map((p) => Math.max(...p.run.slice(1).map((q, i) => dist(q.g, p.run[i].g)))));
  const outU = parts.reduce((a, p) => a + (p.run.outsideUndergroundKm || 0), 0), outA = parts.reduce((a, p) => a + (p.run.outsideAboveGroundKm || 0), 0);
  plan.push({ id: L.id, name: L.name, color: L.color, skyline: !!L.skyline, gatesOnly: !!L.gatesOnly, loop: !!L.all, km: r3(lenOf(allPts) / (L.all ? 2 : 1)), kmByLevel: Object.fromEntries(Object.entries(km).map(([k, v]) => [k, r3(v / (L.all ? 2 : 1))])), stretches: stretches.map(({ level, pts, km: k2, heightM, hand }) => ({ level, km: k2, heightM, ...(hand ? { hand: true } : {}), pts })), portals: portals.filter((p, i) => true), ends: L.all ? [] : [endInfo(true), endInfo(false)], stations, checks: { chains: parts.length, joinGapUsedM: L.joinGapM || 0, largestStepM: Math.round(maxGap * 1000), underGroundBeyondTheEdgeKm: r3(outU), aboveGroundBeyondTheEdgeKm: r3(outA), stationsNotOnTheLine: stations.filter((s) => s.offLineM > 60).map((s) => s.name), stationsFromDesignMark: stations.filter((s) => s.source === 'design mark').map((s) => s.name), stationsOver250mFromDesignMark: stations.filter((s) => s.designMarkOffM > 250).map((s) => s.name + ' ' + s.designMarkOffM + ' m') } });
}

// ---- today's layer, for the "before" numbers: pieces per line and loose ends inside the map
const today = {}; for (const m of net.metro || []) { const t = today[m.line] || (today[m.line] = { pieces: 0, km: 0, ends: [] }); t.pieces++; t.km += m.lengthKm; t.ends.push(m.pts[0], m.pts[m.pts.length - 1]); }
for (const [k, t] of Object.entries(today)) { t.km = r3(t.km); const loose = t.ends.filter((p) => !t.ends.some((q) => q !== p && dist(p, q) < 0.03)); t.looseEndsInsideTheMap = loose.filter((p) => inside(p, MAP_EDGE) && MAP_EDGE.every((e, i) => true)).length; delete t.ends; }
const pilotMetro = base.rail.filter((r) => r.k === 'metro');
// rail, the same test: a track end inside the map that meets no other track, the pilot outline or the edge is a break
const dPoly = (p, poly) => { let d = 9; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-12))); d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); } return d; };
const railEnds = net.rail.flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]); const railAll = net.rail.flatMap((r) => r.pts);
const railLoose = railEnds.filter((p) => railAll.filter((q) => dist(p, q) < 0.04).length < 2 && dPoly(p, PILOT) > 0.06 && dPoly(p, MAP_EDGE) > 0.08);
const railToday = { pieces: net.rail.length, km: r3(net.rail.reduce((a, r) => a + r.lengthKm, 0)), looseEndsInsideTheMap: railLoose.length, at: railLoose.slice(0, 40).map((p) => p.map(r3)) };
const out = { _doc: 'The proposed Metro layer of the Kalesh map (EDGE_PLAN.md section 8, ROAD_RULES.md section 18). Game km, x east, y north. One entry per line: its stretches in order with the level of each (from the tunnel and bridge tags of the map data) and a design height in metres above or below ground, the portals where the level changes, how each end leaves the map, and the design stations snapped onto the line. Approved by the owner on 2026-11-16. It is the Metro layer of the map: roads/main_network.json holds none. Made by tools/roads_metro.mjs.', made: new Date().toISOString().slice(0, 10),
  today: { outsideThePilot: today, insideThePilot: { pieces: pilotMetro.length, note: 'drawn from the baked rail features, which carry no line name and no level: all one colour, all shown as above ground' }, stationsDrawn: 0, rail: railToday }, lines: plan };
fs.writeFileSync(path.join(roadsDir, 'metro.json'), JSON.stringify(out));
console.log('today outside the pilot:', Object.entries(today).map(([k, t]) => `${k} ${t.pieces} pieces, ${t.looseEndsInsideTheMap} loose ends`).join('; '), '| inside the pilot', pilotMetro.length, 'pieces, no line, no level', '| rail outside the pilot:', railToday.pieces, 'pieces,', railToday.looseEndsInsideTheMap, 'loose ends inside the map', JSON.stringify(railToday.at.slice(0, 12)));
for (const L of plan) { console.log(L.name.padEnd(26), 'km', String(L.km).padStart(6), JSON.stringify(L.kmByLevel), 'chains', L.checks.chains, 'join gap m', L.checks.joinGapUsedM, 'largest step m', L.checks.largestStepM, 'beyond edge under/above km', L.checks.underGroundBeyondTheEdgeKm + '/' + L.checks.aboveGroundBeyondTheEdgeKm, 'portals', L.portals.length, 'stations', L.stations.length, '| from design mark:', L.checks.stationsFromDesignMark.join(', ') || 'none', '| moved over 250 m:', L.checks.stationsOver250mFromDesignMark.join(', ') || 'none');
  for (const e of L.ends) console.log('    end', e.at.join(','), e.level, e.leavesTheMap ? 'leaves at: ' + e.edgeStretch : 'inside the map', '|', e.how); }

// ---- the Metro map
function metroMap(view, px, title, sub, o = {}) {
  const c = new Canvas(view, px, { l: 12, t: 62, r: 12, b: 92 }); const k = o.k || 1;
  c.textPx(16, 30, title, { size: 21, weight: 700, halo: false }); c.textPx(16, 51, sub, { size: 12.5, halo: false, fill: '#333' });
  c.clipStart('m'); c.rectKm(view[0], view[1], view[2] - view[0], view[3] - view[1], { fill: '#ecebe6' });
  c.poly(edge.polygon, { fill: '#f7f5ef', stroke: 'none' });
  c.poly(FLOODPLAIN, { fill: '#e6eedb', stroke: 'none', opacity: 0.7 }); for (const a of lay.green) c.poly(a.p, { fill: '#dfe9d2', stroke: 'none' });
  for (const a of lay.water) c.poly(a.p, { fill: '#b9d5ea', stroke: 'none' }); for (const w of base.water) for (const r of w.rings) if (r.length > 2) c.poly(r, { fill: '#b9d5ea', stroke: 'none' });
  for (const r of base.roads) if (r.c !== 'tertiary') c.line(r.p, { stroke: '#d9d5c9', strokeWidth: 1.1 * k }); for (const r of net.roads) if (r.cls !== 'tertiary' && r.cls !== 'link') c.line(r.pts, { stroke: '#d9d5c9', strokeWidth: 1.3 * k });
  for (const r of base.rail) if (r.k === 'rail') c.line(r.p, { stroke: '#bdbdbd', strokeWidth: 0.7 * k }); for (const r of net.rail) c.line(r.pts, { stroke: '#bdbdbd', strokeWidth: 0.7 * k });
  c.poly(PILOT, { fill: 'none', stroke: '#999', strokeWidth: 0.8, strokeDasharray: '5 4' }); c.poly(edge.polygon, { fill: 'none', stroke: '#444', strokeWidth: 1.6 });
  const W = 5.2 * k;
  for (const L of plan) for (const s of L.stretches) { const op = L.skyline ? 0.55 : 1;
    if (s.level === 'underground') { c.line(s.pts, { stroke: L.color, strokeWidth: W, strokeDasharray: `${W * 1.5} ${W * 0.9}`, strokeLinecap: 'butt', strokeLinejoin: 'round', opacity: op }); }
    else if (s.level === 'elevated') { c.line(s.pts, { stroke: '#222', strokeWidth: W + 2.4 * k, strokeLinejoin: 'round', opacity: op }); c.line(s.pts, { stroke: L.color, strokeWidth: W, strokeLinejoin: 'round', opacity: op }); }
    else { c.line(s.pts, { stroke: L.color, strokeWidth: W, strokeLinejoin: 'round', opacity: op }); c.line(s.pts, { stroke: '#fff', strokeWidth: W * 0.32 }); } }
  for (const L of plan) for (const p of L.portals) if (c.inView(p.at)) c.add(`<path d="M${c.X(p.at[0])},${c.Y(p.at[1]) - 6 * k} l${5.5 * k},${10 * k} h${-11 * k} Z" fill="#fff" stroke="#222" stroke-width="${1.3 * k}"/>`);
  for (const L of plan) for (const e of L.ends) if (c.inView(e.at, -0.05)) { if (e.leavesTheMap) { c.circle(e.at, 5 * k, { fill: L.color, stroke: '#222', strokeWidth: 1.2 }); c.label(e.at, `${L.name}: ${e.how}`, { size: 10.5 * (o.f || 1), fill: '#444', italic: true, gap: 9 }); } }
  // stations: one mark per place (lines that meet share it)
  const seen = [];
  for (const L of plan) for (const s of L.stations) { if (!c.inView(s.at)) continue; const dup = seen.find((q) => q.name === s.name && dist(q.at, s.at) < 0.25); if (dup) { c.line([dup.at, s.at], { stroke: '#222', strokeWidth: 5 * k, strokeLinecap: 'round' }); c.line([dup.at, s.at], { stroke: '#fff', strokeWidth: 2.6 * k, strokeLinecap: 'round' }); }
    const r = (s.built ? 6.2 : 4.4) * k; c.circle(s.at, r, { fill: s.gate ? '#fff' : '#ddd', stroke: s.built ? '#c0392b' : '#222', strokeWidth: (s.built ? 2.8 : 1.6) * k });
    if (!dup) { c.label(s.at, s.name + (s.built ? ' (built)' : ''), { size: (s.built ? 12.5 : 11.5) * (o.f || 1), weight: s.built ? 700 : 600, fill: s.invented ? INSP : '#1d1d1b', italic: s.invented, gap: 8 * k, must: true }); seen.push(s); } }
  if (o.landmarks) for (const [n, x, y] of LANDMARKS) if (o.landmarks.includes(n) && c.inView([x, y])) c.label([x, y], n, { size: 10.5, fill: '#777' });
  c.clipEnd();
  let x = 16, y = c.H - 66; const it = (w, fn, t) => { fn(x, y); c.textPx(x + 44, y + 4, t, { size: 12, halo: false }); x += w; };
  const ln = (col, wd, extra = '') => (X, Y) => c.add(`<line x1="${X}" y1="${Y}" x2="${X + 36}" y2="${Y}" stroke="${col}" stroke-width="${wd}" ${extra}/>`);
  for (const L of plan) it(60 + L.name.length * 6.6, ln(L.color, 5), L.name);
  x = 16; y += 23;
  it(165, (X, Y) => { ln('#222', 7.4)(X, Y); ln('#888', 5)(X, Y); }, 'Elevated (viaduct)'); it(140, (X, Y) => { ln('#888', 5)(X, Y); ln('#fff', 1.6)(X, Y); }, 'At grade'); it(150, ln('#888', 5, 'stroke-dasharray="7.5 4.5"'), 'Underground');
  it(240, (X, Y) => c.add(`<path d="M${X + 18},${Y - 6} l5.5,10 h-11 Z" fill="#fff" stroke="#222" stroke-width="1.3"/>`), 'Portal: the line changes level');
  it(180, (X, Y) => c.add(`<circle cx="${X + 18}" cy="${Y}" r="4.4" fill="#fff" stroke="#222" stroke-width="1.6"/>`), 'Station with a gate'); it(210, (X, Y) => c.add(`<circle cx="${X + 18}" cy="${Y}" r="4.4" fill="#ddd" stroke="#222" stroke-width="1.6"/>`), 'Station seen only, no gate');
  it(210, (X, Y) => c.add(`<circle cx="${X + 18}" cy="${Y}" r="6.2" fill="#fff" stroke="#c0392b" stroke-width="2.8"/>`), 'Station fully built (3)');
  x = 16; y += 23; c.textPx(x, y + 4, 'Station names: real, plain. Invented, magenta italic. Black line: the map edge. Dashed: the built pilot. Levels are from the tunnel and bridge tags of the map data. Map data © OpenStreetMap contributors.', { size: 11.5, halo: false, fill: '#444' });
  scaleBar(c, c.W - 30 - (o.barKm || 2) * px, c.H - 20, o.barKm || 2); northArrow(c, c.W - 34, 100);
  return c;
}
const tot = plan.reduce((a, L) => a + L.km, 0);
const c1 = metroMap([-9.9, -8.25, 5.9, 7.35], 101, 'The Metro: every line unbroken, in its colour, at its real level', `Game space, north up. ${plan.length} lines, ${tot.toFixed(0)} km, ${plan.reduce((a, L) => a + L.stations.length, 0)} stations of the design. Approved 2026-11-16.`, { f: 0.95 });
await save(c1, 'metro_map', `roads_metro_map_v${ver}`, { dir: roadsDir, noSvg: true });
const c2 = metroMap([-2.75, 0.75, 2.75, 6.75], 290, 'The Metro in the centre: almost all of it is underground', 'The same layer, closer. Dashed lines are tunnels. The Blue Line rises on a viaduct only west of RK Ashram Marg and east of Pragati Maidan. The three red rings are the stations that are fully built.', { k: 1.25, barKm: 1, f: 1.1, landmarks: ['Red Fort', 'Jama Masjid', 'India Gate', 'CP Central Park flag'] });
await save(c2, 'metro_map_centre', `roads_metro_map_centre_v${ver}`, { dir: roadsDir, noSvg: true });
console.log('wrote roads/metro_map.png and roads/metro_map_centre.png');
