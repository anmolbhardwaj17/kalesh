// Vegetation by area (P2-037): the driver. Reads a baked tile folder (KTL1 tiles, index.json, landmarks.json and the
// plot pass's plots/<id>.json for the parked vehicles and walls), the OSM extract of the pilot (natural=tree nodes and
// tree_row ways), the area outlines and profiles (harness/data/areas/), and writes the planting into the committed
// game data (the tile folder is not in git and a verify snapshot keeps its old copy):
//   game/data/vegetation/index.json   the species and bush tables, the bake hash, the tiles with planting;
//   game/data/vegetation/<id>.json    per tile: t = trees [species, x, y, z, yaw, height, crown radius],
//                                     b = bushes and hedges [kind, x, y, z, yaw, height], tile metres;
// and a report harness/reports/map/vegetation/summary.json (counts, the placement checks) with a top view picture.
// Run after a whole bake and the plot pass: npm run vegetation [-- --tiles <folder>] [--near x,z,r --dry].
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { geoToWorld } from '../geo/projection.ts';
import { distToLines } from '../bake/mesh/medianwalls.ts';
import { readWalls } from '../bake/sources/medianwallfile.ts';
import { distanceField, inRing, scanPolygon, scanTriangle } from '../plots/raster.ts';
import { BUSHES, SPECIES, mergeGreenery, speciesOf } from './model.ts';
import { assignForms, widthOf } from './forms.ts';
import { C_BUILDING, C_GREEN, C_MEDIAN, C_OPEN, C_PAVED, C_ROAD, C_WALK, C_WATER, checkPlan, makePlan } from './plan.ts';
import { fitLine, plantZoneFit } from '../bake/areas/zonefit_io.mjs';
import { ZoneField } from '../bake/areas/zonemap.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLASS_OF = {
  ground: C_OPEN,
  lawn: C_GREEN, bed: C_GREEN, moat: C_GREEN,
  forecourt: C_PAVED, pad: C_PAVED,
  water: C_WATER,
  walkway: C_WALK, footpath: C_WALK, chowk: C_WALK, kerb: C_WALK, planter: C_WALK, platform: C_WALK,
  median: C_MEDIAN,
  road: C_ROAD, parking: C_ROAD, gore: C_ROAD, joint: C_ROAD, railbed: C_ROAD, bollard: C_ROAD,
  plot: C_BUILDING, building: C_BUILDING, landmark: C_BUILDING, landmark_red: C_BUILDING, wallbase: C_BUILDING,
};
/** Materials of decks and their parts: a triangle of these high over the ground marks the cells under it. */
const DECK = new Set(['road', 'footpath', 'chowk', 'kerb', 'median', 'marking', 'joint', 'gore', 'parking', 'railbed', 'underside', 'fascia', 'barrier', 'platform', 'fob', 'ceiling', 'abutment', 'retaining', 'pier']);
const HAS_HEIGHT = new Set([C_OPEN, C_GREEN, C_PAVED, C_MEDIAN]);
const VEHICLES = new Set(['hatch', 'sedan', 'suv', 'van', 'taxi', 'auto', 'erick', 'scooter', 'moto', 'bus', 'truck', 'tempo', 'cycle_rick', 'police_van']);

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
function readTile(buf) {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error('not a KTL1 tile');
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const meshes = head.meshes.filter((m) => m.material in CLASS_OF || DECK.has(m.material))
    .map((m) => ({ material: m.material, pos: f32(buf, base + m.pos, m.vertices * 3), idx: u32(buf, base + m.idx, m.indices) }));
  return { origin: head.origin, meshes };
}

function args() {
  const a = process.argv.slice(2);
  const o = { tiles: path.join(ROOT, 'game', 'world', 'tiles'), osm: path.join(ROOT, 'data', 'pilot_centre', 'osm.json'), out: path.join(ROOT, 'game', 'data', 'vegetation'), quiet: false };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--tiles') o.tiles = path.resolve(a[++i]);
    else if (a[i] === '--osm') o.osm = path.resolve(a[++i]);
    else if (a[i] === '--out') o.out = path.resolve(a[++i]);
    else if (a[i] === '--quiet') o.quiet = true;
    else if (a[i] === '--near') o.near = a[++i].split(',').map(Number);
    else if (a[i] === '--dry') o.dry = true;
  }
  return o;
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

