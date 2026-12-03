// Reality match catalog (P2-069, harness/design/REALITY_MATCH.md): every visible object class the game draws, found from
// the code and the data, never from a hand list. Each entry names where it is defined (file, line, symbol) and where it is
// used (instance count, areas and tiles, from the baked tile folder: plots, vegetation, infra, landmarks and the kit module
// placements in the KTL1 headers). Kinds the owner asked for that the game does not draw yet are listed as "missing"
// (PLANNED below), so the dashboard shows the gap.
//   node harness/bin/reality.mjs catalog      writes harness/data/reality_catalog.json
// The parsers are pure (tests: catalog.test.mjs); buildCatalog reads the files.
import fs from 'node:fs';
import path from 'node:path';
import { geoToWorld } from '../geo/projection.ts';

/** The quoted names of the match arms of one function (`func <name>(` up to the next top level `func`). */
export function matchArms(src, fn) {
  const lines = src.split('\n');
  const start = lines.findIndex((l) => new RegExp(`^(static )?func ${fn}\\(`).test(l));
  if (start < 0) return [];
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^(static )?func /.test(l)) break;
    const m = /^\t\t((?:"[a-z0-9_]+"(?:, )?)+):/.exec(l);
    if (!m) continue;
    for (const q of m[1].matchAll(/"([a-z0-9_]+)"/g)) out.push({ name: q[1], line: i + 1 });
  }
  return out;
}

/** The keys of a one-line const dictionary: `const NAME := {"a": 1, "b": 2}`. */
export function dictKeys(src, name) {
  const lines = src.split('\n');
  const i = lines.findIndex((l) => l.startsWith(`const ${name} := {`));
  if (i < 0) return [];
  let body = '';
  for (let k = i; k < lines.length; k++) { body += lines[k]; if (lines[k].includes('}')) break; }
  return [...body.slice(body.indexOf('{')).matchAll(/"([a-z0-9_]+)":/g)].map((m) => ({ name: m[1], line: i + 1 }));
}

/** The line (1 based) of a function's definition, or 0. */
export function funcLine(src, fn) {
  const i = src.split('\n').findIndex((l) => new RegExp(`^(static )?func ${fn}\\(`).test(l));
  return i + 1;
}

