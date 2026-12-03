// The world status sheet (P2-956, flow audit 2026-12-03 C.2 and N10): one row per block of the block sheet (82), one
// column per common level line (C.2, 12 lines), plus the block's kit family and its refinement list (what is generic
// today, what becomes exact later), and the four step-end numbers of C.8. Built from data only, never typed:
//   blocks         harness/design/map/block_sheet.json (tiles in the India Gate frame: block metres / 250)
//   family         harness/data/zones.json districtZones (the block's zone) -> harness/data/areas/families.json zones
//   buildings      game/world/tiles_city/index.json (the set of each of the 2,000 world tiles) and the `buildings`,
//                  `lanes` and `materials` of that set's own index (tiles/ for pilot and rim, tiles_frame/ for frame
//                  and framerim), plus the plain masses of game/world/tiles_frame/masses/index.json on a frame tile
//                  (P2-475, while their bake hash is the frame set's)
//   props          tiles/dress/<id>.json and tiles/plots/<id>.json (and the same folders under tiles_frame/ once a frame
//                  dressing exists), kinds judged by the asset library's maker class and look-dev lock
//   roof modules   game/data/layers/tiles/<id>.json (the placed facade and roof modules of a tile)
//   life           game/data/traffic/zones.json and game/data/people/zones.json (W8 to W10 move them)
//   fixed views    harness/data/zone_views.json eye views (camera under 10 m)
//   judged lines   harness/data/world/common_level_checks.json (W14 writes a district's answers; lines 8, 9 and 11
//                  have no data test and stay `check` until it does; a judged answer caps a data line, never lifts it)
// Pure: buildStatus(inputs) takes plain objects (the vitest builds it from a fixture); loadInputs(root) reads the files.
import fs from 'node:fs';
import path from 'node:path';

/** The 12 common level lines of C.2, short and full. `data` false: only a judged check (W14) answers it. */
export const LINES = [
  { n: 1, key: 'buildings', short: 'Buildings', data: true, text: 'Every tile has buildings from its zone\'s family kit. No grey box, no bare plot, no flat single tone roof.' },
  { n: 2, key: 'fronts', short: 'Fronts', data: true, text: 'Fronts have depth: dark openings, sills or chhajja, a shop band where the area has shops, a foot, a broken roofline.' },
  { n: 3, key: 'roofs', short: 'Roofs', data: true, text: 'Roofs carry tanks, stair heads and clutter by rule. Three roof surfaces. Wall colour varies per building.' },
  { n: 4, key: 'roads', short: 'Roads', data: true, text: 'Roads have their surface, markings, kerb, footpath and the right divider for their class.' },
  { n: 5, key: 'roadset', short: 'Road set', data: true, text: 'The common road set stands by rule: lamps, poles with cables, signs and signals, bus stops, bins, barricades. Trees by species list.' },
  { n: 6, key: 'vehicles', short: 'Vehicles', data: true, text: 'Parked vehicles by rule. Moving traffic on every road class at a believable density by hour. Signals work on main roads.' },
  { n: 7, key: 'people', short: 'People', data: true, text: 'People walk the footpaths at the area\'s density. Fewer at night.' },
  { n: 8, key: 'evening', short: 'Evening', data: false, text: 'Lit windows by share, light from shops, street lamps, headlights, far points of light.' },
  { n: 9, key: 'air', short: 'Air', data: false, text: 'Haze with height, dark lanes between buildings, the far ring and skyline, the river, the Ridge green.' },
  { n: 10, key: 'pipeline', short: 'Pipeline', data: true, text: 'Every asset in view came through the pipeline: sourced or Blender, a look-dev sheet, a wear state, its contact set.' },
  { n: 11, key: 'holds', short: 'Holds', data: false, text: 'The frame holds its line in a fly over and a 100 km/h drive. Nothing pops inside 150 m.' },
  { n: 12, key: 'refine', short: 'Refine list', data: true, text: 'The district has its row on the status sheet and its refinement list: generic today, exact later.' },
];
/** Status order, worst first: a judged answer caps a data line at the lower of the two. na counts as met. */
export const STATUS = ['no', 'check', 'part', 'yes', 'na'];
/** A family kit counts as made in this state (families.json `kit.state`: blockout, in_progress or made). */
export const KIT_READY = ['made'];
/** Share of a block that counts as all of it (sampling on a 50 m grid). */
export const FULL = 0.95;
/** Fixed views: eye views of zone_views.json (camera under this height, m); the code kind radius in plan, m. */
export const EYE_MAX_M = 10;
export const VIEW_RADIUS_M = 30;
const SAMPLE_M = 50;
const ROOF_SLOTS = ['parapet', 'roof_room'];
const VEHICLE = /^(car|suv|hatch|sedan|van|taxi|moto|scooter|auto|erick|cycle_rick|bus|truck|tempo|police_van)$/;
const ROAD_MATERIALS = ['road', 'kerb', 'footpath', 'marking'];

