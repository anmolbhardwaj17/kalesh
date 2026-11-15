// P2-186, the edge pass (PLAN ONLY): how the map ends today and how it could end.
// 1. Counts every place a real road, railway or Metro line crosses today's map edge (MAP_EDGE of design_geo.mjs),
//    from the frame OSM carried through roads/warp.json, and says how each one ends today in main_network.json.
//    Writes roads/edge_inventory.json.
// 2. Draws roads/edge_today.png (the crossings) and roads/edge_plan.png (the proposed edge of EDGE_PLAN.md).
// It changes nothing: main_network.json, warp.json and the design files are only read. The proposed edge and the
// exits below are a sketch for the owner's review, to be fitted to the real feature lines when the plan is executed.
// Run: node harness/design/map/tools/roads_edge.mjs <version>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, save, mapDir, dataRoot } from './svg.mjs';
import { roadsDir, realToGame, PILOT, inside, CORE_R } from './roads_warp.mjs';
import { MAP_EDGE_V1 as MAP_EDGE, CLOSURES as OLD_CLOSURES, LANDMARKS, FLOODPLAIN } from './design_geo.mjs';
import { EDGE as EDGE_PROPOSED, EXITS, LOOPS, CUT, ARMS, REMOVED, NATURAL, WHAT, AIRPORT, RING, airportPerimeterRoad, airportTowers, climbOutCorridors, edgePolygon, shape, smooth } from './roads_edge_data.mjs';
import { BLOCKS } from './design_play.mjs';
import { scaleBar, northArrow } from './layers.mjs';

