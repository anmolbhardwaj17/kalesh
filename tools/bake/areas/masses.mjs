// Plain building masses on the frame tiles (P2-475): the driver of tools/bake/areas/masses.ts. Reads the frame set
// (game/world/tiles_frame/: KTL1 tiles, index.json, landmarks.json, veg/), the composite city index (which squares
// are frame tiles), the frame road graph (data/frame/graph_repaired.json), the district zone map and the families
// (harness/data/areas/zone_map.json, families.json). Per frame tile, on a 1 m flag raster of the tile and its margin
// (roads, decks, walks, open land, water, landmark pads from the tile meshes), the infill (infill.ts) cuts lots along
// the road frontage in its rough mode with the zone family's view; each lot whose middle lies in the tile becomes a
// mass (masses.ts). Lots of tiles done before are in the ring index, so no two masses overlap across a tile edge. A
// mass with a planted tree or bush of the frame planting inside it is left out. Writes next to the tiles, so it
// travels with the set and is never committed:
//   game/world/tiles_frame/masses/index.json   bake hash, families, tile -> mass count, the output hash
//   game/world/tiles_frame/masses/<id>.json    m: [family, y0, y1, shade, x0, z0 .. x3, z3] tile metres (masses.ts)
// The frame marks (game/data/frame_marks.json, P2-476: Qutb Minar, the Cyber City towers) keep their ground: no lot
// is cut on a mark's clear ring, tower rings or footprint disc (markPads, P2-1043), and a mass that still touches one
// is left out (counted as onMark). (P2-1044) No mass stands over a mark's sight line from its named road views
// (markSightCap: counted as inSight), and a mark's crown holds the masses round it under its cap (crowned).
// and harness/reports/map/masses_frame/summary.json (counts by family and district, built up tiles without masses,
// the checks). Run: node tools/bake/areas/masses.mjs [--only <id,id>] [--dry] [--quiet]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { scanTriangle } from '../../plots/raster.ts';
import { ZoneField } from './zonemap.ts';
import { familyOfZone } from './families.ts';
import { F_DECK, F_OPEN, F_ROAD, F_WALK, F_WATER, F_ZONE, FlagRaster, RingIndex, ringBox } from './space.ts';
import { infillLots } from './infill.ts';
import { markCrownCap, markPads, markSightCap } from '../landmarks/framemarks.ts';
import { INTERIOR, MASSES, MASS_FAMILIES, convexOverlap, interiorLots, mainAngle, massDepth, massOfLot, massView, tileRecord } from './masses.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SIZE = 250;
const MARGIN = 70;
const ROADISH = new Set(['road', 'parking', 'gore', 'joint', 'marking', 'bollard', 'footpath', 'kerb', 'median', 'planter', 'railbed', 'underside', 'fascia', 'barrier', 'ceiling']);
const FLAG_OF = { walkway: F_WALK, chowk: F_WALK, platform: F_WALK, pad: F_WALK, lawn: F_OPEN, bed: F_OPEN, moat: F_OPEN, water: F_WATER, wall: F_ZONE, plot: F_ZONE, building: F_ZONE, pier: F_ZONE, abutment: F_ZONE, retaining: F_ZONE, landmark: F_ZONE };
/** A landmark without a footprint keeps this disc clear (m). */
const LANDMARK_DISC_M = 25;
/** Clear ground round a landmark footprint (m). */
const LANDMARK_PAD_M = 4;

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

function args(argv) {
  const o = { tiles: path.join(ROOT, 'game', 'world', 'tiles_frame'), city: path.join(ROOT, 'game', 'world', 'tiles_city', 'index.json') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') o.only = new Set(argv[++i].split(','));
    else if (argv[i] === '--dry') o.dry = true;
    else if (argv[i] === '--quiet') o.quiet = true;
  }
  return o;
}

function readTile(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error(`${file}: not a KTL1 tile`);
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const f32 = (at, n) => { const out = new Float32Array(n); new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4)); return out; };
  const u32 = (at, n) => { const out = new Uint32Array(n); new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4)); return out; };
  const meshes = head.meshes.filter((m) => m.material === 'ground' || ROADISH.has(m.material) || m.material in FLAG_OF)
    .map((m) => ({ material: m.material, pos: f32(base + m.pos, m.vertices * 3), idx: u32(base + m.idx, m.indices) }));
  return { origin: head.origin, meshes };
}

