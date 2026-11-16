// P2-186 step 3: DRIVE TIMES on the final road map (roads/final_network.json), with the one-way sense and who may use what.
// Every mission leg of STAGE3_PLAY.md by its vehicle, the timed trips, Bittu's day, the chase loops. Beside each: the number of the design (tools/route.mjs on the
// signed sketch, one-way rules ignored), so every miss can be seen. Speeds are the average speeds in traffic of STAGE3_PLAY.md (tools/world.mjs SPEED), by road kind.
// Writes roads/drive_times.json and roads/drive_times.png. Run: node harness/design/map/tools/roads_times.mjs <draft n>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, save } from './svg.mjs';
import { MISSIONS, TRIPS } from './design_play.mjs';
import { SPEED, playPos } from './world.mjs';
import { buildRouter } from './route.mjs';
import { edgePolygon } from './roads_edge_data.mjs';

const ver = process.argv[2] || '20';
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const F = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/final_network.json'), 'utf8'));
const P = F.pieces, N = F.nodes;
const at = N.map(() => []); P.forEach((e, i) => { e.i = i; at[e.a].push(i); at[e.b].push(i); });
const LANEISH = new Set(['lane', 'bazaar street', 'village lane', 'ghat road', 'farm track']);
// who may use a piece on this leg. opts.set: a mission may use its set. opts.allow: patterns opened for this leg. opts.carLanes: a car in lanes of 3 m and more (a mission's own rule)
const may = (e, veh, o) => { if (e.access[veh]) return true; if (o.set && e.status === 'set' && e.pattern !== 'closed deck') return true; if (o.allow && o.allow.has(e.pattern) && (e.status === 'open' || e.status === 'drive')) return true; if (o.carLanes && veh === 'car' && (e.status === 'open' || e.status === 'drive') && LANEISH.has(e.pattern) && e.widthM >= 2.9) return true; return false; };
const minutes = (e, veh, km) => { if (veh === 'foot') return (km / (3.8 * 3.6)) * 60; /* on foot: a jog on any piece (P2-205) */ const k = e.kind === 'fast' ? 'fast' : e.kind; return (km / SPEED[k][veh]) * 60; };
// spatial index of pieces
const grid = new Map(); for (const e of P) for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i]; const x0 = Math.floor(Math.min(a[0], b[0]) / 0.1), x1 = Math.floor(Math.max(a[0], b[0]) / 0.1), y0 = Math.floor(Math.min(a[1], b[1]) / 0.1), y1 = Math.floor(Math.max(a[1], b[1]) / 0.1); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = x + '_' + y; if (!grid.has(c)) grid.set(c, []); grid.get(c).push([e.i, i]); } }
function snapAll(p, veh, o, lim = 0.45) { let best = null; const all = new Map(); const R = Math.ceil(lim / 0.1); const cx = Math.floor(p[0] / 0.1), cy = Math.floor(p[1] / 0.1);
  for (let x = cx - R; x <= cx + R; x++) for (let y = cy - R; y <= cy + R; y++) for (const [ei, i] of grid.get(x + '_' + y) || []) { const e = P[ei]; if (!may(e, veh, o)) continue; const a = e.pts[i - 1], b = e.pts[i]; const L = dist(a, b) || 1e-9; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L))); const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; const d = dist(p, q); if (d < lim) { if (!best || d < best.d) best = { e, i, t, q, d }; const c0 = all.get(e.i); if (!c0 || d < c0.d) all.set(e.i, { e, i, t, q, d }); } }
  if (!best) return [];
  // a place on a divided road is on both carriageways: every piece within 45 m of the nearest one is a way to it (at most five)
  return [...all.values()].filter((c) => c.d <= best.d + 0.045).sort((a, b) => a.d - b.d).slice(0, 5).map((c) => { const e = c.e; let s = 0; for (let k = 1; k < c.i; k++) s += dist(e.pts[k - 1], e.pts[k]); s += dist(e.pts[c.i - 1], c.q); return { ...c, s, rest: Math.max(0, e.km - s) }; }); }