const ver = process.argv[2] || '1';
const net = JSON.parse(fs.readFileSync(path.join(roadsDir, 'main_network.json'), 'utf8'));
const lay = JSON.parse(fs.readFileSync(path.join(roadsDir, 'frame_layers.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- 1. the inventory
const invFile = path.join(roadsDir, 'edge_inventory.json');
let inv;
if (fs.existsSync(path.join(dataRoot, 'data/frame/derived/lines.opl'))) {
  const { readLines } = await import('./roads_osm.mjs');
  const RANK = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, lane: 5 };
  const clsOf = (t) => { const h = t.highway.replace('_link', ''); return RANK[h] != null ? h : /^(residential|unclassified|living_street)$/.test(h) ? 'lane' : null; };
  const METRO_KEPT = /Yellow Line|Blue Line|Airport Express|Violet Line|Rapid Metro/;
  const ways = readLines((t) => (t.highway && clsOf(t) && t.access !== 'private') || (t.railway === 'rail' && !t.service) || (t.railway === 'subway' && !t.service));
  const segHit = (a, b) => { for (let i = 0; i < MAP_EDGE.length; i++) { const c = MAP_EDGE[i], d = MAP_EDGE[(i + 1) % MAP_EDGE.length]; const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) continue; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [a[0] + t * rx, a[1] + t * ry]; } return null; };
  const hits = [];
  for (const w of ways) { const g = w.p.map((p) => realToGame(p)); for (let i = 1; i < g.length; i++) { if (!g[i] || !g[i - 1]) continue; const h = segHit(g[i - 1], g[i]); if (!h) continue; const t = w.tags; const kind = t.highway ? 'road' : t.railway === 'rail' ? 'rail' : 'metro';
      hits.push({ kind, cls: kind === 'road' ? clsOf(t) : kind, name: t.name || t.ref || '', at: h, bridge: !!t.bridge, tunnel: !!t.tunnel, link: /_link$/.test(t.highway || ''), keptLine: kind !== 'metro' || METRO_KEPT.test(t.name || '') }); } }
  // one place per road: crossings of the same kind and name within 150 m (two carriageways, ramps, parallel tracks)
  const places = [];
  for (const h of hits.sort((a, b) => (RANK[a.cls] ?? 9) - (RANK[b.cls] ?? 9))) { const p = places.find((q) => q.kind === h.kind && Math.hypot(q.at[0] - h.at[0], q.at[1] - h.at[1]) < (h.kind === 'road' ? (h.cls === 'lane' ? 0.03 : 0.15) : 0.25) && (h.kind !== 'road' || h.cls === 'lane' || q.cls !== 'lane')); if (p) { p.lines++; if (!p.name && h.name) p.name = h.name; p.bridge = p.bridge || h.bridge; p.tunnel = p.tunnel || h.tunnel; } else places.push({ ...h, lines: 1 }); }
  // how each one ends today
  const netPts = net.roads.filter((r) => r.status !== 'closed' || true).flatMap((r) => r.pts.map((p) => [p, r]));
  const closAt = net.closures;
  for (const p of places) { p.at = p.at.map(r3); if (p.kind !== 'road' || p.cls === 'lane' || p.cls === 'tertiary') { if (p.kind === 'road') p.today = 'not in the main network'; continue; }
    let bd = 1e9, br = null; for (const [q, r] of netPts) { const d = Math.hypot(q[0] - p.at[0], q[1] - p.at[1]); if (d < bd) { bd = d; br = r; } }
    const cl = closAt.find((c) => Math.hypot(c.at[0] - p.at[0], c.at[1] - p.at[1]) < 0.12);
    const des = OLD_CLOSURES.find((c) => Math.hypot(c[1] - p.at[0], c[2] - p.at[1]) < 0.7);
    p.today = bd < 0.08 ? (cl && cl.listed ? `runs to the edge, closure "${cl.listed}": ${cl.how}` : `runs to the edge${des ? `, nearest listed closure "${des[0]}"` : ', NO closure listed'}`) : bd < 0.6 ? `the network stops ${Math.round(bd * 1000)} m short (${br.name || br.osmName || br.cls}${br.status === 'closed' ? ', closed' : ''})` : 'dropped: not in the main network';
    p.inNetwork = bd < 0.08; }
  const count = (f) => places.filter(f).length;
  inv = { _doc: 'Every place a real road, railway or Metro line crosses today\'s map edge (MAP_EDGE), from the frame_osm pin carried through roads/warp.json. One place per road: two carriageways, ramps and parallel tracks within 150 m count once. today: how it ends in roads/main_network.json. Made by tools/roads_edge.mjs for EDGE_PLAN.md. Plan only: nothing is changed by it.', made: new Date().toISOString().slice(0, 10),
    counts: { motorway: count((p) => p.cls === 'motorway'), trunk: count((p) => p.cls === 'trunk'), primary: count((p) => p.cls === 'primary'), secondary: count((p) => p.cls === 'secondary'), tertiary: count((p) => p.cls === 'tertiary'), lanes: count((p) => p.cls === 'lane'), rail: count((p) => p.kind === 'rail'), metroKept: count((p) => p.kind === 'metro' && p.keptLine), metroDropped: count((p) => p.kind === 'metro' && !p.keptLine),
      mainRunToEdge: count((p) => p.inNetwork), bridgesOverTheYamunaInFrame: 5 },
    places: places.filter((p) => p.cls !== 'lane'), lanes: places.filter((p) => p.cls === 'lane').map((p) => p.at) };
  fs.writeFileSync(invFile, JSON.stringify(inv, null, 1));
} else inv = JSON.parse(fs.readFileSync(invFile, 'utf8'));
console.log('crossings of today\'s edge:', JSON.stringify(inv.counts));
for (const p of inv.places.filter((q) => q.kind === 'road' && q.cls !== 'tertiary')) console.log(' ', p.cls.padEnd(10), p.at.map((v) => v.toFixed(2)).join(',').padEnd(13), (p.name || '(no name)').slice(0, 34).padEnd(35), p.bridge ? 'bridge ' : '', '|', p.today);
for (const p of inv.places.filter((q) => q.kind !== 'road')) console.log(' ', p.kind.padEnd(10), p.at.map((v) => v.toFixed(2)).join(',').padEnd(13), (p.name || '').slice(0, 40), p.tunnel ? '(underground)' : p.bridge ? '(elevated)' : '', p.keptLine ? '' : '(line not in the game)');

// ---------------------------------------------------------------- 2. the approved edge (data: tools/roads_edge_data.mjs)
const area = (poly) => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a / 2); };
const perim = (poly) => poly.reduce((s2, p, i) => s2 + Math.hypot(p[0] - poly[(i + 1) % poly.length][0], p[1] - poly[(i + 1) % poly.length][1]), 0);
const edgeSm = edgePolygon();
const realAir = fs.existsSync(path.join(roadsDir, 'edge_airport.json')) ? JSON.parse(fs.readFileSync(path.join(roadsDir, 'edge_airport.json'), 'utf8')) : null; // the real perimeter, kept as the reference
// the backdrop ring: the edge pushed out by the ring width (a buffer drawn as a wide stroke, see baseMap)
const ringWidthOf = (st) => (RING.wide.includes(st.what) ? RING.wideKm : RING.widthKm);
fs.writeFileSync(path.join(roadsDir, 'edge.json'), JSON.stringify({ _doc: 'THE MAP EDGE of the Kalesh map, approved by the owner on 2026-11-16 (EDGE_PLAN.md), in game km. polygon: the closed line (also MAP_EDGE of tools/design_geo.mjs). stretches: what forms each part, natural ones eased, man-made ones with their corners. exits, loops, closedArms, removed: how every road ends. airport: the designed airport. ring: the backdrop ring beyond the edge (ROAD_RULES.md section 19). Made by tools/roads_edge.mjs from tools/roads_edge_data.mjs.', polygon: edgeSm, stretches: EDGE_PROPOSED.map((st) => ({ name: st.name, what: st.what, natural: NATURAL.has(st.what), ringKm: ringWidthOf(st), p: shape(st).map((q) => q.map(r3)) })), exits: EXITS, loops: LOOPS, cut: CUT, closedArms: ARMS, removed: REMOVED, airport: { ...AIRPORT, perimeterRoad: airportPerimeterRoad().map((q) => q.map(r3)), towers: airportTowers().map((q) => q.map(r3)) }, ring: { ...RING, climbOutCorridors: climbOutCorridors() } }));
const lenBy = {}; for (const s of EDGE_PROPOSED) { let L = 0; for (let i = 1; i < s.p.length; i++) L += Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]); lenBy[s.what] = (lenBy[s.what] || 0) + L; }
console.log('today: area', area(MAP_EDGE).toFixed(1), 'km2, edge', perim(MAP_EDGE).toFixed(1), 'km, corners', MAP_EDGE.length, '| proposed: area', area(edgeSm).toFixed(1), 'km2, edge', perim(edgeSm).toFixed(1), 'km');
console.log('stretches (km):', EDGE_PROPOSED.map((s) => s.name + ' ' + s.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - s.p[i - 1][0], q[1] - s.p[i - 1][1]) : 0), 0).toFixed(1)).join('; '));
console.log('proposed edge by what forms it (km):', Object.entries(lenBy).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
const outBlocks = BLOCKS.filter((b) => b.r.some((r) => ![[r[0], r[1]], [r[0] + r[2], r[1]], [r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]]].every((q) => inside(q, edgeSm)))); console.log('blocks not wholly inside the proposed edge:', outBlocks.map((b) => b.id).join(', ') || 'none');
const lenOf = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
console.log('new loop road km:', LOOPS.filter((l) => l.new).map((l) => l.name.slice(0, 2) + ' ' + lenOf(l.p).toFixed(1)).join(', '), '| cut km:', CUT.map((c) => lenOf(c.p).toFixed(1)).join(', '));

