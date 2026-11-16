// P2-186 step 1: THE MAIN ROAD NETWORK of the whole map frame, in game space.
// Reads the frame OSM (roads_fetch_osm.mjs), carries it through the layout warp (roads_warp.mjs), keeps the main
// roads by the rules of roads/ROAD_RULES.md, re-draws what lies in blended (squeezed) ground, and writes
// roads/main_network.json. The built pilot is not touched: its baked roads are referenced, not copied.
// Run: node harness/design/map/tools/roads_main.mjs
import fs from 'node:fs';
import path from 'node:path';
import { mapDir } from './svg.mjs';
import { readLines, readAreas } from './roads_osm.mjs';
import { realToGame, gameToReal, scaleAt, groundKind, PILOT, inside, roadsDir } from './roads_warp.mjs';
import { MAP_EDGE, ROADS as SKETCH } from './design_geo.mjs';
import { EXITS, ARMS, airportPerimeterRoad } from './roads_edge_data.mjs';
// every place a road may end: an exit (a manned border at the edge) or a side arm closed at a junction (ROAD_RULES.md section 17)
const CLOSURES = EXITS.map((e) => [`${e.id} ${e.name}`, e.at[0], e.at[1], e.road, 'exit']).concat(ARMS.map((a) => [...a, 'arm']));
import { BLOCKS } from './design_play.mjs';

const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const frameDem = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/frame_dem.json'), 'utf8'));
const groundAt = (p) => { const c = Math.round((p[0] - frameDem.x0) / frameDem.step), r = Math.round((frameDem.y0 - p[1]) / frameDem.step); return c < 0 || r < 0 || c >= frameDem.w || r >= frameDem.h ? null : frameDem.v[r * frameDem.w + c]; };
const r3 = (v) => Math.round(v * 1000) / 1000;
const len = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
const inBox = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];

// ---------------------------------------------------------------- the rules as data
/** Road classes: OSM class to the game's class, its design speed, least curve radius (MAP_REPAIR.md connector table) and default lanes each way. */
export const CLASSES = {
  motorway: { kind: 'express', kmh: 80, minR: 230, lanes: 3 }, trunk: { kind: 'fast', kmh: 60, minR: 120, lanes: 3 }, primary: { kind: 'fast', kmh: 50, minR: 80, lanes: 3 },
  secondary: { kind: 'avenue', kmh: 40, minR: 50, lanes: 2 }, tertiary: { kind: 'street', kmh: 30, minR: 25, lanes: 1 }, residential: { kind: 'lane', kmh: 20, minR: 8, lanes: 1 },
};
const LINK_MIN_R = 18;
/** Corridors: the only roads kept in blended ground. re: OSM names. box: real km [x0, y0, x1, y1] the stretch must lie in. */
export const CORRIDORS = [
  { id: 'aurobindo', name: 'Aurobindo Marg', re: /Aurobindo Marg/, box: [-4.6, -10.3, -1.4, -2.3], note: 'Safdarjung\'s Tomb to Qutub Minar' },
  { id: 'anuvrat', name: 'Aurobindo Marg', re: /Anuvrat Marg|Kalka Das Marg/, box: [-5.0, -10.15, -3.6, -9.0], viaStreets: true, note: 'the last bend of the road at Qutub Minar, to where MG Road leaves west' },
  { id: 'ring_south', name: 'Ring Road', re: /^Mahatma Gandhi Marg$|Moti Bagh Flyover|Bikaji Cama Place Flyover|AIIMS Flyover|^Ring Road$/, box: [-6.95, -5.6, -1.72, -1.85], note: 'the south arc, AIIMS to Dhaula Kuan' },
  { id: 'barapullah', name: 'Barapullah elevated road', re: /Barapul|Baba Banda Singh Bahadur Setu/, box: [-2.4, -4.9, 2.62, -2.3], note: 'Sarai Kale Khan to INA, on stilts. Its new arm across the river is left out' },
  { id: 'lodhi_ramp', name: 'Bhishma Pitamah Marg', re: /Bhishma Pitamah Marg/, box: [-0.75, -5.2, 0.7, -2.2], note: 'Lodhi Road to the Ring Road at South Extension, past the one mid ramp of the Barapullah' },
  { id: 'ring_east', name: 'Ring Road', re: /^Mahatma Gandhi Marg$/, box: [-1.75, -5.45, -0.25, -4.6], note: 'AIIMS east to the South Extension junction, where it turns north (owner, 2026-11-16: no interchange arm ends as a stub)' },
  { id: 'nh48', name: 'NH-48', re: /Delhi-Gurugram Expressway|^NH ?48$|Mahipalpur Flyover/, box: [-14.8, -14.6, -6.0, -1.8], note: 'Dhaula Kuan to the toll plaza' },
  { id: 'sp_marg', name: 'Sardar Patel Marg', re: /Sardar Patel Marg/, box: [-6.5, -2.3, -3.5, -0.1], note: 'the eleven statues to Dhaula Kuan' },
  { id: 'ridge_road', name: 'Upper Ridge Road', re: /Vande Mataram Marg|^Upper Ridge Road$/, box: [-6.5, -2.0, -2.5, 4.0], note: 'the forest road over the crest' },
  { id: 'crescent', name: 'Mother Teresa Crescent', re: /Mother Teresa Crescent/, box: [-4.2, -1.2, -2.6, 1.6], note: 'the eleven statues to Talkatora' },
  { id: 'panchkuian', name: 'Panchkuian Road', re: /Panchkuian Road|^Link Road$/, box: [-3.3, 2.6, -1.9, 3.75], note: 'the pilot edge to the Hanuman statue' },
  { id: 'vikas', name: 'Vikas Marg', re: /^Vikas Marg$/, box: [2.4, 1.3, 5.4, 2.4], note: 'the bridge to Laxmi Nagar' },
  { id: 'niz_bridge', name: 'Nizamuddin bridge', re: /Delhi - Meerut Expressway|Nizamuddin Road Flyover|NH24 Bypass|DME Service Road/, box: [1.9, -2.0, 6.3, 0.95], note: 'Ring Road over the river and on to the Ghazipur naka (the east loop)' },
  { id: 'mother_dairy', name: 'Mother Dairy Road', re: /^Mother Dairy Road$|^Patparganj Road$/, box: [4.4, 0.2, 5.75, 1.95], note: 'Vikas Marg to NH-9: the east loop' },
  { id: 'geeta', name: 'Geeta Colony bridge', re: /Geeta Colony Road Flyover/, box: [1.6, 3.9, 4.0, 4.6], status: 'closed', note: 'closed by works (decision 7)' },
  { id: 'isbt_bridge', name: 'ISBT bridge', re: /^ISBT bridge$/, unnamed: /^trunk$/, box: [0.38, 6.38, 2.25, 6.72], status: 'closed', arm: 'ISBT bridge to Shastri Park', note: 'the bridge from the ISBT flyover to Shastri Park (batch 2b). Its ways carry no name in the map data, so they are taken by class inside this box. Shown whole to the map edge, closed at its mouth by repair works. Beyond the edge it runs on over the river into the backdrop' },
  { id: 'mathura', name: 'Mathura Road', re: /^Mathura Road$|Jangpura Road Flyover/, box: [0.9, -4.4, 2.7, -0.4], note: 'Nizamuddin south to the works barricade' },
  { id: 'ring_river', name: 'Ring Road', re: /^Mahatma Gandhi Marg$/, box: [1.9, -4.0, 3.4, -2.0], note: 'Sarai Kale Khan south to the flyover under repair' },
  { id: 'udaan_road', name: 'Udaan City road', re: /^Manhattan Drive$/, unnamed: /^tertiary$/, box: [-10.45, -7.26, -10.24, -6.88], note: 'the street of the hotel district, on to the junction under the Mehmaanpur flyover. Since the Mehmaanpur piece turns and Udaan City does not (2026-11-16), the 150 m of street between the two is squeezed ground, and only a corridor is kept there' },
  { id: 'hk_road', name: 'Hauz Khas road', re: /Hauz Khas Village Road|^Hauz Khas Road$|Chaudhary Dalip Singh Marg/, box: [-3.7, -7.1, -2.1, -6.1], minor: true, note: 'Aurobindo Marg to the village gate' },
];
/** Roads drawn by hand from the signed sketch (tools/design_geo.mjs), where no warped OSM line fits. source: invented = no real road; blended = a real road on a line of our own. */
const HAND = [
  { name: 'Airport road', kind: 'fast', cls: 'trunk', lanes: 3, sketch: 'Airport road', source: 'blended', why: 'The real approach is a knot of unnamed slip roads past Terminals 1 and 2. The game keeps one plain divided road from the Mehmaanpur flyover to Terminal 3, past Udaan City' },
  { name: 'Pushta Road', kind: 'avenue', cls: 'secondary', lanes: 1, sketch: 'Pushta Road', first: true, source: 'blended', why: 'The old bund road is broken up in the map data by the new elevated expressway (left out of the game). The game keeps the bund road as one plain road' },
  { name: 'MG Road', kind: 'fast', cls: 'trunk', lanes: 2, sketch: 'MG Road', source: 'blended', why: 'The real road runs 2 km south of Mehrauli (by Andheria Mor), outside the map edge once Mehrauli is placed. The game road leaves Mehrauli westward and stands for it' },
  { name: 'Mandir Marg link', kind: 'avenue', cls: 'secondary', lanes: 1, sketch: 'Mandir Marg link', source: 'invented', why: 'The real cross link (Shankar Road) meets the Ridge road 1.4 km further north. The design wants one cross link at the middle, beside the ruined theatre' },
  { name: 'Bistdari Road', kind: 'lane', cls: 'residential', lanes: 1, sketch: 'Bistdari Road', source: 'invented', freeEnd: true, why: 'The forest track to Malcha Mahal is not a road in the map data' },
  { name: 'Bhogal road', kind: 'street', cls: 'tertiary', lanes: 1, pts: [[2.85, -2.65], [2.82, -3.0], [2.6, -3.3], [2.2, -3.35], [1.95, -3.15], [1.83, -2.93]], source: 'blended', why: 'Real: Jathedar Harbans Singh Bhogal Marg and the low underpass below the railway. It joins the Ring Road at the bus terminal to Mathura Road, so the Ring Road has a way on' },
  { name: 'NH-48', kind: 'express', cls: 'motorway', lanes: 3, pts: [[-7.31, -6.69], [-7.52, -6.98], [-7.82, -7.32]], source: 'blended', why: 'The expressway runs on from Cyber City past IFFCO Chowk to the Gurugram toll plaza (exit X1)' },
  { name: 'MG Road', kind: 'fast', cls: 'trunk', lanes: 2, pts: [[-6.6, -6.75], [-6.9, -7.05], [-7.3, -7.22], [-7.52, -6.98]], endOnHand: 'NH-48', source: 'blended', why: 'MG Road meets NH-48 at IFFCO Chowk. The real junction is 2.5 km further out and is pulled in, like MG Road itself. Batch 2d: it ends on the hand-drawn NH-48 at the chowk (a T junction), not on the cut end of a service road 107 m away, which it used to cross the expressway to reach' },
  { name: 'ISBT bridge', kind: 'fast', cls: 'trunk', lanes: 4, pts: [[0.91, 6.614], [1.25, 6.641], [1.6, 6.663]], free: true, straight: true, source: 'blended', status: 'closed', level: 1, structure: { kind: 'bridge', heightM: 9, name: 'ISBT bridge over the Yamuna' }, why: 'The river span of the ISBT bridge to Shastri Park, from the end of its approach deck to the map edge on the river (batch 2b). In the map data it is two unnamed ways with no bridge tag. The game shows one closed deck, straight, on the real line. It is shut at its mouth by repair works and runs on over the river into the backdrop' },
  { name: 'Airport perimeter road', kind: 'street', cls: 'tertiary', lanes: 1, pts: airportPerimeterRoad(), free: true, source: 'invented', status: 'closed', why: 'Inside the airport wall, 90 m from it. Open only in M38 (set AR-S1). The airport is designed, with the real one as its reference' },
  // P2-215 (owner, 2026-11-16): roads across the south and the south-west, so that no ground inside the edge is out of reach (ROAD_RULES.md section 22).
  // Each is a real road in squeezed ground, on the line the warp gives its map data ways, eased. Ends are given to the metre: a junction that is there, or the point where the next one starts.
  { name: 'Outer Ring Road', kind: 'fast', cls: 'primary', lanes: 2, pts: [[-1.751, -5.145], [-1.9, -5.11], [-2.1, -5.06], [-2.3, -5.03], [-2.55, -4.93], [-2.85, -4.8], [-3.1, -4.69], [-3.25, -4.45], [-3.4, -4.17], [-3.56, -3.95], [-3.75, -3.77]], free: true, source: 'blended', why: 'Real: the Outer Ring Road from the IIT crossing on Aurobindo Marg past the Rose Garden, the institute wall and the university gate to Munirka. Owner, 2026-11-16: one or two real roads across the south. It starts at the junction where the station road leaves Aurobindo Marg (the real ring road runs on east past Hauz Khas station). Its own way on north-west of Munirka is Rao Tula Ram Marg' },
  { name: 'Nelson Mandela Marg', kind: 'fast', cls: 'primary', lanes: 2, pts: [[-3.75, -3.77], [-3.86, -3.98], [-4.05, -4.18], [-4.25, -4.33], [-4.43, -4.47], [-4.58, -4.6], [-4.75, -4.62], [-4.95, -4.47], [-5.1, -4.32], [-5.19, -4.1], [-5.23, -3.85], [-5.27, -3.7], [-5.357, -3.632]], free: true, source: 'blended', why: 'Real: Nelson Mandela Marg from Munirka through the ridge to the Vasant Kunj malls, then the Mehrauli Mahipalpur road past Rangpuri hill to the junction under the Mehmaanpur flyover on NH-48. One road in the game, under the first name. With the Outer Ring Road it joins Aurobindo Marg to NH-48 across the south' },
  { name: 'Rao Tula Ram Marg', kind: 'avenue', cls: 'secondary', lanes: 2, pts: [[-3.639, -2.69], [-3.7, -2.85], [-3.76, -3.1], [-3.78, -3.4], [-3.77, -3.62], [-3.75, -3.77]], free: true, source: 'blended', why: 'Real: Rao Tula Ram Marg from the junction under the Moti Bagh flyover on the Ring Road, between the flats of RK Puram and the houses of Vasant Vihar, to Munirka. The real road reaches the ring road 700 m further west and turns back along it: here it runs straight to the Munirka crossing. It gives the flyover the cross road it was built over' },
  { name: 'Shanti Path', kind: 'avenue', cls: 'secondary', lanes: 2, pts: [[-3.612, -2.681], [-3.52, -2.56], [-3.4, -2.42], [-3.31, -2.25], [-3.28, -2.0], [-3.28, -1.75], [-3.265, -1.6], [-3.21, -1.51], [-3.12, -1.49], [-3.0, -1.53]], free: true, source: 'blended', why: 'Real: Shanti Path, the avenue of the embassies, from the Moti Bagh junction north through Chanakyapuri: lawns, flags and compound walls on both sides, Nehru Park on the east. It passes under the ring railway. At its north end it bends east in one long curve (the real Panchsheel Marg corner) and hands over to Kemal Ataturk Marg on the straight. Owner, 2026-11-16: the roads south-west of Lutyens run on to a junction' },
  { name: 'Mustafa Kemal Ataturk Marg', kind: 'avenue', cls: 'secondary', lanes: 2, pts: [[-3.0, -1.53], [-2.8, -1.66], [-2.55, -1.79], [-2.25, -1.84]], free: true, source: 'blended', why: 'Real: Kemal Ataturk Marg from the bend of Shanti Path east along the north wall of the Race Course, behind the house on Lok Kalyan Marg and the club, to the stub that step 1 left at Safdarjung Road. The stub now runs on to a junction' },
];
/** Named roads that are never kept (the airport block is Terminal 3 only). */
/** Places where a road may end without a junction: a terminal forecourt (its lanes and car park close the loop at street level in step 2). Game km. */
const TERMINI = [{ name: 'Terminal 3 forecourt', at: [-7.25, -3.42], r: 0.4 }];
// A road may also end at a walkable block: the block's own streets take it on (step 2). Hero strips and mission sets do not count.
const BLOCK_TILES = JSON.parse(fs.readFileSync(path.join(mapDir, 'block_sheet.json'), 'utf8')).blocks.filter((b) => /^[A-Z]{2}-\d+$/.test(b.id)).flatMap((b) => b.tiles.map((t) => t.split('_').map(Number)));
const atBlock = (p) => BLOCK_TILES.some(([tx, tz]) => { const x0 = tx * 0.25, y1 = -tz * 0.25, y0 = y1 - 0.25; const dx = Math.max(x0 - p[0], 0, p[0] - x0 - 0.25), dy = Math.max(y0 - p[1], 0, p[1] - y1); return Math.hypot(dx, dy) < 0.15; });
const atTerminus = (p) => TERMINI.some((t) => Math.hypot(t.at[0] - p[0], t.at[1] - p[1]) < t.r) || atBlock(p);
const DROP_NAMES = /Terminal 2|^T2 |Terminal 1/;
/** Real ground where no road is kept, though it is true scale (real km boxes). */
export const EXCLUDE = [
  { box: [1.95, 5.95, 4.7, 7.4], why: 'the east bank north of the Loha Pul is backdrop (gap G19); the bridge road is closed past its east landing' },
  { box: [-2.0, 6.28, -0.3, 7.4], why: 'Civil Lines is backdrop (gap G18); only the Ring Road runs on to its closure' },
  { box: [-1.56, -4.93, -1.27, -4.8], links: true, why: 'the U-turn underpass on the Ring Road east of AIIMS: a 170 m facility in squeezed ground, where its slips crossed the carriageway at one level (rule I4). Dropped' },
  { box: [-2.45, -6.2, -2.0, -5.3], links: true, why: 'the service slips on Aurobindo Marg between AIIMS and the IIT crossing (Yusuf Sarai, Green Park): 1 km of real road is 170 m here, and they read as a stubby fork under the AIIMS loops' },
  { box: [-2.42, -6.62, -2.2, -6.2], links: true, why: 'the slips of the IIT crossing: the Outer Ring Road is not in the map, so the crossing is a plain stretch of Aurobindo Marg (rule I6)' },
  { box: [-0.365, -5.12, -0.15, -4.975], links: true, why: 'the slips east of the South Extension junction: the Ring Road arm east of it is closed, so nothing runs on past the junction (rule I6)' },  // owner, 2026-11-16 (the three flyovers that do not fit at true scale are simplified; ROAD_RULES.md section 16 "If it does not fit")
  { box: [-4.25, -4.91, -3.53, -4.73], cls: /^(tertiary|secondary|.*_link)$/, why: 'Bhikaji Cama Place: the deck is removed and the Ring Road runs flat. The service roads, the slips and the stub of Africa Avenue under it go with it (the road it crossed is not in the map)' },
  { box: [-1.96, -4.21, -1.6, -3.26], cls: /^(tertiary|.*_link)$/, why: 'the Aurobindo Marg flyover north of INA: a plain bridge over the ring railway, 250 m long, with no slips and no service roads' },
  { way: '754391959', why: 'the two south ramps of Dhaula Kuan on NH-48: they reach into the hardest squeeze of the map. The cloverleaf itself is whole' }, { way: '754391966', why: 'the second of the two south ramps of Dhaula Kuan' },
  { way: '615472617', why: 'the river span of the ISBT bridge in the map data (one of two unnamed ways with no bridge tag): replaced by the hand-drawn closed deck "ISBT bridge" (batch 2b)' }, { way: '605840544', why: 'the other carriageway of the same span' },
  // found by the twin carriageway job, 2026-11-16
  { way: '1283524751', why: 'a two-lane connector on the Nizamuddin bridge that the map data draws across the NH-9 carriageway at one level with no junction. It doubles the expressway carriageway beside it. Dropped (rule I4)' },
];
/** Structures the owner has simplified (2026-11-16): the named ways lose their bridge tags and run at ground level. A plain bridge is then set by PLAIN_BRIDGES where one is wanted. */
const RETAG = [
  { re: /Bikaji Cama Place Flyover/, why: 'the deck is removed: a flat road' },
  { re: /Aurobindo Marg Flyover/, why: 'rebuilt as a plain bridge over the railway (PLAIN_BRIDGES)' },
  { re: /Mahipalpur Flyover/, why: 'owner, 2026-11-16 (step 2a decisions): the 1.65 km deck does not fit. Rebuilt as a plain 400 m flyover over the airport road junction, with its two slips (PLAIN_BRIDGES)' },
];
/** Plain bridges set in game space: the carriageways of a corridor are raised for lengthKm, centred where they cross the railway nearest to realNear. No slips. (ROAD_RULES.md section 7 "Structures in blended ground".) */
const PLAIN_BRIDGES = [
  { corridor: 'aurobindo', realNear: [-1.744, -3.642], lengthKm: 0.25, heightM: 7, name: 'Aurobindo Marg rail bridge', why: 'owner, 2026-11-16: the flyover north of INA is a plain bridge over the ring railway. Least length: 6.5 m clear over rail at 6% needs 108 m of ramp each side' },
  // over: 'point' centres the bridge on realNear itself (a road junction under it), not on a rail crossing
  { corridor: 'nh48', over: 'point', kind: 'flyover', realNear: [-10.297, -7.305], lengthKm: 0.4, heightM: 8, name: 'Mehmaanpur flyover', why: 'owner, 2026-11-16: a plain flyover, 400 m, over the airport road junction, with its two slips. 8 m over a road at 5% needs 160 m of ramp each side. The whole of it stands in the true-scale Mehmaanpur piece (interchange_footprints.json)' },
];

