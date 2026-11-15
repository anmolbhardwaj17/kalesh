// Stage 1 drawings, part 2: the Metro map, the 3D layer map (height, water, underground) and the layout before and after.
// Run: node harness/design/map/tools/make_stage1b.mjs [version tag]
import * as L from './layers.mjs';
import { save, INSP, REAL, wrap } from './svg.mjs';
import { A, pos, vpos, EDGES, rule } from './world.mjs';
import { METRO, HYDRO, STRUCTS_OUT, GAPS, CLOSURES } from './design_geo.mjs';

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
  L.drawPilotRoads(c, { scale: 0.55 }); L.drawOutRoads(c, { scale: 0.6 }); L.drawEdge(c, { w: 1.6 });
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
  frame(c, 'Kalesh in 3D: one ground for the whole map, flyovers, tunnels and water', 'One ground model, the same inside and outside the built pilot: real landforms only, in metres, in 2 m colour bands. Structures sit on top of it. A star (*) is an estimate.');
  c.clipStart('m');
  L.drawGround(c, { relief: true }); L.drawReliefAll(c, 0.95); L.drawWater(c);
  L.drawDistricts(c, { fill: 0.0, w: 1.2 }); L.drawEdge(c, { w: 2 });
  L.drawRail(c); L.drawPilotRoads(c, { scale: 0.7, structures: true }); L.drawOutRoads(c, { scale: 0.9, structures: true });
  L.drawMetro(c, { w: 2.2, stations: false });
  L.drawPilotOutline(c, false);
  L.drawStructures(c, { labels: false, minLen: 400 });
  L.districtLabels(c, { size: 13 }); for (const d of L.DISTRICTS) c.reserve(c.X(d.label[0]) - 90, c.Y(d.label[1]) - 14, 180, 18);
  L.drawHeights(c, { size: 10.5, auto: true });
  for (const [t, x, y] of PILOT_STRUCT) c.label([x, y], t, { size: 10, weight: 600, fill: '#111', must: true });
  for (const [name, x, y, k, note] of STRUCTS_OUT) if (!/subway|underpasses/.test(name)) c.label([x, y], `${name} ${(note.match(/[+-]\d+( to \d+)? m/) || [''])[0]}`, { size: 10, weight: 600, fill: '#111', must: true });
  L.drawHydro(c, { size: 10, auto: true });
  c.clipEnd();
  const lx = PAD.l + 14, ly = PAD.t + 14; box(c, lx, ly, 452, 566);
  let y = ly + 26; c.textPx(lx + 14, y, 'Height, water and underground', { size: 15, weight: 700, halo: false }); y += 22;
  c.textPx(lx + 14, y, 'Ground height in metres (2 m bands)', { size: 12.5, weight: 700, halo: false }); y += 10;
  [198, 206, 214, 222, 230, 240, 250, 262, 280].forEach((h, i) => { c.rectPx(lx + 14 + i * 47, y, 45, 14, { fill: L.rampCss(h), stroke: '#777', strokeWidth: 0.5 }); c.textPx(lx + 36 + i * 47, y + 28, `${h}`, { size: 11, anchor: 'middle', halo: false }); });
  y += 50;
  const g = (p) => Math.round(L.groundAt(p));
  const rows = [
    [`The river is the lowest ground: water at about 201 m, the floodplain ${g([2.3, 3.5])} m.`, 0],
    [`The old city stands on a low hill: Chandni Chowk ${g([-0.1, 4.82])} m, the Red Fort ${g([1.2, 4.6])} m below it.`, 0],
    [`Paharganj is a hill too: ${g([-1.6, 3.3])} m. Idgah hill behind it reaches ${g([-2.05, 4.9])} m.`, 0],
    [`CP is a shallow bowl at ${g([-0.95, 2.05])} m. ITO is the low point of the centre at ${g([1.14, 1.7])} m.`, 0],
    [`Raisina Hill is ${g([-2.85, 0.2])} m, about ${g([-2.85, 0.2]) - g([-1.9, 0.1])} m above Vijay Chowk.`, 0],
    [`The Ridge: ${g([-3.85, 0.6])} m at the crest lookout, ${g([-2.9, 2.75])} m at its north end.`, 0],
    [`The south climbs onto the Aravalli rock: AIIMS ${g([-1.48, -3.94])}, Hauz Khas ${g([-2.43, -4.62])}, Qutub ${g([-2.59, -5.91])},`, 0],
    [`MG Road ${g([-4.3, -6.45])}. The airport plain is ${g([-7.9, -3.6])} m, Cyber City ${g([-6.77, -6.44])} m.`, 0],
  ];
  for (const [t] of rows) { c.textPx(lx + 14, y, t, { size: 11.2, fill: '#333', halo: false }); y += 14.5; }
  y += 10; c.textPx(lx + 14, y, 'Marks', { size: 12.5, weight: 700, halo: false }); y += 18;
  c.rectPx(lx + 16, y - 9, 12, 6, { fill: '#222' }); c.textPx(lx + 38, y, 'Flyover, bridge or elevated road (thick dark edge)', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 16},${y - 1} a6,6 0 0 1 12,0 Z" fill="#222"/>`); c.textPx(lx + 38, y, 'Tunnel, underpass or subway (dotted road)', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 16},${y - 4} q3,-4 6,0 t6,0" fill="none" stroke="#1565c0" stroke-width="2.2"/>`); c.textPx(lx + 38, y, 'Ghat, drain, canal, pond or stepwell', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 22},${y - 12} C${lx + 28},${y - 5} ${lx + 27},${y + 1} ${lx + 22},${y + 1} C${lx + 17},${y + 1} ${lx + 16},${y - 5} ${lx + 22},${y - 12} Z" fill="#0d47a1"/>`); c.textPx(lx + 38, y, 'Floods in the monsoon state', { size: 12, halo: false }); y += 17;
  c.add(`<path d="M${lx + 17},${y - 1} l5,-9 l5,9 Z" fill="#e3c088" stroke="#333"/>`); c.textPx(lx + 38, y, 'Spot height on the one ground model (* = estimate)', { size: 12, halo: false }); y += 17;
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

