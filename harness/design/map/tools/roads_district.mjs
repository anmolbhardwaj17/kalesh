// P2-186 step 2: THE DISTRICT STREETS. One tool for every district, driven by a table per district (below).
// Batch 2a: Purani Dilli (PD), which lies wholly inside the built pilot. So the baked roads are the base
// (data/pilot_centre/graph_repaired.json, never changed here): this tool says, street by street, what the design
// makes of each baked piece (game name, pattern, access, open or closed), adds only what the design needs on top
// (invented lanes, courts, the roof route: labelled, with a reason), and lists every conflict with the bake.
// Writes roads/districts/<ID>.json, the sheet districts/roads_<ID>.png and the insets districts/roads_<ID>_insets.png.
// Rules: roads/ROAD_RULES.md sections 5, 9 to 14 and 16. Run: node harness/design/map/tools/roads_district.mjs PD <draft n>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, dataRoot, save, INSP, REAL, FONT, esc } from './svg.mjs';
import { BLOCKS, NAMES } from './design_play.mjs';
import { DISTRICTS, LANDMARKS } from './design_geo.mjs';

const ID = process.argv[2] || 'PD', ver = process.argv[3] || '1';
const r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const plen = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const inRect = (p, r) => p[0] >= r[0] && p[0] <= r[0] + r[2] && p[1] >= r[1] && p[1] <= r[1] + r[3];

