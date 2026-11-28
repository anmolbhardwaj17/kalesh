// High-voltage lines and telecom towers from the map data (P2-658). Run: node tools/infra/power.mjs [--dry].
// Reads the OSM frame extract (data/frame/osm/frame.osm.pbf, the main checkout's from a worktree, as the frame planting
// does) through osmium: power=line ways of 132 kV and over (their vertices are the towers) and the communication masts
// and towers (man_made=mast|tower with tower:type=communication, man_made=communications_tower). Every point goes
// through the layout warp into world metres (harness/design/map/roads/warp.json, geoToWorld, the frame offset), then
// stands on the composite city's tiles (game/world/tiles_city/index.json): a tower whose foot or any leg falls on
// anything but bare ground or lawn (a road, a footway, a building, water, a deck overhead), or whose leg square comes
// within 2 m of a road, footway, deck or building (P2-665, power.ts KEEP_OFF), slides along its line up to 45 m, else it is left out and the span runs on to the next tower. A communication point on a building roof becomes a
// rooftop pole; a share of the mid-rise roofs by building set carries one too (tools/infra/power.ts ROOF_SHARE).
// Writes game/data/power_telecom.json (committed, small; the kinds table, towers, spans, telecom towers, rooftop
// poles, beacon sites; the composite hash it stood on) and harness/reports/map/power/summary.json (the counts by
// district and the support check). The output is a pure function of its inputs: the run prints its sha256.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { geoToWorld } from '../geo/projection.ts';
import { loadWarp } from '../bake/frame/warp.ts';
import { ZoneField } from '../bake/areas/zonemap.ts';
import { bodies, corners, hull } from '../beacons/beacons.ts';
import { BEACON_MIN_M, KEEP_OFF, PYLON_CLEAR_M, PYLONS, ROOF_POLE_H, TELECOM, feet, hash01, inside, kindForKv, lowPoint, pickBeacons, roofPole, squareGrid, telecomKind, thinLine, voltageKv, yawAt } from './power.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORLD = path.join(ROOT, 'game', 'world');
const OUT = path.join(ROOT, 'game', 'data', 'power_telecom.json');
const REP = path.join(ROOT, 'harness', 'reports', 'map', 'power');
const SIZE = 250;
/** Towers of one line closer than this are one (m). */
const THIN_M = 60;
/** A tower slides along its line this far to find bare ground (m), in these steps. */
const SLIDE_M = 45;
const SLIDE_STEP = 5;
/** A span longer than this (two towers left out in a row) is not hung (m). */
const SPAN_MAX_M = 900;
/** Towers closer than this are one tower shared by the lines (m). */
const MERGE_M = 28;
/** The ground a tower foot may stand on. */
const SOFT = new Set(['ground', 'lawn', 'bed']);
/** A rooftop pole stands within this of its body's top (m). */
const TOP_BAND = 0.8;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const dry = process.argv.includes('--dry');