const pct = (v) => `${Math.round(v * 100)}%`;
const cap = (a, b) => (STATUS.indexOf(a) <= STATUS.indexOf(b) ? a : b);

/** Sample points of a block: 5 by 5 a 250 m block tile, as world metres and game km (x east, y north). */
export function blockSamples(tiles, offset, size = 250) {
  const out = [];
  for (const t of tiles) {
    const [bx, bz] = t.split('_').map(Number);
    for (let i = SAMPLE_M / 2; i < size; i += SAMPLE_M) {
      for (let j = SAMPLE_M / 2; j < size; j += SAMPLE_M) {
        const mx = bx * size + i;
        const mz = bz * size + j;
        out.push({ x: mx + offset[0], z: mz + offset[1], km: [mx / 1000, -mz / 1000] });
      }
    }
  }
  return out;
}

/** The world tile id of a world point. */
export const worldTile = (x, z, size = 250) => `${Math.floor(x / size)}_${Math.floor(z / size)}`;

/** Inside a block's own tiles (block metres = world - offset). */
function inBlock(tileSet, x, z, offset, size = 250) {
  return tileSet.has(`${Math.floor((x - offset[0]) / size)}_${Math.floor((z - offset[1]) / size)}`);
}

/** A box in game km, [west, south, east, north] (traffic zones) or [[west, south], [east, north]] (people zones). */
const box = (b) => (Array.isArray(b?.[0]) ? [b[0][0], b[0][1], b[1][0], b[1][1]] : b);
const inBox = (km, b0) => { const b = box(b0); return !!b && km[0] >= b[0] && km[0] <= b[2] && km[1] >= b[1] && km[1] <= b[3]; };
const inTraffic = (km, z) => Math.hypot((km[0] - z.centre_km[0]) * 1000, (km[1] - z.centre_km[1]) * 1000) <= z.radius && (!z.bounds_km || inBox(km, z.bounds_km));

/** One kind's standing: code (agent code or a plot kind outside the library), locked (look-dev lock holds) or other. */
function kindClass(lib, id) {
  const k = lib.kinds[id];
  if (!k) return 'code';
  if (k.locked) return 'locked';
  return k.maker === 'code_model' || k.maker === 'code_parametric' ? 'code' : 'other';
}