// ---------------------------------------------------------------- the district tables
const TABLES = {
  PD: {
    name: 'Purani Dilli', view: [-1.16, 2.9, 1.8, 5.36],
    // baked name -> what the game calls it. kind: real (kept) or invented (the signed list of MAP_DESIGN.md). pattern: ROAD_RULES.md section 11.
    names: [
      [/^Chandni Chowk$/, 'Chandni Chowk', 'real', 'walking street', null],
      [/^Netaji Subhash Marg$/, 'Netaji Subhash Marg', 'real'], [/^Asaf Ali Road$/, 'Asaf Ali Road', 'real'], [/^Jawaharlal Nehru Marg$/, 'JLN Marg', 'real'],
      [/^Shyama Prasad Mukherji Marg$/, 'SPM Marg', 'real'], [/^Ansari Road$/, 'Ansari Road', 'real'], [/^Mahatma Gandhi Marg$|^Ring Road$/, 'Ring Road', 'real'],
      [/^Jama Masjid Road$/, 'Jama Masjid Road', 'real'], [/^Nishadraj Marg$/, 'Nishadraj Marg', 'real'], [/^Church Mission Road$/, 'Church Mission Road', 'real'],
      [/^H\.C\. Sen Marg$/, 'H.C. Sen Marg', 'real'], [/^Esplande Road$/, 'Esplanade Road', 'real'], [/^Shraddhanand Road$/, 'GB Road', 'real'], [/^Raja Ram Kohli Marg$/, 'Geeta Colony bridge road', 'real'],
      [/^Bahadur Shah Zafar Marg$/, 'Bahadur Shah Zafar Marg', 'real'], [/^Rai Kedarnath Marg$/, 'Rai Kedarnath Marg', 'real'], [/^Shanti Desai Marg$/, 'Shanti Desai Marg', 'real'],
      [/^Kinari Bazar$/, 'Jhalar Bazaar', 'invented', 'bazaar lane', 'PD-05'], [/^Dariba Kalan$/, 'Kucha Zargaran', 'invented', 'bazaar lane', 'PD-05'], [/^Paranthe Wali Gali$/, 'Gali Tawe Wali', 'invented', 'bazaar lane', 'PD-05'],
      [/^Khari Baoli Road$/, 'Meethi Baoli', 'invented', 'bazaar street', 'PD-04'], [/^Katra Neel$/, 'Katra Resham', 'invented', 'katra lane', 'PD-03'],
      [/^Chawri Bazar$|^Lal Kuan Bazar$/, 'Kagazi Bazaar', 'invented', 'bazaar street', 'PD-07'], [/^Nai Sarak$/, 'Kitab Sadak', 'invented', 'bazaar street', 'PD-07'],
      [/^Matia Mahal$|^Urdu Bazaar Road$/, 'Bazaar Dastarkhwan', 'invented', 'bazaar street', 'PD-09'], [/^Meena Bazaar$/, 'Sitara Bazaar', 'invented', 'stall walk', 'PD-10'],
      [/^Ballimaran$/, 'Kucha Shayar', 'invented', 'lane', 'PD-06'], [/^Kucha Rehman$/, 'Kucha Gulab Rai', 'invented', 'kucha', 'PD-06'],
    ],
    // what the design needs on top of the bake. Game km. Each is INVENTED and carries its reason. ends snap to the nearest baked junction.
    added: [
      { id: 'PD-A1', name: 'Katra Girdhari', pattern: 'katra lane', widthM: 3, block: 'PD-04', pts: [[-0.79, 4.905], [-0.792, 4.885], [-0.788, 4.868]], court: [-0.788, 4.852, 0.024, 0.02], why: 'The courtyard market of the design (inspired by the big spice katra off the wholesale street). The map data has the building and no lane into it. One gate on Meethi Baoli, a 3 m lane, a court 24 by 20 m: the court is the dead end, and its stair goes up to the roof where the roof route starts' },
      { id: 'PD-A2', name: 'Guru Mangal Akhada', pattern: 'kucha', widthM: 2.5, block: 'PD-07', pts: [[-0.118, 4.092], [-0.118, 4.07], [-0.112, 4.052]], court: [-0.124, 4.03, 0.026, 0.022], why: 'The wrestling yard of chain 10. A 2.5 m lane off Kagazi Bazaar into a walled yard 26 by 22 m with a neem tree: the yard is the dead end' },
      { id: 'PD-A3', name: 'Godown court', pattern: 'kucha', widthM: 2.5, block: 'PD-06', pts: [[-0.285, 4.62], [-0.268, 4.622], [-0.255, 4.616]], court: [-0.256, 4.605, 0.018, 0.018], why: 'The fire building and its godown stand on a court off Kucha Gulab Rai (M42, M64). The court door is the scorched godown door of the block anchor. The roof route ends on this building' },
    ],
    // the roof layer (STAGE3_PLAY.md section 6): waypoints on the roofs, game km. The tool measures it and lists what it crosses.
    roof: { name: 'The roof route (M63, chain 7)', from: 'the roof of Katra Girdhari, up the court stair', to: 'the roof of the fire building on the godown court', heightM: [12, 18],
      pts: [[-0.776, 4.862], [-0.74, 4.868], [-0.7, 4.872], [-0.662, 4.872], [-0.652, 4.842], [-0.625, 4.812], [-0.585, 4.812], [-0.545, 4.815], [-0.5, 4.818], [-0.455, 4.818], [-0.41, 4.82], [-0.372, 4.812], [-0.352, 4.79], [-0.345, 4.755], [-0.34, 4.715], [-0.33, 4.68], [-0.31, 4.652], [-0.285, 4.632], [-0.262, 4.618], [-0.247, 4.612]],
      access: [[-0.776, 4.862, 'stair in the court of Katra Girdhari (start)'], [-0.5, 4.818, 'a shop stair on the Chowk: the way down in the middle'], [-0.247, 4.612, 'the fire building stair on the godown court (end)']] },
    // foot circuits and routes to measure on the open streets: name, the points they pass (game km), and who may use the streets
    routes: [
      { id: 'foot-1', name: 'Foot circuit 1: the Chowk, Jhalar Bazaar, Kucha Zargaran, the mosque steps', mode: 'foot', via: [[0.105, 4.795], [0.39, 4.635], [0.42, 4.455], [0.4, 4.28]], design: '650 m' },
      { id: 'foot-2', name: 'Foot circuit 2: Gate 1, Bazaar Dastarkhwan, Sitara Bazaar, the east steps', mode: 'foot', via: [[0.4, 4.085], [0.405, 3.86], [0.78, 4.0], [0.84, 4.215], [0.5, 4.195]], design: 'no length given' },
      { id: 'm01-gali', name: 'M01: the gali shortcut, Sitara Bazaar to Ajmeri Gate through Kagazi Bazaar', mode: 'auto', via: [[0.86, 4.215], [0.3, 4.12], [-0.28, 4.03], [-0.47, 3.76]], design: '2.3 km by the gali against 3.2 km by the main road, from the hail to the station' },
      { id: 'm01-main', name: 'M01: the main road, Netaji Subhash Marg and Asaf Ali Road', mode: 'car', via: [[0.86, 4.215], [1.1, 3.05], [-0.4, 3.56]], design: '3.2 km' },
      { id: 'm67-chowk', name: 'M67: the empty Chowk at dawn, the Red Fort to the mosque at its end', mode: 'car', via: [[0.7, 4.775], [-0.59, 4.855]], design: '1.35 km' },
    ],
    // ground that is not a block: zone type by area (ROAD_RULES.md section 13, point 2). Polygons in game km.
    zones: [
      { id: 'Z-FORT', type: 'heritage_fort_precinct', name: 'Red Fort and its lawns', poly: [[1.0, 5.12], [1.42, 5.12], [1.5, 4.9], [1.44, 4.3], [1.0, 4.28], [1.0, 4.5], [1.25, 4.5], [1.25, 5.0], [1.0, 5.0]] },
      { id: 'Z-RIVER', type: 'riverside and memorial lawns', name: 'Ring Road bund and Raj Ghat side', poly: [[1.42, 5.12], [1.64, 5.18], [1.72, 4.2], [1.2, 3.0], [1.2, 3.26], [1.44, 3.9], [1.44, 4.3], [1.5, 4.9]] },
      { id: 'Z-DARYA', type: 'commercial_midrise, presses (mixed)', name: 'Daryaganj grid', poly: [[0.75, 3.95], [1.44, 3.9], [1.27, 3.3], [1.25, 3.25], [0.75, 3.25]] },
      { id: 'Z-SOUTH', type: 'old_city_lanes (backdrop)', name: 'The lanes south of Kagazi Bazaar', poly: [[-0.48, 3.98], [0.25, 4.0], [0.25, 3.75], [0.75, 3.75], [0.75, 3.3], [0.75, 3.12], [0.3, 3.12], [-0.42, 3.6]] },
      { id: 'Z-WALL', type: 'commercial_midrise, colonial fronts', name: 'Asaf Ali Road front (the south wall line)', poly: [[-0.48, 3.56], [0.3, 3.05], [1.2, 3.0], [1.2, 3.07], [0.3, 3.12], [-0.42, 3.6]] },
      { id: 'Z-MID', type: 'old_city_lanes (backdrop)', name: 'The lanes between the Chowk and Kagazi Bazaar', poly: [[-0.62, 4.75], [-0.5, 4.75], [-0.5, 4.5], [-0.25, 4.5], [-0.25, 4.25], [-0.5, 4.25], [-0.5, 4.0], [-0.6, 4.0]] },
      { id: 'Z-MID2', type: 'old_city_lanes (backdrop)', name: '', poly: [[0, 4.5], [0.25, 4.5], [0.25, 4.25], [0, 4.25]] },
      { id: 'Z-CIVIC', type: 'institutional (civic compounds)', name: 'Town Hall, the gardens and the bank row', poly: [[-0.5, 5.0], [1.0, 5.0], [1.0, 5.12], [0.86, 5.16], [-0.5, 5.16]] },
      { id: 'Z-STN', type: 'station edge (rail_land walls, godowns, parcel yards)', name: 'SPM Marg and the Old Delhi station wall', poly: [[-1.08, 5.16], [0.86, 5.16], [1.0, 5.28], [-1.08, 5.22]] },
      { id: 'Z-WEST', type: 'old_city_bazaar, wholesale (backdrop)', name: 'The wholesale lanes west and north of Meethi Baoli', poly: [[-1.08, 4.9], [-1.0, 4.9], [-1.0, 5.0], [-0.5, 5.0], [-0.5, 5.16], [-1.08, 5.16]] },
    ],
    // seams with no belt (a wall, a rail line, a road 30 m wide: ROAD_RULES.md section 13, point 4), by zone id pair
    seams: [['Z-FORT', 'PD-01', 'the fort wall and the dry moat'], ['Z-FORT', 'PD-S1', 'inside one wall'], ['PD-S1', '*', 'the fort wall and the dry moat'], ['Z-FORT', 'Z-RIVER', 'the fort wall'], ['Z-STN', '*', 'the station wall'], ['Z-RIVER', '*', 'the Ring Road bund']],
    // belts to the next districts (150 m) and the pairs Stage 2 calls out
    districtBelts: [
      { to: 'ST', at: [-0.4, 3.57], widthM: 150, what: 'Ajmeri Gate and GB Road: the old wall line. Wide road to bazaar street in one block' },
      { to: 'IT', at: [1.1, 3.0], widthM: 150, what: 'Delhi Gate stands in the road. Old fronts end, press buildings start' },
      { to: 'KG', at: [0.6, 5.25], widthM: 150, what: 'Lothian Road under the rail bridges: bazaar to colonial church and college fronts' },
    ],
    gates: [['Lahori Gate (Red Fort)', 0.93, 4.795, 'fort gate, set PD-S1'], ['Delhi Gate', 1.085, 3.0, 'city gate in the road'], ['Ajmeri Gate', -0.33, 3.55, 'city gate, block ST-01'], ['Turkman Gate', 0.33, 3.1, 'city gate on Asaf Ali Road'], ['Jama Masjid Gate 1 (south)', 0.4, 4.085, 'mosque gate: quiet ground inside'], ['Jama Masjid Gate 2 (east steps)', 0.5, 4.195, 'mosque gate'], ['Jama Masjid Gate 3 (north steps)', 0.4, 4.275, 'mosque gate'], ['Fatehpuri Masjid gate', -0.6, 4.855, 'mosque gate closing the Chowk']],
    places: [['Town Hall', -0.12, 4.9, 'real'], ['Gurudwara (gold dome), quiet ground', 0.33, 4.8, 'real'], ['Fountain chowk', 0.37, 4.79, 'real'], ['Radio Market', 0.62, 4.6, 'invented'], ['Roshni Mahal', 0.48, 4.83, 'invented'], ['Parade Ground car park (two levels down)', 0.78, 4.45, 'real'], ['Itwar Bazaar ground', 0.86, 4.32, 'invented'], ['Dilruba Talkies', 1.06, 3.07, 'invented'], ['Itwari Kitab Bazaar (Sunday pavement)', 0.95, 3.18, 'invented'], ['The fire building and godown', -0.247, 4.612, 'invented'], ["Poet's haveli (blue arch)", -0.2, 4.58, 'invented'], ["Danny's cellar safe house", -0.275, 4.7, 'invented'], ["Sethi's party office", -0.2, 4.07, 'invented'], ['Old Kotwali police post', 0.3, 4.81, 'real'], ['The dhaba (hub)', 0.42, 3.9, 'invented'], ["Witness's shop", -0.3, 4.83, 'invented']],
    insets: [
      ['Red Fort crossing: the golden street', 0.72, 4.78, 0.2], ['Fatehpuri chowk: the west end of the Chowk', -0.62, 4.87, 0.17], ['Kagazi Chowk: the Metro crossroads', -0.28, 4.03, 0.17], ['Jama Masjid: steps, gates and stalls', 0.47, 4.17, 0.22],
      ['Delhi Gate', 1.08, 3.03, 0.18], ['Ajmeri Gate: the join to the Station district', -0.36, 3.58, 0.17], ['Jhalar Bazaar and Kucha Zargaran', 0.25, 4.66, 0.2], ['The roof route', -0.51, 4.75, 0.33],
    ],
  },
};
const T = TABLES[ID]; if (!T) throw new Error('no table for district ' + ID);
const D = DISTRICTS.find((d) => d.id === ID); const blocks = BLOCKS.filter((b) => b.d === ID);
const outDir = path.join(mapDir, 'roads/districts'), imgDir = path.join(mapDir, 'districts'); fs.mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------- 1. the baked base
const G = JSON.parse(fs.readFileSync(path.join(dataRoot, 'data/pilot_centre/graph_repaired.json'), 'utf8'));
const K = (p) => [r3(p.x / 1000), r3(-p.z / 1000)];
const nodeAt = new Map(G.nodes.map((n) => [n.id, K(n)]));
const near = (p) => inPoly(p, D.poly) || D.poly.some((q, i) => { const a = q, b = D.poly[(i + 1) % D.poly.length]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2))); return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) < 0.06; });
const MAINC = new Set(['trunk', 'primary', 'secondary']);
const E = [];
for (const e of G.edges) { const p = e.pts.map(K); if (!near(p[Math.floor(p.length / 2)])) continue; const cls = (e.road && e.road.cls) || 'path'; if (/^(footway|path|steps|cycleway|track)$/.test(cls)) continue;
  const lvl = (e.pieces || []).some((q) => q.tunnel) ? -1 : (e.pieces || []).some((q) => q.bridge) ? 1 : 0;
  E.push({ id: e.id, a: e.a, b: e.b, p, km: e.len / 1000, real: e.name || '', cls, w: e.road.width, oneway: !!e.oneway, lvl, mid: p[Math.floor(p.length / 2)] }); }