function osmFeatures() {
  const dataRoot = fs.existsSync(path.join(ROOT, 'data', 'frame', 'osm', 'frame.osm.pbf')) ? ROOT : path.resolve(ROOT, '..', '..');
  const pbf = path.join(dataRoot, 'data', 'frame', 'osm', 'frame.osm.pbf');
  const der = path.join(ROOT, 'data', 'frame', 'derived');
  const seq = path.join(der, 'power.geojsonseq');
  if (!fs.existsSync(pbf)) throw new Error(`power: no ${pbf}`);
  if (!fs.existsSync(seq) || fs.statSync(seq).mtimeMs < fs.statSync(pbf).mtimeMs) {
    fs.mkdirSync(der, { recursive: true });
    const tmp = path.join(der, 'power.osm.pbf');
    try {
      execFileSync('osmium', ['tags-filter', pbf, 'w/power=line', 'nw/man_made=mast,tower,communications_tower', '--overwrite', '-o', tmp], { stdio: ['ignore', 'pipe', 'inherit'] });
      execFileSync('osmium', ['export', tmp, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', seq], { stdio: ['ignore', 'pipe', 'inherit'] });
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  return fs.readFileSync(seq, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

// ---- the tiles: what lies under a point
const city = readJson(path.join(WORLD, 'tiles_city', 'index.json'));
const frameIndex = readJson(path.join(WORLD, 'tiles_frame', 'index.json'));
const OFF = frameIndex.offset ?? [0, 0];
const rows = new Map(city.tiles.map((t) => [`${t.x}_${t.z}`, t]));
const SHELL_SETS = new Set(['frame', 'framerim']);
const shellAt = (x, z) => SHELL_SETS.has(rows.get(`${Math.floor(x / SIZE)}_${Math.floor(z / SIZE)}`)?.set);

const tileCache = new Map();
function tileTris(id) {
  if (tileCache.has(id)) return tileCache.get(id);
  const row = rows.get(id);
  let out = null;
  if (row) {
    const buf = fs.readFileSync(path.join(WORLD, row.file));
    const hl = buf.readUInt32LE(8);
    const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
    const base = 12 + hl;
    const [ox, oy, oz] = head.origin;
    const cells = new Map();
    const meshes = [];
    for (const m of head.meshes) {
      const pos = new Float32Array(buf.buffer.slice(buf.byteOffset + base + m.pos, buf.byteOffset + base + m.pos + m.vertices * 12));
      const idx = new Uint32Array(buf.buffer.slice(buf.byteOffset + base + m.idx, buf.byteOffset + base + m.idx + m.indices * 4));
      meshes.push({ material: m.material, pos, idx });
      for (let q = 0; q + 2 < idx.length; q += 3) {
        const a = idx[q] * 3; const b = idx[q + 1] * 3; const c = idx[q + 2] * 3;
        const t = [pos[a] + ox, pos[a + 1] + oy, pos[a + 2] + oz, pos[b] + ox, pos[b + 1] + oy, pos[b + 2] + oz, pos[c] + ox, pos[c + 1] + oy, pos[c + 2] + oz, m.material];
        const i0 = Math.floor(Math.min(t[0], t[3], t[6]) / 4); const i1 = Math.floor(Math.max(t[0], t[3], t[6]) / 4);
        const j0 = Math.floor(Math.min(t[2], t[5], t[8]) / 4); const j1 = Math.floor(Math.max(t[2], t[5], t[8]) / 4);
        if ((i1 - i0 + 1) * (j1 - j0 + 1) > 6000) continue;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const k = i * 100003 + j;
          const l = cells.get(k);
          if (l) l.push(t); else cells.set(k, [t]);
        }
      }
    }
    out = { cells, meshes, origin: head.origin, overhang: row.overhangM ?? 0 };
  }
  tileCache.set(id, out);
  if (tileCache.size > 60) tileCache.delete(tileCache.keys().next().value);
  return out;
}
/** Every surface under (x, z): [{y, mat}], from its tile and the neighbours that hang over (null off the map). */
function under(x, z) {
  const tx = Math.floor(x / SIZE); const tz = Math.floor(z / SIZE);
  const own = tileTris(`${tx}_${tz}`);
  if (!own) return null;
  const hits = [];
  const ids = [`${tx}_${tz}`];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dx || dz) {
    const r = rows.get(`${tx + dx}_${tz + dz}`);
    if (r && (r.overhangM ?? 0) > 0) ids.push(`${tx + dx}_${tz + dz}`);
  }
  for (const id of ids) {
    const t = tileTris(id);
    if (!t) continue;
    for (const tri of t.cells.get(Math.floor(x / 4) * 100003 + Math.floor(z / 4)) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz, mat] = tri;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      hits.push({ y: ay + u * (by - ay) + v * (cy - ay), mat });
    }
  }
  return hits;
}
/** The bare ground height at (x, z), or null when anything but bare ground or lawn is there. */
function soft(x, z) {
  const h = under(x, z);
  if (!h || !h.length) return null;
  let y = -Infinity;
  for (const s of h) {
    if (!SOFT.has(s.mat)) return null;
    y = Math.max(y, s.y);
  }
  return y;
}
/** A lattice of spread `base` at (x, z): its foot height (the lowest leg ground) and the ground under each leg. */
function stand(x, z, yaw, base) {
  const ys = [];
  for (const [fx, fz] of [[x, z], ...feet(x, z, yaw, base), ...feet(x, z, yaw, base * 0.5)]) {
    const y = soft(fx, fz);
    if (y === null) return null;
    ys.push(y);
  }
  const lo = Math.min(...ys);
  // a slope over 3 m across the foot: a lattice is not set there
  if (Math.max(...ys) - lo > 3) return null;
  // (P2-665) the whole leg square on bare ground, and nothing to keep off (a road, a footway, a deck) within
  // PYLON_CLEAR_M of it or over it
  for (const [gx, gz] of squareGrid(x, z, yaw, base / 2, 1.5)) if (soft(gx, gz) === null) return null;
  for (const [gx, gz] of squareGrid(x, z, yaw, base / 2 + PYLON_CLEAR_M, 1)) if ((under(gx, gz) ?? []).some((s) => KEEP_OFF.has(s.mat))) return null;
  return { y: lo, legs: ys.slice(1, 5) };
}

// ---- the warp
const warp = loadWarp(readJson(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'warp.json')));
const toWorld = (lon, lat) => {
  const p = geoToWorld(lat, lon);
  const g = warp.realToGame([p.x / 1000, -p.z / 1000]);
  return g ? [g[0] * 1000 + OFF[0], -g[1] * 1000 + OFF[1]] : null;
};
const field = new ZoneField(readJson(path.join(ROOT, 'harness', 'data', 'areas', 'zone_map.json')));
const zoneOf = (x, z) => field.zoneAt(x - OFF[0], z - OFF[1]);
const districtOf = (x, z) => zoneOf(x, z)?.district ?? 'none';

const feats = osmFeatures();
const t0 = Date.now();
const counts = { byDistrict: {}, hvTowers: 0, lineKm: 0, spans: 0, groundTelecom: 0, rooftop: 0, rooftopOsm: 0, dropped: { towerOffMap: 0, towerNoGround: 0, towerSlid: 0, spanTooLong: 0, telecomOffMap: 0, telecomNoGround: 0 }, byKind: {} };
const bump = (d, k, n = 1) => { const row = counts.byDistrict[d] ?? (counts.byDistrict[d] = { hvTowers: 0, lineKm: 0, groundTelecom: 0, rooftop: 0 }); row[k] = Math.round((row[k] + n) * 1000) / 1000; };

// ---- HV lines: the towers of each line, deduplicated where two lines share one
const towers = [];
const towerAt = new Map();
const spans = [];
const spanKeys = new Set();
const lines = feats.filter((f) => f.properties?.power === 'line' && f.geometry?.type === 'LineString')
  .map((f) => ({ kind: kindForKv(voltageKv(f.properties.voltage)), coords: f.geometry.coordinates }))
  .filter((l) => l.kind)
  .sort((a, b) => (PYLONS[b.kind].kv - PYLONS[a.kind].kv) || (a.coords[0][0] - b.coords[0][0]) || (a.coords[0][1] - b.coords[0][1]));
for (const line of lines) {
  const K = PYLONS[line.kind];
  // the warped vertices, split where the warp leaves the frame
  const parts = [[]];
  for (const c of line.coords) {
    const w = toWorld(c[0], c[1]);
    if (w) parts[parts.length - 1].push(w);
    else if (parts[parts.length - 1].length) parts.push([]);
  }
  for (const raw of parts) {
    if (raw.length < 2) continue;
    const pts = thinLine(raw, THIN_M);
    let prev = -1;
    let prevAt = null;
    for (let i = 0; i < pts.length; i++) {
      const yaw = yawAt(pts, i);
      const key = `${Math.round(pts[i][0] / 3)},${Math.round(pts[i][1] / 3)}`;
      let ti = towerAt.get(key);
      if (ti === undefined) {
        // the line direction for the slide
        const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        if (!rows.has(`${Math.floor(pts[i][0] / SIZE)}_${Math.floor(pts[i][1] / SIZE)}`)) { counts.dropped.towerOffMap++; ti = -1; }
        else {
          let st = null;
          let at = null;
          for (let s = 0; s <= SLIDE_M && !st; s += SLIDE_STEP) for (const sg of s ? [1, -1] : [1]) {
            const p = [pts[i][0] + dir[0] * s * sg, pts[i][1] + dir[1] * s * sg];
            const r = stand(p[0], p[1], yaw, K.base);
            if (r) { st = r; at = p; if (s) counts.dropped.towerSlid++; break; }
          }
          // a tower of another line (or of this one) within MERGE_M: the two lines share it (two lattices that
          // close would stand in each other's arms)
          const near = st ? towers.findIndex((t) => Math.hypot(t.x - at[0], t.z - at[1]) < MERGE_M) : -1;
          if (!st) { counts.dropped.towerNoGround++; ti = -1; }
          else if (near >= 0) { ti = near; counts.dropped.towerShared = (counts.dropped.towerShared ?? 0) + 1; }
          else {
            ti = towers.length;
            towers.push({ kind: line.kind, x: at[0], y: st.y, z: at[1], yaw, legs: st.legs });
          }
        }
        towerAt.set(key, ti);
      }
      if (ti >= 0) {
        if (prev >= 0 && prev !== ti) {
          const a = towers[prev]; const b = towers[ti];
          const L = Math.hypot(b.x - a.x, b.z - a.z);
          const sk = prev < ti ? `${prev}-${ti}` : `${ti}-${prev}`;
          if (L > SPAN_MAX_M) counts.dropped.spanTooLong++;
          else if (!spanKeys.has(sk) && a.kind === b.kind) { spanKeys.add(sk); spans.push([prev, ti]); }
        }
        prev = ti;
        prevAt = towers[ti];
      }
    }
    void prevAt;
  }
}
// the clearance: the lowest conductor of each span over everything under it, every 8 m. A span that clears less
// than CLEAR_M at its own sag is strung tighter (the sag share down to SAG_MIN); one that still does not clear is not
// hung (it would run through a building or a rise of the ground the warp brought closer).
const CLEAR_M = 5;
const SAG_MIN = 0.012;
function clearance(a, b, sag) {
  const K = PYLONS[a.kind];
  const L = Math.hypot(b.x - a.x, b.z - a.z);
  const yl = K.arms[0][0] - K.string;
  let low = Infinity;
  const n = Math.max(2, Math.ceil(L / 8));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const y = a.y + yl + (b.y - a.y) * t - 4 * sag * L * t * (1 - t);
    const g = under(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    if (g && g.length) low = Math.min(low, y - Math.max(...g.map((s) => s.y)));
  }
  return low;
}
let minClear = Infinity;
const hung = [];
for (const [ia, ib] of spans) {
  const a = towers[ia]; const b = towers[ib]; const K = PYLONS[a.kind];
  let sag = K.sag;
  let c = clearance(a, b, sag);
  if (c < CLEAR_M) { sag = SAG_MIN; c = clearance(a, b, sag); if (c >= CLEAR_M) counts.dropped.spanTight = (counts.dropped.spanTight ?? 0) + 1; }
  if (c < CLEAR_M) { counts.dropped.spanNoClearance = (counts.dropped.spanNoClearance ?? 0) + 1; continue; }
  minClear = Math.min(minClear, c);
  hung.push([ia, ib, r3(sag)]);
  const L = Math.hypot(b.x - a.x, b.z - a.z);
  const d = districtOf((a.x + b.x) / 2, (a.z + b.z) / 2);
  bump(d, 'lineKm', L / 1000);
  counts.lineKm += L / 1000;
}
spans.length = 0;
spans.push(...hung);
void lowPoint;
counts.spans = spans.length;
for (const t of towers) { bump(districtOf(t.x, t.z), 'hvTowers'); counts.byKind[t.kind] = (counts.byKind[t.kind] ?? 0) + 1; }
counts.hvTowers = towers.length;

// ---- telecom: the OSM communication points, ground lattice or rooftop pole
const telecom = [];
const roof = [];
/** The roof under (x, z): its height when a building's top is there (the highest building surface), else null. */
function roofAt(x, z) {
  const h = under(x, z);
  if (!h) return null;
  let y = null;
  for (const s of h) if (s.mat === 'building' && (y === null || s.y > y)) y = s.y;
  return y;
}
const isComm = (t) => t.man_made === 'communications_tower' || ((t.man_made === 'mast' || t.man_made === 'tower') && /communication/.test(t['tower:type'] ?? ''));
const telPts = feats.filter((f) => f.geometry?.type === 'Point' && isComm(f.properties ?? {}))
  .map((f) => ({ c: f.geometry.coordinates, h: Number.parseFloat(f.properties.height ?? '') }))
  .sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1]);
