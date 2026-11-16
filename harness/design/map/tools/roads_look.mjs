// P2-186 step 3, stitch pass 2: A CLOSE LOOK at one place of roads/final_network.json. A working drawing, not a sheet of the map.
// Every piece in the window with its id, its one-way sense (arrow), its level (dark casing when raised, violet when below) and its status; every node with the
// number of pieces that meet there; loose ends, crossings at one level and one-way traps of the checks marked. Prints the pieces as a table too.
// Run: node harness/design/map/tools/roads_look.mjs <name> <x> <y> [half width km, default 0.2] [--quiet] [--file other.json]
// Writes harness/reports/mapdesign/look/<name>.png (1600 px).
import fs from 'node:fs';
import path from 'node:path';
import { Canvas, mapDir, reportDir } from './svg.mjs';
import { edgePolygon } from './roads_edge_data.mjs';

const [name, xs, ys, hs] = process.argv.slice(2); const cx = +xs, cy = +ys, h = +(hs && !hs.startsWith('--') ? hs : 0.2);
const fileArg = process.argv.indexOf('--file'); const file = fileArg > 0 ? process.argv[fileArg + 1] : path.join(mapDir, 'roads/final_network.json');
const F = JSON.parse(fs.readFileSync(file, 'utf8')); const P = F.pieces, N = F.nodes;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const deg = N.map(() => 0); const degU = N.map(() => 0); for (const e of P) { deg[e.a]++; deg[e.b]++; if (e.status === 'open' || e.status === 'drive') { degU[e.a]++; degU[e.b]++; } }
// the car network with the one-way sense: what the seed (Connaught Place) can reach, and what can reach it
const out = new Map(), inn = new Map(); const add = (m, a, b) => { if (!m.has(a)) m.set(a, []); m.get(a).push(b); };
for (const e of P) if (e.access && e.access.car) { add(out, e.a, e.b); add(inn, e.b, e.a); if (!e.oneway) { add(out, e.b, e.a); add(inn, e.a, e.b); } }
let seed = -1, sd = 1e9; for (const e of P) if (e.access && e.access.car && e.kind !== 'lane') for (const n of [e.a, e.b]) { const d = dist(N[n], [-0.95, 2.21]); if (d < sd) { sd = d; seed = n; } }
const sweep = (m) => { const S = new Set([seed]); const st = [seed]; while (st.length) { const u = st.pop(); for (const v of m.get(u) || []) if (!S.has(v)) { S.add(v); st.push(v); } } return S; };
const fw = sweep(out), bw = sweep(inn); const trapOf = (e) => (!e.access || !e.access.car ? '' : (fw.has(e.a) && fw.has(e.b) ? '' : 'NOREACH ') + (bw.has(e.a) && bw.has(e.b) ? '' : 'NOLEAVE'));
const view = [cx - h, cy - h, cx + h, cy + h]; const c = new Canvas(view, 800 / h, { l: 0, t: 0, r: 0, b: 0 });
c.rectKm(view[0], view[1], 2 * h, 2 * h, { fill: '#f6f2e8' }); c.poly(edgePolygon(), { fill: 'none', stroke: '#111', strokeWidth: 3, strokeDasharray: '10 6' });
const vis = P.filter((e) => c.anyIn(e.pts, 0.02));
const col = (e) => (e.status === 'backdrop' ? '#cfc8b8' : e.status === 'set' ? '#8d6cab' : e.status === 'closed' ? '#777' : e.level < 0 ? '#5b54a8' : e.level > 0 ? '#c0392b' : e.kind === 'lane' ? '#9c9483' : e.oneway ? '#d9822b' : '#2e7d32');
for (const e of vis) if (trapOf(e)) c.line(e.pts, { stroke: '#00c2d1', strokeWidth: 12, strokeLinecap: 'round', opacity: 0.55 });
for (const e of vis) c.line(e.pts, { stroke: col(e), strokeWidth: e.status === 'backdrop' ? 1.5 : e.kind === 'lane' ? 2.5 : 4.5, strokeLinecap: 'round', opacity: 0.85 });
// arrows for one-way pieces, at the middle
const mid = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += dist(p[i], p[i - 1]); let acc = 0; for (let i = 1; i < p.length; i++) { const d = dist(p[i], p[i - 1]); if (acc + d >= L / 2) { const t = d ? (L / 2 - acc) / d : 0; return [[p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), p[i - 1][1] + t * (p[i][1] - p[i - 1][1])], [(p[i][0] - p[i - 1][0]) / (d || 1), (p[i][1] - p[i - 1][1]) / (d || 1)]]; } acc += d; } return [p[0], [1, 0]]; };
for (const e of vis) { if (e.status === 'backdrop') continue; const [m, u] = mid(e.pts); if (!c.inView(m)) continue;
  if (e.oneway) { const s = h * 0.022; const a = [m[0] + u[0] * s, m[1] + u[1] * s], b = [m[0] - u[0] * s - u[1] * s * 0.6, m[1] - u[1] * s + u[0] * s * 0.6], d = [m[0] - u[0] * s + u[1] * s * 0.6, m[1] - u[1] * s - u[0] * s * 0.6]; c.poly([a, b, d], { fill: '#111' }); }
  if (e.km > h * 0.12 || e.src !== "baked pilot" && e.km > h * 0.05) c.label(m, e.id + (e.level ? ' L' + e.level : ''), { size: 13, fill: '#222', gap: 6 }); }
for (let n = 0; n < N.length; n++) { const q = N[n]; if (!c.inView(q)) continue; if (!degU[n]) continue; c.circle(q, deg[n] === 1 ? 7 : 4, { fill: degU[n] === 1 ? '#e0218a' : '#fff', stroke: '#111', strokeWidth: 1.2 }); }
for (const l of F.checks.loose || []) if (c.inView(l.at)) c.circle(l.at, 16, { fill: 'none', stroke: '#e0218a', strokeWidth: 3 });
for (const l of F.checks.crossings || []) if (c.inView(l.at)) c.circle(l.at, 12, { fill: 'none', stroke: '#0057d9', strokeWidth: 3 });
c.textPx(10, 22, `${name}  centre ${cx}, ${cy}  window ${2 * h * 1000} m. green two-way, orange one-way, red raised, violet below, grey lane, pale backdrop. pink ring loose end, blue ring crossing, cyan glow: a car cannot reach or leave it`, { size: 15, weight: 700 });
const sharp = (await import('sharp')).default; const dir = path.join(reportDir, 'look'); fs.mkdirSync(dir, { recursive: true });
await sharp(Buffer.from(c.svg())).resize({ width: 1600 }).png().toFile(path.join(dir, name + '.png'));
if (!process.argv.includes('--quiet')) for (const e of vis.filter((q) => q.status !== 'backdrop' || process.argv.includes('--all')).sort((a, b) => a.id.localeCompare(b.id))) console.log(e.id.padEnd(18), e.d, (e.name || e.realName || '').slice(0, 26).padEnd(26), e.cls.padEnd(11), e.pattern.padEnd(12), 'L' + e.level, e.oneway ? '1w' : '2w', e.status.padEnd(8), (e.km * 1000).toFixed(0).padStart(5) + 'm', 'a' + e.a + '(' + degU[e.a] + ')', N[e.a].join(','), '-> b' + e.b + '(' + degU[e.b] + ')', N[e.b].join(','), e.src === 'baked pilot' ? '' : e.src, trapOf(e));
console.log('wrote', path.join(dir, name + '.png'));
