// Draws the trimmed map plan of 2026-11-15 (P2-090), north up, and writes
// scope_2026-11-15.svg and scope_2026-11-15.png next to this file.
// Run: node harness/design/map_sketches/make_scope_sketch.mjs
// Base: make_sketches.mjs (same drawing style). Every outline here is a SKETCH
// (estimates for discussion), not baked data. Coordinates are km in the game layout
// from India Gate: x east, y north (the SVG flips y so north is up).
// Placement rule drawn here (DELHI_WORLD.md 0, "Placement after the scope trim"):
// within 8 km of India Gate everything sits at its real position (factor 1.0);
// a far block's frame origin sits on its exact real bearing at 8 km + 0.35 x (real - 8 km).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const IG = [28.612894, 77.229446];
const KY = 111.0;
const KX = 111.32 * Math.cos((28.6 * Math.PI) / 180);
const real = (lat, lon) => [(lon - IG[1]) * KX, (lat - IG[0]) * KY];
const D0 = 8.0;
const K = 0.35;
const placeFar = (lat, lon) => {
  const r = real(lat, lon);
  const d = Math.hypot(...r);
  const dd = d <= D0 ? d : D0 + K * (d - D0);
  return { p: [(r[0] * dd) / d, (r[1] * dd) / d], d, dd, shift: [(r[0] * dd) / d - r[0], (r[1] * dd) / d - r[1]] };
};

// Far blocks: frame origin (real) and their sketch outline relative to it (km).
const FAR = {
  mehrauli: { name: ['Mehrauli, Qutub', '+ Sanjay Van (D20, D25)'], origin: [28.52442, 77.18545], box: [-1.8, -1.3, 0.6, 0.7] },
  airport: { name: ['IGI T3, Aerocity (D21)'], origin: [28.55485, 77.08417], box: [-0.66, -0.72, 2.14, 0.92] },
  cyber: { name: ['Gurugram Cyber City (D22)'], origin: [28.4949, 77.0887], box: [-0.7, -0.8, 0.93, 1.35] },
};
for (const b of Object.values(FAR)) b.place = placeFar(...b.origin);
const farPt = (id, lat, lon) => { const r = real(lat, lon); const s = FAR[id].place.shift; return [r[0] + s[0], r[1] + s[1]]; };

// Centre block, sketch outline (west bank with the south tongue to Hauz Khas; east bank strip).
const westBank = [
  [-1.3, 6.6], [1.0, 6.6], [2.0, 5.6], [2.45, 3.2], [2.55, 0.6], [2.45, -2.8], [1.0, -2.9], [-0.6, -2.8],
  [-1.0, -3.3], [-1.15, -4.2], [-1.2, -5.8], [-2.3, -6.3], [-2.7, -7.1], [-4.05, -7.1], [-4.1, -6.1],
  [-3.0, -5.75], [-2.85, -4.1], [-2.3, -3.0], [-3.7, -2.2], [-3.9, -0.6], [-3.3, 0.8], [-4.3, 3.0],
  [-4.35, 4.8], [-2.6, 5.7], [-1.3, 6.6],
];
const eastBank = [[2.75, 5.7], [3.55, 5.7], [3.75, 3.0], [5.4, 2.75], [5.45, 1.4], [3.95, 1.1], [3.25, 1.5], [3.05, 3.6], [2.75, 5.7]];
const river = [[1.85, 7.0], [2.3, 5.6], [2.85, 3.6], [3.0, 1.6], [2.95, -0.4], [2.7, -3.2]];

