#!/usr/bin/env node
// P2-210: the map design as checked data. One export command rebuilds harness/data/map/ from harness/design/map, so the
// data never drifts from the design (map audit M2, M11, M12, M13; system audit S14).
//
//   node harness/bin/mapdata.mjs export   rebuild harness/data/map/*.json (no hand edits; a second run writes the same bytes)
//   node harness/bin/mapdata.mjs check    rebuild in memory, compare with the files on disk (drift), run the schema checks
//   node harness/bin/mapdata.mjs counts   print the counts
//
// Sources (all under harness/design/map unless noted): block_sheet.json (the 82 blocks), MAP_DESIGN.md "Build order by
// act" (first act of each block), STAGE2_DISTRICTS.md "Schedule types", tools/design_geo.mjs (tiers, districts, hydrology,
// corridor beats, landmarks, sightlines), roads/districts/<ID>.json (zones and blend belts), roads/edge.json (the map
// edge), and harness/data/milestones.json (the missions that play in each block, the checked list).
//
// Output (harness/data/map/): blocks.json (read by zones.mjs first), districts.json, district_zones.json, hydro.json,
// beats.json, landmarks.json, schedules.json, manifest.json (counts and the sha256 of every source).
// Coordinates: design km, x east, y north, origin India Gate; `m` is the same point in world metres, [x, -y] (north is -Z).
// A tile id "tx_tz" is the 250 m tile floor(x / 250), floor(z / 250) with z = -y (the block sheet's own frame).
//
// Checks (check, and npm test through mapdata.test.mjs):
//   fail: a block without a purpose, an anchor, a schedule type, interiors or a use; a walkable block or strip whose schedule is
//         not one of the 15 types; a tile claimed by two blocks; a tile outside the edge of roads/edge.json; a first act
//         missing; a zone, belt, flood point, beat, landmark or sightline of the wrong shape; counts off the signed design.
//   listed (M11, M12, never a failure): two market blocks with the same trade, prop and activity; a district with fewer
//         than three uses.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(HERE, '..', '..');
const MAP = (...p) => path.join(ROOT, 'harness', 'design', 'map', ...p);
export const OUT_DIR = path.join(ROOT, 'harness', 'data', 'map');

/** The signed counts (MAP_DESIGN.md, STAGE1_OVERVIEW.md "Where water collects"). A change of the design changes these on purpose. */
export const EXPECT = { blocks: 82, districts: 12, schedules: 15, floodPoints: 9, dangerMarks: 1, sightlines: 10, slots: 4, acts: 5 };
export const SLOTS = ['dawn', 'day', 'evening', 'lateNight'];
export const TIER_WORD = { A: 'walkable', S: 'set', H: 'strip' };
/** The schedule key of a block row to the type row of STAGE2_DISTRICTS.md "Schedule types". `set` is not a type: a mission set runs on its mission. */
export const SCHEDULE_KEYS = {
  retail: 'Retail market', wholesale: 'Wholesale', food: 'Food lanes', office: 'Offices', transit: 'Transit', lutyens: 'Lutyens', nightlife: 'Nightlife',
  resi: 'Residential lanes', river: 'Riverside', heritage: 'Heritage', hospital: 'Hospital', basti: 'Basti', forest: 'Forest', highway: 'Highway', hotel: 'Hotel strip',
};
const MARKET_SCHEDULES = new Set(['retail', 'wholesale', 'food']);
const TILE = 250;

const readText = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const readJson = (...p) => JSON.parse(readText(...p));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const tileOf = (xKm, yKm) => `${Math.floor((xKm * 1000) / TILE)}_${Math.floor((-yKm * 1000) / TILE)}`;
const metres = (xKm, yKm) => [Math.round(xKm * 1000 * 100) / 100, Math.round(-yKm * 1000 * 100) / 100 || 0];
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());
const round = (n) => Math.round(n * 1000) / 1000;

/** Even-odd point in polygon (design km). */
export function inPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The four corners of a tile id, in design km [x east, y north]. */
export function tileCorners(id) {
  const [tx, tz] = id.split('_').map(Number);
  const x0 = (tx * TILE) / 1000, x1 = ((tx + 1) * TILE) / 1000, y0 = (-(tz + 1) * TILE) / 1000, y1 = (-tz * TILE) / 1000;
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
}
export const tileCentre = (id) => { const c = tileCorners(id); return [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2]; };

