// P2-186: readers for the frame OSM files made by roads_fetch_osm.mjs (data/frame/derived, local only).
// Real positions are km from India Gate, x east, y north, by the project's own projection (tools/geo/projection.ts,
// the same one the bake uses), so they line up with the baked pilot.
import fs from 'node:fs';
import path from 'node:path';
import { dataRoot, root } from './svg.mjs';

const { geoToWorld, worldToGeo } = await import(path.join(root, 'tools/geo/projection.ts'));
export const derDir = path.join(dataRoot, 'data/frame/derived');
/** [lon, lat] in degrees to real km from India Gate. */
export const toKm = (lon, lat) => { const p = geoToWorld(lat, lon); return [p.x / 1000, -p.z / 1000]; };
export const toLonLat = (p) => { const g = worldToGeo(p[0] * 1000, -p[1] * 1000); return [g.lon, g.lat]; };
const dec = (s) => s.replace(/%([0-9a-fA-F]+)%/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));

/** Every highway, railway and waterway way of the frame: { id, tags, n: [node ids], p: [[x, y] real km] }. */
export function readLines(filter = () => true) {
  const out = [];
  const text = fs.readFileSync(path.join(derDir, 'lines.opl'), 'utf8');
  let i = 0;
  while (i < text.length) {
    let j = text.indexOf('\n', i); if (j < 0) j = text.length;
    const line = text.slice(i, j); i = j + 1;
    if (line[0] !== 'w') continue;
    const tAt = line.indexOf(' T'), nAt = line.indexOf(' N', tAt);
    if (tAt < 0 || nAt < 0) continue;
    const tags = {};
    const ts = line.slice(tAt + 2, nAt);
    if (ts) for (const kv of ts.split(',')) { const e = kv.indexOf('='); tags[dec(kv.slice(0, e))] = dec(kv.slice(e + 1)); }
    if (!filter(tags)) continue;
    const n = [], p = [];
    for (const ref of line.slice(nAt + 2).split(',')) {
      const x = ref.indexOf('x'), y = ref.indexOf('y');
      if (x < 0 || y < 0) continue;
      n.push(ref.slice(1, x)); p.push(toKm(+ref.slice(x + 1, y), +ref.slice(y + 1)));
    }
    if (p.length >= 2) out.push({ id: line.slice(1, line.indexOf(' ')), tags, n, p });
  }
  return out;
}

const ringCentre = (ring) => { let a = 0, cx = 0, cy = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; a += f; cx += (ring[j][0] + ring[i][0]) * f; cy += (ring[j][1] + ring[i][1]) * f; } return Math.abs(a) < 1e-12 ? ring[0] : [cx / (3 * a), cy / (3 * a)]; };
function geomCentre(g) {
  if (g.type === 'Point') return toKm(g.coordinates[0], g.coordinates[1]);
  if (g.type === 'LineString') { const m = g.coordinates[Math.floor(g.coordinates.length / 2)]; return toKm(m[0], m[1]); }
  if (g.type === 'Polygon') return ringCentre(g.coordinates[0].map((c) => toKm(c[0], c[1])));
  if (g.type === 'MultiPolygon') { let best = null, ba = -1; for (const poly of g.coordinates) { const r = poly[0].map((c) => toKm(c[0], c[1])); let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; if (Math.abs(a) > ba) { ba = Math.abs(a); best = r; } } return ringCentre(best); }
  if (g.type === 'MultiLineString') { const m = g.coordinates[0][0]; return toKm(m[0], m[1]); }
  return null;
}
const seq = (file) => fs.readFileSync(path.join(derDir, file), 'utf8').split('\n').filter((l) => l.length > 2).map((l) => JSON.parse(l));

/** Named places of the frame: { id, name, tags, at: [x, y] real km, kind: geometry type }. */
export function readPlaces() {
  const out = [];
  for (const f of seq('places.geojsonseq')) { const t = f.properties || {}; const name = t['name:en'] || t.name; if (!name) continue; const at = geomCentre(f.geometry); if (at) out.push({ id: f.id, name, tags: t, at, kind: f.geometry.type }); }
  return out;
}
/** Areas (water, green, land use, airfield, military): { tags, rings: [[[x, y]...]] } with outer rings only, real km. */
export function readAreas() {
  const out = [];
  for (const f of seq('areas.geojsonseq')) {
    const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) out.push({ tags: f.properties || {}, rings: [poly[0].map((c) => toKm(c[0], c[1]))], holes: poly.slice(1).map((r) => r.map((c) => toKm(c[0], c[1]))) });
  }
  return out;
}