function route(pa, pb, veh, o = {}) { let As = snapAll(pa, veh, o), Bs = snapAll(pb, veh, o); if (!As.length) As = snapAll(pa, veh, o, 1.0); if (!Bs.length) Bs = snapAll(pb, veh, o, 1.0); /* a place no road of this vehicle comes near (a village no car enters): the leg ends at the nearest road, and snapM says how far that is */ let best = null; for (const A of As) for (const B of Bs) { const r = route1(A, B, veh, o); if (r && (!best || r.min < best.min)) best = r; } return best; }
const dcache = new Map();
function route1(A, B, veh, o) {
  const D = new Float64Array(N.length).fill(Infinity), prev = new Int32Array(N.length).fill(-1), pe = new Int32Array(N.length).fill(-1);
  const heap = []; const push = (c, n) => { heap.push([c, n]); let i = heap.length - 1; while (i > 0) { const p2 = (i - 1) >> 1; if (heap[p2][0] <= heap[i][0]) break; [heap[p2], heap[i]] = [heap[i], heap[p2]]; i = p2; } };
  const pop = () => { const t = heap[0]; const l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const twoWay = (e) => !e.oneway || veh === 'foot';
  // leave the start point along its piece
  D[A.e.b] = minutes(A.e, veh, A.rest); push(D[A.e.b], A.e.b); if (twoWay(A.e)) { const c = minutes(A.e, veh, A.s); if (c < D[A.e.a]) { D[A.e.a] = c; push(c, A.e.a); } }
  let direct = null; if (A.e === B.e && (B.s >= A.s || twoWay(A.e))) direct = minutes(A.e, veh, Math.abs(B.s - A.s));
  while (heap.length) { const [c, u] = pop(); if (c > D[u]) continue; for (const ei of at[u]) { const e = P[ei]; if (!may(e, veh, o)) continue; if (o.avoid && o.avoid(e)) continue; const fwd = e.a === u; if (!fwd && !twoWay(e)) continue; if (e.a === e.b) continue; const v = fwd ? e.b : e.a; const nc = c + minutes(e, veh, e.km); if (nc < D[v]) { D[v] = nc; prev[v] = u; pe[v] = ei; push(nc, v); } } }
  const viaA = D[B.e.a] + minutes(B.e, veh, B.s), viaB = twoWay(B.e) ? D[B.e.b] + minutes(B.e, veh, B.rest) : Infinity; let best = Math.min(viaA, viaB); let end = viaA <= viaB ? B.e.a : B.e.b;
  if (direct != null && direct <= best) return { min: direct, km: Math.abs(B.s - A.s), line: [A.q, B.q], snapM: [Math.round(A.d * 1000), Math.round(B.d * 1000)], names: [A.e.name || A.e.realName || ''], kinds: { [A.e.kind]: Math.abs(B.s - A.s) }, pieces: [A.e.i] };
  if (!isFinite(best)) return null;
  const order = []; for (let u = end; prev[u] >= 0 || pe[u] >= 0; u = prev[u]) { if (pe[u] < 0) break; order.unshift([P[pe[u]], prev[u]]); if (prev[u] < 0) break; }
  let km = (end === B.e.a ? B.s : B.rest), line = []; const kinds = {}; const names = [];
  const first = order.length ? order[0][1] : end; km += first === A.e.b ? A.rest : A.s; kinds[A.e.kind] = (kinds[A.e.kind] || 0) + (first === A.e.b ? A.rest : A.s); kinds[B.e.kind] = (kinds[B.e.kind] || 0) + (end === B.e.a ? B.s : B.rest);
  line.push(A.q, N[first]);
  for (const [e, from] of order) { km += e.km; kinds[e.kind] = (kinds[e.kind] || 0) + e.km; const pts = e.a === from ? e.pts : e.pts.slice().reverse(); for (const q of pts) line.push(q); const nm = e.name || e.realName; if (nm && names[names.length - 1] !== nm) names.push(nm); }
  line.push(B.q);
  return { min: best, km, line, snapM: [Math.round(A.d * 1000), Math.round(B.d * 1000)], names, kinds, pieces: [A.e.i, ...order.map(([e]) => e.i), B.e.i] };
}
const RD = buildRouter('new'); const design = (a, b, v) => { try { const r = RD.route(a, b, v); return r ? { km: r1(r.km), min: r1(r.min) } : null; } catch { return null; } };

// ---------------------------------------------------------------- mission legs
const LEG_OPTS = { M61: { allow: new Set(['ceremonial avenue']) }, M67: { allow: new Set(['walking street']) } };
const legs = [];
for (const m of MISSIONS) m.legs.forEach(([a, b, veh, what], k) => { const o = { set: true, ...(LEG_OPTS[m.id] || {}) }; let r = route(playPos(a), playPos(b), veh, o); let note = '';
  if (veh === 'car' && (!r || Math.max(...r.snapM) > 120)) { const r2x = route(playPos(a), playPos(b), veh, { ...o, carLanes: true }); if (r2x && (!r || Math.max(...r2x.snapM) < Math.max(...r.snapM))) { r = r2x; note = 'the car uses lanes of 3 m and more on this leg (a mission rule, not free roam)'; } }
  const d = design(a, b, veh);
  legs.push({ mission: m.id, title: m.title, lead: m.lead, leg: k + 1, what, from: a, to: b, vehicle: veh, kindsKm: r ? Object.fromEntries(Object.entries(r.kinds).map(([kd, km]) => [kd, r2(km)])) : null, designKm: d ? d.km : null, designMin: d ? d.min : null, km: r ? r2(r.km) : null, min: r ? r1(r.min) : null, snapM: r ? r.snapM : null, via: r ? r.names.slice(0, 7) : [], note, line: r ? r.line.filter((_, i) => i % 2 === 0 || i === r.line.length - 1).map((q) => [r3(q[0]), r3(q[1])]) : null }); });
// ---------------------------------------------------------------- the timed trips, by car, scooter and auto
// P2-215: where a car stops when a trip ends in a place no car enters. The village chowk of Hauz Khas is on a village lane: a car stops at the village gate on the Hauz Khas road.
// Without this the car is sent to the nearest road it may use, and since the Outer Ring Road that is a point across the park and the tank.
const CAR_STOP = { hkv: 'hk_gate' }; const stopOf = (id, v) => playPos(v === 'car' && CAR_STOP[id] ? CAR_STOP[id] : id);
const trips = TRIPS.map(([a, b, label]) => { const row = { label, from: a, to: b }; for (const v of ['car', 'scooter', 'auto']) { const r = route(stopOf(a, v), stopOf(b, v), v, {}); const d = design(a, b, v); row[v] = { designKm: d ? d.km : null, designMin: d ? d.min : null, km: r ? r2(r.km) : null, min: r ? r1(r.min) : null }; if (v === 'car') { row.kindsKm = r ? Object.fromEntries(Object.entries(r.kinds).map(([k, km]) => [k, r2(km)])) : null; row.via = r ? r.names.slice(0, 8) : []; row.line = r ? r.line.filter((_, i) => i % 3 === 0 || i === r.line.length - 1).map((q) => [r3(q[0]), r3(q[1])]) : null; row.snapM = r ? r.snapM : null; } } return row; });
// the same trips the other way: a one-way city is not the same both ways
const back = TRIPS.slice(0, 4).map(([a, b, label]) => { const r = route(stopOf(b, 'car'), stopOf(a, 'car'), 'car', {}); const ra = route(playPos(b), playPos(a), 'auto', {}); return { label: label + ', the way back', car: r ? { km: r2(r.km), min: r1(r.min) } : null, auto: ra ? { km: r2(ra.km), min: r1(ra.min) } : null }; });
// ---------------------------------------------------------------- loops: [name, design length text, vehicle, the points it passes]
const W = (id) => playPos(id);
const LOOPS = [
  ['CP Inner Circle, one lap', '0.8 km', 'car', [[-0.95, 2.36], [-0.82, 2.2], [-0.95, 2.07], [-1.08, 2.2], [-0.95, 2.36]]],
  ['CP Outer Circle, one lap', '2.0 km', 'car', [[-0.95, 2.52], [-0.64, 2.21], [-0.95, 1.9], [-1.26, 2.21], [-0.95, 2.52]]],
  ['India Gate hexagon, one lap', 'about 2.1 km', 'car', [[0, 0.34], [0.3, 0.17], [0.3, -0.17], [0, -0.34], [-0.3, -0.17], [-0.3, 0.17], [0, 0.34]]],
  ['Station over and under', 'about 3.5 km', 'car', [W('ajmeri'), W('pahar'), W('minto'), W('ajmeri')]],
  ['ITO figure of eight', 'about 5 km', 'car', [W('ito'), W('ip'), W('bridge_w'), W('ring_pm'), W('tunnel_w'), W('mandi'), W('ito')]],
  ['Old city wall', 'about 7.4 km', 'car', [W('delhi_gate'), W('ajmeri'), W('ods_x'), W('yard'), W('redfort'), W('delhi_gate')]],
  ['River loop, north', 'about 10 km', 'car', [W('bridge_w'), W('bridge_e'), [3.5, 2.45], [3.45, 4.2], W('loha_e'), W('loha_w'), [1.7, 3.6], W('bridge_w')]],
  ['Airport loop', 'about 8 km', 'car', [W('dk'), W('MAH'), W('t3'), W('MAH'), W('dk')]],
  ['The spine', 'about 23 km', 'car', [W('skk'), W('ina'), W('dk'), W('gyarah'), W('vijay'), W('ig'), W('ring_pm'), W('skk')]],
  ['The far loop', '19 km', 'car', [W('dk'), W('border'), W('hub'), W('mallmile'), W('qutub'), W('hk_gate'), W('aiims'), W('dk')]],
  ['The far loop with the airport', '24 km', 'car', [W('dk'), W('t3'), W('border'), W('hub'), W('mallmile'), W('qutub'), W('hk_gate'), W('aiims'), W('dk')]],
  ['The Ridge run, one way', '5.4 km', 'car', [W('statue'), W('ridge_s')]],
  ['The Ridge run as a loop', 'about 11 km', 'car', [W('statue'), W('ridge_s'), W('gyarah'), W('talkatora'), W('rml'), W('statue')]],
  ['East loop L1', '4 km of new road', 'car', [W('bridge_e'), [4.28, 1.25], [4.94, 0.6], [4.2, -0.66], W('nizbr_e'), W('nizbr_w')]],
  ["Bittu's day by auto: home, ITO, CP, the station, the Red Fort stand, India Gate, home", 'about 20 km', 'auto', [W('home'), W('ito'), W('cp_stand'), W('ndls'), W('cc_stand'), W('ig'), W('home')]],
];
const loopPieces = new Map(); // P2-205: the pieces each loop drives on (for the side streets of the east loop, below)
const loops = LOOPS.map(([name, designText, veh, pts]) => { let km = 0, min = 0, ok = true; const line = []; const parts = []; const used = new Set(); for (let i = 1; i < pts.length; i++) { const r = route(pts[i - 1], pts[i], veh, {}); if (!r) { ok = false; parts.push(null); continue; } km += r.km; min += r.min; parts.push(r1(r.min)); for (const q of r.line) line.push([r3(q[0]), r3(q[1])]); for (const pi of r.pieces) used.add(pi); } loopPieces.set(name, used); return { name, design: designText, vehicle: veh, km: ok ? r2(km) : null, min: ok ? r1(min) : null, legsMin: parts, line: line.filter((_, i) => i % 3 === 0) }; });
// the M01 pair: the gali against the main road
const m01 = { gali: route(playPos('jm_turn'), playPos('ndls'), 'auto', {}), main: route(playPos('jm_turn'), playPos('ndls'), 'auto', { avoid: (e) => e.kind === 'lane' && !/Netaji Subhash|Asaf Ali|Ajmeri|Chelmsford|Ring Road/.test(e.name || '') && e.pattern !== 'forecourt road' && e.pattern !== 'u-turn gap' }) };

// ---------------------------------------------------------------- on foot and by boat (P2-205): the foot routes of M30, M47 and M48 and the boat line of M52
// On foot: the speeds of GAME.md "Movement and camera feel": walk 1.6 m/s, jog 3.8 m/s, sprint 6.5 m/s for 8 s of stamina that comes back in 5 s.
// A chase is timed at the chase pace: 8 s of sprint and 5 s of jog while the stamina comes back, 71 m in 13 s (19.7 km/h). min is the time at a jog, the pace of a
// player who runs without sprinting. A part is a street part (the router on final_network.json, foot access, both ways), a foot layer of the map (a subway, a foot
// bridge) or a line of the design inside a set (the roofs of parked trains, the tracks of a yard), each with what it is.
// By boat: no boat speed is in GAME.md yet (the boats are built for M52 only, P11-007). The line is the shortest way through the river water of the map
// (frame_layers.json, 10 m cells, pulled straight where the water allows). The speeds are planning numbers for P11-007 to set: a fisherman's boat with an outboard,
// upstream at night, 20 km/h on average; a police boat 35 km/h. Both are game paces (the auto averages 18 to 60 km/h by road kind).
const FOOT = { walk: 1.6 * 3.6, jog: 3.8 * 3.6, chase: ((6.5 * 8 + 3.8 * 5) / 13) * 3.6 };
const BOAT = { 'fisherman\'s boat': 20, 'police boat': 35 };
const footMin = (km, pace) => (km / FOOT[pace]) * 60;
const plen2 = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);
const footLayer = (id) => (F.footLayers || []).find((q) => q.id === id);
const footParts = (parts) => { const out = []; for (const pt of parts) { if (pt.road) { const r = route(pt.road[0], pt.road[1], 'foot', {}); out.push(r ? { what: pt.what, by: 'streets', km: r.km, via: r.names.slice(0, 6), snapM: r.snapM, line: r.line } : { what: pt.what, by: 'streets', km: null }); }
  else if (pt.layer) { const L = footLayer(pt.layer); let pts = L.pts; if (pt.cut) pts = pt.cut(pts); out.push({ what: pt.what, by: `foot layer ${L.id} (${L.name})`, km: plen2(pts), line: pts }); }
  else out.push({ what: pt.what, by: 'design line inside the set', km: plen2(pt.line), line: pt.line }); } return out; };
