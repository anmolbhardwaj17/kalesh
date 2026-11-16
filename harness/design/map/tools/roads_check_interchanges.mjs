// P2-186: the interchange check. Finds every interchange in roads/main_network.json (a cluster of ramps and
// raised or sunk roads) and tests it against the interchange rule of ROAD_RULES.md section 16:
//   I1 whole and true scale: every piece lies in one kind of true-scale ground (the core or one block), none in blended ground
//   I2 every slip road joins a road at both ends
//   I3 no re-drawn ramp tighter than its class radius (16 m), and no loop re-drawn in squeezed ground
//   I4 no two roads cross at the same level without a junction (where the real place has a flyover or an underpass)
// It reads only. It writes roads/interchange_check.json and one sheet, roads/interchanges_before.png: for each
// interchange that fails, the real layout from the map data (left) beside the game layout today (right), same scale.
// The built pilot's interchanges (ITO, the station flyover, ISBT) are baked at true scale and are not in
// main_network.json; they are listed as not covered.
// Run: node harness/design/map/tools/roads_check_interchanges.mjs <version>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, dataRoot, reportDir, FONT, esc } from './svg.mjs';
import { roadsDir, gameToReal, groundKind, scaleAt, PILOT, inside } from './roads_warp.mjs';

const ver = process.argv[2] || '1';
const THROUGH_DECK = (r) => r.cls !== 'link' && r.corridor === 'barapullah' && r.level > 0;
const sharp = (await import('sharp')).default;
const net = JSON.parse(fs.readFileSync(path.join(roadsDir, 'main_network.json'), 'utf8'));
const roads = net.roads.filter((r) => !r.hand); const handEnds = net.roads.filter((r) => r.hand).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]);
const NAMES = [['AIIMS', -1.48, -3.9], ['INA and the west end of the Barapullah', -1.6, -3.3], ['Dhaula Kuan, south ramps', -4.72, -1.67], ['Moti Bagh flyover', -3.5, -2.52], ['Bhikaji Cama Place flyover', -2.55, -3.65], ['Raj Nagar flyover', -2.05, -3.8], ['Sarai Kale Khan', 2.72, -2.85], ['Nizamuddin bridge, west end', 2.55, -1.75], ['Nizamuddin bridge, east end', 3.3, -1.2], ['Mehmaanpur flyover', -5.3, -3.3], ['Terminal 3', -7.3, -3.4], ['Cyber City', -6.9, -6.2], ['IIT flyover', -1.6, -4.85], ['Geeta Colony bridge', 2.2, 4.25], ['ISBT, north side', 0.15, 6.55], ['Oberoi flyover', 1.25, -1.75], ['Mathura Road, south end', 2.45, -3.45], ['Lodhi Colony ramp', 0.13, -3.25], ['Vikas Marg at Laxmi Nagar', 3.45, 1.75], ['Aurobindo Marg flyover', -1.66, -3.0], ['Border Naka', -6.2, -5.3], ['Kashmere Gate', 0.2, 6.0], ['Mathura Road at Nizamuddin', 1.6, -2.5], ['NH-48 south of Dhaula Kuan', -5.2, -2.4], ['Qutub Minar turn', -2.3, -5.8], ['Barapullah, Sarai Kale Khan end', 2.3, -3.0], ['Barapullah at the stadium', 0.4, -3.3], ['Pragati Maidan, Ring Road', 2.1, 0.03], ['Safdarjung Road roundabout', -1.64, -2.35], ['Lutyens junction, Akbar Road', -1.01, -1.63], ['Dhaula Kuan interchange', -4.31, -1.22], ['Nizamuddin: Mathura Road and the Lodhi Road flyover', 1.07, -2.37], ['Cyber City, south ramps', -6.54, -6.66], ['Purana Qila Road junction', 0.61, -0.9], ['Zakir Hussain Marg junction', 0.26, -1.17], ['Teen Murti roundabout', -2.18, -1.85], ['Lodhi Road at Max Mueller Marg', -0.06, -2.42], ['Mori Gate junction', -0.8, 6.04]];
const len = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