// ---- the text sources ----------------------------------------------------------------------------------------------

/** MAP_DESIGN.md "Build order by act": block id to the first act that needs it (walkable blocks and sets and strips alike). */
export function parseActs(md) {
  const start = md.indexOf('## Build order by act');
  if (start < 0) throw new Error('MAP_DESIGN.md has no "Build order by act" section');
  const body = md.slice(start, md.indexOf('\n0. **', start) > 0 ? md.indexOf('\n0. **', start) : undefined);
  const out = new Map();
  for (const line of body.split('\n')) {
    const c = cells(line);
    const m = /^\| Act (\d) \|/.exec(line);
    if (!m || c.length < 3) continue;
    for (const col of [c[1], c[2]]) {
      for (const id of col.split(',').map((s) => s.trim()).filter((s) => /^[A-Z]{2}-[A-Z]?\d+$/.test(s))) {
        if (out.has(id)) throw new Error(`block ${id} is listed in two acts of the build order`);
        out.set(id, Number(m[1]));
      }
    }
  }
  return out;
}

const camel = (s) => s.toLowerCase().replace(/ (\w)/g, (_, c) => c.toUpperCase());
/** STAGE2_DISTRICTS.md "Schedule types": the 15 type rows with their four slots, and the two extra states. */
export function parseSchedules(md) {
  const start = md.indexOf('## Schedule types');
  const end = md.indexOf('## Interiors', start);
  if (start < 0 || end < 0) throw new Error('STAGE2_DISTRICTS.md has no "Schedule types" section');
  const body = md.slice(start, end);
  const byName = new Map();
  for (const line of body.split('\n')) {
    const c = cells(line);
    if (!line.startsWith('|') || c.length !== 5 || c[0] === 'Type' || /^-+$/.test(c[0])) continue;
    byName.set(c[0], { dawn: c[1], day: c[2], evening: c[3], lateNight: c[4] });
  }
  const types = Object.entries(SCHEDULE_KEYS).map(([id, name]) => {
    const slots = byName.get(name);
    if (!slots) throw new Error(`schedule type "${name}" (key ${id}) is not a row of STAGE2_DISTRICTS.md "Schedule types"`);
    return { id, name, slots };
  });
  const extra = /Two extra states sit on the same data: \*\*election night\*\* \(([^)]*)\) and \*\*monsoon\*\* \(([^)]*)\)\. (One day of the week matters: [^\n]*)/.exec(body);
  if (!extra) throw new Error('STAGE2_DISTRICTS.md "Schedule types" no longer names election night and monsoon');
  return {
    types,
    unmapped: [...byName.keys()].filter((n) => !Object.values(SCHEDULE_KEYS).includes(n)),
    states: [
      { id: 'electionNight', name: 'Election night', act: 5, text: extra[1] },
      { id: 'monsoon', name: 'Monsoon', text: extra[2] },
    ],
    weekday: extra[3],
  };
}

// ---- the build ------------------------------------------------------------------------------------------------------

const SOURCES = [
  'harness/design/map/block_sheet.json', 'harness/design/map/MAP_DESIGN.md', 'harness/design/map/STAGE2_DISTRICTS.md', 'harness/design/map/tools/design_geo.mjs',
  'harness/design/map/tools/roads_edge_data.mjs', 'harness/design/map/roads/edge.json', 'harness/data/milestones.json',
];