// Places (label, real lat lon, side for label).
const P = (id, label, lat, lon, dx = 0.12, dy = 0.05, anchor = 'start') => ({ id, label, at: real(lat, lon), dx, dy, anchor });
const places = [
  P('D10', 'Kashmere Gate, ISBT', 28.6675, 77.228),
  P('D09', 'Chandni Chowk, Red Fort, Jama Masjid', 28.653, 77.235, 0.12, 0.12),
  P('D09b', 'Khari Baoli, Sadar Bazar', 28.658, 77.215, -0.12, 0.12, 'end'),
  P('D09c', 'Daryaganj', 28.644, 77.241),
  P('D24', 'Karol Bagh + Hanuman statue', 28.6519, 77.1909, 0.12, 0.05),
  P('D07', 'Paharganj, NDLS', 28.643, 77.217, -0.12, -0.18, 'end'),
  P('D08', 'GB Road', 28.648, 77.224, 0.1, -0.2),
  P('D17', 'Ridge, Malcha Mahal', 28.642, 77.202, -0.12, -0.25, 'end'),
  P('D01', 'Connaught Place, Jantar Mantar', 28.6315, 77.2167, -0.12, 0.05, 'end'),
  P('D04', 'ITO, Pragati Maidan', 28.629, 77.243, 0.12, 0.05),
  P('D11', 'Raj Ghat', 28.6406, 77.2495, 0.12, 0.05),
  P('D03', 'India Gate', 28.6129, 77.2294, 0.12, -0.18),
  P('D03b', 'Rashtrapati Bhavan', 28.6143, 77.1994, -0.12, 0.05, 'end'),
  P('D04b', 'Purana Qila, Zoo', 28.606, 77.2445, 0.12, 0.0),
  P('D05', 'Lutyens, Gymkhana', 28.6033, 77.2003, -0.12, -0.15, 'end'),
  P('D06', 'Khan Market, Lodhi, Golf', 28.596, 77.228, 0.12, -0.12),
  P('D16', "Nizamuddin, Humayun's Tomb", 28.592, 77.247, 0.12, -0.2),
  P('D23', 'AIIMS, Safdarjung, INA, Dilli Haat, Seva hospital', 28.5672, 77.21, 0.15, 0.0),
  P('D26', 'Hauz Khas Village, Deer Park', 28.5535, 77.194, 0.15, -0.05),
  P('D12', 'Laxmi Nagar', 28.631, 77.277, 0.12, -0.25),
  P('BELA', 'Bela basti (invented, floodplain)', 28.649, 77.262, 0.12, 0.05),
  P('D18', 'Dhaula Kuan junction', 28.5918, 77.1617, -0.18, 0.12, 'end'),
];
const qutub = FAR.mehrauli.place.p;
const sanjay = farPt('mehrauli', 28.529, 77.172);
const t3 = FAR.airport.place.p;
const cyber = FAR.cyber.place.p;

// Roads (km points). kind: ring, highway, bridge, elevated, avenue, corridor.
const aiims = real(28.5672, 77.21);
const hkv = real(28.5535, 77.194);
const dk = real(28.5918, 77.1617);
const roads = [
  { name: 'Ring Road (west bank)', kind: 'ring', pts: [[0.2, 6.3], [1.6, 5.5], [2.2, 3.6], [2.35, 1.0], [2.25, -1.6], [1.7, -2.6]], lp: [1.15, 4.2], rot: -72 },
  { name: 'Ring Road south arc (real length)', kind: 'ring', pts: [aiims, [-3.2, -4.6], [-4.6, -3.6], [-5.6, -2.9], dk], lp: [-5.6, -3.45], rot: 33 },
  { name: 'Aurobindo Marg', kind: 'avenue', pts: [[-0.75, -2.6], [-1.5, -3.8], aiims, [-2.4, -5.9], [-3.1, -6.6]], lp: [-1.35, -3.35], rot: 58 },
  { name: 'Aurobindo Marg corridor', kind: 'corridor', pts: [[-3.1, -6.9], [-3.3, -7.4], [qutub[0], qutub[1] + 0.4]], lp: [-3.15, -7.45] },
  { name: 'Barapullah (elevated)', kind: 'elevated', pts: [[1.7, -2.4], [0.6, -3.3], [-0.6, -3.9], [-1.65, -4.25]], lp: [0.2, -3.75], rot: 28 },
  { name: 'NH-48', kind: 'highway', pts: [dk, [-7.6, -3.3], [-8.3, -4.6], [-8.6, -6.3], [cyber[0] + 0.2, cyber[1] + 1.2]], lp: [-8.25, -5.6], rot: 80 },
  { name: 'Airport road', kind: 'highway', pts: [[-8.3, -4.6], [t3[0] + 1.6, t3[1] + 0.1]], lp: [-9.35, -4.9] },
  { name: 'MG Road', kind: 'highway', pts: [[qutub[0] - 0.4, qutub[1] - 0.6], [-5.6, -8.4], [-7.2, -8.2], [cyber[0] + 0.9, cyber[1] + 0.2]], lp: [-6.6, -8.65] },
  { name: 'Sardar Patel Marg link (stretch)', kind: 'corridor', pts: [[-3.6, -1.1], [-5.0, -1.7], [dk[0] + 0.15, dk[1] + 0.1]], lp: [-6.0, -1.35] },
  { name: 'Loha Pul', kind: 'bridge', pts: [[1.55, 5.35], [2.95, 5.35]], lp: [2.95, 5.55] },
  { name: 'Vikas Marg (ITO) bridge', kind: 'bridge', pts: [[2.35, 1.9], [3.5, 1.9]], lp: [3.25, 1.62] },
  { name: 'Nizamuddin bridge', kind: 'bridge', pts: [[2.3, -1.4], [3.3, -1.4], [3.9, 1.15]], lp: [3.35, -1.6] },
];