// ---------------------------------------------------------------- 1. read and carry through the warp
const HW = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
const minorRe = CORRIDORS.find((c) => c.minor).re;
const ways = readLines((t) => t.highway && (HW.test(t.highway) || ((t.highway === 'residential' || t.highway === 'unclassified') && minorRe.test(t.name || ''))) && t.access !== 'private' && t.access !== 'no');
console.log('OSM ways read:', ways.length);
for (const w of ways) if (RETAG.some((x) => x.re.test(w.tags.name || ''))) { w.tags = { ...w.tags }; delete w.tags.bridge; delete w.tags.layer; }
// A way is cut into true-scale and re-drawn runs at its own points. The deck of the Mehmaanpur flyover has points 350 m apart, so the cut fell 330 m inside the true-scale piece and half the flyover was re-drawn.
// Such a way gets a point every 25 m first, so it is cut where it really enters the piece (2026-11-16, batch 2b).
const DENSIFY = /Mahipalpur Flyover/;
for (const w of ways) if (DENSIFY.test(w.tags.name || '')) { const p = [w.p[0]], n = [w.n[0]]; for (let i = 1; i < w.p.length; i++) { const a = w.p[i - 1], b = w.p[i]; const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.025)); for (let k = 1; k < m; k++) { p.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]); n.push(`${w.id}:d${i}_${k}`); } p.push(b); n.push(w.n[i]); } w.p = p; w.n = n; }
const clsOf = (t) => t.highway.replace('_link', '');
const isLink = (t) => /_link$/.test(t.highway);

// split a polyline (with per-point payload) where it crosses a polygon; keep the runs inside (or outside)
function clip(run, poly, keepInside, tag) {
  const out = []; let cur = null; const ins = run.g.map((p) => inside(p, poly) === keepInside);
  const cut = (a, b) => { // the crossing point on segment a-b (game), by bisection on inside()
    let lo = 0, hi = 1; const ia = inside(a, poly); for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; const q = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]; if (inside(q, poly) === ia) lo = m; else hi = m; } const t = (lo + hi) / 2; return t; };
  for (let i = 0; i < run.g.length; i++) {
    if (ins[i]) {
      if (!cur) { cur = { g: [], n: [], cutStart: null }; if (i > 0) { const t = cut(run.g[i - 1], run.g[i]); const q = [run.g[i - 1][0] + (run.g[i][0] - run.g[i - 1][0]) * t, run.g[i - 1][1] + (run.g[i][1] - run.g[i - 1][1]) * t]; cur.g.push(q); cur.n.push(`${tag}:${run.id}:${i}a`); cur.cutStart = tag; cur.dirStart = run.g[i - 1]; } else if (run.cutStart) { cur.cutStart = run.cutStart; cur.dirStart = run.dirStart; } }
      cur.g.push(run.g[i]); cur.n.push(run.n[i]);
    } else if (cur) {
      const t = cut(run.g[i - 1], run.g[i]); const q = [run.g[i - 1][0] + (run.g[i][0] - run.g[i - 1][0]) * t, run.g[i - 1][1] + (run.g[i][1] - run.g[i - 1][1]) * t];
      cur.g.push(q); cur.n.push(`${tag}:${run.id}:${i}b`); cur.cutEnd = tag; cur.dirEnd = run.g[i]; out.push(cur); cur = null;
    }
  }
  if (cur) { if (run.cutEnd) { cur.cutEnd = run.cutEnd; cur.dirEnd = run.dirEnd; } out.push(cur); }
  return out.filter((c) => c.g.length >= 2).map((c) => ({ ...run, ...c }));
}

const rigidOf = (p) => groundKind(p) !== 'blended';
const matches = (c, w) => { const nm = w.tags.name || '', ref = w.tags.ref || ''; if (c.level0 && w.tags.bridge) return false; return (nm && c.re.test(nm)) || (ref && c.re.test(ref)) || (!nm && !ref && c.unnamed && c.unnamed.test(w.tags.highway)) ; };
// Gap bridging: a corridor is a real road under many names (each flyover has its own). Where the named pieces leave
// a gap, the shortest way through the unnamed or otherwise-named main roads between two of its loose ends is added.
const forced = new Map(); // kept for the corridor test below (whole ways are no longer forced)
{ const cand = ways.filter((w) => /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/.test(w.tags.highway));
  const adj = new Map(); const link = (a, b, k, i, d) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push([b, k, i, d]); };
  cand.forEach((w, k) => { for (let i = 0; i + 1 < w.n.length; i++) { const d = Math.hypot(w.p[i + 1][0] - w.p[i][0], w.p[i + 1][1] - w.p[i][1]); link(w.n[i], w.n[i + 1], k, i, d); link(w.n[i + 1], w.n[i], k, i, d); } });
  const posOf = new Map(); for (const w of cand) w.n.forEach((n, i) => posOf.set(n, w.p[i]));
  const corridorOf = cand.map((w) => { const c = CORRIDORS.find((o) => !o.minor && w.p.some((p) => inBox(p, o.box)) && matches(o, w)); return c ? c.id : null; });
  const extra = []; let segs = 0;
  for (const c of CORRIDORS) { if (c.minor) continue; const big = [c.box[0] - 0.4, c.box[1] - 0.4, c.box[2] + 0.4, c.box[3] + 0.4];
    const K = new Set(); cand.forEach((w, k) => { if (corridorOf[k] === c.id) K.add(k); });
    // nodes a bridge may land on: this corridor, any other corridor, or a main road in true-scale ground
    const land = new Map(); cand.forEach((w, k) => { if (K.has(k)) { for (const n of w.n) land.set(n, k); } else if (corridorOf[k]) { for (const n of w.n) if (!land.has(n)) land.set(n, -1); } else w.n.forEach((n, i) => { if (!land.has(n) && rigidOf(w.p[i])) land.set(n, -1); }); });
    const endUse = new Map(); for (const k of K) for (const n of cand[k].n) endUse.set(n, (endUse.get(n) || 0) + 1);
    for (const k of K) for (const end of [0, cand[k].n.length - 1]) { const n0 = cand[k].n[end]; const p0 = cand[k].p[end]; if (!inBox(p0, c.box) || endUse.get(n0) > 1 || rigidOf(p0)) continue;
      const dist = new Map([[n0, 0]]), prev = new Map(); const open = [[0, n0]]; let hit = null;
      while (open.length) { let bi = 0; for (let q = 1; q < open.length; q++) if (open[q][0] < open[bi][0]) bi = q; const [d, n] = open.splice(bi, 1)[0]; if (d > (dist.get(n) ?? 1e9) || d > 2.6) continue;
        if (n !== n0 && land.has(n) && land.get(n) !== k) { const pn = posOf.get(n); const straight = Math.hypot(pn[0] - p0[0], pn[1] - p0[1]); if (d <= straight * 1.75 + 0.08) { hit = n; break; } continue; }
        for (const [m, q, i, dd] of adj.get(n) || []) { if (K.has(q) || !inBox(posOf.get(m), big) || (!c.viaStreets && /^tertiary/.test(cand[q].tags.highway))) continue; const nd = d + dd; if (nd < (dist.get(m) ?? 1e9)) { dist.set(m, nd); prev.set(m, [n, q, i]); open.push([nd, m]); } } }
      if (!hit) continue;
      const by = new Map(); for (let n = hit; n !== n0;) { const [from, q, i] = prev.get(n); if (!by.has(q)) by.set(q, [i, i + 1]); else { const r = by.get(q); r[0] = Math.min(r[0], i); r[1] = Math.max(r[1], i + 1); } n = from; }
      for (const [q, [i0, i1]] of by) { const w = cand[q]; const key = w.id + ':' + i0 + ':' + i1; if (extra.some((x) => x.key === key)) continue; extra.push({ key, id: w.id + '~' + i0, tags: w.tags, n: w.n.slice(i0, i1 + 1), p: w.p.slice(i0, i1 + 1), bridgeFor: c.id }); segs++; } } }
  for (const x of extra) ways.push(x);
  console.log('gap bridging: stretches added to corridors', segs); }