/** Builds every output in memory: { files: { name: value }, sources: { path: sha } }. */
export async function build() {
  const geo = await import(pathToFileURL(MAP('tools', 'design_geo.mjs')).href);
  const sheet = readJson('harness', 'design', 'map', 'block_sheet.json');
  const acts = parseActs(readText('harness', 'design', 'map', 'MAP_DESIGN.md'));
  const sched = parseSchedules(readText('harness', 'design', 'map', 'STAGE2_DISTRICTS.md'));
  const milestones = readJson('harness', 'data', 'milestones.json').milestones;
  const missionsOf = new Map();
  for (const m of milestones) for (const b of m.blocks || []) { if (!missionsOf.has(b)) missionsOf.set(b, []); missionsOf.get(b).push(m.id); }

  // the tile of every point feature, and its block (null in the drive-through and backdrop ground)
  const blockOfTile = new Map();
  for (const b of sheet.blocks) for (const t of b.tiles) if (!blockOfTile.has(t)) blockOfTile.set(t, b.id);
  const place = (xKm, yKm) => { const tile = tileOf(xKm, yKm); return { at: [xKm, yKm], m: metres(xKm, yKm), tile, block: blockOfTile.get(tile) ?? null }; };

  const floods = geo.HYDRO.filter((h) => h[3] === 'flood').map(([name, x, y, kind, note]) => ({ name, kind, ...place(x, y), note }));
  const danger = geo.HYDRO.filter((h) => h[3] === 'danger').map(([name, x, y, kind, note]) => ({ name, kind, ...place(x, y), note }));
  const otherWater = geo.HYDRO.filter((h) => h[3] !== 'flood' && h[3] !== 'danger').map(([name, x, y, kind, note]) => ({ name, kind, ...place(x, y), note }));
  const floodsIn = new Map();
  for (const f of floods) if (f.block) { if (!floodsIn.has(f.block)) floodsIn.set(f.block, []); floodsIn.get(f.block).push(f.name); }

  const blocks = sheet.blocks.map((b) => {
    const uses = String(b.uses ?? '');
    const activity = uses.replace(/^(?:(?:M\d\d)(?: [a-z]+)?(?: \([^)]*\))?(?:, )?)+\.?\s*/, '').replace(/^No mission\.\s*/, '').trim();
    return {
      id: b.id, district: b.district, name: b.name, nameKind: b.nameKind, tier: TIER_WORD[b.reach] ?? null, reach: b.reach, tiles: [...b.tiles],
      type: b.type, purpose: b.purpose, anchor: b.anchor, schedule: b.schedule, interiors: b.interiors, uses, activity,
      missions: missionsOf.get(b.id) ?? [], firstAct: acts.get(b.id) ?? null, floodPoints: floodsIn.get(b.id) ?? [], state: b.state,
    };
  });

  const districts = geo.DISTRICTS.map((d) => {
    const mine = blocks.filter((b) => b.district === d.id);
    const uses = [...new Set(mine.flatMap((b) => b.missions))].sort();
    return {
      id: d.id, name: d.name, act: d.act, label: d.label, purpose: d.purpose, day: d.day, night: d.night,
      blocks: mine.map((b) => b.id), walkable: mine.filter((b) => b.tier === 'walkable').length, uses,
    };
  });

  const zones = {};
  for (const d of geo.DISTRICTS) {
    const f = readJson('harness', 'design', 'map', 'roads', 'districts', `${d.id}.json`);
    zones[d.id] = {
      zones: (f.zones || []).map((z) => ({ id: z.id, block: z.block ?? null, name: z.name, type: z.type, rings: z.rings })),
      belts: (f.belts || []).map((b) => ({ a: b.a, b: b.b, widthM: b.widthM, why: b.why, sharedM: b.sharedM ?? null, line: b.line })),
    };
  }

  const beats = geo.BEATS.map(([road, x, y, what]) => ({ road, ...place(x, y), what }));
  const landmarkRows = geo.LANDMARKS.map(([name, x, y, kind, compass]) => ({ name, kind, compass: compass === 1, ...place(x, y) }));
  const sightlines = geo.SIGHTLINES.map(([from, to, name]) => ({ name, from, to, fromM: metres(...from), toM: metres(...to), lengthKm: round(Math.hypot(to[0] - from[0], to[1] - from[1])) }));
  const edge = readJson('harness', 'design', 'map', 'roads', 'edge.json').polygon;

  const blockCount = (id) => blocks.filter((b) => b.schedule === id).length;
  const files = {
    'blocks.json': {
      _doc: 'P2-210. The 82 blocks of the final map, exported by `node harness/bin/mapdata.mjs export` from harness/design/map/block_sheet.json, MAP_DESIGN.md "Build order by act" (firstAct) and harness/data/milestones.json (missions, the checked list). Never edit by hand. tier: walkable (reach A), set (S, closed in free roam, opens in its mission), strip (H, a drive-through hero strip). tiles: 250 m tile ids tx_tz, tx = floor(x/250), tz = floor(z/250), x east and z south from India Gate. activity: the part of `uses` after the mission list. floodPoints: the monsoon flood points inside the block. state: blockout until the zone is judged final (harness/data/zones.json holds the judged state).',
      blocks,
    },
    'districts.json': {
      _doc: 'P2-210. The 12 districts (tools/design_geo.mjs DISTRICTS) and the tier table. act: when its dense blocks open. uses: the missions that play in its blocks (milestones.json), the count the M12 check lists below three.',
      tiers: Object.fromEntries(Object.entries(geo.TIER).map(([k, v]) => [TIER_WORD[k] ?? k, { reach: k, name: v.name, text: v.text }])),
      districts,
    },
    'district_zones.json': {
      _doc: 'P2-210. The building zones and the blend belts of each district (roads/districts/<ID>.json). A zone with a block is that block\'s outline in design km [x east, y north]; the others (Z-...) are the ground between blocks. A belt is the line where two zones blend over widthM.',
      districts: zones,
    },
    'hydro.json': {
      _doc: 'P2-210. Hydrology of the design (tools/design_geo.mjs HYDRO). flood: the monsoon waterlogging points (nine), danger: the Loha Pul danger mark (the tenth place of STAGE1_OVERVIEW.md "Where water collects"). at is design km [x east, y north], m is world metres [x, -y] (north is -Z), block is the block whose tiles hold it, or null in the drive-through ground.',
      flood: floods, danger, water: otherWater,
    },
    'beats.json': {
      _doc: 'P2-210. The corridor beats of the drive-through roads (tools/design_geo.mjs BEATS): what the player sees at that point of a class B road.',
      beats,
    },
    'landmarks.json': {
      _doc: 'P2-210. The landmarks of the design (kind hero, sig, sky, dark; compass = kept visible for wayfinding, STAGE1_OVERVIEW.md) and the ten designed sightlines. at/from/to are design km, m world metres.',
      landmarks: landmarkRows, compass: landmarkRows.filter((l) => l.compass).map((l) => l.name), sightlines,
    },
    'schedules.json': {
      _doc: 'P2-210. The 15 schedule types of STAGE2_DISTRICTS.md with their four slots (dawn, day, evening, late night), the two extra states and the weekday rule. Every walkable block and strip carries one type id as `schedule`; a set carries `set` (it runs on its mission). blocks: how many blocks use the type.',
      slots: SLOTS, types: sched.types.map((t) => ({ ...t, blocks: blockCount(t.id) })), setKey: 'set', sets: blockCount('set'), states: sched.states, weekday: sched.weekday,
    },
  };
  const counts = {
    blocks: blocks.length, districts: districts.length, floodPoints: floods.length, dangerMarks: danger.length, beats: beats.length, landmarks: landmarkRows.length,
    compassLandmarks: landmarkRows.filter((l) => l.compass).length, sightlines: sightlines.length, scheduleTypes: sched.types.length, slots: SLOTS.length,
    zones: Object.values(zones).reduce((n, z) => n + z.zones.length, 0), belts: Object.values(zones).reduce((n, z) => n + z.belts.length, 0),
    tiles: blocks.reduce((n, b) => n + b.tiles.length, 0),
  };
  const sources = Object.fromEntries([...SOURCES, ...geo.DISTRICTS.map((d) => `harness/design/map/roads/districts/${d.id}.json`)].map((p) => [p, sha(readText(p))]));
  files['manifest.json'] = {
    _doc: 'P2-210. What the export read (sha256 of every source) and the counts. `node harness/bin/mapdata.mjs check` rebuilds everything and fails when a file here differs from the design.',
    counts, sources,
  };
  return { files, edge, counts };
}

