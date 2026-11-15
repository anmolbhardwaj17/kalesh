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
  { id: 'mathura', name: 'Mathura Road', re: /^Mathura Road$|Jangpura Road Flyover/, box: [0.9, -4.4, 2.7, -0.4], note: 'Nizamuddin south to the works barricade' },
  { id: 'ring_river', name: 'Ring Road', re: /^Mahatma Gandhi Marg$/, box: [1.9, -4.0, 3.4, -2.0], note: 'Sarai Kale Khan south to the flyover under repair' },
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
  { name: 'MG Road', kind: 'fast', cls: 'trunk', lanes: 2, pts: [[-6.6, -6.75], [-6.9, -7.05], [-7.3, -7.22], [-7.52, -6.98]], source: 'blended', why: 'MG Road meets NH-48 at IFFCO Chowk. The real junction is 2.5 km further out and is pulled in, like MG Road itself' },
  { name: 'Airport perimeter road', kind: 'street', cls: 'tertiary', lanes: 1, pts: airportPerimeterRoad(), free: true, source: 'invented', status: 'closed', why: 'Inside the airport wall, 90 m from it. Open only in M38 (set AR-S1). The airport is designed, with the real one as its reference' },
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
  { box: [-0.365, -5.12, -0.15, -4.975], links: true, why: 'the slips east of the South Extension junction: the Ring Road arm east of it is closed, so nothing runs on past the junction (rule I6)' },
];