const FOOT_ROUTES = [
  { mission: 'M30', title: 'Platform 6', who: 'Meera, on foot', what: 'the foot chase over parked trains and across the yard', story: 'STORY_OUTLINE.md M30: at Nizamuddin station Meera finds the CCTV; Rawat\'s team arrives first. Foot chase over parked trains and across the yard.',
    parts: [
      { what: 'from the CCTV room by the west entrance over the station foot bridge to platform 6', layer: 'SS-L2', cut: (p) => [p[0], [2.44, p[1][1]]] },
      { what: 'down the platform 6 stair and south along the roofs of the parked rake, past the deck of the elevated road, to the yard throat', line: [[2.44, -2.6], [2.432, -2.646], [2.44, -2.865], [2.443, -2.925], [2.444, -2.976]] },
      { what: 'across the yard, over every track, to the yard fence on the Bhogal road', line: [[2.444, -2.976], [2.42, -3.02], [2.39, -3.04], [2.362, -3.05]] },
    ] },
  { mission: 'M47', title: 'Gullu ki Maa / The witness, refuse path', who: 'Meera with Gullu, on foot', what: 'out of the basti and under the line of pillars to Laxmi Nagar Metro', story: 'STORY_OUTLINE.md M47 refuse path: Gullu, alive, hiding in the basti, is Rawat\'s target. Meera moves him out under fire. STAGE3_PLAY.md: on foot under the viaduct; the line of pillars (JP-L1).',
    parts: [
      { what: 'from Bela basti out by the basti lanes and Pushta Road to Vikas Marg, where the Blue Line viaduct comes over the road', road: [playPos('bela'), [3.413, 1.602]] },
      { what: 'east along Vikas Marg under the line of pillars to Laxmi Nagar Metro, the built station', road: [[3.413, 1.602], [3.754, 1.879]] },
    ] },
  { mission: 'M48', title: 'Records', who: 'Danny and Tara, on foot', what: 'the getaway from hospital security: the subway and the market lanes', story: 'STORY_OUTLINE.md M48: a getaway from hospital security. STAGE3_PLAY.md: the AIIMS foot subway (SS-L1); Fauji Market is the M48 getaway (SS-02). The scooter waits at the covered lanes.',
    parts: [
      { what: 'from the Seva hospital lobby along the pavement to the subway stair at AIIMS Gate 1', road: [playPos('seva'), [-1.6, -3.8]] },
      { what: 'through the AIIMS foot subway, under the Ring Road', layer: 'SS-L1', cut: (p) => p.slice(1) },
      { what: 'up the north stair and into the covered lanes of Fauji Market', road: [[-1.6, -3.68], [-1.46, -3.36]] },
    ] },
];
const footRoutes = FOOT_ROUTES.map((f) => { const parts = footParts(f.parts); const ok = parts.every((q) => q.km != null); const km = ok ? parts.reduce((a, q) => a + q.km, 0) : null;
  return { mission: f.mission, title: f.title, who: f.who, what: f.what, story: f.story, by: 'foot', km: km == null ? null : r2(km), min: km == null ? null : r1(footMin(km, 'jog')), chaseMin: km == null ? null : r1(footMin(km, 'chase')), walkMin: km == null ? null : r1(footMin(km, 'walk')),
    parts: parts.map(({ line, ...q }) => ({ ...q, km: q.km == null ? null : r3(q.km) })), line: ok ? parts.flatMap((q) => q.line).map((q) => [r3(q[0]), r3(q[1])]) : null }; });