// ---- JSON writer: objects one key per line, arrays of numbers or arrays inline (rings stay one line per ring) ---------

export function stringify(v, depth = 0) {
  const pad = '  '.repeat(depth + 1), end = '  '.repeat(depth);
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (v.every((x) => x === null || typeof x !== 'object' || (Array.isArray(x) && x.every((y) => y === null || typeof y !== 'object' || (Array.isArray(y) && y.every((n) => typeof n !== 'object')))))) {
      return v.every((x) => typeof x !== 'object' || x === null) ? JSON.stringify(v) : `[\n${v.map((x) => pad + JSON.stringify(x)).join(',\n')}\n${end}]`;
    }
    return `[\n${v.map((x) => pad + stringify(x, depth + 1)).join(',\n')}\n${end}]`;
  }
  const keys = Object.keys(v);
  if (!keys.length) return '{}';
  return `{\n${keys.map((k) => `${pad}${JSON.stringify(k)}: ${stringify(v[k], depth + 1)}`).join(',\n')}\n${end}}`;
}

export async function exportAll(outDir = OUT_DIR) {
  const { files, counts } = await build();
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), `${stringify(value)}\n`);
  return counts;
}

// ---- the checks -----------------------------------------------------------------------------------------------------

const isStr = (s) => typeof s === 'string' && s.trim().length > 0;
const isPt = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n));
const TILE_RE = /^-?\d+_-?\d+$/;