let real = null;
if (fs.existsSync(path.join(dataRoot, 'data/frame/derived/lines.opl'))) { const { readLines } = await import('./roads_osm.mjs'); real = readLines((t) => t.highway && /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/.test(t.highway)); }
const realLen = new Map(); if (real) for (const w of real) realLen.set(w.id, len(w.p));
// ---- 1. find the interchanges: ramps and raised or sunk pieces that touch or lie within 60 m of each other
// a ramp is always part of one. A raised or sunk main line counts only where a ramp is within 150 m of it, so a
// long viaduct (the Barapullah) does not chain three interchanges into one
const rampsAll = roads.filter((r) => r.cls === 'link'); const rcell = new Map(); for (const r of rampsAll) for (const p of r.pts) { const k = Math.floor(p[0] / 0.15) + '_' + Math.floor(p[1] / 0.15); if (!rcell.has(k)) rcell.set(k, []); rcell.get(k).push(p); }
const nearRamp = (p) => { const cx = Math.floor(p[0] / 0.15), cy = Math.floor(p[1] / 0.15); for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const q of rcell.get(x + '_' + y) || []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.15) return true; return false; };
const cand = roads.filter((r) => r.cls === 'link' || (r.level !== 0 && nearRamp(r.pts[Math.floor(r.pts.length / 2)])));
const par = cand.map((_, i) => i); const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
const cell = new Map(); cand.forEach((r, i) => { for (const p of r.pts) { const k = Math.floor(p[0] / 0.06) + '_' + Math.floor(p[1] / 0.06); if (!cell.has(k)) cell.set(k, new Set()); cell.get(k).add(i); } });
cand.forEach((r, i) => { for (const p of r.pts) { const cx = Math.floor(p[0] / 0.06), cy = Math.floor(p[1] / 0.06); for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const j of cell.get(x + '_' + y) || []) if (j !== i && find(i) !== find(j)) { if (cand[j].pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.06)) par[find(i)] = find(j); } } });
const groups = new Map(); cand.forEach((r, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
const deg = new Map(); for (const r of net.roads) for (const n of [r.a, r.b]) if (n) deg.set(n, (deg.get(n) || 0) + 1);
const segX = (a, b, c, d) => { const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1]; const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-14) return null; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den; return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999 ? [a[0] + t * rx, a[1] + t * ry] : null; };
const turning = (p) => { let t = 0; for (let i = 1; i < p.length - 1; i++) { const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; t += d; } return Math.abs(t) * 180 / Math.PI; };

