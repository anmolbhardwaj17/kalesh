// P2-186 step 3: THE FINAL OVERVIEW. One sheet of the whole map from roads/final_network.json: every street class, names, landmarks, exits, closed arms, Metro and rail.
// Writes roads/roads_final_overview.png (and four quarter sheets roads/roads_final_<nw|ne|sw|se>.png at twice the scale, so every name can be read).
// Run: node harness/design/map/tools/roads_final_draw.mjs <draft n>
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, save, INSP } from './svg.mjs';
import { DISTRICTS, LANDMARKS } from './design_geo.mjs';
import { BLOCKS } from './design_play.mjs';
import { edgePolygon, EXITS, AIRPORT } from './roads_edge_data.mjs';

const ver = process.argv[2] || '20';
const F = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/final_network.json'), 'utf8'));
const net = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8'));
const layers = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/frame_layers.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(mapDir, 'base/pilot_base.json'), 'utf8'));
const metro = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/metro.json'), 'utf8'));
const P = F.pieces; const EDGEP = edgePolygon();
const GR = fs.existsSync(path.join(mapDir, 'roads/ground.json')) ? JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/ground.json'), 'utf8')) : { areas: [], places: [] }; // P2-215: the ground table
const TRACK = /^(forest track|dirt track|farm track|foot path)$/;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const plen = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);
const midOf = (p) => { const L = plen(p); let acc = 0; for (let i = 1; i < p.length; i++) { const d = dist(p[i], p[i - 1]); if (acc + d >= L / 2) { const t = d ? (L / 2 - acc) / d : 0; return [[p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])], Math.atan2(-(p[i][1] - p[i - 1][1]), p[i][0] - p[i - 1][0]) * 180 / Math.PI]; } acc += d; } return [p[0], 0]; };
const COL = { express: '#b23a48', fast: '#d9822b', avenue: '#4f8a3c', city: '#c9a227', street: '#8f8a7e', lane: '#bdb7a8' };
const WID = { express: 3.4, fast: 2.8, avenue: 2.3, city: 2.0, street: 1.2, lane: 0.6 };