// ---------------------------------------------------------------- 3. the drawings
const VIEW0 = [-9.9, -8.25, 5.9, 7.35]; const VIEW_RING = [-13.6, -10.4, 9.0, 9.4];
function baseMap(title, sub, edgePoly, VIEW = VIEW0, px = 101, pad = { l: 12, t: 62, r: 12, b: 96 }, o = {}) {
  const c = new Canvas(VIEW, px, pad); const lw = Math.max(1, px / 160);
  c.textPx(16, 30, title, { size: 21, weight: 700, halo: false }); c.textPx(16, 51, sub, { size: 12.5, halo: false, fill: '#333' });
  c.clipStart('m');
  c.rectKm(VIEW[0], VIEW[1], VIEW[2] - VIEW[0], VIEW[3] - VIEW[1], { fill: '#e9e6dc' });
  for (const a of lay.closedLand) c.poly(a.p, { fill: '#dedccb', stroke: 'none' });
  c.poly(FLOODPLAIN, { fill: '#dcebc8', stroke: 'none', opacity: 0.8 });
  for (const a of lay.green) c.poly(a.p, { fill: '#c5dcae', stroke: 'none' });
  for (const g of base.open) for (const r of g.rings) c.poly(r, { fill: '#c5dcae', stroke: 'none' });
  for (const a of lay.water) c.poly(a.p, { fill: '#9cc4e4', stroke: 'none' });
  for (const w of base.water) for (const r of w.rings) if (r.length > 2) c.poly(r, { fill: '#9cc4e4', stroke: 'none' });
  // outside the edge: faded
  c.add(`<path d="M${c.X(VIEW[0])},${c.Y(VIEW[3])} H${c.X(VIEW[2])} V${c.Y(VIEW[1])} H${c.X(VIEW[0])} Z M${edgePoly.map((p) => c.pt(p)).join(' L')} Z" fill="#f3f1ea" fill-opacity="0.72" fill-rule="evenodd"/>`);
  if (o.ring) drawRing(c);
  for (const b of BLOCKS) for (const r of b.r) c.rectKm(r[0], r[1], r[2], r[3], { fill: b.tier === 'A' ? '#e4572e' : b.tier === 'S' ? '#8e44ad' : '#f2a541', opacity: 0.2, stroke: 'none' });
  for (const r of base.rail) if (r.k === 'rail') c.line(r.p, { stroke: '#555', strokeWidth: 0.9 });
  for (const r of net.rail) c.line(r.pts, { stroke: '#555', strokeWidth: 0.9 });
  const W = { motorway: 3, trunk: 2.6, primary: 2.2, secondary: 1.5, tertiary: 0.9, link: 0.8, residential: 0.8 }, C = { motorway: '#c94a40', trunk: '#d97a34', primary: '#d99a22', secondary: '#b9a24a', tertiary: '#b0aa98', link: '#c8b88a', residential: '#b0aa98' };
  for (const r of base.roads) c.line(r.p, { stroke: C[r.c], strokeWidth: W[r.c] * 0.8, strokeLinecap: 'round' });
  for (const r of net.roads) { if (o.noPerimeter && r.name === 'Perimeter road') continue; c.line(r.pts, { stroke: r.status === 'closed' ? '#bbb' : r.source === 'invented' ? '#a3195b' : C[r.cls], strokeWidth: W[r.cls] * lw, strokeLinecap: 'round' }); }
  if (fs.existsSync(path.join(roadsDir, 'metro.json'))) for (const L of JSON.parse(fs.readFileSync(path.join(roadsDir, 'metro.json'), 'utf8')).lines) for (const st of L.stretches) if (st.level !== 'underground') c.line(st.pts, { stroke: L.color, strokeWidth: 1.4, opacity: 0.9 });
  c.poly(PILOT, { fill: 'none', stroke: '#444', strokeWidth: 1, strokeDasharray: '6 4' });
  return c;
}
const tri = (c, p, col, s = 7) => c.add(`<path d="M${c.X(p[0])},${c.Y(p[1]) - s} L${c.X(p[0]) + s},${c.Y(p[1]) + s * 0.8} L${c.X(p[0]) - s},${c.Y(p[1]) + s * 0.8} Z" fill="${col}" stroke="#fff" stroke-width="1"/>`);
const names = (c, list) => { for (const [n, x, y, t] of LANDMARKS) if (list.includes(n)) { c.circle([x, y], 2.6, { fill: '#111' }); c.label([x, y], n, { size: 11, weight: 600 }); } };
const LM = ['India Gate', 'Red Fort', 'Qutub Minar', 'Cyber City towers', 'Terminal 3 and the control tower', 'Dhaula Kuan', 'AIIMS', 'Hanuman statue', "Humayun's Tomb", 'Kashmere Gate', 'Loha Pul'];

