// Planted verges, medians and roundabouts of the frame tiles (P2-472): the driver of tools/vegetation/frameplan.ts.
// Reads the frame set (game/world/tiles_frame/: KTL1 tiles, index.json, landmarks.json), the composite city index
// (game/world/tiles_city/index.json: which squares are frame only), the frame road graph (data/frame/graph_repaired.json:
// the road class by the nearest centre line), the district zone map (harness/data/areas/zone_map.json) and the plain
// building masses (game/world/tiles_frame/masses/, P2-475: buildings, so run tools/bake/areas/masses.mjs first), and writes
// the planting next to the tiles, so it travels with the set and is never committed (review 2026-11-27):
//   game/world/tiles_frame/veg/index.json   the bush table, the frame bake hash, the tiles with planting;
//   game/world/tiles_frame/veg/<id>.json    per tile: t = [] (trees come with the next task), b = bushes and hedges
//                                           [kind, x, y, z, yaw, height, form, width], tile metres (as game/data/vegetation);
// and a report harness/reports/map/vegetation_frame/summary.json (counts, the placement checks, the median planter
// length planted, the roundabouts with beds). One tile at a time on a 0.5 m grid of the tile plus a 40 m margin.
// Run: npm run vegetation:frame (through passcache: a rerun with nothing changed is skipped) [-- --only <id,id>] [--dry].
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanTriangle, distanceField } from '../plots/raster.ts';
import { BUSHES } from './model.ts';
import { assignForms, widthOf } from './forms.ts';
import { ZoneField } from '../bake/areas/zonemap.ts';
import { F_BUILDING, F_GREEN, F_MEDIAN, F_OPEN, F_PLANTER, F_ROAD, F_WALK, F_WATER, checkFrame, planFrame } from './frameplan.ts';
import { checkTrees, fillPerM2, planTrees } from './frametrees.ts';
import { SPECIES, speciesOf } from './model.ts';
import { geoToWorld } from '../geo/projection.ts';
import { loadWarp } from '../bake/frame/warp.ts';
import { markSightCap } from '../bake/landmarks/framemarks.ts';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIZE = 250;
const MARGIN = 40;
const RES = 0.5;
const CLASS_OF = {
  ground: F_OPEN, lawn: F_GREEN, bed: F_GREEN, moat: F_GREEN,
  planter: F_PLANTER, median: F_MEDIAN,
  footpath: F_WALK, kerb: F_WALK, walkway: F_WALK, chowk: F_WALK, platform: F_WALK, pad: F_WALK,
  road: F_ROAD, parking: F_ROAD, gore: F_ROAD, joint: F_ROAD, railbed: F_ROAD, marking: F_ROAD, bollard: F_ROAD,
  wall: F_BUILDING, plot: F_BUILDING, building: F_BUILDING, pier: F_BUILDING, abutment: F_BUILDING, retaining: F_BUILDING, landmark: F_BUILDING,
  water: F_WATER,
};
const ORDER = [F_OPEN, F_GREEN, F_WATER, F_PLANTER, F_MEDIAN, F_WALK, F_ROAD, F_BUILDING];
const DECK = new Set(['road', 'footpath', 'kerb', 'median', 'planter', 'marking', 'joint', 'gore', 'parking', 'railbed', 'underside', 'fascia', 'barrier', 'ceiling']);
/** Hard tile materials no bush foot may stand on (the exact check). */
const HARD = new Set(['road', 'parking', 'gore', 'joint', 'median', 'footpath', 'kerb', 'walkway', 'chowk', 'railbed', 'marking', 'wall', 'plot', 'pier', 'abutment', 'retaining', 'pad']);
/** The Lutyens sets: medians and verges planted fully whatever the road, with marigold borders and verge hedges. */
const LUTYENS = new Set(['ceremonial_avenue', 'princely_houses', 'lutyens_government', 'central_vista_offices', 'lutyens_bungalow']);
/** Market streets: planted little. */
const MARKET = new Set(['old_city_bazaar', 'old_city_lanes', 'basti', 'urban_village', 'government_colony_market', 'hotel_strip']);
/** Scrub: the Ridge, the river bank and rail land. */
const SCRUB = new Set(['ridge_forest', 'riverside', 'rail_land']);
const ARTERIAL = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
const NO_PLANTING_ZONES = new Set(['AR/Z-AIR', 'AR/AR-S1']);

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** (P2-473) The OSM trees of the frame extract (natural=tree nodes; tree_row ways as a tree every 9 m), carried through
 *  the layout warp into frame tile metres: [{x, z, species}]. The extract is gitignored data: a worktree reads the main
 *  checkout's (as harness/design/map/tools/svg.mjs dataRoot). Cached as data/frame/derived/trees.geojsonseq (osmium). */