const blockOf = (p) => { const b = blocks.find((q) => q.r.some((r) => inRect(p, r))); return b ? b.id : null; };
const ACCESS = { 'main road': 'all vehicles', street: 'all vehicles', 'walking street': 'on foot and cycle rickshaw from 9 am to 9 pm; any vehicle before 9 am (M67)', 'bazaar street': 'auto, e-rickshaw, cycle rickshaw, two-wheeler, handcart; cars and vans only from 9 pm to 9 am', lane: 'auto, rickshaw and two-wheeler; no car', gali: 'on foot and two-wheeler', 'bazaar lane': 'on foot; a two-wheeler at walking pace', kucha: 'on foot and two-wheeler', 'katra lane': 'on foot', 'stall walk': 'on foot' };
const VEH = new Set(['main road', 'street', 'bazaar street', 'lane']); // an auto can use these
for (const e of E) { const m = T.names.find(([re]) => re.test(e.real)); e.name = m ? m[1] : ''; e.nameKind = m ? m[2] : e.real ? 'unnamed in the game' : ''; e.block = (m && m[4]) || blockOf(e.mid);
  e.pattern = (m && m[3]) || (MAINC.has(e.cls) ? 'main road' : e.cls === 'tertiary' ? 'street' : /^(pedestrian|living_street|service)$/.test(e.cls) || e.w < 3 ? 'gali' : 'lane');
  const b = blocks.find((q) => q.id === blockOf(e.mid));
  e.status = MAINC.has(e.cls) || e.cls === 'tertiary' ? (b && b.tier === 'A' ? 'open' : 'drive') : m ? 'open' : b ? (b.tier === 'S' ? 'set' : 'open') : 'backdrop'; }

// "one network": an open piece that hangs on the rest only through backdrop lanes gets its shortest link opened (ROAD_RULES.md section 5: a lane that joins two kept streets is kept)
const usable = (e) => e.status === 'open' || e.status === 'drive';
function components() { const par = new Map(); const find = (x) => { if (!par.has(x)) par.set(x, x); while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }; for (const e of E) if (usable(e)) par.set(find(e.a), find(e.b)); const size = new Map(); for (const e of E) if (usable(e)) size.set(find(e.a), (size.get(find(e.a)) || 0) + e.km); const main = [...size].sort((a, b) => b[1] - a[1])[0][0]; return { find, main, size }; }
const adj = new Map(); for (const e of E) for (const [u, v] of [[e.a, e.b], [e.b, e.a]]) { if (!adj.has(u)) adj.set(u, []); adj.get(u).push([v, e]); }
let linksOpened = 0, islandsLeft = [];
for (let round = 0; round < 400; round++) { const { find, main, size } = components(); const isl = [...size.keys()].filter((r) => r !== main); if (!isl.length) break; let done = false;
  for (const r of isl) { // Dijkstra from the island through any baked piece to the main part
    const distTo = new Map(), prev = new Map(), open = []; for (const e of E) if (usable(e) && find(e.a) === r) for (const n of [e.a, e.b]) { distTo.set(n, 0); open.push([0, n]); }
    let hit = null; while (open.length) { let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q; const [d, n] = open.splice(bi, 1)[0]; if (d > (distTo.get(n) ?? 1e9) || d > 0.4) continue; if (d > 0 && find(n) === main && [...(adj.get(n) || [])].some(([, e]) => usable(e))) { hit = n; break; }
      for (const [m, e] of adj.get(n) || []) { if (e.status === 'set') continue; const nd = d + (usable(e) ? 0 : e.km); if (nd < (distTo.get(m) ?? 1e9)) { distTo.set(m, nd); prev.set(m, [n, e]); open.push([nd, m]); } } }
    if (!hit) { islandsLeft.push(r); continue; } for (let n = hit; prev.has(n);) { const [from, e] = prev.get(n); if (!usable(e)) { e.status = 'open'; e.link = true; linksOpened++; } n = from; } done = true; break; }
  if (!done) break; }
{ const { find, main, size } = components(); islandsLeft = [...size.keys()].filter((r) => r !== main); for (const e of E) if (usable(e) && find(e.a) !== main) { e.status = 'backdrop'; e.islandDropped = true; } }
const islandKm = r3(E.filter((e) => e.islandDropped).reduce((a, e) => a + e.km, 0));

// ---------------------------------------------------------------- 2. what the design adds (invented, labelled)
const usableNodes = () => { const s = new Set(); for (const e of E) if (usable(e)) { s.add(e.a); s.add(e.b); } return [...s].map((id) => [id, nodeAt.get(id)]); };
const snapNode = (p, lim = 0.03) => { let best = null, bd = lim; for (const [id, q] of usableNodes()) { const d = dist(p, q); if (d < bd) { bd = d; best = [id, q]; } } return best; };
const snapLine = (p, lim = 0.03) => { let best = null, bd = lim; for (const e of E) if (usable(e)) for (let i = 1; i < e.p.length; i++) { const a = e.p[i - 1], b = e.p[i]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (dist(a, b) ** 2 || 1e-12))); const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; const d = dist(p, q); if (d < bd) { bd = d; best = { e, q: q.map(r3), d }; } } return best; };
const added = T.added.map((a) => { const s = snapLine(a.pts[0], 0.04); const start = s ? s.q : a.pts[0]; const pts = [start].concat(a.pts.slice(1)).map((p) => p.map(r3));
  return { ...a, source: 'invented', nameKind: 'invented', status: 'open', access: ACCESS[a.pattern], lengthKm: r3(plen(pts)), pts, joins: s ? { bakedEdge: s.e.id, street: s.e.name || s.e.real || '(unnamed ' + s.e.pattern + ')', at: s.q, how: 'a new T junction on a ' + s.e.pattern + ' (a lane mouth, not on a main road)', onMainRoad: MAINC.has(s.e.cls) } : null, ends: 'the court (a katra or kucha ends at its court: ROAD_RULES.md section 11)' }; });