let pieces = []; const droppedMajor = new Map();
for (const w of ways) {
  const g = w.p.map((p) => realToGame(p)); if (g.some((q) => !q)) continue;
  if (!g.some((q) => inside(q, MAP_EDGE))) continue;
  const rigid = w.p.map(rigidOf);
  // runs of the same ground kind (rigid or blended)
  let s = 0;
  for (let i = 1; i <= w.p.length; i++) {
    if (i < w.p.length && rigid[i] === rigid[s]) continue;
    const a = s === 0 ? 0 : s - 1; // a blended run starts at the last rigid node, so the two runs share it
    const from = rigid[s] ? s : a, to = rigid[s] ? i : Math.min(w.p.length, i + 1);
    if (to - from >= 2) {
      const run = { id: w.id, tags: w.tags, real: w.p.slice(from, to), g: g.slice(from, to), n: w.n.slice(from, to), rigid: rigid[s] };
      // the rule: true-scale ground keeps by class; blended ground keeps corridors only
      const cls = clsOf(w.tags); let corridor = null, keep = false;
      const name = [w.tags.name, w.tags.ref].filter(Boolean).join('|');
      const shutArm = CORRIDORS.some((c) => c.arm && matches(c, w) && run.real.some((p) => inBox(p, c.box))); // a shut bridge is drawn whole to the map edge, also where it crosses ground that keeps no road (the east bank)
      if (EXCLUDE.some((x) => (x.way ? String(w.id).split('~')[0] === x.way : !shutArm && (!x.links || isLink(w.tags)) && (!x.cls || x.cls.test(w.tags.highway)) && run.real.some((p) => inBox(p, x.box)))) || DROP_NAMES.test(w.tags.name || '')) { s = i; continue; }
      if (w.bridgeFor) { if (run.rigid) { s = i; continue; } corridor = CORRIDORS.find((c) => c.id === w.bridgeFor); run.forced = true; }
      else for (const c of CORRIDORS) { if (!run.real.some((p) => inBox(p, c.box))) continue; if (matches(c, w)) { corridor = c; break; } }
      if (corridor && !run.forced && !run.real.every((p) => inBox(p, corridor.box))) { // keep only the stretch inside the corridor box
        let a0 = -1, best = [0, 0]; for (let q = 0; q <= run.real.length; q++) { const ok = q < run.real.length && inBox(run.real[q], corridor.box); if (ok && a0 < 0) a0 = q; if (!ok && a0 >= 0) { if (q - a0 > best[1] - best[0]) best = [a0, q]; a0 = -1; } }
        if (best[1] - best[0] < 2) corridor = null; else { run.real = run.real.slice(best[0], best[1]); run.g = run.g.slice(best[0], best[1]); run.n = run.n.slice(best[0], best[1]); if (!run.rigid) run.boxCut = true; } }
      if (run.rigid) keep = HW.test(w.tags.highway) || !!corridor; else keep = !!corridor;
      // a slip road, or an unnamed one-way stretch under 250 m in ground at half scale or more (the map data draws many slips that way), is kept if it joins kept roads (below)
      if (!keep && !run.rigid && (isLink(w.tags) || (!w.tags.name && w.tags.oneway === 'yes' && HW.test(w.tags.highway) && len(w.p) < 0.25 && ((scaleAt(run.real[Math.floor(run.real.length / 2)]) || { min: 0 }).min >= 0.5)))) { run.maybeLink = true; keep = true; }
      if (keep) { run.corridor = corridor ? corridor.id : null; for (const a1 of clip(run, MAP_EDGE, true, 'edge')) for (const b1 of clip(a1, PILOT, false, 'pilot')) pieces.push(b1); }
      else if (/^(motorway|trunk|primary)$/.test(cls) && run.g.some((q) => inside(q, MAP_EDGE) && !inside(q, PILOT))) { const k = (name || '(no name)') + ' | ' + cls; droppedMajor.set(k, (droppedMajor.get(k) || 0) + len(run.g)); }
    }
    s = i;
  }
}
// links in blended ground: a chain of ramps is kept when it hangs on kept roads at two or more places (a ramp that
// leads to a dropped road is dropped with it); a single short ramp may hang on one
{ const nodes = new Set(); for (const p of pieces) if (!p.maybeLink) for (const n of p.n) nodes.add(n);
  const L = pieces.filter((p) => p.maybeLink); const par = L.map((_, i) => i); const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const at = new Map(); L.forEach((p, i) => { for (const n of [p.n[0], p.n[p.n.length - 1]]) { if (at.has(n)) par[find(i)] = find(at.get(n)); else at.set(n, i); } });
  const touch = new Map(), tot = new Map(); L.forEach((p, i) => { const r = find(i); if (!touch.has(r)) touch.set(r, new Set()); for (const n of p.n) if (nodes.has(n)) touch.get(r).add(n); tot.set(r, (tot.get(r) || 0) + len(p.g)); });
  L.forEach((p, i) => { const r = find(i); const t = touch.get(r).size; if (t >= 2 || (t === 1 && tot.get(r) < 0.25)) p.maybeLink = false; }); }
pieces = pieces.filter((p) => !p.maybeLink);
console.log('kept pieces before the graph:', pieces.length);

// ---------------------------------------------------------------- 2. the graph: split at shared nodes
const use = new Map(); for (const p of pieces) p.n.forEach((n, i) => { use.set(n, (use.get(n) || 0) + (i === 0 || i === p.n.length - 1 ? 1 : 2)); });
let edges = [];
for (const p of pieces) { let s = 0; for (let i = 1; i < p.n.length; i++) { if (i === p.n.length - 1 || use.get(p.n[i]) > 2) { edges.push({ ...p, g: p.g.slice(s, i + 1), n: p.n.slice(s, i + 1), real: undefined, cutStart: s === 0 ? p.cutStart : null, dirStart: s === 0 ? p.dirStart : null, cutEnd: i === p.n.length - 1 ? p.cutEnd : null, dirEnd: i === p.n.length - 1 ? p.dirEnd : null }); s = i; } } }
// drop short dangling stubs and tiny islands (what a cut-off cross street or a lost ramp leaves behind)
for (let round = 0; round < 6; round++) {
  const deg = new Map(); for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) deg.set(n, (deg.get(n) || 0) + 1);
  const before = edges.length;
  edges = edges.filter((e) => { if (e.corridor && CORRIDORS.find((c) => c.id === e.corridor).status === 'closed') return true; const a = deg.get(e.n[0]) === 1 && !e.cutStart, b = deg.get(e.n[e.n.length - 1]) === 1 && !e.cutEnd; const L = len(e.g); if (a && b) return L > 0.4; if ((a || b) && L < (isLink(e.tags) ? 0.5 : e.corridor ? 0.09 : 0.3)) return false; return true; });
  if (edges.length === before) break;
}
// connected parts: keep those that touch the pilot, or are longer than 1.5 km in all
{ const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) if (!par.has(n)) par.set(n, n);
  for (const e of edges) par.set(find(e.n[0]), find(e.n[e.n.length - 1]));
  const tot = new Map(), pil = new Set(); for (const e of edges) { const r = find(e.n[0]); tot.set(r, (tot.get(r) || 0) + len(e.g)); if (e.cutStart === 'pilot' || e.cutEnd === 'pilot') pil.add(r); }
  const main = [...tot].sort((a, b) => b[1] - a[1])[0][0];
  const islands = [...tot].filter(([r]) => r !== main);
  for (const e of edges) e.part = find(e.n[0]) === main ? 'main' : pil.has(find(e.n[0])) ? 'pilot-side' : 'island';
  const rigidPart = new Set(edges.filter((e) => e.rigid).map((e) => find(e.n[0]))); // a block's own streets wait for their hand-drawn road or for step 2
  const lost = edges.filter((e) => e.part === 'island' && tot.get(find(e.n[0])) < 1.5 && !rigidPart.has(find(e.n[0])) && !(e.corridor && CORRIDORS.find((c) => c.id === e.corridor).status === 'closed'));
  edges = edges.filter((e) => !lost.includes(e));
  console.log('graph edges:', edges.length, 'parts beside the main one:', islands.length, 'small islands dropped:', new Set(lost.map((e) => find(e.n[0]))).size);
}

// stitching: a part that ends within 80 m of the main part is joined to it by a short piece. This happens where a
// corridor crosses a dropped road (its two carriageways meet the cross street, not each other) and where a block's
// own streets meet a corridor that was cut just short of them.
{ for (let round = 0; round < 6; round++) {
    const par = new Map(); const find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) if (!par.has(n)) par.set(n, n);
    for (const e of edges) par.set(find(e.n[0]), find(e.n[e.n.length - 1]));
    const tot = new Map(); for (const e of edges) { const r = find(e.n[0]); tot.set(r, (tot.get(r) || 0) + len(e.g)); }
    const main = [...tot].sort((a, b) => b[1] - a[1])[0][0]; let best = null;
    for (const e of edges) { if (find(e.n[0]) === main) continue; for (const [pn, pp] of [[e.n[0], e.g[0]], [e.n[e.n.length - 1], e.g[e.g.length - 1]]]) for (const m of edges) { if (find(m.n[0]) !== main) continue; for (let i = 0; i < m.g.length; i++) { const d = Math.hypot(m.g[i][0] - pp[0], m.g[i][1] - pp[1]); if (d < (e.corridor && e.corridor === m.corridor ? 0.4 : 0.08) && (!best || d < best.d)) best = { d, e, pn, pp, m, i }; } } }
    if (!best) break;
    const { e, pn, pp, m, i } = best; let target = i === 0 ? m.n[0] : i === m.g.length - 1 ? m.n[m.n.length - 1] : null;
    if (!target) { // split the main edge at that vertex so the join is a real junction
      target = `stitch:${m.id}:${i}:${round}`; const second = { ...m, g: m.g.slice(i), n: [target].concat(m.n.slice(-1)), cutStart: null, dirStart: null }; m.g = m.g.slice(0, i + 1); m.n = [m.n[0], target]; m.cutEnd = null; m.dirEnd = null; edges.push(second); }
    else { m.n = [m.n[0], m.n[m.n.length - 1]]; }
    edges.push({ id: e.id, tags: e.tags, g: [pp, best.m.g[best.m.g.length - 1] && (i === 0 ? best.m.g[0] : i >= best.m.g.length ? best.m.g[best.m.g.length - 1] : best.m.g[i >= m.g.length ? m.g.length - 1 : i])], n: [pn, target], rigid: false, corridor: e.corridor, stitch: true, cutStart: null, cutEnd: null });
    console.log('stitched a part of', tot.get(find(e.n[0])).toFixed(1), 'km to the main network over', Math.round(best.d * 1000), 'm near', pp.map((v) => v.toFixed(2)).join(','));
  } }

// the same for a single loose end of a corridor: if another road passes within 80 m, the end is joined to it
{ const deg = new Map(); for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) deg.set(n, (deg.get(n) || 0) + 1); let n = 0;
  for (const e of edges.slice()) { if (!e.corridor || e.rigid || e.stitch) continue; for (const [pn, pp, cut] of [[e.n[0], e.g[0], e.cutStart], [e.n[e.n.length - 1], e.g[e.g.length - 1], e.cutEnd]]) { if (cut || deg.get(pn) !== 1 || CLOSURES.some((c) => Math.hypot(c[1] - pp[0], c[2] - pp[1]) < 0.6)) continue; let best = null; // an end at a listed closure is meant to end
      for (const m of edges) { if (m === e || m.stitch) continue; for (let i = 0; i < m.g.length; i++) { const d = Math.hypot(m.g[i][0] - pp[0], m.g[i][1] - pp[1]); if (d < 0.08 && d > 1e-6 && (!best || d < best.d)) best = { d, m, i }; } }
      if (!best) continue; const { m, i } = best; let target = i === 0 ? m.n[0] : i === m.g.length - 1 ? m.n[m.n.length - 1] : null; const q = m.g[i];
      if (!target) { target = `stitch:${m.id}:${i}:e${n}`; const second = { ...m, g: m.g.slice(i), n: [target].concat(m.n.slice(-1)), cutStart: null, dirStart: null }; m.g = m.g.slice(0, i + 1); m.n = [m.n[0], target]; m.cutEnd = null; m.dirEnd = null; edges.push(second); }
      edges.push({ id: e.id, tags: e.tags, g: [pp, q], n: [pn, target], rigid: false, corridor: e.corridor, stitch: true, cutStart: null, cutEnd: null }); deg.set(pn, 2); n++; } }
  console.log('loose corridor ends joined to a road within 80 m:', n); }

// a slip that was also taken into a corridor by gap bridging is one road, not two: keep the corridor's copy
{ const best = new Map(); for (const e of edges) { const k = [...e.n].sort().join(','); const b = best.get(k); if (!b || (e.corridor && !b.corridor)) best.set(k, e); } const n0 = edges.length; edges = edges.filter((e) => best.get([...e.n].sort().join(',')) === e); console.log('duplicate pieces removed:', n0 - edges.length); }
// rule I6 (owner, 2026-11-16): no road ends as a stub. A loose end is cut back to its last junction, again and again.
// Kept: an end at the pilot outline, an end at an exit, a closed corridor (a shut bridge is drawn whole), and an end that
// a hand-drawn road starts from.
{ const handEnds = HAND.flatMap((v) => (v.pts ? (v.free ? [] : [v.pts[0], v.pts[v.pts.length - 1]]) : SKETCH.filter((r) => r.n === v.sketch).flatMap((r) => [r.p[0], r.p[r.p.length - 1]])));
  const keepEnd = (p, cut) => cut === 'pilot' || (cut === 'edge' && EXITS.some((x) => Math.hypot(x.at[0] - p[0], x.at[1] - p[1]) < 0.6)) || handEnds.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 0.12) || atTerminus(p);
  let removed = 0, km = 0;
  for (let round = 0; round < 60; round++) { const deg = new Map(); for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) deg.set(n, (deg.get(n) || 0) + 1);
    const before = edges.length;
    edges = edges.filter((e) => { if (e.corridor && CORRIDORS.find((c) => c.id === e.corridor).status === 'closed') return true; const a = deg.get(e.n[0]) === 1 && !keepEnd(e.g[0], e.cutStart), b = deg.get(e.n[e.n.length - 1]) === 1 && !keepEnd(e.g[e.g.length - 1], e.cutEnd); if (a || b) { removed++; km += len(e.g); return false; } return true; });
    if (edges.length === before) break; }
  console.log('stubs cut back to their last junction:', removed, 'pieces,', km.toFixed(1), 'km'); }

// ---------------------------------------------------------------- 3. blending: re-draw what lies in squeezed ground
// Every blended edge is resampled at 20 m and smoothed until its curves meet the class radius. Rigid edges and every
// node they own stay where they are. Where a blended edge runs on from a rigid edge (or from the pilot), its first
// points are pulled onto the straight-on line of that edge, so the handover has no kink.
const nodePos = new Map(), nodeFixed = new Map(), inc = new Map();
for (const e of edges) { const a = e.n[0], b = e.n[e.n.length - 1]; nodePos.set(a, e.g[0]); nodePos.set(b, e.g[e.g.length - 1]); for (const n of [a, b]) if (e.rigid || /^(pilot|edge):/.test(n)) nodeFixed.set(n, true); }
function resample(g, step) { const L = len(g); const m = Math.max(1, Math.round(L / step)); const out = [g[0]]; let i = 1, acc = 0; for (let k = 1; k < m; k++) { const target = (L * k) / m; while (i < g.length) { const d = Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]); if (acc + d >= target) { const t = (target - acc) / d; out.push([g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t]); break; } acc += d; i++; } } out.push(g[g.length - 1]); return out; }
for (const e of edges) { e.minR = isLink(e.tags) ? LINK_MIN_R : CLASSES[clsOf(e.tags)].minR; if (!e.rigid && !e.stitch) { const m = e.g[Math.floor(e.g.length / 2)]; const sc = scaleAt(gameToReal(m) || m); e.scale = sc ? Math.max(0.15, Math.min(1, sc.min)) : 1;
  // ground that is not squeezed needs no re-drawing: the road keeps its real shape there (and two carriageways cannot drift across each other)
  if (!e.boxCut && e.g.every((p) => { const s1 = scaleAt(gameToReal(p) || p); return s1 && s1.min > 0.97 && s1.max < 1.03; })) { e.still = true; for (const n of [e.n[0], e.n[e.n.length - 1]]) nodeFixed.set(n, true); continue; }
  e.g = resample(e.g, 0.02);
  // the harder the ground is squeezed, the more of the road's small bends are ironed out (a bend squeezed along its length gets sharper). Ramps keep their loops.
  e.lam = isLink(e.tags) ? 0.02 : e.scale < 0.5 ? 0.5 : 0.05 + 0.6 * (1 - e.scale); } }