/** The landmark pads of the frame set as world rings (footprint grown by the pad, or a disc). */
function landmarkRings(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const l of readJson(file).landmarks ?? []) {
    const [px, , pz] = l.pos;
    const fp = l.kit?.footprint;
    const yaw = l.yaw ?? 0;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    if (Array.isArray(fp) && fp.length >= 3) {
      // the footprint about its own middle, grown by the pad
      const mx = fp.reduce((a, p) => a + p[0], 0) / fp.length;
      const mz = fp.reduce((a, p) => a + p[1], 0) / fp.length;
      out.push(fp.map(([x, z]) => {
        const d = Math.hypot(x - mx, z - mz) || 1;
        const gx = x + ((x - mx) / d) * LANDMARK_PAD_M;
        const gz = z + ((z - mz) / d) * LANDMARK_PAD_M;
        return { x: px + gx * c + gz * s, z: pz - gx * s + gz * c };
      }));
    } else {
      const r = Math.max(LANDMARK_DISC_M, (l.height ?? 0) * 0.6);
      out.push(Array.from({ length: 16 }, (_, k) => ({ x: px + r * Math.cos((k * Math.PI) / 8), z: pz + r * Math.sin((k * Math.PI) / 8) })));
    }
  }
  return out;
}

export async function buildFrameMasses(opts = {}) {
  const o = { ...args(process.argv.slice(2)), ...opts };
  const t0 = Date.now();
  const log = (...m) => { if (!o.quiet) console.log('masses:', ...m); };
  const index = readJson(path.join(o.tiles, 'index.json'));
  const city = readJson(o.city);
  if (city.frame?.bakeHash !== index.bakeHash) throw new Error(`the city index was made from frame bake ${city.frame?.bakeHash}, the frame set is ${index.bakeHash} (npm run rimtiles)`);
  const off = index.offset ?? [0, 0];
  const byId = new Map(index.tiles.map((t) => [t.id, t]));
  let want = city.tiles.filter((t) => t.set === 'frame').map((t) => `${t.x}_${t.z}`).filter((id) => byId.has(id));
  if (o.only) want = want.filter((id) => o.only.has(id));
  want.sort((a, b) => { const [ax, az] = a.split('_').map(Number); const [bx, bz] = b.split('_').map(Number); return az - bz || ax - bx; });
  const field = new ZoneField(readJson(path.join(ROOT, 'harness', 'data', 'areas', 'zone_map.json')));
  const famDoc = readJson(path.join(ROOT, 'harness', 'data', 'areas', 'families.json'));
  const views = new Map(MASS_FAMILIES.map((id) => [id, massView(id, famDoc.families[id])]));
  const famAt = (x, z) => {
    const zone = field.zoneAt(x - off[0], z - off[1]);
    if (!zone) return null;
    const f = familyOfZone(famDoc, zone);
    return f && f !== 'open' ? f : null;
  };
  const viewAt = (x, z) => { const f = famAt(x, z); return f ? views.get(f) : null; };
  const depthOf = new Map(MASS_FAMILIES.map((id) => [`family:${id}`, massDepth(famDoc.families[id])]));
  const rough = { maxFrontM: MASSES.maxFrontM, depthM: (v) => depthOf.get(v.key) ?? [8, 16] };

  // the road edges in world metres, by the tiles their boxes meet
  const graph = readJson(path.join(ROOT, 'data', 'frame', 'graph_repaired.json'));
  const edgesByTile = new Map();
  for (const e of graph.edges) {
    const pts = e.pts.map((p) => ({ x: p.x + off[0], z: p.z + off[1] }));
    const edge = { id: e.id, pts, width: e.road?.width ?? 6 };
    const b = ringBox(pts);
    for (let i = Math.floor((b.minX - MARGIN) / SIZE); i <= Math.floor((b.maxX + MARGIN) / SIZE); i++) {
      for (let j = Math.floor((b.minZ - MARGIN) / SIZE); j <= Math.floor((b.maxZ + MARGIN) / SIZE); j++) {
        const k = `${i}_${j}`;
        const l = edgesByTile.get(k);
        if (l) l.push(edge); else edgesByTile.set(k, [edge]);
      }
    }
  }
  const pads = landmarkRings(path.join(o.tiles, 'landmarks.json'));
  // (P2-1043) the frame marks' ground: flagged like a landmark pad, and a mass touching it is left out
  const marksFile = path.join(ROOT, 'game', 'data', 'frame_marks.json');
  const markRows = fs.existsSync(marksFile) ? readJson(marksFile).marks ?? [] : [];
  const markRings = markPads(markRows);
  // (P2-1044) the sight corridors of the named road views and the crowns round the marks
  const sightAt = markSightCap(markRows);
  const crownAt = markCrownCap(markRows);
  log(`${markRows.reduce((a, r) => a + (r.sight?.length ?? 0), 0)} sight corridors to the frame marks`);
  pads.push(...markRings);
  log(`${markRings.length} frame mark rings kept clear`);
  // the frame planting: a mass is never built over a tree or a bush
  const vegDir = path.join(o.tiles, 'veg');
  const vegOf = (id) => {
    const f = path.join(vegDir, `${id}.json`);
    if (!fs.existsSync(f)) return [];
    const [tx, tz] = id.split('_').map(Number);
    const rec = readJson(f);
    return [...(rec.t ?? []).map((t) => ({ x: t[1] + tx * SIZE, z: t[3] + tz * SIZE, r: 0.8 })), ...(rec.b ?? []).map((b) => ({ x: b[1] + tx * SIZE, z: b[3] + tz * SIZE, r: 0.4 }))];
  };
  const cache = new Map();
  const tileOf = (id) => {
    if (cache.has(id)) return cache.get(id);
    const rec = byId.get(id);
    const t = rec ? readTile(path.join(o.tiles, rec.file)) : null;
    cache.set(id, t);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return t;
  };

  const all = new RingIndex(32);
  const out = {};
  const totals = { tiles: want.length, interior: 0, builtUp: 0, heritageOnly: 0, withMasses: 0, masses: 0, lots: 0, noGround: 0, plantsInside: 0, overlap: 0, onRoad: 0, onMark: 0, inSight: 0, crowned: 0, markRings: markRings.length, byFamily: {}, byDistrict: {}, floors: {}, heightMaxM: 0, builtUpBare: [] };
  let done = 0;
  for (const id of want) {
    const [tx, tz] = id.split('_').map(Number);
    const own = { minX: tx * SIZE, minZ: tz * SIZE, maxX: (tx + 1) * SIZE, maxZ: (tz + 1) * SIZE };
    // built up: a family other than open at one of nine points of the tile
    const fams = [];
    for (const u of [0.17, 0.5, 0.83]) for (const v of [0.17, 0.5, 0.83]) { const f = famAt(own.minX + u * SIZE, own.minZ + v * SIZE); if (f) fams.push(f); }
    // a tile whose only family is K9 (heritage walls and ruins: a ruin park) is not built up; its road walls still stand
    const builtUp = fams.some((f) => f !== 'K9');
    if (builtUp) totals.builtUp++;
    else if (fams.length) totals.heritageOnly++;
    const edges = edgesByTile.get(id) ?? [];
    if (!fams.length) {
      done++;
      continue;
    }
    const raster = new FlagRaster({ minX: own.minX - MARGIN, minZ: own.minZ - MARGIN, maxX: own.maxX + MARGIN, maxZ: own.maxZ + MARGIN }, 1);
    const g = { x0: raster.x0, z0: raster.z0, res: 1, w: raster.w, h: raster.h };
    const ground = new Float32Array(raster.w * raster.h).fill(NaN);
    const tiles = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const t = tileOf(`${tx + dx}_${tz + dz}`); if (t) tiles.push(t); }
    // ground first (its height), then the flags; a road face 3.5 m or more over the ground under it is a deck only
    for (const pass of ['ground', 'flags']) {
      for (const t of tiles) {
        const [ox, oy, oz] = t.origin;
        for (const m of t.meshes) {
          if ((pass === 'ground') !== (m.material === 'ground')) continue;
          const road = ROADISH.has(m.material);
          const flag = road ? F_ROAD | F_DECK : (FLAG_OF[m.material] ?? 0);
          const p = m.pos;
          const idx = m.idx;
          for (let q = 0; q + 2 < idx.length; q += 3) {
            const a = idx[q] * 3; const b = idx[q + 1] * 3; const c = idx[q + 2] * 3;
            const ax = p[a] + ox; const az = p[a + 2] + oz; const bx = p[b] + ox; const bz = p[b + 2] + oz; const cx = p[c] + ox; const cz = p[c + 2] + oz;
            if (Math.max(ax, bx, cx) < g.x0 || Math.min(ax, bx, cx) > g.x0 + g.w || Math.max(az, bz, cz) < g.z0 || Math.min(az, bz, cz) > g.z0 + g.h) continue;
            scanTriangle(g, ax, p[a + 1] + oy, az, bx, p[b + 1] + oy, bz, cx, p[c + 1] + oy, cz, (cell, y) => {
              if (pass === 'ground') { ground[cell] = y; return; }
              const gy = ground[cell];
              raster.data[cell] |= road && Number.isFinite(gy) && y > gy + 3.5 ? F_DECK : flag;
            });
          }
        }
      }
    }
    let markMask = null;
    for (const ring of pads) {
      const b = ringBox(ring);
      if (b.maxX < raster.x0 || b.minX > raster.x0 + raster.w || b.maxZ < raster.z0 || b.minZ > raster.z0 + raster.h) continue;
      raster.fill(ring, F_ZONE);
      if (markRings.includes(ring)) {
        markMask ??= new FlagRaster({ minX: raster.x0, minZ: raster.z0, maxX: raster.x0 + raster.w, maxZ: raster.z0 + raster.h }, 1);
        markMask.fill(ring, 1);
      }
    }
    const groundAt = (x, z) => {
      const i = Math.floor(x - g.x0);
      const j = Math.floor(z - g.z0);
      for (let r = 0; r <= 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const a = i + di; const bb = j + dj;
        if (a < 0 || bb < 0 || a >= g.w || bb >= g.h) continue;
        const y = ground[bb * g.w + a];
        if (Number.isFinite(y)) return y;
      }
      return NaN;
    };
    // the masses already made round this tile, then the lots
    const local = new RingIndex(16);
    for (const r of all.near({ minX: raster.x0, minZ: raster.z0, maxX: raster.x0 + raster.w, maxZ: raster.z0 + raster.h })) local.add(r);
    const res = edges.length ? infillLots({ edges, raster, index: local, viewAt, onRoad: () => 0, tileOf: () => ({ tx, tz }), rough }) : { lots: [], stats: { stations: 0, free: 0, rejected: 0 } };
    // the free ground behind the frontage lots (and a built up tile with no road): rows of lots along the main road
    // direction, clear of every flagged cell by INTERIOR.clearM (a dilated mask)
    const D = Math.ceil(INTERIOR.clearM);
    const near = new Uint8Array(raster.w * raster.h);
    const tmp = new Uint8Array(raster.w * raster.h);
    for (let j = 0; j < raster.h; j++) for (let i = 0; i < raster.w; i++) {
      let hit = 0;
      for (let k = Math.max(0, i - D); k <= Math.min(raster.w - 1, i + D) && !hit; k++) if (raster.data[j * raster.w + k] || !Number.isFinite(ground[j * raster.w + k])) hit = 1;
      tmp[j * raster.w + i] = hit;
    }
    for (let j = 0; j < raster.h; j++) for (let i = 0; i < raster.w; i++) {
      let hit = 0;
      for (let k = Math.max(0, j - D); k <= Math.min(raster.h - 1, j + D) && !hit; k++) if (tmp[k * raster.w + i]) hit = 1;
      near[j * raster.w + i] = hit;
    }
    const free = (x, z) => {
      const i = Math.floor(x - raster.x0);
      const j = Math.floor(z - raster.z0);
      return i >= 0 && j >= 0 && i < raster.w && j < raster.h && near[j * raster.w + i] === 0;
    };
    let lines = edges.map((e) => e.pts);
    for (let r = 1; !lines.length && r <= 3; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) lines.push(...(edgesByTile.get(`${tx + dx}_${tz + dz}`) ?? []).map((e) => e.pts));
    const own0 = res.lots.filter((l) => { const c = l.ring.reduce((a, p) => ({ x: a.x + p.x / 4, z: a.z + p.z / 4 }), { x: 0, z: 0 }); return c.x >= own.minX && c.x < own.maxX && c.z >= own.minZ && c.z < own.maxZ; });
    const taken = (ring) => { const b = ringBox(ring); return all.near(b, 1).some((q) => convexOverlap(q.ring, ring, -1)) || own0.some((q) => convexOverlap(q.ring, ring, -1)); };
    const inner = interiorLots({ own, angle: mainAngle(lines), free, taken, famAt, families: famDoc.families, tile: { tx, tz } });
    res.lots.push(...inner);
    totals.interior += inner.length;
    const plants = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) plants.push(...vegOf(`${tx + dx}_${tz + dz}`));
    const masses = [];
    for (const lot of res.lots) {
      const cx = lot.ring.reduce((a, p) => a + p.x, 0) / lot.ring.length;
      const cz = lot.ring.reduce((a, p) => a + p.z, 0) / lot.ring.length;
      if (cx < own.minX || cx >= own.maxX || cz < own.minZ || cz >= own.maxZ) continue;
      totals.lots++;
      const fam = lot.profile.replace('family:', '');
      const m = massOfLot(lot, fam, famDoc.families[fam], { tx, tz }, groundAt);
      if (!m) { totals.noGround++; continue; }
      const b = ringBox(m.ring);
      // the overlap test of the planting (review 2026-11-27 item 2): reported here, 0 once npm run vegetation:frame has
      // run on these masses (it reads them as buildings)
      totals.plantsInside += plants.filter((p) => p.x > b.minX - p.r && p.x < b.maxX + p.r && p.z > b.minZ - p.r && p.z < b.maxZ + p.r && convexOverlap(m.ring, [{ x: p.x - p.r, z: p.z - p.r }, { x: p.x + p.r, z: p.z - p.r }, { x: p.x + p.r, z: p.z + p.r }, { x: p.x - p.r, z: p.z + p.r }], 0)).length;
      if (all.near(b).some((r) => convexOverlap(r.ring, m.ring))) { totals.overlap++; continue; }
      // the check: no sample of the ring on a road face
      let onRoad = false;
      for (let u = 0.05; u < 1 && !onRoad; u += 0.15) for (let v = 0.05; v < 1 && !onRoad; v += 0.15) {
        const [p0, p1, , p3] = m.ring;
        const x = p0.x + (p1.x - p0.x) * u + (p3.x - p0.x) * v;
        const z = p0.z + (p1.z - p0.z) * u + (p3.z - p0.z) * v;
        if (raster.at(x, z) & (F_ROAD | F_DECK)) onRoad = true;
      }
      if (onRoad) { totals.onRoad++; continue; }
      // (P2-1043) no mass on a frame mark's ground: corners, edges and the inside sampled on an 8 by 8 grid (P2-1044: the old 15 percent steps never reached the far corners)
      let onMark = false;
      if (markMask) {
        for (let i = 0; i <= 7 && !onMark; i++) for (let k = 0; k <= 7 && !onMark; k++) {
          const [p0, p1, , p3] = m.ring;
          const uu = i / 7; const vv = k / 7;
          if (markMask.at(p0.x + (p1.x - p0.x) * uu + (p3.x - p0.x) * vv, p0.z + (p1.z - p0.z) * uu + (p3.z - p0.z) * vv) === 1) onMark = true;
        }
      }
      if (onMark) { totals.onMark++; continue; }
      // (P2-1044) a crown lowers a mass near its mark; a mass over a sight line (sampled like the mark's ground) is left out
      const crown = crownAt(cx, cz);
      if (m.y1 - m.y0 > crown) {
        m.y1 = Math.round((m.y0 + crown) * 100) / 100;
        totals.crowned++;
      }
      let inSight = false;
      for (let i = 0; i <= 7 && !inSight; i++) for (let k = 0; k <= 7 && !inSight; k++) {
        const [p0, p1, , p3] = m.ring;
        const uu = i / 7; const vv = k / 7;
        if (m.y1 > sightAt(p0.x + (p1.x - p0.x) * uu + (p3.x - p0.x) * vv, p0.z + (p1.z - p0.z) * uu + (p3.z - p0.z) * vv, 3)) inSight = true;
      }
      if (inSight) { totals.inSight++; continue; }
      all.add({ id: m.id, ring: m.ring, box: b });
      masses.push(m);
      totals.byFamily[fam] = (totals.byFamily[fam] ?? 0) + 1;
      totals.floors[m.floors] = (totals.floors[m.floors] ?? 0) + 1;
      totals.heightMaxM = Math.max(totals.heightMaxM, Math.round(m.y1 - m.y0));
      const d = field.zoneAt(cx - off[0], cz - off[1])?.district ?? '?';
      totals.byDistrict[d] = (totals.byDistrict[d] ?? 0) + 1;
    }
    if (masses.length) {
      totals.withMasses++;
      totals.masses += masses.length;
      out[id] = tileRecord(masses, { x: own.minX, y: byId.get(id).origin[1], z: own.minZ });
    } else if (builtUp) {
      let on = 0;
      for (let z = own.minZ + 0.5; z < own.maxZ; z += 5) for (let x = own.minX + 0.5; x < own.maxX; x += 5) if (Number.isFinite(ground[Math.floor(z - g.z0) * g.w + Math.floor(x - g.x0)])) on++;
      totals.builtUpBare.push({ id, groundShare: Math.round((on / 2500) * 100) / 100, why: `no lot on free frontage or in the interior (ground under ${Math.round((on / 2500) * 100)} percent of the tile, ${fams.length} of 9 samples built up; ${res.stats.stations} stations, ${res.stats.free} free, ${res.stats.rejected} rejected)` });
    }
    done++;
    if (done % 100 === 0) log(`${done} of ${want.length} tiles, ${totals.masses} masses, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  const ids = Object.keys(out).sort();
  const h = createHash('sha256');
  for (const id of ids) h.update(`${id}:${JSON.stringify(out[id])}\n`);
  const hash = h.digest('hex').slice(0, 16);
  const summary = { bakeHash: index.bakeHash, hash, seconds: Math.round((Date.now() - t0) / 100) / 10, ...totals, builtUpBareCount: totals.builtUpBare.length };
  const rep = path.join(ROOT, 'harness', 'reports', 'map', 'masses_frame');
  fs.mkdirSync(rep, { recursive: true });
  log(`${totals.tiles} frame tiles: ${totals.builtUp} built up (${totals.heritageOnly} more of ruin parks only), ${totals.withMasses} with masses (${totals.builtUpBare.length} built up without); ${totals.masses} masses of ${totals.lots} lots (${totals.interior} lots of the interior fill, ${totals.noGround} no ground, ${totals.overlap} overlapping, ${totals.onRoad} on a road, ${totals.onMark} on a frame mark's ground, ${totals.inSight} over a mark's sight line, ${totals.crowned} lowered under a mark's crown); tallest ${totals.heightMaxM} m; ${totals.plantsInside} planted trees or bushes inside a mass (0 after npm run vegetation:frame)`);
  log(`by family ${JSON.stringify(totals.byFamily)}; by district ${JSON.stringify(totals.byDistrict)}`);
  log(`output hash ${hash} on frame bake ${index.bakeHash} in ${summary.seconds} s`);
  if (o.dry) return summary;
  fs.writeFileSync(path.join(rep, 'summary.json'), JSON.stringify(summary, null, 1));
  const dir = path.join(o.tiles, 'masses');
  if (!o.only) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const counts = {};
  for (const id of ids) {
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(out[id]));
    counts[id] = out[id].m.length;
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({
    _doc: 'Plain building masses of the frame tiles (P2-475, tools/bake/areas/masses.mjs; do not edit by hand; not committed, it travels with the frame set). tiles: id -> mass count of <id>.json; a record m: [family index into families, y0, y1, grey shade, x0, z0, x1, z1, x2, z2, x3, z3], tile metres from x * size, origin y, z * size. The grey blockout until each family kit lands. bakeHash: the frame set they stand on; hash: of every tile record.',
    version: 1, bakeHash: index.bakeHash, size: SIZE, hash, families: MASS_FAMILIES, tiles: counts,
  }, null, 1));
  log(`wrote ${ids.length} tile files to ${path.relative(ROOT, dir)}`);
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildFrameMasses().catch((e) => { console.error(e); process.exit(1); });
}