// ---------------------------------------------------------------- 3. closures, ends, ways in
const allDeg = new Map(); for (const e of G.edges) for (const n of [e.a, e.b]) allDeg.set(n, (allDeg.get(n) || 0) + 1);
// rule I6 for streets: a dead-end piece under 12 m is a stub of the map data (a doorstep, a gap between two plots): it is cut back, again and again
let stubsCut = 0; for (;;) { const d = new Map(); for (const e of E) if (usable(e)) for (const n of [e.a, e.b]) d.set(n, (d.get(n) || 0) + 1); const bad = E.filter((e) => usable(e) && e.km < 0.012 && !MAINC.has(e.cls) && [e.a, e.b].some((n) => d.get(n) === 1 && (allDeg.get(n) || 0) <= 1)); if (!bad.length) break; for (const e of bad) { e.status = 'cut'; stubsCut++; } }
const deg = new Map(); for (const e of E) for (const n of [e.a, e.b]) if (usable(e)) deg.set(n, (deg.get(n) || 0) + 1);
const closures = []; { const seen = new Set(); for (const e of E) { if (usable(e)) continue; for (const n of [e.a, e.b]) { if (!deg.get(n) || seen.has(n + e.id)) continue; seen.add(n + e.id); closures.push({ at: nodeAt.get(n), arm: e.id, armRealName: e.real, widthM: e.w, kind: e.status === 'set' ? 'fort wall and gate (opens in M65)' : e.w >= 3 ? 'a gate at the mohalla mouth, shut by a chain and a parked tempo' : 'the lane narrows past a handcart and a water drum', leadsInto: e.status === 'set' ? 'mission set PD-S1' : 'old city backdrop' }); } } }
const ends = { haveliDoor: [], onward: [], nothing: [] };
for (const [n, d] of deg) { if (d !== 1) continue; const p = nodeAt.get(n); const e = E.find((q) => usable(q) && (q.a === n || q.b === n));
  if (closures.some((c) => c.at === p)) continue; // the street goes on, closed: a closure stands there
  if ((allDeg.get(n) || 0) > 1 && !inPoly(p, D.poly)) { ends.onward.push({ at: p, street: e.name || e.real, how: 'runs on into the next district' }); continue; }
  if ((allDeg.get(n) || 0) > 1) { ends.onward.push({ at: p, street: e.name || e.real, how: 'meets a path or a forecourt of the bake' }); continue; }
  if (!inPoly(p, D.poly)) { ends.onward.push({ at: p, street: e.name || e.real, how: 'at the district line' }); continue; }
  if (MAINC.has(e.cls) || e.cls === 'tertiary') { ends.nothing.push({ at: p, edge: e.id, street: e.name || e.real, cls: e.cls }); continue; } // a main road or a street may not end dead
  // a true dead end of the map data: the old city pattern (ROAD_RULES.md section 11: one gali in four ends dead at a haveli door or a well; a kucha ends in its court)
  ends.haveliDoor.push({ at: p, edge: e.id, block: e.block, widthM: e.w, treatment: e.w >= 3 ? 'a court gate: the lane opens into a yard with a tree or a hand pump' : ends.haveliDoor.length % 4 === 3 ? 'a well or a small shrine closes the gali' : 'a haveli door: carved frame, two steps, a name plate' }); }
const waysIn = blocks.map((b) => { const inB = (p) => b.r.some((r) => inRect(p, r)); const cross = E.filter((e) => usable(e) && inB(nodeAt.get(e.a)) !== inB(nodeAt.get(e.b))); const veh = cross.filter((e) => VEH.has(e.pattern)).length; return { block: b.id, tier: b.tier, vehicle: veh, foot: cross.length, ok: b.tier !== 'A' || (veh >= 2 && cross.length >= 3) }; });

// ---------------------------------------------------------------- 4. routes on the open streets, and the roof route
function route(via, mode) { const ok = (e) => usable(e) && (mode === 'foot' || (mode === 'auto' ? VEH.has(e.pattern) || e.pattern === 'walking street' : e.pattern === 'main road' || e.pattern === 'street' || e.pattern === 'walking street'));
  const cands = via.map((p) => { const set = new Map(); let best = null, bd = 0.08; for (const e of E) if (ok(e)) for (const n of [e.a, e.b]) { const d = dist(p, nodeAt.get(n)); if (d < 0.05) set.set(n, d); if (d < bd) { bd = d; best = n; } } if (!set.size && best) set.set(best, bd); return set; }); if (cands.some((c) => !c.size)) return null;
  let km = 0; const pts = [], streets = []; let starts = [...cands[0].keys()];
  for (let k = 1; k < cands.length; k++) { const dd = new Map(starts.map((n) => [n, 0])), prev = new Map(), open = starts.map((n) => [0, n]); let hit = null; while (open.length) { let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q; const [d, n] = open.splice(bi, 1)[0]; if (cands[k].has(n)) { hit = n; break; } if (d > (dd.get(n) ?? 1e9)) continue; for (const [m, e] of adj.get(n) || []) { if (!ok(e) || (mode !== 'foot' && e.oneway && e.a !== n)) continue; const nd = d + e.km; if (nd < (dd.get(m) ?? 1e9)) { dd.set(m, nd); prev.set(m, [n, e]); open.push([nd, m]); } } }
    if (!hit) return null; km += dd.get(hit); const leg = [], nms = []; for (let n = hit; prev.has(n);) { const [from, e] = prev.get(n); leg.unshift(e.a === from ? e.p : e.p.slice().reverse()); nms.unshift(e.name || '(' + e.pattern + ')'); n = from; } for (const l of leg) pts.push(...l); streets.push(...nms); starts = [hit]; }
  return { km: r3(km), pts, streets: streets.filter((s, i, a) => s !== a[i - 1]) }; }
const routes = T.routes.map((r) => { const res = route(r.via, r.mode); return { id: r.id, name: r.name, mode: r.mode, design: r.design, lengthKm: res ? res.km : null, streets: res ? res.streets : [], pts: res ? res.pts : [] }; });
const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * rx, a[1] + t * ry] : null; };
const roof = (() => { const R = T.roof; if (!R) return null; const xs = []; for (let i = 1; i < R.pts.length; i++) for (const e of E) for (let j = 1; j < e.p.length; j++) { const x = segX(R.pts[i - 1], R.pts[i], e.p[j - 1], e.p[j]); if (x && !xs.some((q) => q.edge === e.id)) xs.push({ at: x.map(r3), edge: e.id, street: e.name || e.real || '(unnamed ' + e.pattern + ')', widthM: e.w, how: e.w <= 2.6 ? 'a jump across the gali (roofs lean in over it)' : e.w <= 4.6 ? 'a plank or a ladder laid across' : 'an arch over the street: a gateway whose top is a walk (invented, part of the route)' }); }
  return { ...R, lengthKm: r3(plen(R.pts)), crossings: xs, widest: Math.max(0, ...xs.map((q) => q.widthM)), note: 'Roofs are a layer, not a road: no vehicle, no street name. The crossings are the only gaps. A fall is to the street below: a fail with a stated reason' }; })();

// ---------------------------------------------------------------- 5. zones and blend belts
const zones = blocks.map((b) => ({ id: b.id, block: b.id, type: b.type, name: b.name, rects: b.r })).concat(T.zones.map((z) => ({ ...z, block: null })));
const zoneRing = (z) => (z.poly ? [z.poly] : z.rects.map((r) => [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]]));
const belts = []; { const samples = (z) => zoneRing(z).flatMap((ring) => ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length]; const n = Math.max(1, Math.round(dist(a, b) / 0.025)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }));
  const S = zones.map(samples); const seam = (a, b) => T.seams.find(([x, y]) => (x === a && (y === b || y === '*')) || (x === b && (y === a || y === '*')));
  for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) { const shared = S[i].filter((p) => S[j].some((q) => dist(p, q) < 0.02)); if (shared.length < 3) continue; const sm = seam(zones[i].id, zones[j].id); const same = zones[i].type === zones[j].type;
    belts.push({ a: zones[i].id, b: zones[j].id, widthM: sm ? 0 : same ? 0 : 100, why: sm ? 'seam: ' + sm[2] : same ? 'one zone type on both sides' : 'two zone types on one street front: weights shift over 100 m', line: shared.map((p) => p.map(r3)), sharedM: Math.round(shared.length * 25) }); }
  for (const d of T.districtBelts) belts.push({ a: ID, b: d.to, widthM: d.widthM, why: 'district belt: ' + d.what, line: [d.at, d.at] }); }