function osmTrees(offset) {
  const dataRoot = fs.existsSync(path.join(ROOT, 'data', 'frame', 'osm', 'frame.osm.pbf')) ? ROOT : path.resolve(ROOT, '..', '..');
  const pbf = path.join(dataRoot, 'data', 'frame', 'osm', 'frame.osm.pbf');
  const der = path.join(ROOT, 'data', 'frame', 'derived');
  const seq = path.join(der, 'trees.geojsonseq');
  if (!fs.existsSync(pbf)) { console.warn(`vegetation:frame: no ${pbf}; no OSM trees`); return []; }
  if (!fs.existsSync(seq) || fs.statSync(seq).mtimeMs < fs.statSync(pbf).mtimeMs) {
    fs.mkdirSync(der, { recursive: true });
    const tmp = path.join(der, 'trees.osm.pbf');
    try {
      execFileSync('osmium', ['tags-filter', pbf, 'n/natural=tree', 'w/natural=tree_row', '--overwrite', '-o', tmp], { stdio: ['ignore', 'pipe', 'inherit'] });
      execFileSync('osmium', ['export', tmp, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--overwrite', '-o', seq], { stdio: ['ignore', 'pipe', 'inherit'] });
    } catch (e) {
      console.warn(`vegetation:frame: osmium failed (${e.message}); no OSM trees`);
      return [];
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  const warp = loadWarp(readJson(path.join(ROOT, 'harness', 'design', 'map', 'roads', 'warp.json')));
  const toTile = (lon, lat) => {
    const p = geoToWorld(lat, lon);
    const g = warp.realToGame([p.x / 1000, -p.z / 1000]);
    return g ? [g[0] * 1000 + offset[0], -g[1] * 1000 + offset[1]] : null;
  };
  const out = [];
  const sp = (t) => speciesOf(t['species:en'] ?? t.species ?? t.genus ?? t.taxon ?? t.name ?? null);
  for (const line of fs.readFileSync(seq, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const f = JSON.parse(line);
    const t = f.properties ?? {};
    if (f.geometry?.type === 'Point' && t.natural === 'tree') {
      const q = toTile(...f.geometry.coordinates);
      if (q) out.push({ x: q[0], z: q[1], species: sp(t) });
    } else if (f.geometry?.type === 'LineString' && t.natural === 'tree_row') {
      const pts = f.geometry.coordinates.map((c) => toTile(...c)).filter(Boolean);
      for (let q = 1; q < pts.length; q++) {
        const [ax, az] = pts[q - 1];
        const [bx, bz] = pts[q];
        const L = Math.hypot(bx - ax, bz - az);
        for (let s = q === 1 ? 0 : 9; s < L; s += 9) out.push({ x: ax + ((bx - ax) * s) / L, z: az + ((bz - az) * s) / L, species: sp(t) });
      }
    }
  }
  return out;
}

function args() {
  const a = process.argv.slice(2);
  const o = { tiles: path.join(ROOT, 'game', 'world', 'tiles_frame'), city: path.join(ROOT, 'game', 'world', 'tiles_city', 'index.json') };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--only') o.only = new Set(a[++i].split(','));
    else if (a[i] === '--dry') o.dry = true;
    else if (a[i] === '--quiet') o.quiet = true;
    else if (a[i] === '--preview') o.preview = true;
  }
  o.out = path.join(o.tiles, 'veg');
  return o;
}

function f32(buf, at, n) {
  const out = new Float32Array(n);
  new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4));
  return out;
}
function u32(buf, at, n) {
  const out = new Uint32Array(n);
  new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4));
  return out;
}
function readTile(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error(`${file}: not a KTL1 tile`);
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const meshes = head.meshes.filter((m) => m.material in CLASS_OF || DECK.has(m.material))
    .map((m) => ({ material: m.material, pos: f32(buf, base + m.pos, m.vertices * 3), idx: u32(buf, base + m.idx, m.indices) }));
  return { origin: head.origin, meshes };
}