function sheet(name, view, pxPerKm, title, k, tag) { // k: size factor for text and lines
  const c = new Canvas(view, pxPerKm, { l: 14, t: 96 * Math.min(1.4, k), r: 14, b: 150 * Math.min(1.5, k) });
  c.textPx(14, 40 * Math.min(1.4, k), title, { size: 27 * Math.min(1.4, k), weight: 700, halo: false });
  c.textPx(14, 70 * Math.min(1.4, k), `Game space, north up. Everything inside the edge is reached or stands behind a visible wall (roads/reach_check.json). ${F.stats.pieces} pieces, ${F.stats.km} km: ${F.stats.kmByStatus.open} km open in walkable blocks, ${F.stats.kmByStatus.drive} km drive-through, ${F.stats.kmByStatus.backdrop} km backdrop lanes shut at their mouths. Draft ${ver}.`, { size: 14 * Math.min(1.4, k), halo: false, fill: '#444' });
  c.clipStart('m' + name); c.rectKm(view[0], view[1], view[2] - view[0], view[3] - view[1], { fill: '#e6e2d8' });
  c.poly(EDGEP, { fill: '#f6f2e8', stroke: 'none' });
  // green, water, closed land
  for (const g of layers.green || []) if (g.p && c.anyIn(g.p, 0.3)) c.poly(g.p, { fill: '#d3e3c0', opacity: 0.85 });
  for (const g of base.open || []) for (const r of g.rings || []) if (c.anyIn(r, 0.3)) c.poly(r, { fill: '#d3e3c0', opacity: 0.85 });
  for (const g of layers.closedLand || []) if (g.p && c.anyIn(g.p, 0.3)) c.poly(g.p, { fill: '#e2dfd0', opacity: 0.7 });
  // P2-215: the open ground of the ground table (walk, ride and drive over it), and the walled ground with its wall line
  for (const a of GR.areas) for (const r of a.rings) if (c.anyIn(r, 0.3)) { if (a.kind === 'open') c.poly(r, { fill: a.id === 'LANDFILL' ? '#b9aa90' : '#bfdca6', opacity: a.under ? 0.45 : 0.75 }); else if (a.kind === 'walled') c.poly(r, { fill: '#ddd6e6', opacity: 0.45, stroke: '#7a5aa6', strokeWidth: 1.1 * k, strokeDasharray: `${5 * k} ${2 * k}` }); }
  c.poly(AIRPORT.fence, { fill: '#e4e2d6', stroke: '#8e8e8e', strokeWidth: 1.6 * k }); for (const r of AIRPORT.runways) c.line([r.a, r.b], { stroke: '#9a9a94', strokeWidth: 5 * k, strokeLinecap: 'butt' });
  for (const g of layers.water || []) if (g.p && c.anyIn(g.p, 0.3)) c.poly(g.p, { fill: '#a9cbe8' });
  for (const g of base.water || []) for (const r of g.rings || []) if (c.anyIn(r, 0.3)) c.poly(r, { fill: '#a9cbe8' });
  // blocks, by tier
  for (const b of BLOCKS) for (const r of b.r || []) if (c.inView([r[0] + r[2] / 2, r[1] + r[3] / 2], 0.5)) c.rectKm(r[0], r[1], r[2], r[3], { fill: b.tier === 'A' ? '#e8a08a' : b.tier === 'S' ? '#b9a3d6' : '#f0c98a', opacity: 0.32 });
  // district lines
  for (const d of DISTRICTS) c.poly(d.poly, { fill: 'none', stroke: '#7a6f5c', strokeWidth: 0.9 * k, strokeDasharray: `${5 * k} ${5 * k}`, opacity: 0.55 });
  // rail
  for (const r of base.rail || []) if (r.k === 'rail' && c.anyIn(r.p, 0.2)) c.line(r.p, { stroke: '#4a4a4a', strokeWidth: 1.1 * k, strokeDasharray: `${6 * k} ${3 * k}` });
  for (const r of net.rail || []) if (c.anyIn(r.pts, 0.2)) c.line(r.pts, { stroke: '#4a4a4a', strokeWidth: 1.1 * k, strokeDasharray: `${6 * k} ${3 * k}` });
  // roads: backdrop first, then by kind; raised pieces get a dark casing; closed and set pieces are dashed
  const vis = P.filter((e) => c.anyIn(e.pts, 0.15));
  for (const e of vis) if (e.status === 'backdrop') c.line(e.pts, { stroke: '#d6d0c2', strokeWidth: 0.55 * k, strokeLinecap: 'round' });
  for (const e of vis) if (e.status === 'set') c.line(e.pts, { stroke: '#8d6cab', strokeWidth: 1.2 * k, strokeDasharray: `${4 * k} ${3 * k}` });
  for (const e of vis) if (e.status === 'closed') c.line(e.pts, { stroke: '#777', strokeWidth: 2.2 * k, strokeDasharray: `${3 * k} ${3 * k}` });
  for (const kd of ['lane', 'street', 'city', 'avenue', 'fast', 'express']) {
    for (const e of vis) if ((e.status === 'open' || e.status === 'drive') && e.kind === kd && e.level > 0 && kd !== 'lane') c.line(e.pts, { stroke: '#2b2b2b', strokeWidth: (WID[kd] + 1.6) * k, strokeLinecap: 'butt' });
    for (const e of vis) if ((e.status === 'open' || e.status === 'drive') && e.kind === kd && TRACK.test(e.pattern)) c.line(e.pts, { stroke: '#7a4a12', strokeWidth: 1.5 * k, strokeDasharray: `${5 * k} ${3 * k}`, strokeLinecap: 'butt' });
    for (const e of vis) if ((e.status === 'open' || e.status === 'drive') && e.kind === kd && !TRACK.test(e.pattern)) c.line(e.pts, { stroke: e.level < 0 ? '#6f6a9a' : e.line === 'invented' || e.src === 'drawn street' && e.nameKind === 'invented' || e.src === 'drawn by the stitch' ? '#b0388c' : COL[kd], strokeWidth: WID[kd] * k * (e.status === 'open' && kd === 'lane' ? 1.5 : 1), strokeLinecap: 'round', ...(e.level < 0 ? { strokeDasharray: `${5 * k} ${3 * k}` } : {}) });
  }
  for (const e of vis) if (e.pattern === 'u-turn gap') c.circle(e.pts[0], 2.2 * k, { fill: '#fff', stroke: '#1f5fa8', strokeWidth: 1 * k });
  // Metro
  for (const L of metro.lines) for (const s of L.gatesOnly ? [] : L.stretches) if (c.anyIn(s.pts, 0.2)) { if (s.level === 'elevated') c.line(s.pts, { stroke: '#222', strokeWidth: 3.6 * k, opacity: 0.55 }); c.line(s.pts, { stroke: L.color, strokeWidth: 2.2 * k, ...(s.level === 'underground' ? { strokeDasharray: `${2.5 * k} ${4 * k}` } : {}), opacity: L.skyline ? 0.6 : 1 }); }
  c.poly(EDGEP, { fill: 'none', stroke: '#1d1d1b', strokeWidth: 2.2 * k });
  c.clipEnd();
  // labels: exits and arms first, then landmarks, Metro gates, road names, districts
  for (const x of F.exits) if (c.inView(x.at)) { c.circle(x.at, 8 * k, { fill: '#b2182b', stroke: '#fff', strokeWidth: 1.6 * k }); c.label(x.at, `${x.id} ${x.name}`, { size: 15 * k, weight: 700, fill: '#8a1020', must: true, gap: 11 * k }); }
  for (const a of F.closedArms) { const p = a.junction || a.at; if (!c.inView(p)) continue; c.rectPx(c.X(p[0]) - 5 * k, c.Y(p[1]) - 5 * k, 10 * k, 10 * k, { fill: '#fff', stroke: '#8a1020', strokeWidth: 1.6 * k }); c.line([[p[0] - 0.02 / (pxPerKm / 230), p[1] - 0.02 / (pxPerKm / 230)], [p[0] + 0.02 / (pxPerKm / 230), p[1] + 0.02 / (pxPerKm / 230)]], { stroke: '#8a1020', strokeWidth: 1.4 * k }); c.label(p, a.name, { size: 10.5 * k, fill: '#8a1020', gap: 8 * k }); }
  // the hand repairs of the second stitch pass: a blue square with the number of the repair (FINAL_MAP.md section 4)
  for (const q of (F.repairs.byTheTable || { list: [] }).list) if (c.inView(q.where)) { c.rectPx(c.X(q.where[0]) - 6 * k, c.Y(q.where[1]) - 6 * k, 12 * k, 12 * k, { fill: 'none', stroke: '#1f5fa8', strokeWidth: 2 * k }); c.label(q.where, q.id, { size: 11 * k, weight: 700, fill: '#1f5fa8', gap: 9 * k, must: k > 1.6 ? false : true }); }
  for (const q of GR.places) if (c.inView(q.at) && !LANDMARKS.some((l) => l[0] === q.name)) { /* a place that is also a landmark is labelled once, as the landmark */ c.circle(q.at, 3 * k, { fill: '#7a1fa2', stroke: '#fff', strokeWidth: 1 * k }); c.label(q.at, q.name, { size: 11 * k, weight: 600, fill: '#5b1380', gap: 6 * k, must: k < 1.6 }); }
  for (const a of GR.areas) if (a.labelAt && c.inView(a.labelAt)) c.label(a.labelAt, a.name, { size: 12 * k, italic: true, weight: 600, fill: a.kind === 'open' ? '#2c6b1f' : '#5a4a7a', gap: 3 * k });
  for (const [n, x, y, tier] of LANDMARKS) if (c.inView([x, y])) { c.circle([x, y], (tier === 'hero' ? 4.2 : 3) * k, { fill: '#1d1d1b' }); c.label([x, y], n, { size: (tier === 'hero' ? 15 : 12) * k, weight: tier === 'hero' ? 700 : 600, must: tier === 'hero', gap: 7 * k }); }
  for (const L of metro.lines) for (const s of L.stations || []) if (c.inView(s.at)) { c.circle(s.at, 3.6 * k, { fill: '#fff', stroke: L.color, strokeWidth: 1.8 * k }); c.label(s.at, s.name, { size: 10 * k, fill: s.invented ? INSP : '#234', italic: !!s.invented, gap: 6 * k }); }
  // road names: one label per name and district, on its longest piece, for main roads and named streets
  const byName = new Map(); for (const e of vis) { const nm = e.name; if (!nm || !(e.status === 'open' || e.status === 'drive')) continue; if (e.kind === 'lane' && e.nameKind !== 'invented') continue; const key = nm + '|' + e.d; const cur = byName.get(key); if (!cur || e.km > cur.km) byName.set(key, e); }
  const rank = { express: 0, fast: 1, avenue: 2, city: 3, street: 4, lane: 5 };
  for (const e of [...byName.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || b.km - a.km)) { const [m] = midOf(e.pts); if (!c.inView(m)) continue; c.label(m, e.name, { size: (e.kind === 'express' || e.kind === 'fast' ? 12 : e.kind === 'lane' ? 9.5 : 10.5) * k, weight: e.kind === 'express' || e.kind === 'fast' ? 600 : 400, fill: e.nameKind === 'invented' ? INSP : '#3a3327', italic: e.nameKind === 'invented', gap: 5 * k }); }
  for (const d of DISTRICTS) if (c.inView(d.label || d.poly[0])) c.label(d.label || d.poly[0], d.name.toUpperCase(), { size: 13 * k, weight: 700, fill: '#6b5f49', ls: 1.2, gap: 4 * k });
  // the key
  let x = 14, y = c.pad.t + c.mh + 26 * Math.min(1.5, k); const kk = Math.min(1.5, k); const item = (draw, text, w) => { draw(x, y); c.textPx(x + 44 * kk, y + 5 * kk, text, { size: 13 * kk, halo: false }); x += w * kk; if (x > c.W - 330 * kk) { x = 14; y += 24 * kk; } };
  const ln = (col, w, dash) => (x0, y0) => c.add(`<line x1="${x0}" y1="${y0}" x2="${x0 + 36 * kk}" y2="${y0}" stroke="${col}" stroke-width="${w * kk}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
  item(ln(COL.express, 4), 'Expressway', 150); item(ln(COL.fast, 3.4), 'Ring Road, bridge, fast road', 250); item(ln(COL.avenue, 3), 'Forest avenue', 165); item(ln(COL.city, 2.8), 'Main city road', 170); item(ln(COL.street, 2), 'Street', 110); item(ln(COL.lane, 1.4), 'Lane open to the player', 210); item(ln('#d6d0c2', 1), 'Backdrop lane, shut at its mouth', 270);
  item(ln('#2b2b2b', 5), 'Raised (dark edge)', 185); item(ln('#6f6a9a', 3, '5 3'), 'Below ground', 150); item(ln('#b0388c', 3), 'Invented street', 165); item(ln('#777', 3, '3 3'), 'Closed deck', 140); item(ln('#8d6cab', 2, '4 3'), 'Mission set road', 180); item(ln('#4a4a4a', 1.6, '6 3'), 'Railway', 120); item(ln('#7a4a12', 2.4, '5 3'), 'Dirt or forest track, foot path', 265); item(ln('#e0a800', 3), 'Metro: solid on a viaduct, dashes underground', 370);
  item((x0, y0) => c.add(`<circle cx="${x0 + 18 * kk}" cy="${y0}" r="${7 * kk}" fill="#b2182b" stroke="#fff"/>`), 'Exit: a manned border', 215); item((x0, y0) => c.add(`<rect x="${x0 + 12 * kk}" y="${y0 - 6 * kk}" width="${12 * kk}" height="${12 * kk}" fill="#fff" stroke="#8a1020" stroke-width="1.6"/>`), 'Closed arm at a junction', 230); item((x0, y0) => c.add(`<circle cx="${x0 + 18 * kk}" cy="${y0}" r="${4 * kk}" fill="#fff" stroke="#1f5fa8" stroke-width="1.4"/>`), 'U-turn gap or median crossing', 270); item((x0, y0) => c.add(`<rect x="${x0 + 12 * kk}" y="${y0 - 6 * kk}" width="${12 * kk}" height="${12 * kk}" fill="none" stroke="#1f5fa8" stroke-width="2"/>`), 'Hand repair of the stitch (T number)', 290);
  item((x0, y0) => c.add(`<rect x="${x0 + 6 * kk}" y="${y0 - 7 * kk}" width="${24 * kk}" height="${14 * kk}" fill="#e8a08a" opacity="0.5"/>`), 'Walkable block', 170); item((x0, y0) => c.add(`<rect x="${x0 + 6 * kk}" y="${y0 - 7 * kk}" width="${24 * kk}" height="${14 * kk}" fill="#b9a3d6" opacity="0.5"/>`), 'Mission set', 150); item((x0, y0) => c.add(`<rect x="${x0 + 6 * kk}" y="${y0 - 7 * kk}" width="${24 * kk}" height="${14 * kk}" fill="#f0c98a" opacity="0.5"/>`), 'Hero strip', 140); item((x0, y0) => c.add(`<rect x="${x0 + 6 * kk}" y="${y0 - 7 * kk}" width="${24 * kk}" height="${14 * kk}" fill="#bfdca6"/>`), 'Open ground: walk, ride, drive off-road', 320); item((x0, y0) => c.add(`<rect x="${x0 + 6 * kk}" y="${y0 - 7 * kk}" width="${24 * kk}" height="${14 * kk}" fill="#ddd6e6" stroke="#7a5aa6" stroke-dasharray="4 2"/>`), 'Behind a visible wall', 200); item((x0, y0) => c.add(`<circle cx="${x0 + 18 * kk}" cy="${y0}" r="${4 * kk}" fill="#7a1fa2" stroke="#fff"/>`), 'A place of the ground table', 230);
  c.textPx(14, c.H - 14, 'Real names plain, invented names magenta italic. Dashed brown lines: district lines. Map data: baked pilot graph and frame extract, © OpenStreetMap contributors (ODbL).', { size: 12 * kk, halo: false, fill: '#555' });
  // scale bar
  { const km = pxPerKm > 400 ? 0.5 : 1; const len = pxPerKm * km; const x0 = c.W - len - 60 * kk, y0 = c.H - 40 * kk; c.add(`<rect x="${x0}" y="${y0}" width="${len}" height="${6 * kk}" fill="#1d1d1b"/>`); c.textPx(x0, y0 - 6 * kk, '0', { size: 12 * kk, halo: false }); c.textPx(x0 + len - 40 * kk, y0 - 6 * kk, km === 1 ? '1 km' : '500 m', { size: 12 * kk, halo: false }); }
  return save(c, name, tag, { dir: path.join(mapDir, 'roads'), noSvg: true, width: Math.min(c.W, 4200) }).then(() => console.log('wrote roads/' + name + '.png', c.W + 'x' + c.H));
}
const V = [-9.55, -7.95, 5.55, 6.95];
await sheet('roads_final_overview', V, 250, 'Kalesh: the final road map, with open ground and the roads across the south (P2-215)', 1.75, 'roads_final_overview_v' + ver);
if (!process.argv.includes('--overview')) {
  await sheet('roads_final_nw', [-4.6, -0.6, 0.6, 6.95], 560, 'Final road map, north-west quarter: the Ridge, the Station, Connaught Place, the old city (west)', 1.5, 'roads_final_nw_v' + ver);
  await sheet('roads_final_ne', [-0.4, -0.6, 5.55, 6.95], 560, 'Final road map, north-east quarter: Kashmere Gate, the old city, ITO, Jamna paar', 1.5, 'roads_final_ne_v' + ver);
  await sheet('roads_final_sw', [-9.55, -7.95, -3.0, -0.6], 560, 'Final road map, south-west quarter: Dhaula Kuan, the airport, Gurugram', 1.5, 'roads_final_sw_v' + ver);
  await sheet('roads_final_se', [-4.6, -7.4, 3.8, 0.0], 560, 'Final road map, south-east quarter: Lutyens, the South spine, Hauz Khas and Mehrauli', 1.5, 'roads_final_se_v' + ver);
}
