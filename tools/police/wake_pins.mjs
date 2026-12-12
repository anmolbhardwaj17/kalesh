// Wake pins of the busted and wasted outcomes (P2-1170, R-249): every station and hospital of game/data/wanted.json
// snapped onto a lane of the city bake (game/world/tiles_city/index.json: the pilot, rim and frame tiles) and held
// inside the pilot outline (harness/data/districts/pilot_centre.geojson), where the layout warp keeps real positions.
// The hand-picked latitude and longitude stays as the source; snap() writes x, z (centre block metres: world minus the
// block offset), y (world metres of the lane point), h (compass radians along the lane: 0 north, east +PI/2) and snap
// {lane, cls, modes, movedM} on each row. The lane: the nearest at grade (layer 0) within SNAP_M whose modes take foot
// traffic and that is a strip lane (kind lane, never a junction path); else the nearest strip lane of any mode.
// check() reads the same tiles and answers, per pin, the lane under it (within half its width of the centre line) and
// whether it lies inside the pilot outline. Run `node tools/police/wake_pins.mjs` to snap again after a rebake.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { geoToWorld, worldToGeo } = await import('../geo/projection.ts');

export const SNAP_M = 150;
export const WANTED = 'game/data/wanted.json';
export const CITY_INDEX = 'game/world/tiles_city/index.json';
export const PILOT = 'harness/data/districts/pilot_centre.geojson';

/** Ray cast point in polygon; ring of [x, y]. */
export function inside(ring, x, y) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The nearest point of a polyline [[x, y, z]] to (x, z): {d, x, y, z, h}. */
export function nearestOn(pts, x, z) {
  let best = { d: Infinity, x: 0, y: 0, z: 0, h: 0 };
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay, az] = pts[i];
    const [bx, by, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, y: ay + (by - ay) * t, z: pz, h: Math.atan2(dx, -dz) };
  }
  return best;
}

/** The lanes of the city tiles round world (x, z) (the tile and its 8 neighbours): [{id, cls, kind, modes, widthM, layer, pts}]. */
export function lanesNear(root, index, x, z) {
  const byId = new Map(index.tiles.map((t) => [t.id, t]));
  const size = Number(index.size) || 250;
  const tx = Math.floor(x / size);
  const tz = Math.floor(z / size);
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const t = byId.get(`${tx + dx}_${tz + dz}`);
      if (!t) continue;
      const b = fs.readFileSync(path.join(root, 'game/world', t.file));
      const n = b.readUInt32LE(8);
      const h = JSON.parse(b.subarray(12, 12 + n).toString('ascii'));
      const base = 12 + n;
      if (!h.lanes || !Array.isArray(h.lanes.list)) continue;
      const o = h.origin;
      for (const l of h.lanes.list) {
        const pts = [];
        for (let i = 0; i < l.count; i++) {
          const at = base + h.lanes.pts + (l.start + i) * 12;
          pts.push([b.readFloatLE(at) + o[0], b.readFloatLE(at + 4) + o[1], b.readFloatLE(at + 8) + o[2]]);
        }
        out.push({ id: l.id, cls: l.cls, kind: l.kind, modes: l.modes || [], widthM: Number(l.widthM) || 3, layer: l.layer, tile: t.id, pts });
      }
    }
  }
  return out;
}

/** The lane a wake pin goes to near world (x, z), by the rule in the header; null when none within SNAP_M. */
export function pickLane(lanes, x, z) {
  let foot = null;
  let any = null;
  for (const l of lanes) {
    if (l.layer !== 0 || l.kind !== 'lane' || l.pts.length < 2) continue;
    const p = nearestOn(l.pts, x, z);
    if (p.d > SNAP_M) continue;
    const c = { lane: l, p };
    if (l.modes.includes('foot') && (!foot || p.d < foot.p.d)) foot = c;
    if (!any || p.d < any.p.d) any = c;
  }
  return foot || any;
}

export function readInputs(root = ROOT) {
  const wanted = JSON.parse(fs.readFileSync(path.join(root, WANTED), 'utf8'));
  const pilot = JSON.parse(fs.readFileSync(path.join(root, PILOT), 'utf8'));
  const indexPath = path.join(root, CITY_INDEX);
  const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : null;
  return { wanted, ring: pilot.features[0].geometry.coordinates[0], index };
}