const list = [];
for (const g of groups.values()) {
  const ramps = g.filter((r) => r.cls === 'link'), lifted = g.filter((r) => r.level !== 0);
  if (!((ramps.length >= 2 && lifted.length >= 1) || ramps.length >= 4)) continue;
  const pts = g.flatMap((r) => r.pts); const x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const rp = (ramps.length ? ramps : g).flatMap((r) => r.pts); const c = [rp.reduce((a, p) => a + p[0], 0) / rp.length, rp.reduce((a, p) => a + p[1], 0) / rp.length]; let nm = null, nd = 0.45; for (const [n, x, y] of NAMES) { const d = Math.hypot(x - c[0], y - c[1]); if (d < nd) { nd = d; nm = n; } }
  const box = [x0 - 0.05, y0 - 0.05, x1 + 0.05, y1 + 0.05];
  const around = roads.filter((r) => r.pts.some((p) => p[0] >= box[0] && p[0] <= box[2] && p[1] >= box[1] && p[1] <= box[3]));
  // I1 whole and true scale
  // step 3 (the stitch): the deck of a corridor that is a viaduct in its own right (the Barapullah elevated road) runs through an interchange and on into squeezed ground. It is not a ramp or a flyover
  // OF the interchange: it is tested by the structure rule of ROAD_RULES.md section 7, not by I1. Before this the Nizamuddin interchange failed I1 on 0.46 km of that deck alone.
  const kinds = new Map(); let blendedKm = 0, totKm = 0, minScale = 1;
  for (const r of g) { const m = r.pts[Math.floor(r.pts.length / 2)]; const real = gameToReal(m) || m; const k = groundKind(real); kinds.set(k, (kinds.get(k) || 0) + r.lengthKm); totKm += r.lengthKm; if (r.source !== 'real' && !THROUGH_DECK(r)) { const s = scaleAt(real); if (process.env.IX_DEBUG) console.log('  not real:', r.id, r.cls, r.lengthKm, s && s.min); /* the rule's own test: ground within 3% of true scale is true scale */ if (!s || s.min < 0.97) blendedKm += r.lengthKm; if (s) minScale = Math.min(minScale, s.min); } }
  // whole and true scale: no piece of it is re-drawn (ground within 3% of true scale). A flat junction with slip lanes (nothing raised or sunk) is not an interchange: its slips are re-drawn with its roads, and it is tested on I2 to I6 only
  const flatJunction = lifted.length === 0; const I1 = flatJunction || blendedKm < 0.02;
  // I2 every slip road joins at both ends
  const dangling = []; for (const r of ramps) for (const [n, p, cut] of [[r.a, r.pts[0], r.cut[0]], [r.b, r.pts[r.pts.length - 1], r.cut[1]]]) if (!cut && deg.get(n) === 1) dangling.push(p);
  // I3 ramps and loops
  const tight = ramps.filter((r) => r.source !== 'real' && r.minRadiusM < 16 && r.lengthKm > 0.03).map((r) => ({ id: r.id, r: r.minRadiusM, at: r.pts[Math.floor(r.pts.length / 2)] }));
  const loopsRedrawn = ramps.filter((r) => r.source !== 'real' && turning(r.pts) > 120).map((r) => ({ id: r.id, turnDeg: Math.round(turning(r.pts)), at: r.pts[Math.floor(r.pts.length / 2)] }));
  // I4 crossings at the same level with no junction
  const flat = [];
  for (let i = 0; i < around.length; i++) for (let j = i + 1; j < around.length; j++) { const A = around[i], B = around[j]; if (A.level !== B.level) continue; if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue;
    for (let p = 1; p < A.pts.length; p++) for (let q = 1; q < B.pts.length; q++) { const x = segX(A.pts[p - 1], A.pts[p], B.pts[q - 1], B.pts[q]); if (x && !flat.some((f) => Math.hypot(f.at[0] - x[0], f.at[1] - x[1]) < 0.02)) flat.push({ at: x, a: A.name || A.osmName || A.cls, b: B.name || B.osmName || B.cls, level: A.level }); } }
  // ramp length against the same ways in the map data (a squashed or smoothed interchange is shorter)
  const ids = [...new Set(ramps.map((r) => String(r.osmWay).split('~')[0]))]; const rampGame = ramps.reduce((a, r) => a + r.lengthKm, 0); const rampReal = real ? ids.reduce((a, id) => a + (realLen.get(id) || 0), 0) : null; const rampRatio = rampReal ? Math.round((rampGame / rampReal) * 100) / 100 : null;
  // I6 no arm ends as a stub: no piece in or beside the interchange has a loose end (an end at the pilot, at an exit or where a hand-drawn road starts is not loose)
  const stubs = around.filter((r) => !r.hand).flatMap((r) => [[r.a, r.pts[0], r.cut[0]], [r.b, r.pts[r.pts.length - 1], r.cut[1]]]).filter(([n, p, cut]) => !cut && deg.get(n) === 1 && !(net.destinations || []).some((d) => Math.hypot(d.at[0] - p[0], d.at[1] - p[1]) < 0.03) && !handEnds.some((h) => Math.hypot(h[0] - p[0], h[1] - p[1]) < 0.06)).map((q) => q[1]);
  const fails = []; if (!I1) fails.push('I1'); if (dangling.length) fails.push('I2'); if (tight.length || loopsRedrawn.length) fails.push('I3'); /* rampRatio is reported only: a way cut at the pilot outline or a block edge makes it unreliable as a test */ if (flat.length) fails.push('I4'); if (stubs.length) fails.push('I6');
  list.push({ name: nm || `at ${c[0].toFixed(2)}, ${c[1].toFixed(2)}`, at: c.map((v) => Math.round(v * 1000) / 1000), box: box.map((v) => Math.round(v * 1000) / 1000), ramps: ramps.length, raisedOrSunk: lifted.length, km: Math.round(totKm * 100) / 100,
    ground: Object.fromEntries([...kinds].map(([k, v]) => [k, Math.round(v * 100) / 100])), blendedShare: Math.round((blendedKm / totKm) * 100) / 100, leastScale: Math.round(minScale * 100) / 100,
    rampKmGame: Math.round(rampGame * 100) / 100, rampKmReal: rampReal == null ? null : Math.round(rampReal * 100) / 100, rampRatio, danglingRamps: dangling.length, tightRamps: tight.length, loopsRedrawn: loopsRedrawn.length, flatJunction, sameLevelCrossings: flat.length, stubArms: stubs.length, flatAt: flat.map((q) => (Array.isArray(q) ? q : q.at || q).map ? (Array.isArray(q) ? q : q.at).map((v) => +v.toFixed(3)) : q), stubAt: stubs.map((q) => q.map((v) => +v.toFixed(3))), fails, marks: { dangling: dangling.concat(stubs), tight, loopsRedrawn, flat }, structures: [...new Set(g.filter((r) => r.structure && r.structure.name).map((r) => r.structure.name))] });
}
list.sort((a, b) => b.fails.length - a.fails.length || b.km - a.km);
const bad = list.filter((l) => l.fails.length);
const out = { _doc: 'The interchange check of the road map (ROAD_RULES.md section 16). One row per interchange found in roads/main_network.json. fails: I1 not whole in true-scale ground, I2 a slip road with a loose end, I3 a re-drawn ramp tighter than 16 m or a loop re-drawn in squeezed ground (a real ramp in true-scale ground is taken as it is; rampKmGame and rampKmReal are for reading only), I4 two roads cross at one level with no junction, I6 an arm that ends as a stub. Reads only. Made by tools/roads_check_interchanges.mjs.', made: new Date().toISOString().slice(0, 10),
  summary: { interchanges: list.length, pass: list.length - bad.length, fail: bad.length, byRule: { I1: list.filter((l) => l.fails.includes('I1')).length, I2: list.filter((l) => l.fails.includes('I2')).length, I3: list.filter((l) => l.fails.includes('I3')).length, I4: list.filter((l) => l.fails.includes('I4')).length, I6: list.filter((l) => l.fails.includes('I6')).length }, notCovered: 'the baked pilot (ITO, the station flyover, the Ranjit Singh flyover, the ISBT flyover, the Vikas Marg decks): true scale by construction, not in main_network.json' },
  interchanges: list.map(({ marks, ...l }) => l) };