/** The status sheet from plain inputs (see loadInputs for the shape). */
export function buildStatus(inp) {
  const size = inp.tileSize ?? 250;
  const offset = inp.offset;
  const lib = inp.library;
  const checks = inp.checks?.districts || {};
  const rows = [];
  for (const b of inp.blocks) {
    const tileSet = new Set(b.tiles);
    const samples = blockSamples(b.tiles, offset, size);
    const wtiles = [...new Set(samples.map((s) => worldTile(s.x, s.z, size)))];
    const tileOf = (id) => inp.tiles[id] || null;
    const built = samples.filter((s) => (tileOf(worldTile(s.x, s.z, size))?.buildings || 0) > 0).length / (samples.length || 1);
    const roadTiles = wtiles.filter((id) => (tileOf(id)?.lanes || 0) > 0);
    const roadFull = roadTiles.filter((id) => ROAD_MATERIALS.every((m) => (tileOf(id)?.materials || []).includes(m)));
    const props = [];
    for (const id of wtiles) for (const p of inp.props[id] || []) if (inBlock(tileSet, p.x, p.z, offset, size)) props.push(p);
    const dressed = roadTiles.filter((id) => (inp.props[id] || []).some((p) => p.src === 'dress'));
    const parked = props.filter((p) => VEHICLE.test(p.kind)).length;
    const traffic = samples.filter((s) => inp.traffic.some((z) => inTraffic(s.km, z))).length / (samples.length || 1);
    const people = samples.filter((s) => inp.people.some((z) => inBox(s.km, z.bounds_km))).length / (samples.length || 1);
    const modules = wtiles.filter((id) => inp.layers.includes(id)).length;
    const kinds = {};
    for (const p of props) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
    const kindIds = Object.keys(kinds).sort((a, c) => kinds[c] - kinds[a]);
    const codeKinds = kindIds.filter((k) => kindClass(lib, k) === 'code');
    const lockedKinds = kindIds.filter((k) => kindClass(lib, k) === 'locked');
    const dressKinds = [...new Set(props.filter((p) => p.src === 'dress').map((p) => p.kind))];

    const famId = inp.blockFamily[b.id] || null;
    const fam = famId ? inp.families[famId] : null;
    const open = famId === 'open';
    const kitReady = !!fam && KIT_READY.includes(fam.kit?.state);
    const pieces = fam?.pieces || [];
    const roofIds = [...pieces.filter((p) => ROOF_SLOTS.includes(p.slot)).map((p) => p.id), ...(fam?.roof?.parts || [])];
    const frontIds = pieces.filter((p) => !ROOF_SLOTS.includes(p.slot)).map((p) => p.id);
    const lockedOf = (ids) => ids.filter((id) => lib.kinds[id]?.locked).length;

    const L = {};
    const set = (key, status, why) => { L[key] = { status, why }; };
    const kitText = fam ? `${famId} ${fam.name} kit ${fam.kit?.state || 'none'}` : 'no family';
    if (open) set('buildings', 'na', 'open land: no building kit');
    else if (!built) set('buildings', 'no', `no buildings on its ground (${kitText})`);
    else set('buildings', built >= FULL && kitReady ? 'yes' : 'part', `buildings on ${pct(built)} of its ground; ${kitReady ? 'kit made' : `code shells stand in (${kitText})`}`);
    for (const [key, ids, what] of [['fronts', frontIds, 'front pieces'], ['roofs', roofIds, 'roof pieces']]) {
      const lk = lockedOf(ids);
      const extra = key === 'roofs' ? `; code roof modules on ${modules} of ${wtiles.length} tiles` : '';
      if (open) set(key, 'na', 'open land: no building kit');
      else if (!built) set(key, 'no', `no buildings; ${lk} of ${ids.length} ${what} locked${extra}`);
      else set(key, built >= FULL && ids.length && lk === ids.length ? 'yes' : 'part', `${lk} of ${ids.length} ${what} locked${extra}`);
    }
    if (!roadTiles.length) set('roads', 'na', 'no road on its tiles');
    else {
      const s = roadFull.length / roadTiles.length;
      set('roads', s >= FULL ? 'yes' : s > 0 ? 'part' : 'no', `${roadFull.length} of ${roadTiles.length} road tiles with surface, kerb, footpath and markings (divider by class not tested)`);
    }
    if (!roadTiles.length) set('roadset', 'na', 'no road on its tiles');
    else {
      const s = dressed.length / roadTiles.length;
      const lk = dressKinds.filter((k) => lib.kinds[k]?.locked).length;
      set('roadset', s >= FULL && dressKinds.length && lk === dressKinds.length ? 'yes' : s > 0 ? 'part' : 'no', `dressed ${dressed.length} of ${roadTiles.length} road tiles; ${lk} of ${dressKinds.length} kinds locked`);
    }
    if (!roadTiles.length) set('vehicles', 'na', 'no road on its tiles');
    else set('vehicles', traffic >= FULL && parked > 0 ? 'yes' : traffic > 0 || parked > 0 ? 'part' : 'no', `a traffic zone covers ${pct(traffic)} of it; ${parked} parked`);
    set('people', people >= FULL ? 'yes' : people > 0 ? 'part' : 'no', `a people zone covers ${pct(people)} of it`);
    for (const key of ['evening', 'air', 'holds']) set(key, 'check', 'no data test: the district check (W14) answers it');
    {
      const total = kindIds.length;
      const why = `${lockedKinds.length} of ${total} placed kinds locked; ${codeKinds.length} code${open ? '' : `; buildings ${kitReady ? 'kit made' : 'code'}`}`;
      if (!total) set('pipeline', 'no', `nothing placed yet; ${why}`);
      else set('pipeline', lockedKinds.length === total && (open || kitReady) ? 'yes' : lockedKinds.length ? 'part' : 'no', why);
    }

    const generic = [];
    if (!open) generic.push(built ? `buildings: code shells stand in for the ${famId} kit (${fam?.kit?.state || 'none'})` : `buildings: none yet (grey masses by ${famId}, P2-475)`);
    if (!open && built) generic.push(`roofs: code modules, not the ${fam?.roof?.type || 'family'} roof kit`);
    if (codeKinds.length) generic.push(`props: ${codeKinds.length} code kinds (${codeKinds.slice(0, 6).join(', ')}${codeKinds.length > 6 ? ', ...' : ''})`);
    if (roadTiles.length && !dressed.length) generic.push('road set: none placed yet');
    if (roadTiles.length && traffic < FULL) generic.push(`traffic: ${traffic ? `only ${pct(traffic)} covered` : 'none moving'} (W8, W9)`);
    if (people < FULL) generic.push(`people: ${people ? `only ${pct(people)} covered` : 'none walking'} (W10)`);
    generic.push('light and air by the common rule (W12)');
    const exact = [];
    if (b.anchor) exact.push(`anchor: ${b.anchor}`);
    if (b.interiors) exact.push(`interiors: ${b.interiors}`);
    const missions = [...new Set((b.uses || '').match(/\bM\d{2}\b/g) || [])];
    if (missions.length) exact.push(`missions: ${missions.join(', ')}`);
    const subs = (fam?.sub_kits_later || []).filter((s) => s.includes(b.id));
    for (const s of subs) exact.push(`sub kit: ${s}`);
    if (inp.views[b.id]) exact.push(`zone study: ${inp.views[b.id]} fixed views`);
    if (!exact.length) exact.push(`the ${famId || 'common'} kit as it stands (no landmark or mission named)`);
    set('refine', generic.length && exact.length ? 'yes' : 'no', `${generic.length} generic, ${exact.length} exact later`);

    const ch = checks[b.district];
    if (ch?.lines) {
      for (const ln of LINES) {
        const a = ch.lines[String(ln.n)];
        if (!a?.status || !STATUS.includes(a.status)) continue;
        const from = L[ln.key];
        L[ln.key] = { status: ln.data ? cap(from.status, a.status) : a.status, why: `${ln.data ? `${from.why}; ` : ''}checked ${ch.date || ''}${a.note ? `: ${a.note}` : ''}`.trim() };
      }
    }
    const met = LINES.filter((ln) => ['yes', 'na'].includes(L[ln.key].status)).length;
    rows.push({
      id: b.id, district: b.district, name: b.name, reach: b.reach, state: inp.zoneState?.[b.id] || 'blockout',
      family: famId, familyName: open ? 'open land' : fam?.name || null, kit: open ? null : fam?.kit?.state || null,
      tiles: b.tiles.length, worldTiles: wtiles.length, builtShare: Math.round(built * 100) / 100,
      lines: Object.fromEntries(LINES.map((ln) => [ln.n, L[ln.key]])), met, common: met === LINES.length,
      refinement: { generic, exact },
    });
  }

  const districts = [];
  for (const d of [...new Set(rows.map((r) => r.district))]) {
    const rs = rows.filter((r) => r.district === d);
    districts.push({
      id: d, name: inp.districts[d] || d, blocks: rs.length, common: rs.every((r) => r.common), blocksCommon: rs.filter((r) => r.common).length,
      built: rs.filter((r) => r.builtShare > 0).length, fullyBuilt: rs.filter((r) => r.builtShare >= FULL).length,
      lines: Object.fromEntries(LINES.map((ln) => [ln.n, rs.filter((r) => ['yes', 'na'].includes(r.lines[ln.n].status)).length])),
      checked: checks[d]?.date || null,
    });
  }

  // the four step-end numbers (C.8 rule 3)
  const allTiles = Object.values(inp.tiles);
  const withBuildings = allTiles.filter((t) => (t.buildings || 0) > 0).length;
  const offFrame = allTiles.filter((t) => t.set === 'pilot' || t.set === 'rim').length;
  const eyes = inp.fixedViews.filter((v) => v.h < EYE_MAX_M);
  const near = new Map();
  for (const v of eyes) {
    const ids = new Set();
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) ids.add(worldTile(v.x + dx * VIEW_RADIUS_M, v.z + dz * VIEW_RADIUS_M, size));
    for (const id of ids) for (const p of inp.props[id] || []) {
      if (Math.hypot(p.x - v.x, p.z - v.z) > VIEW_RADIUS_M || kindClass(lib, p.kind) !== 'code') continue;
      if (!near.has(p.kind)) near.set(p.kind, new Set());
      near.get(p.kind).add(v.name);
    }
  }
  const codeNear = [...near.entries()].map(([kind, vs]) => ({ kind, views: vs.size })).sort((a, c) => c.views - a.views || a.kind.localeCompare(c.kind));
  const numbers = {
    lockedAssets: lib.lockedCount,
    codeKindsNearViews: codeNear.length,
    tilesWithBuildings: withBuildings,
    tilesTotal: allTiles.length,
    districtsCommon: districts.filter((d) => d.common).length,
    districtsTotal: districts.length,
  };
  return {
    numbers,
    numbersLine: numbersLine(numbers),
    lines: LINES,
    blocks: rows,
    districts,
    detail: {
      libraryKinds: lib.total, byMaker: lib.byMaker, approvedBeforeLookdev: lib.beforeCount,
      eyeViews: eyes.length, codeNear,
      tilesBySet: allTiles.reduce((a, t) => ({ ...a, [t.set]: (a[t.set] || 0) + 1 }), {}),
      tilesOffFrame: offFrame,
      blocksBuilt: rows.filter((r) => r.builtShare > 0).length, blocksBare: rows.filter((r) => !r.builtShare).length,
      linesMet: Object.fromEntries(LINES.map((ln) => [ln.n, rows.filter((r) => ['yes', 'na'].includes(r.lines[ln.n].status)).length])),
    },
  };
}

