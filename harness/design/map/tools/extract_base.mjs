// Reads the pilot bake inputs (data/pilot_centre/, local only) and writes a small base file
// for the map design drawings: harness/design/map/base/pilot_base.json.
// Coordinates: km from India Gate, x east, y north (the bake uses metres, x east, z south).
// Run: node harness/design/map/tools/extract_base.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const src = path.join(fs.existsSync(path.join(root, 'data/pilot_centre')) ? root : path.resolve(root, '../..'), 'data/pilot_centre');
const r3 = (v) => Math.round(v * 1000) / 1000;
const P = (p) => [r3(p.x / 1000), r3(-p.z / 1000)];

// Douglas-Peucker in km.
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bd = tol;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L;
      if (d > bd) { bd = d; best = i; }
    }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const g = JSON.parse(fs.readFileSync(path.join(src, 'graph_repaired.json'), 'utf8'));
const el = JSON.parse(fs.readFileSync(path.join(src, 'elevation.json'), 'utf8'));
const dem = JSON.parse(fs.readFileSync(path.join(src, 'gedtm30_window.json'), 'utf8'));

const MAJOR = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const MINOR = new Set(['residential', 'living_street', 'pedestrian', 'unclassified']);
const roads = [];
const minor = [];
for (const e of g.edges) {
  const cls = e.road?.cls;
  const pts = e.pts.map(P);
  const br = (e.pieces || []).some((p) => p.bridge);
  const tn = (e.pieces || []).some((p) => p.tunnel);
  const noCar = e.access?.motor_vehicle === 'no';
  if (MAJOR.has(cls)) roads.push({ n: e.name || '', c: cls, b: br ? 1 : 0, t: tn ? 1 : 0, x: noCar ? 1 : 0, w: e.road.width, p: simplify(pts, 0.004) });
  else if (MINOR.has(cls)) minor.push({ n: e.name || '', c: cls, t: tn ? 1 : 0, w: e.road.width, p: simplify(pts, 0.006) });
  else if (cls === 'service' && tn) minor.push({ n: e.name || '', c: 'service', t: 1, w: e.road.width, p: simplify(pts, 0.006) });
}

const rail = g.features.rail.map((r) => ({ k: r.kind, n: r.name || '', p: simplify(r.pts.map(P), 0.006) }));
const stations = g.features.stations.map((s) => ({ k: s.kind, n: s.name, at: P(s) }));
const water = g.features.water.map((w) => ({ k: w.kind, n: w.name || '', rings: w.rings.map((ring) => simplify(ring.map(P), 0.008)) }));
const waterLines = g.features.waterLines.map((w) => ({ k: w.kind, n: w.name || '', p: simplify(w.pts.map(P), 0.006) }));
const open = g.features.open.filter((o) => /park|garden|forest|wood|grass/.test(o.kind)).map((o) => ({ k: o.kind, n: o.name || '', rings: o.rings.map((ring) => simplify(ring.map(P), 0.012)) })).filter((o) => o.rings[0] && o.rings[0].length > 3);
const structures = el.structures.map((s) => ({ id: s.id, k: s.kind, n: s.name || '', len: Math.round(s.structureM), deck: Math.round(s.deckM), cut: Math.round(s.cutM), tun: Math.round(s.tunnelM), up: s.maxAboveM, down: s.maxBelowM, at: P(s), crosses: s.crosses || [] }));
const viaducts = el.viaducts.map((v) => ({ n: v.name, len: Math.round(v.lenM), up: v.maxAboveM, ends: v.ends.map((q) => ({ at: P(q), k: q.kind })) }));
const footBridges = el.footBridges.map((f) => ({ len: Math.round(f.lenM), up: f.maxAboveM, at: f.crossings?.[0] ? P(f.crossings[0]) : null })).filter((f) => f.at);

// DEM window: lat/lon grid to km from India Gate, kept as rows (north first).
const IG = [28.612894, 77.229446];
const KY = 110.86, KX = 111.32 * Math.cos((28.63 * Math.PI) / 180);
const demOut = {
  w: dem.width, h: dem.height,
  x0: r3((dem.west - IG[1]) * KX), y0: r3((dem.north - IG[0]) * KY),
  dx: r3(dem.dLon * KX * 1000) / 1000, dy: r3(dem.dLat * KY * 1000) / 1000,
  v: dem.values.map((v) => (v > 1e6 ? null : Math.round(v * 10) / 10)),
};

// Road heights by name: range of solved heights along strips is in elevation.json strips (h = road, g = ground).
let hmin = 1e9, hmax = -1e9;
for (const j of el.junctions) { if (j.h < hmin) hmin = j.h; if (j.h > hmax) hmax = j.h; }

const out = {
  _doc: 'Base geometry of the baked pilot centre for the map design drawings. km from India Gate, x east, y north. Made by tools/extract_base.mjs from data/pilot_centre (graph_repaired.json, elevation.json, gedtm30_window.json). Heights are metres above the geoid.',
  outline: g.outline.map(P), roads, minor, rail, stations, water, waterLines, open, structures, viaducts, footBridges, dem: demOut,
  junctionHeights: { min: hmin, max: hmax },
};
fs.mkdirSync(path.join(here, '../base'), { recursive: true });
const file = path.join(here, '../base/pilot_base.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log('wrote', file, (fs.statSync(file).size / 1024).toFixed(0) + ' KB', { roads: roads.length, minor: minor.length, rail: rail.length, water: water.length, open: open.length, structures: structures.length });
