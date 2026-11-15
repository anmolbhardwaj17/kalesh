// Stage 1 drawings, part 2: the Metro map, the 3D layer map (height, water, underground) and the layout before and after.
// Run: node harness/design/map/tools/make_stage1b.mjs [version tag]
import * as L from './layers.mjs';
import { save, INSP, REAL, wrap } from './svg.mjs';
import { A, pos, vpos, EDGES, rule } from './world.mjs';
import { METRO, HYDRO, STRUCTS_OUT } from './design_geo.mjs';

const ver = process.argv[2] || 'v1';
const VIEW = [-9.4, -7.8, 5.2, 7.2];
const S = 100;
const PAD = { l: 20, t: 78, r: 20, b: 24 };
function frame(c, title, sub) {
  c.textPx(PAD.l, 34, title, { size: 25, weight: 700, halo: false });
  c.textPx(PAD.l, 58, sub, { size: 13.5, fill: '#444', halo: false });
  c.rectPx(PAD.l, PAD.t, c.mw, c.mh, { fill: 'none', stroke: '#bbb', strokeWidth: 1 });
}
const box = (c, x, y, w, h) => c.rectPx(x, y, w, h, { fill: '#fffdf8', stroke: '#c9c2b2', strokeWidth: 1, rx: 6, opacity: 0.96 });