/** The four step-end numbers in one line (C.8 rule 3). */
export function numbersLine(n) {
  return `step-end: assets locked on look-dev ${n.lockedAssets} | code kinds inside ${VIEW_RADIUS_M} m of the fixed views ${n.codeKindsNearViews} | tiles with buildings ${n.tilesWithBuildings} of ${n.tilesTotal} | districts at common level ${n.districtsCommon} of ${n.districtsTotal}`;
}

const MARK = { yes: 'yes', part: 'part', no: 'no', check: 'chk', na: 'n/a' };

/** The sheet as Markdown (harness/reports/world/status.md). */
export function statusMarkdown(s, generated = '') {
  const out = [`# World status sheet`, '', `${generated ? `Built ${generated} by` : 'Built by'} \`node harness/bin/worldstatus.mjs\` (P2-956) from the tile indexes, the asset library, zones.json and families.json. Do not edit: rerun.`, '', s.numbersLine, ''];
  out.push('## Lines', '', ...s.lines.map((l) => `${l.n}. ${l.short}: ${l.text}${l.data ? '' : ' (judged check only)'}`), '');
  out.push(`Marks: yes, part, no, chk (needs the district check, W14), n/a (does not apply, counts as met).`, '');
  out.push('## Districts', '', '| District | Blocks | At common level | Built | ' + s.lines.map((l) => l.n).join(' | ') + ' |', '|---|---|---|---|' + s.lines.map(() => '---').join('|') + '|');
  for (const d of s.districts) out.push(`| ${d.id} ${d.name} | ${d.blocks} | ${d.common ? 'yes' : `${d.blocksCommon} of ${d.blocks}`} | ${d.built} | ${s.lines.map((l) => d.lines[l.n]).join(' | ')} |`);
  out.push('', '## Blocks', '', '| Block | Name | Family | Built | ' + s.lines.map((l) => l.n).join(' | ') + ' | Met |', '|---|---|---|---|' + s.lines.map(() => '---').join('|') + '|---|');
  for (const r of s.blocks) out.push(`| ${r.id} | ${r.name} | ${r.family || '-'} | ${pct(r.builtShare)} | ${s.lines.map((l) => MARK[r.lines[l.n].status]).join(' | ')} | ${r.met} |`);
  out.push('', '## Refinement lists', '');
  for (const r of s.blocks) {
    out.push(`### ${r.id} ${r.name}`, '', `Generic today: ${r.refinement.generic.join('; ')}.`, '', `Exact later: ${r.refinement.exact.join('; ')}.`, '');
  }
  return `${out.join('\n')}\n`;
}