for (const p of telPts) {
  const w = toWorld(p.c[0], p.c[1]);
  if (!w || !rows.has(`${Math.floor(w[0] / SIZE)}_${Math.floor(w[1] / SIZE)}`)) { counts.dropped.telecomOffMap++; continue; }
  const yaw = hash01(w[0], w[1], 3) * Math.PI * 2;
  const ry = roofAt(w[0], w[1]);
  if (ry !== null) {
    if (!shellAt(w[0], w[1])) { counts.dropped.telecomOnKitRoof = (counts.dropped.telecomOnKitRoof ?? 0) + 1; continue; }
    roof.push({ x: w[0], y: ry, z: w[1], yaw, osm: true });
    counts.rooftopOsm++;
    continue;
  }
  const kind = telecomKind(p.h, hash01(w[0], w[1], 9));
  let placed = null;
  for (let r = 0; r <= 30 && !placed; r += 6) for (let k = 0; k < (r ? 8 : 1); k++) {
    const q = [w[0] + Math.cos(k * Math.PI / 4) * r, w[1] + Math.sin(k * Math.PI / 4) * r];
    const st = stand(q[0], q[1], yaw, TELECOM[kind].base);
    if (st) { placed = { kind, x: q[0], y: st.y, z: q[1], yaw, legs: st.legs }; break; }
  }
  if (!placed) { counts.dropped.telecomNoGround++; continue; }
  // two OSM points on one tower: one
  if (telecom.some((t) => Math.hypot(t.x - placed.x, t.z - placed.z) < 30) || towers.some((t) => Math.hypot(t.x - placed.x, t.z - placed.z) < 30)) continue;
  telecom.push(placed);
}
// ---- rooftop poles on a share of the mid-rise roofs (every building body of the city)
// only where the drawn buildings are the baked shells (the frame sets): in the pilot and its rim the area kits build
// the buildings again (game/world/systems/buildings.gd) and a shell's roof is not the drawn roof
for (const row of city.tiles) {
  if (!SHELL_SETS.has(row.set)) continue;
  const buf = fs.readFileSync(path.join(WORLD, row.file));
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const [ox, oy, oz] = head.origin;
  for (const m of head.meshes) {
    if (m.material !== 'building') continue;
    const pos = new Float32Array(buf.buffer.slice(buf.byteOffset + base + m.pos, buf.byteOffset + base + m.pos + m.vertices * 12));
    const idx = new Uint32Array(buf.buffer.slice(buf.byteOffset + base + m.idx, buf.byteOffset + base + m.idx + m.indices * 4));
    for (const body of bodies(pos, idx)) {
      if (body.top.length < 3) continue;
      const hl2 = hull(body.top.map((q) => [q[0] + ox, q[1] + oz]));
      if (hl2.length < 3) continue;
      const cs = corners(hl2);
      let cx = 0; let cz = 0;
      for (const q of cs) { cx += q[0]; cz += q[1]; }
      cx /= cs.length; cz /= cs.length;
      const set = zoneOf(cx, cz)?.set ?? '';
      if (!roofPole(set, body.hi - body.lo, [cx, cz])) continue;
      // the pole stands a third of the way from the middle to a corner, on the roof
      const k = Math.floor(hash01(cx, cz, 5) * cs.length);
      const px = cx + (cs[k][0] - cx) * 0.35; const pz = cz + (cs[k][1] - cz) * 0.35;
      if (!inside(hl2, [px, pz])) continue;
      if (roof.some((r) => Math.hypot(r.x - px, r.z - pz) < 20)) continue;
      // on the roof itself: the highest building surface there is this body's top (not a parapet, not a neighbour)
      const ry = roofAt(px, pz);
      if (ry === null || Math.abs(ry - (body.hi + oy)) > TOP_BAND) continue;
      roof.push({ x: px, y: ry, z: pz, yaw: hash01(cx, cz, 7) * Math.PI * 2, osm: false });
    }
  }
}
roof.sort((a, b) => a.z - b.z || a.x - b.x);
for (const t of telecom) bump(districtOf(t.x, t.z), 'groundTelecom');
for (const r of roof) bump(districtOf(r.x, r.z), 'rooftop');
counts.groundTelecom = telecom.length;
counts.rooftop = roof.length;