// ---------------------------------------------------------------- 3a. twin carriageways: ONE centre line per divided road
// (the tool job of step 2, 2026-11-16; ROAD_RULES.md section 7 "Two carriageways"). In squeezed ground the two
// carriageways of a divided road used to be re-drawn one by one, so the squeeze could pull them across each other.
// Now: (1) each point of a one-way carriageway finds the carriageway of the same road and level that runs the other
// way, on the warped line, before any smoothing; (2) the mid points make ONE centre line per divided stretch; (3) only
// the centre line is re-drawn (it is smoothed like any road, as a helper edge); (4) both carriageways, and any other
// line of the same road that runs beside them (a service road, the deck above), are set off the centre line by a
// fixed offset: half the real spacing, never less than the class spacing (lanes x lane width + median), tapering to
// the real spacing where the stretch meets true-scale ground and to nothing where the two carriageways merge;
// (5) a junction on a carriageway rides with it, and the side roads and ramps that meet there follow the junction.
const TWIN = { dmax: 0.07, taper: 0.08, minPts: 4, sideGap: 0.008 };
const lvlOf = (t) => (t.tunnel && t.tunnel !== 'no' ? Math.min(-1, parseInt(t.layer, 10) || -1) : t.bridge && t.bridge !== 'no' ? Math.max(1, parseInt(t.layer, 10) || 1) : 0);
const corrName = new Map(CORRIDORS.map((c) => [c.id, c.name])); const famOf = (e) => (e.corridor ? corrName.get(e.corridor) : '') || e.tags.name || e.tags.ref || ''; // one road, whatever corridor entry it came in by
const lanesOf = (t) => { const ow = t.oneway === 'yes' || t.junction === 'roundabout' || clsOf(t) === 'motorway'; const n = parseInt(t.lanes, 10); return Number.isFinite(n) && n > 0 && n < 9 ? (ow ? n : Math.max(1, Math.round(n / 2))) : isLink(t) ? 1 : CLASSES[clsOf(t)].lanes; };
/** Half the centre-to-centre spacing of the two carriageways of a class, km: (lanes x lane width + median) / 2. */
const halfSpacing = (t) => { const c = clsOf(t); const laneW = c === 'secondary' || c === 'tertiary' ? 3.3 : c === 'residential' ? 3.0 : 3.5; const median = c === 'motorway' || c === 'trunk' || c === 'primary' ? 3 : 1.5; return (lanesOf(t) * laneW + median) / 2000; };
const centreRuns = [], mergeNodes = new Set(), pinned = new Map(), noPin = new Set(), follows = []; const twinStats = { runs: 0, km: 0, masterPts: 0, slavePts: 0, besidePts: 0, conflicts: 0, looseEnds: 0, filled: 0, anchors: 0, held: 0 };
{ const movable = (e) => !e.rigid && !e.still && !e.stitch;
  const oneWay = (e) => e.tags.oneway === 'yes' || (clsOf(e.tags) === 'motorway' && e.tags.oneway !== 'no');
  const isCand = (e) => process.env.ROADS_TWIN !== '0' && !e.stitch && !isLink(e.tags) && e.tags.junction !== 'roundabout' && oneWay(e) && !!famOf(e);
  const cell = 0.1; const put = (m, key, v) => { if (!m.has(key)) m.set(key, []); m.get(key).push(v); };
  const grid = new Map();
  edges.forEach((e, k) => { if (!isCand(e)) return; for (let i = 0; i + 1 < e.g.length; i++) { const a = e.g[i], b = e.g[i + 1]; for (let x = Math.floor(Math.min(a[0], b[0]) / cell); x <= Math.floor(Math.max(a[0], b[0]) / cell); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / cell); y <= Math.floor(Math.max(a[1], b[1]) / cell); y++) put(grid, x + '_' + y, [k, i]); } });
  const tanAt = (g, i) => { const a = g[Math.max(0, i - 1)], b = g[Math.min(g.length - 1, i + 1)]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  // the nearest point on a carriageway of the same road and level that runs the other way
  const other = (p, t, fam, notK) => { let best = null; const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell); const seen = new Set();
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [q, j] of grid.get(x + '_' + y) || []) { if (q === notK) continue; const key = q * 100000 + j; if (seen.has(key)) continue; seen.add(key); const f = edges[q]; if (famOf(f) !== fam) continue;
      const a = f.g[j], b = f.g[j + 1]; const sx = b[0] - a[0], sy = b[1] - a[1]; const L2 = sx * sx + sy * sy; if (L2 < 1e-12) continue; const sl = Math.sqrt(L2); if ((sx * t[0] + sy * t[1]) / sl > -0.5) continue;
      const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * sx + (p[1] - a[1]) * sy) / L2)); const qq = [a[0] + u * sx, a[1] + u * sy]; const d = Math.hypot(qq[0] - p[0], qq[1] - p[1]); if (d < TWIN.dmax && (!best || d < best.d)) best = { k: q, j, u, q: qq, d, dir: [sx / sl, sy / sl] }; }
    return best; };
  // is another line of the same road between p and q? Then p is an outer line (a service road, the second pair of a
  // dual-dual road): it is not paired, it rides beside the inner pair
  const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return false; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 0.02 && t < 0.98 && u >= 0 && u <= 1; };
  const between = (p, q, fam, k1, k2) => { const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell); for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [k, j] of grid.get(x + '_' + y) || []) { if (k === k1 || k === k2) continue; const f = edges[k]; if (famOf(f) !== fam) continue; if (segX(p, q, f.g[j], f.g[j + 1])) return true; } return false; };
  // (1) partners, point by point. A pair must be mutual: nothing else of the road is nearer to the partner than this carriageway
  const P = new Map();
  edges.forEach((e, k) => { if (!isCand(e) || !movable(e)) return; const fam = famOf(e);
    P.set(k, e.g.map((p, i) => { const b = other(p, tanAt(e.g, i), fam, k); if (!b || b.d < 1e-6 || between(p, b.q, fam, k, b.k)) return null; b.held = !movable(edges[b.k]); /* held: the partner stands on fixed ground */ const back = other(b.q, b.dir, fam, b.k); if (!back) return null; if (back.k !== k && back.d < b.d - 0.004 && Math.hypot(back.q[0] - p[0], back.q[1] - p[1]) > 0.75 * b.d + 0.01) return null; return b; })); });
  // two sides: a carriageway and its partner get opposite colours. Colour 0 carries the centre line (the master side)
  // a piece that runs straight on from another piece of the same carriageway keeps its colour, so one side stays the master along the whole road
  const col = new Map(), adj = new Map(); for (const [k, arr] of P) for (const b of arr) if (b) { put(adj, k, [b.k, 1]); put(adj, b.k, [k, 1]); }
  { const st0 = new Map(); for (const k of P.keys()) put(st0, edges[k].n[0], k); for (const k of P.keys()) { const e = edges[k]; const tEnd = tanAt(e.g, e.g.length - 1); let best = null, bc = 0.7; for (const q of st0.get(e.n[e.n.length - 1]) || []) { if (q === k) continue; const t2 = tanAt(edges[q].g, 0); const c = tEnd[0] * t2[0] + tEnd[1] * t2[1]; if (c > bc) { bc = c; best = q; } } if (best != null) { put(adj, k, [best, 0]); put(adj, best, [k, 0]); } } }
  for (const k of [...adj.keys()].sort((a, b) => a - b)) { if (col.has(k)) continue; col.set(k, 0); const st = [k]; while (st.length) { const x = st.pop(); for (const [y, par] of adj.get(x)) if (!col.has(y)) { col.set(y, col.get(x) ^ par); st.push(y); } } }
  for (const [k, arr] of P) arr.forEach((b, i) => { if (b && col.get(b.k) === col.get(k)) { arr[i] = null; twinStats.conflicts++; } });
  // (2) chains of master pieces, in the direction of travel
  const masters = [...P.keys()].filter((k) => col.get(k) === 0 && P.get(k).some(Boolean));
  const startAt = new Map(); for (const k of masters) put(startAt, edges[k].n[0], k);
  const nextOf = new Map(), prevOf = new Map();
  for (const k of masters) { const e = edges[k]; const tEnd = tanAt(e.g, e.g.length - 1); let best = null, bc = 0.7; for (const q of startAt.get(e.n[e.n.length - 1]) || []) { if (q === k) continue; const t2 = tanAt(edges[q].g, 0); const c = tEnd[0] * t2[0] + tEnd[1] * t2[1]; if (c > bc) { bc = c; best = q; } }
    if (best != null) { const old = prevOf.get(best); if (!old || bc > old[1]) { if (old) nextOf.delete(old[0]); nextOf.set(k, best); prevOf.set(best, [k, bc]); } } }
  const visited = new Set(), chains = []; const walk = (k0) => { const ch = []; for (let k = k0; k != null && !visited.has(k); k = nextOf.get(k)) { visited.add(k); ch.push(k); } return ch; };
  for (const k of masters) if (!prevOf.has(k)) chains.push(walk(k)); for (const k of masters) if (!visited.has(k)) chains.push(walk(k));
  const runAt = new Map(); // master piece -> per point { run, idx }
  const lerpA = (arr, u) => { const k = Math.min(arr.length - 2, Math.max(0, Math.floor(u))); return arr[k] + (arr[k + 1] - arr[k]) * (u - k); };
  for (const ch of chains) {
    const ent = []; ch.forEach((k, m) => { const e = edges[k], arr = P.get(k), last = e.g.length - 1; for (let i = m ? 1 : 0; i <= last; i++) { const nxt = i === last && m + 1 < ch.length ? ch[m + 1] : null; ent.push({ k, i, p: e.g[i], b: arr[i] || (nxt != null ? P.get(nxt)[0] : null), alias: nxt }); } });
    // where the two carriageways meet at one node (the divided road becomes one road) the pair has no spacing: a merge
    const nodeOf = (x) => { const e = edges[x.k]; return x.i === 0 ? e.n[0] : x.i === e.g.length - 1 ? e.n[e.n.length - 1] : null; };
    ent.forEach((x, q) => { if (x.b) return; const N = nodeOf(x); if (!N) return; for (const y of [ent[q - 1], ent[q + 1]]) { if (!y || !y.b || y.b.merge) continue; const f = edges[y.b.k]; if (f.n[0] === N || f.n[f.n.length - 1] === N) { x.b = { merge: true, q: x.p, d: 0, k: y.b.k }; return; } } });
    for (let s = 0; s < ent.length;) { if (!ent[s].b) { s++; continue; } let t = s; while (t + 1 < ent.length && ent[t + 1].b) t++; const run = ent.slice(s, t + 1); const s0 = s; s = t + 1; if (run.length < TWIN.minPts) continue;
      const n = run.length; const C = run.map((x) => (x.b.merge ? [x.p[0], x.p[1]] : [(x.p[0] + x.b.q[0]) / 2, (x.p[1] + x.b.q[1]) / 2]));
      let sg = 0; for (const x of run) { if (x.b.merge) continue; const tt = tanAt(edges[x.k].g, x.i); sg += Math.sign(tt[0] * (x.b.q[1] - x.p[1]) - tt[1] * (x.b.q[0] - x.p[0])); } const side = sg >= 0 ? 1 : -1; // +1: the partner lies to the left of the master's direction of travel
      const S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
      const raw = run.map((x) => x.b.d / 2); let rs = raw.slice(); for (let it = 0; it < 10; it++) rs = rs.map((v, i) => (i === 0 || i === n - 1 ? v : (rs[i - 1] + 2 * v + rs[i + 1]) / 4));
      const hc = run.map((x) => halfSpacing(edges[x.k].tags));
      const first = edges[run[0].k]; const R = { id: 'C' + String(centreRuns.length + 1).padStart(3, '0'), fam: famOf(first), lvl: lvlOf(first.tags), lv: run.map((x) => lvlOf(edges[x.k].tags)), side, h: null, rs, raw, hc, C0: C.map((p) => p.slice()), S, run, edge: null, anchors: [], fix: new Set() };
      // the ends of the centre line: a merge node (the real junction), a master junction (fixed if that junction is), or a point inside a piece
      const ends = [0, 1].map((end) => { const x = run[end ? n - 1 : 0]; const N = nodeOf(x); if (x.b.merge && N) { mergeNodes.add(N); return { id: N }; }
        let inK = null; if (end === 0) { if (x.i === 0) inK = x.k; else if (x.alias != null && n > 1 && run[1].k === x.alias) inK = x.alias; } else if (x.i === edges[x.k].g.length - 1) inK = x.k;
        if (inK != null) { const NN = end === 0 ? edges[inK].n[0] : edges[inK].n[edges[inK].n.length - 1]; return nodeFixed.get(NN) ? { id: 'cn:' + NN, real: NN, master: [inK, end], fixed: true } : { id: 'cn:' + R.id + ':' + end, follow: [inK, end === 0 ? 0 : edges[inK].g.length - 1], node: NN }; }
        twinStats.looseEnds++; return { id: 'cn:' + R.id + ':' + end, follow: [x.k, x.i], loose: true }; });
      const ce = { id: 'centre:' + R.id, centre: R, tags: first.tags, g: C, n: [ends[0].id, ends[1].id], rigid: false, corridor: first.corridor, minR: Math.max(...run.map((x) => edges[x.k].minR)), minRAt: run.map((x) => edges[x.k].minR), lamAt: run.map((x) => edges[x.k].lam), ends };
      R.edge = ce; edges.push(ce); centreRuns.push(R);
      ends.forEach((q, end) => { if (!nodePos.has(q.id)) nodePos.set(q.id, C[end ? n - 1 : 0]); if (q.fixed) nodeFixed.set(q.id, true); });
      run.forEach((x, idx) => { if (x.b.held) { R.fix.add(idx); R.anchors.push({ u: idx, v: raw[idx] }); } });
      run.forEach((x, idx) => { const m = { r: R, u: idx, sgn: -side, o: 0 }; for (const [k, i] of [[x.k, x.i]].concat(x.alias != null ? [[x.alias, 0]] : [])) { const e = edges[k]; (e.tw ||= new Array(e.g.length).fill(null))[i] = m; e.twRole = 'master'; if (!runAt.has(k)) runAt.set(k, []); runAt.get(k)[i] = { R, idx }; } twinStats.masterPts++; });
      twinStats.runs++; twinStats.km += S[n - 1]; }
  }
  // (4a) the other carriageway: each of its points sits opposite a point of the centre line
  for (const [k, arr] of P) { if (col.get(k) !== 1) continue; const e = edges[k]; arr.forEach((b, i) => { if (!b) return; if (b.held) { (e.fixAt ||= new Array(e.g.length).fill(false))[i] = true; twinStats.held++; return; } const ra = runAt.get(b.k); if (!ra) return; const A = ra[b.j], B = ra[b.j + 1]; let R = null, u = 0; if (A && B && A.R === B.R) { R = A.R; u = A.idx + b.u * (B.idx - A.idx); } else if (A && b.u < 0.5) { R = A.R; u = A.idx; } else if (B && b.u >= 0.5) { R = B.R; u = B.idx; } if (!R) return;
      (e.tw ||= new Array(e.g.length).fill(null))[i] = { r: R, u, sgn: R.side, o: 0 }; e.twRole = 'slave'; twinStats.slavePts++; }); }
  // (4b) any other line of the same road that runs beside the centre line (a service road, the deck over it) rides with it,
  // pushed outward by as much as the carriageway on its side was
  { const cg = new Map(); centreRuns.forEach((R, ri) => { for (let j = 0; j + 1 < R.C0.length; j++) { const a = R.C0[j], b = R.C0[j + 1]; for (let x = Math.floor(Math.min(a[0], b[0]) / cell); x <= Math.floor(Math.max(a[0], b[0]) / cell); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / cell); y <= Math.floor(Math.max(a[1], b[1]) / cell); y++) put(cg, x + '_' + y, [ri, j]); } });
    const famsAt = new Map(); edges.forEach((e) => { for (const n of [e.n[0], e.n[e.n.length - 1]]) { if (!famsAt.has(n)) famsAt.set(n, new Set()); if (!isLink(e.tags) && famOf(e)) famsAt.get(n).add(famOf(e)); } });
    // a ramp has no road name: it belongs to the roads it touches, and rides only while it runs close beside the carriageway (30 m)
    edges.forEach((e) => { if (e.centre || !movable(e)) return; const link = isLink(e.tags); const fams = link ? new Set([...(famsAt.get(e.n[0]) || []), ...(famsAt.get(e.n[e.n.length - 1]) || [])]) : new Set([famOf(e)]); fams.delete(''); if (!fams.size) return; const lv = lvlOf(e.tags);
      for (let i = 0; i < e.g.length; i++) { if (e.tw && e.tw[i]) continue; const p = e.g[i], t = tanAt(e.g, i); let best = null; const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell);
        for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const [ri, j] of cg.get(x + '_' + y) || []) { const R = centreRuns[ri]; if (!fams.has(R.fam)) continue; const a = R.C0[j], b = R.C0[j + 1]; const sx = b[0] - a[0], sy = b[1] - a[1]; const L2 = sx * sx + sy * sy; if (L2 < 1e-12) continue; const w = ((p[0] - a[0]) * sx + (p[1] - a[1]) * sy) / L2; if (w < (j === 0 ? 0.001 : -0.001) || w > (j === R.C0.length - 2 ? 0.999 : 1.001)) continue; const sl = Math.sqrt(L2); if (!link && Math.abs(sx * t[0] + sy * t[1]) / sl < 0.75) continue; const ww = Math.max(0, Math.min(1, w)); const q = [a[0] + ww * sx, a[1] + ww * sy]; const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < (link ? lerpA(R.rs, j + ww) + 0.03 : 0.06) && (!best || d < best.d)) best = { R, u: j + ww, d, off: ((p[0] - q[0]) * -sy + (p[1] - q[1]) * sx) / sl }; }
        if (!best) continue; (e.tw ||= new Array(e.g.length).fill(null))[i] = { r: best.R, u: best.u, off: best.off, same: lv === best.R.lv[Math.min(best.R.lv.length - 1, Math.round(best.u))], link, o: 0 }; e.twRole ||= 'beside'; twinStats.besidePts++; } }); }
  // short gaps in the pairing (a few points the mutual test dropped) are filled from their two neighbours
  for (const e of edges) { if (!e.tw || e.centre) continue; for (let i = 1; i < e.tw.length - 1; i++) { if (e.tw[i]) continue; let j = i; while (j < e.tw.length && !e.tw[j]) j++; const a = e.tw[i - 1], b = e.tw[j]; if (a && b && j - i <= 5 && a.r === b.r && a.sgn === b.sgn && (a.sgn != null || a.same === b.same)) for (let q = i; q < j; q++) { const w = (q - i + 1) / (j - i + 1); e.tw[q] = a.sgn != null ? { r: a.r, u: a.u + (b.u - a.u) * w, sgn: a.sgn, o: 0 } : { r: a.r, u: a.u + (b.u - a.u) * w, off: a.off + (b.off - a.off) * w, same: a.same, o: 0 }; twinStats.filled++; } i = j; } }
  // anchors: where a carriageway is held by fixed ground (a junction with a true-scale road), the centre line is held there too,
  // and the spacing there is the real one. So nothing in fixed ground moves and no carriageway kinks at such a junction.
  const projC0 = (R, p, u0) => { let best = null; for (let j = Math.max(0, Math.floor(u0) - 4); j <= Math.min(R.C0.length - 2, Math.floor(u0) + 4); j++) { const a = R.C0[j], b = R.C0[j + 1]; const sx = b[0] - a[0], sy = b[1] - a[1]; const L2 = sx * sx + sy * sy || 1e-12; const w = Math.max(0, Math.min(1, ((p[0] - a[0]) * sx + (p[1] - a[1]) * sy) / L2)); const d = Math.hypot(a[0] + w * sx - p[0], a[1] + w * sy - p[1]); if (!best || d < best.d) best = { u: j + w, d }; } return best; };
  for (const e of edges) { if (!e.tw || e.centre) continue; for (const [iEnd, iNext, n] of [[0, 1, e.n[0]], [e.g.length - 1, e.g.length - 2, e.n[e.n.length - 1]]]) { if (!nodeFixed.get(n)) continue; const m = e.tw[iNext] || e.tw[iEnd]; if (!m) continue; const pr = projC0(m.r, e.g[iEnd], m.u); if (!pr || pr.d > 0.08) continue; { const fi = Math.round(pr.u); if (fi >= 2 && fi <= m.r.C0.length - 3) m.r.fix.add(fi); } /* next to a fixed end the handover rule shapes the line: no second hold there */ if (m.sgn != null && pr.d < 1.5 * lerpA(m.r.rs, pr.u) + 0.005) m.r.anchors.push({ u: pr.u, v: pr.d }); else m.r.anchors.push({ u: pr.u, v: lerpA(m.r.raw, pr.u) }); /* beside a fixed ramp nose or side road the carriageways keep their real spacing */ twinStats.anchors++; } }
  const mix = (a, b, w) => a + (b - a) * w;
  for (const R of centreRuns) { const n = R.C0.length; const sAt = (u) => lerpA(R.S, u); const anc = [{ u: 0, v: R.raw[0] }, { u: n - 1, v: R.raw[n - 1] }].concat(R.anchors);
    let h = R.rs.map((rv, i) => { const t = Math.max(rv, R.hc[i]); let best = null, bd = 1e9; for (const a of anc) { const d = Math.abs(R.S[i] - sAt(a.u)); if (d < bd) { bd = d; best = a; } } return mix(best.v, t, Math.min(1, bd / TWIN.taper)); });
    const hold = new Set([0, n - 1]); for (const a of R.anchors) { hold.add(Math.floor(a.u)); hold.add(Math.ceil(a.u)); }
    for (let it = 0; it < 6; it++) h = h.map((v, i) => (hold.has(i) ? v : (h[i - 1] + 2 * v + h[i + 1]) / 4));
    R.h = h; R.edge.fixAt = R.C0.map((_, i) => R.fix.has(i) && i > 0 && i < n - 1); }
  for (const e of edges) { if (!e.tw || e.centre) continue; for (const m of e.tw) { if (!m) continue; const hu = lerpA(m.r.h, m.u); if (m.sgn != null) { m.o = m.sgn * hu; continue; } const rr = lerpA(m.r.rs, m.u); let o = m.off; const sn = Math.sign(o) || 1; if (Math.abs(o) > 0.5 * rr + 0.001) { o = sn * (Math.abs(o) + (hu - rr)); if (m.link) o = sn * Math.max(Math.abs(o), hu + 0.003); else if (m.same && hu > rr) o = sn * Math.max(Math.abs(o), hu + TWIN.sideGap); } m.o = o; } }
  // a centre line that ends where the pairing ends (not at fixed ground, not at a merge) follows its master carriageway there
  for (const R of centreRuns) R.edge.ends.forEach((q, end) => { if (!q.follow) return; const [k, i] = q.follow; const e = edges[k]; q.o = -R.side * R.h[end ? R.h.length - 1 : 0]; if (q.loose) e.tw[i] = null; else noPin.add(q.node); follows.push({ ce: R.edge, end, k, i, o: q.o }); });
  // (5) a junction on a re-set line rides with it (unless it is fixed ground, or the merge node at the end of a centre line)
  for (const pass of [0, 1]) edges.forEach((e) => { if (!e.tw || e.centre || (e.twRole === 'beside') !== (pass === 1)) return; for (const [i, n] of [[0, e.n[0]], [e.g.length - 1, e.n[e.n.length - 1]]]) { const m = e.tw[i]; if (!m || nodeFixed.get(n) || mergeNodes.has(n) || noPin.has(n) || pinned.has(n)) continue; pinned.set(n, m); } });
  console.log('twin carriageways: centre lines', twinStats.runs, 'km', twinStats.km.toFixed(1), '| points set off them: master', twinStats.masterPts, 'other side', twinStats.slavePts, 'beside', twinStats.besidePts, '| junctions that ride with them', pinned.size, '| merges', mergeNodes.size, '| centre ends that follow a carriageway', follows.length, '(inside a piece', twinStats.looseEnds + ')', '| gaps filled', twinStats.filled, '| anchors at fixed junctions', twinStats.anchors, '| points held beside fixed ground', twinStats.held, '| colour conflicts', twinStats.conflicts);
}
/** Where a point set off a centre line lies now: the centre line at u, moved o km to the left of its direction. */
const twPos = (m) => { const C = m.r.edge.g; const k = Math.min(C.length - 2, Math.max(0, Math.floor(m.u))); const f = m.u - k; const a = C[k], b = C[k + 1], a0 = C[Math.max(0, k - 1)], b1 = C[Math.min(C.length - 1, k + 2)]; let tx = b1[0] - a0[0], ty = b1[1] - a0[1]; const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d; return [a[0] + (b[0] - a[0]) * f - ty * m.o, a[1] + (b[1] - a[1]) * f + tx * m.o]; };
edges.forEach((e, k) => { for (const [n, end] of [[e.n[0], 0], [e.n[e.n.length - 1], 1]]) { if (!inc.has(n)) inc.set(n, []); inc.get(n).push([k, end]); } });
const nb = (k, end) => { const g = edges[k].g; return end === 0 ? g[1] : g[g.length - 2]; };
const radius = (a, p, b) => { const A = Math.hypot(p[0] - a[0], p[1] - a[1]), B = Math.hypot(b[0] - p[0], b[1] - p[1]), C = Math.hypot(b[0] - a[0], b[1] - a[1]); const area = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (p[1] - a[1])) / 2; return area < 1e-12 ? 1e9 : (A * B * C) / (4 * area); };
const through = (n) => { // the pair of edges that run straight on through a node, or null
  let list = inc.get(n) || []; if (mergeNodes.has(n)) list = list.filter(([k]) => !edges[k].twRole); if (list.length < 2) return null; let best = null, bc = -0.8; const p = nodePos.get(n);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = nb(...list[i]), b = nb(...list[j]); const ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1]; const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1); if (c < bc) { bc = c; best = [list[i], list[j]]; } }
  return best;
};
// the straight-on point for the fixed end of a centre line: that of its master carriageway, moved over by the half spacing
const centreFrom = (e, end) => { const q = e.ends[end]; const c = e.g[end === 0 ? 0 : e.g.length - 1];
  if (!q.real) return null; const [mk, mend] = q.master; let f = null;
  if (/^pilot:/.test(q.real)) f = mend === 0 ? edges[mk].dirStart : edges[mk].dirEnd; else { const t = through(q.real); if (t) { const o = t[0][0] === mk && t[0][1] === mend ? t[1] : t[1][0] === mk && t[1][1] === mend ? t[0] : null; if (o) f = nb(...o); } }
  if (!f) return null; const np = nodePos.get(q.real); return [f[0] + c[0] - np[0], f[1] + c[1] - np[1]]; };