// ---- today
{ const c = baseMap('The map edge today: every road, railway and Metro line that crosses it', `Game space, north up. The edge is ${MAP_EDGE.length} straight sides, ${perim(MAP_EDGE).toFixed(0)} km round. Numbers are in roads/edge_inventory.json and EDGE_PLAN.md.`, MAP_EDGE);
  c.poly(MAP_EDGE, { fill: 'none', stroke: '#111', strokeWidth: 2.4 });
  for (const p of inv.lanes) c.circle(p, 1.5, { fill: '#9a9a9a' });
  const col = { motorway: '#b3261e', trunk: '#b3261e', primary: '#e07b00', secondary: '#c9a400', tertiary: '#8a8a8a' };
  for (const p of inv.places.filter((q) => q.kind === 'road' && q.cls === 'tertiary')) c.circle(p.at, 2.6, { fill: '#6f6f6f', stroke: '#fff', strokeWidth: 0.6 });
  for (const p of inv.places.filter((q) => q.kind === 'rail')) c.add(`<rect x="${c.X(p.at[0]) - 5}" y="${c.Y(p.at[1]) - 5}" width="10" height="10" fill="#222" stroke="#fff" stroke-width="1"/>`);
  for (const p of inv.places.filter((q) => q.kind === 'metro')) c.add(`<rect x="${c.X(p.at[0]) - 4.5}" y="${c.Y(p.at[1]) - 4.5}" width="9" height="9" transform="rotate(45 ${c.X(p.at[0])} ${c.Y(p.at[1])})" fill="${p.keptLine ? '#1e73be' : '#9ab7d3'}" stroke="#fff" stroke-width="1"/>`);
  const main = inv.places.filter((q) => q.kind === 'road' && q.cls !== 'tertiary');
  main.forEach((p, i) => { p.no = i + 1; c.circle(p.at, p.inNetwork ? 7.5 : 5.5, { fill: p.inNetwork ? col[p.cls] : '#fff', stroke: col[p.cls], strokeWidth: 2 }); });
  main.forEach((p) => c.label(p.at, `${p.no} ${p.name || '(no name)'}`, { size: 10.5, weight: p.inNetwork ? 700 : 500, fill: p.inNetwork ? '#111' : '#555', gap: 9 }));
  names(c, LM);
  c.clipEnd();
  let x = 16, y = c.H - 70; const it = (w, fn, t) => { fn(x + 10, y); c.textPx(x + 24, y + 4, t, { size: 12, halo: false }); x += w; };
  const k = inv.counts;
  it(330, (X, Y) => c.add(`<circle cx="${X}" cy="${Y}" r="7.5" fill="#b3261e" stroke="#b3261e" stroke-width="2"/>`), `Main road that runs out to the edge today (${k.mainRunToEdge})`);
  it(440, (X, Y) => c.add(`<circle cx="${X}" cy="${Y}" r="5.5" fill="#fff" stroke="#e07b00" stroke-width="2"/>`), `Real main road that crosses the edge, cut or dropped in the game (${main.length - k.mainRunToEdge})`);
  it(240, (X, Y) => c.add(`<circle cx="${X}" cy="${Y}" r="3" fill="#6f6f6f"/>`), `Street (${k.tertiary}) and lane (${k.lanes}) crossings`);
  it(170, (X, Y) => c.add(`<rect x="${X - 5}" y="${Y - 5}" width="10" height="10" fill="#222"/>`), `Railway (${k.rail})`);
  it(260, (X, Y) => c.add(`<rect x="${X - 4.5}" y="${Y - 4.5}" width="9" height="9" transform="rotate(45 ${X} ${Y})" fill="#1e73be"/>`), `Metro: kept lines (${k.metroKept}), other lines (${k.metroDropped})`);
  x = 16; y += 24; c.textPx(x, y + 4, 'Colours of the rings: red expressway or fast road, orange main road, yellow avenue. Black line: the map edge. Dashed: the built pilot. Faded ground is outside the map. Map data © OpenStreetMap contributors.', { size: 11.5, halo: false, fill: '#444' });
  scaleBar(c, c.W - 240, c.H - 22, 2); northArrow(c, c.W - 34, 100);
  await save(c, 'edge_today', `roads_edge_today_v${ver}`, { dir: roadsDir, noSvg: true }); console.log('wrote roads/edge_today.png', c.W + 'x' + c.H); }