/** The greenery areas: 0 the default, then one per profile, then one per archetype; areaOf picks one for a point. */
function loadAreas(toWorld, off) {
  const dir = path.join(ROOT, 'harness', 'data', 'areas');
  const base = readJson(path.join(dir, 'archetypes', '_base.json')).greenery;
  const arch = {};
  for (const f of fs.readdirSync(path.join(dir, 'archetypes'))) {
    if (!f.endsWith('.json') || f.startsWith('_')) continue;
    const d = readJson(path.join(dir, 'archetypes', f));
    arch[f.replace('.json', '')] = d;
  }
  const areas = [];
  const ids = [];
  const add = (id, g) => {
    ids.push(id);
    areas.push({ g, open: g.lawns >= 4 });
    return areas.length - 1;
  };
  add('default', mergeGreenery(base));
  const archIdx = {};
  for (const [id, d] of Object.entries(arch)) archIdx[id] = add(`archetype:${id}`, mergeGreenery(base, d.greenery));
  const polys = [];
  for (const f of readJson(path.join(dir, 'areas.geojson')).features) {
    const id = f.properties.id;
    const pf = path.join(dir, 'profiles', `${id}.json`);
    if (!fs.existsSync(pf)) continue;
    const p = readJson(pf);
    const k = add(`profile:${id}`, mergeGreenery(base, arch[p.archetype]?.greenery, p.greenery));
    polys.push({ k, ring: f.geometry.coordinates[0].map(([lon, lat]) => toWorld(lat, lon)), holes: f.geometry.coordinates.slice(1).map((r) => r.map(([lon, lat]) => toWorld(lat, lon))) });
  }
  // the district zone map (P2-121): the ground in no drawn area is planted by the building set of its zone: the tree
  // and lawn levels of the set's archetype, the species of the set's planting list in the district bible
  const zoneFile = path.join(dir, 'zone_map.json');
  const field = fs.existsSync(zoneFile) ? new ZoneField(readJson(zoneFile)) : null;
  const setIdx = {};
  if (field) for (const [id, st] of Object.entries(field.map.sets)) setIdx[id] = add(`set:${id}`, mergeGreenery(base, arch[st.archetype]?.greenery, st.species.length ? { species: st.species } : null));
  const cells = readJson(path.join(dir, 'rule_cells.json'));
  const cellMap = new Map();
  for (const [ix, iz, ai] of cells.rows) {
    const k = archIdx[cells.archetypes[ai]];
    if (k !== undefined) cellMap.set(`${ix},${iz}`, k);
  }
  const cm = cells.cell_m ?? 100;
  const areaOf = (x, z) => {
    for (const p of polys) if (inRing(x, z, p.ring) && !p.holes.some((h) => inRing(x, z, h))) return p.k;
    const zone = field?.zoneAt(x - off[0], z - off[1]);
    if (zone) return setIdx[zone.set] ?? 0;
    // rule cells are in the bake frame: world minus the folder's offset
    return cellMap.get(`${Math.floor((x - off[0]) / cm)},${Math.floor((z - off[1]) / cm)}`) ?? 0;
  };
  return { areas, ids, areaOf };
}