async function metro() {
  const c = new L.Canvas(VIEW, S, PAD);
  frame(c, 'Kalesh: the Metro (fast travel and wayfinding)', 'Six lines kept. Solid with a white edge is a viaduct you can see and race. Dashed is underground: only the station stairs show on the street.');
  c.clipStart('m');
  L.drawGround(c); L.drawWater(c); L.drawDistricts(c, { fill: 0.08, w: 1.2 });
  L.drawPilotRoads(c, { scale: 0.55 }); L.drawOutRoads(c, { scale: 0.6 });
  L.drawBlocks(c, { opacity: 0.28, stroke: 0.4 });
  L.drawMetro(c, { w: 4.2, names: true, all: true, size: 11.5, r: 5.2 });
  L.drawLandmarks(c, { heroOnly: true, names: false });
  c.clipEnd();
  const lx = PAD.l + 14, ly = PAD.t + 14; box(c, lx, ly, 452, 560);
  let y = ly + 26; c.textPx(lx + 14, y, 'Lines and stations', { size: 15, weight: 700, halo: false }); y += 22;
  let nodes = 0, all = 0;
  for (const l of METRO) {
    c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="${l.color}" stroke-width="4.5"/>`);
    c.textPx(lx + 52, y, l.name, { size: 12.5, weight: 700, halo: false }); y += 15;
    const names = l.st.filter((s) => s[3]).map((s) => s[0]).join(', ');
    for (const ln of wrap(names, 66)) { c.textPx(lx + 52, y, ln, { size: 11, fill: '#444', halo: false }); y += 13.5; }
    y += 7; nodes += l.st.filter((s) => s[3]).length; all += l.st.length;
  }
  y += 4;
  c.add(`<circle cx="${lx + 22}" cy="${y - 4}" r="5" fill="#fff" stroke="#444" stroke-width="2.2"/>`); c.textPx(lx + 38, y, `Fast travel station (${nodes} in all, an interchange counted once)`, { size: 12, halo: false }); y += 17;
  c.add(`<circle cx="${lx + 22}" cy="${y - 4}" r="2.8" fill="#ddd" stroke="#444" stroke-width="1.2"/>`); c.textPx(lx + 38, y, 'Station as scenery only', { size: 12, halo: false }); y += 17;
  c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="#fff" stroke-width="7"/><line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="#1e73be" stroke-width="4.2"/>`); c.textPx(lx + 52, y, 'Elevated: pillars with numbers, a train to race', { size: 12, halo: false }); y += 17;
  c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="#1e73be" stroke-width="3.6" stroke-dasharray="7 4"/>`); c.textPx(lx + 52, y, 'Underground: stairs and a hall, no track to build', { size: 12, halo: false }); y += 22;
  c.textPx(lx + 14, y, 'Connaught Place', { size: 12, weight: 600, halo: false }); c.textPx(lx + 122, y, 'real place name', { size: 12, fill: '#555', halo: false }); y += 16;
  c.textPx(lx + 14, y, 'Kagazi Bazaar', { size: 12, weight: 600, italic: true, fill: INSP, halo: false }); c.textPx(lx + 122, y, 'station named after an invented place', { size: 12, fill: '#555', halo: false }); y += 26;
  for (const ln of ['A ride is: walk in, pay, a 15 second ride shot, walk out.', 'Vehicles stay behind. The lead\'s own vehicle waits at the', 'nearest stand or parking of the arrival station.']) { c.textPx(lx + 14, y, ln, { size: 11.5, fill: '#333', halo: false }); y += 15; }
  L.scaleBar(c, lx + 18, ly + 540, 2); L.northArrow(c, lx + 410, ly + 50);
  await save(c, 'map_overview_metro', `stage1_metro_${ver}`);
}

const PILOT_STRUCT = [
  ['ITO flyover +7.5', 1.7, 1.7, 8, -8], ['IP flyover +7.2', 1.72, 2.44, 8, 4], ['Station flyover +9.5', -0.93, 3.51, -8, -8, 'end'], ['Ranjit Singh flyover +8.9', -0.02, 2.18, 8, 14],
  ['Pragati Maidan tunnel -7.8', 1.09, 0.43, -8, 4, 'end'], 
  ['ISBT flyover +7.2', 0.95, 5.42, 8, -6], ['Vikas Marg bridge +7.0', 2.57, 1.67, 0, -10, 'middle'], ['India Gate foot underpasses -7.7', -0.17, 0.04, -8, 14, 'end'],
];
async function threeD() {
  const c = new L.Canvas(VIEW, S, PAD);
  frame(c, 'Kalesh in 3D: ground height, flyovers, tunnels and water', 'Heights in metres. Inside the dashed pilot they are measured from the bake. A star (*) marks an estimate. Blue drops are places that flood in the monsoon state.');
  c.clipStart('m');
  L.drawGround(c, { relief: true }); L.drawRelief(c, 0.95); L.drawWater(c);
  L.drawDistricts(c, { fill: 0.05, w: 1.2 });
  L.drawRail(c); L.drawPilotRoads(c, { scale: 0.7, structures: true }); L.drawOutRoads(c, { scale: 0.9, structures: true });
  L.drawMetro(c, { w: 2.2, stations: false });
  L.drawPilotOutline(c, false);
  L.drawStructures(c, { labels: false, minLen: 400 });
  for (const [name, x, y] of STRUCTS_OUT) if (!/subway|underpasses/.test(name)) c.text([x, y], name, { size: 10, dx: 9, dy: -5, weight: 600, fill: '#111' });
  for (const [t, x, y, dx, dy, an] of PILOT_STRUCT) c.text([x, y], t, { size: 10, dx, dy, anchor: an || 'start', weight: 600, fill: '#111' });
  L.drawHydro(c, { size: 10 });
  L.drawHeights(c, { size: 10.5 });
  L.districtLabels(c, { size: 13 });
  c.clipEnd();
  const lx = PAD.l + 14, ly = PAD.t + 14; box(c, lx, ly, 452, 566);
  let y = ly + 26; c.textPx(lx + 14, y, 'Height, water and underground', { size: 15, weight: 700, halo: false }); y += 22;
  c.textPx(lx + 14, y, 'Ground height (pilot, measured)', { size: 12.5, weight: 700, halo: false }); y += 10;
  [198, 204, 210, 216, 222, 228, 236, 246].forEach((h, i) => { c.rectPx(lx + 14 + i * 52, y, 50, 14, { fill: L.rampCss(h), stroke: '#777', strokeWidth: 0.5 }); c.textPx(lx + 39 + i * 52, y + 28, `${h}`, { size: 11, anchor: 'middle', halo: false }); });
  y += 50;
  const rows = [
    ['The river is the lowest ground: water at about 201 m, the floodplain at 203 to 205 m.', 0],
    ['The Ring Road rides the west bund at 208 m. East of the river, Laxmi Nagar sits below', 0], ['the east bund, so its lanes flood.', 0],
    ['The old city stands on a low hill: Jama Masjid 227 m, Chandni Chowk 225 m.', 0], ['From the mosque steps to the river is a drop of 24 m in 2 km.', 0],
    ['CP is a shallow bowl at 212 m. ITO is the low point of the centre at 206 m.', 0],
    ['Raisina Hill rises 14 m above Vijay Chowk. The Ridge reaches about 250 m.', 0],
    ['The south climbs: AIIMS 220, Hauz Khas 228, Qutub 250, Lal Kot 258.', 0],
  ];
  for (const [t] of rows) { c.textPx(lx + 14, y, t, { size: 11.2, fill: '#333', halo: false }); y += 14.5; }
  y += 10; c.textPx(lx + 14, y, 'Marks', { size: 12.5, weight: 700, halo: false }); y += 18;
  c.rectPx(lx + 16, y - 9, 12, 6, { fill: '#222' }); c.textPx(lx + 38, y, 'Flyover, bridge or elevated road (thick dark edge)', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 16},${y - 1} a6,6 0 0 1 12,0 Z" fill="#222"/>`); c.textPx(lx + 38, y, 'Tunnel, underpass or subway (dotted road)', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 16},${y - 4} q3,-4 6,0 t6,0" fill="none" stroke="#1565c0" stroke-width="2.2"/>`); c.textPx(lx + 38, y, 'Ghat, drain, canal, pond or stepwell', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 22},${y - 12} C${lx + 28},${y - 5} ${lx + 27},${y + 1} ${lx + 22},${y + 1} C${lx + 17},${y + 1} ${lx + 16},${y - 5} ${lx + 22},${y - 12} Z" fill="#0d47a1"/>`); c.textPx(lx + 38, y, 'Floods in the monsoon state', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 17},${y - 1} l5,-9 l5,9 Z" fill="#e3c088" stroke="#333"/>`); c.textPx(lx + 38, y, 'Spot height in metres (* estimate)', { size: 12, halo: false }); y += 17;
  c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 32}" y2="${y - 4}" stroke="#1e73be" stroke-width="3" stroke-dasharray="6 3"/>`); c.textPx(lx + 38, y, 'Metro underground. Solid: on a viaduct 9 to 16 m up', { size: 12, halo: false }); y += 26;
  L.scaleBar(c, lx + 18, ly + 544, 2); L.northArrow(c, lx + 410, ly + 50);
  await save(c, 'map_overview_3d', `stage1_3d_${ver}`);
}