// ---- the plan
function drawAirport(c, k, labels) {
  c.poly(AIRPORT.fence, { fill: '#dcdccf', stroke: 'none' }); c.poly(AIRPORT.landside, { fill: '#f1ede2', stroke: '#9a9a8e', strokeWidth: 0.8 * k });
  c.rectKm(AIRPORT.apron[0], AIRPORT.apron[1], AIRPORT.apron[2], AIRPORT.apron[3], { fill: '#c9c7ba', stroke: 'none' });
  c.line(airportPerimeterRoad(), { stroke: '#8a6d3b', strokeWidth: 1.1 * k });
  for (const r of AIRPORT.runways) { c.line([r.a, r.b], { stroke: '#77776f', strokeWidth: 5 * k }); c.line([r.a, r.b], { stroke: '#fff', strokeWidth: 0.9 * k, strokeDasharray: `${6 * k} ${6 * k}` }); if (labels) c.label([(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2], 'Runway ' + r.ref, { size: 11.5, weight: 600, fill: '#333', gap: 7, must: true }); }
  c.poly(AIRPORT.fence, { fill: 'none', stroke: '#fff', strokeWidth: 6 * k }); c.poly(AIRPORT.fence, { fill: 'none', stroke: '#6f6f6f', strokeWidth: 3.4 * k, strokeLinejoin: 'miter' });
  if (labels) for (const q of airportTowers()) c.add(`<rect x="${c.X(q[0]) - 3.5}" y="${c.Y(q[1]) - 3.5}" width="7" height="7" fill="#2b2b2b" stroke="#fff" stroke-width="1"/>`);
}
function drawRing(c) { // the backdrop ring, the climb-out corridors and the air boundary, outside the edge only
  c.defs.push(`<clipPath id="outside"><path clip-rule="evenodd" d="M${c.X(c.v[0])},${c.Y(c.v[3])} H${c.X(c.v[2])} V${c.Y(c.v[1])} H${c.X(c.v[0])} Z M${edgeSm.map((p) => c.pt(p)).join(' L')} Z"/></clipPath>`);
  // one flat band (group opacity, so the stretches do not pile up): the darker part reaches the air boundary, the pale rim is the last 1 km of backdrop beyond it
  c.add('<g clip-path="url(#outside)"><g opacity="0.55">');
  for (const k2 of climbOutCorridors()) c.poly(k2.p, { fill: '#d5deea', stroke: 'none' });
  for (const st of EDGE_PROPOSED) c.line(shape(st), { stroke: '#d5deea', strokeWidth: 2 * ringWidthOf(st) * c.s, strokeLinejoin: 'round', strokeLinecap: 'round' });
  for (const k2 of climbOutCorridors()) c.poly(k2.air || k2.p, { fill: '#aebfd3', stroke: 'none' });
  for (const st of EDGE_PROPOSED) c.line(shape(st), { stroke: '#aebfd3', strokeWidth: 2 * (ringWidthOf(st) - RING.airBoundaryInsideKm) * c.s, strokeLinejoin: 'round', strokeLinecap: 'round' });
  c.add('</g>');
  for (const k2 of climbOutCorridors()) c.poly(k2.p, { fill: 'none', stroke: '#5f7ea8', strokeWidth: 1.2, strokeDasharray: '7 5' });
  c.add('</g>');
}
{ const c = baseMap('The map edge: natural borders eased, man-made ones straight, four manned exits, and the backdrop ring beyond', `Game space, north up. Approved 2026-11-16 and executed. ${perim(edgeSm).toFixed(0)} km round, against ${perim(MAP_EDGE).toFixed(0)} km before (thin grey dashes). Pale blue band: the backdrop ring, ${RING.widthKm} to ${RING.wideKm} km of city seen and never reached. Blue wedges: the climb-out corridors west of the runways.`, edgeSm, VIEW_RING, 78, { l: 12, t: 62, r: 12, b: 96 }, { ring: true });
  drawAirport(c, 0.7, false);
  c.poly(MAP_EDGE, { fill: 'none', stroke: '#777', strokeWidth: 1, strokeDasharray: '4 4' });
  for (const s of EDGE_PROPOSED) { const g = shape(s); c.line(g, { stroke: '#fff', strokeWidth: 8, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.9 }); c.line(g, { stroke: WHAT[s.what][0], strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' }); }
  for (const k of CUT) { c.line(k.p, { stroke: '#fff', strokeWidth: 5 }); c.line(k.p, { stroke: '#b00020', strokeWidth: 2.2, strokeDasharray: '2 5' }); }
  for (const l of LOOPS) { const g = smooth(l.p, false); c.line(g, { stroke: '#fff', strokeWidth: 6.5, strokeLinecap: 'round' }); c.line(g, { stroke: l.new ? '#0a7d4f' : '#2b6cb0', strokeWidth: 3.6, strokeLinecap: 'round', ...(l.new ? {} : { strokeDasharray: '9 4' }) }); }
  for (const [n, x, y] of ARMS) c.add(`<g transform="translate(${c.X(x)},${c.Y(y)})"><rect x="-5" y="-5" width="10" height="10" fill="#fff" stroke="#7a1020" stroke-width="1.8"/><path d="M-3.5,-3.5 L3.5,3.5 M-3.5,3.5 L3.5,-3.5" stroke="#7a1020" stroke-width="1.6"/></g>`);
  for (const e of EXITS) { c.line([e.at, e.lab], { stroke: '#b00020', strokeWidth: 1.2 }); c.circle(e.at, 10, { fill: '#b00020', stroke: '#fff', strokeWidth: 2 }); c.text(e.at, e.id, { size: 10.5, weight: 700, fill: '#fff', anchor: 'middle', dy: 4, halo: false }); const bx = c.X(e.lab[0]), by = c.Y(e.lab[1]); const w = Math.max(e.name.length, e.road.length) * 6.6 + 44; c.rectPx(bx - 6, by - 16, w, 38, { fill: '#fff', stroke: '#b00020', strokeWidth: 1.4, rx: 4 }); c.textPx(bx, by, `${e.id}  ${e.name}`, { size: 12.5, weight: 700, fill: '#8a0019', halo: false }); c.textPx(bx, by + 15, e.road, { size: 11, fill: '#333', halo: false }); c.reserve(bx - 6, by - 16, w, 38); }
  // stretch names, outside the line
  const cen = [-1.5, -0.5];
  for (const s of EDGE_PROPOSED) { const m = s.p[Math.floor(s.p.length / 2)]; const d = Math.hypot(m[0] - cen[0], m[1] - cen[1]); const q = [m[0] + ((m[0] - cen[0]) / d) * 0.28, m[1] + ((m[1] - cen[1]) / d) * 0.28]; c.label(q, s.name, { size: 11, weight: 600, fill: WHAT[s.what][0], gap: 4, must: true }); }
  for (const l of LOOPS) { const m = l.p[Math.floor(l.p.length / 2)]; c.label(m, l.name.slice(0, 2), { size: 12, weight: 700, fill: l.new ? '#0a7d4f' : '#2b6cb0', gap: 7, must: true }); }
  names(c, LM);
  c.clipEnd();
  let x = 16, y = c.H - 80; const sw = (w, col, t, dash) => { c.add(`<line x1="${x}" y1="${y}" x2="${x + 28}" y2="${y}" stroke="${col}" stroke-width="5" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`); c.textPx(x + 35, y + 4, t, { size: 11.5, halo: false }); x += w; };
  for (const [k, [col, t]] of Object.entries(WHAT)) { if (k === 'works') continue; const txt = `${t}${lenBy[k] ? ' ' + lenBy[k].toFixed(0) + ' km' : ''}`; const w = 52 + txt.length * 6.3; if (x + w > c.W - 10) { x = 16; y += 21; } sw(w, col, txt); }
  x = 16; y += 21;
  c.add(`<circle cx="${x + 10}" cy="${y}" r="8" fill="#b00020"/>`); c.textPx(x + 24, y + 4, 'Exit kept: a manned border (4)', { size: 11.5, halo: false }); x += 215;
  sw(290, '#0a7d4f', `Road added so a main road turns back (${LOOPS.filter((l) => l.new).length})`); sw(350, '#2b6cb0', `Road that already turns back: made the main line (${LOOPS.filter((l) => !l.new).length})`, '9 4'); sw(130, '#b00020', 'Road cut (1)', '2 5');
  c.add(`<g transform="translate(${x + 8},${y})"><rect x="-5" y="-5" width="10" height="10" fill="#fff" stroke="#7a1020" stroke-width="1.8"/><path d="M-3.5,-3.5 L3.5,3.5 M-3.5,3.5 L3.5,-3.5" stroke="#7a1020" stroke-width="1.6"/></g>`); c.textPx(x + 20, y + 4, `Side arm closed at a junction (${ARMS.length})`, { size: 11.5, halo: false });
  scaleBar(c, c.W - 240, c.H - 22, 2); northArrow(c, c.W - 34, 100);
  await save(c, 'edge_plan', `roads_edge_plan_v${ver}`, { dir: roadsDir, noSvg: true }); console.log('wrote roads/edge_plan.png', c.W + 'x' + c.H); }

// ---- the airport: the real perimeter (the reference) and the designed airport (what is built)
{ const V = [-12.2, -5.2, -4.85, -0.9], PX = 213, PAD = { l: 10, t: 58, r: 10, b: 8 };
  const b = baseMap('Reference: the real airport perimeter (too sharp to build: 37 corners)', 'The boundary of the real airport in the map data, with its four runways. Kept as the reference for headings, the terminal and the approach. Not the plan.', edgeSm, V, PX, PAD, { noPerimeter: true });
  if (realAir) { b.poly(realAir.ring, { fill: '#dcdccf', fillOpacity: 0.6, stroke: '#8e8e8e', strokeWidth: 3 }); for (const r of realAir.runways) b.line([r.a, r.b], { stroke: '#77776f', strokeWidth: 5 }); }
  for (const [n, x, y] of LANDMARKS) if (/Terminal 3|Shiv Murti|Dhaula/.test(n)) { b.circle([x, y], 3.2, { fill: '#111' }); b.label([x, y], n, { size: 12.5, weight: 600, must: true }); }
  b.clipEnd();
  const a2 = baseMap('Built: the designed airport, and the room to climb out', `Four straight sides and one bend, ${AIRPORT.fence.length} corners. A 3 m wall with lights every ${AIRPORT.lightEveryM} m and a tower every ${AIRPORT.towerEveryM} m. Runways on the real headings, all pointing west, out of the city. Blue wedges: ${RING.climbOut.lengthKm} km of backdrop under each climb-out.`, edgeSm, V, PX, PAD, { noPerimeter: true, ring: true });
  drawAirport(a2, 1.4, true);
  for (const st of EDGE_PROPOSED) { const g = shape(st); if (!a2.anyIn(g, 0.3) || st.what === 'fence') continue; a2.line(g, { stroke: '#fff', strokeWidth: 8 }); a2.line(g, { stroke: WHAT[st.what][0], strokeWidth: 5 }); }
  for (const [n, x, y] of LANDMARKS) if (/Terminal 3|Shiv Murti|Dhaula/.test(n)) { a2.circle([x, y], 3.2, { fill: '#111' }); a2.label([x, y], n, { size: 12.5, weight: 600, must: true }); }
  const L = (p, t, o = {}) => a2.label(p, t, { size: 12, weight: 600, fill: '#222', must: true, ...o });
  L([-8.0, -2.95], 'the apron (set AR-S1, opens in M38)', { fill: '#6b3fa0' }); L(AIRPORT.gate.at, 'gate: the airport road and the forecourt are open', { fill: '#0a5d3a' }); L([-7.6, -1.9], 'north wall', { fill: '#444' }); L([-7.9, -4.5], 'south wall', { fill: '#444' });
  L([-6.05, -4.05], 'city side: 300 m west of NH-48', { fill: '#444' }); L([-5.63, -3.12], 'Udaan City', { fill: '#a3195b', italic: true }); L([-10.6, -1.55], 'climb-out: take-off is westward. Air boundary 9 km out', { fill: '#2b4f7f' }); L([-5.5, -2.55], 'planes land over NH-48', { fill: '#a33' });
  a2.clipEnd();
  const W = b.W, H = b.H + a2.H + 44; const nest = (cv, y) => cv.svg().replace('<svg ', `<svg x="0" y="${y}" `);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fbf8f1"/>${nest(b, 0)}${nest(a2, b.H + 6)}<text x="14" y="${H - 16}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="12" fill="#444">Dark grey line with squares: the wall and its towers. Grey strips: runways. Brown: the perimeter road inside the wall. Pale band: the backdrop ring. Game space, north up, one scale.</text></svg>`;
  const sharp = (await import('sharp')).default; const png = path.join(roadsDir, 'edge_airport.png'); await sharp(Buffer.from(svg), { density: 144 }).resize({ width: W * 2 }).png({ compressionLevel: 9 }).toFile(png);
  const { reportDir } = await import('./svg.mjs'); const tag = `roads_edge_airport_v${ver}.jpg`; await sharp(png).resize({ width: 1600 }).jpeg({ quality: 86 }).toFile(path.join(reportDir, tag)); fs.copyFileSync(path.join(reportDir, tag), path.join(mapDir, 'history', tag));
  console.log('wrote roads/edge_airport.png', W + 'x' + H); }