// ---------------------------------------------------------------- 6. checks, conflicts with the bake, write
const streets = new Map(); for (const e of E) { const key = [e.name || '', e.real, e.pattern, e.status, e.block || '', e.cls, e.w].join('|'); const s = streets.get(key) || { name: e.name, nameKind: e.name ? e.nameKind : e.real ? 'no game name (the real lane name is not used: naming rule)' : '', realName: e.real, source: 'baked', pattern: e.pattern, cls: e.cls, widthM: e.w, status: e.status, access: e.status === 'backdrop' ? 'none: backdrop, closed at its mouth' : e.status === 'set' ? 'none in free roam: mission set' : ACCESS[e.pattern], block: e.block, onewayKm: 0, lengthKm: 0, link: false, bakedEdges: [] }; s.lengthKm += e.km; if (e.oneway) s.onewayKm += e.km; if (e.link) s.link = true; s.bakedEdges.push(e.id); streets.set(key, s); }
const streetList = [...streets.values()].map((s) => ({ ...s, lengthKm: r3(s.lengthKm), onewayKm: r3(s.onewayKm) })).sort((a, b) => (b.name ? 1 : 0) - (a.name ? 1 : 0) || b.lengthKm - a.lengthKm);
const sumKm = (f) => r3(E.filter(f).reduce((a, e) => a + e.km, 0));
const reach = (p, lim) => { let bd = 1e9, best = null; for (const e of E) if (usable(e)) for (const q of e.p) { const d = dist(p, q); if (d < bd) { bd = d; best = e; } } for (const a of added) for (const q of a.pts) { const d = dist(p, q); if (d < bd) { bd = d; best = a; } } return { distM: Math.round(bd * 1000), street: best ? best.name || best.real || '(unnamed ' + best.pattern + ')' : null, ok: bd <= lim }; };
const metro = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/metro.json'), 'utf8')).lines.flatMap((l) => l.stations.filter((s) => inPoly(s.at, D.poly) || dist(s.at, [1.108, 2.917]) < 0.15).map((s) => ({ line: l.name, name: s.name, at: s.at, gate: s.gate, built: s.built })));
const placeRows = [];
for (const b of blocks) { const c = [b.r[0][0] + b.r[0][2] / 2, b.r[0][1] + b.r[0][3] / 2]; const inB = E.filter((e) => usable(e) && b.r.some((r) => inRect(e.mid, r))); placeRows.push({ kind: 'block', name: b.id + ' ' + b.name, at: c, reached: b.tier === 'S' ? reach(c, 0.3).ok : inB.length > 0, by: b.tier === 'S' ? reach(c, 0.3).street : inB.length + ' open pieces inside' }); }
for (const [n, , , where] of NAMES) { if (!where.startsWith(ID)) continue; const onStreet = E.find((e) => e.name === n) || added.find((a) => a.name === n); const pl = T.places.find((q) => q[0].startsWith(n)); const parts = n.split(' and '); placeRows.push({ kind: 'name', name: n, at: onStreet ? (onStreet.mid || onStreet.pts[0]) : pl ? [pl[1], pl[2]] : null, reached: !!onStreet || (!!pl && reach([pl[1], pl[2]], 0.08).ok), by: onStreet ? 'a street carries the name (' + (onStreet.source === 'invented' ? 'invented lane' : 'baked: ' + onStreet.real) + ')' : pl ? 'a place on ' + reach([pl[1], pl[2]], 0.08).street : 'NOT PLACED' }); }
for (const [n, x, y, t] of LANDMARKS) if (inPoly([x, y], D.poly)) { const r = reach([x, y], t === 'hero' ? 0.35 : 0.45); placeRows.push({ kind: 'landmark', name: n, at: [x, y], reached: r.ok, by: r.street + ' at ' + r.distM + ' m' }); }
for (const [n, x, y] of T.gates) { const r = reach([x, y], 0.08); placeRows.push({ kind: 'gate', name: n, at: [x, y], reached: r.ok, by: r.street + ' at ' + r.distM + ' m' }); }
for (const m of metro) { const r = reach(m.at, 0.25); placeRows.push({ kind: 'metro gate', name: m.name + ' (' + m.line + ')' + (m.built ? ', built station' : ''), at: m.at, reached: r.ok, by: r.street + ' at ' + r.distM + ' m' }); }
for (const [n, x, y] of T.places) { const r = reach([x, y], 0.08); placeRows.push({ kind: 'place', name: n, at: [x, y], reached: r.ok, by: r.street + ' at ' + r.distM + ' m' }); }
const misses = placeRows.filter((p) => !p.reached);
const conflicts = [];
{ const cc = E.filter((e) => e.name === 'Chandni Chowk'); conflicts.push({ what: 'Chandni Chowk', bake: `tertiary, ${r3(cc.reduce((a, e) => a + e.km, 0))} km of one-way carriageway (two lines), open to all traffic`, design: 'a walking street from 9 am to 9 pm (feet and cycle rickshaws), any vehicle before 9 am', needs: 'a timed access rule on these edges. No geometry change' });
  const narrow = streetList.filter((s) => s.name && s.nameKind === 'invented' && s.widthM < 2.5 && /bazaar|katra/.test(s.pattern)); for (const s of narrow) conflicts.push({ what: s.name + ' (baked as ' + s.realName + ')', bake: `${s.cls}, ${s.widthM} m wide (a class default: the map data has no width)`, design: s.pattern === 'katra lane' ? 'a lane of 2.5 to 4 m into a court 12 to 25 m across' : 'a market lane of 2.5 to 3 m, shoulder to shoulder', needs: 'a width patch from a street photo (and a court footprint for a katra). Until then the lane is built at the baked width' });
  const nameCount = new Set(E.filter((e) => e.real && !e.name && usable(e)).map((e) => e.real)).size; conflicts.push({ what: 'Lane names', bake: `${nameCount} real lane and mohalla names on open streets of this district`, design: 'everyday places take invented names (naming rule). Only the names of the signed list are shown; the other lanes carry no name in the game', needs: 'the bake must not print real lane names on signs or the minimap. Nothing to change in geometry' });
  const ow = E.filter((e) => usable(e) && e.oneway && !MAINC.has(e.cls) && e.cls !== 'tertiary'); if (ow.length) conflicts.push({ what: 'One-way lanes', bake: `${ow.length} lane pieces (${r3(ow.reduce((a, e) => a + e.km, 0))} km) are one-way in the map data`, design: 'kept as baked', needs: 'nothing' });
  const svc = E.filter((e) => e.cls === 'service' && e.status === 'open'); conflicts.push({ what: 'Service ways in walkable blocks', bake: `${svc.length} pieces (${r3(svc.reduce((a, e) => a + e.km, 0))} km) are service ways 3.5 m wide by class default`, design: 'treated as galis: on foot and two-wheelers', needs: 'nothing, unless a photo shows a wider yard' });
  for (const a of added) conflicts.push({ what: a.name + ' (' + a.id + ')', bake: 'not in the bake: buildings stand where the lane and its court go', design: a.pattern + ', ' + a.widthM + ' m, with a court', needs: 'an add patch (MAP_REPAIR.md "Add patches"): the lane, the court, and the footprints it cuts through' });
  { const rm = routes.find((r) => r.id === 'm01-main'), rg = routes.find((r) => r.id === 'm01-gali'); if (rm && rg && rm.lengthKm) conflicts.push({ what: 'M01: the main road against the gali', bake: `${rm.lengthKm} km by Netaji Subhash Marg and Asaf Ali Road from the Sitara Bazaar stand to the district line, against ${rg.lengthKm} km by the gali. The first way across the median is at the Chowk crossing, so the auto first drives north`, design: '3.2 km by the main road against 2.3 km by the gali, hail to station', needs: 'a U-turn gap in the median at the Jama Masjid Road mouth (ROAD_RULES.md section 11: a gap every 400 to 800 m) as an add patch, if the main road should cost only 0.9 km more. Without it the gali wins by more than the design says. Step 3 measures the drive times' }); }
  if (roof) for (const x of roof.crossings.filter((q) => q.widthM > 4.6)) conflicts.push({ what: 'Roof route over ' + x.street, bake: `a street ${x.widthM} m wide with nothing over it`, design: 'the roof route crosses here', needs: 'an arch or gateway over the street as an add patch (a structure, not a road)' }); }
