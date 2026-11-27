// P2-365: the reader of harness/data/zone_views.json, one record per zone for the zone scripts
// (harness/verify/scripts/zone_views.js, zone_life.js, zone_people.js: the driver hands them the checked record as
// window.__zoneViews(id)) and the placement report (tools/plots/zone_report.mjs). Pure checks plus one file read.
// Refused with a message: a zone not in the file, a record with no area, a bad box_km, a view that is not
// [name, x, z, heading, height] or stands outside box_km, a ring with no group or no length, a row view that is not a
// view of the zone. World metres to game km: km x = (x - 621.6) / 1000, km y = -(z - 467.2) / 1000 (the tile offset).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ZONE_VIEWS_FILE = 'harness/data/zone_views.json';
/** The tile index offset of the bake (game/world/tiles/index.json "offset"), used when the index cannot be read. */
export const OFFSET = [621.6, 467.2];

/** The tile offset from the index of the bake, else OFFSET. */
export function tileOffset(root = ROOT) {
  try {
    const o = JSON.parse(fs.readFileSync(path.join(root, 'game', 'world', 'tiles', 'index.json'), 'utf8')).offset;
    if (Array.isArray(o) && o.length === 2 && o.every(Number.isFinite)) return o;
  } catch { /* no bake here: the default offset */ }
  return OFFSET;
}

/** World metres [x, z] to game km [x, y]. */
export function worldToKm(x, z, offset = OFFSET) {
  return [Math.round((x - offset[0]) * 1e3) / 1e6, Math.round(-(z - offset[1]) * 1e3) / 1e6];
}

/** Game km [x, y] to world metres [x, z]. */
export function kmToWorld(kx, ky, offset = OFFSET) {
  return [Math.round((kx * 1000 + offset[0]) * 1000) / 1000, Math.round((-(ky * 1000) + offset[1]) * 1000) / 1000];
}

const num = (v) => typeof v === 'number' && Number.isFinite(v);

