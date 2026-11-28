// P2-366: where each fixed view of a zone (harness/data/zone_views.json) stands on the signed road map
// (harness/design/map/roads/final_network.json): the nearest walkable piece (level 0, open to walkers, not closed or a
// backdrop), its pattern (walking street, lane, gali ...) and the surface class of the point: on the piece (inside its
// half width), beside it (the footway or shop-front walk, at most `reach` metres past its edge) or off the walkable map.
// A zone study checks its new views with it before they go on the board: every eye view must stand on walkable ground
// and inside box_km. The top view is in the air; its ground point is printed and only box_km counts.
// A mission set zone (reach S) whose box holds only set pieces names them in its record: `walk_status: ["set"]` adds
// that status to the walkable ones for that zone only (ROAD_RULES.md: inside a mission set the paths are set pieces,
// walked in its mission; P2-600 PD-S1). Only 'set' may be added; closed and backdrop never count.
// A zone whose walk is a foot layer of the signed map (final_network.json footLayers: a garden walk, a track; drawn as a
// design line the bake fits to the paths) names it in `walk_layers: ["RL-L5"]`: that layer counts as a walkable piece of
// LAYER_WIDTH_M for that zone only, at its own level (P2-607 RL-04, Lodhi Garden is on foot inside its walls).
// A drive view (camera below DRIVE_EYE_M, 1.4 m in a car: the hero strips, P2-603) stands on walkable or drivable ground:
// a piece open to cars at level 0 counts too (NH-48 is foot false). Eye views at 1.7 m keep the walkable rule.
//
// usage: node tools/plots/zone_ground.mjs --zone <id> [--json]
//   --zone <id>   a zone of harness/data/zone_views.json (PD-01, PD-02, ...)
//   --json        the rows as JSON
//   --help        this text
// Exit 0 when every eye view is on walkable ground and every view is inside box_km, 1 otherwise, 2 on a bad flag
// (a wrong flag prints this text). Pure logic plus two file reads; node built-ins only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadZone, worldToKm, tileOffset } from './zone_views.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const NETWORK_FILE = 'harness/design/map/roads/final_network.json';
/** Metres past a piece's edge that still count as its footway or shop-front walk. */
export const REACH_M = 6;
/** Piece statuses a walker may stand on (ROAD_RULES.md section 21: backdrop and closed are shut at their mouths). */
export const WALK_STATUS = ['open', 'drive'];
/** Statuses a zone record may add with walk_status (a mission set's own paths). */
export const ZONE_EXTRA_STATUS = ['set'];
/** The width (m) a named foot layer counts with (a garden walk or track; footLayers carry no width). */
export const LAYER_WIDTH_M = 3;
/** The foot layers a zone record names in walk_layers as walkable pieces: {id, name, pattern 'foot layer', status open, foot only}. */
export function layerPieces(zone, footLayers) {
  const want = Array.isArray(zone?.walk_layers) ? zone.walk_layers : [];
  return (footLayers || []).filter((l) => want.includes(l?.id) && Array.isArray(l.pts) && l.pts.length > 1).map((l) => ({
    id: l.id, name: l.name || '', pattern: 'foot layer', kind: l.kind, widthM: LAYER_WIDTH_M, level: Number(l.level) || 0, status: 'open',
    access: { car: false, auto: false, scooter: false, foot: true }, pts: l.pts,
  }));
}
/** A view whose camera is below this height (m) is a drive view: drivable pieces count as its ground (P2-603). */
export const DRIVE_EYE_M = 1.5;

export const USAGE = `usage: node tools/plots/zone_ground.mjs --zone <id> [--json]
  --zone <id>   a zone of harness/data/zone_views.json (PD-01, PD-02, ...)
  --json        the rows as JSON
  --help        this text
Prints the surface class of every fixed view of the zone on ${NETWORK_FILE}; exit 1 when an eye view is off
walkable ground or a view is outside box_km.`;

/** The command line: {zone, json} or {exit, text} (0 for --help, 2 for a wrong flag or no zone). */
export function parseCli(argv) {
  const out = { zone: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i]);
    if (a === '--help' || a === '-h') return { exit: 0, text: USAGE };
    if (a === '--json') { out.json = true; continue; }
    if (a === '--zone') { const v = argv[i + 1]; if (v === undefined || String(v).startsWith('--')) return { exit: 2, text: `--zone needs a zone id\n${USAGE}` }; out.zone = String(v); i++; continue; }
    if (a.startsWith('--zone=')) { out.zone = a.slice(7); continue; }
    return { exit: 2, text: `unknown ${a}\n${USAGE}` };
  }
  if (!out.zone) return { exit: 2, text: `no --zone\n${USAGE}` };
  return out;
}

/** Distance in metres from a point to a segment, all in game km. */
export function segDistM(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) * 1000;
}

/** A piece a walker may stand on: ground level, open to walkers, not closed and not a backdrop. */
export const walkable = (pc, statuses = WALK_STATUS) => pc && pc.level === 0 && statuses.includes(pc.status) && !!pc.access?.foot && Array.isArray(pc.pts) && pc.pts.length > 1;
/** A piece a car may stand on: ground level, open or drive, open to cars (a drive view's ground, P2-603). */
export const drivable = (pc, statuses = WALK_STATUS) => pc && pc.level === 0 && statuses.includes(pc.status) && !!pc.access?.car && Array.isArray(pc.pts) && pc.pts.length > 1;

