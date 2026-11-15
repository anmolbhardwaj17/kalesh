// P2-186 step 1: draws the main road network (roads/main_network.json) with the built pilot's baked roads.
// Writes roads/roads_main_overview.png and the close-ups roads/roads_closeup_<name>.png, and 1600 px dashboard
// copies harness/reports/mapdesign/roads_*_v<N>.jpg (also kept in history/).
// Run: node harness/design/map/tools/roads_draw.mjs <version> [only]
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, save, mapDir, INSP } from './svg.mjs';
import { roadsDir, PILOT, CORE_R } from './roads_warp.mjs';
import { MAP_EDGE, DISTRICTS, LANDMARKS, FLOODPLAIN } from './design_geo.mjs';
import { EXITS, ARMS, AIRPORT } from './roads_edge_data.mjs';
import { BLOCKS } from './design_play.mjs';
import { scaleBar, northArrow } from './layers.mjs';

const ver = process.argv[2] || '1'; const only = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
// --metro-plan: draw the proposed Metro layer (roads/metro_plan.json) in place of the old one, on the overview only, as a separate picture
const metroPlan = JSON.parse(fs.readFileSync(path.join(roadsDir, 'metro.json'), 'utf8')); // the Metro layer (tools/roads_metro.mjs)
const net = JSON.parse(fs.readFileSync(path.join(roadsDir, 'main_network.json'), 'utf8'));
const lay = JSON.parse(fs.readFileSync(path.join(roadsDir, 'frame_layers.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const places = fs.existsSync(path.join(roadsDir, 'places_check.json')) ? JSON.parse(fs.readFileSync(path.join(roadsDir, 'places_check.json'), 'utf8')) : null;

const COL = { motorway: '#d8493f', trunk: '#e8843c', primary: '#f2b63c', secondary: '#f7e58a', tertiary: '#ffffff', link: '#f3d9a4', residential: '#ffffff' };
const WID = { motorway: 5.2, trunk: 4.6, primary: 4, secondary: 3.1, tertiary: 2.1, link: 1.7, residential: 1.5 };
const WATER = '#9cc4e4', GREEN = '#cfe3b8', CLOSED = '#e4e2cf', LAND = '#f4f0e6', BLEND = '#b7a6e0';

function draw(view, pxKm, title, sub, o = {}) {
  const c = new Canvas(view, pxKm, { l: 16, t: 74, r: 16, b: 150 });
  const k = Math.max(0.55, Math.min(2.2, pxKm / 230)); // line weight factor
  const F = o.font || 1; const lab = (p, t, q) => c.label(p, t, { ...q, size: (q.size || 11) * F, haloW: 3.2 * F });
  c.textPx(20, 34, title, { size: 23, weight: 700, halo: false }); c.textPx(20, 58, sub, { size: 13, halo: false, fill: '#333' });
  c.clipStart('m');
  c.rectKm(view[0], view[1], view[2] - view[0], view[3] - view[1], { fill: '#e9e6dc' });
  c.poly(MAP_EDGE, { fill: LAND, stroke: 'none' });
  c.defs.push(`<clipPath id="edge"><polygon points="${MAP_EDGE.map((p) => c.pt(p)).join(' ')}"/></clipPath>`); c.add('<g clip-path="url(#edge)">');
  // land: closed land, green, floodplain, water
  for (const a of lay.closedLand) if (c.anyIn(a.p, 0.5)) c.poly(a.p, { fill: CLOSED, stroke: 'none' });
  c.poly(FLOODPLAIN, { fill: '#dfeccb', stroke: 'none', opacity: 0.8 });
  for (const a of lay.green) if (c.anyIn(a.p, 0.5)) c.poly(a.p, { fill: GREEN, stroke: 'none' });
  for (const g of base.open) for (const r of g.rings) if (c.anyIn(r, 0.2)) c.poly(r, { fill: GREEN, stroke: 'none' });
  for (const a of lay.water) if (c.anyIn(a.p, 0.5)) c.poly(a.p, { fill: WATER, stroke: 'none' });
  for (const w of base.water) for (const r of w.rings) if (r.length > 2 && c.anyIn(r, 0.2)) c.poly(r, { fill: WATER, stroke: 'none' });
  c.add('</g>');
  // blocks, by tier
  for (const b of BLOCKS) for (const r of b.r) if (c.inView([r[0] + r[2] / 2, r[1] + r[3] / 2], 0.5)) c.rectKm(r[0], r[1], r[2], r[3], { fill: b.tier === 'A' ? '#e4572e' : b.tier === 'S' ? '#8e44ad' : '#f2a541', opacity: 0.16, stroke: b.tier === 'A' ? '#c0392b' : b.tier === 'S' ? '#8e44ad' : '#b9770e', strokeWidth: 0.8 });
  if (o.districts) for (const d of DISTRICTS) c.poly(d.poly, { fill: 'none', stroke: d.color, strokeWidth: 1.2, strokeDasharray: '2 5', opacity: 0.7 });
  // rail
  const railLine = (p, w = 1) => { c.line(p, { stroke: '#3b3b3b', strokeWidth: 2.2 * k * w }); c.line(p, { stroke: '#fff', strokeWidth: 1 * k * w, strokeDasharray: `${5 * k} ${5 * k}` }); };
  for (const r of base.rail) if (r.k === 'rail' && c.anyIn(r.p)) railLine(r.p, 0.7);
  for (const r of net.rail) if (c.anyIn(r.pts)) railLine(r.pts, 0.7);
  // pilot minor streets (faint), so the built centre reads as built
  if (pxKm >= 200) for (const r of base.minor) if (c.anyIn(r.p)) c.line(r.p, { stroke: '#cfc9bb', strokeWidth: 0.8 * k });
  // roads: casing pass then fill pass, ground first, then raised
  const pilotRoads = base.roads.map((r) => ({ cls: r.c, level: r.b ? 1 : r.t ? -1 : 0, source: 'pilot', status: r.x ? 'closed' : 'drive', pts: r.p, name: r.n }));
  const all = pilotRoads.concat(net.roads);
  const vis = all.filter((r) => c.anyIn(r.pts, 0.2));
  for (const r of vis) if (r.source === 'blended') c.line(r.pts, { stroke: BLEND, strokeWidth: (WID[r.cls] + 7) * k, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.38 });
  for (const lvl of [-1, 0, 1, 2]) {
    const L = vis.filter((r) => (lvl === -1 ? r.level < 0 : lvl === 2 ? r.level >= 2 : r.level === lvl));
    for (const r of L) { if (r.source === 'invented') continue; const w = WID[r.cls] * k; c.line(r.pts, { stroke: lvl > 0 ? '#1d1d1b' : lvl < 0 ? '#7b8794' : '#8c8672', strokeWidth: w + (lvl > 0 ? 2.6 * k : 1.5 * k), strokeLinecap: lvl > 0 ? 'butt' : 'round', strokeLinejoin: 'round', ...(lvl < 0 ? { strokeDasharray: `${6 * k} ${4 * k}` } : {}) }); }
    for (const r of L) { const w = WID[r.cls] * k;
      if (r.source === 'invented') { c.line(r.pts, { stroke: INSP, strokeWidth: 2.4 * k, strokeDasharray: `${7 * k} ${4 * k}`, strokeLinecap: 'round' }); continue; }
      c.line(r.pts, { stroke: r.status === 'closed' ? '#bdbdbd' : COL[r.cls], strokeWidth: w, strokeLinecap: lvl > 0 ? 'butt' : 'round', strokeLinejoin: 'round', opacity: lvl < 0 ? 0.55 : 1 }); }
  }
  // Metro
  if (metroPlan) { const W = 3.4 * k;
    for (const L of metroPlan.lines) for (const st of L.stretches) { if (L.gatesOnly) continue; /* gates only: two station gates, no track (owner, 2026-11-16) */ const op = L.skyline ? 0.55 : 1;
      if (st.level === 'underground') c.line(st.pts, { stroke: L.color, strokeWidth: W, strokeDasharray: `${W * 1.6} ${W}`, opacity: op });
      else if (st.level === 'elevated') { c.line(st.pts, { stroke: '#1d1d1b', strokeWidth: W + 2 * k, strokeLinejoin: 'round', opacity: op }); c.line(st.pts, { stroke: L.color, strokeWidth: W, strokeLinejoin: 'round', opacity: op }); }
      else { c.line(st.pts, { stroke: L.color, strokeWidth: W, opacity: op }); c.line(st.pts, { stroke: '#fff', strokeWidth: W * 0.3 }); } }
    for (const L of metroPlan.lines) for (const p of L.portals) c.add(`<path d="M${c.X(p.at[0])},${c.Y(p.at[1]) - 5 * k} l${4.5 * k},${8 * k} h${-9 * k} Z" fill="#fff" stroke="#222" stroke-width="${1.1 * k}"/>`);
    const seen = []; for (const L of metroPlan.lines) for (const st of L.stations) { if (!c.inView(st.at)) continue; c.circle(st.at, (st.built ? 5 : 3.6) * k, { fill: st.gate ? '#fff' : '#ddd', stroke: st.built ? '#c0392b' : '#222', strokeWidth: (st.built ? 2.2 : 1.3) * k }); if (!seen.some((q) => q.name === st.name)) { lab(st.at, st.name, { size: 9.5, weight: 600, fill: st.invented ? INSP : '#1d3557', italic: st.invented, gap: 6 }); seen.push(st); } }
  } else {
  for (const m of net.metro) if (c.anyIn(m.pts)) c.line(m.pts, { stroke: m.color, strokeWidth: 2.2 * k, opacity: m.level === 'underground' ? 0.55 : 0.95, ...(m.level === 'underground' ? { strokeDasharray: `${3 * k} ${4 * k}` } : {}) });
  for (const r of base.rail) if (r.k === 'metro' && c.anyIn(r.p)) c.line(r.p, { stroke: '#1e73be', strokeWidth: 2.2 * k, opacity: 0.9 });
  }
  // frame, pilot, core circle
  const circle = []; for (let i = 0; i <= 120; i++) circle.push([CORE_R * Math.cos((i / 120) * 2 * Math.PI), CORE_R * Math.sin((i / 120) * 2 * Math.PI)]);
  c.line(circle, { stroke: '#6b5ca5', strokeWidth: 1.3, strokeDasharray: '3 6', opacity: 0.8 });
  c.poly(PILOT, { fill: 'none', stroke: '#222', strokeWidth: 1.5, strokeDasharray: '9 4', opacity: 0.8 });
  c.poly(MAP_EDGE, { fill: 'none', stroke: '#111', strokeWidth: 2.4 });
  // the airport wall and runways, the exits, the closed side arms
  c.poly(AIRPORT.fence, { fill: 'none', stroke: '#6f6f6f', strokeWidth: 2.2 * k }); for (const r of AIRPORT.runways) c.line([r.a, r.b], { stroke: '#8a8a82', strokeWidth: 3.5 * k });
  for (const [n, x, y] of ARMS) if (c.inView([x, y])) { c.add(`<g transform="translate(${c.X(x)},${c.Y(y)})"><rect x="-6" y="-6" width="12" height="12" fill="#fff" stroke="#7a1020" stroke-width="1.8"/><path d="M-4,-4 L4,4 M-4,4 L4,-4" stroke="#7a1020" stroke-width="1.8"/></g>`); if (o.closureNames) lab([x, y], n, { size: 9.5, fill: '#7a1020', weight: 500, gap: 9 }); }
  for (const e of EXITS) if (c.inView(e.at)) { c.circle(e.at, 9 * Math.max(1, k), { fill: '#b00020', stroke: '#fff', strokeWidth: 2 }); c.text(e.at, e.id, { size: 9.5, weight: 700, fill: '#fff', anchor: 'middle', dy: 3.5, halo: false }); lab(e.at, `${e.name}: ${e.road}`, { size: 11.5, fill: '#8a0019', weight: 700, gap: 12, must: true }); }
  if (o.loose) for (const l of net.loose) if (l.cls !== 'tertiary' && l.cls !== 'link' && c.inView(l.at)) c.circle(l.at, 4.5, { fill: 'none', stroke: '#b00020', strokeWidth: 1.6 });
  // names: landmarks first (never dropped), then corridors and long roads
  for (const [n, x, y, t] of LANDMARKS) if (c.inView([x, y]) && t !== 'sky') { c.circle([x, y], t === 'hero' ? 4.5 : 3.2, { fill: '#111', stroke: '#fff', strokeWidth: 1.2 }); lab([x, y], n, { size: t === 'hero' ? 12.5 : 11, weight: t === 'hero' ? 700 : 600, must: true }); }
  const seen = new Set(); if (places && o.places) for (const p of places.places) if (p.game && c.inView(p.game) && !LANDMARKS.some((l) => l[0] === p.name) && p.kind !== 'closure' && !seen.has(p.name) && seen.add(p.name)) { c.circle(p.game, 2.4, { fill: p.nameKind === 'insp' ? INSP : '#333', stroke: '#fff', strokeWidth: 0.8 }); lab(p.game, p.name, { size: 10, fill: p.nameKind === 'insp' ? INSP : '#333', italic: p.nameKind === 'insp' }); }
  const named = new Map();
  for (const r of vis) { const n = r.name || ''; if (!n || r.cls === 'link') continue; const L = r.lengthKm || 0; const cur = named.get(n); const pl = r.source === 'pilot' ? (() => { let s = 0; for (let i = 1; i < r.pts.length; i++) s += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); return s; })() : L; if (!cur || pl > cur.L) named.set(n, { L: pl, r }); }
  const minL = o.nameMinKm ?? 0.35;
  for (const [n, { L, r }] of [...named].sort((a, b) => (b[1].r.corridor ? 1 : 0) - (a[1].r.corridor ? 1 : 0) || b[1].L - a[1].L)) { if (L < (r.corridor || r.hand ? 0.05 : minL)) continue; const m = r.pts[Math.floor(r.pts.length / 2)]; if (!c.inView(m)) continue; lab(m, n, { size: r.corridor || r.hand ? 11.5 : 10, fill: r.source === 'invented' ? INSP : '#3d3a33', weight: r.corridor || r.hand ? 600 : 500, gap: 6, italic: r.source === 'invented' }); }
  // structures by name
  const st = new Map(); for (const r of net.roads) if (r.structure && r.structure.name && c.inView(r.pts[Math.floor(r.pts.length / 2)])) st.set(r.structure.name, r);
  for (const [n, r] of st) lab(r.pts[Math.floor(r.pts.length / 2)], `${n} (${r.structure.heightM > 0 ? '+' : ''}${r.structure.heightM} m)`, { size: 9.5, fill: '#111', weight: 600, gap: 7 });
  for (const s of base.structures) if (s.n && c.inView(s.at) && pxKm >= 300) c.label(s.at, `${s.n} ${s.k === 'tunnel' ? '(-' + s.down.toFixed(1) : '(+' + s.up.toFixed(1)} m)`, { size: 9.5, fill: '#111', weight: 600, gap: 7 });
  c.clipEnd();
  // legend
  let x = 20, y = c.H - 128; const item = (w, fn, text) => { fn(x, y); c.textPx(x + 42, y + 4, text, { size: 12, halo: false }); x += w; };
  const ln = (col, wd, extra = '') => (X, Y) => c.add(`<line x1="${X}" y1="${Y}" x2="${X + 34}" y2="${Y}" stroke="${col}" stroke-width="${wd}" ${extra}/>`);
  const cased = (col, wd, casing = '#8c8672', cw = 1.5) => (X, Y) => { ln(casing, wd + cw)(X, Y); ln(col, wd)(X, Y); };
  item(150, cased(COL.motorway, 5), 'Expressway'); item(130, cased(COL.trunk, 4.6), 'Fast road'); item(140, cased(COL.primary, 4), 'Main road'); item(120, cased(COL.secondary, 3.1), 'Avenue'); item(120, cased(COL.tertiary, 2.1), 'Street'); item(150, cased(COL.link, 1.7), 'Ramp or slip');
  x = 20; y += 26;
  item(220, cased(COL.trunk, 4.6, '#1d1d1b', 2.6), 'Flyover or bridge (black edge)'); item(220, (X, Y) => { ln('#7b8794', 6, 'stroke-dasharray="6 4"')(X, Y); ln(COL.trunk, 4.4, 'opacity="0.55"')(X, Y); }, 'Tunnel or underpass (dashed)'); item(260, (X, Y) => { ln(BLEND, 12, 'opacity="0.45" stroke-linecap="round"')(X, Y); cased(COL.trunk, 4.6)(X, Y); }, 'Real road, re-drawn in squeezed ground'); item(220, ln(INSP, 2.4, 'stroke-dasharray="7 4"'), 'Invented road'); item(170, ln('#bdbdbd', 4), 'Closed road');
  x = 20; y += 26;
  item(130, (X, Y) => { ln('#3b3b3b', 2.4)(X, Y); ln('#fff', 1, 'stroke-dasharray="5 5"')(X, Y); }, 'Railway'); item(200, (X, Y) => { ln('#1d1d1b', 5.4)(X, Y); ln('#1e73be', 3.4)(X, Y); }, 'Metro on a viaduct (line colour)'); item(190, ln('#7b3fa0', 3.4, 'stroke-dasharray="5.5 3.4"'), 'Metro underground'); item(190, (X, Y) => c.add(`<g transform="translate(${X + 17},${Y})"><rect x="-6" y="-6" width="12" height="12" fill="#fff" stroke="#b00020" stroke-width="2"/><path d="M-4,-4 L4,4 M-4,4 L4,-4" stroke="#b00020" stroke-width="2"/></g>`), 'Side arm closed at a junction');
  item(170, (X, Y) => c.add(`<circle cx="${X + 17}" cy="${Y}" r="8" fill="#b00020"/>`), 'Exit: a manned border');
  item(170, ln('#222', 1.5, 'stroke-dasharray="9 4"'), 'Built pilot (baked)'); item(170, ln('#6b5ca5', 1.4, 'stroke-dasharray="3 6"'), '3 km true-scale circle'); item(150, ln('#111', 2.4), 'Map edge');
  x = 20; y += 26;
  item(170, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: '#e4572e', opacity: 0.25, stroke: '#c0392b' }), 'Walkable block'); item(150, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: '#8e44ad', opacity: 0.25, stroke: '#8e44ad' }), 'Mission set'); item(150, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: '#f2a541', opacity: 0.3, stroke: '#b9770e' }), 'Hero strip');
  item(120, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: GREEN }), 'Green'); item(160, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: CLOSED }), 'Army or airfield'); item(110, (X, Y) => c.rectPx(X, Y - 7, 34, 14, { fill: WATER }), 'Water');
  c.textPx(x + 20, y + 4, 'Road names: real, plain. Invented: magenta italic. Map data: © OpenStreetMap contributors (ODbL).', { size: 11.5, halo: false, fill: '#444' });
  scaleBar(c, c.W - 30 - (o.barKm || 1) * pxKm, c.H - 28, o.barKm || 1); northArrow(c, c.W - 46, 118);
  return c;
}