const setNode = (n, q) => { nodePos.set(n, q); for (const [k, end] of inc.get(n) || []) { const g = edges[k].g; if (end === 0) g[0] = q; else g[g.length - 1] = q; } };
const FAIR = +(process.env.ROADS_FAIR || 0); // fairing step, OFF by default. Tried on 2026-11-16 at 0.05: it turns a corner at a true-scale piece into a longer bend that still fails the class radius (32 pieces flagged against 23). Kept as a switch for step 3 (ROADS_FAIR=0.05)
const HAND_KM = +(process.env.ROADS_HAND ?? 0.15); // the length of road over which the handover pull fades. 0 is step 1 (the first point only): 21 tight curves. 0.1: 15. 0.15: 15, and milder. 0.2: 17. 0.3: 17
const ITERS = +(process.env.ROADS_ITERS ?? 1400); // debug only: ROADS_ITERS=0 shows the lines before any re-drawing
const twinNodes = () => { for (const [n, m] of pinned) setNode(n, twPos(m));
  for (const f of follows) { const g = edges[f.k].g; const a = g[Math.max(0, f.i - 1)], b = g[Math.min(g.length - 1, f.i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d; setNode(f.ce.n[f.end], [g[f.i][0] + ty * f.o, g[f.i][1] - tx * f.o]); } };
const twinSync = () => { for (const e of edges) if (e.tw) for (let i = 1; i < e.g.length - 1; i++) if (e.tw[i]) e.g[i] = twPos(e.tw[i]); twinNodes(); };
for (let it = 0; it < ITERS; it++) {
  for (const e of edges) { if (e.rigid || e.stitch || e.still) continue; const g = e.g; const next = g.map((p) => p); const last = g.length - 1; const fair = FAIR && !isLink(e.tags);
    // the straight-on point beyond each fixed end: the handover rule and the fairing both use it
    const from = [null, null];
    for (const [end, n] of [[0, e.n[0]], [1, e.n[e.n.length - 1]]]) { if (!(nodeFixed.get(n) || pinned.has(n))) continue; if (e.centre) from[end] = centreFrom(e, end); else if (/^pilot:/.test(n)) from[end] = end === 0 ? e.dirStart : e.dirEnd; else { const t = through(n); const k = edges.indexOf(e); if (t) { const other = t[0][0] === k && t[0][1] === end ? t[1] : t[1][0] === k && t[1][1] === end ? t[0] : null; if (other) from[end] = nb(...other); } } }
    // a point beyond an end, for the fairing: on the straight-on line of a fixed neighbour, else the mirror of the first point (no curvature at a free end)
    const ghost = (end) => { const p0 = g[end ? last : 0], p1 = g[end ? last - 1 : 1], f = from[end]; if (f) { const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), dl = Math.hypot(f[0] - p0[0], f[1] - p0[1]) || 1; return [p0[0] + ((f[0] - p0[0]) / dl) * d1, p0[1] + ((f[1] - p0[1]) / dl) * d1]; } return [2 * p0[0] - p1[0], 2 * p0[1] - p1[1]]; };
    const G = (i) => (i < 0 ? ghost(0) : i > last ? ghost(1) : g[i]);
    for (let i = 1; i < last; i++) { if (e.tw && e.tw[i]) { next[i] = twPos(e.tw[i]); continue; } if (e.fixAt && e.fixAt[i]) continue; const R = radius(g[i - 1], g[i], g[i + 1]) * 1000; const tight = R < (e.minRAt ? e.minRAt[i] : e.minR) * 1.15;
      // a bend tighter than the class radius is FAIRED: its curvature is spread along the road (a step against the fourth difference), so a turn that the layout forces (a true-scale piece that points another way than the squeezed road) becomes one long curve and not a corner
      if (tight && fair) { const a = G(i - 2), b = g[i - 1], c = g[i], d = g[i + 1], f = G(i + 2); next[i] = [c[0] - FAIR * (a[0] - 4 * b[0] + 6 * c[0] - 4 * d[0] + f[0]), c[1] - FAIR * (a[1] - 4 * b[1] + 6 * c[1] - 4 * d[1] + f[1])]; continue; }
      const lam = tight ? 0.5 : e.lamAt ? e.lamAt[i] : e.lam; next[i] = [g[i][0] + lam * ((g[i - 1][0] + g[i + 1][0]) / 2 - g[i][0]), g[i][1] + lam * ((g[i - 1][1] + g[i + 1][1]) / 2 - g[i][1])]; }
    // handover: the first point is pulled onto the straight-on line of a fixed neighbour
    // EASED (2026-11-16, batch 2b): on a main line the pull does not stop at the first point. It fades over HAND_KM of road (weight 0.5 at the end, falling to nothing), so the road leaves the fixed piece straight and takes its turn as one long curve, not as a corner 40 m out
    for (const end of [0, 1]) { if (!from[end] || g.length < 4) continue; const n = end === 0 ? e.n[0] : e.n[e.n.length - 1]; const p0 = nodePos.get(n); const dx = p0[0] - from[end][0], dy = p0[1] - from[end][1]; const dl = Math.hypot(dx, dy) || 1;
      const K = isLink(e.tags) || !HAND_KM ? 1 : Math.max(1, Math.min(Math.round(HAND_KM / 0.02), Math.floor((g.length - 2) / 2)));
      for (let j = 1; j <= K; j++) { const i1 = end === 0 ? j : last - j; if (e.tw && e.tw[i1]) { if (j === 1) break; continue; } if (e.fixAt && e.fixAt[i1]) continue; const d1 = Math.hypot(g[i1][0] - p0[0], g[i1][1] - p0[1]); const tgt = [p0[0] + (dx / dl) * d1, p0[1] + (dy / dl) * d1]; const w = 0.5 * (1 - (j - 1) / K) ** 2; next[i1] = [(1 - w) * next[i1][0] + w * tgt[0], (1 - w) * next[i1][1] + w * tgt[1]]; } }
    e.g = next; }
  // a junction on a line that is set off a centre line rides with that line; every arm that meets there follows it
  twinNodes();
  // free junction nodes follow the pair of edges that runs straight on through them
  for (const [n, list] of inc) { if (nodeFixed.get(n) || pinned.has(n)) continue; const t = through(n); if (!t) continue; const a = nb(...t[0]), b = nb(...t[1]); const p = nodePos.get(n); const q = [p[0] + 0.3 * ((a[0] + b[0]) / 2 - p[0]), p[1] + 0.3 * ((a[1] + b[1]) / 2 - p[1])]; nodePos.set(n, q); for (const [k, end] of list) { const g = edges[k].g; if (end === 0) g[0] = q; else g[g.length - 1] = q; } }
}
twinSync();
if (process.env.TWIN_DEBUG) fs.writeFileSync(process.env.TWIN_DEBUG, JSON.stringify(centreRuns.map((R) => ({ id: R.id, fam: R.fam, lvl: R.lvl, side: R.side, n: R.C0.length, ends: R.edge.ends.map((q) => ({ id: q.id, fixed: !!q.fixed, follow: q.follow || null, loose: !!q.loose })), anchors: R.anchors, fix: [...R.fix], c0: [R.C0[0], R.C0[R.C0.length - 1]], h: R.h.map((v) => Math.round(v * 1000)), raw: R.raw.map((v) => Math.round(v * 1000)), masters: [...new Set(R.run.map((x) => x.k))].map((k) => edges[k].id) })), null, 0));
// the centre lines are helpers: they are written out for the lane model and the drawings, and are not roads
const centreLines = centreRuns.map((R) => ({ id: R.id, road: R.fam, level: R.lvl, lengthKm: r3(len(R.edge.g)), halfSpacingM: [Math.round(Math.min(...R.h) * 1000 * 10) / 10, Math.round(Math.max(...R.h) * 1000 * 10) / 10], pts: R.edge.g.map((p) => [r3(p[0]), r3(p[1])]) }));
for (const e of edges) if (e.tw && !e.centre) e.centreId = (e.tw.find(Boolean) || { r: {} }).r.id;
edges = edges.filter((e) => !e.centre);
// Twin carriageways (ROAD_RULES.md section 7): one centre line per divided road in squeezed ground, both carriageways set off it (section 3a above).
const minRadius = (g) => { let m = 1e9; for (let i = 1; i < g.length - 1; i++) m = Math.min(m, radius(g[i - 1], g[i], g[i + 1]) * 1000); return m; };

// ---------------------------------------------------------------- 4. attributes
const blocksA = BLOCKS.filter((b) => b.tier === 'A').flatMap((b) => b.r.map((r) => ({ id: b.id, r })));
const inRect = (p, r) => p[0] >= r[0] && p[0] <= r[0] + r[2] && p[1] >= r[1] && p[1] <= r[1] + r[3];
const HEIGHT = [[/Barapul|Baba Banda/, 10, 'viaduct'], [/AIIMS Flyover/, 7, 'flyover'], [/Moti Bagh/, 7, 'flyover'], [/Mahipalpur/, 8, 'flyover'], [/Dhaula Kuan|^Flyover$/, 8, 'flyover'], [/Departure/, 9, 'flyover'], [/Nizamuddin|Meerut/, 9, 'bridge'], [/Vikas Marg/, 7, 'bridge'], [/Geeta Colony/, 9, 'bridge']];
const roads = [];
const junctionCount = (() => { const deg = new Map(); for (const e of edges) for (const n of [e.n[0], e.n[e.n.length - 1]]) deg.set(n, (deg.get(n) || 0) + 1); return deg; })();
edges.forEach((e, k) => {
  const t = e.tags; const cls = clsOf(t); const C = CLASSES[cls]; const corr = CORRIDORS.find((c) => c.id === e.corridor);
  const oneway = t.oneway === 'yes' || t.junction === 'roundabout' || cls === 'motorway';
  const lanesTag = parseInt(t.lanes, 10); const lanes = Number.isFinite(lanesTag) && lanesTag > 0 && lanesTag < 9 ? (oneway ? lanesTag : Math.max(1, Math.round(lanesTag / 2))) : isLink(t) ? 1 : C.lanes;
  let level = 0; if (t.tunnel && t.tunnel !== 'no') level = Math.min(-1, parseInt(t.layer, 10) || -1); else if (t.bridge && t.bridge !== 'no') level = Math.max(1, parseInt(t.layer, 10) || 1);
  let structure = null;
  if (level !== 0) { const L = len(e.g); const nm = (t.name || '') + ' ' + (corr ? corr.name : ''); const h = HEIGHT.find(([re]) => re.test(nm));
    structure = level < 0 ? { kind: L > 0.4 ? 'tunnel' : 'underpass', heightM: -6 } : { kind: h ? h[2] : 'flyover', heightM: (h ? h[1] : 7) + (level > 1 ? 7 * (level - 1) : 0) };
    if (t.name && /Flyover|Setu|Bridge|Underpass/i.test(t.name)) structure.name = t.name; }
  const mid = e.g[Math.floor(e.g.length / 2)]; const onA = e.g.filter((p) => blocksA.some((b) => inRect(p, b.r))).length / e.g.length;
  const status = (corr && corr.status) || (onA > 0.5 ? 'open' : 'drive');
  const realMid = gameToReal(mid) || mid; const sc = scaleAt(realMid) || { min: 1, max: 1 };
  roads.push({ id: 'R' + String(k + 1).padStart(4, '0'), name: corr ? corr.name : (t.name || ''), osmName: t.name || '', cls: isLink(t) ? 'link' : cls, kind: isLink(t) ? 'ramp' : C.kind,
    oneway, lanes, level, structure, source: e.rigid || e.still ? 'real' : 'blended', ...(e.stitch ? { stitch: true } : {}), ...(e.centreId ? { centre: e.centreId, twin: e.twRole } : {}), scale: e.rigid ? 1 : r3(sc.min), corridor: e.corridor, status,
    lengthKm: r3(len(e.g)), minRadiusM: Math.round(Math.min(9999, minRadius(e.g))), radiusOk: e.rigid || minRadius(e.g) >= e.minR * 0.9, groundM: [groundAt(e.g[0]), groundAt(e.g[e.g.length - 1])],
    osmWay: e.id, a: e.n[0], b: e.n[e.n.length - 1], cut: [e.cutStart || null, e.cutEnd || null], pts: e.g.map((p) => [r3(p[0]), r3(p[1])]) });
});
// ---------------------------------------------------------------- 4b. step 3 (the stitch): a divided road that the design wants as ONE road
// Owner's standing yes of 2026-11-16 (2C_NOTES.md question 6, harness/state/decisions.md "Road map step 2c"): the Upper Ridge Road is one forest road of 7 m on the centre line
// the twin carriageway job already drew. The two carriageways go. Every junction on either of them becomes one junction on the centre line, and every other road that
// met a carriageway there is carried on to it. Where the road enters true-scale ground at an end (the statue, Sardar Patel Marg) the carriageway pieces that are left fork off the single line.
// To reverse: empty SINGLE.
const SINGLE = [{ corridor: 'ridge_road', road: 'Upper Ridge Road', osmName: 'Vande Mataram Marg', lanes: 1, why: 'One forest road of 7 m with no kerb and no median (ROAD_RULES.md section 11, "Forest road"): the design asks for one road over the crest, and it halves the road to build. The line is the centre line of the two carriageways of the map data' }];
const singleNotes = [];
for (const S1 of SINGLE) {
  const CL = centreLines.filter((c) => c.road === S1.road); if (!CL.length) continue;
  const proj = (p) => { let best = null; CL.forEach((c, ci) => { let acc = 0; for (let i = 1; i < c.pts.length; i++) { const a = c.pts[i - 1], b = c.pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))); const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!best || d < best.d) best = { ci, s: acc + t * L, d, q }; acc += L; } }); return best; };
  const onLine = (r) => r.corridor === S1.corridor && r.source === 'blended' && r.pts.every((p) => proj(p).d < 0.034);
  const gone = roads.filter(onLine); if (!gone.length) continue; const goneSet = new Set(gone);
  // junction clusters on each centre line
  const marks = []; for (const r of gone) for (const [n, p] of [[r.a, r.pts[0]], [r.b, r.pts[r.pts.length - 1]]]) { const j = proj(p); marks.push({ n, ci: j.ci, s: j.s }); }
  const clusters = []; CL.forEach((c, ci) => { const L = len(c.pts); const ms = marks.filter((m) => m.ci === ci).sort((a, b) => a.s - b.s); let cur = null; for (const m of ms) { if (!cur || m.s - cur.s1 > 0.045) { cur = { ci, s0: m.s, s1: m.s, nodes: new Set() }; clusters.push(cur); } cur.s1 = m.s; cur.nodes.add(m.n); }
    for (const k of clusters.filter((q) => q.ci === ci)) { k.s = (k.s0 + k.s1) / 2; if (k.s < 0.05) k.s = 0; if (k.s > L - 0.05) k.s = L; } if (!clusters.some((q) => q.ci === ci && q.s === 0)) clusters.push({ ci, s: 0, nodes: new Set() }); if (!clusters.some((q) => q.ci === ci && q.s === L)) clusters.push({ ci, s: L, nodes: new Set() }); });
  const at = (ci, s) => { const c = CL[ci]; let acc = 0; for (let i = 1; i < c.pts.length; i++) { const a = c.pts[i - 1], b = c.pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + L >= s - 1e-9) { const t = L ? (s - acc) / L : 0; return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; } acc += L; } return c.pts[c.pts.length - 1]; };
  clusters.forEach((k, i) => { k.id = 'ur' + (i + 1); k.at = at(k.ci, k.s).map(r3); });
  // two centre lines that end at one junction share one node
  for (const a of clusters) for (const b of clusters) if (a !== b && a.ci < b.ci && !a.merged && !b.merged && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 0.045) { const m = [r3((a.at[0] + b.at[0]) / 2), r3((a.at[1] + b.at[1]) / 2)]; a.at = m; b.at = m; b.id = a.id; b.merged = true; for (const n of b.nodes) a.nodes.add(n); for (const n of a.nodes) b.nodes.add(n); }
  const nodeTo = new Map(); for (const k of clusters) for (const n of k.nodes) nodeTo.set(n, k);
  // every other road that met a carriageway is carried on to the single line
  let carried = 0; for (const r of roads) { if (goneSet.has(r)) continue; for (const which of ['a', 'b']) { const k = nodeTo.get(r[which]); if (!k) continue; r[which] = k.id; const e = which === 'a' ? r.pts[0] : r.pts[r.pts.length - 1]; if (Math.hypot(e[0] - k.at[0], e[1] - k.at[1]) > 0.0015) { if (which === 'a') r.pts.unshift(k.at); else r.pts.push(k.at); r.lengthKm = r3(len(r.pts)); } carried++; } }
  const keep = roads.filter((r) => !goneSet.has(r)); roads.length = 0; roads.push(...keep);
  // the single road, cut at its junctions
  let un = 0, km = 0; CL.forEach((c, ci) => { const ks = clusters.filter((q) => q.ci === ci).sort((a, b) => a.s - b.s); c.single = true;
    for (let i = 1; i < ks.length; i++) { const A = ks[i - 1], B = ks[i]; const pts = [A.at]; let acc = 0; for (let j = 1; j < c.pts.length; j++) { acc += Math.hypot(c.pts[j][0] - c.pts[j - 1][0], c.pts[j][1] - c.pts[j - 1][1]); if (acc > A.s + 0.012 && acc < B.s - 0.012) pts.push(c.pts[j]); } pts.push(B.at); if (len(pts) < 0.002) continue;
      roads.push({ id: 'U' + String(++un).padStart(3, '0'), name: S1.road, osmName: S1.osmName, cls: 'secondary', kind: 'avenue', oneway: false, lanes: S1.lanes, level: 0, structure: null, source: 'blended', single: true, centre: c.id, scale: null, corridor: S1.corridor, status: 'drive', why: S1.why,
        lengthKm: r3(len(pts)), minRadiusM: Math.round(Math.min(9999, minRadius(pts))), radiusOk: minRadius(pts) >= CLASSES.secondary.minR * 0.9, groundM: [groundAt(pts[0]), groundAt(pts[pts.length - 1])], osmWay: null, a: A.id, b: B.id, cut: [null, null], pts: pts.map((q) => [r3(q[0]), r3(q[1])]) }); km += len(pts); } });
  singleNotes.push({ road: S1.road, carriagewayPiecesRemoved: gone.length, carriagewayKmRemoved: r3(gone.reduce((a, r) => a + r.lengthKm, 0)), singlePieces: un, singleKm: r3(km), junctionsOnIt: new Set(clusters.map((k) => k.id)).size, roadEndsCarriedOnToIt: carried, why: S1.why });
  console.log('one road, not two:', S1.road, '| carriageway pieces removed', gone.length, r3(gone.reduce((a, r) => a + r.lengthKm, 0)), 'km | single pieces', un, r3(km), 'km | junctions', new Set(clusters.map((k) => k.id)).size, '| road ends carried on to it', carried);
}
// ---------------------------------------------------------------- 4c. step 3 (the stitch): every stitch piece of step 1 becomes a proper junction
// A stitch is a straight piece of 5 to 26 m that joined a part to the main network (ROAD_RULES.md section 5). Its two ends are now ONE junction node: the node on the main part stays,
// the roads that ended at the other node are carried on to it, and the stitch piece goes. A link left with both ends on one node (a crossover of a median that is gone) goes too.
const stitchNotes = [];
for (const st of roads.filter((r) => r.stitch)) { const keepN = st.b, goneN = st.a, at = st.pts[st.pts.length - 1]; let carried = 0;
  // A stitch that tied the loose start or end of ONE carriageway of a divided road onto the OTHER carriageway is not a junction: it would turn traffic back onto the road it came on.
  // The stitch goes, and the end is left for the stitch of step 3, which joins it to its real way on (the eastbound Vikas Marg carriageway east of the bridge: its way in is the bridge deck of the pilot).
  { const mine = roads.filter((r) => r !== st && (r.a === goneN || r.b === goneN)); const theirs = roads.filter((r) => r !== st && (r.a === keepN || r.b === keepN));
    if (mine.length === 1 && mine[0].oneway && /^(primary|trunk|motorway|secondary)$/.test(mine[0].cls) && theirs.length && theirs.every((r) => r.oneway && r.name === mine[0].name) && /:e\d+$/.test(String(keepN))) { const r = mine[0]; if (r.a === goneN) r.cut[0] = 'join'; else r.cut[1] = 'join';
      stitchNotes.push({ was: st.id, road: st.name || st.osmName || '(unnamed)', at, lengthM: Math.round(st.lengthKm * 1000), madeInto: 'nothing: it tied one carriageway onto the other. The end is joined to its way on by the stitch of step 3' }); continue; } }
  // a ground road stitched onto a raised or sunk deck is not a junction: it runs on at ground level beside the deck to the node where the deck comes down (the at-grade way beside a flyover)
  { const others = roads.filter((r) => r !== st && (r.a === keepN || r.b === keepN)); const feeders = roads.filter((r) => r !== st && (r.a === goneN || r.b === goneN));
    if (others.length && others.every((r) => r.level !== 0) && feeders.length && feeders.every((r) => r.level === 0)) { const inb = feeders.find((r) => r.b === goneN); const deck = inb ? others.find((r) => r.a === keepN) : others.find((r) => r.b === keepN);
      if (deck) { const dp = inb ? deck.pts : deck.pts.slice().reverse(); const from = st.pts[0]; const side = ((dp[1][0] - dp[0][0]) * (from[1] - dp[0][1]) - (dp[1][1] - dp[0][1]) * (from[0] - dp[0][0])) >= 0 ? 1 : -1; const off = 0.011;
        const mid = dp.slice(1, -1).map((q, i) => { const a0 = dp[i], b0 = dp[i + 2]; const dx = b0[0] - a0[0], dy = b0[1] - a0[1], L = Math.hypot(dx, dy) || 1; return [q[0] - (dy / L) * off * side, q[1] + (dx / L) * off * side]; }).filter((q) => Math.hypot(q[0] - from[0], q[1] - from[1]) > 0.02 && Math.hypot(q[0] - dp[dp.length - 1][0], q[1] - dp[dp.length - 1][1]) > 0.03);
        const pts = [from, ...mid, dp[dp.length - 1]]; const g = inb ? pts : pts.slice().reverse(); const f0 = feeders[0];
        roads.push({ id: 'G' + String(stitchNotes.length + 1).padStart(3, '0'), name: (f0.name || deck.name) + ' service road', osmName: '', cls: 'link', kind: 'ramp', oneway: !!f0.oneway, lanes: 1, level: 0, structure: null, source: 'blended', scale: f0.scale, corridor: f0.corridor, status: f0.status, why: 'Step 3: the at-grade way beside ' + ((deck.structure && deck.structure.name) || 'the flyover') + '. Step 1 had stitched the end of this service road onto the deck. It runs on at ground level beside the deck to the junction where the deck comes down',
          lengthKm: r3(len(g)), minRadiusM: Math.round(Math.min(9999, minRadius(g))), radiusOk: true, groundM: [groundAt(g[0]), groundAt(g[g.length - 1])], osmWay: null, a: inb ? goneN : deck.a, b: inb ? deck.b : goneN, cut: [null, null], pts: g.map((q) => [r3(q[0]), r3(q[1])]) });
        stitchNotes.push({ was: st.id, road: st.name || st.osmName || '(unnamed)', at, lengthM: Math.round(st.lengthKm * 1000), madeInto: 'an at-grade service road of ' + Math.round(len(g) * 1000) + ' m beside ' + ((deck.structure && deck.structure.name) || 'the deck') }); continue; } } }
  for (const r of roads) { if (r === st) continue; for (const which of ['a', 'b']) if (r[which] === goneN) { r[which] = keepN; const e = which === 'a' ? r.pts[0] : r.pts[r.pts.length - 1]; if (Math.hypot(e[0] - at[0], e[1] - at[1]) > 0.0015) { if (which === 'a') r.pts.unshift(at); else r.pts.push(at); r.lengthKm = r3(len(r.pts)); } carried++; } }
  stitchNotes.push({ was: st.id, road: st.name || st.osmName || '(unnamed)', at, lengthM: Math.round(st.lengthKm * 1000), roadEndsCarriedOn: carried }); }
{ const loops = roads.filter((r) => !r.hand && r.a === r.b && r.lengthKm < 0.06); const keep = roads.filter((r) => !r.stitch && !loops.includes(r)); roads.length = 0; roads.push(...keep);
  console.log('stitch pieces made into junctions:', stitchNotes.length, stitchNotes.map((q) => q.road + ' ' + q.lengthM + ' m at ' + q.at.join(',') + (q.madeInto ? ' (' + q.madeInto + ')' : '')).join('; '), '| crossover links removed:', loops.length); }
