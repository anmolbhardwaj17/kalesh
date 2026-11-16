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
const minutes = (e, veh, km) => { const k = e.kind === 'fast' ? 'fast' : e.kind; return (km / SPEED[k][veh]) * 60; };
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
  if (direct != null && direct <= best) return { min: direct, km: Math.abs(B.s - A.s), line: [A.q, B.q], snapM: [Math.round(A.d * 1000), Math.round(B.d * 1000)], names: [A.e.name || A.e.realName || ''], kinds: { [A.e.kind]: Math.abs(B.s - A.s) } };
  if (!isFinite(best)) return null;
  const order = []; for (let u = end; prev[u] >= 0 || pe[u] >= 0; u = prev[u]) { if (pe[u] < 0) break; order.unshift([P[pe[u]], prev[u]]); if (prev[u] < 0) break; }
  let km = (end === B.e.a ? B.s : B.rest), line = []; const kinds = {}; const names = [];
  const first = order.length ? order[0][1] : end; km += first === A.e.b ? A.rest : A.s; kinds[A.e.kind] = (kinds[A.e.kind] || 0) + (first === A.e.b ? A.rest : A.s); kinds[B.e.kind] = (kinds[B.e.kind] || 0) + (end === B.e.a ? B.s : B.rest);
  line.push(A.q, N[first]);
  for (const [e, from] of order) { km += e.km; kinds[e.kind] = (kinds[e.kind] || 0) + e.km; const pts = e.a === from ? e.pts : e.pts.slice().reverse(); for (const q of pts) line.push(q); const nm = e.name || e.realName; if (nm && names[names.length - 1] !== nm) names.push(nm); }
  line.push(B.q);
  return { min: best, km, line, snapM: [Math.round(A.d * 1000), Math.round(B.d * 1000)], names, kinds };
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
const trips = TRIPS.map(([a, b, label]) => { const row = { label, from: a, to: b }; for (const v of ['car', 'scooter', 'auto']) { const r = route(playPos(a), playPos(b), v, {}); const d = design(a, b, v); row[v] = { designKm: d ? d.km : null, designMin: d ? d.min : null, km: r ? r2(r.km) : null, min: r ? r1(r.min) : null }; if (v === 'car') { row.kindsKm = r ? Object.fromEntries(Object.entries(r.kinds).map(([k, km]) => [k, r2(km)])) : null; row.via = r ? r.names.slice(0, 8) : []; row.line = r ? r.line.filter((_, i) => i % 3 === 0 || i === r.line.length - 1).map((q) => [r3(q[0]), r3(q[1])]) : null; row.snapM = r ? r.snapM : null; } } return row; });
// the same trips the other way: a one-way city is not the same both ways
const back = TRIPS.slice(0, 4).map(([a, b, label]) => { const r = route(playPos(b), playPos(a), 'car', {}); const ra = route(playPos(b), playPos(a), 'auto', {}); return { label: label + ', the way back', car: r ? { km: r2(r.km), min: r1(r.min) } : null, auto: ra ? { km: r2(ra.km), min: r1(ra.min) } : null }; });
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
  ['The far loop', '19 km', 'car', [W('dk'), W('border'), W('hub'), W('mallmile'), W('qutub'), W('hkv'), W('aiims'), W('dk')]],
  ['The far loop with the airport', '24 km', 'car', [W('dk'), W('t3'), W('border'), W('hub'), W('mallmile'), W('qutub'), W('hkv'), W('aiims'), W('dk')]],
  ['The Ridge run, one way', '5.4 km', 'car', [W('statue'), W('ridge_s')]],
  ['The Ridge run as a loop', 'about 11 km', 'car', [W('statue'), W('ridge_s'), W('gyarah'), W('talkatora'), W('rml'), W('statue')]],
  ['East loop L1', '4 km of new road', 'car', [W('bridge_e'), [4.28, 1.25], [4.94, 0.6], [4.2, -0.66], W('nizbr_e'), W('nizbr_w')]],
  ["Bittu's day by auto: home, ITO, CP, the station, the Red Fort stand, India Gate, home", 'about 20 km', 'auto', [W('home'), W('ito'), W('cp_stand'), W('ndls'), W('cc_stand'), W('ig'), W('home')]],
];
const loops = LOOPS.map(([name, designText, veh, pts]) => { let km = 0, min = 0, ok = true; const line = []; const parts = []; for (let i = 1; i < pts.length; i++) { const r = route(pts[i - 1], pts[i], veh, {}); if (!r) { ok = false; parts.push(null); continue; } km += r.km; min += r.min; parts.push(r1(r.min)); for (const q of r.line) line.push([r3(q[0]), r3(q[1])]); } return { name, design: designText, vehicle: veh, km: ok ? r2(km) : null, min: ok ? r1(min) : null, legsMin: parts, line: line.filter((_, i) => i % 3 === 0) }; });
// the M01 pair: the gali against the main road
const m01 = { gali: route(playPos('jm_turn'), playPos('ndls'), 'auto', {}), main: route(playPos('jm_turn'), playPos('ndls'), 'auto', { avoid: (e) => e.kind === 'lane' && !/Netaji Subhash|Asaf Ali|Ajmeri|Chelmsford|Ring Road/.test(e.name || '') && e.pattern !== 'forecourt road' && e.pattern !== 'u-turn gap' }) };