// the boat line of M52: the shortest way through the water, from the bank by Bela basti to Kashti Ghat, under the old bridge
const boat = (() => { const lay = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/frame_layers.json'), 'utf8')); const box = [0.5, 1.9, 3.9, 6.3], CS = 0.01;
  const polys = lay.water.filter((w) => w.p && w.p.length > 3 && w.k !== 'line' && w.p.some((q) => q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3])).map((w) => w.p);
  const inP = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const wet = (q) => polys.some((p) => inP(q, p)); const NX = Math.round((box[2] - box[0]) / CS), NY = Math.round((box[3] - box[1]) / CS); const W = new Uint8Array(NX * NY);
  const cxy = (i) => [box[0] + ((i % NX) + 0.5) * CS, box[1] + (Math.floor(i / NX) + 0.5) * CS]; for (let i = 0; i < W.length; i++) W[i] = wet(cxy(i)) ? 1 : 0;
  const nearestWet = (p) => { let bi = -1, bd = 1e9; for (let i = 0; i < W.length; i++) if (W[i]) { const d = dist(p, cxy(i)); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; };
  // the search runs from the ghat through the whole river; the boat leaves from the river cell nearest the basti (a pond on the floodplain is not the river)
  const from = playPos('bela'), to = [1.092, 5.535]; const [t0, td] = nearestWet(to);
  const D = new Float64Array(W.length).fill(Infinity), prev = new Int32Array(W.length).fill(-1); D[t0] = 0; const heap = [[0, t0]];
  const push = (c, n) => { heap.push([c, n]); let i = heap.length - 1; while (i > 0) { const p2 = (i - 1) >> 1; if (heap[p2][0] <= heap[i][0]) break; [heap[p2], heap[i]] = [heap[i], heap[p2]]; i = p2; } };
  const pop = () => { const t = heap[0]; const l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  while (heap.length) { const [c, u] = pop(); if (c > D[u]) continue; const ux = u % NX, uy = Math.floor(u / NX); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { if (!dx && !dy) continue; const x = ux + dx, y = uy + dy; if (x < 0 || y < 0 || x >= NX || y >= NY) continue; const v = y * NX + x; if (!W[v]) continue; const nc = c + Math.hypot(dx, dy); if (nc < D[v]) { D[v] = nc; prev[v] = u; push(nc, v); } } }
  let s0 = -1, sd = 1e9; for (let i = 0; i < W.length; i++) if (isFinite(D[i])) { const d = dist(from, cxy(i)); if (d < sd) { sd = d; s0 = i; } }
  if (s0 < 0) return null; const cells = []; for (let u = s0; u >= 0; u = prev[u]) cells.push(cxy(u)); // from the basti bank to the ghat
  const clear = (a, b) => { const n = Math.ceil(dist(a, b) / 0.005); for (let k = 1; k < n; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (!wet(q)) return false; } return true; };
  const line = [cells[0]]; let i = 0; while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clear(cells[i], cells[j])) j--; line.push(cells[j]); i = j; }
  const km = plen2(line); const loha = [[1.45, 5.5], [2.4, 5.6]]; const underLoha = line.some((q, k) => k && (() => { const a = line[k - 1], b = q; const den = (b[0] - a[0]) * (loha[1][1] - loha[0][1]) - (b[1] - a[1]) * (loha[1][0] - loha[0][0]); if (Math.abs(den) < 1e-12) return false; const t = ((loha[0][0] - a[0]) * (loha[1][1] - loha[0][1]) - (loha[0][1] - a[1]) * (loha[1][0] - loha[0][0])) / den, u = ((loha[0][0] - a[0]) * (b[1] - a[1]) - (loha[0][1] - a[1]) * (b[0] - a[0])) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1; })());
  const bankWalk = route(from, line[0], 'foot', {});
  return { mission: 'M52', title: 'Kaala Paani', who: 'Bittu on a fisherman\'s boat; Meera in a stolen police boat on the same water', what: 'from Bela basti to Kashti Ghat, under the old bridge', story: 'STAGE3_PLAY.md M52: by boat, 3.4 km of river from the basti to Kashti Ghat, under the old bridge. STORY_OUTLINE.md: a river chase under the bridges.', by: 'boat',
    designKm: 3.4, km: r2(km), speedsKmh: BOAT, min: r1((km / BOAT['fisherman\'s boat']) * 60), policeBoatMin: r1((km / BOAT['police boat']) * 60), underTheOldBridge: underLoha,
    fromTheBastiToTheWaterM: Math.round(sd * 1000), bankWalk: bankWalk ? { km: r2(bankWalk.km), jogMin: r1(footMin(bankWalk.km, 'jog')), via: bankWalk.names.slice(0, 4) } : null, waterToTheGhatM: Math.round(td * 1000),
    line: line.map((q) => [r3(q[0]), r3(q[1])]) }; })();