// invented roads from the signed sketch, their ends snapped onto the network
const allPts = roads.flatMap((r) => r.pts.map((p) => [p, r]));
const snap = (p, lim) => { let best = null, bd = lim; for (const [q] of allPts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } } return best || p; };
function smooth(pts) { let g = resample(pts, 0.02); for (let it = 0; it < 120; it++) { const nx = g.map((p) => p); for (let i = 1; i < g.length - 1; i++) nx[i] = [g[i][0] + 0.5 * ((g[i - 1][0] + g[i + 1][0]) / 2 - g[i][0]), g[i][1] + 0.5 * ((g[i - 1][1] + g[i + 1][1]) / 2 - g[i][1])]; g = nx; } return g; }
let hn = 0;
for (const v of HAND) for (const sk of (v.pts ? [{ p: v.pts }] : SKETCH.filter((r) => r.n === v.sketch).slice(0, v.first ? 1 : 9))) { const p = sk.p.map((q) => q.slice()); if (!v.free) { p[0] = snap(p[0], 0.35); if (v.endOnHand) { const want = p[p.length - 1].slice(); let bd = 1e9; for (const h of roads) if (h.hand && h.name === v.endOnHand) for (const q of h.pts) { const d = Math.hypot(q[0] - want[0], q[1] - want[1]); if (d < bd) { bd = d; p[p.length - 1] = q.slice(); } } } else if (!v.freeEnd) p[p.length - 1] = snap(p[p.length - 1], 0.35); } const g = v.straight ? resample(p, 0.02) : smooth(p); const joinOf = (q) => { const h = allPts.find(([w]) => w[0] === q[0] && w[1] === q[1]); return h ? h[1].id : null; };
  roads.push({ id: 'H' + String(++hn).padStart(3, '0'), name: v.name, osmName: '', cls: v.cls, kind: v.kind, oneway: false, lanes: v.lanes, level: v.level || 0, structure: v.structure || null, source: v.source, hand: true, scale: null, corridor: null, status: v.status || 'drive', why: v.why,
    lengthKm: r3(len(g)), minRadiusM: Math.round(Math.min(9999, minRadius(g))), radiusOk: true, groundM: [groundAt(g[0]), groundAt(g[g.length - 1])], osmWay: null, a: null, b: null, joins: [joinOf(p[0]), joinOf(p[p.length - 1])], cut: [null, null], pts: g.map((q) => [r3(q[0]), r3(q[1])]) }); }