// ---- the support check: every leg on its ground (the lattice foot is the lowest leg: the others sink at most 3 m),
// every rooftop pole on the roof surface under it
const support = { towersChecked: 0, legFloatMaxM: 0, legSinkMaxM: 0, towersFloating: 0, telecomChecked: 0, roofChecked: 0, roofFloating: 0, roofOffMaxM: 0 };
for (const t of [...towers, ...telecom]) {
  const K = PYLONS[t.kind] ?? TELECOM[t.kind];
  if (PYLONS[t.kind]) support.towersChecked++; else support.telecomChecked++;
  for (const [fx, fz] of feet(t.x, t.z, t.yaw, K.base)) {
    const g = soft(fx, fz);
    if (g === null) { support.towersFloating++; continue; }
    support.legFloatMaxM = Math.max(support.legFloatMaxM, t.y - g);
    support.legSinkMaxM = Math.max(support.legSinkMaxM, g - t.y);
    if (t.y - g > 0.05) support.towersFloating++;
  }
}
for (const r of roof) {
  support.roofChecked++;
  const y = roofAt(r.x, r.z);
  const off = y === null ? Infinity : Math.abs(y - r.y);
  if (off > 0.05) support.roofFloating++;
  else support.roofOffMaxM = Math.max(support.roofOffMaxM, off);
}