// CLI: node roads_osm.mjs find "<regex>"   lists named places and named ways that match, with real km positions.
if (process.argv[1] && process.argv[1].endsWith('roads_osm.mjs') && process.argv[2] === 'find') {
  const res = process.argv.slice(3).map((s) => new RegExp(s, 'i'));
  const places = readPlaces();
  for (const re of res) {
    console.log('==', re.source);
    const hit = places.filter((p) => re.test(p.name) || re.test(p.tags.name || ''));
    for (const p of hit.slice(0, 14)) { const t = p.tags; console.log(' ', p.id.padEnd(13), p.at.map((v) => v.toFixed(2)).join(',').padEnd(14), p.name.slice(0, 44).padEnd(45), ['tourism', 'historic', 'amenity', 'railway', 'place', 'leisure', 'shop', 'aeroway', 'building', 'station', 'landuse'].filter((k) => t[k]).map((k) => k + '=' + t[k]).join(' ')); }
    if (hit.length > 14) console.log('  ...', hit.length - 14, 'more');
  }
}

// CLI: node roads_osm.mjs ways "<regex>"   lists named highway ways that match: class, km, the box and both ends (real km).
if (process.argv[1] && process.argv[1].endsWith('roads_osm.mjs') && process.argv[2] === 'ways') {
  for (const s of process.argv.slice(3)) {
    const re = new RegExp(s, 'i'); console.log('==', s);
    const by = new Map();
    for (const w of readLines((t) => (t.highway || t.railway) && re.test((t.name || '') + '|' + (t['name:en'] || '') + '|' + (t.ref || '')))) {
      const k = (w.tags.name || w.tags.ref) + ' | ' + (w.tags.highway || 'rail:' + w.tags.railway) + (w.tags.bridge ? ' bridge' : '') + (w.tags.tunnel ? ' tunnel' : '');
      const g = by.get(k) || { km: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, n: 0 }; by.set(k, g); g.n++;
      for (let i = 0; i < w.p.length; i++) { const p = w.p[i]; if (i) g.km += Math.hypot(p[0] - w.p[i - 1][0], p[1] - w.p[i - 1][1]); g.x0 = Math.min(g.x0, p[0]); g.x1 = Math.max(g.x1, p[0]); g.y0 = Math.min(g.y0, p[1]); g.y1 = Math.max(g.y1, p[1]); }
    }
    for (const [k, g] of [...by].sort((a, b) => b[1].km - a[1].km).slice(0, 16)) console.log(' ', k.slice(0, 60).padEnd(61), (g.n + ' ways').padEnd(9), g.km.toFixed(1).padStart(5), 'km  x', g.x0.toFixed(2), 'to', g.x1.toFixed(2), ' y', g.y0.toFixed(2), 'to', g.y1.toFixed(2));
  }
}

// CLI: node roads_osm.mjs box x0,y0,x1,y1 [class regex]   lists road names by class inside a real km box (km inside the box).
if (process.argv[1] && process.argv[1].endsWith('roads_osm.mjs') && process.argv[2] === 'box') {
  for (const spec of process.argv.slice(3)) {
    const [bx, cre] = spec.split(';'); const [x0, y0, x1, y1] = bx.split(',').map(Number); const re = new RegExp(cre || '^(motorway|trunk|primary|secondary)');
    const by = new Map();
    for (const w of readLines((t) => t.highway && re.test(t.highway))) { let km = 0; for (let i = 1; i < w.p.length; i++) { const a = w.p[i - 1], b = w.p[i]; if (a[0] >= x0 && a[0] <= x1 && a[1] >= y0 && a[1] <= y1) km += Math.hypot(b[0] - a[0], b[1] - a[1]); } if (km > 0) { const k = (w.tags.name || w.tags.ref || '(no name)') + ' | ' + w.tags.highway + (w.tags.bridge ? ' bridge' : '') + (w.tags.tunnel ? ' tunnel' : '') + (w.tags.oneway === 'yes' ? ' 1way' : ''); by.set(k, (by.get(k) || 0) + km); } }
    console.log('== box', bx, re.source); console.log('  ' + [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + v.toFixed(1)).join('; '));
  }
}