// rule I6 again, now that the hand-drawn roads are in: an end that no hand-drawn road took is cut back too
{ const closed = new Set(CORRIDORS.filter((c) => c.status === 'closed').map((c) => c.id)); const hp = roads.filter((r) => r.hand).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]); let n = 0, km = 0;
  for (;;) { const deg = new Map(); for (const r of roads) if (!r.hand) for (const q of [r.a, r.b]) deg.set(q, (deg.get(q) || 0) + 1);
    const stub = (r) => !r.hand && !closed.has(r.corridor) && [[r.a, r.pts[0], r.cut[0]], [r.b, r.pts[r.pts.length - 1], r.cut[1]]].some(([q, p, cut]) => deg.get(q) === 1 && !cut && !atTerminus(p) && !hp.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 0.06));
    const bad = new Set(roads.filter(stub)); if (!bad.size) break; for (const r of bad) { n++; km += r.lengthKm; } const keep = roads.filter((r) => !bad.has(r)); roads.length = 0; roads.push(...keep); }
  console.log('stubs cut back after the hand-drawn roads:', n, 'pieces,', km.toFixed(2), 'km');
  const pts = roads.filter((r) => !r.hand).flatMap((r) => r.pts); for (const r of roads.filter((q) => q.hand && q.status !== 'closed')) for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) { if (EXITS.some((x) => Math.hypot(x.at[0] - e[0], x.at[1] - e[1]) < 0.05) || (HAND.find((v) => v.name === r.name) || {}).freeEnd || roads.some((h) => h.hand && h !== r && h.pts.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < 0.002))) continue; const d = Math.min(...pts.map((q) => Math.hypot(q[0] - e[0], q[1] - e[1]))); if (d > 0.03) console.log('  hand-drawn road end not on the network:', r.name, e.join(','), Math.round(d * 1000) + ' m'); } }

// ---------------------------------------------------------------- 5. joins to the pilot, closures at the edge, loose ends
const pilotEnds = base.roads.flatMap((r) => [[r.p[0], r], [r.p[r.p.length - 1], r]].concat(r.p.map((p) => [p, r])));
const joins = [], closures = [], loose = []; const handPts = roads.filter((r) => r.hand).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]);
for (const r of roads) for (const [end, tag] of [[0, r.cut[0]], [1, r.cut[1]]]) {
  const p = end === 0 ? r.pts[0] : r.pts[r.pts.length - 1];
  if (tag === 'pilot') { let best = null, bd = 1e9; for (const [q, pr] of pilotEnds) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = pr; } } joins.push({ road: r.id, name: r.name || r.osmName, at: p, pilotRoad: best ? best.n : '', gapM: Math.round(bd * 1000) }); }
  else if (tag === 'edge') { let best = null, bd = 0.7; for (const c of CLOSURES) { const d = Math.hypot(c[1] - p[0], c[2] - p[1]); if (d < bd) { bd = d; best = c; } } const shut = !best && r.status === 'closed' && (CORRIDORS.find((c) => c.id === r.corridor) || {}).arm; /* a shut bridge is drawn whole: its far end at the edge belongs to the closed arm at its mouth */ const arm = shut && CLOSURES.find((c) => c[0] === shut);
    closures.push({ road: r.id, name: r.name || r.osmName, cls: r.cls, at: p, kind: best ? best[4] : arm ? 'far end of a closed arm' : null, listed: best ? best[0] : arm ? arm[0] : null, how: best ? best[3] : arm ? arm[3] + '. The road is shut at its mouth and runs on into the backdrop' : null }); }
  else if (!r.hand) { const n = end === 0 ? r.a : r.b; if (junctionCount.get(n) !== 1 || atTerminus(p) || handPts.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 0.06)) continue; loose.push({ road: r.id, name: r.name || r.osmName, cls: r.cls, source: r.source, corridor: r.corridor, at: p }); }
}
// ends that are not stubs because they arrive somewhere: a walkable block (its streets take the road on in step 2) or a terminal forecourt
const destinations = []; for (const r of roads) { if (r.hand) continue; for (const [n, p, cut] of [[r.a, r.pts[0], r.cut[0]], [r.b, r.pts[r.pts.length - 1], r.cut[1]]]) if (!cut && junctionCount.get(n) === 1 && atTerminus(p)) destinations.push({ road: r.id, name: r.name || r.osmName, at: p, why: atBlock(p) ? 'ends at a walkable block' : 'ends at a terminal forecourt' }); }
// a closed side arm is not a road piece: it is a closure at the junction where the arm would leave (the closure stands 15 to 40 m up it)
for (const a of ARMS) { let best = null, bd = 0.6; for (const r of roads) for (const q of [r.pts[0], r.pts[r.pts.length - 1]]) { const d = Math.hypot(q[0] - a[1], q[1] - a[2]); if (d < bd) { bd = d; best = q; } } closures.push({ road: null, name: a[0], cls: 'arm', at: best || [a[1], a[2]], kind: 'arm', listed: a[0], how: a[3], atJunction: !!best }); }