export async function buildVegetation(opts = {}) {
  const o = { ...args(), ...opts };
  const t0 = Date.now();
  const log = (...m) => { if (!o.quiet) console.log('vegetation:', ...m); };
  const index = readJson(path.join(o.tiles, 'index.json'));
  const off = index.offset ?? [0, 0];
  const size = index.size ?? 250;
  if (o.near) {
    const [nx, nz, nr] = o.near;
    index.tiles = index.tiles.filter((t) => Math.hypot((t.x + 0.5) * size - nx, (t.z + 0.5) * size - nz) <= nr + size * 0.71);
  }
  const toWorld = (lat, lon) => { const w = geoToWorld(lat, lon); return [w.x + off[0], w.z + off[1]]; };
  let tx0 = Infinity; let tx1 = -Infinity; let tz0 = Infinity; let tz1 = -Infinity;
  for (const t of index.tiles) { tx0 = Math.min(tx0, t.x); tx1 = Math.max(tx1, t.x); tz0 = Math.min(tz0, t.z); tz1 = Math.max(tz1, t.z); }
  const grid = { x0: tx0 * size, z0: tz0 * size, res: 1, w: (tx1 - tx0 + 1) * size, h: (tz1 - tz0 + 1) * size };
  const N = grid.w * grid.h;
  const cls = new Uint8Array(N);
  const height = new Float32Array(N).fill(NaN);
  const deck = new Uint8Array(N);
  log(`grid ${grid.w} x ${grid.h}, ${index.tiles.length} tiles`);

  const tiles = index.tiles.map((t) => ({ t, tile: readTile(fs.readFileSync(path.join(o.tiles, t.file))) }));
  // coarse lowest ground (25 m) to tell decks from the ground under them
  const CG = 25;
  const cw = Math.ceil(grid.w / CG);
  const ch = Math.ceil(grid.h / CG);
  const coarse = new Float32Array(cw * ch).fill(Infinity);
  for (const { tile } of tiles) {
    const [ox, oy, oz] = tile.origin;
    for (const m of tile.meshes) {
      const c = CLASS_OF[m.material];
      if (c !== C_OPEN && c !== C_GREEN && m.material !== 'plot') continue;
      for (let v = 0; v < m.pos.length; v += 3) {
        const i = Math.floor((m.pos[v] + ox - grid.x0) / CG);
        const j = Math.floor((m.pos[v + 2] + oz - grid.z0) / CG);
        if (i >= 0 && j >= 0 && i < cw && j < ch) coarse[j * cw + i] = Math.min(coarse[j * cw + i], m.pos[v + 1] + oy);
      }
    }
  }
  for (let pass = 0; pass < 12; pass++) {
    const next = coarse.slice();
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      if (Number.isFinite(coarse[j * cw + i])) continue;
      let best = Infinity;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di; const b = j + dj;
        if (a >= 0 && b >= 0 && a < cw && b < ch) best = Math.min(best, coarse[b * cw + a]);
      }
      next[j * cw + i] = best;
    }
    coarse.set(next);
  }
  const lowAt = (x, z) => coarse[Math.min(ch - 1, Math.max(0, Math.floor((z - grid.z0) / CG))) * cw + Math.min(cw - 1, Math.max(0, Math.floor((x - grid.x0) / CG)))];
  for (const want of [C_OPEN, C_GREEN, C_PAVED, C_WATER, C_WALK, C_MEDIAN, C_ROAD, C_BUILDING]) {
    for (const { tile } of tiles) {
      const [ox, oy, oz] = tile.origin;
      for (const m of tile.meshes) {
        const k = CLASS_OF[m.material];
        const isDeck = DECK.has(m.material);
        if (k !== want && !(want === C_ROAD && isDeck && k === undefined)) continue;
        const p = m.pos;
        const idx = m.idx;
        for (let q = 0; q + 2 < idx.length; q += 3) {
          const a = idx[q] * 3; const b = idx[q + 1] * 3; const c = idx[q + 2] * 3;
          const ax = p[a] + ox; const ay = p[a + 1] + oy; const az = p[a + 2] + oz;
          const bx = p[b] + ox; const by = p[b + 1] + oy; const bz = p[b + 2] + oz;
          const cx = p[c] + ox; const cy = p[c + 1] + oy; const cz = p[c + 2] + oz;
          if (isDeck && Math.min(ay, by, cy) > lowAt(ax, az) + 3.5) {
            scanTriangle(grid, ax, ay, az, bx, by, bz, cx, cy, cz, (cell) => { deck[cell] = 1; });
            continue;
          }
          if (k === undefined) continue;
          if (want === C_BUILDING && m.material !== 'plot') {
            scanTriangle(grid, ax, ay, az, bx, by, bz, cx, cy, cz, (cell) => { cls[cell] = C_BUILDING; });
            continue;
          }
          scanTriangle(grid, ax, ay, az, bx, by, bz, cx, cy, cz, (cell, y) => {
            cls[cell] = want;
            if (HAS_HEIGHT.has(want)) height[cell] = y;
          });
        }
      }
    }
  }
  // kit landmarks are built by recipes in the game: their footprints, bodies, walls and ring blocks are buildings
  const lmFile = path.join(o.tiles, 'landmarks.json');
  const landmarks = fs.existsSync(lmFile) ? (readJson(lmFile).landmarks ?? []) : [];
  const fillRing = (ring, k) => scanPolygon(grid, ring, (c) => { if (k === C_BUILDING || cls[c] !== C_BUILDING) cls[c] = k; });
  for (const lm of landmarks) {
    const kit = lm.kit;
    if (!kit || !Array.isArray(lm.pos)) continue;
    const [lx, , lz] = lm.pos;
    const w = (r) => r.map(([x, z]) => [lx + x, lz + z]);
    if (kit.pad?.ring) fillRing(w(kit.pad.ring), C_PAVED);
    if (Array.isArray(kit.footprint) && kit.footprint.length > 2) fillRing(w(kit.footprint), C_BUILDING);
    for (const b of kit.body ?? []) if (b.length > 2) fillRing(w(b), C_BUILDING);
    for (const b of kit.blocks ?? []) if (Array.isArray(b?.ring) && b.ring.length > 2) fillRing(w(b.ring), C_BUILDING);
    // (P2-364) the buildings inside a fort's walls, built by their recipes in the game
    for (const b of kit.interior ?? []) if (Array.isArray(b?.ring) && b.ring.length > 2) fillRing(w(b.ring), C_BUILDING);
    for (const s of kit.sectors ?? []) {
      const ring = [];
      const n = Math.max(4, Math.ceil(Math.abs(s.a1 - s.a0) / 2));
      for (let q = 0; q <= n; q++) { const t = ((s.a0 + ((s.a1 - s.a0) * q) / n) * Math.PI) / 180; ring.push([lx + s.r1 * Math.sin(t), lz - s.r1 * Math.cos(t)]); }
      for (let q = n; q >= 0; q--) { const t = ((s.a0 + ((s.a1 - s.a0) * q) / n) * Math.PI) / 180; ring.push([lx + s.r0 * Math.sin(t), lz - s.r0 * Math.cos(t)]); }
      fillRing(ring, C_BUILDING);
    }
    for (const wl of kit.walls ?? []) {
      const pts = (wl.pts ?? []).map((p) => [lx + p[0], lz + p[2]]);
      for (let q = 1; q < pts.length; q++) disc(pts[q - 1], pts[q], 4, (c) => { cls[c] = C_BUILDING; });
    }
  }
  function disc(a, b, r, fn) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(L / 0.5));
    for (let s = 0; s <= n; s++) {
      const x = a[0] + ((b[0] - a[0]) * s) / n;
      const z = a[1] + ((b[1] - a[1]) * s) / n;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const i = Math.floor(x + dx - grid.x0);
        const j = Math.floor(z + dz - grid.z0);
        if (i >= 0 && j >= 0 && i < grid.w && j < grid.h) fn(j * grid.w + i);
      }
    }
  }
  log(`classes in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // the plot pass: parked vehicles, booths and props, walls and fences (tile metres in plots/<id>.json)
  const blocked = new Uint8Array(N);
  let obstacles = 0;
  for (const t of index.tiles) {
    const f = path.join(o.tiles, 'plots', `${t.id}.json`);
    if (!fs.existsSync(f)) continue;
    const rec = readJson(f);
    const ox = t.x * size; const oz = t.z * size;
    for (const p of rec.p ?? []) {
      const r = VEHICLES.has(p[0]) ? 3 : 1.5;
      disc([ox + p[1], oz + p[3]], [ox + p[1], oz + p[3]], r, (c) => { blocked[c] = 1; });
      obstacles++;
    }
    for (const wl of rec.w ?? []) {
      const flat = wl[1];
      for (let q = 3; q + 2 < flat.length; q += 3) disc([ox + flat[q - 3], oz + flat[q - 1]], [ox + flat[q], oz + flat[q + 2]], 1, (c) => { blocked[c] = 1; });
      obstacles++;
    }
  }
  log(`${obstacles} plot obstacles`);

  const field = (fn) => {
    const d = distanceField(grid, fn);
    for (let c = 0; c < N; c++) d[c] = Math.max(0, d[c] - 0.5);
    return d;
  };
  const roadDist = field((c) => cls[c] === C_WALK || cls[c] === C_ROAD || cls[c] === C_MEDIAN);
  const carDist = field((c) => cls[c] === C_ROAD);
  const buildDist = field((c) => cls[c] === C_BUILDING);
  const lawnEdge = field((c) => cls[c] !== C_GREEN);
  const overheadDist = field((c) => deck[c] === 1);
  const waterDist = field((c) => cls[c] === C_WATER);
  log(`distance fields in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // OSM trees
  const osm = [];
  if (fs.existsSync(o.osm)) {
    const data = readJson(o.osm);
    const nodes = new Map();
    for (const e of data.elements) if (e.type === 'node') nodes.set(e.id, e);
    const sp = (t) => speciesOf(t?.species) ?? speciesOf(t?.genus) ?? speciesOf(t?.['species:en']) ?? speciesOf(t?.taxon) ?? null;
    for (const e of data.elements) {
      if (e.type === 'node' && e.tags?.natural === 'tree') {
        const [x, z] = toWorld(e.lat, e.lon);
        osm.push({ x, z, species: sp(e.tags) });
      } else if (e.type === 'way' && e.tags?.natural === 'tree_row') {
        const pts = e.nodes.map((n) => nodes.get(n)).filter(Boolean).map((n) => toWorld(n.lat, n.lon));
        for (let q = 1; q < pts.length; q++) {
          const [ax, az] = pts[q - 1]; const [bx, bz] = pts[q];
          const L = Math.hypot(bx - ax, bz - az);
          for (let s = q === 1 ? 0 : 9; s < L; s += 9) osm.push({ x: ax + ((bx - ax) * s) / L, z: az + ((bz - az) * s) / L, species: sp(e.tags) });
        }
      }
    }
  }
  const inGrid = (x, z) => x >= grid.x0 && z >= grid.z0 && x < grid.x0 + grid.w && z < grid.z0 + grid.h;
  const { areas, ids, areaOf } = loadAreas(toWorld, off);
  const inp = { grid, cls, height, roadDist, carDist, buildDist, lawnEdge, overheadDist, waterDist, blocked, areaOf, areas, osm: osm.filter((p) => inGrid(p.x, p.z)), seed: 37 };
  const plan = makePlan(inp);
  const checks = checkPlan(inp, plan);
  log(`plan in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${plan.trees.length} trees, ${plan.bushes.length} bushes; ${JSON.stringify(plan.stats)}`);
  const bad = Object.entries(checks).filter(([, v]) => v > 0);
  log(`checks: ${JSON.stringify(checks)}${bad.length ? ` (NOT ZERO: ${bad.map(([k]) => k).join(', ')})` : ' (all zero)'}`);

  // the exact check on the tile triangles (a footway narrower than a grid cell can slip between cell centres): a
  // trunk within 0.35 m of a road, footway or building triangle, or a bush on one, is dropped
  const exact = exactFilter(tiles, size, plan);
  log(`exact check dropped ${exact.trees} trees and ${exact.bushes} bushes`);
  // a median built as a wall (P2-159, harness/data/median_walls.json; Street View 06: dusty soil and litter, neem
  // trees and palms, no planted shrubs): no median shrubs inside its box (its trees come with the median kit, P2-160)
  // (the stretch between the wall's two ends on the signed map, tools/bake/mesh/medianwalls.ts; only shrubs within 12 m
  // of the walled street's centre lines, so a planted median of a side street in the paint zone keeps its shrubs)
  const walls = readWalls(ROOT);
  if (walls.length) {
    const n0 = plan.bushes.length;
    const onWall = (b) => walls.some((w) => {
      const x = b.x - off[0];
      const z = b.z - off[1];
      return x >= w.box.minX && x <= w.box.maxX && z >= w.box.minZ && z <= w.box.maxZ && distToLines(w.lines, x, z) <= 12;
    });
    plan.bushes = plan.bushes.filter((b) => b.by !== 'median' || !onWall(b));
    log(`median walls: ${n0 - plan.bushes.length} median shrubs left out on ${walls.length} wall medians`);
    const grown = wallMedianPlanting(walls, grid, cls, carDist, overheadDist, off, plan, triIndex(tiles, size));
    log(`median walls: ${grown.trees} trees and ${grown.bushes} shrubs grown in the wall medians (P2-310)`);
    // the same exact check on them, the median's own triangles (its wall and its planted top) allowed (a trunk within 0.4 m of the carriageway leaves)
    const again = exactFilter(tiles, size, plan, new Set(['median', 'planter']));
    log(`median walls: the exact check dropped ${again.trees} trees and ${again.bushes} shrubs of them`);
  }

  // the zone-fit check (P2-121): every tree is of a species its zone plants, no layout study fact broken
  const zoneFit = plantZoneFit(ROOT, index.stage ?? 'pilot', plan.trees, SPECIES.map((s) => s.id), off);
  if (zoneFit) {
    checks.zone_fit = zoneFit.failures;
    checks.zone_facts = zoneFit.facts.failures;
    log(fitLine(zoneFit));
  }

  // crown and shrub forms (P2-436): look-alike neighbours take different forms; every shrub its own width
  const tForm = assignForms(plan.trees.map((t) => ({ k: t.s, x: t.x, z: t.z, h: t.h, spread: t.r / t.h })));
  const bWide = plan.bushes.map((b) => widthOf(b.x, b.z));
  const bForm = assignForms(plan.bushes.map((b, i) => ({ k: b.k, x: b.x, z: b.z, h: b.h, spread: bWide[i] })), { seed: 29 });
  plan.trees.forEach((t, i) => { t.form = tForm[i]; });
  plan.bushes.forEach((b, i) => { b.form = bForm[i]; b.wide = bWide[i]; });

  // per tile output
  const r2 = (v) => Math.round(v * 100) / 100;
  const originY = {};
  for (const t of index.tiles) originY[`${t.x}_${t.z}`] = t.origin[1];
  const out = {};
  const slot = (x, z) => {
    const id = `${Math.floor(x / size)}_${Math.floor(z / size)}`;
    if (!(id in originY)) return null;
    out[id] ??= { t: [], b: [] };
    return { ox: Math.floor(x / size) * size, oy: originY[id], oz: Math.floor(z / size) * size, rec: out[id] };
  };
  for (const t of plan.trees) {
    const s = slot(t.x, t.z);
    if (s) s.rec.t.push([t.s, r2(t.x - s.ox), r2(t.y - s.oy), r2(t.z - s.oz), Math.round(t.yaw * 100) / 100, r2(t.h), r2(t.r), t.form]);
  }
  for (const b of plan.bushes) {
    const s = slot(b.x, b.z);
    if (s) s.rec.b.push([b.k, r2(b.x - s.ox), r2(b.y - s.oy), r2(b.z - s.oz), Math.round(b.yaw * 100) / 100, r2(b.h), b.form, b.wide]);
  }
  const summary = {
    bakeHash: index.bakeHash,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
    trees: plan.trees.length,
    bushes: plan.bushes.length,
    stats: plan.stats,
    checks,
    species: Object.fromEntries(SPECIES.map((s, i) => [s.id, plan.trees.filter((t) => t.s === i).length])),
    byArea: {},
  };
  for (const t of plan.trees) { const a = ids[areaOf(t.x, t.z)]; summary.byArea[a] = (summary.byArea[a] ?? 0) + 1; }
  // canopy share seen from above in the open lawn precincts (verifier target about 30 to 40 percent at India Gate)
  summary.canopy = canopyShare(grid, plan.trees, areaOf, ids, ['profile:india_gate_kartavya_path', 'profile:cp_inner_circle']);
  log(`canopy share: ${JSON.stringify(summary.canopy)}`);
  const rep = path.join(ROOT, 'harness', 'reports', 'map', 'vegetation');
  fs.mkdirSync(rep, { recursive: true });
  fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify(summary, null, 1));
  await preview(path.join(rep, o.near ? `top_${o.near.join('_')}.png` : 'top.png'), grid, cls, plan, o.near);
  if (o.dry) return summary;
  if (bad.length) throw new Error(`vegetation: placement checks not zero: ${JSON.stringify(checks)}`);
  fs.rmSync(o.out, { recursive: true, force: true });
  fs.mkdirSync(o.out, { recursive: true });
  const counts = {};
  for (const [id, rec] of Object.entries(out)) {
    fs.writeFileSync(path.join(o.out, `${id}.json`), JSON.stringify(rec));
    counts[id] = rec.t.length + rec.b.length;
  }
  fs.writeFileSync(path.join(o.out, 'index.json'), JSON.stringify({
    _doc: 'Vegetation by area (P2-037, tools/vegetation/build.mjs; do not edit by hand). tiles: id -> item count of <id>.json, whose t = trees [species, x, y, z, yaw, height, crown radius, form] and b = bushes and hedges [kind, x, y, z, yaw, height, form, width factor] (form and width: tools/vegetation/forms.ts, P2-436), tile metres from the tile origin (x * size, origin y, z * size). species and bushes: the tables of tools/vegetation/model.ts, in index order. bakeHash: the tile set it was planted on.',
    version: 1,
    bakeHash: index.bakeHash,
    size,
    species: SPECIES,
    bushes: BUSHES,
    tiles: counts,
  }, null, 1));
  log(`wrote ${Object.keys(counts).length} tile files in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return summary;
}

/**
 * The wall median's own planting (P2-310, owner 2026-11-22 note 2 and his photo 02, Street View of Netaji Subhash
 * Marg, October 2025: a red-painted median wall thick with neem trees, palms and shrubs growing in its dusty soil). On
 * the median's cells (0.5 m or more from the carriageway on a 1 m grid, no deck overhead) of each wall's stretch,
 * binned per metre along the street: a row of trees down its middle at uneven steps of 8 to 13 m (mostly neem, now and
 * then a jamun or a young peepal, each its own size); where the median is wider than about 6 m a second tree half way
 * between two of the row, off to one side and the other in turn (never a straight double avenue); a clump of two to
 * four shrubs half way between two trees of the row; and shrubs along both walls' insides every 3 to 6 m in ones,
 * twos and threes, gaps left at random (round 2, verifier: "too thin against photo 02"). The palms of the photo wait
 * for a palm mesh (no palm species yet, DEFERRED.md). Laid after the general checks, which count a median as road;
 * these keep their own rules here (exactFilter with the median's top allowed). Seeded.
 */
function wallMedianPlanting(walls, grid, cls, carDist, overheadDist, off, plan, tri) {
  let seed = 0x310;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const speciesAt = (r) => SPECIES.findIndex((x) => x.id === (r < 0.72 ? 'neem' : r < 0.86 ? 'jamun' : 'peepal'));
  const shrubs = ['karonda', 'oleander', 'hibiscus', 'karonda'].map((id) => BUSHES.findIndex((b) => b.id === id)).filter((k) => k >= 0);
  let trees = 0;
  let bushes = 0;
  // (a tree off the middle, or on a narrow median, is never a young one: its crown would hang low over the lane)
  const tree = (p, scale = 1, side = false) => {
    const sp = speciesAt(rnd());
    const S = SPECIES[sp];
    const young = !side && rnd() < 0.3;
    const h = (young ? S.h[0] * (0.6 + 0.2 * rnd()) : S.h[0] + rnd() * (S.h[1] - S.h[0])) * scale;
    const r = (S.crown[0] + rnd() * (S.crown[1] - S.crown[0])) * (young ? 0.65 : 1) * scale;
    plan.trees.push({ s: sp, x: p.x, z: p.z, y: p.y, yaw: rnd() * Math.PI * 2, h, r, by: 'median' });
    trees++;
  };
  const shrub = (q, spread) => {
    const kind = shrubs[Math.floor(rnd() * shrubs.length)];
    const B = BUSHES[kind];
    // off the cell's middle, never nearer the carriageway than 0.4 m
    const j = Math.max(0, Math.min(spread, 2 * (q.d - 0.9)));
    plan.bushes.push({ k: kind, x: q.x + (rnd() - 0.5) * j, z: q.z + (rnd() - 0.5) * j, y: q.y, yaw: rnd() * Math.PI * 2, h: B.h[0] + rnd() * (B.h[1] - B.h[0]) * 0.85, by: 'median' });
    bushes++;
  };
  for (const w of walls) {
    const line = w.lines[0];
    if (!line || line.length < 2) continue;
    const a = line[0];
    const b = line[line.length - 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const ux = (b.x - a.x) / L;
    const uz = (b.z - a.z) / L;
    // the median's cells along the street, binned per metre: every cell with its offset across (v) and its distance to
    // the carriageway (d); `mid` the bin's most central cell
    const bins = new Map();
    const i0 = Math.max(0, Math.floor((w.box.minX + off[0] - grid.x0) / grid.res));
    const i1 = Math.min(grid.w - 1, Math.floor((w.box.maxX + off[0] - grid.x0) / grid.res));
    const j0 = Math.max(0, Math.floor((w.box.minZ + off[1] - grid.z0) / grid.res));
    const j1 = Math.min(grid.h - 1, Math.floor((w.box.maxZ + off[1] - grid.z0) / grid.res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * grid.w + i;
      // the wall median's top is the tiles' `planter` (class C_WALK) between two strips of `median` kerb (C_MEDIAN)
      if ((cls[c] !== C_MEDIAN && cls[c] !== C_WALK) || carDist[c] < 0.5 || overheadDist[c] < 8) continue;
      const x = grid.x0 + (i + 0.5) * grid.res;
      const z = grid.z0 + (j + 0.5) * grid.res;
      if (distToLines(w.lines, x - off[0], z - off[1]) > 12) continue;
      const top = tri.top(x, z, BED);
      if (top === null) continue;
      const u = Math.floor((x - off[0]) * ux + (z - off[1]) * uz);
      const v = -(x - off[0]) * uz + (z - off[1]) * ux;
      const cell = { x, z, y: top, d: carDist[c], v };
      const got = bins.get(u);
      if (!got) bins.set(u, { mid: cell, cells: [cell] });
      else {
        got.cells.push(cell);
        if (cell.d > got.mid.d) got.mid = cell;
      }
    }
    // the cell of bin u nearest offset `v`, at least `dmin` from the carriageway
    const near = (u, v, dmin) => {
      const bn = bins.get(u);
      if (!bn) return null;
      let best = null;
      for (const q of bn.cells) if (q.d >= dmin && (!best || Math.abs(q.v - v) < Math.abs(best.v - v))) best = q;
      return best;
    };
    // a narrow wall's top across point p (tile triangles, 5 cm steps): its middle {x, y, z} and its width w, or null
    const across = (p0) => {
      const nx = -uz;
      const nz = ux;
      // (the grid cell's centre may lie off a wall under a metre wide: the nearest point of its top within a metre)
      let p = null;
      for (let t = 0; t <= 1 && !p; t += 0.05) {
        for (const sg of t ? [-1, 1] : [1]) {
          const q = { x: p0.x + nx * sg * t, z: p0.z + nz * sg * t };
          if (tri.top(q.x, q.z, BED) !== null) { p = q; break; }
        }
      }
      if (!p) return null;
      const y0 = tri.top(p.x, p.z, BED);
      const reach = (sgn) => {
        let t = 0;
        while (t < 2) {
          const yy = tri.top(p.x + nx * sgn * (t + 0.05), p.z + nz * sgn * (t + 0.05), BED);
          if (yy === null || yy < y0 - 0.2) break;
          t += 0.05;
        }
        return t;
      };
      const a = reach(-1);
      const b = reach(1);
      const m = (b - a) / 2;
      const x = p.x + nx * m;
      const z = p.z + nz * m;
      const y = tri.top(x, z, BED);
      return y === null ? null : { x, z, y, w: a + b };
    };
    const us = [...bins.keys()].sort((p, q) => p - q);
    let next = -Infinity;
    let last = null;
    let side = rnd() < 0.5 ? -1 : 1;
    for (const u of us) {
      if (u < next) continue;
      const p = bins.get(u).mid;
      // a bare wall under about 1.2 m wide (south of the crossing): the wall's own top, centred across it; a top under
      // 0.6 m is a kerb cap with no soil (most of it, 0.25 to 0.5 m), left bare
      if (p.d < 0.6) {
        const c = across(p);
        if (!c || c.w < 0.6) { next = u + 1; continue; }
        // a mature tree now and then on the wall's middle line (its trunk 0.25 m in from each edge; never a young one,
        // whose low crown would hang over the lanes), and between trees one or two shrubs on its top every 4 to 7 m,
        // each a low one, so it spills over the wall's edges a little as in photo 02
        if (c.w >= 1.0 && (!last || u - last.u >= 13 + rnd() * 6)) {
          tree(c, 1, true);
          plan.trees[plan.trees.length - 1].narrow = true;
          last = { u };
        } else {
          const n = 1 + Math.floor(rnd() * 2);
          for (let k = 0; k < n; k++) {
            const kind = shrubs[Math.floor(rnd() * shrubs.length)];
            const B = BUSHES[kind];
            plan.bushes.push({ k: kind, x: c.x + ux * (k - (n - 1) / 2) * 0.9, z: c.z + uz * (k - (n - 1) / 2) * 0.9, y: c.y, yaw: rnd() * Math.PI * 2, h: B.h[0] * (0.75 + 0.2 * rnd()), by: 'median' });
            bushes++;
          }
        }
        next = u + 4 + rnd() * 3;
        continue;
      }
      // (a median a metre and a half wide still grows its trees, as in photo 02: the exact check keeps each trunk 0.4 m
      // in from the top's edges; only a wide one grows young trees, whose low crowns would hang over the lane)
      tree(p, 1, p.d < 3.0);
      if (last) {
        const mu = Math.round((last.u + u) / 2);
        const mid = bins.get(mu)?.mid;
        // a clump of shrubs half way back to the tree before, on the middle cells, a metre or so apart, never in a line
        const n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const q = bins.get(mu + Math.round((k - (n - 1) / 2) * 1.3))?.mid;
          if (q && q.d >= 0.5) shrub(q, 0.9);
        }
        // on a wide median a second tree half way, off to one side (each side in turn)
        if (mid && mid.d >= 3.0) {
          const q = near(mu, mid.v + side * (mid.d - 1.6), 1.5);
          if (q) tree(q, 0.9, true);
          side = -side;
        }
      }
      last = { u };
      next = u + 8 + rnd() * 5;
    }
    // shrubs along the inside of both walls, every 3 to 6 m, in ones, twos and threes, some gaps
    for (const sgn of [-1, 1]) {
      let at = us.length ? us[0] + rnd() * 4 : 0;
      const lastU = us.length ? us[us.length - 1] : 0;
      while (at < lastU) {
        const u = Math.round(at);
        at += 3 + rnd() * 3;
        const mid = bins.get(u)?.mid;
        if (!mid || mid.d < 1.6 || rnd() < 0.2) continue;
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const q = near(u + k - Math.floor(n / 2), mid.v + sgn * (mid.d - 1.0), 0.8);
          if (q) shrub(q, 0.5);
        }
      }
    }
  }
  return { trees, bushes };
}

/** Share of each named area's ground (2 m samples, buildings counted) under a tree crown. */
function canopyShare(grid, trees, areaOf, ids, names) {
  const want = new Map(names.map((n) => [ids.indexOf(n), n]).filter(([k]) => k >= 0));
  const R = 2;
  const w = Math.ceil(grid.w / R); const h = Math.ceil(grid.h / R);
  const cov = new Uint8Array(w * h);
  for (const t of trees) {
    const r = t.r / R;
    const ic = (t.x - grid.x0) / R; const jc = (t.z - grid.z0) / R;
    for (let j = Math.floor(jc - r); j <= jc + r; j++) for (let i = Math.floor(ic - r); i <= ic + r; i++) {
      if (i >= 0 && j >= 0 && i < w && j < h && (i + 0.5 - ic) ** 2 + (j + 0.5 - jc) ** 2 <= r * r) cov[j * w + i] = 1;
    }
  }
  const tot = {}; const hit = {};
  // area per 10 m block (the area lookup is a polygon test), samples within
  for (let J = 0; J < h; J += 5) for (let I = 0; I < w; I += 5) {
    const k = areaOf(grid.x0 + (I + 2.5) * R, grid.z0 + (J + 2.5) * R);
    const n = want.get(k);
    if (!n) continue;
    for (let j = J; j < Math.min(h, J + 5); j++) for (let i = I; i < Math.min(w, I + 5); i++) {
      tot[n] = (tot[n] ?? 0) + 1;
      hit[n] = (hit[n] ?? 0) + cov[j * w + i];
    }
  }
  return Object.fromEntries(Object.keys(tot).map((n) => [n, Math.round((hit[n] / tot[n]) * 1000) / 1000]));
}

const HARD = new Set(['road', 'parking', 'gore', 'joint', 'median', 'footpath', 'chowk', 'kerb', 'walkway', 'planter', 'building', 'plot', 'landmark', 'landmark_red', 'wallbase', 'railbed', 'platform']);
const SOLID = new Set(['building', 'plot', 'landmark', 'landmark_red', 'wallbase']);

/** The wall median's top and its kerb strips (tile materials), where its own planting stands (P2-310). */
const BED = new Set(['planter', 'median']);

/**
 * The hard triangles of the tiles, bucketed per 4 m: `hit(x, y, z, dy)` the material of the one under (x, z) within dy
 * of height y (a solid one anywhere over y - dy), else null; `top(x, z, mats)` the highest y of a triangle of `mats`
 * under (x, z), else null.
 */
function triIndex(tiles, size) {
  const byTile = new Map();
  for (const { t, tile } of tiles) byTile.set(`${t.x}_${t.z}`, tile);
  const buckets = new Map();
  const cellsOf = (id) => {
    if (buckets.has(id)) return buckets.get(id);
    const tile = byTile.get(id);
    const cells = new Map();
    if (tile) {
      const [ox, oy, oz] = tile.origin;
      for (const m of tile.meshes) {
        if (!HARD.has(m.material)) continue;
        const p = m.pos;
        for (let q = 0; q + 2 < m.idx.length; q += 3) {
          const a = m.idx[q] * 3; const b = m.idx[q + 1] * 3; const c = m.idx[q + 2] * 3;
          const tri = [m.material, p[a] + ox, p[a + 1] + oy, p[a + 2] + oz, p[b] + ox, p[b + 1] + oy, p[b + 2] + oz, p[c] + ox, p[c + 1] + oy, p[c + 2] + oz];
          const i0 = Math.floor(Math.min(tri[1], tri[4], tri[7]) / 4); const i1 = Math.floor(Math.max(tri[1], tri[4], tri[7]) / 4);
          const j0 = Math.floor(Math.min(tri[3], tri[6], tri[9]) / 4); const j1 = Math.floor(Math.max(tri[3], tri[6], tri[9]) / 4);
          if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4000) continue;
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
            const k = `${i},${j}`;
            const l = cells.get(k);
            if (l) l.push(tri); else cells.set(k, [tri]);
          }
        }
      }
    }
    buckets.set(id, cells);
    return cells;
  };
  // every triangle under (x, z) with its height there
  const under = (x, z, fn) => {
    const cells = cellsOf(`${Math.floor(x / size)}_${Math.floor(z / size)}`);
    for (const t of cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) {
      const [mat, ax, ay, az, bx, by, bz, cx, cy, cz] = t;
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      if (fn(mat, ay + u * (by - ay) + v * (cy - ay))) return mat;
    }
    return null;
  };
  const hit = (x, y, z, dy) => under(x, z, (mat, ty) => (SOLID.has(mat) ? ty > y - dy : Math.abs(ty - y) < dy));
  const top = (x, z, mats) => {
    let best = null;
    under(x, z, (mat, ty) => { if (mats.has(mat) && (best === null || ty > best)) best = ty; return false; });
    return best;
  };
  return { hit, top };
}

/** Drops plants whose trunk (or bush foot) lies on a hard triangle of its own tile (tools/vegetation/pilot_vegetation.test.mjs checks the same). */
function exactFilter(tiles, size, plan, allow = new Set()) {
  const { hit } = triIndex(tiles, size);
  const before = { trees: plan.trees.length, bushes: plan.bushes.length };
  // a trunk keeps 0.4 m off every hard triangle; on an allowed raised bed (a wall median's top, P2-310) its own radius
  // (0.2 m) off the carriageway below the bed's wall is enough
  plan.trees = plan.trees.filter((t) => {
    // on an allowed raised bed (a wall median's top, P2-310): the trunk stands 0.4 m in from the bed's edge, every sample
    // on the bed's own top (within 0.3 m of the trunk's foot: the carriageway lies 0.45 m or more under it and was read
    // as a hit within 1 m, which dropped most of the median's trees in round 1)
    // (a bare narrow wall, south of the crossing: 0.25 m)
    if (allow.size && allow.has(hit(t.x, t.y, t.z, 0.3))) {
      const r = t.narrow ? 0.25 : 0.4;
      return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => allow.has(hit(t.x + dx, t.y, t.z + dz, 0.3)));
    }
    return ![[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([dx, dz]) => { const m = hit(t.x + dx, t.y, t.z + dz, 1.0); return m && !allow.has(m); });
  });
  plan.bushes = plan.bushes.filter((b) => { const m = hit(b.x, b.y, b.z, 0.6); return !m || m === 'median' || allow.has(m); });
  return { trees: before.trees - plan.trees.length, bushes: before.bushes - plan.bushes.length };
}

/** A top view: classes in muted colours, trees as discs of their crown, bushes as dots (0.5 m a pixel near, 2 m whole). */
async function preview(file, grid, cls, plan, near) {
  const R = near ? 0.5 : 2;
  const [cx, cz, cr] = near ?? [grid.x0 + grid.w / 2, grid.z0 + grid.h / 2, Math.max(grid.w, grid.h) / 2];
  const x0 = cx - cr; const z0 = cz - cr;
  const W = Math.round((2 * cr) / R);
  const px = Buffer.alloc(W * W * 3);
  const COL = { [C_OPEN]: [190, 175, 140], [C_GREEN]: [140, 175, 110], [C_PAVED]: [210, 190, 170], [C_WATER]: [90, 120, 160], [C_WALK]: [215, 210, 200], [C_MEDIAN]: [150, 160, 120], [C_ROAD]: [95, 95, 95], [C_BUILDING]: [50, 45, 45] };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * R; const z = z0 + (j + 0.5) * R;
    const ci = Math.floor(x - grid.x0); const cj = Math.floor(z - grid.z0);
    const k = ci >= 0 && cj >= 0 && ci < grid.w && cj < grid.h ? cls[cj * grid.w + ci] : 0;
    const col = COL[k] ?? [30, 30, 30];
    const q = (j * W + i) * 3;
    px[q] = col[0]; px[q + 1] = col[1]; px[q + 2] = col[2];
  }
  const dot = (x, z, r, col, a) => {
    const ri = Math.max(1, r / R);
    const ic = (x - x0) / R; const jc = (z - z0) / R;
    for (let j = Math.floor(jc - ri); j <= jc + ri; j++) for (let i = Math.floor(ic - ri); i <= ic + ri; i++) {
      if (i < 0 || j < 0 || i >= W || j >= W || (i - ic) ** 2 + (j - jc) ** 2 > ri * ri) continue;
      const q = (j * W + i) * 3;
      for (let k = 0; k < 3; k++) px[q + k] = Math.round(px[q + k] * (1 - a) + col[k] * a);
    }
  };
  for (const t of plan.trees) dot(t.x, t.z, t.r, t.by === 'osm' ? [20, 90, 30] : [40, 110, 40], 0.55);
  for (const t of plan.trees) dot(t.x, t.z, 0.6, [80, 50, 20], 1);
  for (const b of plan.bushes) dot(b.x, b.z, 0.6, BUSHES[b.k].flower ? [200, 60, 140] : [30, 70, 25], 1);
  await sharp(px, { raw: { width: W, height: W, channels: 3 } }).png().toFile(file);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildVegetation().catch((e) => { console.error(e); process.exit(1); });
}
