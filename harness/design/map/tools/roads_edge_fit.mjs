// P2-186 step 2: checks a man-made stretch of the map edge against the map data before it is fitted (ROAD_RULES.md section 17, point 3, and section 20, point 17).
// For each stretch it measures how far the present line (tools/roads_edge_data.mjs) lies from each real line that could form it, in game space:
// railways and roads of roads/main_network.json, drains of the frame map data, and the outlines of closed land (army land, the airfield) of roads/frame_layers.json.
// It changes nothing. A stretch fits when it lies within 15 m of one real line along its whole length.
// Run: node harness/design/map/tools/roads_edge_fit.mjs "<part of a stretch name>" ["<road name regex>"]
import fs from 'node:fs';
import path from 'node:path';
import { mapDir } from './svg.mjs';
import { EDGE } from './roads_edge_data.mjs';
import { realToGame } from './roads_warp.mjs';
import { readLines } from './roads_osm.mjs';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segDist = (p, a, b) => { const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (dist(a, b) ** 2 || 1e-12))); return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); };
const net = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/main_network.json'), 'utf8'));
const layers = JSON.parse(fs.readFileSync(path.join(mapDir, 'roads/frame_layers.json'), 'utf8'));
const drains = readLines((t) => t.waterway && /^(drain|stream|canal|ditch|river)$/.test(t.waterway)).map((w) => w.p.map((q) => realToGame(q)).filter(Boolean)).filter((p) => p.length > 1);
export function fitStretch(nameRe, roadRe) {
  const st = EDGE.find((q) => nameRe.test(q.name)); if (!st) return null;
  const samples = []; for (let i = 1; i < st.p.length; i++) { const a = st.p[i - 1], b = st.p[i]; const n = Math.max(1, Math.round(dist(a, b) / 0.025)); for (let k = 0; k <= n; k++) samples.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  const cands = { railway: net.rail.map((q) => q.pts), drain: drains, 'closed land outline': layers.closedLand.map((o) => o.p).filter((p) => p && p.length > 2).map((p) => p.concat([p[0]])), 'main road (any)': net.roads.map((r) => r.pts) };
  if (roadRe) cands['road ' + roadRe.source] = net.roads.filter((r) => roadRe.test(r.name || '')).map((r) => r.pts);
  const out = { stretch: st.name, what: st.what, lengthKm: Math.round(st.p.reduce((s, q, i) => (i ? s + dist(q, st.p[i - 1]) : 0), 0) * 100) / 100, against: {} };
  for (const [k, lines] of Object.entries(cands)) { const near = lines.filter((l) => l.some((q) => samples.some((s) => Math.abs(q[0] - s[0]) < 1.5 && Math.abs(q[1] - s[1]) < 1.5))); const ds = samples.map((s) => { let bd = 1e9; for (const l of near) for (let i = 1; i < l.length; i++) bd = Math.min(bd, segDist(s, l[i - 1], l[i])); return bd; });
    out.against[k] = { meanM: Math.round((ds.reduce((a, b) => a + b, 0) / ds.length) * 1000), nearestM: Math.round(Math.min(...ds) * 1000), farthestM: Math.round(Math.max(...ds) * 1000), shareWithin15mPct: Math.round((ds.filter((d) => d <= 0.015).length / ds.length) * 100), shareWithin60mPct: Math.round((ds.filter((d) => d <= 0.06).length / ds.length) * 100) }; }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('roads_edge_fit.mjs')) { const r = fitStretch(new RegExp(process.argv[2] || '.', 'i'), process.argv[3] ? new RegExp(process.argv[3]) : null); console.log(JSON.stringify(r, null, 1)); }
