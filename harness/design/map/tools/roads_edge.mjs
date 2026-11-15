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
import { MAP_EDGE, CLOSURES, LANDMARKS, FLOODPLAIN } from './design_geo.mjs';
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
    const des = CLOSURES.find((c) => Math.hypot(c[1] - p.at[0], c[2] - p.at[1]) < 0.7);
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

// ---------------------------------------------------------------- 2. the proposal (EDGE_PLAN.md). A sketch in game km.
/** The proposed edge, clockwise from the river in the north. what: the feature that forms that stretch. */
export const EDGE_PROPOSED = [
  { what: 'river', name: 'The Yamuna, north', p: [[1.55, 6.72], [1.0, 6.78], [0.5, 6.72]] },
  { what: 'works', name: 'ISBT stack and the GT Road naka', p: [[0.5, 6.72], [0.1, 6.7], [-0.35, 6.62]] },
  { what: 'wall', name: 'Civil Lines walls and the rail cutting', p: [[-0.35, 6.62], [-0.95, 6.45], [-1.45, 6.05], [-1.85, 5.55]] },
  { what: 'rail', name: 'The rail yards and Idgah hill', p: [[-1.85, 5.55], [-2.2, 5.05], [-2.4, 4.45], [-2.6, 3.95], [-2.95, 3.65]] },
  { what: 'forest', name: 'The Central Ridge forest', p: [[-2.95, 3.65], [-3.2, 3.25], [-3.5, 2.5], [-3.98, 1.5], [-4.28, 0.6], [-4.62, -0.4], [-4.82, -1.0], [-5.2, -1.38]] },
  { what: 'wall', name: 'Delhi Cantonment walls', p: [[-5.2, -1.38], [-5.42, -2.0], [-5.68, -2.62]] },
  { what: 'fence', name: 'The airport fence', p: [[-5.68, -2.62], [-6.3, -2.6], [-7.3, -2.3], [-8.4, -2.28], [-9.0, -2.8], [-8.98, -3.6], [-8.3, -3.98], [-7.2, -4.0], [-6.35, -3.9], [-5.95, -4.25]] },
  { what: 'scrub', name: 'Rangpuri hill and the expressway wall', p: [[-5.95, -4.25], [-6.25, -4.75], [-6.7, -5.2], [-7.25, -5.6], [-7.7, -6.15], [-8.0, -6.8], [-8.12, -7.42]] },
  { what: 'toll', name: 'The Gurugram toll plaza', p: [[-8.12, -7.42], [-7.85, -7.62], [-7.5, -7.6]] },
  { what: 'scrub', name: 'Aravalli scrub and farm walls', p: [[-7.5, -7.6], [-6.5, -7.36], [-5.6, -7.12], [-4.8, -6.92], [-4.0, -6.85], [-3.45, -7.25], [-2.7, -7.25], [-2.1, -6.8], [-1.78, -6.2]] },
  { what: 'wall', name: 'Golf course, Siri forest and colony gates', p: [[-1.78, -6.2], [-1.55, -5.6], [-1.25, -5.0], [-1.08, -4.5], [-0.92, -4.12]] },
  { what: 'drain', name: 'The Barapullah nallah and the ring railway', p: [[-0.92, -4.12], [-0.5, -3.92], [0.3, -3.76], [1.2, -3.62], [2.0, -3.58], [2.62, -3.5], [3.05, -3.22]] },
  { what: 'river', name: 'The Yamuna, south', p: [[3.05, -3.22], [3.3, -2.4], [3.55, -1.62]] },
  { what: 'bund', name: 'The NH-9 embankment and the temple grounds', p: [[3.55, -1.62], [4.0, -1.18], [4.55, -0.78], [5.0, -0.22], [5.28, 0.45]] },
  { what: 'rail', name: 'The rail embankment behind Laxmi Nagar', p: [[5.28, 0.45], [5.15, 0.85], [4.85, 1.2], [4.55, 1.55], [4.42, 2.05], [4.25, 2.5]] },
  { what: 'bund', name: 'The east bund: roofs below the road', p: [[4.25, 2.5], [3.9, 2.85], [3.92, 3.6], [3.82, 4.3], [3.5, 5.2], [3.0, 5.78], [2.55, 6.05]] },
  { what: 'river', name: 'The Yamuna, north-east', p: [[2.55, 6.05], [2.05, 6.42], [1.55, 6.72]] },
];
const WHAT = { river: ['#3f86c6', 'River and floodplain'], forest: ['#3c8a3c', 'Forest'], scrub: ['#a08a4a', 'Scrub, rock and farm walls'], wall: ['#7a6a58', 'Walls and gates (army, colonies, compounds)'], fence: ['#8e8e8e', 'Airport fence'], rail: ['#333333', 'Rail yard or rail embankment'], drain: ['#4aa3a0', 'Drain (nallah)'], bund: ['#b7791f', 'Road embankment or bund'], works: ['#c0392b', 'Works at an interchange'], toll: ['#c0392b', 'State border toll or naka'] };
/** The exits kept: a manned border where traffic flows through and the player is turned back. */
export const EXITS = [
  { id: 'X1', name: 'Gurugram toll plaza', road: 'NH-48 toward Jaipur', at: [-7.82, -7.32], lab: [-9.45, -7.05] },
  { id: 'X2', name: 'Badarpur border post', road: 'Mathura Road toward Faridabad and Agra', at: [2.42, -3.42], lab: [0.55, -4.75] },
  { id: 'X3', name: 'Ghazipur border naka', road: 'NH-9 toward Ghaziabad and Meerut', at: [5.12, 0.42], lab: [3.2, -0.35] },
  { id: 'X4', name: 'GT Road naka', road: 'Ring Road north toward Karnal', at: [0.12, 6.68], lab: [-3.6, 6.95] },
];
/** Roads that turn back before the edge. new: road that is not in main_network.json today. */
export const LOOPS = [
  { name: 'L1 East loop: Vikas Marg, Mother Dairy Road, NH-9, the Nizamuddin bridge', new: true, p: [[3.92, 1.55], [4.28, 1.25], [4.63, 0.94], [4.94, 0.6], [4.82, 0.24], [4.6, -0.28], [4.2, -0.66], [3.67, -0.94], [3.26, -1.22]] },
  { name: 'L2 IFFCO Chowk: NH-48 turns onto MG Road', new: true, p: [[-7.31, -6.69], [-7.52, -6.98], [-7.3, -7.22], [-6.9, -7.05], [-6.6, -6.8]] },
  { name: 'L3 Sarai Kale Khan: the lane under the tracks at Bhogal joins the Ring Road to Mathura Road', new: true, p: [[2.85, -2.65], [2.82, -3.0], [2.6, -3.3], [2.2, -3.35], [1.95, -3.15], [1.83, -2.93]] },
  { name: 'L4 ISBT: Ring Road turns back under the flyover', new: false, p: [[0.25, 6.2], [0.18, 6.5], [0.0, 6.52], [-0.05, 6.2]] },
  { name: 'L5 The statue: Panchkuian Road runs on into the Upper Ridge Road', new: false, p: [[-2.1, 2.95], [-2.4, 3.35], [-2.62, 3.33], [-2.9, 2.9]] },
  { name: 'L6 Mehrauli: Aurobindo Marg runs on into MG Road', new: false, p: [[-2.3, -5.6], [-2.45, -5.75], [-2.75, -5.95], [-3.2, -6.15]] },
];
export const CUT = [{ name: 'Pushta Road, south half (cut: the east loop replaces it)', p: [[3.15, 1.72], [3.3, 0.6], [3.3, -0.6], [3.2, -1.45]] }];
/** Arms closed at a junction (never a main line that runs into a barricade). */
export const ARMS = [
  ['Ring Road north-west of Dhaula Kuan', -5.05, -1.5, 'cantonment gate on the ramp'], ['Pusa Road at the statue', -2.72, 3.5, 'market road dug up for Metro pillars'], ['Rani Jhansi flyover ramp', -1.8, 5.45, 'yard wall, ramp closed'],
  ['ISBT bridge to Shastri Park', 0.75, 6.45, 'bridge closed for repair'], ['Geeta Colony bridge', 2.2, 4.25, 'closed by works (decision 7)'], ['Vikas Marg east of Mother Dairy Road', 4.2, 1.8, 'the underpass below the railway is flooded and shut'],
  ['Ring Road south of the bus terminal', 2.95, -3.1, 'Ashram flyover works'], ['Ring Road east of AIIMS', -1.2, -3.92, 'the trauma centre ambulance bay: bollards and a guard'], ['Outer Ring Road deck at the IIT flyover', -1.45, -4.85, 'deck closed'],
  ['Mehrauli Badarpur Road at Lado Sarai', -1.95, -5.75, 'colony gate and golf course wall'], ['Chhatarpur road south of Mehrauli', -2.3, -6.4, 'farm gate'], ['Gurugram sector road', -6.6, -6.95, 'Metro works'],
];
// ---------------------------------------------------------------- 2b. man-made edges follow their real line: the airport
// "Rounded" is for natural edges only (river, forest, scrub). A man-made edge keeps its real geometry: straight runs and
// real corners. The airport stretch is the real perimeter of the airport in the map data (aeroway=aerodrome), carried
// through the warp, cut on the far side along a straight line across the airfield (AIR_CUT_X).
export const NATURAL = new Set(['river', 'forest', 'scrub']);
const AIR_JOIN_N = [-5.6, -2.05], AIR_JOIN_S = [-6.0, -4.25]; // where the cantonment wall (north) and the Rangpuri scrub (south) meet the airport boundary
const AIR_CUT_X = -9.1; // game km: 1.7 km west of Terminal 3, beyond what any road or the M38 set can see
const airFile = path.join(roadsDir, 'edge_airport.json');
let air;
if (fs.existsSync(path.join(dataRoot, 'data/frame/derived/aeroway.geojsonseq'))) {
  const { toKm, readLines } = await import('./roads_osm.mjs');
  const F = fs.readFileSync(path.join(dataRoot, 'data/frame/derived/aeroway.geojsonseq'), 'utf8').split('\n').filter((l) => l.length > 2).map((l) => JSON.parse(l));
  const ringOf = (f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : f.geometry.coordinates).map((c) => toKm(c[0], c[1]));
  const igi = F.find((f) => f.properties.aeroway === 'aerodrome' && /Indira Gandhi/.test(f.properties.name || '')); const realRing = ringOf(igi);
  const dp = (pts, tol) => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]]; while (st.length) { const [a, b] = st.pop(); let bi = -1, bd = tol; const dx = pts[b][0] - pts[a][0], dy = pts[b][1] - pts[a][1], L = Math.hypot(dx, dy) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - pts[a][0]) * dy - (pts[i][1] - pts[a][1]) * dx) / L; if (d > bd) { bd = d; bi = i; } } if (bi > 0) { keep[bi] = 1; st.push([a, bi], [bi, b]); } } return pts.filter((_, i) => keep[i]); };
  const dpRing = (pts, tol) => { if (pts.length < 5) return pts; let far = 0, fd = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } } return dp(pts.slice(0, far + 1), tol).concat(dp(pts.slice(far).concat([pts[0]]), tol).slice(1, -1)); }; // a closed ring is simplified in two halves
  const toGame = (pts) => pts.map((q) => realToGame(q)).filter(Boolean);
  let ring = toGame(realRing); if (Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 1e-6) ring.pop();
  // cut along x = AIR_CUT_X (a straight line across the airfield)
  const cutRing = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; const ia = a[0] >= AIR_CUT_X, ib = b[0] >= AIR_CUT_X; if (ia) cutRing.push(a); if (ia !== ib) { const t = (AIR_CUT_X - a[0]) / (b[0] - a[0]); cutRing.push([AIR_CUT_X, a[1] + t * (b[1] - a[1])]); } }
  let far = 0; for (let i = 1; i < cutRing.length; i++) if (cutRing[i][0] < cutRing[far][0] || (cutRing[i][0] === cutRing[far][0] && cutRing[i][1] > cutRing[far][1])) far = i;
  const rot = cutRing.slice(far).concat(cutRing.slice(0, far)); const simp = dpRing(rot, 0.012);
  const lineOf = (f) => toGame(ringOf(f)); const clipX = (pts) => pts.filter((q) => q[0] >= AIR_CUT_X);
  const runways = F.filter((f) => f.properties.aeroway === 'runway' && f.properties.ref && /Indira|^$/.test('') && f.geometry.type === 'LineString').map((f) => { const r = ringOf(f); const a = r[0], b = r[r.length - 1]; const ga = realToGame(a), gb = realToGame(b); return { ref: f.properties.ref, realKm: r3(Math.hypot(a[0] - b[0], a[1] - b[1])), a: ga.map(r3), b: gb.map(r3) }; }).filter((q) => q.a[0] < -5 && q.realKm > 1);
  const insideReal = (q) => inside(q, realRing);
  const taxi = F.filter((f) => f.properties.aeroway === 'taxiway' && f.geometry.type === 'LineString').map((f) => ringOf(f)).filter((r) => insideReal(r[0])).map((r) => clipX(dp(toGame(r), 0.008)).map((q) => q.map(r3))).filter((q) => q.length > 1);
  const aprons = F.filter((f) => /apron|terminal/.test(f.properties.aeroway) && f.geometry.type !== 'Point').map((f) => ({ k: f.properties.aeroway, n: f.properties.name || '', p: clipX(dpRing(lineOf(f), 0.008)).map((q) => q.map(r3)) })).filter((q) => q.p.length > 2 && q.p[0][0] < -5.2);
  // the perimeter road: service roads inside the airport that run along its boundary
  const dSeg = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-12))); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  const dRing = (q) => { let d = 9; for (let i = 0; i < realRing.length - 1; i++) d = Math.min(d, dSeg(q, realRing[i], realRing[i + 1])); return d; };
  const per = readLines((t) => t.highway === 'service' || t.highway === 'unclassified' || t.highway === 'track').filter((w) => w.p.every(insideReal) && w.p.filter((q) => dRing(q) < 0.1).length >= w.p.length * 0.7);
  const perimeter = per.map((w) => clipX(toGame(w.p)).map((q) => q.map(r3))).filter((q) => q.length > 1);
  const km = (L) => L.reduce((a, q) => a + q.reduce((s2, v, i) => (i ? s2 + Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1]) : 0), 0), 0);
  air = { _doc: 'The real airport perimeter for the edge plan: the aerodrome boundary of the map data (aeroway=aerodrome, Indira Gandhi International Airport) carried through roads/warp.json into game km, cut on the far side along x = cutX, simplified to 12 m. ring is the cut boundary, anticlockwise from its north-west corner. runways are straight lines between their warped ends. Plan only. Made by tools/roads_edge.mjs.', cutX: AIR_CUT_X,
    realBoxKm: [Math.min(...realRing.map((q) => q[0])), Math.min(...realRing.map((q) => q[1])), Math.max(...realRing.map((q) => q[0])), Math.max(...realRing.map((q) => q[1]))].map(r3), gameBoxKm: [Math.min(...ring.map((q) => q[0])), Math.min(...ring.map((q) => q[1])), Math.max(...ring.map((q) => q[0])), Math.max(...ring.map((q) => q[1]))].map(r3),
    realPoints: realRing.length, ring: simp.map((q) => q.map(r3)), runways, taxiways: taxi, aprons, perimeterRoad: perimeter, perimeterRoadKm: r3(km(perimeter)), taxiwayKm: r3(km(taxi)) };
  fs.writeFileSync(airFile, JSON.stringify(air));
} else air = JSON.parse(fs.readFileSync(airFile, 'utf8'));
{ // the airport stretch of the edge: the part of the real boundary on the outer side, from the highway end in the north to the highway end in the south
  // the two places where the edge meets the airport boundary are put into the ring as points of their own
  let R = air.ring.slice(); const put = (q) => { let bi = 0, bd = 9, bp = null; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-12))); const pr = [a[0] + t * dx, a[1] + t * dy]; const d = Math.hypot(q[0] - pr[0], q[1] - pr[1]); if (d < bd) { bd = d; bi = i; bp = pr; } } R.splice(bi + 1, 0, bp.map(r3)); return bp.map(r3); };
  const pN = put(AIR_JOIN_N), pS = put(AIR_JOIN_S); const iN = R.findIndex((q) => q[0] === pN[0] && q[1] === pN[1]), iS = R.findIndex((q) => q[0] === pS[0] && q[1] === pS[1]);
  const walk = (step) => { const c2 = []; for (let i = iN, n = 0; n <= R.length; i = (i + step + R.length) % R.length, n++) { c2.push(R[i]); if (i === iS) break; } return c2; };
  const c1 = walk(1), c2 = walk(-1); const use = c1.some((q) => q[0] <= AIR_CUT_X + 0.02) ? c1 : c2;
  const k = EDGE_PROPOSED.findIndex((q) => q.what === 'fence'); EDGE_PROPOSED[k].sketch = EDGE_PROPOSED[k].p; EDGE_PROPOSED[k].p = use; EDGE_PROPOSED[k].name = 'The airport: its real perimeter';
  EDGE_PROPOSED[k - 1].p[EDGE_PROPOSED[k - 1].p.length - 1] = use[0]; EDGE_PROPOSED[k + 1].p[0] = use[use.length - 1];
  const corners = use.filter((q, i) => { if (i === 0 || i === use.length - 1) return true; const a = use[i - 1], b = use[i + 1]; const t1 = Math.atan2(q[1] - a[1], q[0] - a[0]), t2 = Math.atan2(b[1] - q[1], b[0] - q[0]); let d = Math.abs(t2 - t1); if (d > Math.PI) d = 2 * Math.PI - d; return d > 0.44; });
  air.corners = corners; console.log('airport: real box km', air.realBoxKm.join(', '), '| in the game', air.gameBoxKm.join(', '), '| edge stretch', use.length, 'points,', corners.length, 'corners | runways', air.runways.map((q) => q.ref + ' ' + q.realKm + ' km real, ' + Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]).toFixed(2) + ' km game').join('; '), '| perimeter road km', air.perimeterRoadKm, '| taxiway km', air.taxiwayKm); }
