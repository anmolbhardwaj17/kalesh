// Plot edges and lived-in ground (P2-038): the driver. Reads a baked tile folder (KTL1 tiles and index.json), the OSM
// extract of the pilot (data/pilot_centre/osm.json), the area outlines (harness/data/areas/areas.geojson) and the
// rules (harness/data/plot_edges.json); writes into the tile folder:
//   plots/<id>.json   per tile: parked vehicles, stands, booths, gates, huts, pumps and site props; walls, fences,
//                     railings, hedges and hoardings as polylines; car park lines (tile metres, y from the ground);
//   plots.json        the index of those files and the cover image's frame;
//   plots_cover.bin   one raw RGBA8 image over the whole tile set, 2 m a pixel: R the ground cover of the area, G the
//                     distance to the road edge, B the distance to the buildings, A the signed distance to a car park
//                     (game/world/plots/ground_cover.gdshader reads it);
// and a report harness/reports/map/plots/summary.json (counts, lane refusals, frontage coverage per area).
// Run after a whole bake: npm run plots [-- --tiles <folder>]. A bake that rewrites the tiles runs it too (main.ts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { geoToWorld } from '../geo/projection.ts';
import { CL_BUILDING, CL_GREEN, CL_OPEN, CL_ROAD, CL_WALK, CL_WATER, cellOf, distanceField, makeGrid, scanPolygon, scanTriangle, inRing } from './raster.ts';
import { boundaryRuns, joinRuns, simplify } from './edges.ts';
import { DRIVEN, footprintOf, makePlan, reachField, ruleOf } from './plan.ts';
import { dropByZone, fitLine, plotZoneFit } from '../bake/areas/zonefit_io.mjs';
import { dressInput, tileExtras } from './dress_input.mjs';
import { metricLines, writeDress } from './dress_write.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const COVER_RES = 2;
/** Cells a paved street's ground reaches from its faces (m): the widest Chandni Chowk front is about 9 m off its faces. */
export const STREET_REACH_M = 14;
/** ... and only on ground this near a building (m): the walk to the fronts, not an open lot beside the street (P2-310:
 * 14, was 7; the Chowk's open ground runs up to 13 m to its fronts and 7 left a blotch of the area's pavers in it). */
export const STREET_FRONT_M = 14;

/** A street's `front_walk` checked ({step, minDepth, height, tactile}: m from the paved edge to the step, the least
 * depth, the height), or null when it has none. Problems throw. */
export function frontWalkOf(s) {
  const f = s.front_walk;
  if (f === undefined || f === null) return null;
  if (!(f.step >= 0.5 && f.step <= 3) || !(f.min_depth >= 1 && f.min_depth <= 6) || !(f.height > 0 && f.height <= 0.3)) throw new Error(`street_surfaces.json ${s.id}: front_walk needs step 0.5 to 3 m, min_depth 1 to 6 m and height up to 0.3 m`);
  return { step: f.step, minDepth: f.min_depth, height: f.height, tactile: f.tactile === true };
}

/** The streets paved from wall to wall (harness/data/street_surfaces.json, P2-159): tile material -> 1-based number, and each number's cover. */
export function streetCovers(root = ROOT) {
  const file = path.join(root, 'harness', 'data', 'street_surfaces.json');
  const byMaterial = new Map();
  const covers = [];
  // a street's raised walk along its fronts (P2-310, `front_walk`: step, min_depth, height in m, tactile), or null
  const walks = [];
  if (!fs.existsSync(file)) return { byMaterial, covers, walks };
  for (const s of JSON.parse(fs.readFileSync(file, 'utf8')).streets ?? []) {
    if (byMaterial.has(s.material)) continue;
    covers.push(s.cover);
    walks.push(frontWalkOf(s));
    byMaterial.set(s.material, covers.length);
  }
  return { byMaterial, covers, walks };
}

/**
 * The ground of the paved streets on the 1 m class grid: a cell holds its street's number when the street's faces
 * cover it, or when it is open ground or a walk a walk of at most `reach` cells (4-neighbour) from those faces that
 * never steps on a road, a building, a lawn or water, nor on a cell more than `nearBuild` m from a building (the strip
 * between the faces and the fronts, never out into an open lot or a forecourt, where the paving ends at the faces' own
 * straight edge). `buildDist` (m to the nearest building cell) may be null: no such limit. 0 elsewhere. Pure.
 */
export function streetGround(grid, cls, pavedCell, reach, buildDist = null, nearBuild = Infinity) {
  const N = grid.w * grid.h;
  const out = new Uint8Array(N);
  const dist = new Uint8Array(N).fill(255);
  let frontier = [];
  for (let c = 0; c < N; c++) if (pavedCell[c]) { out[c] = pavedCell[c]; dist[c] = 0; frontier.push(c); }
  for (let d = 1; d <= reach && frontier.length; d++) {
    const next = [];
    for (const c of frontier) {
      const i = c % grid.w;
      const j = (c - i) / grid.w;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di; const b = j + dj;
        if (a < 0 || b < 0 || a >= grid.w || b >= grid.h) continue;
        const q = b * grid.w + a;
        if (dist[q] <= d || (cls[q] !== CL_OPEN && cls[q] !== CL_WALK)) continue;
        if (buildDist && buildDist[q] > nearBuild) continue;
        dist[q] = d;
        out[q] = out[c];
        next.push(q);
      }
    }
    frontier = next;
  }
  return out;
}
const CLASS_OF = {
  ground: CL_OPEN, forecourt: CL_OPEN, pad: CL_OPEN,
  lawn: CL_GREEN, bed: CL_GREEN, moat: CL_GREEN,
  water: CL_WATER,
  walkway: CL_WALK, footpath: CL_WALK, chowk: CL_WALK, kerb: CL_WALK, planter: CL_WALK, platform: CL_WALK,
  road: CL_ROAD, parking: CL_ROAD, gore: CL_ROAD, marking: CL_ROAD, joint: CL_ROAD, median: CL_ROAD, railbed: CL_ROAD, bollard: CL_ROAD,
  plot: CL_BUILDING, building: CL_BUILDING, landmark: CL_BUILDING, landmark_red: CL_BUILDING, wallbase: CL_BUILDING,
};
const OPEN_MATS = new Set(['ground', 'forecourt', 'pad']);
/** The car roads that get street lamp poles (game/render/street_lamps.gd CLASSES): parked vehicles keep off their line. */
const LAMP_CLASSES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const GREEN_MATS = new Set(['lawn', 'bed']);