const VIEWS = [
  ['main_overview', [-9.5, -8.1, 5.75, 7.05], 225, 'Kalesh road map, step 1 done: the main network, the edge, the exits and the Metro', 'Game space, north up. Real main roads in true-scale ground, real roads re-drawn in squeezed ground, invented roads, flyovers, tunnels, bridges, rail and Metro. The built pilot keeps its baked roads.', { barKm: 2, nameMinKm: 0.9, districts: true, closureNames: true, font: 1.45 }],
  ['closeup_aiims', [-2.75, -4.85, 0.45, -3.05], 500, 'Close-up: AIIMS, INA and the Ring Road east to South Extension', 'The AIIMS cloverleaf and the INA ramps are one true-scale piece. The Ring Road runs on east to the South Extension junction and turns north up Bhishma Pitamah Marg to Lodhi Road. No arm ends as a stub.', { loose: true, closureNames: true, places: true }],
  ['closeup_3km_south', [-3.3, -5.2, 0.9, -2.0], 560, 'Close-up: the 3 km handover in the south (Safdarjung\'s Tomb, INA, AIIMS, the Barapullah end)', 'Aurobindo Marg leaves true-scale Lutyens at the tomb, crosses squeezed ground to Fauji Market and the AIIMS loops. Ring Road south arc leaves west.', { loose: true, closureNames: true, places: true }],
  ['closeup_dhaula_kuan', [-5.9, -2.9, -2.7, 0.1], 620, 'Close-up: Dhaula Kuan, Sardar Patel Marg and the foot of the Upper Ridge Road', 'Three levels at the interchange. NH-48 leaves south-west, the south arc east, Sardar Patel Marg north-east to the eleven statues.', { loose: true, closureNames: true, places: true }],
  ['closeup_sarai_kale_khan', [-0.7, -4.2, 3.6, -1.2], 560, 'Close-up: Sarai Kale Khan, the Nizamuddin bridge and the Barapullah', 'Ring Road, the bridge to the east bank, Mathura Road, the station, and the elevated road west to INA with its one mid ramp.', { loose: true, closureNames: true, places: true }],
  ['closeup_airport', [-9.6, -4.8, -4.9, -1.3], 340, 'Close-up: NH-48, Mehmaanpur, the airport road and Terminal 3', 'The Mehmaanpur flyover carries NH-48 over the airport road. Udaan City is on its real site by the junction. The airport is a designed shape: wall, four runways, Terminal 3 at true scale.', { loose: true, closureNames: true, places: true }],
  ['closeup_cyber_city', [-8.0, -7.75, -5.3, -5.0], 640, 'Close-up: the Cyber City join', 'NH-48 arrives from the Border Naka and runs on to the Gurugram toll (exit X1). Cyber City is true scale. MG Road arrives from Mehrauli at Mall Mile and meets NH-48 at IFFCO Chowk.', { loose: true, closureNames: true, places: true }],
  ['closeup_8km_qutub', [-4.7, -7.7, -1.2, -4.2], 560, 'Close-up: the 8 km handover (Hauz Khas, Qutub Minar, Mehrauli, MG Road)', 'Aurobindo Marg from the IIT crossing to Qutub Minar. MG Road is drawn by hand west of Mehrauli (the real line falls outside the map).', { loose: true, closureNames: true, places: true }],
  ['closeup_ridge', [-4.9, -1.5, -1.7, 3.9], 520, 'Close-up: the Ridge (Upper Ridge Road, the Crescent, the statue)', 'The forest road from Sardar Patel Marg to the Hanuman statue, the invented cross link, Malcha Mahal on its lane.', { loose: true, closureNames: true, places: true }],
  ['closeup_laxmi_nagar', [2.1, -1.9, 5.7, 3.3], 440, 'Close-up: the east bank (Laxmi Nagar, the Vikas Marg bridge, the east loop and the Ghazipur exit)', 'Vikas Marg, Mother Dairy Road and NH-9 make the east loop back over the Nizamuddin bridge. Exit X3 is the Ghazipur naka. Pushta Road runs on the bund north of Vikas Marg.', { loose: true, closureNames: true, places: true }],
];
for (const [name0, view, px, title0, sub, o] of VIEWS) {
  if (only && !name0.includes(only)) continue;
  const name = name0, title = title0;
  const c = draw(view, px, title, sub, o);
  await save(c, 'roads_' + name, `roads_${name}_v${ver}`, { dir: roadsDir, noSvg: true, width: Math.min(4200, c.W) });
  console.log('wrote roads_' + name + '.png', c.W + 'x' + c.H);
}