async function gapsMap() {
  const c = new L.Canvas(VIEW, S, PAD);
  frame(c, 'Kalesh: what fills the gaps, and how the map ends', 'No white space. Inside the edge line every piece of ground is a district, drive-through city, backdrop city, forest, army or embassy land, an airfield, farms or river land. G numbers match the table in Stage 1.');
  c.clipStart('m');
  L.drawGround(c); L.drawWater(c); L.drawDistricts(c, { fill: 0.2, w: 1.6 });
  L.drawRail(c); L.drawPilotRoads(c, { scale: 0.6 }); L.drawOutRoads(c, { scale: 0.8 });
  L.drawBlocks(c, { opacity: 0.55, stroke: 0.4 });
  L.drawEdge(c, { labels: true, size: 10 });
  L.drawLandmarks(c, { names: true, size: 10, heroOnly: false, offsets: {} });
  L.gapLabels(c, { ids: true, size: 10.5, chars: 24 });
  L.districtLabels(c, { size: 13 });
  c.clipEnd();
  const lx = PAD.l + 14, ly = PAD.t + 14; box(c, lx, ly, 452, 420);
  let y = ly + 26; c.textPx(lx + 14, y, 'Every kind of ground', { size: 15, weight: 700, halo: false }); y += 24;
  const sw = (fill, t, d) => { c.rectPx(lx + 14, y - 10, 16, 12, { fill, stroke: '#666', strokeWidth: 0.6 }); c.textPx(lx + 38, y, t, { size: 12.5, weight: 600, halo: false }); y += 15; c.textPx(lx + 38, y, d, { size: 11, fill: '#555', halo: false }); y += 19; };
  sw('#e4572e', 'Playable block', 'Walk, set or hero strip. Listed in Stage 2.');
  sw('#c9a227', 'District ground with its roads', 'Drive-through roads with finished frontage. Backdrop behind.');
  sw(L.GAPCOLOR.city, 'Backdrop city', 'Buildings and lights you see and never reach.');
  sw(L.GAPCOLOR.forest, 'Forest and Ridge', 'Real forest. Walkable a little way from a road, then thorn scrub.');
  sw(L.GAPCOLOR.defence, 'Army land, embassies', 'Walls, sentry posts, flags.');
  sw(L.GAPCOLOR.airfield, 'Airfield', 'Fenced flat land with lights and aircraft.');
  sw(L.GAPCOLOR.farm, 'Farm belt', 'High walls and gates.');
  sw('#dbe8cc', 'River land', 'Floodplain farms, the river, the bunds.');
  c.add(`<line x1="${lx + 14}" y1="${y - 4}" x2="${lx + 44}" y2="${y - 4}" stroke="#2b2b2b" stroke-width="2.4" stroke-dasharray="12 4 2 4"/>`); c.textPx(lx + 52, y, 'The map edge', { size: 12.5, weight: 600, halo: false }); y += 19;
  c.add(`<rect x="${lx + 16}" y="${y - 9}" width="16" height="8" fill="#fff" stroke="#b00020" stroke-width="1.2"/>`); c.textPx(lx + 52, y, 'A road closed at the edge, with its reason', { size: 12.5, weight: 600, halo: false });
  L.northArrow(c, lx + 410, ly + 50); L.scaleBar(c, lx + 18, ly + 400, 2);
  await save(c, 'map_overview_gaps', `stage1_gaps_${ver}`);
}