const edgeLine = EDGE_PROPOSED.flatMap((s, i) => (i ? s.p.slice(1) : s.p));
const smooth = (pts, closed) => { let g = pts.slice(); for (let it = 0; it < 3; it++) { const o = []; const n = g.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g[i], b = g[(i + 1) % n]; o.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); } g = closed ? o : [pts[0], ...o, pts[pts.length - 1]]; } return g; };
const area = (poly) => { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a / 2); };
const perim = (poly) => poly.reduce((s, p, i) => s + Math.hypot(p[0] - poly[(i + 1) % poly.length][0], p[1] - poly[(i + 1) % poly.length][1]), 0);
const shape = (st) => (NATURAL.has(st.what) ? smooth(st.p, false) : st.p); // a natural stretch is rounded, a man-made one keeps its corners
const edgeSm = EDGE_PROPOSED.flatMap((st, i) => (i ? shape(st).slice(1) : shape(st))).slice(0, -1);
fs.writeFileSync(path.join(roadsDir, 'edge_proposed.json'), JSON.stringify({ _doc: 'The proposed map edge of EDGE_PLAN.md, in game km: the closed line and its stretches with what forms each. Natural stretches are rounded, man-made ones keep their corners. A sketch for review, to be fitted to the real feature lines when executed. Made by tools/roads_edge.mjs.', polygon: edgeSm.map((q) => q.map(r3)), stretches: EDGE_PROPOSED.map((st) => ({ name: st.name, what: st.what, natural: NATURAL.has(st.what), p: shape(st).map((q) => q.map(r3)) })), exits: EXITS, loops: LOOPS, closedArms: ARMS }));
const lenBy = {}; for (const s of EDGE_PROPOSED) { let L = 0; for (let i = 1; i < s.p.length; i++) L += Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]); lenBy[s.what] = (lenBy[s.what] || 0) + L; }
console.log('today: area', area(MAP_EDGE).toFixed(1), 'km2, edge', perim(MAP_EDGE).toFixed(1), 'km, corners', MAP_EDGE.length, '| proposed: area', area(edgeSm).toFixed(1), 'km2, edge', perim(edgeSm).toFixed(1), 'km');
console.log('stretches (km):', EDGE_PROPOSED.map((s) => s.name + ' ' + s.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - s.p[i - 1][0], q[1] - s.p[i - 1][1]) : 0), 0).toFixed(1)).join('; '));
console.log('proposed edge by what forms it (km):', Object.entries(lenBy).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
const outBlocks = BLOCKS.filter((b) => b.r.some((r) => ![[r[0], r[1]], [r[0] + r[2], r[1]], [r[0], r[1] + r[3]], [r[0] + r[2], r[1] + r[3]]].every((q) => inside(q, edgeSm)))); console.log('blocks not wholly inside the proposed edge:', outBlocks.map((b) => b.id).join(', ') || 'none');
const lenOf = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
console.log('new loop road km:', LOOPS.filter((l) => l.new).map((l) => l.name.slice(0, 2) + ' ' + lenOf(l.p).toFixed(1)).join(', '), '| cut km:', CUT.map((c) => lenOf(c.p).toFixed(1)).join(', '));

// ---------------------------------------------------------------- 3. the drawings
const VIEW0 = [-9.9, -8.25, 5.9, 7.35];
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
  for (const b of BLOCKS) for (const r of b.r) c.rectKm(r[0], r[1], r[2], r[3], { fill: b.tier === 'A' ? '#e4572e' : b.tier === 'S' ? '#8e44ad' : '#f2a541', opacity: 0.2, stroke: 'none' });
  for (const r of base.rail) if (r.k === 'rail') c.line(r.p, { stroke: '#555', strokeWidth: 0.9 });
  for (const r of net.rail) c.line(r.pts, { stroke: '#555', strokeWidth: 0.9 });
  const W = { motorway: 3, trunk: 2.6, primary: 2.2, secondary: 1.5, tertiary: 0.9, link: 0.8, residential: 0.8 }, C = { motorway: '#c94a40', trunk: '#d97a34', primary: '#d99a22', secondary: '#b9a24a', tertiary: '#b0aa98', link: '#c8b88a', residential: '#b0aa98' };
  for (const r of base.roads) c.line(r.p, { stroke: C[r.c], strokeWidth: W[r.c] * 0.8, strokeLinecap: 'round' });
  for (const r of net.roads) { if (o.noPerimeter && r.name === 'Perimeter road') continue; c.line(r.pts, { stroke: r.status === 'closed' ? '#bbb' : r.source === 'invented' ? '#a3195b' : C[r.cls], strokeWidth: W[r.cls] * lw, strokeLinecap: 'round' }); }
  for (const m of net.metro) if (m.level !== 'underground') c.line(m.pts, { stroke: m.color, strokeWidth: 1.4, opacity: 0.9 });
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
  for (const a of air.aprons) c.poly(a.p, { fill: a.k === 'terminal' ? '#b9b3a6' : '#d6d4c8', stroke: '#a9a79a', strokeWidth: 0.6 * k });
  for (const t of air.taxiways) c.line(t, { stroke: '#b4b2a4', strokeWidth: 1.1 * k });
  for (const r of air.perimeterRoad) c.line(r, { stroke: '#8a6d3b', strokeWidth: 1.2 * k });
  for (const r of air.runways) { const a = r.a[0] < air.cutX ? [air.cutX, r.a[1] + ((air.cutX - r.a[0]) / (r.b[0] - r.a[0])) * (r.b[1] - r.a[1])] : r.a, b = r.b[0] < air.cutX ? [air.cutX, r.a[1] + ((air.cutX - r.a[0]) / (r.b[0] - r.a[0])) * (r.b[1] - r.a[1])] : r.b; c.line([a, b], { stroke: '#77776f', strokeWidth: 5 * k }); c.line([a, b], { stroke: '#fff', strokeWidth: 0.9 * k, strokeDasharray: `${6 * k} ${6 * k}` }); if (labels) c.label([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'Runway ' + r.ref, { size: 11.5, weight: 600, fill: '#333', gap: 7, must: true }); }
}
{ const c = baseMap('The proposed edge: rounded along natural borders, real lines along man-made ones, four manned exits', `Game space, north up. A proposal for review: nothing is changed yet. ${perim(edgeSm).toFixed(0)} km round, against ${perim(MAP_EDGE).toFixed(0)} km today. Thin grey line: today's edge. The airport is its real perimeter. The other man-made stretches are straight runs still to be fitted to their real lines.`, edgeSm, VIEW0, 101, { l: 12, t: 62, r: 12, b: 96 }, { noPerimeter: true });
  drawAirport(c, 0.8, false);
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
  sw(290, '#0a7d4f', 'Road added so a main road turns back (3)'); sw(350, '#2b6cb0', 'Road that already turns back: made the main line (3)', '9 4'); sw(130, '#b00020', 'Road cut (1)', '2 5');
  c.add(`<g transform="translate(${x + 8},${y})"><rect x="-5" y="-5" width="10" height="10" fill="#fff" stroke="#7a1020" stroke-width="1.8"/><path d="M-3.5,-3.5 L3.5,3.5 M-3.5,3.5 L3.5,-3.5" stroke="#7a1020" stroke-width="1.6"/></g>`); c.textPx(x + 20, y + 4, `Side arm closed at a junction (${ARMS.length})`, { size: 11.5, halo: false });
  scaleBar(c, c.W - 240, c.H - 22, 2); northArrow(c, c.W - 34, 100);
  await save(c, 'edge_plan', `roads_edge_plan_v${ver}`, { dir: roadsDir, noSvg: true }); console.log('wrote roads/edge_plan.png', c.W + 'x' + c.H); }

// ---- the airport edge, before and after
{ const V = [-10.75, -4.8, -4.85, -1.45], PX = 266, PAD = { l: 10, t: 58, r: 10, b: 8 };
  const k = EDGE_PROPOSED.findIndex((q) => q.what === 'fence'); const sk = EDGE_PROPOSED[k].sketch;
  const before = EDGE_PROPOSED.flatMap((st, i) => { const g = i === k ? smooth(sk, false) : smooth(st.p, false); return i ? g.slice(1) : g; }).slice(0, -1);
  const b = baseMap('Before: the airport edge as first sketched', 'A smooth line drawn by hand round Terminal 3. It follows nothing real. The magenta loop is the invented perimeter road of the old sketch. Thin dashes: the edge today.', before, V, PX, PAD);
  b.poly(MAP_EDGE, { fill: 'none', stroke: '#777', strokeWidth: 1.2, strokeDasharray: '5 5' }); b.line(smooth(sk, false), { stroke: '#fff', strokeWidth: 9 }); b.line(smooth(sk, false), { stroke: '#8e8e8e', strokeWidth: 6, strokeLinecap: 'round' });
  for (const [n, x, y] of LANDMARKS) if (/Terminal 3|Shiv Murti|Dhaula/.test(n)) { b.circle([x, y], 3.2, { fill: '#111' }); b.label([x, y], n, { size: 12.5, weight: 600, must: true }); }
  b.label([-8.2, -2.3], 'the "balloon"', { size: 14, weight: 700, fill: '#555', must: true }); b.clipEnd();
  const a = baseMap('After: the airport edge is the real perimeter', `The airport boundary of the map data, carried into the game: straight runs and real corners. Real size ${(air.realBoxKm[2] - air.realBoxKm[0]).toFixed(1)} by ${(air.realBoxKm[3] - air.realBoxKm[1]).toFixed(1)} km. In the game ${(Math.min(air.gameBoxKm[2], -4.9) - air.cutX).toFixed(1)} by ${(air.gameBoxKm[3] - air.gameBoxKm[1]).toFixed(1)} km, cut on the far side along a straight line across the airfield.`, edgeSm, V, PX, PAD, { noPerimeter: true });
  a.poly(MAP_EDGE, { fill: 'none', stroke: '#777', strokeWidth: 1.2, strokeDasharray: '5 5' }); drawAirport(a, 1.6, true);
  for (const st of EDGE_PROPOSED) { const g = shape(st); if (!a.anyIn(g, 0.3)) continue; a.line(g, { stroke: '#fff', strokeWidth: 9 }); a.line(g, { stroke: WHAT[st.what][0], strokeWidth: 5.5, strokeLinejoin: 'miter' }); }
  const F = EDGE_PROPOSED[k].p; a.line(F, { stroke: '#2b2b2b', strokeWidth: 1.6, strokeDasharray: '2 7' });
  for (const q of air.corners) a.add(`<rect x="${a.X(q[0]) - 4.5}" y="${a.Y(q[1]) - 4.5}" width="9" height="9" fill="#2b2b2b" stroke="#fff" stroke-width="1"/>`);
  for (const [n, x, y] of LANDMARKS) if (/Terminal 3|Shiv Murti|Dhaula/.test(n)) { a.circle([x, y], 3.2, { fill: '#111' }); a.label([x, y], n, { size: 12.5, weight: 600, must: true }); }
  const L = (p, t, o = {}) => a.label(p, t, { size: 12, weight: 600, fill: '#222', must: true, ...o });
  L([air.cutX, (air.gameBoxKm[1] + air.gameBoxKm[3]) / 2], 'far side: cut straight across the airfield. Runways run on as lights', { fill: '#555' }); L([-8.0, -3.0], 'the apron (set AR-S1, true scale, opens in M38)', { fill: '#6b3fa0' });
  L([-6.9, -3.62], 'airport road and the Terminal 3 forecourt: open', { fill: '#0a5d3a' }); L([-7.6, -2.05], 'north fence: 3 m wall, wire, lights, a watchtower at each corner', { fill: '#2b2b2b' }); L([-7.9, -4.3], 'south fence', { fill: '#2b2b2b' }); L([-6.2, -2.45], 'planes land over NH-48 here', { fill: '#a33' });
  a.clipEnd();
  const W = b.W, H = b.H + a.H + 44; const nest = (cv, y) => cv.svg().replace('<svg ', `<svg x="0" y="${y}" `);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fbf8f1"/>${nest(b, 0)}${nest(a, b.H + 6)}<text x="14" y="${H - 16}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="12" fill="#444">Grey with ticks and squares: the fence and its corner towers. Dark grey strips: runways (straight, between their real ends). Thin grey: taxiways. Brown: the real perimeter road inside the fence. Pale blocks: aprons and terminals. Game space, north up, one scale. Plan only.</text></svg>`;
  const sharp = (await import('sharp')).default; const png = path.join(roadsDir, 'edge_airport.png'); await sharp(Buffer.from(svg), { density: 144 }).resize({ width: W * 2 }).png({ compressionLevel: 9 }).toFile(png);
  const { reportDir } = await import('./svg.mjs'); const tag = `roads_edge_airport_v${ver}.jpg`; await sharp(png).resize({ width: 1600 }).jpeg({ quality: 86 }).toFile(path.join(reportDir, tag)); fs.copyFileSync(path.join(reportDir, tag), path.join(mapDir, 'history', tag));
  console.log('wrote roads/edge_airport.png', W + 'x' + H); }