/** A copy of n float32 (or uint32) values at a byte offset (tile arrays are not 4-byte aligned in the file). */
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

/** Reads a KTL1 tile (TECH.md "Tile format (T1, KTL1)"): its header and the meshes as typed arrays. */
export function readTile(buf) {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error('not a KTL1 tile');
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  // only the meshes this pass reads (the ground, the lawns, the road surfaces and the building footprints)
  const meshes = head.meshes.filter((m) => m.material in CLASS_OF && m.material !== 'building' && m.material !== 'marking' && m.material !== 'bollard')
    .map((m) => ({ name: m.name, material: m.material, pos: f32(buf, base + m.pos, m.vertices * 3), idx: u32(buf, base + m.idx, m.indices) }));
  return { tile: { header: { origin: head.origin, tile: head.tile }, meshes }, head, base };
}

function args() {
  const a = process.argv.slice(2);
  const o = { tiles: path.join(ROOT, 'game', 'world', 'tiles'), osm: path.join(ROOT, 'data', 'pilot_centre', 'osm.json'), quiet: false };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--tiles') o.tiles = path.resolve(a[++i]);
    else if (a[i] === '--osm') o.osm = path.resolve(a[++i]);
    else if (a[i] === '--quiet') o.quiet = true;
    // a quick look at one corner while tuning: only the tiles within r of x, z; --dry writes nothing into the tile
    // folder and draws harness/reports/plots/debug_<x>_<z>.png (classes, the reach field, lots, kept and removed cars)
    else if (a[i] === '--near') o.near = a[++i].split(',').map(Number);
    else if (a[i] === '--dry') o.dry = true;
    // the street dressing by recipe (P2-013) left out: the plot pass as it was
    else if (a[i] === '--no-dress') o.noDress = true;
  }
  return o;
}