const r2 = (v) => Math.round(v * 100) / 100;

/** Snaps every row in place; returns the rows' reports. */
export function snap(wanted, index, ring, root = ROOT) {
  const off = index.offset;
  const out = [];
  for (const kind of ['stations', 'hospitals']) {
    for (const row of wanted[kind]) {
      const p = geoToWorld(row.lat, row.lon);
      const wx = p.x + off[0];
      const wz = p.z + off[1];
      const c = pickLane(lanesNear(root, index, wx, wz), wx, wz);
      if (!c) {
        out.push({ id: row.id, kind, error: `no lane within ${SNAP_M} m of ${r2(wx)}, ${r2(wz)}` });
        continue;
      }
      row.x = r2(c.p.x - off[0]);
      row.z = r2(c.p.z - off[1]);
      row.y = r2(c.p.y);
      row.h = Math.round(c.p.h * 1000) / 1000;
      row.snap = { lane: c.lane.id, cls: c.lane.cls, modes: c.lane.modes.join('/'), movedM: r2(c.p.d) };
      const g = worldToGeo(row.x, row.z);
      out.push({ id: row.id, kind, ...row.snap, inside: inside(ring, g.lon, g.lat) });
    }
  }
  return out;
}

/** Per pin: {id, kind, x, z (world), lane, cls, offM (from the lane centre line), halfW, onLane, inside}. */
export function check(wanted, index, ring, root = ROOT) {
  const off = index.offset;
  const out = [];
  for (const kind of ['stations', 'hospitals']) {
    for (const row of wanted[kind]) {
      const has = typeof row.x === 'number' && typeof row.z === 'number';
      const wx = (has ? row.x : geoToWorld(row.lat, row.lon).x) + off[0];
      const wz = (has ? row.z : geoToWorld(row.lat, row.lon).z) + off[1];
      let best = null;
      for (const l of lanesNear(root, index, wx, wz)) {
        if (l.pts.length < 2) continue;
        const p = nearestOn(l.pts, wx, wz);
        if (!best || p.d - l.widthM / 2 < best.p.d - best.lane.widthM / 2) best = { lane: l, p };
      }
      const g = worldToGeo(wx - off[0], wz - off[1]);
      out.push({
        id: row.id, kind, snapped: has, x: r2(wx), z: r2(wz), lane: best ? best.lane.id : '', cls: best ? best.lane.cls : '',
        modes: best ? best.lane.modes.join('/') : '', offM: best ? r2(best.p.d) : null, halfW: best ? best.lane.widthM / 2 : null,
        onLane: !!best && best.p.d <= best.lane.widthM / 2, inside: inside(ring, g.lon, g.lat),
      });
    }
  }
  return out;
}

/** The file's own layout: one top key per line, a list of rows one row per line. */
export function render(d) {
  const keys = Object.keys(d);
  const lines = keys.map((k, i) => {
    const v = d[k];
    const end = i < keys.length - 1 ? ',' : '';
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') {
      return `  ${JSON.stringify(k)}: [\n${v.map((r) => '    ' + JSON.stringify(r)).join(',\n')}\n  ]${end}`;
    }
    if (v && typeof v === 'object' && !Array.isArray(v) && k === 'crimes') {
      const ks = Object.keys(v);
      return `  ${JSON.stringify(k)}: {\n${ks.map((c) => `    ${JSON.stringify(c)}: ${JSON.stringify(v[c])}`).join(',\n')}\n  }${end}`;
    }
    return `  ${JSON.stringify(k)}: ${JSON.stringify(v)}${end}`;
  });
  return `{\n${lines.join('\n')}\n}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { wanted, ring, index } = readInputs();
  if (!index) {
    console.error(`no ${CITY_INDEX}: bake the city tiles first (npm run rimtiles)`);
    process.exit(1);
  }
  const rows = snap(wanted, index, ring);
  for (const r of rows) console.log(JSON.stringify(r));
  const bad = rows.filter((r) => r.error || !r.inside);
  fs.writeFileSync(path.join(ROOT, WANTED), render(wanted));
  if (bad.length) {
    console.error(`${bad.length} pins not snapped inside the pilot outline: move their lat and lon`);
    process.exit(1);
  }
}