async function railMap() {
  const V = [-5.7, -4.3, 4.9, 7.1]; const s2 = 138;
  const c = new L.Canvas(V, s2, PAD);
  frame(c, 'Kalesh: the railways', 'Every line in the frame, the three stations you can enter, two level crossings, each place a line leaves the map, and each place a road crosses the main line.');
  c.clipStart('m');
  L.drawGround(c); L.drawWater(c); L.drawDistricts(c, { fill: 0.08, w: 1.2 });
  L.drawPilotRoads(c, { scale: 0.75, structures: true }); L.drawOutRoads(c, { scale: 0.9, structures: true });
  L.drawMetro(c, { w: 1.6, stations: false });
  L.drawBlocks(c, { opacity: 0.25, stroke: 0.4 });
  L.drawEdge(c, { w: 2 });
  L.drawRail(c, { w: 3.2, marks: true, labels: true, all: true, exits: true, notes: false, size: 11.5 });
  const CROSS = [['Minto Bridge underpass', -0.69, 2.62, 1], ['Tilak Bridge underpass', 1.1, 1.46, 1], ['Station flyover', -0.93, 3.51, 0], ['Ranjit Singh flyover', -0.02, 2.18, 0], ['SPM Marg underpasses', 0.87, 5.29, 1],
    ['Mori Gate bridge', -0.82, 5.49, 0], ['Bhairon Marg underpass', 1.89, 0.05, 1], ['Pragati Maidan tunnel', 1.5, -0.03, 1], ['Station foot bridge', -0.76, 3.12, 0], ['Barapullah, over the lines', 1.9, -2.93, 0], ['Safdarjung flyover', -1.7, -3.0, 0], ['Sardar Patel Marg rail bridge', -4.1, -1.25, 0]];
  for (const [n, x, y, flood] of CROSS) { const X = c.X(x), Y = c.Y(y); if (flood) c.add(`<path d="M${X},${Y - 8} C${X + 7},${Y} ${X + 6},${Y + 7} ${X},${Y + 7} C${X - 6},${Y + 7} ${X - 7},${Y} ${X},${Y - 8} Z" fill="#0d47a1" stroke="#fff"/>`); else c.add(`<rect x="${X - 7}" y="${Y - 3.5}" width="14" height="7" fill="#222" stroke="#fff"/>`); c.text([x, y], n, { size: 10.5, dx: 10, dy: 4, weight: 600, fill: flood ? '#0d47a1' : '#111' }); }
  L.districtLabels(c, { size: 12.5 });
  c.clipEnd();
  const lx = PAD.l + 14, ly = PAD.t + 14; box(c, lx, ly, 470, 286);
  let y = ly + 26; c.textPx(lx + 14, y, 'Rail marks', { size: 15, weight: 700, halo: false }); y += 24;
  const row = (draw, t) => { c.add(draw(lx + 24, y - 4)); c.textPx(lx + 44, y, t, { size: 12, halo: false }); y += 19; };
  row((x, yy) => `<rect x="${x - 6}" y="${yy - 6}" width="12" height="12" fill="#2f2f2f"/>`, 'Station you can enter: forecourt, hall, platforms, trains that stop');
  row((x, yy) => `<rect x="${x - 3.5}" y="${yy - 3.5}" width="7" height="7" fill="#fff" stroke="#2f2f2f" stroke-width="1.5"/>`, 'Halt: a platform seen from the road, trains pass or pause');
  row((x, yy) => `<path d="M${x - 6},${yy - 6} L${x + 6},${yy + 6} M${x - 6},${yy + 6} L${x + 6},${yy - 6}" stroke="#b00020" stroke-width="3"/>`, 'Level crossing (phatak) with gates and bells');
  row((x, yy) => `<circle cx="${x}" cy="${yy}" r="6" fill="#fbf8f1" stroke="#2f2f2f" stroke-width="2"/><circle cx="${x}" cy="${yy}" r="2" fill="#2f2f2f"/>`, 'Where a line leaves the map');
  row((x, yy) => `<rect x="${x - 7}" y="${yy - 3.5}" width="14" height="7" fill="#222"/>`, 'A road or foot bridge over the line');
  row((x, yy) => `<path d="M${x},${yy - 8} C${x + 7},${yy} ${x + 6},${yy + 7} ${x},${yy + 7} C${x - 6},${yy + 7} ${x - 7},${yy} ${x},${yy - 8} Z" fill="#0d47a1"/>`, 'A road under the line. It floods in the monsoon state');
  for (const l of ['In the monsoon state the underpasses close one by one, and the', 'main line becomes a wall with three ways over: the station flyover,', 'the Ranjit Singh flyover and the Mori Gate bridge.', 'The line marked "to be checked" must be confirmed against map data.']) { c.textPx(lx + 14, y + 4, l, { size: 11.5, fill: '#333', halo: false }); y += 15; }
  L.northArrow(c, c.W - 50, PAD.t + 50); L.scaleBar(c, c.W - 340, c.H - PAD.b - 22, 2);
  await save(c, 'map_overview_rail', `stage1_rail_${ver}`);
}