/** The road class at a bake frame point: the class of the nearest centre line within 40 m (a 50 m bucket hash). */
function roadClassField(graph) {
  const B = 50;
  const buckets = new Map();
  for (const e of graph.edges) {
    for (let q = 1; q < e.pts.length; q++) {
      const a = e.pts[q - 1];
      const b = e.pts[q];
      const seg = [a.x, a.z, b.x, b.z, e.road.cls];
      const i0 = Math.floor(Math.min(a.x, b.x) / B) - 1; const i1 = Math.floor(Math.max(a.x, b.x) / B) + 1;
      const j0 = Math.floor(Math.min(a.z, b.z) / B) - 1; const j1 = Math.floor(Math.max(a.z, b.z) / B) + 1;
      if ((i1 - i0) * (j1 - j0) > 400) continue;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = `${i},${j}`;
        const l = buckets.get(k);
        if (l) l.push(seg); else buckets.set(k, [seg]);
      }
    }
  }
  return (x, z) => {
    let best = 40 * 40;
    let cls = null;
    for (const [ax, az, bx, bz, c] of buckets.get(`${Math.floor(x / B)},${Math.floor(z / B)}`) ?? []) {
      const dx = bx - ax; const dz = bz - az;
      const L = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
      const d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2;
      if (d < best) { best = d; cls = c; }
    }
    return cls;
  };
}

/** The triangles of hard materials under a point (4 m buckets over the grid's tiles): the exact check. */
function hardIndex(tiles) {
  const cells = new Map();
  for (const tile of tiles) {
    const [ox, oy, oz] = tile.origin;
    for (const m of tile.meshes) {
      if (!HARD.has(m.material)) continue;
      const p = m.pos;
      for (let q = 0; q + 2 < m.idx.length; q += 3) {
        const a = m.idx[q] * 3; const b = m.idx[q + 1] * 3; const c = m.idx[q + 2] * 3;
        const t = [p[a] + ox, p[a + 1] + oy, p[a + 2] + oz, p[b] + ox, p[b + 1] + oy, p[b + 2] + oz, p[c] + ox, p[c + 1] + oy, p[c + 2] + oz, m.material];
        const i0 = Math.floor(Math.min(t[0], t[3], t[6]) / 4); const i1 = Math.floor(Math.max(t[0], t[3], t[6]) / 4);
        const j0 = Math.floor(Math.min(t[2], t[5], t[8]) / 4); const j1 = Math.floor(Math.max(t[2], t[5], t[8]) / 4);
        if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4000) continue;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const k = i * 100003 + j;
          const l = cells.get(k);
          if (l) l.push(t); else cells.set(k, [t]);
        }
      }
    }
  }
  /** the hard material whose triangle lies under (x, z) within dy of y, else null */
  return (x, y, z, dy) => {
    for (const t of cells.get(Math.floor(x / 4) * 100003 + Math.floor(z / 4)) ?? []) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz, mat] = t;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
      const ty = ay + u * (by - ay) + v * (cy - ay);
      if (Math.abs(ty - y) < dy) return mat;
    }
    return null;
  };
}