// ---- beacons: pylon and mast tops of BEACON_MIN_M or more, the owner's limit with the buildings' sites
const taken = (readJson(path.join(ROOT, 'game', 'data', 'beacons.json')).sites ?? []).map((s) => s.c);
const cand = [
  ...towers.map((t) => ({ c: [t.x, t.z], top: PYLONS[t.kind].h, at: [t.x, t.y + PYLONS[t.kind].h + 0.35, t.z], kind: 'pylon' })),
  ...telecom.map((t) => ({ c: [t.x, t.z], top: TELECOM[t.kind].h, at: [t.x, t.y + TELECOM[t.kind].h + 0.6, t.z], kind: 'mast' })),
];
const beacons = pickBeacons(cand, taken).map((i) => cand[i]).sort((a, b) => a.c[1] - b.c[1] || a.c[0] - b.c[0])
  .map((b) => ({ kind: b.kind, c: [r2(b.c[0]), r2(b.c[1])], mode: hash01(b.c[0], b.c[1], 11) < 0.5 ? 'steady' : 'blink', phase: r2(hash01(b.c[0], b.c[1], 13)), lamps: [b.at.map(r2)] }));
counts.beaconCandidates = cand.filter((c) => c.top >= BEACON_MIN_M).length;
counts.beacons = beacons.length;
counts.lineKm = Math.round(counts.lineKm * 100) / 100;