// ---------------------------------------------------------------- 6. rail and Metro (outside the pilot; the pilot's are baked)
const METRO_LINES = [[/Yellow Line/, 'Yellow Line', '#f5c518'], [/Blue Line/, 'Blue Line', '#1e73be'], [/Airport Express/, 'Airport Express', '#f08a24'], [/Violet Line/, 'Violet Line', '#7b3fa0'], [/Pink Line/, 'Pink Line', '#e75480'], [/Rapid Metro/, 'Rapid Metro', '#2bb3a3']];
const railWays = readLines((t) => t.railway === 'rail' && !t.service && !(/Ahmedabad/.test(t.name || ''))); // the Metro is roads/metro.json (tools/roads_metro.mjs). The line to Rewari past the airport is not in the design
const rail = [], metro = []; const droppedLines = new Map();
for (const w of railWays) {
  const g = w.p.map((p) => realToGame(p)); if (g.some((q) => !q)) continue;
  const isMetro = w.tags.railway === 'subway'; const line = isMetro ? METRO_LINES.find(([re]) => re.test(w.tags.name || '')) : null;
  if (isMetro && line && line[1] === 'Pink Line' && !(w.tags.tunnel && w.p.filter((p) => inBox(p, [-3.4, -5.3, 2.9, -2.3])).length * 2 >= w.p.length)) { droppedLines.set('Pink Line outside its short stretch', (droppedLines.get('Pink Line outside its short stretch') || 0) + len(g)); continue; }
  if (isMetro && line && line[1] === 'Blue Line' && w.p.some((p) => inBox(p, [3.5, -2.0, 7.0, 1.2]) || inBox(p, [2.9, 0.2, 3.6, 1.05]))) { droppedLines.set('Blue Line: the Noida branch and the depot', (droppedLines.get('Blue Line: the Noida branch and the depot') || 0) + len(g)); continue; }
  if (isMetro && !line) { if (g.some((q) => inside(q, MAP_EDGE))) droppedLines.set(w.tags.name || '(no name)', (droppedLines.get(w.tags.name || '(no name)') || 0) + len(g)); continue; }
  const run = { id: w.id, tags: w.tags, g, n: w.n };
  for (const a1 of clip(run, MAP_EDGE, true, 'edge')) for (const b1 of clip(a1, PILOT, false, 'pilot')) {
    let gg = b1.g; const rigidAll = gg.every((q) => groundKind(gameToReal(q) || q) !== 'blended');
    if (!rigidAll) { gg = resample(gg, 0.03); const R = isMetro ? 200 : 300; for (let it = 0; it < 200; it++) { const nx = gg.map((p) => p); for (let i = 1; i < gg.length - 1; i++) { const lam = radius(gg[i - 1], gg[i], gg[i + 1]) * 1000 < R ? 0.5 : 0.05; nx[i] = [gg[i][0] + lam * ((gg[i - 1][0] + gg[i + 1][0]) / 2 - gg[i][0]), gg[i][1] + lam * ((gg[i - 1][1] + gg[i + 1][1]) / 2 - gg[i][1])]; } gg = nx; } }
    const level = w.tags.tunnel && w.tags.tunnel !== 'no' ? 'underground' : w.tags.bridge && w.tags.bridge !== 'no' ? 'elevated' : 'ground';
    if (isMetro && line[1] === 'Yellow Line' && !rigidAll && level !== 'underground') continue; // the viaduct beside MG Road is drawn by hand, below
    const rec = { osmWay: w.id, level, source: rigidAll ? 'real' : 'blended', lengthKm: r3(len(gg)), pts: gg.map((p) => [r3(p[0]), r3(p[1])]) };
    if (isMetro) metro.push({ line: line[1], color: line[2], ...rec }); else rail.push({ name: w.tags.name || '', usage: w.tags.usage || '', ...rec });
  }
}

// ---------------------------------------------------------------- 6b. water and green of the frame, carried through the warp (for the drawings and step 2)
{ const simp = (pts, tol) => { if (pts.length < 4) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]]; while (st.length) { const [a, b] = st.pop(); let bi = -1, bd = tol; const dx = pts[b][0] - pts[a][0], dy = pts[b][1] - pts[a][1], L = Math.hypot(dx, dy) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - pts[a][0]) * dy - (pts[i][1] - pts[a][1]) * dx) / L; if (d > bd) { bd = d; bi = i; } } if (bi > 0) { keep[bi] = 1; st.push([a, bi], [bi, b]); } } return pts.filter((_, i) => keep[i]); };
  const layers = { _doc: 'Water and green areas of the frame outside the pilot, from the frame_osm pin, carried through roads/warp.json into game km (x east, y north). For the road map drawings and the district sheets of step 2. Made by tools/roads_main.mjs.', water: [], green: [], closedLand: [] };
  for (const a of readAreas()) { const t = a.tags; const kind = t.natural === 'water' || t.waterway ? 'water' : t.landuse === 'forest' || t.natural === 'wood' || t.natural === 'scrub' || t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'golf_course' || t.leisure === 'nature_reserve' || t.boundary ? 'green' : t.landuse === 'military' || t.military || t.aeroway === 'aerodrome' ? 'closedLand' : null; if (!kind) continue;
    const g = a.rings[0].map((p) => realToGame(p)).filter((q) => q); if (g.length < 3) continue; if (!g.some((q) => inside(q, MAP_EDGE) && !inside(q, PILOT))) continue;
    let area = 0; for (let i = 0, j = g.length - 1; i < g.length; j = i++) area += g[j][0] * g[i][1] - g[i][0] * g[j][1]; if (Math.abs(area) / 2 < (kind === 'water' ? 0.0015 : 0.01)) continue;
    let far = 0, fd = 0; for (let i = 1; i < g.length; i++) { const d = Math.hypot(g[i][0] - g[0][0], g[i][1] - g[0][1]); if (d > fd) { fd = d; far = i; } } // a ring is simplified in two halves
    const ring = simp(g.slice(0, far + 1), 0.006).concat(simp(g.slice(far), 0.006).slice(1));
    layers[kind].push({ n: t.name || '', k: t.natural || t.landuse || t.leisure || t.aeroway || t.military || t.waterway || '', p: ring.map((q) => [r3(q[0]), r3(q[1])]) }); }
  fs.writeFileSync(path.join(roadsDir, 'frame_layers.json'), JSON.stringify(layers)); console.log('frame layers: water', layers.water.length, 'green', layers.green.length, 'closed land', layers.closedLand.length); }

// ---------------------------------------------------------------- 6c. plain bridges (owner, 2026-11-16)
// A flyover that does not fit at true scale is cut to a plain bridge: every carriageway of the corridor is raised for
// lengthKm, centred where the corridor crosses the railway. The pieces are split at the two bridge ends.
{ const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * rx, a[1] + t * ry] : null; };
  for (const B of PLAIN_BRIDGES) { const near = realToGame(B.realNear); const lines = roads.filter((r) => r.corridor === B.corridor && r.cls !== 'link' && !r.hand && r.pts.some((p) => Math.hypot(p[0] - near[0], p[1] - near[1]) < 0.4));
    const xs = []; for (const r of lines) for (const t of rail) for (let i = 1; i < r.pts.length; i++) for (let j = 1; j < t.pts.length; j++) { const x = segX(r.pts[i - 1], r.pts[i], t.pts[j - 1], t.pts[j]); if (x && Math.hypot(x[0] - near[0], x[1] - near[1]) < 0.4) xs.push(x); }
    if (B.over === 'point') { xs.length = 0; xs.push(near); }
    if (!xs.length) { console.log('  PLAIN BRIDGE NOT SET, no rail crossing found:', B.name); continue; }
    const X = [xs.reduce((a, p) => a + p[0], 0) / xs.length, xs.reduce((a, p) => a + p[1], 0) / xs.length], R = B.lengthKm / 2; let n = 0, km = 0;
    for (const r of lines) { const ins = r.pts.map((p) => Math.hypot(p[0] - X[0], p[1] - X[1]) <= R); if (!ins.some(Boolean)) continue;
      let parts = [], cur = { in: ins[0], pts: [r.pts[0]] };
      for (let i = 1; i < r.pts.length; i++) { if (ins[i] !== ins[i - 1]) { const a = r.pts[i - 1], b = r.pts[i]; let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; const q = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]; if ((Math.hypot(q[0] - X[0], q[1] - X[1]) <= R) === ins[i - 1]) lo = m; else hi = m; } let q = [r3(a[0] + (b[0] - a[0]) * lo), r3(a[1] + (b[1] - a[1]) * lo)]; const nearA = Math.hypot(q[0] - a[0], q[1] - a[1]) < 0.004, nearB = Math.hypot(q[0] - b[0], q[1] - b[1]) < 0.004; /* no splinter: a cut within 4 m of a point of the line is made at that point */ if (nearA) q = a; else if (nearB) q = b; if (!nearA) cur.pts.push(q); parts.push(cur); cur = { in: ins[i], pts: [q] }; if (nearB) continue; } cur.pts.push(r.pts[i]); }
      parts.push(cur); parts = parts.filter((q) => len(q.pts) > 0.001); if (!parts.length) continue;
      const subs = parts.map((q, k) => ({ ...r, id: k ? r.id + 'abcdef'[k] : r.id, pts: q.pts, lengthKm: r3(len(q.pts)), a: k ? `${r.id}:cut${k}` : r.a, b: k < parts.length - 1 ? `${r.id}:cut${k + 1}` : r.b, cut: [k ? null : r.cut[0], k < parts.length - 1 ? null : r.cut[1]],
        level: q.in ? 1 : 0, structure: q.in ? { kind: B.kind || 'rail bridge', heightM: B.heightM, name: B.name, lengthM: Math.round(B.lengthKm * 1000) } : null, minRadiusM: Math.round(Math.min(9999, minRadius(q.pts))), radiusOk: r.radiusOk || minRadius(q.pts) >= r.minRadiusM * 1.02 + 1 && minRadius(q.pts) >= (r.cls === 'link' ? LINK_MIN_R : CLASSES[r.cls].minR) * 0.9, groundM: [groundAt(q.pts[0]), groundAt(q.pts[q.pts.length - 1])] }));
      roads.splice(roads.indexOf(r), 1, ...subs); for (const q of subs) if (q.level) { n++; km += q.lengthKm; } }
    console.log('plain bridge:', B.name, 'at', X.map((v) => v.toFixed(3)).join(','), '| raised pieces', n, 'km', km.toFixed(2)); } }

// ---------------------------------------------------------------- 6d. the whole-network crossing check (rule I4 everywhere, not only near ramps)
const flatCrossings = []; { const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999 ? [a[0] + t * rx, a[1] + t * ry] : null; };
  const cell = 0.1, grid = new Map(); roads.forEach((r, k) => { if (r.hand) return; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; for (let x = Math.floor(Math.min(a[0], b[0]) / cell); x <= Math.floor(Math.max(a[0], b[0]) / cell); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / cell); y <= Math.floor(Math.max(a[1], b[1]) / cell); y++) { const key = x + '_' + y; if (!grid.has(key)) grid.set(key, []); grid.get(key).push([k, i]); } } });
  const seen = new Set(); for (const list of grid.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const [k1, i1] = list[a], [k2, i2] = list[b]; if (k1 === k2) continue; const A = roads[k1], B = roads[k2]; if (A.level !== B.level || A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue; const x = segX(A.pts[i1 - 1], A.pts[i1], B.pts[i2 - 1], B.pts[i2]); const key = Math.min(k1, k2) + '_' + Math.max(k1, k2); if (!x || seen.has(key)) continue; seen.add(key); flatCrossings.push({ at: [r3(x[0]), r3(x[1])], a: A.id, b: B.id, level: A.level, names: [A.name || A.osmName || A.cls, B.name || B.osmName || B.cls] }); }
  console.log('two pieces crossing at one level with no junction, whole network:', flatCrossings.length, flatCrossings.map((q) => q.at.join(',') + ' ' + q.names.join(' x ')).join('; ')); }

// ---------------------------------------------------------------- 7. write
const sum = (list, f) => { const m = {}; for (const r of list) { const k = f(r); m[k] = r3((m[k] || 0) + r.lengthKm); } return m; };
const byName = {}; for (const r of roads) { if (!r.corridor && !r.hand) continue; byName[r.name] = r3((byName[r.name] || 0) + r.lengthKm); }
const out = { _doc: 'THE MAIN ROAD NETWORK of the Kalesh map frame outside the built pilot, in game space (P2-186 step 1, with the edge, interchange and Metro round of 2026-11-16 executed). Positions are km from India Gate, x east, y north (game metres = km x 1000, z = -y). Rules: harness/design/map/roads/ROAD_RULES.md. Each road is one carriageway piece between two junctions, as OpenStreetMap draws it (a divided road is two one-way pieces). source: real = true-scale ground, the OSM line moved by its block shift only; blended = a real road re-drawn in squeezed ground; invented = no real line. status: open (in a walkable block), drive (drive-through), closed. level: 0 ground, 1 or 2 raised, -1 below. structure.heightM is a design value above or below the one ground until the elevation solve sets it. groundM is the one ground model (base/frame_dem.json) at both ends. The pilot is not in this file: its baked roads are kept exactly (data/pilot_centre, drawn from base/pilot_base.json); joins lists where a frame road meets the pilot outline. Made by tools/roads_main.mjs from the frame_osm pin and roads/warp.json.',
  made: new Date().toISOString().slice(0, 10), classes: CLASSES, corridors: CORRIDORS.map((c) => ({ id: c.id, name: c.name, osmNames: c.re.source, realBox: c.box, note: c.note, status: c.status || null })),
  stats: { roads: roads.length, km: r3(roads.reduce((a, r) => a + r.lengthKm, 0)), kmBySource: sum(roads, (r) => r.source), kmByClass: sum(roads, (r) => r.cls), kmByStatus: sum(roads, (r) => r.status), kmRaised: r3(roads.filter((r) => r.level > 0).reduce((a, r) => a + r.lengthKm, 0)), kmBelow: r3(roads.filter((r) => r.level < 0).reduce((a, r) => a + r.lengthKm, 0)),
    tightCurves: roads.filter((r) => !r.radiusOk).length, sameLevelCrossings: flatCrossings.length, corridorCarriagewayKm: byName, railKm: r3(rail.reduce((a, r) => a + r.lengthKm, 0)) },
  roads, centreLines, singleRoads: singleNotes, stitchJunctions: stitchNotes, flatCrossings, joins, closures, loose, destinations, rail, metroNote: 'The Metro layer is roads/metro.json (tools/roads_metro.mjs): one chain per line, the pilot included.', droppedMajor: [...droppedMajor].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ road: k, km: r3(v) })), droppedMetro: [...droppedLines].map(([k, v]) => ({ line: k, km: r3(v) })) };
fs.writeFileSync(process.env.ROADS_OUT || path.join(roadsDir, 'main_network.json'), JSON.stringify(out)); // ROADS_OUT: debug only
console.log(JSON.stringify(out.stats));
if (process.argv.includes('--loose')) { for (const l of loose) console.log('  loose', l.cls.padEnd(10), l.source.padEnd(8), l.at.map((v) => v.toFixed(2)).join(','), l.name); for (const c of closures) console.log('  closure', c.cls.padEnd(10), c.at.map((v) => v.toFixed(2)).join(','), c.name, '|', c.listed || 'UNLISTED'); }
console.log('pilot joins:', joins.length, 'worst gap m:', Math.max(...joins.map((j) => j.gapM)), '| edge closures:', closures.length, 'unlisted:', closures.filter((c) => !c.listed).length, '| loose ends:', loose.length);
console.log('dropped major roads in blended ground (km of carriageway):', out.droppedMajor.slice(0, 25).map((d) => d.road + ' ' + d.km).join('; '));
console.log('tight curves:', roads.filter((r) => !r.radiusOk).map((r) => `${r.id} ${r.name || r.osmName} ${r.cls} R${r.minRadiusM}`).slice(0, 30).join('; '));