const KIND = {
  ring: { stroke: '#d9822b', width: 5, dash: '' },
  highway: { stroke: '#c0392b', width: 4, dash: '' },
  corridor: { stroke: '#c0392b', width: 3, dash: '7 4' },
  bridge: { stroke: '#333333', width: 6, dash: '' },
  elevated: { stroke: '#8e44ad', width: 3, dash: '8 4' },
  avenue: { stroke: '#6d7b7c', width: 3, dash: '' },
};

function boxPts(b) {
  const [ox, oy] = b.place.p;
  const [x0, y0, x1, y1] = b.box;
  return [[ox + x0, oy + y0], [ox + x1, oy + y0], [ox + x1, oy + y1], [ox + x0, oy + y1]];
}

// map box
const all = [...westBank, ...eastBank, ...Object.values(FAR).flatMap(boxPts), dk];
const bbox = { x0: Math.min(...all.map((p) => p[0])), x1: Math.max(...all.map((p) => p[0])), y0: Math.min(...all.map((p) => p[1])), y1: Math.max(...all.map((p) => p[1])) };

const PX = 82;
const M = 60;
const top = 92;
const bottom = 150;
const W = Math.round((bbox.x1 - bbox.x0) * PX + 2 * M + 220);
const H = Math.round((bbox.y1 - bbox.y0) * PX + 2 * M + top + bottom);
const X = (x) => +(M + 110 + (x - bbox.x0) * PX).toFixed(1);
const Y = (y) => +(top + M + (bbox.y1 - y) * PX).toFixed(1);
const poly = (pts) => pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">`);
out.push(`<rect width="${W}" height="${H}" fill="#fbf8f1"/>`);
out.push(`<text x="${M}" y="36" font-size="24" font-weight="bold" fill="#222">Kalesh map plan after the scope trim (2026-11-15)</text>`);
out.push(`<text x="${M}" y="62" font-size="14" fill="#555">Centre at true scale with the south tongue to AIIMS and Hauz Khas; far blocks on their real bearing, 8 km + 0.35 of the rest. No Noida, no Shahdara, no Vasant Kunj.</text>`);
out.push(`<text x="${M}" y="82" font-size="13" fill="#777">Sketch: every outline and number is an estimate. Every area and corridor follows the road curation rule.</text>`);
// generated fill hint behind corridors
out.push(`<rect x="${X(bbox.x0) - 12}" y="${Y(bbox.y1) - 12}" width="${(bbox.x1 - bbox.x0) * PX + 24}" height="${(bbox.y1 - bbox.y0) * PX + 24}" fill="#f3eee2" stroke="#d6cdb8" stroke-dasharray="6 4"/>`);
// centre block
out.push(`<polygon points="${poly(westBank)}" fill="#f2d7a6" stroke="#5a4a3a" stroke-width="1.8"/>`);
out.push(`<polygon points="${poly(eastBank)}" fill="#d8cbef" stroke="#5a4a3a" stroke-width="1.8"/>`);
// river
const rl = river.map((p) => [p[0] - 0.22, p[1]]);
const rr = river.map((p) => [p[0] + 0.22, p[1]]).reverse();
out.push(`<polygon points="${poly([...rl, ...rr])}" fill="#7fb3d5" opacity="0.9"/>`);
out.push(`<text x="${X(3.0)}" y="${Y(-0.4)}" font-size="14" fill="#1f4e79" font-style="italic" transform="rotate(-86 ${X(3.0)} ${Y(-0.4)})">Yamuna and floodplain</text>`);
// south tongue tint (AIIMS to Hauz Khas)
out.push(`<text x="${X(-3.2)}" y="${Y(-7.35)}" font-size="11" fill="#6b5b4b" text-anchor="middle">south tongue, real position</text>`);
// far blocks
for (const b of Object.values(FAR)) {
  out.push(`<polygon points="${poly(boxPts(b))}" fill="#a9d4e6" stroke="#5a4a3a" stroke-width="1.8"/>`);
}
// Sanjay Van forest patch
out.push(`<ellipse cx="${X(sanjay[0])}" cy="${Y(sanjay[1])}" rx="${0.42 * PX}" ry="${0.36 * PX}" fill="#8cbf7a" opacity="0.85" stroke="#4f7a3f"/>`);
out.push(`<text x="${X(sanjay[0])}" y="${Y(sanjay[1]) + 4}" font-size="11" text-anchor="middle" font-weight="bold" fill="#234d1c">Sanjay Van</text>`);
// roads
for (const r of roads) {
  const k = KIND[r.kind];
  out.push(`<polyline points="${poly(r.pts)}" fill="none" stroke="${k.stroke}" stroke-width="${k.width}" stroke-linecap="round" stroke-linejoin="round"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/>`);
  const [lx, ly] = r.lp || r.pts[0];
  const rot = r.rot ? ` transform="rotate(${r.rot} ${X(lx)} ${Y(ly)})"` : '';
  out.push(`<text x="${X(lx)}" y="${Y(ly)}" font-size="11.5" font-weight="bold" fill="${k.stroke}" stroke="#fbf8f1" stroke-width="3.5" paint-order="stroke"${rot}>${esc(r.name)}</text>`);
}
// places
for (const p of places) {
  const [x, y] = p.at;
  const hero = ['D23', 'D26', 'D24', 'BELA'].includes(p.id);
  out.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="${hero ? 6 : 4.5}" fill="${hero ? '#c2185b' : '#3b3b3b'}" stroke="#fff" stroke-width="1.5"/>`);
  out.push(`<text x="${X(x + p.dx)}" y="${Y(y + p.dy)}" font-size="12" text-anchor="${p.anchor}" fill="#222" font-weight="${hero ? 'bold' : 'normal'}" stroke="#fbf8f1" stroke-width="3" paint-order="stroke">${esc(p.label)}</text>`);
}
// far block labels and pins
const farLabel = (b, dx, dy) => {
  const [ox, oy] = b.place.p;
  b.name.forEach((t, i) => out.push(`<text x="${X(ox + dx)}" y="${Y(oy + dy) + i * 15}" font-size="12.5" font-weight="bold" text-anchor="middle" fill="#123">${esc(t)}</text>`));
  out.push(`<text x="${X(ox + dx)}" y="${Y(oy + dy) + b.name.length * 15}" font-size="11" text-anchor="middle" fill="#456">${b.place.dd.toFixed(1)} km from India Gate (real ${b.place.d.toFixed(1)})</text>`);
};
out.push(`<circle cx="${X(qutub[0])}" cy="${Y(qutub[1])}" r="6" fill="#3b3b3b" stroke="#fff" stroke-width="1.5"/><text x="${X(qutub[0] + 0.12)}" y="${Y(qutub[1] - 0.05)}" font-size="12" fill="#222">Qutub Minar</text>`);
farLabel(FAR.mehrauli, 0.2, -0.75);
farLabel(FAR.airport, 0.75, 0.35);
farLabel(FAR.cyber, 0.1, 0.0);
// dropped places, ghosted at their old plan spots
const ghost = (label, x, y) => out.push(`<text x="${X(x)}" y="${Y(y)}" font-size="11" fill="#b33" text-decoration="line-through" opacity="0.7">${esc(label)}</text>`);
ghost('Vasant Kunj (dropped)', -7.3, -7.0);
ghost('Shahdara (dropped)', 3.75, 5.0);
ghost('Noida, Film City (dropped, DLC later)', 4.0, -1.0);
ghost('Akshardham (skyline only)', 4.2, -0.2);
// India Gate pivot
const ig = [0, 0];
out.push(`<circle cx="${X(ig[0])}" cy="${Y(ig[1])}" r="9" fill="none" stroke="#c2185b" stroke-width="2"/>`);
// north arrow
const nx = W - M - 20, ny = top + 30;
out.push(`<polygon points="${nx},${ny} ${nx - 12},${ny + 34} ${nx},${ny + 25} ${nx + 12},${ny + 34}" fill="#222"/><text x="${nx}" y="${ny - 8}" font-size="17" font-weight="bold" text-anchor="middle">N</text>`);
// scale bar
const sx = M, sy = H - bottom + 34;
out.push(`<rect x="${sx}" y="${sy}" width="${PX}" height="9" fill="#222"/><rect x="${sx + PX}" y="${sy}" width="${PX}" height="9" fill="#fff" stroke="#222"/>`);
out.push(`<text x="${sx}" y="${sy - 6}" font-size="12">0</text><text x="${sx + PX - 10}" y="${sy - 6}" font-size="12">1 km</text><text x="${sx + 2 * PX - 10}" y="${sy - 6}" font-size="12">2 km</text>`);
// legend
const lx = sx + 2 * PX + 50;
const leg = [['Ring Road', KIND.ring], ['Expressway', KIND.highway], ['Shortened corridor', KIND.corridor], ['Bridge', KIND.bridge], ['Elevated', KIND.elevated], ['Main road', KIND.avenue]];
leg.forEach(([n, k], i) => {
  const x = lx + (i % 3) * 190, y = sy + 4 + Math.floor(i / 3) * 22;
  out.push(`<line x1="${x}" y1="${y}" x2="${x + 30}" y2="${y}" stroke="${k.stroke}" stroke-width="${k.width}"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/><text x="${x + 36}" y="${y + 4}" font-size="12">${n}</text>`);
});
const sw = [['#f2d7a6', 'Centre block, west bank (true scale)'], ['#d8cbef', 'Centre block, east bank (true scale)'], ['#a9d4e6', 'Far block (true scale inside)'], ['#f3eee2', 'Corridor fill (generated city)']];
sw.forEach(([c, n], i) => {
  const x = sx + (i % 2) * 330, y = sy + 54 + Math.floor(i / 2) * 22;
  out.push(`<rect x="${x}" y="${y - 10}" width="22" height="13" fill="${c}" stroke="#5a4a3a"/><text x="${x + 30}" y="${y + 1}" font-size="12">${n}</text>`);
});
out.push(`<text x="${sx + 680}" y="${sy + 55}" font-size="12" fill="#333">Map box about ${(bbox.x1 - bbox.x0).toFixed(1)} by ${(bbox.y1 - bbox.y0).toFixed(1)} km (est). Pink: new places. Pink ring: India Gate.</text>`);
out.push(`<text x="${sx + 680}" y="${sy + 77}" font-size="12" fill="#333">Cyber City ${FAR.cyber.place.dd.toFixed(1)} km from India Gate, about ${((FAR.cyber.place.dd / 140) * 60).toFixed(1)} min at 140 km/h (est).</text>`);
out.push('</svg>');

const svgPath = path.join(here, 'scope_2026-11-15.svg');
fs.writeFileSync(svgPath, out.join('\n'));
const report = {
  rule: `real position within ${D0} km of India Gate; beyond, ${D0} km + ${K} x (real - ${D0} km) on the exact real bearing`,
  mapBoxKm: [+(bbox.x1 - bbox.x0).toFixed(2), +(bbox.y1 - bbox.y0).toFixed(2)],
  far: Object.fromEntries(Object.entries(FAR).map(([k, b]) => [k, { placedKm: b.place.p.map((v) => +v.toFixed(2)), realKm: +b.place.d.toFixed(2), placedDistKm: +b.place.dd.toFixed(2), factor: +(b.place.dd / b.place.d).toFixed(3) }])),
  aiims: aiims.map((v) => +v.toFixed(2)), hauzKhas: hkv.map((v) => +v.toFixed(2)), dhaulaKuan: dk.map((v) => +v.toFixed(2)),
};
try {
  const sharp = (await import('sharp')).default;
  await sharp(Buffer.from(out.join('\n'))).png().toFile(path.join(here, 'scope_2026-11-15.png'));
  report.png = 'scope_2026-11-15.png';
} catch (e) {
  report.png = `not written: ${e.message}`;
}
console.log(JSON.stringify(report, null, 1));