// ---------------------------------------------------------------- the side streets of the east loop (P2-205, item D5 of FINAL_MAP.md section 5)
// Every piece that meets the east loop at one of its junctions and is not part of the loop: what it is, and whether a side closure stands at its mouth (20 m).
const eastLoop = (() => { const used = loopPieces.get('East loop L1'); if (!used) return null; const onLoop = [...used].map((i) => P[i]); const nodes = new Set(onLoop.flatMap((e) => [e.a, e.b]));
  const sides = []; for (const n of nodes) for (const ei of at[n]) { const e = P[ei]; if (used.has(ei)) continue; const mouth = N[n]; let cl = null; for (const c of F.closures) { const d = dist(c.at, mouth); if (d < 0.02 && (!cl || d < cl.d)) cl = { d, kind: c.kind }; }
    sides.push({ id: e.id, name: e.name || e.realName || '', pattern: e.pattern, status: e.status, km: r3(e.km), level: e.level, mouth: [r3(mouth[0]), r3(mouth[1])], closureAtTheMouthM: cl ? Math.round(cl.d * 1000) : null }); }
  const named = (st) => sides.filter((q) => q.status === st);
  return { loop: 'East loop L1', pieces: onLoop.length, km: r2(onLoop.reduce((a, e) => a + e.km, 0)), junctions: nodes.size, sidePieces: sides.length, byStatus: Object.fromEntries(['open', 'drive', 'backdrop', 'set', 'closed'].map((st) => [st, named(st).length])), backdropWithoutAClosure: named('backdrop').filter((q) => q.closureAtTheMouthM == null).length, closuresWithin30mOfTheLoop: F.closures.filter((c) => onLoop.some((e) => e.pts.some((q) => dist(q, c.at) < 0.03))).length, sides }; })();