const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/** Placed props of a tile folder (dress and plots) in world metres, for the tiles of `origins` only (the tiles whose
 * composite set that folder serves). */
function readProps(root, dirRel, origins, out) {
  for (const [sub, key] of [['dress', 'd'], ['plots', 'p']]) {
    const dir = path.join(root, dirRel, sub);
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { continue; }
    for (const n of names) {
      const id = n.slice(0, -5);
      const o = origins[id];
      if (!o) continue;
      const j = readJ(path.join(dir, n), {});
      const list = (out[id] ||= []);
      for (const r of j[key] || []) list.push({ kind: r[0], x: o[0] + r[1], z: o[2] + r[3], src: sub });
    }
  }
}

/** Reads every input from the repo (see the header). */
export async function loadInputs(root) {
  const J = (...p) => readJ(path.join(root, ...p));
  const blocks = J('harness', 'design', 'map', 'block_sheet.json')?.blocks || [];
  const zones = J('harness', 'data', 'zones.json') || {};
  const fams = J('harness', 'data', 'areas', 'families.json') || {};
  const blockFamily = {};
  for (const z of Object.values(zones.districtZones || {})) if (z.block && !blockFamily[z.block]) blockFamily[z.block] = fams.zones?.[z.id] || null;
  const zoneState = Object.fromEntries((zones.zones || []).map((z) => [z.id, z.state]));
  const city = J('game', 'world', 'tiles_city', 'index.json') || { tiles: [] };
  const pilot = J('game', 'world', 'tiles', 'index.json') || { tiles: [] };
  const frame = J('game', 'world', 'tiles_frame', 'index.json') || { tiles: [] };
  const pm = Object.fromEntries(pilot.tiles.map((t) => [t.id, t]));
  const fm = Object.fromEntries(frame.tiles.map((t) => [t.id, t]));
  const tiles = {};
  const list = city.tiles.length ? city.tiles : frame.tiles.map((t) => ({ id: t.id, set: pm[t.id] ? 'pilot' : 'frame' }));
  // (P2-475) the frame's plain masses (tools/bake/areas/masses.mjs, next to the frame set) count as buildings of a
  // frame tile while they stand on this frame bake
  const masses = J('game', 'world', 'tiles_frame', 'masses', 'index.json');
  const massCount = masses && masses.bakeHash === frame.bakeHash ? masses.tiles || {} : {};
  for (const t of list) {
    const fromFrame = !(t.set === 'pilot' || t.set === 'rim');
    const src = fromFrame ? fm[t.id] : pm[t.id];
    tiles[t.id] = { set: t.set, buildings: (src?.buildings || 0) + (fromFrame ? massCount[t.id] || 0 : 0), masses: fromFrame ? massCount[t.id] || 0 : 0, lanes: src?.lanes || 0, materials: src?.materials || [] };
  }
  const props = {};
  const fromPilot = (id) => ['pilot', 'rim'].includes(tiles[id]?.set);
  readProps(root, path.join('game', 'world', 'tiles'), Object.fromEntries(pilot.tiles.filter((t) => fromPilot(t.id)).map((t) => [t.id, t.origin])), props);
  readProps(root, path.join('game', 'world', 'tiles_frame'), Object.fromEntries(frame.tiles.filter((t) => !fromPilot(t.id)).map((t) => [t.id, t.origin])), props);
  let layers = [];
  try { layers = fs.readdirSync(path.join(root, 'game', 'data', 'layers', 'tiles')).filter((n) => /^-?\d+_-?\d+\.json$/.test(n)).map((n) => n.slice(0, -5)); } catch { /* none */ }
  const views = J('harness', 'data', 'zone_views.json') || {};
  const fixedViews = [];
  const viewsPerBlock = {};
  for (const [zone, v] of Object.entries(views)) {
    if (zone.startsWith('_') || !Array.isArray(v?.views)) continue;
    viewsPerBlock[zone] = v.views.length;
    for (const w of v.views) fixedViews.push({ zone, name: w[0], x: w[1], z: w[2], h: w[4] });
  }
  const libRaw = J('harness', 'data', 'asset_library.json') || { kinds: [] };
  const { makerCounts, makerOf } = await import('./asset_library_lib.mjs');
  const { lookdevStatus } = await import('../../tools/assets/lookdev_lock_lib.mjs');
  const ld = lookdevStatus(libRaw);
  const locked = new Set(ld.locked);
  const mc = makerCounts(libRaw);
  const library = {
    kinds: Object.fromEntries(libRaw.kinds.map((k) => [k.id, { maker: makerOf(k), locked: locked.has(k.id) }])),
    lockedCount: ld.locked.length, beforeCount: ld.before.length, total: mc.total, byMaker: mc.byMaker,
  };
  const districts = Object.fromEntries(Object.entries(J('harness', 'data', 'districts.json')?.bible?.districts || {}).map(([k, v]) => [k, v.name]));
  return {
    tileSize: city.size || frame.size || 250,
    offset: city.offset || frame.offset || [621.6, 467.2],
    blocks, districts, blockFamily, families: fams.families || {}, zoneState,
    tiles, props, layers,
    traffic: Object.values(J('game', 'data', 'traffic', 'zones.json')?.zones || {}).filter((z) => z.centre_km && z.radius),
    people: Object.values(J('game', 'data', 'people', 'zones.json')?.zones || {}).filter((z) => z.bounds_km),
    fixedViews, views: viewsPerBlock, library,
    checks: J('harness', 'data', 'world', 'common_level_checks.json') || { districts: {} },
  };
}