// ---------------------------------------------------------------- 1. read and carry through the warp
const HW = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;
const minorRe = CORRIDORS.find((c) => c.minor).re;
const ways = readLines((t) => t.highway && (HW.test(t.highway) || ((t.highway === 'residential' || t.highway === 'unclassified') && minorRe.test(t.name || ''))) && t.access !== 'private' && t.access !== 'no');
console.log('OSM ways read:', ways.length);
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
      if (EXCLUDE.some((x) => (!x.links || isLink(w.tags)) && run.real.some((p) => inBox(p, x.box))) || DROP_NAMES.test(w.tags.name || '')) { s = i; continue; }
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
edges.forEach((e, k) => { for (const [n, end] of [[e.n[0], 0], [e.n[e.n.length - 1], 1]]) { if (!inc.has(n)) inc.set(n, []); inc.get(n).push([k, end]); } });
const nb = (k, end) => { const g = edges[k].g; return end === 0 ? g[1] : g[g.length - 2]; };
const radius = (a, p, b) => { const A = Math.hypot(p[0] - a[0], p[1] - a[1]), B = Math.hypot(b[0] - p[0], b[1] - p[1]), C = Math.hypot(b[0] - a[0], b[1] - a[1]); const area = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (p[1] - a[1])) / 2; return area < 1e-12 ? 1e9 : (A * B * C) / (4 * area); };
const through = (n) => { // the pair of edges that run straight on through a node, or null
  const list = inc.get(n) || []; if (list.length < 2) return null; let best = null, bc = -0.8; const p = nodePos.get(n);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = nb(...list[i]), b = nb(...list[j]); const ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1]; const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1); if (c < bc) { bc = c; best = [list[i], list[j]]; } }
  return best;
};
for (let it = 0; it < 1400; it++) {
  for (const e of edges) { if (e.rigid || e.stitch || e.still) continue; const g = e.g; const next = g.map((p) => p);
    for (let i = 1; i < g.length - 1; i++) { const R = radius(g[i - 1], g[i], g[i + 1]) * 1000; const lam = R < e.minR * 1.15 ? 0.5 : e.lam; next[i] = [g[i][0] + lam * ((g[i - 1][0] + g[i + 1][0]) / 2 - g[i][0]), g[i][1] + lam * ((g[i - 1][1] + g[i + 1][1]) / 2 - g[i][1])]; }
    // clamp the first points onto the straight-on line of a fixed neighbour
    for (const [end, n] of [[0, e.n[0]], [1, e.n[e.n.length - 1]]]) { if (!nodeFixed.get(n) || g.length < 4) continue; let from = null; if (/^pilot:/.test(n)) from = end === 0 ? e.dirStart : e.dirEnd; else { const t = through(n); const k = edges.indexOf(e); if (t) { const other = t[0][0] === k && t[0][1] === end ? t[1] : t[1][0] === k && t[1][1] === end ? t[0] : null; if (other) from = nb(...other); } }
      if (!from) continue; const p0 = nodePos.get(n); const dx = p0[0] - from[0], dy = p0[1] - from[1]; const dl = Math.hypot(dx, dy) || 1; const i1 = end === 0 ? 1 : g.length - 2; const d1 = Math.hypot(g[i1][0] - p0[0], g[i1][1] - p0[1]); const tgt = [p0[0] + (dx / dl) * d1, p0[1] + (dy / dl) * d1]; next[i1] = [0.5 * next[i1][0] + 0.5 * tgt[0], 0.5 * next[i1][1] + 0.5 * tgt[1]]; }
    e.g = next; }
  // free junction nodes follow the pair of edges that runs straight on through them
  for (const [n, list] of inc) { if (nodeFixed.get(n)) continue; const t = through(n); if (!t) continue; const a = nb(...t[0]), b = nb(...t[1]); const p = nodePos.get(n); const q = [p[0] + 0.3 * ((a[0] + b[0]) / 2 - p[0]), p[1] + 0.3 * ((a[1] + b[1]) / 2 - p[1])]; nodePos.set(n, q); for (const [k, end] of list) { const g = edges[k].g; if (end === 0) g[0] = q; else g[g.length - 1] = q; } }
}
// Twin carriageways: still open. Squeezed ground pulls the two carriageways of one road towards each other, and each is
// re-drawn on its own, so in two places they cross (the check reports them as I4). A first try on 2026-11-16 pushed each
// carriageway to the left of its direction of travel at the class spacing: it took tight curves from 16 to 24 and added
// crossings on the Barapullah decks, so it was taken out. The right fix is to re-draw ONE centre line per road in squeezed
// ground and set both carriageways off it (STEP1_DONE.md, open problems).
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
    oneway, lanes, level, structure, source: e.rigid || e.still ? 'real' : 'blended', ...(e.stitch ? { stitch: true } : {}), scale: e.rigid ? 1 : r3(sc.min), corridor: e.corridor, status,
    lengthKm: r3(len(e.g)), minRadiusM: Math.round(Math.min(9999, minRadius(e.g))), radiusOk: e.rigid || minRadius(e.g) >= e.minR * 0.9, groundM: [groundAt(e.g[0]), groundAt(e.g[e.g.length - 1])],
    osmWay: e.id, a: e.n[0], b: e.n[e.n.length - 1], cut: [e.cutStart || null, e.cutEnd || null], pts: e.g.map((p) => [r3(p[0]), r3(p[1])]) });
});
// invented roads from the signed sketch, their ends snapped onto the network
const allPts = roads.flatMap((r) => r.pts.map((p) => [p, r]));
const snap = (p, lim) => { let best = null, bd = lim; for (const [q] of allPts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } } return best || p; };
function smooth(pts) { let g = resample(pts, 0.02); for (let it = 0; it < 120; it++) { const nx = g.map((p) => p); for (let i = 1; i < g.length - 1; i++) nx[i] = [g[i][0] + 0.5 * ((g[i - 1][0] + g[i + 1][0]) / 2 - g[i][0]), g[i][1] + 0.5 * ((g[i - 1][1] + g[i + 1][1]) / 2 - g[i][1])]; g = nx; } return g; }
let hn = 0;
for (const v of HAND) for (const sk of (v.pts ? [{ p: v.pts }] : SKETCH.filter((r) => r.n === v.sketch).slice(0, v.first ? 1 : 9))) { const p = sk.p.map((q) => q.slice()); if (!v.free) { p[0] = snap(p[0], 0.35); if (!v.freeEnd) p[p.length - 1] = snap(p[p.length - 1], 0.35); } const g = smooth(p); const joinOf = (q) => { const h = allPts.find(([w]) => w[0] === q[0] && w[1] === q[1]); return h ? h[1].id : null; };
  roads.push({ id: 'H' + String(++hn).padStart(3, '0'), name: v.name, osmName: '', cls: v.cls, kind: v.kind, oneway: false, lanes: v.lanes, level: 0, structure: null, source: v.source, hand: true, scale: null, corridor: null, status: v.status || 'drive', why: v.why,
    lengthKm: r3(len(g)), minRadiusM: Math.round(Math.min(9999, minRadius(g))), radiusOk: true, groundM: [groundAt(g[0]), groundAt(g[g.length - 1])], osmWay: null, a: null, b: null, joins: [joinOf(p[0]), joinOf(p[p.length - 1])], cut: [null, null], pts: g.map((q) => [r3(q[0]), r3(q[1])]) }); }