async function groundBeforeAfter() {
  const V = [-2.6, -0.9, 3.0, 6.0]; const s2 = 118; const gap = 26; const pw = (V[2] - V[0]) * s2, ph = (V[3] - V[1]) * s2;
  const c = new L.Canvas(V, s2, { l: 20, t: 92, r: 20 + gap + pw, b: 60 });
  c.textPx(20, 34, 'One ground model: the built centre before and after', { size: 25, weight: 700, halo: false });
  c.textPx(20, 58, 'Left: the ground model the bake uses today, as it was drawn in round 1 (the raw 30 m model). Right: the one ground model. Same colours, same 2 m bands, same area.', { size: 13, fill: '#444', halo: false });
  const N = L.frameDem.noise;
  const panel = (ox, title, sub, fn) => {
    const c2 = new L.Canvas(V, s2, { l: ox, t: 92, r: 0, b: 0 }); c2.defs = c.defs; c2.out = c.out;
    c2.add(`<svg x="0" y="0" width="${ox + pw}" height="${92 + ph}" viewBox="0 0 ${ox + pw} ${92 + ph}"><defs><clipPath id="pc${ox}"><rect x="${ox}" y="92" width="${pw}" height="${ph}"/></clipPath></defs><g clip-path="url(#pc${ox})">`);
    L.drawGround(c2, { relief: true }); fn(c2); L.drawWater(c2); L.drawPilotRoads(c2, { scale: 0.7 }); L.drawPilotOutline(c2, false);
    c2.add('</g></svg>');
    c.rectPx(ox, 92, pw, ph, { fill: 'none', stroke: '#999' });
    c.textPx(ox + 10, 84, title, { size: 15, weight: 700, halo: false });
    c.textPx(ox, 92 + ph + 20, sub, { size: 12.5, fill: '#333', halo: false });
  };
  panel(20, 'Before: the bake ground today, raw', `Bumps of ${N.pilot_raw_today.bump} m. Height changes ${N.pilot_raw_today.step25} m in 25 m and ${N.pilot_raw_today.step100} m in 100 m (after the bake's own smoothing: ${N.pilot_bake_today.step25} and ${N.pilot_bake_today.step100}).`, (c2) => L.drawRelief(c2, 1));
  panel(20 + pw + gap, 'After: the one ground model', `Bumps of ${N.unified_pilot.bump} m. Height changes ${N.unified_pilot.step25} m in 25 m and ${N.unified_pilot.step100} m in 100 m. Outside the pilot: ${N.unified_outside.step25} and ${N.unified_outside.step100}.`, (c2) => L.drawReliefAll(c2, 1));
  c.textPx(20, c.H - 12, 'The landforms stay: the old city hill, Paharganj, Idgah hill, the drop to the river. The block-sized bumps go.', { size: 12.5, fill: '#333', halo: false });
  await save(c, 'ground_before_after', `stage1_ground_before_after_${ver}`);
}

await L.prepareDem();
await metro(); await threeD(); await beforeAfter(); await gapsMap(); await railMap(); await groundBeforeAfter();