fs.writeFileSync(path.join(roadsDir, 'interchange_check.json'), JSON.stringify(out, null, 1));
console.log('interchanges', list.length, 'pass', list.length - bad.length, 'fail', bad.length, JSON.stringify(out.summary.byRule));
for (const l of list) console.log(' ', (l.fails.join(',') || 'pass').padEnd(12), l.name.padEnd(40), 'ramps', String(l.ramps).padStart(2), 'km', String(l.km).padStart(5), 'blended', String(l.blendedShare).padStart(4), 'least scale', String(l.leastScale).padStart(4), 'loose', l.danglingRamps, 'tight', l.tightRamps, 'ramp km game/real', l.rampKmGame + '/' + l.rampKmReal, 'loops redrawn', l.loopsRedrawn, 'flat crossings', l.sameLevelCrossings, 'stub arms', l.stubArms, '|', Object.keys(l.ground).join('+'));

// ---- 2. the sheet: real layout beside the game layout, for every interchange that fails
const COL = { motorway: '#d8493f', trunk: '#e8843c', primary: '#e8843c', secondary: '#f2cf55', tertiary: '#ffffff', link: '#c9b27a', residential: '#ffffff' }, WID = { motorway: 6, trunk: 6, primary: 6, secondary: 4.5, tertiary: 3, link: 2.6, residential: 2 };
function drawSet(c, items, glow) { // items: { cls, level, pts, blended }
  for (const r of items) if (glow && r.blended) c.line(r.pts, { stroke: '#b7a6e0', strokeWidth: WID[r.cls] + 8, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.45 });
  for (const lvl of [-1, 0, 1, 2]) { const L = items.filter((r) => (lvl === -1 ? r.level < 0 : lvl === 2 ? r.level >= 2 : r.level === lvl));
    for (const r of L) { if (lvl > 0) c.line(r.pts, { stroke: '#f4f0e6', strokeWidth: WID[r.cls] + 7, strokeLinecap: 'butt' }); c.line(r.pts, { stroke: lvl > 0 ? '#111' : lvl < 0 ? '#6b7785' : '#8c8672', strokeWidth: WID[r.cls] + (lvl > 0 ? 3.2 : 1.6), strokeLinecap: lvl > 0 ? 'butt' : 'round', strokeLinejoin: 'round', ...(lvl < 0 ? { strokeDasharray: '5 4' } : {}) }); }
    for (const r of L) c.line(r.pts, { stroke: COL[r.cls], strokeWidth: WID[r.cls], strokeLinecap: lvl > 0 ? 'butt' : 'round', strokeLinejoin: 'round', opacity: lvl < 0 ? 0.6 : 1 }); }
}
const PW = 392, PH = 330, GAP = 8, HEAD = 96, ROWH = PH + 46;
const cols = 2; const rows = Math.ceil(bad.length / cols); const W = cols * (2 * PW + GAP) + (cols + 1) * 12, H = HEAD + rows * ROWH + 40;
const parts = [];
parts.push(`<text x="14" y="30" font-family="${FONT}" font-size="21" font-weight="700" fill="#1d1d1b">${esc(`Interchanges that fail the check: ${bad.length} of ${list.length}${process.argv.includes('--after') ? ', after the round of 2026-11-16' : '. Before any fix.'}`)}</text>`);
parts.push(`<text x="14" y="52" font-family="${FONT}" font-size="12.5" fill="#333">${esc('For each one: the real layout from the map data (left) and the game layout today (right), at one scale, north up. Black edge: raised. Dashed: below ground. Tan: ramp. Violet glow: re-drawn in squeezed ground.')}</text>`);
parts.push(`<text x="14" y="71" font-family="${FONT}" font-size="12.5" fill="#333">${esc('Red ring: a slip road with a loose end (I2). Red cross: two roads cross at one level with no junction (I4). Red dot: a ramp tighter than 16 m or a loop re-drawn in squeezed ground (I3). I1: not whole in true-scale ground.')}</text>`);
bad.forEach((l, k) => {
  const col = k % cols, row = Math.floor(k / cols); const X = 12 + col * (2 * PW + GAP + 12), Y = HEAD + row * ROWH;
  const rb = [gameToReal([l.box[0], l.box[1]]), gameToReal([l.box[2], l.box[1]]), gameToReal([l.box[0], l.box[3]]), gameToReal([l.box[2], l.box[3]]), gameToReal(l.at)].filter(Boolean);
  const rx0 = Math.min(...rb.map((p) => p[0])), rx1 = Math.max(...rb.map((p) => p[0])), ry0 = Math.min(...rb.map((p) => p[1])), ry1 = Math.max(...rb.map((p) => p[1]));
  const spanKm = Math.max(0.42, (l.box[2] - l.box[0]) * 1.12, (l.box[3] - l.box[1]) * 1.12 * (PW / PH), (rx1 - rx0) * 1.12, (ry1 - ry0) * 1.12 * (PW / PH)); const s = PW / spanKm; const hk = PH / s;
  const view = (cx, cy) => [cx - spanKm / 2, cy - hk / 2, cx + spanKm / 2, cy + hk / 2];
  // the game today
  const cg = new Canvas(view(l.at[0], l.at[1]), s); cg.rectPx(0, 0, PW, PH, { fill: '#f4f0e6' });
  drawSet(cg, roads.filter((r) => cg.anyIn(r.pts, 0.05)).map((r) => ({ cls: r.cls, level: r.level, pts: r.pts, blended: r.source !== 'real' })), true);
  for (const p of l.marks.dangling) cg.circle(p, 7, { fill: 'none', stroke: '#d00020', strokeWidth: 2.4 });
  for (const f of l.marks.flat) cg.add(`<path d="M${cg.X(f.at[0]) - 6},${cg.Y(f.at[1]) - 6} l12,12 m0,-12 l-12,12" stroke="#d00020" stroke-width="2.6"/>`);
  for (const t of l.marks.tight.concat(l.marks.loopsRedrawn)) cg.circle(t.at, 4, { fill: '#d00020', stroke: '#fff', strokeWidth: 1 });
  // the real layout
  const cr = new Canvas(view((rx0 + rx1) / 2, (ry0 + ry1) / 2), s); cr.rectPx(0, 0, PW, PH, { fill: '#eef3ea' });
  if (real) drawSet(cr, real.filter((w) => cr.anyIn(w.p, 0.05)).map((w) => ({ cls: /_link$/.test(w.tags.highway) ? 'link' : w.tags.highway, level: w.tags.tunnel && w.tags.tunnel !== 'no' ? -1 : w.tags.bridge && w.tags.bridge !== 'no' ? Math.max(1, parseInt(w.tags.layer, 10) || 1) : 0, pts: w.p })), false);
  else cr.textPx(20, 40, 'map data not on this machine', { size: 12, halo: false });
  const bar = Math.round(spanKm * 0.25 * 20) / 20 || 0.05; const barPx = bar * s;
  parts.push(`<svg x="${X}" y="${Y + 24}" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">${cr.out.join('')}<rect x="10" y="${PH - 18}" width="${barPx}" height="5" fill="#222"/><text x="${14 + barPx}" y="${PH - 12}" font-family="${FONT}" font-size="11" fill="#222">${Math.round(bar * 1000)} m</text><text x="10" y="18" font-family="${FONT}" font-size="12" font-weight="700" fill="#2f5d2f">Real (map data)</text></svg>`);
  parts.push(`<svg x="${X + PW + GAP}" y="${Y + 24}" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">${cg.out.join('')}<text x="10" y="18" font-family="${FONT}" font-size="12" font-weight="700" fill="#7a1020">Game today</text></svg>`);
  parts.push(`<rect x="${X}" y="${Y + 24}" width="${2 * PW + GAP}" height="${PH}" fill="none" stroke="#999" stroke-width="1"/>`);
  const why = [l.fails.includes('I1') ? `${Math.round(l.blendedShare * 100)}% of it is in squeezed ground (least scale ${l.leastScale})` : null, l.danglingRamps ? `${l.danglingRamps} loose slip road end${l.danglingRamps > 1 ? 's' : ''}` : null, l.tightRamps + l.loopsRedrawn ? `${l.tightRamps + l.loopsRedrawn} tight or re-drawn ramp${l.tightRamps + l.loopsRedrawn > 1 ? 's' : ''}` : null, l.sameLevelCrossings ? `${l.sameLevelCrossings} crossing${l.sameLevelCrossings > 1 ? 's' : ''} at one level` : null].filter(Boolean).join('. ');
  parts.push(`<text x="${X}" y="${Y + 16}" font-family="${FONT}" font-size="14" font-weight="700" fill="#1d1d1b">${esc(`${k + 1}. ${l.name}`)}<tspan font-weight="400" font-size="12" fill="#7a1020">${esc('   ' + l.fails.join(' ') + ': ' + why)}</tspan></text>`);
});
parts.push(`<text x="14" y="${H - 14}" font-family="${FONT}" font-size="11.5" fill="#444">${esc('Map data © OpenStreetMap contributors. Check: tools/roads_check_interchanges.mjs. Numbers: roads/interchange_check.json. Rule: ROAD_RULES.md section 16.')}</text>`);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#fbf8f1"/>${parts.join('\n')}</svg>`;
const sheet = process.argv.includes('--after') ? 'interchanges_after' : 'interchanges_before'; const png = path.join(roadsDir, sheet + '.png');
await sharp(Buffer.from(svg), { density: 144 }).resize({ width: W * 2 }).png({ compressionLevel: 9 }).toFile(png);
fs.mkdirSync(reportDir, { recursive: true }); const tag = `roads_${sheet}_v${ver}.jpg`;
await sharp(png).resize({ width: 1600 }).jpeg({ quality: 86 }).toFile(path.join(reportDir, tag)); fs.copyFileSync(path.join(reportDir, tag), path.join(mapDir, 'history', tag));
console.log('wrote roads/' + sheet + '.png', W + 'x' + H, 'and', tag);