// rule I6 again, now that the hand-drawn roads are in: an end that no hand-drawn road took is cut back too
{ const closed = new Set(CORRIDORS.filter((c) => c.status === 'closed').map((c) => c.id)); const hp = roads.filter((r) => r.hand).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]); let n = 0, km = 0;
  for (;;) { const deg = new Map(); for (const r of roads) if (!r.hand) for (const q of [r.a, r.b]) deg.set(q, (deg.get(q) || 0) + 1);
    const stub = (r) => !r.hand && !closed.has(r.corridor) && [[r.a, r.pts[0], r.cut[0]], [r.b, r.pts[r.pts.length - 1], r.cut[1]]].some(([q, p, cut]) => deg.get(q) === 1 && !cut && !atTerminus(p) && !hp.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 0.06));
    const bad = new Set(roads.filter(stub)); if (!bad.size) break; for (const r of bad) { n++; km += r.lengthKm; } const keep = roads.filter((r) => !bad.has(r)); roads.length = 0; roads.push(...keep); }
  console.log('stubs cut back after the hand-drawn roads:', n, 'pieces,', km.toFixed(2), 'km');
  const pts = roads.filter((r) => !r.hand).flatMap((r) => r.pts); for (const r of roads.filter((q) => q.hand && q.status !== 'closed')) for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) { if (EXITS.some((x) => Math.hypot(x.at[0] - e[0], x.at[1] - e[1]) < 0.05) || (HAND.find((v) => v.name === r.name) || {}).freeEnd) continue; const d = Math.min(...pts.map((q) => Math.hypot(q[0] - e[0], q[1] - e[1]))); if (d > 0.03) console.log('  hand-drawn road end not on the network:', r.name, e.join(','), Math.round(d * 1000) + ' m'); } }

// ---------------------------------------------------------------- 5. joins to the pilot, closures at the edge, loose ends
const pilotEnds = base.roads.flatMap((r) => [[r.p[0], r], [r.p[r.p.length - 1], r]].concat(r.p.map((p) => [p, r])));
const joins = [], closures = [], loose = []; const handPts = roads.filter((r) => r.hand).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]);
for (const r of roads) for (const [end, tag] of [[0, r.cut[0]], [1, r.cut[1]]]) {
  const p = end === 0 ? r.pts[0] : r.pts[r.pts.length - 1];
  if (tag === 'pilot') { let best = null, bd = 1e9; for (const [q, pr] of pilotEnds) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = pr; } } joins.push({ road: r.id, name: r.name || r.osmName, at: p, pilotRoad: best ? best.n : '', gapM: Math.round(bd * 1000) }); }
  else if (tag === 'edge') { let best = null, bd = 0.7; for (const c of CLOSURES) { const d = Math.hypot(c[1] - p[0], c[2] - p[1]); if (d < bd) { bd = d; best = c; } } closures.push({ road: r.id, name: r.name || r.osmName, cls: r.cls, at: p, kind: best ? best[4] : null, listed: best ? best[0] : null, how: best ? best[3] : null }); }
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