// ---------------------------------------------------------------- targets
const autoLegs = legs.filter((l) => l.vehicle === 'auto'); const over5 = autoLegs.filter((l) => l.min == null || l.min > 5); const otherOver6 = legs.filter((l) => l.vehicle !== 'auto' && (l.min == null || l.min > 6) && !/journey/i.test(l.what));
const e2e = trips[0].car, e2e2 = trips[1].car, morning = trips[2].auto;
const off = legs.filter((l) => l.km != null && l.designKm && Math.abs(l.km - l.designKm) / l.designKm > 0.2);
const targets = { endToEndByCar: { target: '12 to 15 min', kashmereGateToCyberCity: e2e, laxmiNagarToCyberCity: e2e2, met: e2e.min != null && e2e.min >= 12 && e2e.min <= 15 }, autoMissionLegs: { target: '5 min or less', legs: autoLegs.length, longest: autoLegs.slice().sort((a, b) => (b.min || 99) - (a.min || 99))[0], over: over5.map((l) => `${l.mission} leg ${l.leg} ${l.min} min`), met: over5.length === 0 }, bittuMorning: { target: 'under 5 min by auto', homeToItoStand: morning, met: morning.min != null && morning.min < 5 }, otherLegsOver6Min: otherOver6.map((l) => `${l.mission} leg ${l.leg} ${l.vehicle} ${l.min} min`), legsNotFound: legs.filter((l) => l.km == null).map((l) => `${l.mission} leg ${l.leg}`), legsThatDifferFromTheDesignByMoreThanAFifth: off.length };
const out = { _doc: 'Drive times on the final road map (P2-186 step 3). Made by tools/roads_times.mjs from roads/final_network.json. One-way sense is used. Access is by vehicle (final_network.json access). Speeds: the average speeds of STAGE3_PLAY.md by road kind. design: the same leg on the signed sketch by tools/route.mjs (one-way ignored). snapM: how far the start and the end of the leg are from the road used, in metres. A mission may use its own set.', made: new Date().toISOString().slice(0, 10), draft: ver, speedsKmh: SPEED, targets, trips: trips.map(({ line, ...t }) => t), tripsTheWayBack: back, missionLegs: legs.map(({ line, ...l }) => l), loops: loops.map(({ line, ...l }) => l), m01: { gali: m01.gali ? { km: r2(m01.gali.km), min: r1(m01.gali.min) } : null, mainRoad: m01.main ? { km: r2(m01.main.km), min: r1(m01.main.min) } : null },
  eastLoopSideStreets: eastLoop,
  onFootAndByBoat: { _doc: 'P2-205. The foot routes of M30, M47 and M48 and the boat line of M52. On foot: min at a jog (3.8 m/s), chaseMin at the chase pace (8 s sprint at 6.5 m/s, 5 s jog: 19.7 km/h), walkMin at a walk (1.6 m/s): GAME.md Movement and camera feel. Parts: streets (the router on this map, foot access), a foot layer, or a design line inside a set. By boat: the shortest way through the river water of frame_layers.json; the boat speeds are planning numbers for P11-007, not in GAME.md yet.', footSpeedsKmh: { walk: r1(FOOT.walk), jog: r1(FOOT.jog), chase: r1(FOOT.chase) }, footRoutes: footRoutes.map(({ line, ...f }) => f), boatLine: boat ? (({ line, ...b }) => b)(boat) : null } };