/**
 * Schema and design checks on the data shape of `files` (the output of build(), or the files read back from disk).
 * edge: the polygon of roads/edge.json (design km). Returns { errors: [...], listed: [...] }; errors fail, listed only prints.
 */
export function validate(files, edge, expect = EXPECT) {
  const errors = [], listed = [];
  const err = (s) => errors.push(s);
  const { blocks = [] } = files['blocks.json'] || {};
  const { districts = [], tiers = {} } = files['districts.json'] || {};
  const zonesBy = files['district_zones.json']?.districts || {};
  const hydro = files['hydro.json'] || {};
  const sched = files['schedules.json'] || {};
  const lm = files['landmarks.json'] || {};

  // blocks (M2)
  if (blocks.length !== expect.blocks) err(`blocks: ${blocks.length}, ${expect.blocks} expected`);
  const ids = new Set(), districtIds = new Set(districts.map((d) => d.id)), typeIds = new Set((sched.types || []).map((t) => t.id));
  const claimed = new Map();
  for (const b of blocks) {
    const at = `block ${b.id ?? '(no id)'}`;
    if (!/^[A-Z]{2}-([SH])?\d+$/.test(b.id || '')) err(`${at}: bad id`);
    if (ids.has(b.id)) err(`${at}: listed twice`);
    ids.add(b.id);
    if (!districtIds.has(b.district) || !String(b.id).startsWith(`${b.district}-`)) err(`${at}: district ${b.district} does not match`);
    if (!isStr(b.name)) err(`${at}: no name`);
    if (!['real', 'invented'].includes(b.nameKind)) err(`${at}: nameKind ${b.nameKind}`);
    if (!tiers[b.tier]) err(`${at}: tier ${b.tier} is not in the tier table`);
    for (const f of ['type', 'purpose', 'anchor', 'schedule', 'interiors', 'uses']) if (!isStr(b[f])) err(`${at}: no ${f}`);
    if (b.tier === 'set' ? b.schedule !== 'set' : !typeIds.has(b.schedule)) err(`${at}: schedule "${b.schedule}" is not ${b.tier === 'set' ? 'set' : 'one of the 15 types'}`);
    if (!Number.isInteger(b.firstAct) || b.firstAct < 1 || b.firstAct > expect.acts) err(`${at}: no first act (${b.firstAct})`);
    if (!Array.isArray(b.missions) || !b.missions.every((m) => /^M\d\d$/.test(m))) err(`${at}: missions must be a list of M ids`);
    if (b.state !== 'blockout' && b.state !== 'final') err(`${at}: state ${b.state}`);
    if (!Array.isArray(b.tiles) || !b.tiles.length) { err(`${at}: no tiles`); continue; }
    for (const t of b.tiles) {
      if (!TILE_RE.test(t)) { err(`${at}: tile id ${t} is not tx_tz`); continue; }
      if (claimed.has(t) && claimed.get(t) !== b.id) err(`tile ${t} is claimed by ${claimed.get(t)} and ${b.id}`);
      else if (claimed.get(t) === b.id) err(`${at}: tile ${t} listed twice`);
      claimed.set(t, b.id);
      if (edge && !tileCorners(t).every((c) => inPolygon(c, edge))) err(`${at}: tile ${t} is not inside the map edge`);
    }
  }
  if (new Set(blocks.map((b) => b.district)).size !== expect.districts) err(`blocks cover ${new Set(blocks.map((b) => b.district)).size} districts, ${expect.districts} expected`);

  // districts
  if (districts.length !== expect.districts) err(`districts: ${districts.length}, ${expect.districts} expected`);
  for (const d of districts) {
    if (!isStr(d.name) || !isStr(d.purpose) || !isPt(d.label) || !Number.isInteger(d.act) || d.act < 1 || d.act > expect.acts) err(`district ${d.id}: name, purpose, label or act missing`);
    const mine = blocks.filter((b) => b.district === d.id).map((b) => b.id);
    if (JSON.stringify(mine) !== JSON.stringify(d.blocks)) err(`district ${d.id}: its block list differs from the blocks`);
    if (!zonesBy[d.id]) err(`district ${d.id}: no zones`);
    // M12: a district with fewer than three uses
    if ((d.uses || []).length < 3) listed.push(`M12 ${d.id} ${d.name}: ${(d.uses || []).length} use(s) (${(d.uses || []).join(', ') || 'none'}), three or more wanted`);
  }

  // zones and belts
  for (const [did, z] of Object.entries(zonesBy)) {
    const zid = new Set();
    if (!z.zones?.length) err(`district ${did}: zones list is empty`);
    for (const r of z.zones || []) {
      if (!isStr(r.id) || zid.has(r.id)) err(`district ${did}: zone ${r.id} has no unique id`);
      zid.add(r.id);
      if (r.block !== null && !ids.has(r.block)) err(`zone ${r.id}: block ${r.block} is not a block`);
      if (!isStr(r.type) || typeof r.name !== 'string' || (r.block && !isStr(r.name))) err(`zone ${r.id}: no type (or a block zone without a name)`);
      if (!Array.isArray(r.rings) || !r.rings.length || !r.rings.every((ring) => Array.isArray(ring) && ring.length >= 3 && ring.every(isPt))) err(`zone ${r.id}: rings must be closed lines of [x, y] points`);
    }
    for (const b of z.belts || []) {
      if (!isStr(b.a) || !isStr(b.b) || typeof b.widthM !== 'number' || b.widthM < 0 || !isStr(b.why) || !Array.isArray(b.line) || b.line.length < 2 || !b.line.every(isPt)) err(`district ${did}: belt ${b.a}-${b.b} has the wrong shape`);
    }
  }
  for (const b of blocks.filter((x) => x.tier === 'walkable')) if (!zonesBy[b.district]?.zones?.some((z) => z.block === b.id)) err(`block ${b.id}: no zone outline in roads/districts/${b.district}.json`);

  // hydrology
  const water = (p, what) => {
    if (!isStr(p.name) || !isPt(p.at) || !isPt(p.m) || !TILE_RE.test(p.tile || '') || !isStr(p.note)) err(`${what} ${p.name}: wrong shape`);
    else if (p.m[0] !== Math.round(p.at[0] * 1e5) / 100 && Math.abs(p.m[0] - p.at[0] * 1000) > 0.01) err(`${what} ${p.name}: m does not match at`);
    else if (Math.abs(p.m[1] + p.at[1] * 1000) > 0.01) err(`${what} ${p.name}: m[1] must be -y (north is -Z)`);
  };
  if ((hydro.flood || []).length !== expect.floodPoints) err(`flood points: ${(hydro.flood || []).length}, ${expect.floodPoints} expected`);
  if ((hydro.danger || []).length !== expect.dangerMarks) err(`danger marks: ${(hydro.danger || []).length}, ${expect.dangerMarks} expected`);
  for (const p of [...(hydro.flood || []), ...(hydro.danger || []), ...(hydro.water || [])]) {
    water(p, 'water point');
    if (p.block !== null && !ids.has(p.block)) err(`water point ${p.name}: block ${p.block} is not a block`);
    if (edge && !inPolygon(p.at, edge)) err(`water point ${p.name} is outside the map edge`);
  }
  const floodBlocks = new Set((hydro.flood || []).map((p) => p.block).filter(Boolean));
  for (const b of blocks) if ((b.floodPoints || []).length && !floodBlocks.has(b.id)) err(`block ${b.id}: flood point flag without a flood point`);

  // beats, landmarks, sightlines
  for (const p of files['beats.json']?.beats || []) { water({ ...p, name: p.road, note: p.what }, 'beat'); if (edge && !inPolygon(p.at, edge)) err(`beat ${p.road} at ${p.at} is outside the map edge`); }
  if (!(files['beats.json']?.beats || []).length) err('no beats');
  const compass = (lm.landmarks || []).filter((l) => l.compass);
  if (!compass.length) err('no compass landmarks');
  for (const l of lm.landmarks || []) if (!isStr(l.name) || !['hero', 'sig', 'sky', 'dark'].includes(l.kind) || !isPt(l.at) || !isPt(l.m)) err(`landmark ${l.name}: wrong shape`);
  if ((lm.sightlines || []).length !== expect.sightlines) err(`sightlines: ${(lm.sightlines || []).length}, ${expect.sightlines} expected`);
  const lmNames = new Set((lm.landmarks || []).map((l) => l.name));
  for (const s of lm.sightlines || []) if (!isStr(s.name) || !isPt(s.from) || !isPt(s.to) || !(s.lengthKm > 0)) err(`sightline ${s.name}: wrong shape`);
  if (JSON.stringify(lm.compass) !== JSON.stringify(compass.map((l) => l.name)) || [...lm.compass || []].some((n) => !lmNames.has(n))) err('compass list differs from the landmarks');

  // schedules (M13)
  if ((sched.types || []).length !== expect.schedules) err(`schedule types: ${(sched.types || []).length}, ${expect.schedules} expected`);
  if (JSON.stringify(sched.slots) !== JSON.stringify(SLOTS) || SLOTS.length !== expect.slots) err('schedules: the four slots are dawn, day, evening, lateNight');
  for (const t of sched.types || []) if (!isStr(t.name) || !SLOTS.every((s) => isStr(t.slots?.[s]))) err(`schedule type ${t.id}: all four slots need text`);
  const stateIds = (sched.states || []).map((s) => s.id);
  if (!stateIds.includes('electionNight') || !stateIds.includes('monsoon') || !(sched.states || []).every((s) => isStr(s.text))) err('schedules: election night and monsoon states are missing');
  for (const t of sched.types || []) if (!t.blocks) listed.push(`schedule type ${t.id} (${t.name}) is used by no block`);

  // M11: two market blocks with the same trade (building type), prop (anchor) and activity
  const markets = blocks.filter((b) => MARKET_SCHEDULES.has(b.schedule) && b.tier === 'walkable');
  const sig = (b) => [b.type, b.anchor, b.activity].map((s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()).join(' | ');
  const seen = new Map();
  for (const b of markets) { const k = sig(b); if (seen.has(k)) listed.push(`M11 ${seen.get(k)} and ${b.id}: the same trade, prop and activity (${b.type}; ${b.anchor})`); else seen.set(k, b.id); }

  return { errors, listed };
}

export function readDisk(dir = OUT_DIR) {
  const files = {};
  for (const n of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) files[n] = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
  return files;
}

/** Drift: the files the export would write against the files on disk. */
export async function drift(dir = OUT_DIR) {
  const { files } = await build();
  const out = [];
  for (const [name, value] of Object.entries(files)) {
    const f = path.join(dir, name);
    if (!fs.existsSync(f)) out.push(`${name}: missing, run node harness/bin/mapdata.mjs export`);
    else if (fs.readFileSync(f, 'utf8') !== `${stringify(value)}\n`) out.push(`${name}: differs from the design, run node harness/bin/mapdata.mjs export`);
  }
  return out;
}


/** A picture of the exported data (blocks by tier, flood points, danger mark, sightlines, compass landmarks) inside the edge, written to harness/reports/map/mapdata_blocks.png. */
export async function render(file = path.join(ROOT, 'harness', 'reports', 'map', 'mapdata_blocks.png')) {
  const sharp = (await import('sharp')).default;
  const { files, edge } = await build();
  const S = 70, X0 = -9.6, Y1 = 7.2, W = Math.round(14.8 * S), H = Math.round(15.0 * S); // px per km, frame of the map edge
  const px = (p) => `${((p[0] - X0) * S).toFixed(1)},${((Y1 - p[1]) * S).toFixed(1)}`;
  const fill = { walkable: '#e4572e', set: '#8e44ad', strip: '#f2a541' };
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica,Arial" font-size="11"><rect width="${W}" height="${H}" fill="#f4f1ea"/>`];
  o.push(`<polygon points="${edge.map(px).join(' ')}" fill="#fffdf7" stroke="#333" stroke-width="2"/>`);
  for (const b of files['blocks.json'].blocks) for (const id of b.tiles) {
    const c = tileCorners(id);
    o.push(`<polygon points="${[c[0], c[1], c[2], c[3]].map(px).join(' ')}" fill="${fill[b.tier]}" fill-opacity="0.75" stroke="#fff" stroke-width="0.6"/>`);
  }
  for (const s of files['landmarks.json'].sightlines) o.push(`<line x1="${px(s.from).split(',')[0]}" y1="${px(s.from).split(',')[1]}" x2="${px(s.to).split(',')[0]}" y2="${px(s.to).split(',')[1]}" stroke="#1d3557" stroke-width="2" stroke-dasharray="6 3"/>`);
  for (const l of files['landmarks.json'].landmarks.filter((x) => x.compass)) { const [x, y] = px(l.at).split(','); o.push(`<path d="M${x} ${y - 7} l6 12 h-12z" fill="#1d3557"/><text x="${+x + 8}" y="${y}" fill="#1d3557">${l.name}</text>`); }
  for (const f of files['hydro.json'].flood) { const [x, y] = px(f.at).split(','); o.push(`<circle cx="${x}" cy="${y}" r="6" fill="#2a7fff" stroke="#fff" stroke-width="1.5"/>`); }
  for (const f of files['hydro.json'].danger) { const [x, y] = px(f.at).split(','); o.push(`<circle cx="${x}" cy="${y}" r="8" fill="#d00000" stroke="#fff" stroke-width="2"/><text x="${+x + 10}" y="${+y + 4}" fill="#d00000">danger mark</text>`); }
  for (const d of files['districts.json'].districts) { const [x, y] = px(d.label).split(','); o.push(`<text x="${x}" y="${y}" font-size="20" font-weight="700" fill="#222" text-anchor="middle">${d.id}</text>`); }
  o.push(`<text x="12" y="${H - 12}" fill="#222">82 blocks (red walkable, purple set, amber strip), 9 flood points (blue), danger mark (red), compass landmarks and 10 sightlines (navy). North is up, east is right, India Gate at 0,0. Made by mapdata.mjs render.</text></svg>`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(o.join('')), { density: 72 }).png().toFile(file);
  return file;
}

export const printCounts = (c) => console.log(`counts: ${c.blocks} blocks, ${c.districts} districts, ${c.floodPoints} flood points and ${c.dangerMarks} danger mark, ${c.scheduleTypes} schedule types x ${c.slots} slots (+ election night, monsoon), ${c.beats} beats, ${c.landmarks} landmarks (${c.compassLandmarks} compass), ${c.sightlines} sightlines, ${c.zones} zones, ${c.belts} belts, ${c.tiles} tiles`);

async function main() {
  const cmd = process.argv[2] || 'export';
  if (cmd === 'export') { const c = await exportAll(); console.log(`wrote harness/data/map/ (${Object.keys((await build()).files).join(', ')})`); printCounts(c); return 0; }
  if (cmd === 'render') { console.log(`wrote ${path.relative(ROOT, await render())}`); return 0; }
  if (cmd === 'counts') { printCounts((await build()).counts); return 0; }
  if (cmd === 'check') {
    const { files, edge, counts } = await build();
    const d = await drift();
    const { errors, listed } = validate(files, edge);
    for (const x of d) console.log(`DRIFT ${x}`);
    for (const x of errors) console.log(`FAIL  ${x}`);
    for (const x of listed) console.log(`LIST  ${x}`);
    printCounts(counts);
    console.log(`${d.length} drift, ${errors.length} failures, ${listed.length} listed`);
    return d.length || errors.length ? 1 : 0;
  }
  console.log('usage: node harness/bin/mapdata.mjs export | check | counts | render');
  return cmd === '--help' ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