// ---------------------------------------------------------------- 7. write
const sum = (list, f) => { const m = {}; for (const r of list) { const k = f(r); m[k] = r3((m[k] || 0) + r.lengthKm); } return m; };
const byName = {}; for (const r of roads) { if (!r.corridor && !r.hand) continue; byName[r.name] = r3((byName[r.name] || 0) + r.lengthKm); }
const out = { _doc: 'THE MAIN ROAD NETWORK of the Kalesh map frame outside the built pilot, in game space (P2-186 step 1, with the edge, interchange and Metro round of 2026-11-16 executed). Positions are km from India Gate, x east, y north (game metres = km x 1000, z = -y). Rules: harness/design/map/roads/ROAD_RULES.md. Each road is one carriageway piece between two junctions, as OpenStreetMap draws it (a divided road is two one-way pieces). source: real = true-scale ground, the OSM line moved by its block shift only; blended = a real road re-drawn in squeezed ground; invented = no real line. status: open (in a walkable block), drive (drive-through), closed. level: 0 ground, 1 or 2 raised, -1 below. structure.heightM is a design value above or below the one ground until the elevation solve sets it. groundM is the one ground model (base/frame_dem.json) at both ends. The pilot is not in this file: its baked roads are kept exactly (data/pilot_centre, drawn from base/pilot_base.json); joins lists where a frame road meets the pilot outline. Made by tools/roads_main.mjs from the frame_osm pin and roads/warp.json.',
  made: new Date().toISOString().slice(0, 10), classes: CLASSES, corridors: CORRIDORS.map((c) => ({ id: c.id, name: c.name, osmNames: c.re.source, realBox: c.box, note: c.note, status: c.status || null })),
  stats: { roads: roads.length, km: r3(roads.reduce((a, r) => a + r.lengthKm, 0)), kmBySource: sum(roads, (r) => r.source), kmByClass: sum(roads, (r) => r.cls), kmByStatus: sum(roads, (r) => r.status), kmRaised: r3(roads.filter((r) => r.level > 0).reduce((a, r) => a + r.lengthKm, 0)), kmBelow: r3(roads.filter((r) => r.level < 0).reduce((a, r) => a + r.lengthKm, 0)),
    tightCurves: roads.filter((r) => !r.radiusOk).length, corridorCarriagewayKm: byName, railKm: r3(rail.reduce((a, r) => a + r.lengthKm, 0)) },
  roads, joins, closures, loose, destinations, rail, metroNote: 'The Metro layer is roads/metro.json (tools/roads_metro.mjs): one chain per line, the pilot included.', droppedMajor: [...droppedMajor].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ road: k, km: r3(v) })), droppedMetro: [...droppedLines].map(([k, v]) => ({ line: k, km: r3(v) })) };
fs.writeFileSync(path.join(roadsDir, 'main_network.json'), JSON.stringify(out));
console.log(JSON.stringify(out.stats));
if (process.argv.includes('--loose')) { for (const l of loose) console.log('  loose', l.cls.padEnd(10), l.source.padEnd(8), l.at.map((v) => v.toFixed(2)).join(','), l.name); for (const c of closures) console.log('  closure', c.cls.padEnd(10), c.at.map((v) => v.toFixed(2)).join(','), c.name, '|', c.listed || 'UNLISTED'); }
console.log('pilot joins:', joins.length, 'worst gap m:', Math.max(...joins.map((j) => j.gapM)), '| edge closures:', closures.length, 'unlisted:', closures.filter((c) => !c.listed).length, '| loose ends:', loose.length);
console.log('dropped major roads in blended ground (km of carriageway):', out.droppedMajor.slice(0, 25).map((d) => d.road + ' ' + d.km).join('; '));
console.log('tight curves:', roads.filter((r) => !r.radiusOk).map((r) => `${r.id} ${r.name || r.osmName} ${r.cls} R${r.minRadiusM}`).slice(0, 30).join('; '));