const checks = { bakedPiecesInTheDistrict: E.length, km: { all: sumKm(() => true), open: sumKm((e) => e.status === 'open'), drive: sumKm((e) => e.status === 'drive'), backdrop: sumKm((e) => e.status === 'backdrop'), set: sumKm((e) => e.status === 'set'), invented: r3(added.reduce((a, q) => a + q.lengthKm, 0)) }, kmByPattern: Object.fromEntries([...new Set(E.map((e) => e.pattern))].map((p) => [p, sumKm((e) => e.pattern === p && usable(e))])),
  placesListed: placeRows.length, placesNotReached: misses.map((m) => m.kind + ': ' + m.name), oneNetwork: components().size.size === 1, linkLanesOpened: linksOpened, piecesTurnedToBackdropBecauseNoOpenLaneReachesThem: { parts: islandsLeft.length, km: islandKm }, stubsCutBack: stubsCut, sideClosures: closures.length, streetEnds: { haveliDoorOrCourt: ends.haveliDoor.length, runOnOrMeetAForecourt: ends.onward.length, endInNothing: ends.nothing.length }, blocksWithTooFewWaysIn: waysIn.filter((w) => !w.ok).map((w) => w.block), addedJoinOnAMainRoad: added.filter((a) => a.joins && a.joins.onMainRoad).length, addedNotJoined: added.filter((a) => !a.joins).length, interchangeFootprintsInTheDistrict: 0, roofRouteKm: roof ? roof.lengthKm : null, roofWidestGapM: roof ? roof.widest : null, edgeStretchesInTheDistrict: 0 };
const out = { _doc: `District streets of ${T.name} (P2-186 step 2, batch 2a). Game km from India Gate, x east, y north. The district lies inside the built pilot, so the baked graph (data/pilot_centre/graph_repaired.json) is the base and is not changed: streets lists what the design makes of each baked piece, grouped by street (bakedEdges are the edge ids of the bake). added is what the design needs on top (invented, with a reason): an add patch for the bake. status: open (walkable block or a named street of the design), drive (drive-through main road or street), backdrop (exists, closed at its mouth), set (mission set). nameKind: real (kept), invented (the signed list), or no game name. Made by tools/roads_district.mjs.`, made: new Date().toISOString().slice(0, 10), district: ID, name: T.name,
  accessByPattern: ACCESS, streets: streetList, added, closures, streetEnds: ends, waysIn, routes: routes.map(({ pts, ...r }) => ({ ...r, pts: pts.filter((_, i) => i % 3 === 0).map((p) => p.map(r3)) })), roof, zones: zones.map((z) => ({ id: z.id, block: z.block, type: z.type, name: z.name, rings: zoneRing(z) })), belts, gates: T.gates.map(([n, x, y, k]) => ({ name: n, at: [x, y], what: k })), metroGates: metro, places: placeRows, conflictsWithTheBake: conflicts, checks };
fs.writeFileSync(path.join(outDir, ID + '.json'), JSON.stringify(out));
console.log(ID, T.name, '| baked pieces', E.length, JSON.stringify(checks.km)); console.log('by pattern (open and drive, km):', JSON.stringify(checks.kmByPattern));
console.log('places listed', placeRows.length, '| not reached:', misses.length ? misses.map((m) => m.kind + ' ' + m.name + ' (' + m.by + ')').join('; ') : 'none');
console.log('one network:', checks.oneNetwork, '| link lanes opened', linksOpened, '| parts with no open lane to them, now backdrop:', islandsLeft.length, islandKm + ' km', '| stubs cut', stubsCut, '| side closures', closures.length, '| ends: haveli door or court', ends.haveliDoor.length, 'run on', ends.onward.length, 'IN NOTHING', ends.nothing.length, ends.nothing.map((q) => q.at.join(',')).slice(0, 8).join(' ; '));
for (const w of waysIn) console.log('  ways in', w.block, 'vehicle', w.vehicle, 'foot', w.foot, w.ok ? '' : 'TOO FEW');
for (const r of routes) console.log('  route', r.id, r.lengthKm == null ? 'NOT FOUND' : r.lengthKm + ' km', '| design:', r.design, '|', r.streets.slice(0, 9).join(' > '));
if (roof) console.log('  roof route', roof.lengthKm, 'km, crossings:', roof.crossings.map((x) => `${x.street} ${x.widthM} m`).join('; '));
for (const a of added) console.log('  added', a.id, a.name, a.lengthKm, 'km, joins', a.joins ? a.joins.street + ' (' + a.joins.how + ')' : 'NOT JOINED');
console.log('conflicts with the bake:', conflicts.length);