/** The problems of one zone record (empty: good). */
export function zoneProblems(id, z, { offset = OFFSET } = {}) {
  const bad = [];
  if (!z || typeof z !== 'object' || Array.isArray(z)) return [`zone ${id}: the record is not an object`];
  if (typeof z.area !== 'string' || !z.area) bad.push(`zone ${id}: no area (the area id of its blueprint)`);
  const b = z.box_km;
  const boxOk = Array.isArray(b) && b.length === 4 && b.every(num) && b[0] < b[1] && b[2] < b[3];
  if (!boxOk) bad.push(`zone ${id}: box_km must be [x0, x1, y0, y1] in game km with x0 < x1 and y0 < y1 (got ${JSON.stringify(b)})`);
  const names = new Set();
  if (!Array.isArray(z.views) || !z.views.length) bad.push(`zone ${id}: no views`);
  for (const v of z.views || []) {
    if (!Array.isArray(v) || v.length !== 5 || typeof v[0] !== 'string' || !v.slice(1).every(num)) { bad.push(`zone ${id}: a view must be [name, x, z, heading, height_m] (got ${JSON.stringify(v)})`); continue; }
    const [name, x, zz, heading, h] = v;
    if (names.has(name)) bad.push(`zone ${id}: view ${name} is listed twice`);
    names.add(name);
    if (!(heading === -1 || (heading >= 0 && heading < 360))) bad.push(`zone ${id}: view ${name} heading ${heading}: a compass bearing 0 to 360, or -1 for a top view`);
    if (!(h > 0)) bad.push(`zone ${id}: view ${name} camera height ${h} m: must be above 0`);
    if (boxOk) {
      const [kx, ky] = worldToKm(x, zz, offset);
      if (kx < b[0] || kx > b[1] || ky < b[2] || ky > b[3]) bad.push(`zone ${id}: view ${name} at world ${x}, ${zz} (km ${kx}, ${ky}) is outside box_km ${JSON.stringify(b)}`);
    }
  }
  for (const [ring, r] of Object.entries(z.rings || {})) {
    if (ring.startsWith('_')) continue;
    if (!r || typeof r.group !== 'string' || !r.group) bad.push(`zone ${id}: ring ${ring} has no blueprint group`);
    if (!r || !num(r.m) || r.m <= 0) bad.push(`zone ${id}: ring ${ring} has no length: m must be the metres its counts are per 100 m of (got ${JSON.stringify(r && r.m)})`);
  }
  // P2-370: a paved street's ground check (zone_views.js counts asphalt samples within half_m of the line)
  if (z.ground !== undefined) {
    const g = z.ground;
    const lineOk = g && Array.isArray(g.line) && g.line.length >= 2 && g.line.every((p) => Array.isArray(p) && p.length === 2 && p.every(num));
    if (!lineOk) bad.push(`zone ${id}: ground.line must be at least two [world x, z] points (got ${JSON.stringify(g && g.line)})`);
    if (!g || !num(g.half_m) || g.half_m <= 0) bad.push(`zone ${id}: ground.half_m must be the metres either side of ground.line the paving reaches (got ${JSON.stringify(g && g.half_m)})`);
    if (!g || !Array.isArray(g.asphalt) || !g.asphalt.length || !g.asphalt.every((m) => typeof m === 'string')) bad.push(`zone ${id}: ground.asphalt must list the tile materials that are asphalt`);
  }
  // P2-600: a mission set zone may count its own set pieces as ground (tools/plots/zone_ground.mjs walk_status)
  if (z.walk_status !== undefined && (!Array.isArray(z.walk_status) || !z.walk_status.every((s) => s === 'set'))) bad.push(`zone ${id}: walk_status may only list "set" (a mission set's own paths; got ${JSON.stringify(z.walk_status)})`);
  if (z.places !== undefined && (!Array.isArray(z.places) || !z.places.every((p) => typeof p === 'string'))) bad.push(`zone ${id}: places must be a list of area ids`);
  const rows = z.rows || {};
  const known = (list, where) => { for (const n of list) if (!names.has(n)) bad.push(`zone ${id}: ${where} names ${n}, not a view of the zone`); };
  if (rows.row9) {
    known(rows.row9.views || [], 'rows.row9.views');
    for (const n of rows.row9.whole_cycle || []) if (!(rows.row9.views || []).includes(n)) bad.push(`zone ${id}: rows.row9.whole_cycle names ${n}, not one of rows.row9.views`);
  }
  if (rows.row10) known(Object.keys(rows.row10.views || {}), 'rows.row10.views');
  return bad;
}

/** One zone of the parsed file, checked: {ok: true, id, zone} or {ok: false, reason}. */
export function readZone(data, id, opts = {}) {
  if (!id) return { ok: false, reason: `no zone id given (zones in ${ZONE_VIEWS_FILE}: ${zoneIds(data).join(', ') || 'none'})` };
  if (!data || typeof data !== 'object') return { ok: false, reason: `${ZONE_VIEWS_FILE} could not be read` };
  const z = data[id];
  if (!z || String(id).startsWith('_')) return { ok: false, reason: `zone ${id} is not in ${ZONE_VIEWS_FILE} (zones: ${zoneIds(data).join(', ') || 'none'})` };
  const bad = zoneProblems(id, z, opts);
  if (bad.length) return { ok: false, reason: bad.join('; ') };
  return { ok: true, id, zone: z };
}

/** The zone ids of the parsed file. */
export function zoneIds(data) {
  return Object.keys(data || {}).filter((k) => !k.startsWith('_'));
}

/** Reads the file under `root` and one zone of it: as readZone. */
export function loadZone(id, root = ROOT) {
  let data;
  try { data = JSON.parse(fs.readFileSync(path.join(root, ZONE_VIEWS_FILE), 'utf8')); } catch (e) { return { ok: false, reason: `${ZONE_VIEWS_FILE}: ${String(e.message || e).split('\n')[0]}` }; }
  return readZone(data, id, { offset: tileOffset(root) });
}

/** The view prefix of a zone's shot names: PD-01 -> pd01_. */
export function viewPrefix(id) {
  return `${String(id).toLowerCase().replace(/[^a-z0-9]/g, '')}_`;
}