/** Runs the pass on a tile folder. Returns the summary. */
export async function buildPlots(opts = {}) {
  const o = { ...args(), ...opts };
  const t0 = Date.now();
  const log = (...m) => { if (!o.quiet) console.log('plots:', ...m); };
  const index = JSON.parse(fs.readFileSync(path.join(o.tiles, 'index.json'), 'utf8'));
  const off = index.offset ?? [0, 0];
  const size = index.size ?? 250;
  if (o.near) {
    const [nx, nz, nr] = o.near;
    index.tiles = index.tiles.filter((t) => Math.hypot((t.x + 0.5) * size - nx, (t.z + 0.5) * size - nz) <= nr + size * 0.71);
  }
  const toWorld = (lat, lon) => { const w = geoToWorld(lat, lon); return [w.x + off[0], w.z + off[1]]; };
  let tx0 = Infinity; let tx1 = -Infinity; let tz0 = Infinity; let tz1 = -Infinity;
  for (const t of index.tiles) { tx0 = Math.min(tx0, t.x); tx1 = Math.max(tx1, t.x); tz0 = Math.min(tz0, t.z); tz1 = Math.max(tz1, t.z); }
  const grid = makeGrid(tx0 * size - 20, tz0 * size - 20, (tx1 + 1) * size + 20, (tz1 + 1) * size + 20, 1);
  const N = grid.w * grid.h;
  const cls = new Uint8Array(N);
  const height = new Float32Array(N).fill(NaN);
  log(`grid ${grid.w} x ${grid.h} at ${grid.res} m, ${index.tiles.length} tiles`);

  // ---------------------------------------------------------------- tiles: classes, heights, runs, lanes
  const tiles = [];
  const extras = [];
  for (const t of index.tiles) {
    const buf = fs.readFileSync(path.join(o.tiles, t.file));
    const { tile, head, base } = readTile(buf);
    // the drive lanes (kind lane: anything with wheels), world points; the file bytes are not kept
    const L = head.lanes;
    const lanes = [];
    if (L && L.list && L.points) {
      const [ox, oy, oz] = head.origin;
      const pts = f32(buf, base + L.pts, L.points * 3);
      for (const l of L.list) {
        if (l.kind !== 'lane') continue;
        const q = [];
        for (let i = 0; i < l.count; i++) q.push([pts[(l.start + i) * 3] + ox, pts[(l.start + i) * 3 + 1] + oy, pts[(l.start + i) * 3 + 2] + oz]);
        if (q.length >= 2) lanes.push({ pts: q, half: l.widthM / 2, lamp: LAMP_CLASSES.has(l.cls), foot: Array.isArray(l.modes) && !l.modes.includes('car') });
      }
    }
    // the street dressing's own reading of the tile (P2-013): walk set triangles, markings, junction paths, doorways
    if (!o.noDress) extras.push(tileExtras(buf, head, base));
    tiles.push({ t, tile, lanes });
  }
  // coarse lowest ground (25 m), to keep flyover decks and viaducts out of the road class of the ground under them
  const CG = 25;
  const cw = Math.ceil(grid.w / CG);
  const ch = Math.ceil(grid.h / CG);
  const coarse = new Float32Array(cw * ch).fill(Infinity);
  for (const { tile } of tiles) {
    const [ox, oy, oz] = tile.header.origin;
    for (const m of tile.meshes) {
      const c = CLASS_OF[m.material];
      if (c !== CL_OPEN && c !== CL_GREEN && m.material !== 'plot') continue;
      for (let v = 0; v < m.pos.length; v += 3) {
        const i = Math.floor((m.pos[v] + ox - grid.x0) / CG);
        const j = Math.floor((m.pos[v + 2] + oz - grid.z0) / CG);
        if (i < 0 || j < 0 || i >= cw || j >= ch) continue;
        coarse[j * cw + i] = Math.min(coarse[j * cw + i], m.pos[v + 1] + oy);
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
  const lowAt = (x, z) => {
    const i = Math.min(cw - 1, Math.max(0, Math.floor((x - grid.x0) / CG)));
    const j = Math.min(ch - 1, Math.max(0, Math.floor((z - grid.z0) / CG)));
    return coarse[j * cw + i];
  };
  // streets paved from wall to wall (P2-159, harness/data/street_surfaces.json): the cells their tile material covers
  // (pavedOf: cover name by material) and, below, the open ground beside them up to the fronts take the street's cover
  const streets = streetCovers();
  const pavedOf = streets.byMaterial;
  const pavedCell = new Uint8Array(N);
  const roofY = new Float32Array(N).fill(NaN);
  // rasterise by class priority: open, green, water, walk, road, building
  const order = [CL_OPEN, CL_GREEN, CL_WATER, CL_WALK, CL_ROAD, CL_BUILDING];
  for (const want of order) {
    for (const { tile } of tiles) {
      const [ox, oy, oz] = tile.header.origin;
      for (const m of tile.meshes) {
        if (CLASS_OF[m.material] !== want) continue;
        const paved = pavedOf.has(m.material) ? pavedOf.get(m.material) : 0;
        const p = m.pos;
        const idx = m.idx;
        for (let k = 0; k + 2 < idx.length; k += 3) {
          const a = idx[k] * 3; const b = idx[k + 1] * 3; const c = idx[k + 2] * 3;
          const ay = p[a + 1] + oy; const by = p[b + 1] + oy; const cy = p[c + 1] + oy;
          const ax = p[a] + ox; const az = p[a + 2] + oz;
          if ((want === CL_WALK || want === CL_ROAD) && Math.min(ay, by, cy) > lowAt(ax, az) + 3.5) continue;
          if (want === CL_BUILDING && m.material !== 'plot') {
            // roofs and massing: the cells and their top (P2-353: a cable drop meets a wall under its roof), never the
            // ground height
            scanTriangle(grid, ax, ay, az, p[b] + ox, by, p[b + 2] + oz, p[c] + ox, cy, p[c + 2] + oz, (cell, y) => {
              cls[cell] = CL_BUILDING;
              pavedCell[cell] = 0;
              if (!(roofY[cell] >= y)) roofY[cell] = y;
            });
            continue;
          }
          scanTriangle(grid, ax, ay, az, p[b] + ox, by, p[b + 2] + oz, p[c] + ox, cy, p[c + 2] + oz, (cell, y) => {
            cls[cell] = want;
            if (want === CL_OPEN || want === CL_GREEN) height[cell] = y;
            pavedCell[cell] = paved;
          });
        }
      }
    }
  }
  log(`classes in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const roadDist = distanceField(grid, (c) => cls[c] === CL_WALK || cls[c] === CL_ROAD);
  // distances run between cell centres: the edge lies half a cell nearer
  for (let c = 0; c < N; c++) roadDist[c] = Math.max(0, roadDist[c] - 0.5);
  const buildDist = distanceField(grid, (c) => cls[c] === CL_BUILDING);
  for (let c = 0; c < N; c++) buildDist[c] = Math.max(0, buildDist[c] - 0.5);
  log(`distance fields in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // the ground of the streets paved from wall to wall (their faces and the open ground beside them up to the fronts):
  // the cover image takes their cover there, and the plan lays a street's raised front walk on it (P2-310)
  const streetReach = streetGround(grid, cls, pavedCell, STREET_REACH_M, buildDist, STREET_FRONT_M);
  const frontWalkAt = (x, z) => {
    const c = cellOf(grid, x, z);
    const k = c >= 0 ? streetReach[c] : 0;
    return k ? (streets.walks[k - 1] ?? null) : null;
  };

  const runsRaw = [];
  const greenRaw = [];
  const lanes = [];
  for (const { tile, lanes: tl } of tiles) {
    const [ox, oy, oz] = tile.header.origin;
    for (const [mats, out] of [[OPEN_MATS, runsRaw], [GREEN_MATS, greenRaw]]) {
      let nv = 0; let ni = 0;
      for (const m of tile.meshes) if (mats.has(m.material)) { nv += m.pos.length / 3; ni += m.idx.length; }
      if (!ni) continue;
      const xz = new Float64Array(nv * 2);
      const tris = new Uint32Array(ni);
      let bv = 0; let bi = 0;
      for (const m of tile.meshes) {
        if (!mats.has(m.material)) continue;
        for (let v = 0; v < m.pos.length / 3; v++) { xz[(bv + v) * 2] = m.pos[v * 3] + ox; xz[(bv + v) * 2 + 1] = m.pos[v * 3 + 2] + oz; }
        for (let k = 0; k < m.idx.length; k++) tris[bi + k] = m.idx[k] + bv;
        bv += m.pos.length / 3; bi += m.idx.length;
      }
      out.push(...boundaryRuns(xz, tris, grid, cls));
    }
    lanes.push(...tl);
  }
  // the faces of landmark blocks built by a recipe on a flat pad (the CP rings, kit.sectors): the ground runs under
  // them, so their faces are no edge of the ground triangles; they become building runs here (ground on the left)
  const lmFile = path.join(o.tiles, 'landmarks.json');
  const landmarks = fs.existsSync(lmFile) ? (JSON.parse(fs.readFileSync(lmFile, 'utf8')).landmarks ?? []) : [];
  for (const lm of landmarks) {
    const sectors = lm.kit?.sectors;
    if (!Array.isArray(sectors) || !Array.isArray(lm.pos)) continue;
    const [lx, , lz] = lm.pos;
    const arc = (r, a0, a1) => {
      const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * Math.PI / 180) * r / 1.0));
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const t = ((a0 + (a1 - a0) * k / n) * Math.PI) / 180;
        pts.push([lx + r * Math.sin(t), lz - r * Math.cos(t)]);
      }
      return pts;
    };
    for (const s of sectors) {
      // the inner face runs clockwise (the ground toward the middle on its left), the outer face back
      runsRaw.push({ kind: 'building', pts: arc(s.r0 - 0.05, s.a0, s.a1) });
      runsRaw.push({ kind: 'building', pts: arc(s.r1 + 0.05, s.a1, s.a0) });
    }
  }
  const runs = joinRuns(runsRaw).map((r) => ({ kind: r.kind, pts: simplify(r.pts, 0.05) }));
  const greenRuns = joinRuns(greenRaw).map((r) => ({ kind: r.kind, pts: simplify(r.pts, 0.05) }));
  log(`${runs.length} ground edge runs, ${greenRuns.length} lawn edge runs, ${lanes.length} lanes, ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // ---------------------------------------------------------------- rules, areas, OSM
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'plot_edges.json'), 'utf8'));
  const areas = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'areas', 'areas.geojson'), 'utf8')).features.map((f) => ({
    id: f.properties.id,
    ring: f.geometry.coordinates[0].map(([lon, lat]) => toWorld(lat, lon)),
    holes: f.geometry.coordinates.slice(1).map((r) => r.map(([lon, lat]) => toWorld(lat, lon))),
  }));
  // the first area that holds the point (outside its holes: the CP outer ring has the inner circle as a hole)
  // game km of the signed road map (final_network.json, the blueprints) to world metres: the tile index offset
  const kmWorld = ([kx, ky]) => [kx * 1000 + off[0], -(ky * 1000) + off[1]];
  const ringOf = (r) => (r.ring_km ? r.ring_km.map(kmWorld) : r.ring.map(([lon, lat]) => toWorld(lat, lon)));
  // rule rings (P2-161): a ring of ground with its own rule fields over its area's (the golden street's market strip
  // is open frontage, where the default would wall it as a compound); first match wins, before the areas
  const ruleRings = (rules.rule_rings ?? []).map((r) => ({ id: `ring:${r.id}`, ring: ringOf(r), rule: r.rule ?? {} }));
  const baseAreaAt = (x, z) => { for (const a of areas) if (inRing(x, z, a.ring) && !a.holes.some((h) => inRing(x, z, h))) return a.id; return null; };
  for (const r of ruleRings) {
    const c = r.ring.reduce((s, p) => [s[0] + p[0] / r.ring.length, s[1] + p[1] / r.ring.length], [0, 0]);
    rules.areas[r.id] = { ...(rules.areas[baseAreaAt(c[0], c[1])] ?? {}), ...r.rule };
  }
  const areaAt = (x, z) => { for (const r of ruleRings) if (inRing(x, z, r.ring)) return r.id; return baseAreaAt(x, z); };
  const osm = { lots: [], walls: [], sites: [], fuel: [], taxi: [], water: [] };
  if (fs.existsSync(o.osm)) {
    const data = JSON.parse(fs.readFileSync(o.osm, 'utf8'));
    const nodes = new Map();
    for (const e of data.elements) if (e.type === 'node') nodes.set(e.id, e);
    const gateNodes = new Set();
    for (const e of data.elements) if (e.type === 'node' && /gate/.test(e.tags?.barrier ?? '')) gateNodes.add(e.id);
    const ring = (w) => w.nodes.map((n) => nodes.get(n)).filter(Boolean).map((n) => toWorld(n.lat, n.lon));
    for (const e of data.elements) {
      const t = e.tags ?? {};
      if (e.type === 'way') {
        if (t.amenity === 'parking' && !['underground', 'multi-storey', 'rooftop'].includes(t.parking ?? '') && e.nodes[0] === e.nodes[e.nodes.length - 1]) osm.lots.push({ id: `w${e.id}`, ring: ring(e) });
        else if (t.barrier === 'wall' || t.barrier === 'fence' || t.barrier === 'hedge') {
          const gates = e.nodes.filter((n) => gateNodes.has(n)).map((n) => nodes.get(n)).filter(Boolean).map((n) => toWorld(n.lat, n.lon));
          osm.walls.push({ id: `w${e.id}`, kind: t.barrier, pts: ring(e), gates });
        } else if (t.landuse === 'construction' && e.nodes[0] === e.nodes[e.nodes.length - 1]) osm.sites.push({ id: `w${e.id}`, ring: ring(e) });
        else if ((t.natural === 'water' || t.water) && e.nodes[0] === e.nodes[e.nodes.length - 1]) osm.water.push({ id: `w${e.id}`, ring: ring(e) });
        else if (t.amenity === 'fuel') {
          const r = ring(e);
          if (r.length) { let x = 0; let z = 0; for (const p of r) { x += p[0]; z += p[1]; } osm.fuel.push({ id: `w${e.id}`, x: x / r.length, z: z / r.length, name: t.name ?? '' }); }
        }
      } else if (e.type === 'node') {
        const [x, z] = toWorld(e.lat, e.lon);
        if (t.amenity === 'fuel') osm.fuel.push({ id: `n${e.id}`, x, z, name: t.name ?? '' });
        else if (t.amenity === 'taxi') osm.taxi.push({ id: `n${e.id}`, x, z });
      }
    }
    // a pump drawn as a way and as a node: keep one
    osm.fuel = osm.fuel.filter((f, i) => !osm.fuel.some((q, j) => j < i && Math.hypot(q.x - f.x, q.z - f.z) < 40));
  } else log(`no OSM extract at ${o.osm}: walls, car parks, sites and pumps from OSM are left out`);
  const inBox = (x, z) => x > grid.x0 && z > grid.z0 && x < grid.x0 + grid.w * grid.res && z < grid.z0 + grid.h * grid.res;
  osm.lots = osm.lots.filter((l) => l.ring.some((p) => inBox(p[0], p[1])));
  osm.walls = osm.walls.filter((l) => l.pts.some((p) => inBox(p[0], p[1])));
  osm.sites = osm.sites.filter((l) => l.ring.some((p) => inBox(p[0], p[1])));
  osm.fuel = osm.fuel.filter((f) => inBox(f.x, f.z));
  osm.taxi = osm.taxi.filter((f) => inBox(f.x, f.z));
  osm.water = osm.water.filter((l) => l.ring.some((p) => inBox(p[0], p[1])));
  const pin = (p) => {
    // a ring may name the landmark whose middle it is (the CP rings: the cp_circle recipe measures from there)
    const lm = p.landmark ? landmarks.find((l) => l.id === p.landmark) : null;
    if (lm && Array.isArray(lm.pos)) return { ...p, x: lm.pos[0], z: lm.pos[2] };
    const [x, z] = toWorld(p.lat, p.lon);
    return { ...p, x, z };
  };

  const inp = {
    grid, cls, height, roadDist, buildDist, roofY, runs, greenRuns, lanes, areaAt, rules,
    lots: rules.lots.map(pin), stands: rules.stands.map(pin), roadworks: rules.roadworks.map(pin), osm, seed: 38,
    backFaces: (rules.back_faces ?? []).map(pin), vendors: (rules.vendors ?? []).map(pin),
    // pinned rows of parked vehicles (P2-161): ends in game km (a_km, b_km) or as [lat, lon] (a, b)
    rows: (rules.rows ?? []).map((r) => ({ ...r, a: r.a_km ? kmWorld(r.a_km) : toWorld(r.a[0], r.a[1]), b: r.b_km ? kmWorld(r.b_km) : toWorld(r.b[0], r.b[1]) })),
    // pinned wall lines (P2-275): a railing the study drew (the Lal Mandir's front), points in game km
    walls: (rules.walls ?? []).map((w) => ({ ...w, pts: w.pts_km.map(kmWorld), inside: w.inside_km ? kmWorld(w.inside_km) : null })),
    frontWalkAt,
  };
  if (!o.noDress) {
    inp.dress = { ...dressInput({ root: ROOT, grid, cls, extras, runs, toWorld, kmWorld, landmarks, lowAt, log }), tileM: size };
    extras.length = 0;
  }
  const plan = makePlan(inp);
  // the prop recipe of the zone (P2-121): a piece of a kind the building set of its zone never has is not placed
  // (a works site on the ceremonial lawns, a scrap car in a fort precinct); the zone-fit check below then finds none
  const zoneDrop = dropByZone(ROOT, plan, off);
  if (zoneDrop) {
    plan.stats.zone_dropped = zoneDrop.props + zoneDrop.walls;
    log(`zone recipes: ${zoneDrop.props} props and ${zoneDrop.walls} walls of a kind their zone never has were not placed (${Object.entries(zoneDrop.byKind).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})`);
  }
  log(`plan in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${plan.props.length} props, ${plan.walls.length} walls, ${plan.lines.length} lines`);

  if (o.dry) {
    // the picture only for a close look (a whole pilot at half a metre a pixel would not fit in memory)
    if (!o.near || o.near[2] <= 1500) await debugMap(o, grid, cls, inp, plan);
    const kept = {};
    for (const p of plan.props) if (DRIVEN.has(p.k)) kept[p.by] = (kept[p.by] ?? 0) + 1;
    log(`driven vehicles kept by placer: ${JSON.stringify(kept)}`);
    log(`stats: ${JSON.stringify(plan.stats)}`);
    log(`checks: ${JSON.stringify(plan.checks)}`);
    for (const line of metricLines(plan.dressMetric ?? [])) log(line);
    return { stats: plan.stats, checks: plan.checks, dress: plan.dress, life: plan.life, metric: plan.dressMetric, overhangs: plan.dressOverhangs ?? [], screenRings: plan.dressScreenRings ?? [], audit: plan.dressAudit ?? {}, wires: plan.dressWires ?? null };
  }
  // ---------------------------------------------------------------- heights and per tile output
  const groundY = (x, z) => {
    const c = cellOf(grid, x, z);
    if (c >= 0 && Number.isFinite(height[c])) return height[c];
    // the nearest open or lawn cell within 3 m
    let best = NaN; let bd = Infinity;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const q = cellOf(grid, x + di, z + dj);
      if (q >= 0 && Number.isFinite(height[q]) && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = height[q]; }
    }
    return Number.isFinite(best) ? best : lowAt(x, z);
  };
  const out = {};
  const originY = {};
  for (const t of index.tiles) originY[`${t.x}_${t.z}`] = t.origin[1];
  const slot = (x, z) => {
    const id = `${Math.floor(x / size)}_${Math.floor(z / size)}`;
    if (!(id in originY)) return null;
    out[id] ??= { p: [], w: [], l: [] };
    return { id, ox: Math.floor(x / size) * size, oy: originY[id], oz: Math.floor(z / size) * size, rec: out[id] };
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  let dropped = 0;
  for (const p of plan.props) {
    const s = slot(p.x, p.z);
    if (!s) { dropped++; continue; }
    // a prop or a parked two-wheeler on a raised front walk (P2-310) stands on its top
    const lift = plan.raised ? plan.raised.liftAt(p.x, p.z) : 0;
    s.rec.p.push([p.k, r2(p.x - s.ox), r2(groundY(p.x, p.z) + lift - s.oy), r2(p.z - s.oz), Math.round(p.yaw * 1000) / 1000, Math.round(p.v * 1000) / 1000]);
  }
  for (const w of plan.walls) {
    const mid = w.pts[Math.floor(w.pts.length / 2)];
    const s = slot(mid[0], mid[1]);
    if (!s) { dropped++; continue; }
    const flat = [];
    // (a raised front walk is pairs of points, step and back: never thinned, P2-310)
    for (const [x, z] of w.k === 'strip_chowk' ? w.pts : simplify(w.pts, 0.04)) flat.push(r2(x - s.ox), r2(groundY(x, z) - s.oy), r2(z - s.oz));
    s.rec.w.push([w.k, flat, Math.round(w.v * 1000) / 1000]);
  }
  for (const l of plan.lines) {
    const s = slot((l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2);
    if (!s) { dropped++; continue; }
    s.rec.l.push([r2(l.a[0] - s.ox), r2(groundY(l.a[0], l.a[1]) - s.oy), r2(l.a[1] - s.oz), r2(l.b[0] - s.ox), r2(groundY(l.b[0], l.b[1]) - s.oy), r2(l.b[1] - s.oz), l.c]);
  }

  // ---------------------------------------------------------------- the ground cover image
  const cg = makeGrid(grid.x0, grid.z0, grid.x0 + grid.w * grid.res, grid.z0 + grid.h * grid.res, COVER_RES);
  const img = Buffer.alloc(cg.w * cg.h * 4);
  const covers = rules.covers;
  const wear = {};
  const coverCode = new Uint8Array(cg.w * cg.h).fill(covers[rules.default.cover] ?? 0);
  for (const a of [...areas].reverse()) {
    const rule = ruleOf(rules, a.id);
    const code = covers[rule.cover] ?? 0;
    wear[code] = rule.wear;
    const was = new Map();
    for (const h of a.holes) scanPolygon(cg, h, (c) => { was.set(c, coverCode[c]); });
    scanPolygon(cg, a.ring, (c) => { coverCode[c] = code; });
    for (const [c, v] of was) coverCode[c] = v;
  }
  wear[covers[rules.default.cover] ?? 0] ??= rules.default.wear;
  for (const ring of plan.dirt) scanPolygon(cg, ring, (c) => { coverCode[c] = covers.site; });
  for (const ring of plan.slabs) scanPolygon(cg, ring, (c) => { coverCode[c] = covers.concrete; });
  // a street paved from wall to wall: its own faces and the open ground and walks next to them, up to the fronts and
  // never across a road or a building (a walk of STREET_REACH_M cells from its faces), take its cover
  {
    const reach = streetReach;
    let n = 0;
    for (let j = 0; j < cg.h; j++) for (let i = 0; i < cg.w; i++) {
      // the pixel's four 1 m cells: the street whose ground holds most of them (two at least)
      const votes = new Map();
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const c = cellOf(grid, cg.x0 + i * cg.res + dx + 0.5, cg.z0 + j * cg.res + dz + 0.5);
        if (c >= 0 && reach[c]) votes.set(reach[c], (votes.get(reach[c]) ?? 0) + 1);
      }
      let best = 0; let bv = 1;
      for (const [k, v] of votes) if (v > bv) { best = k; bv = v; }
      if (!best) continue;
      const name = streets.covers[best - 1];
      const code = covers[name];
      if (code === undefined) throw new Error(`street_surfaces.json: cover ${name} is not in plot_edges.json covers`);
      coverCode[j * cg.w + i] = code;
      wear[code] ??= rules.cover_wear?.[name] ?? 0.6;
      n++;
    }
    log(`paved streets: ${n} cover pixels`);
  }
  // ground covered by a ring of its own (P2-159: the Lahori Gate forecourt flags), over the area's cover and over a
  // paved street's (P2-310: a ring is drawn by hand for its place, the Lal Mandir's court keeps its pavers)
  for (const r of rules.cover_rings ?? []) {
    const code = covers[r.cover];
    if (code === undefined) throw new Error(`plot_edges.json cover_rings ${r.id}: no cover ${r.cover}`);
    if (r.wear !== undefined) wear[code] = r.wear;
    scanPolygon(cg, r.ring.map(([lon, lat]) => toWorld(lat, lon)), (c) => { coverCode[c] = code; });
  }
  // car parks: a 0.5 m mask, then the signed distance at the image's pixel centres
  let lx0 = Infinity; let lx1 = -Infinity; let lz0 = Infinity; let lz1 = -Infinity;
  for (const q of plan.lotQuads) for (const [x, z] of q) { lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x); lz0 = Math.min(lz0, z); lz1 = Math.max(lz1, z); }
  if (!plan.lotQuads.length) { lx0 = grid.x0; lz0 = grid.z0; lx1 = grid.x0 + 4; lz1 = grid.z0 + 4; }
  const lg = makeGrid(Math.floor(lx0 - 16), Math.floor(lz0 - 16), Math.ceil(lx1 + 16), Math.ceil(lz1 + 16), 1);
  const lot = new Uint8Array(lg.w * lg.h);
  for (const q of plan.lotQuads) scanPolygon(lg, q, (c) => { lot[c] = 1; });
  const outside = distanceField(lg, (c) => lot[c] === 1);
  const inside = distanceField(lg, (c) => lot[c] === 0);
  const sampleAt = (f, g, x, z) => { const c = cellOf(g, x, z); return c < 0 ? 0 : f[c]; };
  for (let j = 0; j < cg.h; j++) {
    for (let i = 0; i < cg.w; i++) {
      const x = cg.x0 + (i + 0.5) * cg.res;
      const z = cg.z0 + (j + 0.5) * cg.res;
      const c = j * cg.w + i;
      // the 1 m fields at the four 1 m cells of this pixel, averaged (the pixel centre lies on their corner)
      let rd = 0; let bd = 0; let sd = 0;
      for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        rd += sampleAt(roadDist, grid, x + dx, z + dz);
        bd += sampleAt(buildDist, grid, x + dx, z + dz);
        const cin = sampleAt(inside, lg, x + dx, z + dz);
        const cout = sampleAt(outside, lg, x + dx, z + dz);
        if (cellOf(lg, x + dx, z + dz) < 0) sd += 12.7;
        else sd += cout > 0 ? cout - 0.5 : -(cin - 0.5);
      }
      rd /= 4; bd /= 4; sd /= 4;
      img[c * 4] = coverCode[c];
      img[c * 4 + 1] = Math.max(0, Math.min(255, Math.round(rd * 10)));
      img[c * 4 + 2] = Math.max(0, Math.min(255, Math.round(bd * 10)));
      img[c * 4 + 3] = Math.max(0, Math.min(255, Math.round(128 + sd * 10)));
    }
  }
  // raw bytes (the game makes an Image from them; a PNG in the project folder would be picked up by the importer)
  fs.writeFileSync(path.join(o.tiles, 'plots_cover.bin'), img);

  // one small file per tile (read by the tile's worker thread), and the folder's index of them with the cover image
  const dir = path.join(o.tiles, 'plots');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const counts = {};
  for (const [id, rec] of Object.entries(out)) {
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(rec));
    counts[id] = rec.p.length + rec.w.length + rec.l.length;
  }
  const doc = {
    _doc: 'Plot edges and lived-in ground (P2-038, tools/plots/build.mjs). tiles: id -> item count of plots/<id>.json, whose p = props [kind, x, y, z, yaw, variant], w = walls [kind, [x, y, z, ...], finish draw], l = car park lines [x0, y0, z0, x1, y1, z1, colour], in tile metres from the tile origin. back_faces: rings whose building faces are backs (buildings.gd draws no colonnade there). cover: the ground cover image plots_cover.bin (raw RGBA8, rows north to south; R cover code, G road edge distance x10, B building distance x10, A 128 + car park signed distance x10; pixel (0, 0) has its corner at x0, z0).',
    version: 1,
    bakeHash: index.bakeHash,
    cover: { file: 'plots_cover.bin', format: 'rgba8', x0: cg.x0, z0: cg.z0, res: cg.res, w: cg.w, h: cg.h, covers, wear },
    // rings whose building faces are back sides (world x, z, radii): the game draws plain backs there, no colonnade
    back_faces: (rules.back_faces ?? []).map((b) => { const q = pin(b); return { id: b.id, x: Math.round(q.x * 10) / 10, z: Math.round(q.z * 10) / 10, r0: b.r0, r1: b.r1 }; }),
    tiles: counts,
  };
  fs.writeFileSync(path.join(o.tiles, 'plots.json'), JSON.stringify(doc, null, 1));
  // the street dressing by recipe and the life points (P2-013): dress/<id>.json, dress.json and the metric report
  const dress = inp.dress ? writeDress({ root: ROOT, tilesDir: o.tiles, index, plan, grid, walkY: inp.dress.walkY, groundY, edges: inp.dress.edges, log }) : null;
  // the zone-fit check (P2-121): no plot piece the prop recipe of its zone never has, no layout study fact broken
  const zoneFit = plotZoneFit(ROOT, index.stage ?? 'pilot', plan, off);
  if (zoneFit) {
    plan.checks.zone_fit = zoneFit.failures;
    plan.checks.zone_facts = zoneFit.facts.failures;
    log(fitLine(zoneFit));
  }
  const summary = {
    bakeHash: index.bakeHash,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
    props: plan.props.length,
    walls: plan.walls.length,
    lines: plan.lines.length,
    dropped,
    laneRefusals: plan.laneRefusals,
    checks: plan.checks,
    dress: dress ? { props: dress.props, life: dress.life, metricOff: dress.metric.filter((r) => !r.ok).map((r) => r.area), tilesWithFootpathNoLife: dress.tilesWithFootpathNoLife.length } : null,
    stats: plan.stats,
    frontage: plan.frontage,
    osm: { lots: osm.lots.length, walls: osm.walls.length, sites: osm.sites.length, fuel: osm.fuel.length, taxi: osm.taxi.length },
  };
  const rep = path.join(ROOT, 'harness', 'reports', 'map', 'plots');
  fs.mkdirSync(rep, { recursive: true });
  fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify(summary, null, 1));
  // a preview of the cover image for people: cover codes as colours, car parks dark, walls are not in it
  const PAL = [[150, 140, 110], [205, 200, 190], [170, 150, 140], [140, 120, 100], [110, 150, 90], [200, 120, 110], [160, 150, 100], [120, 90, 60], [190, 190, 190]];
  const prev = Buffer.alloc(cg.w * cg.h * 3);
  for (let c = 0; c < cg.w * cg.h; c++) {
    const col = PAL[img[c * 4]] ?? [255, 0, 255];
    const lotIn = img[c * 4 + 3] < 128;
    const edge = img[c * 4 + 1] < 10;
    for (let k = 0; k < 3; k++) prev[c * 3 + k] = lotIn ? 60 : edge ? Math.round(col[k] * 0.6) : col[k];
  }
  await sharp(prev, { raw: { width: cg.w, height: cg.h, channels: 3 } }).png().toFile(path.join(rep, 'cover_preview.png'));
  log(`done in ${summary.seconds} s: ${JSON.stringify(plan.stats)}`);
  const bad = Object.entries(plan.checks).filter(([k, v]) => k !== 'scrap' && v > 0);
  log(`checks: ${JSON.stringify(plan.checks)}${bad.length ? ` (NOT ZERO: ${bad.map(([k]) => k).join(', ')})` : ' (all zero)'}`);
  return summary;
}

/** The --dry picture: 0.5 m a pixel over the --near circle. */
async function debugMap(o, grid, cls, inp, plan) {
  const [nx, nz, nr] = o.near ?? [grid.x0 + (grid.w * grid.res) / 2, grid.z0 + (grid.h * grid.res) / 2, 300];
  // half a metre a pixel, finer for a close look (a radius under 300 m)
  const R = Math.min(0.5, Math.max(0.1, nr / 600));
  const W = Math.round((2 * nr) / R);
  const px = Buffer.alloc(W * W * 3);
  const CLS_COL = { [CL_OPEN]: [190, 170, 130], [CL_GREEN]: [110, 150, 90], [CL_WATER]: [80, 110, 160], [CL_WALK]: [215, 210, 200], [CL_ROAD]: [90, 90, 90], [CL_BUILDING]: [30, 30, 30] };
  const rf = reachField(inp, plan);
  const put = (x, z, col) => {
    const i = Math.floor((x - (nx - nr)) / R);
    const j = Math.floor((z - (nz - nr)) / R);
    if (i < 0 || j < 0 || i >= W || j >= W) return;
    const c = (j * W + i) * 3;
    px[c] = col[0]; px[c + 1] = col[1]; px[c + 2] = col[2];
  };
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = nx - nr + (i + 0.5) * R;
    const z = nz - nr + (j + 0.5) * R;
    const c = cellOf(grid, x, z);
    let col = c < 0 ? [0, 0, 0] : (CLS_COL[cls[c]] ?? [255, 0, 255]);
    if (c >= 0 && rf.reached[c] && !inp.dress) col = [Math.round(col[0] * 0.6), Math.round(col[1] * 0.7), Math.min(255, col[2] + 70)];
    put(x, z, col);
  }
  const fill = (ring, col) => {
    const g = { x0: nx - nr, z0: nz - nr, res: R, w: W, h: W };
    scanPolygon(g, ring, (c) => { const k = c * 3; px[k] = Math.round((px[k] + col[0]) / 2); px[k + 1] = Math.round((px[k + 1] + col[1]) / 2); px[k + 2] = Math.round((px[k + 2] + col[2]) / 2); });
  };
  for (const q of plan.lotQuads) fill(q, [40, 40, 40]);
  const box = (p, col) => {
    const f = footprintOf(p);
    if (!f) return;
    fill([[f.x + f.fx * f.hu - f.fz * f.hv, f.z + f.fz * f.hu + f.fx * f.hv], [f.x + f.fx * f.hu + f.fz * f.hv, f.z + f.fz * f.hu - f.fx * f.hv],
      [f.x - f.fx * f.hu + f.fz * f.hv, f.z - f.fz * f.hu - f.fx * f.hv], [f.x - f.fx * f.hu - f.fz * f.hv, f.z - f.fz * f.hu + f.fx * f.hv]], col);
    fill([[f.x + f.fx * f.hu - f.fz * 0.2, f.z + f.fz * f.hu + f.fx * 0.2], [f.x + f.fx * f.hu + f.fz * 0.2, f.z + f.fz * f.hu - f.fx * 0.2],
      [f.x + f.fx * (f.hu - 0.8) + f.fz * 0.2, f.z + f.fz * (f.hu - 0.8) - f.fx * 0.2], [f.x + f.fx * (f.hu - 0.8) - f.fz * 0.2, f.z + f.fz * (f.hu - 0.8) + f.fx * 0.2]], [0, 0, 0]);
  };
  for (const p of plan.props) box(p, DRIVEN.has(p.k) ? [255, 255, 255] : [240, 200, 60]);
  for (const p of plan.removed ?? []) box(p, [255, 30, 30]);
  for (const w of plan.walls) for (let k = 1; k < w.pts.length; k++) {
    const a = w.pts[k - 1]; const b = w.pts[k];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
    for (let t = 0; t <= n; t++) put(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n, w.k === 'band_kerb' ? [255, 140, 0] : [250, 240, 40]);
  }
  for (const r of inp.runs) for (let k = 1; k < r.pts.length; k++) {
    const a = r.pts[k - 1]; const b = r.pts[k];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
    const col = r.kind === 'road' ? [255, 0, 255] : r.kind === 'walk' ? [0, 255, 0] : [0, 0, 0];
    for (let t = 0; t <= n; t++) put(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n, col);
    // the ground side (left) every 3 m
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < L; d += 3) {
      const x = a[0] + ((b[0] - a[0]) * d) / L; const z = a[1] + ((b[1] - a[1]) * d) / L;
      const nx = (b[1] - a[1]) / L; const nz = -(b[0] - a[0]) / L;
      for (let e = 0; e < 1.2; e += 0.25) put(x + nx * e, z + nz * e, col);
    }
  }
  for (const l of inp.lanes) for (let k = 1; k < l.pts.length; k++) {
    const a = l.pts[k - 1]; const b = l.pts[k];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5);
    for (let t = 0; t <= n; t++) put(a[0] + ((b[0] - a[0]) * t) / n, a[2] + ((b[2] - a[2]) * t) / n, [0, 200, 255]);
  }
  // the street dressing (P2-013): cells it may not take tinted red, its edges by kind, its props as blue boxes
  if (inp.dress) {
    const d = inp.dress;
    for (let j = 0; j < W; j += 1) for (let i = 0; i < W; i += 1) {
      const x = nx - nr + (i + 0.5) * R; const z = nz - nr + (j + 0.5) * R;
      const c = cellOf(grid, x, z);
      if (c >= 0 && d.blocked[c]) { const k = (j * W + i) * 3; px[k] = Math.min(255, px[k] + 90); }
    }
    const EDGE_COL = { 'foot:road': [230, 30, 30], 'foot:building': [255, 150, 0], 'foot:other': [150, 90, 0], 'chowk:walk': [0, 230, 230], 'chowk:building': [0, 130, 130], 'planter:walk': [40, 200, 40], 'open:road': [200, 0, 200] };
    for (const e of d.edges) {
      const col = EDGE_COL[e.kind];
      if (!col) continue;
      for (let k = 1; k < e.pts.length; k++) {
        const a = e.pts[k - 1]; const b = e.pts[k];
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
        for (let t = 0; t <= n; t++) put(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n, col);
      }
    }
    for (const p of plan.dress ?? []) {
      const kd = d.data.kinds[p.k];
      if (!kd) continue;
      const fx = -Math.sin(p.yaw); const fz = -Math.cos(p.yaw);
      const hu = kd.half[0] * p.s; const hv = kd.half[1] * p.s;
      fill([[p.x + fx * hu - fz * hv, p.z + fz * hu + fx * hv], [p.x + fx * hu + fz * hv, p.z + fz * hu - fx * hv], [p.x - fx * hu + fz * hv, p.z - fz * hu - fx * hv], [p.x - fx * hu - fz * hv, p.z - fz * hu + fx * hv]], [20, 60, 255]);
    }
    for (const p of plan.life ?? []) put(p.x, p.z, [255, 255, 0]);
  }
  const dir = path.join(ROOT, 'harness', 'reports', 'plots');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `debug_${Math.round(nx)}_${Math.round(nz)}.png`);
  await sharp(px, { raw: { width: W, height: W, channels: 3 } }).png().toFile(file);
  console.log('plots: debug picture', file);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildPlots().catch((e) => { console.error(e); process.exit(1); });
}

