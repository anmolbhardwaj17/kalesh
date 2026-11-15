// P2-186: draws the layout warp (roads/warp.json) in game space: the rigid ground, the blended triangles coloured by
// how hard they are squeezed, and the old sketch roads for reference. Writes roads/roads_warp.png and a dashboard copy.
// Run: node harness/design/map/tools/roads_draw_warp.mjs [version number]
import { Canvas, save } from './svg.mjs';
import { loadWarp, PILOT, CORE_R, roadsDir } from './roads_warp.mjs';
import { MAP_EDGE, ROADS } from './design_geo.mjs';
import { BLOCKS } from './design_play.mjs';
import { scaleBar, northArrow } from './layers.mjs';

const ver = process.argv[2] || '1';
const w = loadWarp(); const j = w.j;
const c = new Canvas([-9.7, -8.1, 5.1, 7.5], 110, { l: 20, t: 70, r: 20, b: 60 });
c.textPx(24, 34, 'The layout warp: where real ground is true scale and where it is squeezed', { size: 22, weight: 700, halo: false });
c.textPx(24, 56, 'Game space, north up. Grey = true scale (the pilot, the 3 km core, block footprints). Colour = the least scale of the blended ground. Thin lines = the old sketch roads.', { size: 12.5, halo: false });
c.clipStart('m');
const col = (s) => (s > 0.985 ? '#d9d9d4' : s > 0.75 ? '#dcedc8' : s > 0.5 ? '#fff1a8' : s > 0.3 ? '#ffc778' : s > 0.2 ? '#f58a5c' : '#d9433f');
const aff = (R, G) => { const e1 = [R[1][0] - R[0][0], R[1][1] - R[0][1]], e2 = [R[2][0] - R[0][0], R[2][1] - R[0][1]], f1 = [G[1][0] - G[0][0], G[1][1] - G[0][1]], f2 = [G[2][0] - G[0][0], G[2][1] - G[0][1]]; const det = e1[0] * e2[1] - e2[0] * e1[1]; const i11 = e2[1] / det, i12 = -e2[0] / det, i21 = -e1[1] / det, i22 = e1[0] / det; const j11 = f1[0] * i11 + f2[0] * i21, j12 = f1[0] * i12 + f2[0] * i22, j21 = f1[1] * i11 + f2[1] * i21, j22 = f1[1] * i12 + f2[1] * i22; const dj = j11 * j22 - j12 * j21; const s = j11 * j11 + j12 * j12 + j21 * j21 + j22 * j22; const disc = Math.sqrt(Math.max(0, s * s - 4 * dj * dj)); return { max: Math.sqrt((s + disc) / 2), min: Math.sqrt(Math.max(0, (s - disc) / 2)) }; };
w.game.T.forEach((t, k) => { if (!c.anyIn(t, 1)) return; const s = aff(w.real.T[k], t); const rigid = s.min > 0.985 && s.max < 1.015; c.poly(t, { fill: rigid ? '#d9d9d4' : col(s.min), stroke: '#ffffff', strokeWidth: 0.6 }); if (!rigid) { const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]; const area = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2; if (area > 0.12) c.text(m, s.min.toFixed(2), { size: 9.5, anchor: 'middle', fill: '#5b3a1a', halo: false }); } });
const circle = []; for (let k = 0; k <= 96; k++) circle.push([CORE_R * Math.cos((k / 96) * 2 * Math.PI), CORE_R * Math.sin((k / 96) * 2 * Math.PI)]);
c.line(circle, { stroke: '#555', strokeWidth: 1.2, strokeDasharray: '6 4' }); c.poly(PILOT, { fill: 'none', stroke: '#222', strokeWidth: 1.6 });
for (const b of BLOCKS) for (const r of b.r) c.rectKm(r[0], r[1], r[2], r[3], { fill: 'none', stroke: b.tier === 'A' ? '#c0392b' : b.tier === 'S' ? '#8e44ad' : '#b9770e', strokeWidth: 1 });
for (const r of ROADS) c.line(r.p, { stroke: '#1f4e79', strokeWidth: 1, opacity: 0.7 });
c.poly(MAP_EDGE, { fill: 'none', stroke: '#111', strokeWidth: 2.2, strokeDasharray: '10 5' });
for (const g of j.groups) { const m = g.realFootprint.reduce((a, p) => [a[0] + p[0] / g.realFootprint.length, a[1] + p[1] / g.realFootprint.length], [0, 0]); const q = [m[0] + g.shift[0], m[1] + g.shift[1]]; if (c.inView(q)) c.label(q, g.id, { size: 10, weight: 600, fill: '#111' }); }
c.clipEnd();
const lx = 30, ly = c.H - 40; [['true scale', '#d9d9d4'], ['0.75 to 1', '#dcedc8'], ['0.5 to 0.75', '#fff1a8'], ['0.3 to 0.5', '#ffc778'], ['0.2 to 0.3', '#f58a5c'], ['under 0.2', '#d9433f']].forEach(([n, f], i) => { c.rectPx(lx + i * 130, ly, 18, 14, { fill: f, stroke: '#666', strokeWidth: 0.5 }); c.textPx(lx + i * 130 + 24, ly + 12, n, { size: 12, halo: false }); });
c.textPx(lx + 800, ly + 12, 'Black dashes: map edge. Black line: built pilot. Grey dashes: 3 km circle. Squares: blocks (red walkable, purple set, amber strip).', { size: 11.5, halo: false });
scaleBar(c, c.W - 330, c.H - 92, 2); northArrow(c, c.W - 60, 110);
await save(c, 'roads_warp', `roads_warp_v${ver}`, { dir: roadsDir, noSvg: true });
console.log('wrote roads/roads_warp.png');