// ---------------------------------------------------------------- 7. the drawings
const ZCOL = [[/fort|heritage/, '#e9c9b0'], [/bazaar/, '#f3d9a4'], [/lanes/, '#e8dcc6'], [/midrise|colonial|presses/, '#d5dde8'], [/institutional/, '#d8e3d0'], [/station/, '#d6d1cc'], [/river|memorial/, '#cfe3c8']];
const zcol = (t) => (ZCOL.find(([re]) => re.test(t)) || [0, '#eee'])[1];
const STY = { 'main road': ['#e8843c', 7], street: ['#f2cf55', 5], 'walking street': ['#c7772f', 6], 'bazaar street': ['#d99a3a', 4.6], lane: ['#ffffff', 3], gali: ['#ffffff', 1.7], 'bazaar lane': ['#d99a3a', 2.6], kucha: ['#ffffff', 2], 'katra lane': ['#d99a3a', 2.2], 'stall walk': ['#d99a3a', 3] };
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
function draw(c, k, full) { // k: line width factor. full: labels and furniture of the main sheet
  c.clipStart('clip' + Math.round(c.v[0] * 1000) + '_' + Math.round(c.v[1] * 1000));
  for (const z of zones.filter((q) => !q.block).concat(zones.filter((q) => q.block))) for (const ring of zoneRing(z)) c.poly(ring, { fill: zcol(z.type), opacity: z.block ? 1 : 0.75, stroke: z.block ? '#b08a5a' : 'none', strokeWidth: 0.8 * k, strokeDasharray: z.block ? `${4 * k} ${3 * k}` : '' });
  for (const b of belts) if (b.widthM && b.line.length > 2) { let run = [b.line[0]]; const flush = () => { if (run.length > 1) c.line(run, { stroke: '#7a5cc4', strokeWidth: (b.widthM / 1000) * c.s, opacity: 0.13, strokeLinecap: 'butt', strokeLinejoin: 'round' }); }; for (let i = 1; i < b.line.length; i++) { if (dist(b.line[i], b.line[i - 1]) > 0.04) { flush(); run = []; } run.push(b.line[i]); } flush(); }
  for (const d of T.districtBelts) if (c.inView(d.at)) c.circle(d.at, (d.widthM / 2000) * c.s, { fill: '#7a5cc4', opacity: 0.16 });
  for (const o of base.open) for (const ring of o.rings) if (c.anyIn(ring)) c.poly(ring, { fill: '#cfe3bd', opacity: 0.8 });
  for (const w of base.water) for (const ring of w.rings) if (c.anyIn(ring)) c.poly(ring, { fill: '#a9cdea' });
  for (const r of base.rail) if (c.anyIn(r.p)) { c.line(r.p, { stroke: '#444', strokeWidth: 1.6 * k }); c.line(r.p, { stroke: '#fff', strokeWidth: 0.7 * k, strokeDasharray: `${5 * k} ${5 * k}` }); }
  for (const r of base.minor.concat(base.roads)) if (c.anyIn(r.p, 0.05) && !inPoly(r.p[Math.floor(r.p.length / 2)], D.poly)) c.line(r.p, { stroke: r.c === 'secondary' || r.c === 'primary' || r.c === 'trunk' ? '#e9b98f' : r.c === 'tertiary' ? '#eedfa0' : '#d6cfc0', strokeWidth: (r.c === 'secondary' || r.c === 'primary' || r.c === 'trunk' ? 5 : r.c === 'tertiary' ? 3.5 : 1.2) * k, strokeLinecap: 'round', strokeLinejoin: 'round' });
  const vis = E.filter((e) => c.anyIn(e.p, 0.05));
  for (const e of vis) if (e.status === 'backdrop' || e.status === 'set') c.line(e.p, { stroke: e.status === 'set' ? '#b9a2c9' : '#c9c2b4', strokeWidth: Math.max(0.8, STY[e.pattern][1] * 0.55) * k, strokeLinecap: 'round', strokeLinejoin: 'round' });
  for (const pass of [0, 1]) for (const e of vis) { if (!usable(e)) continue; const [col, w] = STY[e.pattern]; c.line(e.p, pass ? { stroke: col, strokeWidth: w * k, strokeLinecap: 'round', strokeLinejoin: 'round' } : { stroke: e.lvl > 0 ? '#111' : '#8c8672', strokeWidth: (w + (e.lvl > 0 ? 2.6 : 1.3)) * k, strokeLinecap: 'round', strokeLinejoin: 'round' }); }
  for (const a of added) { c.line(a.pts, { stroke: INSP, strokeWidth: 2.4 * k, strokeDasharray: `${5 * k} ${3 * k}` }); if (a.court) c.rectKm(a.court[0], a.court[1], a.court[2], a.court[3], { fill: '#f6e3ee', stroke: INSP, strokeWidth: 1.2 * k, strokeDasharray: `${3 * k} ${2 * k}` }); }
  for (const cl of closures) if (c.inView(cl.at)) c.circle(cl.at, 1.5 * k, { fill: '#c0392b' });
  for (const q of ends.haveliDoor) if (c.inView(q.at)) c.circle(q.at, 1.3 * k, { fill: '#fff', stroke: '#6b5b45', strokeWidth: 0.7 * k });
  for (const r of routes) if (r.mode === 'foot' && r.pts.length) c.line(r.pts, { stroke: '#1f8a4c', strokeWidth: 2.2 * k, strokeDasharray: `${1.5 * k} ${4 * k}`, strokeLinecap: 'round' });
  { const r = routes.find((q) => q.id === 'm01-gali'); if (r && r.pts.length) c.line(r.pts, { stroke: '#d97706', strokeWidth: 1.8 * k, strokeDasharray: `${7 * k} ${4 * k}`, opacity: 0.9 }); }
  if (roof) { c.line(roof.pts, { stroke: '#111', strokeWidth: 4.6 * k, strokeLinejoin: 'round' }); c.line(roof.pts, { stroke: '#ff7a1a', strokeWidth: 2.8 * k, strokeDasharray: `${6 * k} ${3 * k}`, strokeLinejoin: 'round' }); for (const x of roof.crossings) c.circle(x.at, 3 * k, { fill: x.widthM > 4.6 ? '#111' : '#fff', stroke: '#ff7a1a', strokeWidth: 1.4 * k }); for (const [x, y] of roof.access) c.rectKm(x - 0.004 * (1100 / c.s), y - 0.004 * (1100 / c.s), 0.008 * (1100 / c.s), 0.008 * (1100 / c.s), { fill: '#ff7a1a', stroke: '#111', strokeWidth: 0.8 * k }); }
  for (const m of metro) if (c.inView(m.at)) { c.circle(m.at, 6 * k, { fill: '#fff', stroke: '#111', strokeWidth: 2 * k }); c.text(m.at, 'M', { size: 8 * k, weight: 700, anchor: 'middle', dy: 2.8 * k, halo: false }); }
  for (const [n, x, y] of T.gates) if (c.inView([x, y])) c.rectKm(x - 0.006 * (1100 / c.s), y - 0.006 * (1100 / c.s), 0.012 * (1100 / c.s), 0.012 * (1100 / c.s), { fill: '#7a1f1f', stroke: '#fff', strokeWidth: 0.8 * k });
  c.poly(D.poly, { fill: 'none', stroke: '#b5651d', strokeWidth: 2.2 * k, strokeDasharray: `${10 * k} ${6 * k}`, opacity: 0.8 });
  c.clipEnd();
  // labels: named streets along their longest piece, real plain, invented magenta italic
  const fs0 = full ? 20 : 13;
  const byName = new Map(); for (const e of vis) if (e.name && usable(e) && c.inView(e.mid)) { if (!byName.has(e.name)) byName.set(e.name, []); byName.get(e.name).push(e); }
  for (const [n, x, y] of LANDMARKS) if (c.inView([x, y])) { c.circle([x, y], 4 * k, { fill: '#111' }); c.label([x, y], n, { size: fs0 + 3, weight: 700, must: true }); }
  for (const m of metro) if (c.inView(m.at)) c.label(m.at, m.name + (m.built ? ' Metro (built)' : ' Metro gate'), { size: fs0 - 2, fill: /Kagazi/.test(m.name) ? INSP : REAL, italic: /Kagazi/.test(m.name), gap: 10 * k });
  for (const [n, list] of [...byName].sort((a, b) => (b[1][0].nameKind === 'invented') - (a[1][0].nameKind === 'invented'))) { const inv = list[0].nameKind === 'invented'; const w = n.length * fs0 * 0.56; list.sort((a, b) => b.km - a.km); let done = false;
    for (const e of list.slice(0, 8)) { const i = Math.floor(e.p.length / 2), a = e.p[Math.max(0, i - 1)], b = e.p[Math.min(e.p.length - 1, i)]; let rot = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; if (rot > 90) rot -= 180; if (rot < -90) rot += 180; const X = c.X(e.mid[0]), Y = c.Y(e.mid[1]); const hw = (Math.abs(Math.cos((rot * Math.PI) / 180)) * w) / 2 + 6, hh = (Math.abs(Math.sin((rot * Math.PI) / 180)) * w) / 2 + fs0; const box = [X - hw, Y - hh, X + hw, Y + hh]; if (!c.free(box)) continue; c.boxes.push(box); c.textPx(X, Y - 5 * k, n, { size: inv ? fs0 : fs0 - 1, weight: 600, fill: inv ? INSP : REAL, italic: inv, anchor: 'middle', rot }); done = true; break; }
    if (!done && inv) { const e = list[0]; c.textPx(c.X(e.mid[0]), c.Y(e.mid[1]) - 5 * k, n, { size: fs0, weight: 600, fill: INSP, italic: true, anchor: 'middle' }); } }
  for (const a of added) c.label(a.court ? [a.court[0] + a.court[2] / 2, a.court[1]] : a.pts[a.pts.length - 1], a.name, { size: fs0 - 1, fill: INSP, italic: true, weight: 600, must: true });
  for (const [n, x, y] of T.gates) if (c.inView([x, y])) c.label([x, y], n, { size: fs0 - 3, weight: 600, fill: '#7a1f1f', gap: 9 * k });
  for (const [n, x, y, kind] of T.places) if (c.inView([x, y])) { c.circle([x, y], 2.4 * k, { fill: kind === 'invented' ? INSP : '#333' }); c.label([x, y], n, { size: fs0 - 3, fill: kind === 'invented' ? INSP : '#333', italic: kind === 'invented' }); }
  if (full) for (const b of blocks) { const r = b.r[0]; c.label([r[0] + 0.012, r[1] + r[3] - 0.03], b.id, { size: fs0 - 2, weight: 700, fill: '#8a5a22', gap: 0 }); }
  if (full) for (const z of T.zones) { if (!z.name) continue; const ring = z.poly; const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cy = ring.reduce((a, p) => a + p[1], 0) / ring.length; c.label([cx, cy], z.name, { size: fs0 - 3, fill: '#5d6470', gap: 0 }); }
}
// the sheet
{ const S = 1100; const c = new Canvas(T.view, S, { l: 14, t: 86, r: 14, b: 212 }); c.rectPx(c.pad.l, c.pad.t, c.mw, c.mh, { fill: '#f4efe4' });
  draw(c, S / 600, true);
  c.textPx(16, 40, `Road map, step 2: ${T.name} (district 1). Streets, lanes, zones, foot and roof routes`, { size: 32, weight: 700, halo: false });
  c.textPx(16, 70, `The district lies inside the built pilot: the baked streets are the base and are not changed. ${checks.km.open} km open, ${checks.km.drive} km drive-through, ${checks.km.backdrop} km backdrop lanes closed at ${closures.length} mouths, ${added.length} invented lanes with courts. Real names plain, invented names magenta italic. Draft ${ver}.`, { size: 17, fill: '#333', halo: false });
  const y0 = c.pad.t + c.mh + 26; const L = [['main road', 'Main road (all vehicles)'], ['street', 'Street (all vehicles)'], ['walking street', 'Chandni Chowk: walking street 9 am to 9 pm'], ['bazaar street', 'Bazaar street (autos, rickshaws, two-wheelers; cars at night)'], ['lane', 'Lane (auto, two-wheeler; no car)'], ['gali', 'Gali, kucha (on foot and two-wheeler)'], ['bazaar lane', 'Bazaar lane, katra (on foot)']];
  L.forEach(([p, t], i) => { const x = 20 + (i % 4) * 800, y = y0 + Math.floor(i / 4) * 30; c.rectPx(x, y - 6, 54, Math.max(3, STY[p][1] * 1.4), { fill: STY[p][0], stroke: '#8c8672', strokeWidth: 1 }); c.textPx(x + 64, y + 5, t, { size: 17, halo: false }); });
  const L2 = [['#c9c2b4', 'Backdrop lane (exists, closed at its mouth)'], ['#c0392b', 'Side closure: lane gate, chain, handcart (dot)'], [INSP, 'Invented lane and court (dashes)'], ['#1f8a4c', 'Foot circuit (green dots)'], ['#ff7a1a', 'Roof route, 12 to 18 m up. Ring: a gap to cross. Square: a stair'], ['#d97706', 'M01 gali shortcut for autos (long dashes)'], ['#7a5cc4', 'Blend belt between two zone types (100 m; 150 m to the next district)'], ['#7a1f1f', 'Gate (city, fort, mosque)']];
  L2.forEach(([col, t], i) => { const x = 20 + (i % 4) * 800, y = y0 + 66 + Math.floor(i / 4) * 30; c.rectPx(x, y - 8, 54, 10, { fill: col, opacity: col === '#7a5cc4' ? 0.35 : 1 }); c.textPx(x + 64, y + 5, t, { size: 17, halo: false }); });
  const zt = [...new Set(zones.map((z) => zcol(z.type)))]; const zn = { '#e9c9b0': 'Heritage precinct', '#f3d9a4': 'Old city bazaar', '#e8dcc6': 'Old city lanes', '#d5dde8': 'Mixed mid-rise, presses, colonial fronts', '#d8e3d0': 'Institutional', '#d6d1cc': 'Station edge', '#cfe3c8': 'Riverside and memorial lawns', '#eee': 'Other' };
  zt.forEach((col, i) => { const x = 20 + i * 440, y = y0 + 132; c.rectPx(x, y - 12, 40, 18, { fill: col, stroke: '#aaa', strokeWidth: 1 }); c.textPx(x + 50, y + 3, zn[col] || 'Zone', { size: 16, halo: false }); });
  c.textPx(20, y0 + 168, 'Zones: flat colour, dashed outline for a block. Map data: baked pilot graph from OpenStreetMap, © OpenStreetMap contributors (ODbL). North is up.', { size: 15, fill: '#444', halo: false });
  { const x1 = c.pad.l + c.mw - 30, yb = c.pad.t + c.mh - 30; c.rectPx(x1 - 0.5 * S, yb, 0.5 * S, 8, { fill: '#111' }); c.rectPx(x1 - 0.25 * S, yb + 1.5, 0.25 * S, 5, { fill: '#fff' }); c.textPx(x1 - 0.5 * S, yb - 8, '0', { size: 16 }); c.textPx(x1 - 0.25 * S, yb - 8, '250 m', { size: 16, anchor: 'middle' }); c.textPx(x1, yb - 8, '500 m', { size: 16, anchor: 'end' });
    c.textPx(c.pad.l + c.mw - 46, c.pad.t + 44, 'N', { size: 26, weight: 700, anchor: 'middle' }); c.add(`<path d="M ${c.pad.l + c.mw - 46} ${c.pad.t + 52} l -12 34 l 12 -8 l 12 8 z" fill="#111"/>`); }
  await save(c, 'roads_' + ID, 'roads_' + ID + '_v' + ver, { dir: imgDir, noSvg: true, width: c.W }); console.log('wrote districts/roads_' + ID + '.png', c.W + 'x' + c.H); }