fs.writeFileSync(path.join(mapDir, 'roads/drive_times.json'), JSON.stringify(out, null, 1));
// the lines of the legs, for the missions map of Stage 3 (tools/make_stage3.mjs draws them when this file is there)
fs.writeFileSync(path.join(mapDir, 'roads/drive_lines.json'), JSON.stringify({ _doc: 'The route of every mission leg on the final road map, as drawn on missions_map.png. Key: mission.leg. Game km. Made by tools/roads_times.mjs. footAndBoat (P2-205): the foot routes of M30, M47, M48 and the boat line of M52, key mission.foot or mission.boat.', legs: Object.fromEntries(legs.filter((l) => l.line).map((l) => [l.mission + '.' + l.leg, l.line])), footAndBoat: Object.fromEntries(footRoutes.filter((f) => f.line).map((f) => [f.mission + '.foot', f.line]).concat(boat ? [['M52.boat', boat.line]] : [])) }));
console.log('END TO END by car', JSON.stringify(e2e), '| Laxmi Nagar', JSON.stringify(e2e2), '| Bittu home to ITO by auto', JSON.stringify(morning));
console.log('auto mission legs', autoLegs.length, 'over 5 min:', over5.map((l) => `${l.mission}.${l.leg} ${l.min}`).join(', ') || 'none', '| other legs over 6 min:', otherOver6.map((l) => `${l.mission}.${l.leg} ${l.vehicle} ${l.min}`).join(', ') || 'none', '| not found:', targets.legsNotFound.join(', ') || 'none');
for (const t of trips) console.log('trip', t.label.padEnd(52), 'car', String(t.car.km).padStart(6), 'km', String(t.car.min).padStart(5), 'min (design', t.car.designKm, t.car.designMin + ')', '| scooter', t.scooter.min, '| auto', t.auto.min, '(design', t.auto.designMin + ')', '| snap', (t.snapM || []).join('/'));
for (const b of back) console.log('back', b.label.padEnd(60), 'car', b.car ? b.car.km + ' km ' + b.car.min + ' min' : 'NOT FOUND', '| auto', b.auto ? b.auto.min + ' min' : 'NOT FOUND');
for (const l of legs) console.log('leg', (l.mission + '.' + l.leg).padEnd(6), l.vehicle.padEnd(7), (l.from + '>' + l.to).padEnd(22), 'design', String(l.designKm).padStart(5), String(l.designMin).padStart(5), '| final', String(l.km).padStart(6), String(l.min).padStart(5), '| snap', (l.snapM || []).join('/'), l.note ? '| ' + l.note.slice(0, 30) : '', l.km != null && l.designKm && Math.abs(l.km - l.designKm) / l.designKm > 0.2 ? '| DIFFERS' : '');
for (const l of loops) console.log('loop', l.name.slice(0, 60).padEnd(60), l.vehicle, l.km, 'km', l.min, 'min | design', l.design, '| legs', l.legsMin.join(' '));
console.log('M01 gali', JSON.stringify(out.m01));
for (const f of footRoutes) console.log('foot', f.mission.padEnd(5), String(f.km).padStart(5), 'km | jog', f.min, 'min | chase', f.chaseMin, '| walk', f.walkMin, '|', f.parts.map((q) => q.by.slice(0, 22) + ' ' + q.km + (q.snapM ? ' snap ' + q.snapM.join('/') : '') + (q.via ? ' via ' + q.via.join(' > ') : '')).join(' | '));
if (eastLoop) console.log('east loop', eastLoop.pieces, 'pieces', eastLoop.km, 'km,', eastLoop.junctions, 'junctions | side pieces', eastLoop.sidePieces, JSON.stringify(eastLoop.byStatus), '| backdrop without a closure', eastLoop.backdropWithoutAClosure, '| closures within 30 m', eastLoop.closuresWithin30mOfTheLoop, '|', eastLoop.sides.map((q) => `${q.id} ${q.name || q.pattern} ${q.status}${q.closureAtTheMouthM != null ? ' closed ' + q.closureAtTheMouthM + ' m' : ''}`).join('; '));
if (boat) console.log('boat M52', boat.km, 'km (design 3.4) |', boat.min, 'min by the fisherman\'s boat,', boat.policeBoatMin, 'by the police boat | under the old bridge:', boat.underTheOldBridge, '| basti to water', boat.fromTheBastiToTheWaterM, 'm | water to the ghat', boat.waterToTheGhatM, 'm | bank walk', JSON.stringify(boat.bankWalk)); else console.log('boat M52 NOT FOUND');