export async function buildFrameVegetation(opts = {}) {
  const o = { ...args(), ...opts };
  const t0 = Date.now();
  const log = (...m) => { if (!o.quiet) console.log('vegetation:frame:', ...m); };
  const index = readJson(path.join(o.tiles, 'index.json'));
  const city = readJson(o.city);
  if (city.frame?.bakeHash !== index.bakeHash) throw new Error(`the city index was made from frame bake ${city.frame?.bakeHash}, the frame set is ${index.bakeHash} (npm run rimtiles)`);
  const off = index.offset ?? [0, 0];
  const byId = new Map(index.tiles.map((t) => [t.id, t]));
  let want = city.tiles.filter((t) => t.set === 'frame').map((t) => `${t.x}_${t.z}`).filter((id) => byId.has(id));
  if (o.only) want = want.filter((id) => o.only.has(id));
  want.sort((a, b) => { const [ax, az] = a.split('_').map(Number); const [bx, bz] = b.split('_').map(Number); return az - bz || ax - bx; });
  const field = new ZoneField(readJson(path.join(ROOT, 'harness', 'data', 'areas', 'zone_map.json')));
  const roadCls = roadClassField(readJson(path.join(ROOT, 'data', 'frame', 'graph_repaired.json')));
  const recipeAt = (x, z) => {
    const bx = x - off[0];
    const bz = z - off[1];
    const zone = field.zoneAt(bx, bz);
    if (zone && NO_PLANTING_ZONES.has(zone.id)) return 'none';
    const set = zone?.set ?? '';
    if (SCRUB.has(set)) return 'scrub';
    if (LUTYENS.has(set)) return 'full';
    const rc = roadCls(bx, bz);
    if (MARKET.has(set)) return 'light';
    return ARTERIAL.has(rc) ? 'full' : 'light';
  };
  const lutyensAt = (x, z) => LUTYENS.has(field.zoneAt(x - off[0], z - off[1])?.set ?? '');
  // (P2-473) the trees: the zone set by point ('none' on the airfield), the road class, the OSM trees by tile
  const setAt = (x, z) => {
    const zone = field.zoneAt(x - off[0], z - off[1]);
    return zone && NO_PLANTING_ZONES.has(zone.id) ? 'none' : (zone?.set ?? '');
  };
  const roadAt = (x, z) => roadCls(x - off[0], z - off[1]);
  const osmByTile = new Map();
  const osmAll = osmTrees(off);
  for (const t of osmAll) {
    const id = `${Math.floor(t.x / SIZE)}_${Math.floor(t.z / SIZE)}`;
    const l = osmByTile.get(id);
    if (l) l.push(t); else osmByTile.set(id, [t]);
  }
  log(`${osmAll.length} OSM trees in the frame box through the warp`);
  const allTrees = [];
  // (P2-475) the masses of the frame tiles (tools/bake/areas/masses.mjs; run it before this pass), world rings by tile
  const massDir = path.join(o.tiles, 'masses');
  const massIndex = fs.existsSync(path.join(massDir, 'index.json')) ? readJson(path.join(massDir, 'index.json')) : null;
  if (massIndex && massIndex.bakeHash !== index.bakeHash) throw new Error(`the masses were made on frame bake ${massIndex.bakeHash}, the frame set is ${index.bakeHash} (node tools/bake/areas/masses.mjs)`);
  const massRings = (id) => {
    if (!massIndex?.tiles?.[id]) return [];
    const [mx, mz] = id.split('_').map(Number);
    return readJson(path.join(massDir, `${id}.json`)).m.map((m) => [0, 1, 2, 3].map((k) => [m[4 + 2 * k] + mx * SIZE, m[5 + 2 * k] + mz * SIZE]));
  };
  log(`${massIndex ? Object.values(massIndex.tiles).reduce((a, n) => a + n, 0) : 0} plain building masses read as buildings`);
  // (P2-1044) the frame marks' sight corridors from their named road views: no tree or bush top over the line
  const marksFile = path.join(ROOT, 'game', 'data', 'frame_marks.json');
  const sightAt = markSightCap(fs.existsSync(marksFile) ? readJson(marksFile).marks ?? [] : []);

  // a few rows of parsed tiles kept (the tiles are walked row by row)
  const cache = new Map();
  const tileOf = (id) => {
    if (cache.has(id)) return cache.get(id);
    const rec = byId.get(id);
    const t = rec ? readTile(path.join(o.tiles, rec.file)) : null;
    cache.set(id, t);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return t;
  };

  const out = {};
  const totals = { trees: 0, treesDropped: 0, bushesAtTrunk: 0, treeStats: {}, byDistrict: {}, bySpecies: {}, bushes: 0, dropped: 0, planterLine: 0, planterLinePlanted: 0, islands: 0, islandsPlanted: 0, roundabouts: 0, roundaboutsPlanted: 0, byKind: {}, stats: {}, checks: { bushOnRoad: 0, bushOnWalk: 0, bushOnKerb: 0, bushInBuilding: 0, bushUnderDeck: 0, exactOnHard: 0, treeOnRoad: 0, treeOnWalk: 0, treeOnKerb: 0, treeInBuilding: 0, treeNearWalk: 0, treeNearBuilding: 0, treeUnderDeck: 0, treeExactOnHard: 0 } };
  const roundabouts = [];
  let done = 0;
  for (const id of want) {
    const [tx, tz] = id.split('_').map(Number);
    const own = [tx * SIZE, tz * SIZE, (tx + 1) * SIZE, (tz + 1) * SIZE];
    const g = { x0: own[0] - MARGIN, z0: own[1] - MARGIN, res: RES, w: (SIZE + 2 * MARGIN) / RES, h: (SIZE + 2 * MARGIN) / RES };
    const N = g.w * g.h;
    const tiles = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const t = tileOf(`${tx + dx}_${tz + dz}`); if (t) tiles.push(t); }
    const self = tileOf(id);
    // a tile of bare ground only: skipped unless it has OSM trees or fill ground (a park, a compound, open ground)
    if (!self.meshes.some((m) => m.material !== 'ground') && !osmByTile.has(id)
      && ![[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]].some(([u, v]) => fillPerM2(setAt(own[0] + u * SIZE, own[1] + v * SIZE)) > 0)) { done++; continue; }
    // the lowest ground per 10 m, to tell a deck from the ground under it
    const CG = 10;
    const cw = g.w * RES / CG;
    const low = new Float32Array(cw * cw).fill(Infinity);
    for (const t of tiles) {
      const [ox, oy, oz] = t.origin;
      for (const m of t.meshes) {
        if (m.material !== 'ground' && m.material !== 'lawn') continue;
        for (let v = 0; v < m.pos.length; v += 3) {
          const i = Math.floor((m.pos[v] + ox - g.x0) / CG);
          const j = Math.floor((m.pos[v + 2] + oz - g.z0) / CG);
          if (i >= 0 && j >= 0 && i < cw && j < cw) low[j * cw + i] = Math.min(low[j * cw + i], m.pos[v + 1] + oy);
        }
      }
    }
    for (let pass = 0; pass < 6; pass++) for (let c = 0; c < low.length; c++) {
      if (Number.isFinite(low[c])) continue;
      const i = c % cw; const j = (c - i) / cw;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < cw && b < cw && Number.isFinite(low[b * cw + a])) { low[c] = low[b * cw + a]; break; }
    }
    const lowAt = (x, z) => low[Math.min(cw - 1, Math.max(0, Math.floor((z - g.z0) / CG))) * cw + Math.min(cw - 1, Math.max(0, Math.floor((x - g.x0) / CG)))];
    const cls = new Uint8Array(N);
    const height = new Float32Array(N).fill(NaN);
    const deck = new Uint8Array(N);
    for (const want of ORDER) {
      for (const t of tiles) {
        const [ox, oy, oz] = t.origin;
        for (const m of t.meshes) {
          const k = CLASS_OF[m.material];
          const isDeck = DECK.has(m.material);
          if (k !== want && !(want === F_ROAD && isDeck && k === undefined)) continue;
          const p = m.pos; const idx = m.idx;
          for (let q = 0; q + 2 < idx.length; q += 3) {
            const a = idx[q] * 3; const b = idx[q + 1] * 3; const c = idx[q + 2] * 3;
            const ax = p[a] + ox; const ay = p[a + 1] + oy; const az = p[a + 2] + oz;
            const bx = p[b] + ox; const by = p[b + 1] + oy; const bz = p[b + 2] + oz;
            const cx = p[c] + ox; const cy = p[c + 1] + oy; const cz = p[c + 2] + oz;
            if (Math.max(ax, bx, cx) < g.x0 || Math.min(ax, bx, cx) > g.x0 + g.w * RES || Math.max(az, bz, cz) < g.z0 || Math.min(az, bz, cz) > g.z0 + g.h * RES) continue;
            if (isDeck && Math.min(ay, by, cy) > lowAt((ax + bx + cx) / 3, (az + bz + cz) / 3) + 3.5) {
              scanTriangle(g, ax, ay, az, bx, by, bz, cx, cy, cz, (cell) => { deck[cell] = 1; });
              continue;
            }
            if (k === undefined) continue;
            scanTriangle(g, ax, ay, az, bx, by, bz, cx, cy, cz, (cell, y) => {
              cls[cell] = want;
              height[cell] = want <= F_PLANTER ? y : NaN;
            });
          }
        }
      }
    }
    // (P2-475) the frame's plain building masses stand as buildings: no tree or bush inside one, none against its wall
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (const ring of massRings(`${tx + dx}_${tz + dz}`)) {
        const [a, b, c, d] = ring;
        scanTriangle(g, a[0], 0, a[1], b[0], 0, b[1], c[0], 0, c[1], (cell) => { cls[cell] = F_BUILDING; height[cell] = NaN; });
        scanTriangle(g, a[0], 0, a[1], c[0], 0, c[1], d[0], 0, d[1], (cell) => { cls[cell] = F_BUILDING; height[cell] = NaN; });
      }
    }
    const fieldOf = (fn) => { const d = distanceField(g, fn); for (let c = 0; c < N; c++) d[c] = Math.max(0, d[c] - RES / 2); return d; };
    const inp = {
      grid: g, cls, height, deck,
      carDist: fieldOf((c) => cls[c] === F_ROAD),
      walkDist: fieldOf((c) => cls[c] === F_ROAD || cls[c] === F_WALK || cls[c] === F_MEDIAN),
      buildDist: fieldOf((c) => cls[c] === F_BUILDING || cls[c] === F_WATER),
      deckDist: fieldOf((c) => deck[c] === 1),
      recipeAt, lutyensAt, own, seed: 472 + tx * 7919 + tz * 104729,
    };
    const plan = planFrame(inp);
    // the exact check on the tile triangles: a bush foot on a hard triangle (within 0.6 m in height) is dropped
    const hard = hardIndex(tiles);
    const n0 = plan.bushes.length;
    plan.bushes = plan.bushes.filter((b) => !hard(b.x, b.y, b.z, 0.6));
    totals.dropped += n0 - plan.bushes.length;
    // the checks, on what is kept: the grid and the triangles again (both must read 0)
    const ch = checkFrame(inp, plan.bushes);
    for (const [k, v] of Object.entries(ch)) totals.checks[k] += v;
    for (const b of plan.bushes) if (hard(b.x, b.y, b.z, 0.6)) totals.checks.exactOnHard++;
    // (P2-473) the trees, the exact check on the tile triangles, then no bush within 1 m of a trunk
    const tp = planTrees({ ...inp, setAt, roadAt, osm: osmByTile.get(id) ?? [], seed: 473 + tx * 7919 + tz * 104729 });
    const t0n = tp.trees.length;
    tp.trees = tp.trees.filter((t) => !hard(t.x, t.y, t.z, 0.6));
    totals.treesDropped += t0n - tp.trees.length;
    for (const [k, v] of Object.entries(checkTrees(inp, tp.trees))) totals.checks[k] = (totals.checks[k] ?? 0) + v;
    for (const t of tp.trees) if (hard(t.x, t.y, t.z, 0.6)) totals.checks.treeExactOnHard++;
    const ts0 = tp.trees.length;
    const bs0 = plan.bushes.length;
    tp.trees = tp.trees.filter((t) => t.y + t.h <= sightAt(t.x, t.z, t.r));
    plan.bushes = plan.bushes.filter((b) => b.y + b.h <= sightAt(b.x, b.z, 0.5));
    totals.inSight = (totals.inSight ?? 0) + ts0 - tp.trees.length + bs0 - plan.bushes.length;
    for (const [k, v] of Object.entries(tp.stats)) totals.treeStats[k] = (totals.treeStats[k] ?? 0) + v;
    if (tp.trees.length) {
      const near = new Map();
      for (const t of tp.trees) { const k = `${Math.floor(t.x)},${Math.floor(t.z)}`; near.set(k, t); }
      const nearTrunk = (b) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = near.get(`${Math.floor(b.x) + i},${Math.floor(b.z) + j}`); if (t && Math.hypot(t.x - b.x, t.z - b.z) < 1.0) return true; } return false; };
      const nb = plan.bushes.length;
      plan.bushes = plan.bushes.filter((b) => !nearTrunk(b));
      totals.bushesAtTrunk += nb - plan.bushes.length;
      for (const t of tp.trees) {
        allTrees.push({ ...t, tile: id });
        const d = field.zoneAt(t.x - off[0], t.z - off[1])?.district ?? '?';
        totals.byDistrict[d] = (totals.byDistrict[d] ?? 0) + 1;
        totals.bySpecies[SPECIES[t.s].id] = (totals.bySpecies[SPECIES[t.s].id] ?? 0) + 1;
      }
    }
    totals.bushes += plan.bushes.length;
    totals.planterLine += plan.planterLine;
    totals.planterLinePlanted += plan.planterLinePlanted;
    for (const [k, v] of Object.entries(plan.stats)) totals.stats[k] = (totals.stats[k] ?? 0) + v;
    for (const s of plan.islands) {
      const planted = plan.bushes.some((b) => b.by === 'island' && Math.hypot(b.x - s.x, b.z - s.z) < Math.sqrt(s.areaM2 / Math.PI) + 2);
      totals.islands++;
      if (planted) totals.islandsPlanted++;
      // a roundabout: a round island (area over its disc 0.5 or more) of 80 m2 or more
      if (s.round >= 0.5 && s.areaM2 >= 80) {
        totals.roundabouts++;
        if (planted) totals.roundaboutsPlanted++;
        roundabouts.push({ tile: id, x: Math.round(s.x * 10) / 10, z: Math.round(s.z * 10) / 10, areaM2: Math.round(s.areaM2), round: Math.round(s.round * 100) / 100, planted });
      }
    }
    if (o.preview) await preview(id, g, cls, deck, plan.bushes);
    if (plan.bushes.length || tp.trees.length) {
      const wide = plan.bushes.map((b) => widthOf(b.x, b.z));
      const forms = assignForms(plan.bushes.map((b, i) => ({ k: b.k, x: b.x, z: b.z, h: b.h, spread: wide[i] })), { seed: 29 });
      const oy = byId.get(id).origin[1];
      const r2 = (v) => Math.round(v * 100) / 100;
      out[id] = { t: [], oy, b: plan.bushes.map((b, i) => [b.k, r2(b.x - own[0]), r2(b.y - oy), r2(b.z - own[1]), r2(b.yaw), r2(b.h), forms[i], r2(wide[i])]) };
      for (const b of plan.bushes) totals.byKind[BUSHES[b.k].id] = (totals.byKind[BUSHES[b.k].id] ?? 0) + 1;
    }
    done++;
    if (done % 100 === 0) log(`${done} of ${want.length} tiles, ${totals.bushes} plants, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  // (P2-473) tree forms over the whole set (look-alike neighbours across a tile edge too), then the tile records
  const tForm = assignForms(allTrees.map((t) => ({ k: t.s, x: t.x, z: t.z, h: t.h, spread: t.r / t.h })));
  const r2t = (v) => Math.round(v * 100) / 100;
  allTrees.forEach((t, i) => {
    const rec = out[t.tile];
    const [tx, tz] = t.tile.split('_').map(Number);
    rec.t.push([t.s, r2t(t.x - tx * SIZE), r2t(t.y - rec.oy), r2t(t.z - tz * SIZE), r2t(t.yaw), r2t(t.h), r2t(t.r), tForm[i]]);
  });
  for (const rec of Object.values(out)) delete rec.oy;
  totals.trees = allTrees.length;
  const share = totals.planterLine ? totals.planterLinePlanted / totals.planterLine : 0;
  const summary = {
    bakeHash: index.bakeHash,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
    tiles: want.length,
    tilesPlanted: Object.keys(out).length,
    trees: totals.trees,
    treesDroppedByExactCheck: totals.treesDropped,
    plantsOverSightLines: totals.inSight ?? 0,
    treesByDistrict: totals.byDistrict,
    treesBySpecies: totals.bySpecies,
    treeStats: totals.treeStats,
    osmTrees: osmAll.length,
    bushesDroppedAtTrunk: totals.bushesAtTrunk,
    bushes: totals.bushes,
    droppedByExactCheck: totals.dropped,
    byKind: totals.byKind,
    stats: totals.stats,
    planterLineM: Math.round(totals.planterLine * RES),
    planterLinePlantedM: Math.round(totals.planterLinePlanted * RES),
    planterShare: Math.round(share * 1000) / 1000,
    islands: totals.islands,
    islandsPlanted: totals.islandsPlanted,
    roundabouts: totals.roundabouts,
    roundaboutsPlanted: totals.roundaboutsPlanted,
    checks: totals.checks,
    roundaboutList: roundabouts,
  };
  const rep = path.join(ROOT, 'harness', 'reports', 'map', 'vegetation_frame');
  fs.mkdirSync(rep, { recursive: true });
  fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify(summary, null, 1));
  log(`median planter line ${summary.planterLineM} m, planted ${summary.planterLinePlantedM} m (${(share * 100).toFixed(1)} percent)`);
  log(`roundabouts ${totals.roundaboutsPlanted} of ${totals.roundabouts} with beds; islands ${totals.islandsPlanted} of ${totals.islands}`);
  log(`${totals.inSight ?? 0} trees and bushes left out over a frame mark's sight line (P2-1044)`);
  log(`trees ${totals.trees} (${JSON.stringify(totals.treeStats)}); by district ${JSON.stringify(totals.byDistrict)}; by species ${JSON.stringify(totals.bySpecies)}`);
  log(`checks ${JSON.stringify(totals.checks)}; ${totals.dropped} dropped by the exact check; kinds ${JSON.stringify(totals.byKind)}`);
  const bad = Object.entries(totals.checks).filter(([, v]) => v > 0);
  if (o.dry) return summary;
  if (bad.length) throw new Error(`vegetation:frame: placement checks not zero: ${JSON.stringify(totals.checks)}`);
  fs.rmSync(o.out, { recursive: true, force: true });
  fs.mkdirSync(o.out, { recursive: true });
  const counts = {};
  let bytes = 0;
  for (const [id, rec] of Object.entries(out)) {
    const s = JSON.stringify(rec);
    fs.writeFileSync(path.join(o.out, `${id}.json`), s);
    bytes += s.length;
    counts[id] = rec.t.length + rec.b.length;
  }
  const head = JSON.stringify({
    _doc: 'Trees, planted verges, medians and roundabouts of the frame tiles (P2-472, P2-473, tools/vegetation/frame.mjs; do not edit by hand; not committed, it travels with the frame set). tiles: id -> item count of <id>.json, laid out as game/data/vegetation/<id>.json (t trees [species, x, y, z, yaw, height, crown radius, form], b bushes [kind, x, y, z, yaw, height, form, width], tile metres from x * size, origin y, z * size). species and bushes: the tables of tools/vegetation/model.ts (the game reads the species of game/data/vegetation/index.json, the same table). bakeHash: the frame set it was planted on.',
    version: 1,
    bakeHash: index.bakeHash,
    size: SIZE,
    species: SPECIES,
    bushes: BUSHES,
    tiles: counts,
  }, null, 1);
  fs.writeFileSync(path.join(o.out, 'index.json'), head);
  bytes += head.length;
  summary.bytes = bytes;
  summary.treeBytes = Object.values(out).reduce((a, rec) => a + JSON.stringify(rec.t).length, 0);
  fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify(summary, null, 1));
  log(`wrote ${Object.keys(counts).length} tile files, ${(bytes / 1e6).toFixed(2)} MB (trees ${(summary.treeBytes / 1e6).toFixed(2)} MB), in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return summary;
}

/** A top view of one tile's grid (2 px a metre): classes in muted colours, flowering bushes pink, hedges dark green. */
async function preview(id, g, cls, deck, bushes) {
  const sharp = (await import('sharp')).default;
  const W = g.w;
  const px = Buffer.alloc(W * g.h * 3);
  const COL = [[30, 30, 30], [190, 175, 140], [140, 175, 110], [120, 160, 90], [170, 170, 150], [215, 210, 200], [95, 95, 95], [50, 45, 45], [90, 120, 160]];
  for (let c = 0; c < W * g.h; c++) { const col = COL[cls[c]]; const f = deck[c] ? 0.7 : 1; px[c * 3] = col[0] * f; px[c * 3 + 1] = col[1] * f; px[c * 3 + 2] = col[2] * f; }
  for (const b of bushes) {
    const i = Math.floor((b.x - g.x0) / g.res); const j = Math.floor((b.z - g.z0) / g.res);
    const B = BUSHES[b.k];
    const col = B.id === 'hedge' ? [20, 70, 20] : B.id === 'marigold' ? [240, 140, 20] : B.flower ? [210, 40, 140] : [60, 90, 30];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di; const bb = j + dj; if (a >= 0 && bb >= 0 && a < W && bb < g.h) { const q = (bb * W + a) * 3; px[q] = col[0]; px[q + 1] = col[1]; px[q + 2] = col[2]; } }
  }
  const dir = path.join(ROOT, 'harness', 'reports', 'map', 'vegetation_frame');
  fs.mkdirSync(dir, { recursive: true });
  await sharp(px, { raw: { width: W, height: g.h, channels: 3 } }).png().toFile(path.join(dir, `top_${id}.png`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildFrameVegetation().catch((e) => { console.error(e); process.exit(1); });
}