/**
 * The ground under one point (game km): {cls, ok, piece, name, pattern, dM, halfM} with cls 'on <pattern>' (inside the
 * half width), 'beside <pattern>' (footway, at most reach m past the edge) or 'off the walkable map'.
 */
export function groundOf(km, pieces, { reach = REACH_M, statuses = WALK_STATUS, drive = false } = {}) {
  let best = null;
  for (const pc of pieces) {
    if (!walkable(pc, statuses) && !(drive && drivable(pc, statuses))) continue;
    const half = (Number(pc.widthM) || 0) / 2;
    let d = Infinity;
    for (let i = 1; i < pc.pts.length; i++) d = Math.min(d, segDistM(km, pc.pts[i - 1], pc.pts[i]));
    const past = d - half;
    if (!best || past < best.past) best = { pc, d, half, past };
  }
  if (!best) return { cls: 'off the walkable map', ok: false, piece: null, name: null, pattern: null, dM: null, halfM: null };
  const pattern = `${best.pc.pattern || best.pc.kind || 'piece'}${WALK_STATUS.includes(best.pc.status) ? '' : ` (${best.pc.status} piece)`}`;
  const cls = best.past <= 0 ? `on ${pattern}` : best.past <= reach ? `beside ${pattern}` : 'off the walkable map';
  return { cls, ok: best.past <= reach, piece: best.pc.id, name: best.pc.name || best.pc.realName || '', pattern, dM: Math.round(best.d * 10) / 10, halfM: best.half };
}

/** The walkable statuses of a zone record: WALK_STATUS plus the allowed ones of its walk_status (others are ignored). */
export function zoneStatuses(zone) {
  const extra = Array.isArray(zone?.walk_status) ? zone.walk_status.filter((s) => ZONE_EXTRA_STATUS.includes(s)) : [];
  return [...WALK_STATUS, ...extra];
}

/** One row per view of a zone record: {name, top, km, inBox, ground, ok}. An eye view needs walkable ground and box_km. */
export function zoneGround(zone, pieces, { offset, reach = REACH_M } = {}) {
  const b = zone.box_km;
  const statuses = zoneStatuses(zone);
  const near = pieces.filter((pc) => Array.isArray(pc?.pts) && pc.pts.some(([x, y]) => x > b[0] - 0.05 && x < b[1] + 0.05 && y > b[2] - 0.05 && y < b[3] + 0.05));
  return zone.views.map(([name, x, z, heading, h]) => {
    const km = worldToKm(x, z, offset);
    const inBox = km[0] >= b[0] && km[0] <= b[1] && km[1] >= b[2] && km[1] <= b[3];
    const top = heading === -1;
    const drive = !top && h < DRIVE_EYE_M;
    const ground = groundOf(km, near, { reach, statuses, drive });
    return { name, top, drive, heightM: h, km, inBox, ground, ok: inBox && (top || ground.ok) };
  });
}

/** The printed line of one row. */
export function rowLine(r) {
  const g = r.ground;
  const where = g.piece ? `${g.cls}: ${g.piece}${g.name ? ` (${g.name})` : ''}, ${g.dM} m from its centre line, half width ${g.halfM} m` : g.cls;
  return `${r.name.padEnd(26)} km ${r.km.map((v) => v.toFixed(4)).join(', ')}  ${r.top ? `top view at ${r.heightM} m, ground below ` : `${r.drive ? 'drive' : 'eye'} ${r.heightM} m, `}${where}; ${r.inBox ? 'inside box_km' : 'OUTSIDE box_km'}: ${r.ok ? 'ok' : 'BAD'}`;
}

function main(argv) {
  const a = parseCli(argv);
  if (a.exit !== undefined) { console.log(a.text); return a.exit; }
  const z = loadZone(a.zone, ROOT);
  if (!z.ok) { console.log(z.reason); return 1; }
  let net;
  try { net = JSON.parse(fs.readFileSync(path.join(ROOT, NETWORK_FILE), 'utf8')); } catch (e) { console.log(`${NETWORK_FILE}: ${String(e.message || e).split('\n')[0]}`); return 1; }
  const rows = zoneGround(z.zone, [...(net.pieces || []), ...layerPieces(z.zone, net.footLayers)], { offset: tileOffset(ROOT) });
  if (a.json) console.log(JSON.stringify(rows, null, 1));
  else {
    const st = zoneStatuses(z.zone);
    console.log(`zone ${z.id} (${z.zone.area}), box_km ${JSON.stringify(z.zone.box_km)}, ${rows.length} views on ${NETWORK_FILE}${st.length > WALK_STATUS.length ? ` (mission set: ${st.slice(WALK_STATUS.length).join(', ')} pieces count as ground)` : ''}:`);
    for (const r of rows) console.log(`  ${rowLine(r)}`);
    console.log(`${rows.filter((r) => r.ok).length} of ${rows.length} views ok`);
  }
  return rows.every((r) => r.ok) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