// ---- 3. AIIMS on its own: the whole junction, real and game, with the true-scale footprint that cuts it
if (!process.argv.includes('--after')) { const warp = JSON.parse(fs.readFileSync(path.join(roadsDir, 'warp.json'), 'utf8')); const g = warp.groups.find((q) => q.id === 'aiims');
  const PW2 = 790, PH2 = 800; const rv = [-2.95, -5.85, -1.2, -4.08]; const s2 = PW2 / (rv[2] - rv[0]); const hk = PH2 / s2; const view = (cx, cy) => [cx - (rv[2] - rv[0]) / 2, cy - hk / 2, cx + (rv[2] - rv[0]) / 2, cy + hk / 2];
  const rc = [(rv[0] + rv[2]) / 2, (rv[1] + rv[3]) / 2]; const gc = [rc[0] + g.shift[0], rc[1] + g.shift[1]];
  const cr = new Canvas(view(rc[0], rc[1]), s2), cg = new Canvas(view(gc[0], gc[1]), s2); cr.rectPx(0, 0, PW2, PH2, { fill: '#eef3ea' }); cg.rectPx(0, 0, PW2, PH2, { fill: '#f4f0e6' });
  const fp = g.realFootprint, fpGame = fp.map((p) => [p[0] + g.shift[0], p[1] + g.shift[1]]);
  // the footprint an interchange rule would give: the hull of every ramp and flyover of the junction in the map data, plus 60 m
  const jn = real ? real.filter((w) => (/_link$/.test(w.tags.highway) || w.tags.bridge) && w.p.every((p) => p[0] > -2.75 && p[0] < -1.45 && p[1] > -5.45 && p[1] < -4.15)) : [];
  const hull = (pts) => { const q = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr2 = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of q) { while (lo.length >= 2 && cr2(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (const p of q.reverse()) { while (up.length >= 2 && cr2(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const want = jn.length ? hull(jn.flatMap((w) => w.p.flatMap((p) => [[p[0] - 0.06, p[1] - 0.06], [p[0] + 0.06, p[1] - 0.06], [p[0] + 0.06, p[1] + 0.06], [p[0] - 0.06, p[1] + 0.06]]))) : null;
  if (real) drawSet(cr, real.filter((w) => cr.anyIn(w.p, 0.05)).map((w) => ({ cls: /_link$/.test(w.tags.highway) ? 'link' : w.tags.highway, level: w.tags.tunnel && w.tags.tunnel !== 'no' ? -1 : w.tags.bridge && w.tags.bridge !== 'no' ? Math.max(1, parseInt(w.tags.layer, 10) || 1) : 0, pts: w.p })), false);
  drawSet(cg, roads.filter((r) => cg.anyIn(r.pts, 0.05)).map((r) => ({ cls: r.cls, level: r.level, pts: r.pts, blended: r.source !== 'real' })), true);
  for (const l of list) for (const f of l.marks.flat) if (cg.inView(f.at)) cg.add(`<path d="M${cg.X(f.at[0]) - 7},${cg.Y(f.at[1]) - 7} l14,14 m0,-14 l-14,14" stroke="#d00020" stroke-width="3"/>`);
  cr.poly(fp, { fill: '#7a1020', fillOpacity: 0.06, stroke: '#7a1020', strokeWidth: 2.2, strokeDasharray: '9 5' }); cg.poly(fpGame, { fill: 'none', stroke: '#7a1020', strokeWidth: 2.2, strokeDasharray: '9 5' });
  if (want) { cr.poly(want, { fill: 'none', stroke: '#0a7d4f', strokeWidth: 2.6 }); cg.poly(want.map((p) => [p[0] + g.shift[0], p[1] + g.shift[1]]), { fill: 'none', stroke: '#0a7d4f', strokeWidth: 2.6, opacity: 0.55 }); }
  const lab = (c, p, t, o = {}) => c.text(p, t, { size: 12.5, weight: 600, ...o });
  lab(cr, [-2.72, -4.93], 'Ring Road, from Dhaula Kuan'); lab(cr, [-1.62, -5.02], 'Ring Road, to South Extension'); lab(cr, [-1.88, -4.14], 'Aurobindo Marg, to the tomb', { anchor: 'middle' }); lab(cr, [-2.3, -5.75], 'Aurobindo Marg, to Qutub Minar'); lab(cr, [-1.62, -4.33], 'Barapullah: ends here'); lab(cr, [-2.02, -4.78], 'AIIMS flyover (Ring Road over Aurobindo Marg)', { anchor: 'middle', size: 11.5 }); lab(cr, [-2.3, -4.68], 'two loops, both north of the Ring Road', { anchor: 'end', size: 11.5 });
  const W2 = 2 * PW2 + 36, H2 = PH2 + 150; const barPx = 0.25 * s2;
  const svg2 = `<svg xmlns="http://www.w3.org/2000/svg" width="${W2}" height="${H2}" viewBox="0 0 ${W2} ${H2}"><rect width="100%" height="100%" fill="#fbf8f1"/>
<text x="14" y="30" font-family="${FONT}" font-size="21" font-weight="700" fill="#1d1d1b">${esc('AIIMS today: the real junction (left) and the game (right), at one scale')}</text>
<text x="14" y="52" font-family="${FONT}" font-size="12.5" fill="#333">${esc('North up. Black edge: raised. Tan: ramp. Violet glow: re-drawn in squeezed ground. Red cross: two roads cross at one level with no junction.')}</text>
<svg x="12" y="66" width="${PW2}" height="${PH2}" viewBox="0 0 ${PW2} ${PH2}">${cr.out.join('')}<rect x="12" y="${PH2 - 20}" width="${barPx}" height="6" fill="#222"/><text x="${18 + barPx}" y="${PH2 - 13}" font-family="${FONT}" font-size="12" fill="#222">250 m</text><text x="12" y="20" font-family="${FONT}" font-size="14" font-weight="700" fill="#2f5d2f">Real (map data)</text></svg>
<svg x="${24 + PW2}" y="66" width="${PW2}" height="${PH2}" viewBox="0 0 ${PW2} ${PH2}">${cg.out.join('')}<text x="12" y="20" font-family="${FONT}" font-size="14" font-weight="700" fill="#7a1020">Game today</text></svg>
<rect x="12" y="66" width="${PW2}" height="${PH2}" fill="none" stroke="#999"/><rect x="${24 + PW2}" y="66" width="${PW2}" height="${PH2}" fill="none" stroke="#999"/>
<line x1="16" y1="${H2 - 62}" x2="52" y2="${H2 - 62}" stroke="#7a1020" stroke-width="2.4" stroke-dasharray="9 5"/><text x="60" y="${H2 - 58}" font-family="${FONT}" font-size="12.5" fill="#222">${esc('The true-scale footprint today: a box round three sketch points (AIIMS gate, INA, the Seva hospital). Inside it the road is real. Outside it the road is squeezed and re-drawn.')}</text>
<line x1="16" y1="${H2 - 40}" x2="52" y2="${H2 - 40}" stroke="#0a7d4f" stroke-width="2.8"/><text x="60" y="${H2 - 36}" font-family="${FONT}" font-size="12.5" fill="#222">${esc('The footprint the interchange rule would give: every ramp and flyover of the junction, plus 60 m. Proposed, not applied.')}</text>
<text x="16" y="${H2 - 14}" font-family="${FONT}" font-size="11.5" fill="#444">${esc('Map data © OpenStreetMap contributors. Made by tools/roads_check_interchanges.mjs. Nothing in the network was changed.')}</text></svg>`;
  const png2 = path.join(roadsDir, 'interchange_aiims_before.png'); await sharp(Buffer.from(svg2), { density: 144 }).resize({ width: W2 * 2 }).png({ compressionLevel: 9 }).toFile(png2);
  const tag2 = `roads_interchange_aiims_before_v${ver}.jpg`; await sharp(png2).resize({ width: 1600 }).jpeg({ quality: 88 }).toFile(path.join(reportDir, tag2)); fs.copyFileSync(path.join(reportDir, tag2), path.join(mapDir, 'history', tag2));
  if (want) { const xs = want.map((p) => p[0]), ys = want.map((p) => p[1]); console.log('AIIMS: footprint today (real km)', JSON.stringify(fp), '| footprint by the rule: x', Math.min(...xs).toFixed(2), 'to', Math.max(...xs).toFixed(2), 'y', Math.min(...ys).toFixed(2), 'to', Math.max(...ys).toFixed(2), '| junction ways', jn.length); }
  console.log('wrote roads/interchange_aiims_before.png and', tag2); }

// ---- 4. --footprints: the true-scale footprint each interchange needs (rule I1), in REAL km, for tools/roads_warp.mjs.
// Made once from the network of step 1 (before interchanges had footprints) and kept: roads/interchange_footprints.json.
if (process.argv.includes('--footprints')) {
  const hull2 = (pts) => { const q = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (const p of q.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const SHIFT_OF = [[/AIIMS|INA and the west end/, 'aiims'], [/Dhaula Kuan/, 'dk'], [/Geeta Colony|Nizamuddin: Mathura|Nizamuddin bridge, west/, 'core']];
  const fp = bad.filter((l) => l.fails.includes('I1')).map((l) => { const members = roads.filter((r) => (r.cls === 'link' || r.level !== 0) && r.pts.some((p) => p[0] >= l.box[0] && p[0] <= l.box[2] && p[1] >= l.box[1] && p[1] <= l.box[3]));
    const realPts = members.flatMap((r) => r.pts.filter((_, i) => i % 2 === 0).map((p) => gameToReal(p)).filter(Boolean)); const h = hull2(realPts).map((p) => p.map((v) => Math.round(v * 1000) / 1000));
    const c = h.reduce((a, p) => [a[0] + p[0] / h.length, a[1] + p[1] / h.length], [0, 0]); const g = l.at; const rc = gameToReal(g) || c;
    return { name: l.name, with: (SHIFT_OF.find(([re]) => re.test(l.name)) || [0, 'own'])[1], ownShift: [Math.round((g[0] - rc[0]) * 1000) / 1000, Math.round((g[1] - rc[1]) * 1000) / 1000], realHull: h }; });
  fs.writeFileSync(path.join(roadsDir, 'interchange_footprints.json'), JSON.stringify({ _doc: 'The true-scale footprint each interchange needs (ROAD_RULES.md section 16, rule I1): the hull of its ramps and raised or sunk pieces, in REAL km. with: the group whose shift it takes (aiims, dk), core (no shift), or own (ownShift: where the warp of step 1 had put its centre). Read by tools/roads_warp.mjs, which adds 60 m and drops any footprint the warp cannot hold. Made by tools/roads_check_interchanges.mjs --footprints from the step 1 network.', footprints: fp }, null, 1));
  console.log('wrote roads/interchange_footprints.json:', fp.map((f) => f.name + ' (' + f.with + ', ' + f.realHull.length + ' pts)').join('; '));
}