// the insets: every junction that matters, 1,500 px per km (rule I5 asks for 600 or more)
{ const S = 1500, cols = 4, PW = 520, PH = 520, GAP = 16, HEAD = 70; const rows = Math.ceil(T.insets.length / cols); const W = cols * (PW + GAP) + GAP, H = HEAD + rows * (PH + 44 + GAP);
  const sharp = (await import('sharp')).default; const comps = [];
  for (let i = 0; i < T.insets.length; i++) { const [title, x, y, half] = T.insets[i]; const s = PW / (2 * half); const c = new Canvas([x - half, y - half, x + half, y + half], s, { l: 0, t: 34, r: 0, b: 0 }); c.rectPx(0, 34, PW, PH, { fill: '#f4efe4' }); draw(c, Math.max(1.1, s / 900), false); c.textPx(4, 22, `${i + 1}. ${title} (${Math.round(s)} px per km)`, { size: 15, weight: 700, halo: false });
    c.rectPx(PW - 16 - 0.1 * s, 34 + PH - 22, 0.1 * s, 5, { fill: '#111' }); c.textPx(PW - 16 - 0.05 * s, 34 + PH - 26, '100 m', { size: 12, anchor: 'middle' });
    comps.push({ input: await sharp(Buffer.from(c.svg())).png().toBuffer(), left: GAP + (i % cols) * (PW + GAP), top: HEAD + Math.floor(i / cols) * (PH + 44 + GAP) }); }
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fbf8f1"/><text x="${GAP}" y="32" font-family="${FONT}" font-size="25" font-weight="700" fill="#1d1d1b">${esc(T.name + ': the junctions that matter, close up. Same key as the district sheet. Draft ' + ver)}</text><text x="${GAP}" y="56" font-family="${FONT}" font-size="14" fill="#333">${esc('Red dot: a side closure. White dot: a dead end at a haveli door or a court. Black M: Metro gate. Dark red square: a gate. Magenta dashes: invented. Orange and black: the roof route.')}</text></svg>`;
  const png = path.join(imgDir, 'roads_' + ID + '_insets.png'); await sharp(Buffer.from(head)).composite(comps).png().toFile(png);
  const tag = 'roads_' + ID + '_insets_v' + ver; const rep = path.join(dataRoot, 'harness/reports/mapdesign'); await sharp(png).resize({ width: 1600 }).jpeg({ quality: 86 }).toFile(path.join(rep, tag + '.jpg')); fs.copyFileSync(path.join(rep, tag + '.jpg'), path.join(mapDir, 'history', tag + '.jpg')); console.log('wrote districts/roads_' + ID + '_insets.png', W + 'x' + H); }