/** The JSON header of a KTL1 tile (tools/bake/tile/codec.ts) and the payload base, from a file descriptor. */
export function ktlHeader(buf) {
  if (buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error('not a KTL1 tile');
  const len = buf.readUInt32LE(8);
  return { header: JSON.parse(buf.toString('ascii', 12, 12 + len)), base: 12 + len };
}

/** Point in ring (x, z pairs). */
export function inRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** An area lookup over world x, z (areas.geojson rings moved by the tile set's offset), cached on a 20 m grid. */
export function areaLookup(features, offset = [0, 0]) {
  const toW = (lon, lat) => { const w = geoToWorld(lat, lon); return [w.x + offset[0], w.z + offset[1]]; };
  const areas = features.map((f) => ({ id: f.properties.id, ring: f.geometry.coordinates[0].map(([lon, lat]) => toW(lon, lat)), holes: f.geometry.coordinates.slice(1).map((r) => r.map(([lon, lat]) => toW(lon, lat))) }));
  const cache = new Map();
  return (x, z) => {
    const key = `${Math.round(x / 20)},${Math.round(z / 20)}`;
    if (cache.has(key)) return cache.get(key);
    let id = null;
    for (const a of areas) if (inRing(x, z, a.ring) && !a.holes.some((h) => inRing(x, z, h))) { id = a.id; break; }
    cache.set(key, id);
    return id;
  };
}

/** A usage counter: add(id, x, z, tile) keeps count, areas and tiles per id. */
export function usageCounter(areaAt) {
  const m = new Map();
  return {
    add(id, x, z, tile, n = 1) {
      let u = m.get(id);
      if (!u) { u = { count: 0, areas: {}, tiles: new Set(), at: null }; m.set(id, u); }
      u.count += n;
      const a = areaAt ? areaAt(x, z) || 'outside_areas' : 'outside_areas';
      u.areas[a] = (u.areas[a] || 0) + n;
      if (tile) u.tiles.add(tile);
      if (!u.at && a !== 'outside_areas') u.at = [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
    },
    get(id) {
      const u = m.get(id);
      if (!u) return { count: 0, areas: {}, tiles: 0 };
      return { count: u.count, areas: Object.fromEntries(Object.entries(u.areas).sort((a, b) => b[1] - a[1])), tiles: u.tiles.size, ...(u.at ? { at: u.at } : {}) };
    },
  };
}

/** Kinds the owner named that need to be in the loop, and the catalog id that covers each when the game draws it
 * (null: not drawn yet, so the entry is listed as missing). Owner 2026-11-15: foot over bridges, stairs, steps,
 * subway entrances, flyover pillars, crash barriers, railings, bus stops. */
export const PLANNED = [
  { id: 'bus_stop', name: 'Bus stop shelter (DTC)', kind: 'street_prop', note: 'Not drawn yet: no bus stop shelter in the game (street furniture, P2-110).' },
  { id: 'entrance_steps', name: 'Steps at a building entrance', kind: 'kit_piece', note: 'Not drawn as their own piece: plinth steps exist only inside some module recipes.' },
  { id: 'dustbin_street', name: 'Street dustbin (MCD twin bin on a post)', kind: 'street_prop', note: 'Only the back-of-plot wheeled bins (plot_bins) exist; no kerbside litter bin.' },
  { id: 'police_booth', name: 'Traffic police booth', kind: 'street_prop', note: 'Not drawn yet (street furniture, P2-110).' },
  { id: 'tea_stall', name: 'Tea stall (chai thela or tapri)', kind: 'street_prop', note: 'cart_tea is defined (plot_dress_kit.gd) but no plot data places it.' },
  { id: 'electric_pole', name: 'Electric pole with wires and transformer', kind: 'street_prop', note: 'Not drawn yet; only wall cables (kit piece cables).' },
  { id: 'traffic_signal', name: 'Traffic signal pole', kind: 'street_prop', note: 'Not drawn yet.' },
  { id: 'road_sign', name: 'Road sign (direction board, no parking)', kind: 'sign', note: 'Not drawn yet: only shop boards and plot stand boards.' },
];

const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');
const read = (f) => fs.readFileSync(f, 'utf8');
const readJ = (f, d = null) => { try { return JSON.parse(read(f)); } catch { return d; } };

/** Names people read (ids with underscores to words). */
// P2-762 round 3: a hair.json style someone wears: a kid's style, or a share over 0 at some age. A style at share 0
// everywhere (f_long and m_slick wait for an authored piece, decisions.md 2026-12-01, P2-787) is not a visible object.
export const hairWorn = (h) => Boolean(h.kid) || Object.values(h.share || {}).some((v) => Number(v) > 0);
export const pretty = (s) => s.replace(/^(plot|kit|infra|veg|lm|veh|lamp)_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

// Which base bays a kit piece goes on (buildings.gd shares, P2-048), to estimate its count from the placements.
const PIECE_BASE = {
  board: 'gf_shop', board_tilt: 'gf_shop', board_lamp: 'gf_shop', board_goose: 'gf_shop', flex: 'gf_shop', glow: 'gf_shop', shutpaint: 'gf_shop', overboard: 'gf_shop',
  goods_drums: 'gf_shop', goods_pipes: 'gf_shop', goods_cartons: 'gf_shop', goods_sacks: 'gf_shop', goods_rack: 'gf_shop', grille_fold: 'gf_shop', awning: 'gf_shop',
  enamel: 'gf_door', small: 'gf_door', notice: 'gf_plain', wallsign: 'gf_plain', grille_door: 'gf_door', wallboards: 'gf_plain',
  vboard: 'up_window', band: 'up_window', stack: 'up_window', upflex: 'up_window', upboards: 'up_window', blade: 'up_window', cables: 'up_window', ac: 'up_window', vsign: 'up_window',
  stair: 'up_blank', tank: 'roof_parapet', rail: 'roof_parapet', roof_rail: 'roof_parapet', wall: 'gf_plain', gate_pier: 'gf_gate',
};
// Kit module designs (kit_modules.gd build) that are base bays, by the placement part that uses them.
const BAY_PART = { shop: 'gf_shop', door: 'gf_door', plain: 'gf_plain', gate: 'gf_gate', colonnade: 'gf_colonnade', arcade: 'gf_arcade', window: 'up_window', balcony: 'up_balcony', jharokha: 'up_jharokha', blank: 'up_blank', strip: 'up_strip', glass: 'up_glass', parapet: 'roof_parapet' };

/** Builds the catalog from the repo at root (the game's code and its baked tile folder). */
export function buildCatalog(root, { tiles = path.join(root, 'game', 'world', 'tiles') } = {}) {
  const G = (p) => path.join(root, 'game', p);
  const index = readJ(path.join(tiles, 'index.json'), { offset: [0, 0], tiles: [], size: 250 });
  const areasGeo = readJ(path.join(root, 'harness', 'data', 'areas', 'areas.geojson'), { features: [] });
  const areaAt = areaLookup(areasGeo.features, index.offset || [0, 0]);
  const use = usageCounter(areaAt);
  const origin = Object.fromEntries((index.tiles || []).map((t) => [t.id, t.origin]));
  const entries = [];
  const add = (e) => entries.push({ status: 'present', variants: [], ...e });

  // ---- plot props, walls and parked vehicles (game/world/plots/plot_kit.gd, plot_dress_kit.gd; data plots/<tile>.json)
  const plotDir = path.join(tiles, 'plots');
  if (fs.existsSync(plotDir)) {
    for (const f of fs.readdirSync(plotDir)) {
      const tid = f.replace(/\.json$/, '');
      const o = origin[tid] || [0, 0, 0];
      const j = readJ(path.join(plotDir, f), {});
      for (const p of j.p || []) use.add(`plot:${p[0]}`, o[0] + p[1], o[2] + p[3], tid);
      for (const w of j.w || []) { const pts = w[1]; use.add(`wall:${w[0]}`, o[0] + pts[0], o[2] + pts[2], tid); }
    }
  }
  const plotKit = G('world/plots/plot_kit.gd');
  const dressKit = G('world/plots/plot_dress_kit.gd');
  const pk = read(plotKit);
  const dk = read(dressKit);
  const dressArms = new Map(matchArms(dk, 'prop').map((a) => [a.name, a.line]));
  for (const a of matchArms(pk, 'prop')) {
    const viaDress = dressArms.has(a.name);
    const u = use.get(`plot:${a.name}`);
    add({ id: `plot_${a.name}`, name: pretty(a.name), kind: 'street_prop', defs: [{ file: rel(root, viaDress ? dressKit : plotKit), line: viaDress ? dressArms.get(a.name) : a.line, symbol: `prop "${a.name}"` }], usage: u, ...(u.count ? {} : { note: 'Defined, but no plot data places it in the pilot.' }) });
  }
  for (const a of matchArms(pk, 'wall')) {
    add({ id: `wall_${a.name}`, name: `${pretty(a.name)} (plot edge)`, kind: 'plot_edge', defs: [{ file: rel(root, plotKit), line: a.line, symbol: `wall "${a.name}"` }], usage: use.get(`wall:${a.name}`) });
  }
  // parked vehicles: delivered models where vehicle_set.json lists the kind as parked, the stand-in parts otherwise
  const vset = readJ(G('data/vehicles/vehicle_set.json'), { models: {}, parked: {} });
  const parkedKinds = new Set(Object.keys(vset.parked || {}));
  for (const v of dictKeys(pk, 'VEHICLES')) {
    const model = parkedKinds.has(v.name);
    add({ id: `parked_${v.name}`, name: `Parked ${v.name}`, kind: 'vehicle', defs: [{ file: rel(root, model ? G('vehicles/vehicle_models.gd') : plotKit), line: model ? 1 : v.line, symbol: model ? `vehicle_set.json parked "${v.name}"` : `vehicle "${v.name}" (stand-in parts)` }], usage: use.get(`plot:${v.name}`), variants: model ? Object.entries(vset.models || {}).filter(([, m]) => m.kind === v.name).map(([id]) => id) : [] });
  }
  // traffic vehicle models (game/vehicles/vehicle_models.gd from vehicle_set.json models)
  const byKind = {};
  for (const [id, m] of Object.entries(vset.models || {})) (byKind[m.kind] ||= []).push(id);
  for (const [k, ids] of Object.entries(byKind)) {
    add({ id: `traffic_${k}`, name: `Traffic ${k}`, kind: 'vehicle', defs: [{ file: 'game/data/vehicles/vehicle_set.json', line: 1, symbol: `models of kind "${k}"` }, { file: 'game/vehicles/vehicle_models.gd', line: 1, symbol: 'VehicleModels' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'traffic (game/ai/traffic.gd), mixed per area kit' }, variants: ids });
  }

  // ---- kit modules and pieces (game/world/kits/kit_modules.gd build; placements in the KTL1 headers)
  const kits = readJ(G('world/kits/kits.json'), { types: {}, kits: {} });
  const partCount = {};
  const partArea = usageCounter(areaAt);
  for (const t of index.tiles || []) {
    const file = path.join(tiles, t.file);
    if (!fs.existsSync(file)) continue;
    const buf = fs.readFileSync(file);
    const { header, base } = ktlHeader(buf);
    for (const p of header.placements || []) {
      const [type, part] = [p.module.split('.')[0], p.module.split('.').slice(1).join('.')];
      const kit = kits.types?.[type] || 'other';
      partCount[part] ||= {};
      partCount[part][kit] = (partCount[part][kit] || 0) + p.count;
      const step = Math.max(1, Math.floor(p.count / 40));
      for (let i = 0; i < p.count; i += step) {
        const at = base + p.xforms + (i * 12) * 4;
        const x = buf.readFloatLE(at + 3 * 4) + t.origin[0];
        const z = buf.readFloatLE(at + 11 * 4) + t.origin[2];
        partArea.add(part, x, z, t.id, Math.min(step, p.count - i));
      }
    }
  }
  const km = G('world/kits/kit_modules.gd');
  const kmSrc = read(km);
  const shares = (piece) => Object.fromEntries(Object.entries(kits.kits || {}).map(([k, v]) => [k, Number(v.shares?.[piece] || 0)]).filter(([, s]) => s > 0));
  // P2-076 round 5 moved the design match from build() into sink() (build wraps it); read whichever holds the arms
  const armsFn = matchArms(kmSrc, 'sink').length ? 'sink' : 'build';
  const designs = matchArms(kmSrc, armsFn);
  for (const d of designs) {
    const bay = BAY_PART[d.name];
    if (bay) {
      const u = partArea.get(bay);
      add({ id: `kit_${d.name}`, name: `${pretty(d.name)} bay (facade module)`, kind: 'kit_module', defs: [{ file: rel(root, km), line: d.line, symbol: `${armsFn} "${d.name}"` }], usage: { ...u, byKit: partCount[bay] || {} }, variants: Object.keys(partCount[bay] || {}) });
      continue;
    }
    const piece = d.name === 'rail' ? 'roof_rail' : d.name;
    const sh = shares(piece);
    const basePart = PIECE_BASE[d.name];
    let est = 0;
    const areas = {};
    if (basePart && partCount[basePart]) {
      for (const [kit, n] of Object.entries(partCount[basePart])) est += n * (sh[kit] ?? 0);
      const bu = partArea.get(basePart);
      const tot = bu.count || 1;
      for (const [a, n] of Object.entries(bu.areas)) areas[a] = Math.round((n / tot) * est);
    }
    const byRecipe = !Object.keys(sh).length;
    add({ id: `kit_${d.name}`, name: `${pretty(d.name)} (kit piece)`, kind: d.name.startsWith('goods_') ? 'goods' : /board|flex|glow|sign|enamel|notice|band|stack|blade|small/.test(d.name) ? 'sign' : 'kit_piece', defs: [{ file: rel(root, km), line: d.line, symbol: `${armsFn} "${d.name}"` }], usage: byRecipe ? { count: null, areas: {}, tiles: 0, runtime: 'drawn by the module recipes (kit_modules.gd RECIPES), not by a share' } : { count: Math.round(est), estimated: true, areas, tiles: 0, shares: sh, on: basePart || null }, variants: Object.keys(sh) });
  }

  // ---- infrastructure (game/world/infra/, data infra.json): one entry per variant and part family
  const infra = readJ(path.join(tiles, 'infra.json'), { variants: {}, tiles: {} });
  const PART_NAME = { fobs: 'deck and stairs', piers: 'piers', edges: 'deck edge, parapet and crash barrier', soffits: 'underside', faces: 'end faces', tracks: 'track', masts: 'overhead line masts', platforms: 'platform and roof', metro: 'viaduct deck', twalls: 'walls', tceils: 'ceiling', theads: 'portal headwall', tdrains: 'drains', tlines: 'lights and services', beams: 'cross beams' };
  const PART_FILE = { fobs: 'kit_elevated.gd', piers: 'kit_road.gd', edges: 'kit_road.gd', soffits: 'kit_road.gd', faces: 'kit_road.gd', beams: 'kit_road.gd', tracks: 'kit_rail.gd', masts: 'kit_rail.gd', platforms: 'kit_rail.gd', metro: 'kit_elevated.gd', twalls: 'kit_tunnel.gd', tceils: 'kit_tunnel.gd', theads: 'kit_tunnel_mouth.gd', tdrains: 'kit_tunnel_mouth.gd', tlines: 'kit_tunnel_light.gd' };
  for (const [tid, rec] of Object.entries(infra.tiles || {})) {
    for (const [part, arr] of Object.entries(rec)) {
      if (!Array.isArray(arr)) continue;
      for (const r of arr) {
        const v = r.v || (part === 'masts' ? 'OHE' : '?');
        let x = r.x, z = r.z;
        if (x === undefined && Array.isArray(r.p)) { x = r.p[0]; z = r.p.length >= 5 && r.p.length % 5 === 0 && part !== 'fobs' ? r.p[2] : r.p[1]; }
        use.add(`infra:${v}:${part}`, x ?? 0, z ?? 0, tid);
      }
    }
  }
  const infraKeys = new Set();
  for (const rec of Object.values(infra.tiles || {})) for (const [part, arr] of Object.entries(rec)) if (Array.isArray(arr)) for (const r of arr) infraKeys.add(`${r.v || (part === 'masts' ? 'OHE' : '?')}:${part}`);
  for (const key of [...infraKeys].sort()) {
    const [v, part] = key.split(':');
    const vi = infra.variants?.[v] || {};
    const file = `game/world/infra/${PART_FILE[part] || 'infra_kit.gd'}`;
    add({ id: `infra_${v.toLowerCase().replace(/-/g, '_')}_${part}`, name: `${vi.name || v}: ${PART_NAME[part] || part}`, kind: 'infra', family: vi.family || null, variant: v, defs: [{ file, line: 1, symbol: `${part} of ${v}` }], usage: use.get(`infra:${v}:${part}`) });
  }

  // ---- street lamps (game/render/street_lamp_meshes.gd, placed at run time along the lit road classes)
  const slm = G('render/street_lamp_meshes.gd');
  if (fs.existsSync(slm)) {
    const s = read(slm);
    add({ id: 'lamp_street_pole', name: 'Street lamp pole (road)', kind: 'street_light', defs: [{ file: rel(root, slm), line: funcLine(s, 'pole'), symbol: 'pole, head' }, { file: 'game/render/street_lamps.gd', line: 1, symbol: 'StreetLamps' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'placed round the camera along every lit road class (street_lamp_place.gd)' } });
    add({ id: 'lamp_wall_bracket', name: 'Wall bracket lamp (galis, car-free streets)', kind: 'street_light', defs: [{ file: rel(root, slm), line: funcLine(s, 'bracket'), symbol: 'bracket' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'galis and car-free streets' } });
    // P2-681: the deck kit's lamps (a pole on the barrier, or a soffit fitting hung from the deck over it), lit by the rig
    add({ id: 'lamp_deck', name: 'Deck lamp: barrier pole or soffit fitting (flyovers, bridges)', kind: 'street_light', defs: [{ file: 'game/world/infra/kit_road.gd', line: 1, symbol: '_lamps, lamps_of' }, { file: 'game/render/street_lamp_place.gd', line: 1, symbol: '_decks' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'every 36 m on deck and ramp barriers (kit_road.gd LAMP_EVERY_M); hung under a deck over it' } });
  }

  // ---- road furniture drawn by the tile mesh (bollards, kerbs, medians)
  const matCount = {};
  for (const t of index.tiles || []) for (const m of t.materials || []) matCount[m] = (matCount[m] || 0) + 1;
  for (const [mat, name] of [['bollard', 'Bollards (tile mesh)'], ['kerb', 'Kerb stones'], ['median', 'Road median'], ['marking', 'Road markings']]) {
    if (!matCount[mat]) continue;
    add({ id: `road_${mat}`, name, kind: 'road_furniture', defs: [{ file: 'game/world/systems/tile_mesh.gd', line: 1, symbol: `material "${mat}"` }, { file: 'tools/bake/mesh/build.ts', line: 1, symbol: 'baked road mesh' }], usage: { count: null, areas: {}, tiles: matCount[mat] } });
  }

  // ---- vegetation (game/world/vegetation/plant_meshes.gd, data game/data/vegetation/)
  const veg = readJ(G('data/vegetation/index.json'), { species: [], bushes: [], tiles: {} });
  const vegDir = G('data/vegetation');
  const vsz = veg.size || index.size || 250;
  for (const tid of Object.keys(veg.tiles || {})) {
    const j = readJ(path.join(vegDir, `${tid}.json`), {});
    const [tx, tz] = tid.split('_').map(Number);
    for (const t of j.t || []) use.add(`tree:${t[0]}`, tx * vsz + t[1], tz * vsz + t[3], tid);
    for (const b of j.b || []) use.add(`bush:${b[0]}`, tx * vsz + b[1], tz * vsz + b[3], tid);
  }
  (veg.species || []).forEach((s, i) => add({ id: `veg_tree_${s.id}`, name: `Tree: ${s.id}`, kind: 'vegetation', defs: [{ file: 'tools/vegetation/model.ts', line: 1, symbol: `SPECIES ${s.id}` }, { file: 'game/world/vegetation/plant_meshes.gd', line: 1, symbol: 'tree mesh' }], usage: use.get(`tree:${i}`) }));
  (veg.bushes || []).forEach((s, i) => add({ id: `veg_bush_${s.id}`, name: `Bush: ${s.id}`, kind: 'vegetation', defs: [{ file: 'tools/vegetation/model.ts', line: 1, symbol: `BUSHES ${s.id}` }, { file: 'game/world/vegetation/plant_meshes.gd', line: 1, symbol: 'bush mesh' }], usage: use.get(`bush:${i}`) }));

  // ---- landmarks (game/world/landmarks/recipes/, data landmarks.json)
  const lms = readJ(path.join(tiles, 'landmarks.json'), { landmarks: [] });
  const recipeDir = G('world/landmarks/recipes');
  const recipes = fs.existsSync(recipeDir) ? fs.readdirSync(recipeDir).filter((f) => f.endsWith('.gd')).map((f) => f.replace(/\.gd$/, '')) : [];
  const recipeUse = new Map();
  for (const l of lms.landmarks || []) if (l.kit?.recipe) recipeUse.set(l.kit.recipe, (recipeUse.get(l.kit.recipe) ?? 0) + 1);
  for (const l of lms.landmarks || []) {
    // a landmark the kit builds with a recipe shared by several (P2-121: the princely houses) is an object of its own
    const shared = l.kit && recipes.includes(l.kit.recipe) && !recipes.includes(l.id) && (recipeUse.get(l.kit.recipe) ?? 0) > 1 ? l.kit.recipe : null;
    if (l.tier !== 'hero' && !recipes.includes(l.id) && !shared) continue;
    use.add(`lm:${l.id}`, l.pos[0], l.pos[2], l.tile);
    add({ id: `lm_${l.id}`, name: `Landmark: ${l.name}`, kind: 'landmark', defs: [{ file: recipes.includes(l.id) ? `game/world/landmarks/recipes/${l.id}.gd` : shared ? `game/world/landmarks/recipes/${shared}.gd` : 'game/world/landmarks/kit_build.gd', line: 1, symbol: recipes.includes(l.id) || shared ? 'recipe' : 'generic massing' }], usage: use.get(`lm:${l.id}`) });
  }
  // (a recipe's own modules, red_fort_gate.gd and the like beside red_fort.gd, are parts of that landmark's object, P2-311)
  const helper = (r) => recipes.some((o) => o !== r && r.startsWith(`${o}_`));
  for (const r of recipes) if (!helper(r) && !entries.some((e) => e.id === `lm_${r}`) && (recipeUse.get(r) ?? 0) <= 1) add({ id: `lm_${r}`, name: `Landmark part: ${pretty(r)}`, kind: 'landmark', defs: [{ file: `game/world/landmarks/recipes/${r}.gd`, line: 1, symbol: 'recipe' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'built with its landmark' } });

  // ---- characters (the three leads, game/characters/rig/)
  const rig = G('characters/rig');
  if (fs.existsSync(rig)) for (const f of fs.readdirSync(rig).filter((x) => /^lead_[a-z]+\.scn$/.test(x))) {
    const who = f.slice(5, -4);
    add({ id: `char_${who}`, name: `Lead character: ${who}`, kind: 'character', defs: [{ file: `game/characters/rig/${f}`, line: 1, symbol: 'scene' }], usage: { count: 1, areas: {}, tiles: 0, runtime: 'the player' } });
  }

  // ---- the crowd (P2-162): every body of game/data/people/bodies.json and the street animals
  const bodiesFile = G('data/people/bodies.json');
  if (fs.existsSync(bodiesFile)) {
    for (const b of JSON.parse(fs.readFileSync(bodiesFile, 'utf8')).bodies || []) {
      add({ id: `crowd_${b.id}`, name: `Crowd person: ${b.id}${b.standIn ? ' (stand-in mannequin)' : ''}`, kind: 'character', defs: [{ file: 'game/data/people/bodies.json', line: 1, symbol: `body "${b.id}"` }, { file: 'game/characters/crowd/crowd_bodies.gd', line: 1, symbol: 'CrowdBodies' }], usage: { count: null, areas: {}, tiles: 0, runtime: 'people zones (game/ai/people.gd), looks of game/data/people/looks.json' } });
    }
    // P2-762: the crowd's hair (game/data/people/hair.json styles, looks.json hairColours past black and brown), kind
    // crowd_hair, so a critic's hair rows record by style and by the colours that read on their own (grey, white, henna)
    const hairFile = G('data/people/hair.json');
    if (fs.existsSync(hairFile)) {
      const runtime = 'worn by the MakeHuman crowd (crowd_hair.gdshader, crowd_looks.gd hair_style and hair_colour)';
      for (const h of JSON.parse(fs.readFileSync(hairFile, 'utf8')).styles || []) {
        if (!hairWorn(h)) continue;
        add({ id: `hair_${h.id}`, name: `Crowd hair: ${h.what.split(' (')[0]} (${h.id})`, kind: 'crowd_hair', defs: [{ file: 'game/data/people/hair.json', line: 1, symbol: `style "${h.id}"` }, { file: 'game/characters/crowd/crowd_hair.gdshader', line: 1, symbol: 'CROWD_HAIR' }], usage: { count: null, areas: {}, tiles: 0, runtime } });
      }
      for (const c of JSON.parse(fs.readFileSync(G('data/people/looks.json'), 'utf8')).hairColours || []) {
        if (['black', 'dark_brown', 'brown'].includes(c.id)) continue;
        add({ id: `hair_colour_${c.id}`, name: `Crowd hair colour: ${c.id}`, kind: 'crowd_hair', defs: [{ file: 'game/data/people/looks.json', line: 1, symbol: `hairColours "${c.id}"` }], usage: { count: null, areas: {}, tiles: 0, runtime } });
      }
    }
    for (const a of ['pigeon', 'street_dog']) add({ id: `animal_${a}`, name: `Street animal: ${a.replace('_', ' ')} (stand-in)`, kind: 'character', defs: [{ file: 'game/ai/street_animals.gd', line: 1, symbol: `${a === 'pigeon' ? 'pigeon' : 'dog'}_mesh` }], usage: { count: null, areas: {}, tiles: 0, runtime: 'people zones (game/ai/street_animals.gd)' } });
  }

  // ---- library props (P2-155): every kind the asset intake put in game/assets/library/<kind>/ (its model, its kind
  // script in game/world/props/kinds/). A kind the code already drew elsewhere keeps its entry and gains the library
  // definition (the city keeps its old mesh until P2-149 moves the placements onto the library).
  const libDir = G('assets/library');
  const assetLib = readJ(path.join(root, 'harness', 'data', 'asset_library.json'), { kinds: [] });
  if (fs.existsSync(libDir)) {
    for (const id of fs.readdirSync(libDir).filter((d) => fs.existsSync(path.join(libDir, d, 'asset.json'))).sort()) {
      const k = (assetLib.kinds || []).find((x) => x.id === id) || {};
      const script = fs.existsSync(G(`world/props/kinds/${id}.gd`)) ? `game/world/props/kinds/${id}.gd` : null;
      const def = { file: script || `game/assets/library/${id}/${id}.glb`, line: 1, symbol: 'library kind (P2-155)' };
      const old = entries.find((e) => e.id === id);
      if (old && old.status !== 'missing') { old.defs = [...(old.defs || []), def]; continue; }
      if (old) entries.splice(entries.indexOf(old), 1);
      add({ id, name: k.name || pretty(id), kind: k.catalogKind || (k.class === 'organic' ? 'vegetation' : 'street_prop'), defs: [def], usage: { count: 1, areas: {}, tiles: 0, runtime: 'the props test street (scene props, P2-155); placed in the golden street by P2-160' } });
    }
  }

  // ---- planned kinds the game does not draw yet
  for (const p of PLANNED) if (!entries.some((e) => e.id === p.id)) add({ ...p, status: 'missing', defs: [], usage: { count: 0, areas: {}, tiles: 0 } });

  return { entries, tiles: (index.tiles || []).length, bakeHash: index.bakeHash || null };
}

/** Visibility rank: a rough "how often the player sees it" (instances, weighted by kind, so a facade piece on every
 * third bay is not drowned by up_strip counts and a street prop next to the road counts more). */
export function visibility(e) {
  const W = { street_prop: 40, vehicle: 6, plot_edge: 6, kit_module: 0.05, kit_piece: 0.1, sign: 0.1, goods: 0.2, infra: 20, street_light: 0, road_furniture: 0, vegetation: 0.6, landmark: 400, character: 1000 };
  const runtime = { street_light: 20000, road_furniture: 8000 };
  const n = e.usage?.count ?? 0;
  return Math.round((runtime[e.kind] ?? 0) + n * (W[e.kind] ?? 1));
}