async function beforeAfter() {
  const V = [-11.4, -9.6, 6.6, 7.2]; const s = 46; const gap = 30;
  const panelW = (V[2] - V[0]) * s, panelH = (V[3] - V[1]) * s;
  const c = new L.Canvas(V, s, { l: 20, t: 84, r: 20 + gap + panelW, b: 24 });
  c.textPx(20, 34, 'The layout, before and after: the same places, pulled closer', { size: 25, weight: 700, halo: false });
  c.textPx(20, 58, 'Left: as signed on 15 Nov (real position within 8 km of India Gate, 8 + 0.35 x the rest). Right: recommended (real within 3 km and inside the built pilot, 3 + 0.5 x the next 5 km, then 0.35).', { size: 13, fill: '#444', halo: false });
  const NAMES = { isbt: 'Kashmere Gate', cp: 'CP', ig: 'India Gate', laxmi: 'Laxmi Nagar', aiims: 'AIIMS', hkv: 'Hauz Khas', qutub: 'Qutub', dk: 'Dhaula Kuan', t3: 'Airport T3', hub: 'Cyber City', malcha: 'Malcha Mahal', sarojini: 'Sarojini block', skk: 'Nizamuddin', redfort: 'Red Fort', khan: 'Khan Market' };
  const draw = (layout, ox, title) => {
    const X = (x) => ox + (x - V[0]) * s, Y = (y) => 84 + (V[3] - y) * s;
    c.rectPx(ox, 84, panelW, panelH, { fill: '#fdfbf5', stroke: '#bbb' });
    c.textPx(ox + 12, 108, title, { size: 16, weight: 700, halo: false });
    for (const r of layout === 'old' ? [8] : [3, 8]) c.add(`<circle cx="${X(0)}" cy="${Y(0)}" r="${r * s}" fill="none" stroke="#999" stroke-dasharray="4 4"/><text x="${X(0) + 4}" y="${Y(-r) - 5}" font-family="Helvetica" font-size="11" fill="#777">${r} km real</text>`);
    c.add(`<polygon points="${L.base.outline.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}" fill="#e9dfc8" stroke="#444" stroke-dasharray="5 3"/>`);
    const P = (id) => { const p = vpos(id, layout); return [X(p[0]), Y(p[1])]; };
    for (const [a, b, kind] of EDGES) { if (a.startsWith('P:') || b.startsWith('P:')) continue; const p = P(a), q = P(b); const st = L.ROAD[kind] || L.ROAD.city; c.add(`<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="${st.c}" stroke-width="${Math.max(1.2, st.w * 0.7)}"/>`); }
    for (const [id, n] of Object.entries(NAMES)) { const p = P(id); const real = [A[id][0], A[id][1]]; const d = Math.hypot(...pos(id, layout)); c.add(`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="#c1121f" stroke="#fff"/>`); c.textPx(p[0] + 7, p[1] + 4, `${n}${d > 2.6 ? ' ' + d.toFixed(1) : ''}`, { size: 11.5, weight: 600 }); }
    c.add(`<rect x="${ox + 14}" y="${84 + panelH - 26}" width="${s}" height="5" fill="#222"/><rect x="${ox + 14 + s}" y="${84 + panelH - 26}" width="${s}" height="5" fill="#fff" stroke="#222"/>`); c.textPx(ox + 14, 84 + panelH - 32, '0', { size: 11, halo: false }); c.textPx(ox + 14 + 2 * s, 84 + panelH - 32, '2 km', { size: 11, anchor: 'middle', halo: false });
  };
  draw('old', 20, 'Before: as signed (map box about 15.8 by 16.1 km)');
  draw('new', 20 + panelW + gap, 'After: recommended (map box about 13.5 by 14 km)');
  c.textPx(20, c.H - 6, 'Numbers after a name are km from India Gate in the game. Bearings from India Gate are unchanged. Nothing outside the dashed pilot has been built yet.', { size: 12, fill: '#444', halo: false });
  await save(c, 'layout_before_after', `stage1_layout_before_after_${ver}`);
}

await L.prepareDem();
await metro(); await threeD(); await beforeAfter();