// ---------------------------------------------------------------- the drawing
if (!process.argv.includes('--nodraw')) {
  const view = [-9.7, -8.0, 5.7, 7.05]; const c = new Canvas(view, 150, { l: 16, t: 96, r: 1560, b: 30 });
  c.textPx(16, 34, 'Kalesh: drive times on the final road map', { size: 34, weight: 700, halo: false });
  c.textPx(16, 72, 'One-way sense used. Average speeds in traffic by road kind (auto 18 to 60 km/h, car 20 to 100). Thick lines: the timed trips by car. Minutes by car in the boxes. Draft ' + ver + '.', { size: 20, halo: false, fill: '#444' });
  c.clipStart('m'); c.poly(edgePolygon(), { fill: '#f4efe4', stroke: '#8a7f6a', strokeWidth: 1.4 });
  const col = { express: '#b23a48', fast: '#d9822b', avenue: '#5a8f3a', city: '#b79a3e', street: '#b8b2a4', lane: '#d9d4c8' }; const wid = { express: 3, fast: 2.4, avenue: 2, city: 1.8, street: 1.1, lane: 0.5 };
  for (const k of ['lane', 'street', 'city', 'avenue', 'fast', 'express']) for (const e of P) if ((e.status === 'open' || e.status === 'drive') && e.kind === k && (k !== 'lane' || e.access.auto)) c.line(e.pts, { stroke: col[k], strokeWidth: wid[k], strokeLinecap: 'round' });
  const TC = ['#1f77b4', '#d62728', '#2ca02c', '#9467bd', '#ff7f0e', '#17becf', '#8c564b', '#e377c2', '#bcbd22', '#393b79', '#ad494a', '#637939', '#7b4173', '#3182bd', '#e6550d', '#31a354', '#756bb1', '#636363', '#843c39', '#8ca252', '#bd9e39', '#a55194', '#6baed6'];
  const show = [0, 1, 2, 3, 10, 11, 12, 13, 14, 15, 16, 19, 20, 22]; show.forEach((ti, k) => { const t = trips[ti]; if (t && t.line) c.line(t.line, { stroke: TC[k], strokeWidth: 4.5, opacity: 0.72, strokeLinecap: 'round', strokeLinejoin: 'round' }); });
  for (const f of footRoutes) if (f.line) c.line(f.line, { stroke: '#1f8a4c', strokeWidth: 4, strokeDasharray: '2 5', strokeLinecap: 'round' });
  if (boat) c.line(boat.line, { stroke: '#0b4f8a', strokeWidth: 4, strokeDasharray: '10 5' });
  c.clipEnd();
  for (const f of footRoutes) if (f.line) c.label(f.line[Math.floor(f.line.length / 2)], `${f.mission} on foot: ${f.min} min`, { size: 20, weight: 700, fill: '#1f8a4c', must: true, gap: 10 });
  if (boat) c.label(boat.line[Math.floor(boat.line.length / 2)], `M52 by boat: ${boat.min} min`, { size: 20, weight: 700, fill: '#0b4f8a', must: true, gap: 10 });
  show.forEach((ti, k) => { const t = trips[ti]; if (!t || !t.line) return; const m = t.line[Math.floor(t.line.length / 2)]; c.label(m, `${k + 1}: ${t.car.min} min`, { size: 24, weight: 700, fill: TC[k], must: true, gap: 12 }); });
  // the table
  let y = 100; const X0 = c.pad.l + c.mw + 26; const row = (cols, o = {}) => { const xs = [0, 790, 930, 1070, 1210, 1350]; cols.forEach((t, i) => c.textPx(X0 + xs[i], y, String(t ?? ''), { size: (o.size || 14) * 1.75, weight: o.weight || 400, halo: false, fill: o.fill || '#1d1d1b' })); y += (o.lh || 21) * 1.75; };
  row(['The three targets', '', '', '', ''], { weight: 700, size: 17, lh: 26 });
  row([`End to end by car: ${e2e.min} min, ${e2e.km} km (target 12 to 15)`, '', '', '', targets.endToEndByCar.met ? 'MET' : 'MISSED'], { fill: targets.endToEndByCar.met ? '#1b7837' : '#b2182b', weight: 600 });
  row([`Longest auto mission leg: ${targets.autoMissionLegs.longest.min} min (${targets.autoMissionLegs.longest.mission}), target 5`, '', '', '', targets.autoMissionLegs.met ? 'MET' : 'MISSED'], { fill: targets.autoMissionLegs.met ? '#1b7837' : '#b2182b', weight: 600 });
  row([`Bittu, home to the ITO stand by auto: ${morning.min} min (target under 5)`, '', '', '', targets.bittuMorning.met ? 'MET' : 'MISSED'], { fill: targets.bittuMorning.met ? '#1b7837' : '#b2182b', weight: 600, lh: 34 });
  row(['Trip (number on the map)', 'km', 'car', 'design', 'auto', 'design'], { weight: 700 });
  trips.forEach((t, i) => { const k = show.indexOf(i); row([(k >= 0 ? (k + 1) + ': ' : '    ') + t.label.slice(0, 50), t.car.km, t.car.min, t.car.designMin, t.auto.min, t.auto.designMin], { fill: k >= 0 ? TC[k] : '#333', size: 13, lh: 19 }); });
  y += 16; row(['Loop', 'km', 'min', 'design', '', ''], { weight: 700 }); for (const l of loops) row([l.name.slice(0, 52), l.km, l.min, l.design.replace('about ', '~'), '', ''], { size: 13, lh: 19 });
  y += 16; row(['On foot (jog) and by boat (P2-205)', 'km', 'min', 'design', 'chase', ''], { weight: 700 }); for (const f of footRoutes) row([`${f.mission} on foot: ${f.what}`.slice(0, 54), f.km, f.min, '', f.chaseMin, ''], { size: 13, lh: 19, fill: '#1f8a4c' }); if (boat) row([`M52 by fisherman's boat (police boat ${boat.policeBoatMin} min)`, boat.km, boat.min, boat.designKm + ' km', '', ''], { size: 13, lh: 19, fill: '#0b4f8a' });
  y += 16; row(['Mission legs over their limit (auto 5 min, others 6)', '', '', '', '', ''], { weight: 700 });
  const bad = over5.concat(otherOver6); if (!bad.length) row(['none'], { size: 13 }); for (const l of bad.slice(0, 14)) row([`${l.mission} leg ${l.leg}: ${l.what}`.slice(0, 54), l.km, l.min, l.designMin, l.vehicle, ''], { size: 13, lh: 19, fill: '#b2182b' });
  y += 16; row([`Mission legs: ${legs.length}. Differ from the design length by more than a fifth: ${off.length}. Not found: ${targets.legsNotFound.length}.`], { size: 13 });
  await save(c, 'drive_times', 'roads_drive_times_v' + ver, { dir: path.join(mapDir, 'roads'), noSvg: true, width: c.W });
  console.log('wrote roads/drive_times.png', c.W + 'x' + c.H);
}