const data = {
  _doc: 'High-voltage lines and telecom towers (P2-658, node tools/infra/power.mjs; do not edit by hand). From the OSM frame extract through the layout warp onto the composite city (compositeHash). pylons and telecomKinds: the kinds (tools/infra/power.ts), read by game/world/infra/power_lines.gd. towers [kind, x, y, z, yaw]: world metres, y the foot (the lowest leg ground), yaw turns local +Z along the line (arms on local X). spans [a, b, sag]: tower indices and the sag share (of the span, at mid span under the chord), conductors hung from the insulator ends. telecom [kind, x, y, z, yaw]: ground lattice towers. roof [x, y, z, yaw]: rooftop poles on the roof. beacons: lamp sites in the form of game/data/beacons.json, added to game/render/beacons.gd.',
  version: 1,
  compositeHash: city.compositeHash,
  pylons: PYLONS,
  telecomKinds: TELECOM,
  roofPoleH: ROOF_POLE_H,
  counts,
  towers: towers.map((t) => [t.kind, r2(t.x), r2(t.y), r2(t.z), r3(t.yaw)]),
  spans,
  telecom: telecom.map((t) => [t.kind, r2(t.x), r2(t.y), r2(t.z), r3(t.yaw)]),
  roof: roof.map((r) => [r2(r.x), r2(r.y), r2(r.z), r3(r.yaw)]),
  beacons,
};
const text = JSON.stringify(data) + '\n';
const hash = crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
const summary = { compositeHash: city.compositeHash, outHash: hash, bytes: text.length, seconds: Math.round((Date.now() - t0) / 100) / 10, counts, support, minClearanceM: r2(minClear) };
fs.mkdirSync(REP, { recursive: true });
fs.writeFileSync(path.join(REP, 'summary.json'), JSON.stringify(summary, null, 1));
if (!dry) fs.writeFileSync(OUT, text);
console.log(`power: ${counts.hvTowers} HV towers (${JSON.stringify(counts.byKind)}), ${counts.spans} spans, ${counts.lineKm} line km, ${counts.groundTelecom} ground telecom towers, ${counts.rooftop} rooftop poles (${counts.rooftopOsm} from OSM), ${counts.beacons} beacon sites of ${counts.beaconCandidates} over ${BEACON_MIN_M} m`);
console.log(`power: dropped ${JSON.stringify(counts.dropped)}; lowest conductor clearance ${r2(minClear)} m`);
console.log(`power: by district ${JSON.stringify(counts.byDistrict)}`);
console.log(`power: support ${JSON.stringify(support)}`);
console.log(`power: ${dry ? '(dry) ' : ''}${path.relative(ROOT, OUT)} sha256 ${hash} (${text.length} bytes) in ${summary.seconds} s`);
if (support.towersFloating || support.roofFloating) { console.error('power: support check failed'); process.exit(1); }