// ---------------------------------------------------------------- targets
const autoLegs = legs.filter((l) => l.vehicle === 'auto'); const over5 = autoLegs.filter((l) => l.min == null || l.min > 5); const otherOver6 = legs.filter((l) => l.vehicle !== 'auto' && (l.min == null || l.min > 6) && !/journey/i.test(l.what));
const e2e = trips[0].car, e2e2 = trips[1].car, morning = trips[2].auto;
const off = legs.filter((l) => l.km != null && l.designKm && Math.abs(l.km - l.designKm) / l.designKm > 0.2);
const targets = { endToEndByCar: { target: '12 to 15 min', kashmereGateToCyberCity: e2e, laxmiNagarToCyberCity: e2e2, met: e2e.min != null && e2e.min >= 12 && e2e.min <= 15 }, autoMissionLegs: { target: '5 min or less', legs: autoLegs.length, longest: autoLegs.slice().sort((a, b) => (b.min || 99) - (a.min || 99))[0], over: over5.map((l) => `${l.mission} leg ${l.leg} ${l.min} min`), met: over5.length === 0 }, bittuMorning: { target: 'under 5 min by auto', homeToItoStand: morning, met: morning.min != null && morning.min < 5 }, otherLegsOver6Min: otherOver6.map((l) => `${l.mission} leg ${l.leg} ${l.vehicle} ${l.min} min`), legsNotFound: legs.filter((l) => l.km == null).map((l) => `${l.mission} leg ${l.leg}`), legsThatDifferFromTheDesignByMoreThanAFifth: off.length };
const out = { _doc: 'Drive times on the final road map (P2-186 step 3). Made by tools/roads_times.mjs from roads/final_network.json. One-way sense is used. Access is by vehicle (final_network.json access). Speeds: the average speeds of STAGE3_PLAY.md by road kind. design: the same leg on the signed sketch by tools/route.mjs (one-way ignored). snapM: how far the start and the end of the leg are from the road used, in metres. A mission may use its own set.', made: new Date().toISOString().slice(0, 10), draft: ver, speedsKmh: SPEED, targets, trips: trips.map(({ line, ...t }) => t), tripsTheWayBack: back, missionLegs: legs.map(({ line, ...l }) => l), loops: loops.map(({ line, ...l }) => l), m01: { gali: m01.gali ? { km: r2(m01.gali.km), min: r1(m01.gali.min) } : null, mainRoad: m01.main ? { km: r2(m01.main.km), min: r1(m01.main.min) } : null } };
fs.writeFileSync(path.join(mapDir, 'roads/drive_times.json'), JSON.stringify(out, null, 1));
// the lines of the legs, for the missions map of Stage 3 (tools/make_stage3.mjs draws them when this file is there)
fs.writeFileSync(path.join(mapDir, 'roads/drive_lines.json'), JSON.stringify({ _doc: 'The route of every mission leg on the final road map, as drawn on missions_map.png. Key: mission.leg. Game km. Made by tools/roads_times.mjs.', legs: Object.fromEntries(legs.filter((l) => l.line).map((l) => [l.mission + '.' + l.leg, l.line])) }));
console.log('END TO END by car', JSON.stringify(e2e), '| Laxmi Nagar', JSON.stringify(e2e2), '| Bittu home to ITO by auto', JSON.stringify(morning));
console.log('auto mission legs', autoLegs.length, 'over 5 min:', over5.map((l) => `${l.mission}.${l.leg} ${l.min}`).join(', ') || 'none', '| other legs over 6 min:', otherOver6.map((l) => `${l.mission}.${l.leg} ${l.vehicle} ${l.min}`).join(', ') || 'none', '| not found:', targets.legsNotFound.join(', ') || 'none');
for (const t of trips) console.log('trip', t.label.padEnd(52), 'car', String(t.car.km).padStart(6), 'km', String(t.car.min).padStart(5), 'min (design', t.car.designKm, t.car.designMin + ')', '| scooter', t.scooter.min, '| auto', t.auto.min, '(design', t.auto.designMin + ')', '| snap', (t.snapM || []).join('/'));
for (const b of back) console.log('back', b.label.padEnd(60), 'car', b.car ? b.car.km + ' km ' + b.car.min + ' min' : 'NOT FOUND', '| auto', b.auto ? b.auto.min + ' min' : 'NOT FOUND');
for (const l of legs) console.log('leg', (l.mission + '.' + l.leg).padEnd(6), l.vehicle.padEnd(7), (l.from + '>' + l.to).padEnd(22), 'design', String(l.designKm).padStart(5), String(l.designMin).padStart(5), '| final', String(l.km).padStart(6), String(l.min).padStart(5), '| snap', (l.snapM || []).join('/'), l.note ? '| ' + l.note.slice(0, 30) : '', l.km != null && l.designKm && Math.abs(l.km - l.designKm) / l.designKm > 0.2 ? '| DIFFERS' : '');
for (const l of loops) console.log('loop', l.name.slice(0, 60).padEnd(60), l.vehicle, l.km, 'km', l.min, 'min | design', l.design, '| legs', l.legsMin.join(' '));
console.log('M01 gali', JSON.stringify(out.m01));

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
  c.clipEnd();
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
  y += 16; row(['Mission legs over their limit (auto 5 min, others 6)', '', '', '', '', ''], { weight: 700 });
  const bad = over5.concat(otherOver6); if (!bad.length) row(['none'], { size: 13 }); for (const l of bad.slice(0, 14)) row([`${l.mission} leg ${l.leg}: ${l.what}`.slice(0, 54), l.km, l.min, l.designMin, l.vehicle, ''], { size: 13, lh: 19, fill: '#b2182b' });
  y += 16; row([`Mission legs: ${legs.length}. Differ from the design length by more than a fifth: ${off.length}. Not found: ${targets.legsNotFound.length}.`], { size: 13 });
  await save(c, 'drive_times', 'roads_drive_times_v' + ver, { dir: path.join(mapDir, 'roads'), noSvg: true, width: c.W });
  console.log('wrote roads/drive_times.png', c.W + 'x' + c.H);
}
