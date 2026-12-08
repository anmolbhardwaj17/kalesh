// The far ring bake (P2-012): reads a baked tile folder and writes its far meshes beside the tiles, in <folder>/lod/:
//   shells/<tx>_<tz>.kfl   the block shells and ground of one 250 m tile (the shells ring, about 375 to 900 m)
//   sky/<cx>_<cz>.kfl      the skyline of one 1 km cell (always loaded, drawn past the shells)
//   skirt/<cx>_<cz>.kfl    (P2-554) the ground skirt of one 1 km cell past the map's edge, SKIRT_M out
//   index.json             what was written, the bake hash it was made from, the level settings and lodHash (the
//                          hash of every file written, the same on every run of the same tiles)
// It reads only the finished tiles (no source data), so it runs after `npm run bake -- pilot` in about a minute and
// never moves the map. Usage: node tools/bake/lod/build.ts [folder] (default game/world/tiles). (P2-554) The composite
// city's folder (game/world/tiles_city, `npm run rimtiles` runs it there) works too: its tile files are relative to
// game/world/ and its bakeHash is the composite's compositeHash, so one lod folder covers the whole map.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeT1 } from '../tile/codec.ts';
import { BLOCK_MATERIALS, KIND_NONE, KIND_RGB, KIND_WATER, Blocks, GROUND_KINDS, Ground, Grid, SHELL_SPEC, SKIRT_DROP, SKIRT_M, SKIRT_SINK_M, SKY_SPEC, encodeKFL1, farMesh, skirtMesh, skirtSquares } from './farlod.ts';
import type { FarMesh } from './farlod.ts';
import { MASSES, massSolids } from '../areas/masses.ts';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { readRingAreas } from '../sources/ringareas.ts';
import { CLASS_NAMES, CLASS_SAND, CLASS_WATER, ClassGrid, classOfAreas, extendedGameToReal, ringParts, warpFold } from './ring.ts';
import type { EdgeRing } from './ring.ts';
import { FEATHER_M, bandCells, bandMesh, boundarySegments, continueRiver, classSample, coverage, drawnClass, riverJoin, toKm, toWorld } from './band.ts';
import type { BandInput, Frame } from './band.ts';
import { readRingBridges, readRingBuildings, readRingRoads } from '../sources/ringbuildings.ts';
import { buildLights, encodeKLT1 } from './lights.ts';
import type { LightRoadIn } from './lights.ts';
import { SurfaceIndex, addRoads, roadPieces, roadWidth } from './bandroads.ts';
import { applyVillages, houseMesh, placeVillages, rowMesh, treeRows, villageHouses } from './bandfill.ts';
import type { House, RowPiece } from './bandfill.ts';
import type { BandRoad } from './bandroads.ts';
import { AREA_TYPES, AREA_TYPE_NAMES, BAND_SPEC, CARD_KM, DECK_TOP_M, MASS_END_KM, MASS_SPEC, SHELL_KM, TypeGrid, bandBlockMesh, blockCoverage, bridgeDecks, cardMesh, deckMesh, extendedRealToGame, massBlocks, massCells, placeFootprints, shellBlocks, sightCap } from './bandblocks.ts';
import type { BandBlocksInput } from './bandblocks.ts';
import type { Deck } from './bandblocks.ts';
import { bucketRgb, colourBucket, emptyMesh } from './farlod.ts';
import { bakeRim, rimMarks, rimSkip, sightLines } from './rimbake.ts';
import { readRimModels, skylineRows } from '../sources/rimsources.ts';
import { SheetHeight, WetMask, carveMap, carveVerts, groundOverWater, sinkUnderSheet } from './riverjoin.ts';
import type { SheetFile } from './riverjoin.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SKY_CELL = 1000;
/** (P2-1019) the six edge places of the band's seam check (game/data/grey_fly_places.json). */
const BAND_PLACES = ['exit_x1', 'exit_x3', 'exit_x4', 'edge_civil_lines', 'edge_east_bund', 'edge_ring_rail'];
const GROUND_M = 5;
/** (P2-1040) the tile materials the river sheet's carve lowers (river_sheet.gd CARVE_MATS; `skirt` is no far ground). */
const CARVE_MATS = new Set(['ground', 'plot', 'lawn', 'bed', 'moat']);
/** (P2-1040) how far under the sheet's water the far ground of a wet cell stands at most. */
const SHEET_UNDER_M = 0.3;

interface TileMeshes {
  key: string;
  tx: number;
  tz: number;
  size: number;
  origin: [number, number, number];
  ground: { pos: Float32Array; idx: Uint32Array; kind: number }[];
  blocks: { pos: Float32Array; idx: Uint32Array; code: Float32Array | null }[];
  /** (P2-475) the tile's tall plain masses, for the skyline only (its blocks carry every mass for the shells ring) */
  tall?: { pos: Float32Array; idx: Uint32Array; code: Float32Array | null };
}

function readTile(file: string, carve?: Map<string, number>, moved?: { n: number }): TileMeshes {
  const bytes = new Uint8Array(fs.readFileSync(file));
  const d = decodeT1(bytes, false);
  const h = d.header;
  const [ox, oy, oz] = h.origin;
  const world = (a: Float32Array): Float32Array => {
    for (let i = 0; i < a.length; i += 3) { a[i] = (a[i] as number) + ox; a[i + 1] = (a[i + 1] as number) + oy; a[i + 2] = (a[i + 2] as number) + oz; }
    return a;
  };
  const out: TileMeshes = { key: `${h.tile.x}_${h.tile.z}`, tx: h.tile.x, tz: h.tile.z, size: h.tile.size, origin: h.origin, ground: [], blocks: [] };
  for (const m of h.meshes) {
    const kind = GROUND_KINDS[m.material];
    const isBlock = BLOCK_MATERIALS.has(m.material);
    if (kind === undefined && !isBlock) continue;
    const raw = d.f32(m.pos, m.vertices * 3);
    // (P2-1040) the river sheet's carve, as the game applies it when it reads the tile (river_sheet.gd carve_tile)
    if (carve && moved && CARVE_MATS.has(m.material)) moved.n += carveVerts(raw, carve);
    const pos = world(raw);
    const idx = d.u32(m.idx, m.indices);
    if (isBlock) out.blocks.push({ pos, idx, code: m.uv2 !== undefined ? d.f32(m.uv2, m.vertices * 2) : null });
    else out.ground.push({ pos, idx, kind: kind as number });
  }
  return out;
}

async function main(): Promise<void> {
  const folder = path.resolve(ROOT, process.argv[2] ?? 'game/world/tiles');
  const index = JSON.parse(fs.readFileSync(path.join(folder, 'index.json'), 'utf8')) as { bakeHash?: string; compositeHash?: string; size: number; tiles: { id: string; x: number; z: number; file: string }[] };
  // (P2-554) the composite city: files relative to game/world/, its hash the composite's
  const composite = typeof index.compositeHash === 'string';
  const base = composite ? path.dirname(folder) : folder;
  const bakeHash = composite ? (index.compositeHash as string) : (index.bakeHash as string);
  const t0 = Date.now();
  // (P2-1040) the Yamuna sheet of the composite city (game/data/river_sheet.json, npm run yamuna) when it is of this
  // city's two bakes: the far ground is made from the tiles as the game draws them (the carve), stands under the
  // sheet's water in every wet cell, and the band's river join counts the sheet as water inside the map.
  // `--river=off` leaves it out; `--river=check` only measures (no carve, no sink: the before of the checks).
  const riverCheckOnly = process.argv.includes('--river=check');
  const riverFile = path.join(ROOT, 'game', 'data', 'river_sheet.json');
  let sheet: { doc: SheetFile; wet: WetMask; height: SheetHeight; hash: string } | null = null;
  if (composite && !process.argv.includes('--river=off') && fs.existsSync(riverFile)) {
    const text = fs.readFileSync(riverFile, 'utf8');
    const doc = JSON.parse(text) as SheetFile & { key?: { pilot?: string; frame?: string } };
    const keys = index as unknown as { pilot?: { bakeHash?: string }; frame?: { bakeHash?: string } };
    if (doc.wet && doc.key?.pilot === keys.pilot?.bakeHash && doc.key?.frame === keys.frame?.bakeHash) {
      sheet = { doc, wet: new WetMask(doc.wet), height: new SheetHeight(doc), hash: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) };
    } else console.warn(`far rings: the river sheet is of pilot ${doc.key?.pilot} and frame ${doc.key?.frame}, the city of ${keys.pilot?.bakeHash} and ${keys.frame?.bakeHash}: left out (npm run yamuna)`);
  }
  const carved = { n: 0 };
  const tiles = [...index.tiles].sort((a, b) => a.z - b.z || a.x - b.x).map((t) => {
    const cv = riverCheckOnly ? undefined : sheet?.doc.carve?.[t.id];
    return readTile(path.join(base, t.file), cv ? carveMap(cv) : undefined, carved);
  });
  const size = index.size;
  // (P2-475) the composite city's frame tiles carry their plain building masses (tools/bake/areas/masses.mjs) as blocks
  if (composite) {
    const mdir = path.join(base, 'tiles_frame', 'masses');
    const mi = fs.existsSync(path.join(mdir, 'index.json')) ? (JSON.parse(fs.readFileSync(path.join(mdir, 'index.json'), 'utf8')) as { bakeHash: string; tiles: Record<string, number> }) : null;
    const frameBake = (index as unknown as { frame?: { bakeHash?: string } }).frame?.bakeHash;
    const sets = new Map((index.tiles as unknown as { id: string; set?: string }[]).map((t) => [t.id, t.set]));
    let n = 0;
    if (mi && mi.bakeHash === frameBake) {
      for (const t of tiles) {
        if (sets.get(t.key) !== 'frame' || !mi.tiles[t.key]) continue;
        const rec = JSON.parse(fs.readFileSync(path.join(mdir, `${t.key}.json`), 'utf8')) as { m: number[][] };
        const s = massSolids(rec.m, { x: t.tx * size, y: t.origin[1], z: t.tz * size });
        t.blocks.push({ pos: s.pos, idx: s.idx, code: s.code });
        const tall = massSolids(rec.m, { x: t.tx * size, y: t.origin[1], z: t.tz * size }, MASSES.skylineMinM);
        t.tall = { pos: tall.pos, idx: tall.idx, code: tall.code };
        n += rec.m.length;
      }
      console.log(`far rings: ${n} plain building masses of the frame tiles as blocks (P2-475)`);
    } else if (mi) console.warn(`far rings: the masses are of frame bake ${mi.bakeHash}, the city of ${frameBake}: left out (node tools/bake/areas/masses.mjs)`);
  }
  // the world ground grid over every tile (whole 1 km cells, so the skyline's ground is inside it too)
  const cx0 = Math.floor(Math.min(...tiles.map((t) => t.tx * size)) / SKY_CELL), cx1 = Math.floor(Math.max(...tiles.map((t) => (t.tx + 1) * size - 1)) / SKY_CELL);
  const cz0 = Math.floor(Math.min(...tiles.map((t) => t.tz * size)) / SKY_CELL), cz1 = Math.floor(Math.max(...tiles.map((t) => (t.tz + 1) * size - 1)) / SKY_CELL);
  const gx0 = cx0 * SKY_CELL, gz0 = cz0 * SKY_CELL;
  const ground = new Ground(new Grid(gx0, gz0, GROUND_M, ((cx1 - cx0 + 1) * SKY_CELL) / GROUND_M, ((cz1 - cz0 + 1) * SKY_CELL) / GROUND_M));
  for (const t of tiles) for (const s of t.ground) ground.addLow(s.pos, s.idx);
  for (const t of tiles) for (const s of t.ground) ground.addKind(s.pos, s.idx, s.kind);
  ground.fill();
  // (P2-554) no far ground past the map's edge: the skirt stands there (the filled grid kept the mean height there)
  {
    const have = new Set(tiles.map((t) => `${t.tx}_${t.tz}`));
    const g = ground.grid;
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + (i + 0.5) * g.g, z = g.z0 + (j + 0.5) * g.g;
      if (!have.has(`${Math.floor(x / size)}_${Math.floor(z / size)}`)) ground.kind[j * g.nx + i] = KIND_NONE;
    }
  }
  // (P2-1040) every wet cell of the sheet: far ground of the water kind, at least SHEET_UNDER_M under the water
  let riverEntry: Record<string, unknown> | null = null;
  const wetPts = new Map<string, [number, number, number][]>();
  if (sheet) {
    const sunk = riverCheckOnly ? { cells: 0, lowered: 0, ringLowered: 0, maxM: 0 } : sinkUnderSheet(ground.grid, ground.low, ground.kind, sheet.wet, sheet.height, KIND_WATER, SHEET_UNDER_M);
    for (const [x, z] of sheet.wet.cells()) {
      const y = sheet.height.at(x, z);
      if (Number.isNaN(y)) continue;
      const k = `${Math.floor(x / size)}_${Math.floor(z / size)}`;
      const l = wetPts.get(k);
      if (l) l.push([x, z, y]); else wetPts.set(k, [[x, z, y]]);
    }
    const carveList = sheet.doc.carve ?? {};
    riverEntry = { sheetHash: sheet.hash, carveTiles: Object.keys(carveList).length, carveListed: Object.values(carveList).reduce((a, l) => a + l.length / 4, 0), carvedVertices: carved.n, wetCells: sunk.cells, wetLowered: sunk.lowered, ringLowered: sunk.ringLowered, wetLoweredMaxM: sunk.maxM, underM: SHEET_UNDER_M, checkOnly: riverCheckOnly };
    console.log(`far rings: the river sheet ${sheet.hash}: the carve lowered ${carved.n} ground vertices in ${Object.keys(carveList).length} tiles (P2-1038's list); ${sunk.cells} wet cells of the far ground set to water, ${sunk.lowered} of them and ${sunk.ringLowered} dry cells beside them lowered to ${SHEET_UNDER_M} m under the sheet (up to ${sunk.maxM} m)`);
  }
  const shellOver = { tiles: 0, samples: 0, over: 0, worstM: 0, overTiles: [] as string[] };
  const groundRgb = Object.values(KIND_RGB) as [number, number, number][];
  const out = path.join(folder, 'lod');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'shells'), { recursive: true });
  fs.mkdirSync(path.join(out, 'sky'), { recursive: true });
  fs.mkdirSync(path.join(out, 'skirt'), { recursive: true });
  fs.mkdirSync(path.join(out, 'band'), { recursive: true });
  fs.mkdirSync(path.join(out, 'mass'), { recursive: true });
  const files: [string, Uint8Array][] = [];
  const write = (rel: string, bytes: Uint8Array): void => {
    fs.writeFileSync(path.join(out, rel), bytes);
    files.push([rel, bytes]);
  };
  const shells: Record<string, { bytes: number; tris: number }> = {};
  const addBlocks = (b: Blocks, t: TileMeshes): void => {
    for (const s of t.blocks) {
      const code = s.code;
      b.add(s.pos, s.idx, (v) => (code ? (code[v * 2] as number) : -1));
    }
  };
  let shellTris = 0, shellBytes = 0;
  for (const t of tiles) {
    const x0 = t.tx * size, z0 = t.tz * size;
    // buildings may stand a little past their tile (a shell goes whole to the tile of its centroid): the block grid
    // takes the tile plus a margin, the ground only the tile's own square
    const margin = 60;
    const b = new Blocks(new Grid(x0 - margin, z0 - margin, SHELL_SPEC.blockM, (size + 2 * margin) / SHELL_SPEC.blockM, (size + 2 * margin) / SHELL_SPEC.blockM));
    addBlocks(b, t);
    const m = farMesh(b, ground, SHELL_SPEC, t.origin, [x0, z0, x0 + size, z0 + size]);
    // (P2-1040) the check: the shell's ground under the sheet's water at every wet cell of the tile
    const wp = wetPts.get(t.key);
    if (wp) {
      const r = groundOverWater(m, t.origin, wp, groundRgb);
      shellOver.tiles++; shellOver.samples += r.samples; shellOver.over += r.over; shellOver.worstM = Math.max(shellOver.worstM, r.worstM);
      if (r.over > 0) shellOver.overTiles.push(t.key);
    }
    const bytes = encodeKFL1(m, t.origin);
    write(`shells/${t.key}.kfl`, bytes);
    shells[t.key] = { bytes: bytes.length, tris: m.idx.length / 3 };
    shellTris += m.idx.length / 3;
    shellBytes += bytes.length;
  }
  if (riverEntry) {
    riverEntry.shells = { tiles: shellOver.tiles, samples: shellOver.samples, over: shellOver.over, worstM: shellOver.worstM, overTiles: shellOver.overTiles.slice(0, 20) };
    console.log(`far rings: shell ground over the river sheet's water: ${shellOver.over} of ${shellOver.samples} wet cell centres in ${shellOver.tiles} shell tiles (worst ${shellOver.worstM} m over)${shellOver.overTiles.length ? ` in ${shellOver.overTiles.slice(0, 12).join(' ')}` : ''}`);
  }
  // the skyline: every 1 km cell that holds a tile
  const sky: Record<string, { bytes: number; tris: number; origin: number[] }> = {};
  const byCell = new Map<string, TileMeshes[]>();
  for (const t of tiles) {
    const k = `${Math.floor((t.tx * size) / SKY_CELL)}_${Math.floor((t.tz * size) / SKY_CELL)}`;
    if (!byCell.has(k)) byCell.set(k, []);
    (byCell.get(k) as TileMeshes[]).push(t);
  }
  let skyTris = 0, skyBytes = 0;
  for (const [k, list] of byCell) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    const x0 = cx * SKY_CELL, z0 = cz * SKY_CELL;
    const margin = 64;
    const b = new Blocks(new Grid(x0 - margin, z0 - margin, SKY_SPEC.blockM, (SKY_CELL + 2 * margin) / SKY_SPEC.blockM, (SKY_CELL + 2 * margin) / SKY_SPEC.blockM));
    // a block of the margin belongs to the cell of its tile only: blocks of tiles in other cells are not added
    // (P2-475) the masses of a frame tile reach the skyline only when tall: the low rows are its shells ring's
    for (const t of list) {
      if (!t.tall) addBlocks(b, t);
      else addBlocks(b, { ...t, blocks: [...t.blocks.slice(0, -1), t.tall] });
    }
    const origin: [number, number, number] = [x0, Math.min(...list.map((t) => t.origin[1])), z0];
    // the ground of a skyline cell only where its tiles are (a cell at the map's edge has no ground past it)
    const m: FarMesh = farMesh(b, ground, SKY_SPEC, origin, [x0, z0, x0 + SKY_CELL, z0 + SKY_CELL], 3.0);
    const bytes = encodeKFL1(m, origin);
    write(`sky/${k}.kfl`, bytes);
    sky[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin };
    skyTris += m.idx.length / 3;
    skyBytes += bytes.length;
  }
  // (P2-554) the ground skirt: every 250 m square within SKIRT_M of the map that is not on it, at the ground of the
  // nearest point of the map's boundary squares, per 1 km cell; until the region beyond the map (P2-039)
  const mapKeys = new Set(tiles.map((t) => t.key));
  const { cells: skirtCells, boundary } = skirtSquares(mapKeys, size, SKIRT_M, SKY_CELL);
  const edgeCache = new Map<string, { h: number; d: number }>();
  const edge = (x: number, z: number): { h: number; d: number } => {
    const k = `${x}_${z}`;
    const hit = edgeCache.get(k);
    if (hit) return hit;
    let best = Infinity, bx = x, bz = z;
    for (const [tx, tz] of boundary) {
      const qx = Math.min(Math.max(x, tx * size), (tx + 1) * size), qz = Math.min(Math.max(z, tz * size), (tz + 1) * size);
      const d = Math.hypot(x - qx, z - qz);
      if (d < best) { best = d; bx = qx; bz = qz; }
    }
    // the ground a few metres inside the map (the grid's cell centres stop half a cell short of the edge)
    const ix = Math.min(Math.max(bx, Math.floor(bx / size) * size + 3), Math.floor(bx / size) * size + size - 3);
    const iz = Math.min(Math.max(bz, Math.floor(bz / size) * size + 3), Math.floor(bz / size) * size + size - 3);
    const inside = mapKeys.has(`${Math.floor(ix / size)}_${Math.floor(iz / size)}`) ? [ix, iz] : [bx, bz];
    const e = { h: ground.at(inside[0] as number, inside[1] as number), d: best };
    edgeCache.set(k, e);
    return e;
  };
  const touches = (tx: number, tz: number): boolean => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (mapKeys.has(`${tx + dx}_${tz + dz}`)) return true;
    return false;
  };
  const skirt: Record<string, { bytes: number; tris: number; origin: number[] }> = {};
  let skirtTris = 0, skirtBytes = 0;
  const skirtY = (x: number, z: number): number => {
    const e = edge(x, z);
    return e.h - SKIRT_SINK_M - SKIRT_DROP * e.d;
  };
  const writeSkirt = (k: string, m: FarMesh, origin: [number, number, number]): void => {
    const bytes = encodeKFL1(m, origin);
    write(`skirt/${k}.kfl`, bytes);
    skirt[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin };
    skirtTris += m.idx.length / 3;
    skirtBytes += bytes.length;
  };
  // (P2-1019) the composite city: the backdrop band of edge.json with its ground class map; the pilot keeps P2-554's skirt
  let band: Record<string, unknown> | null = null;
  // (P2-1020) the band's blocks: shells per 250 m tile, massing per 1 km cell, one file of impostor cards
  const bandShells: Record<string, { bytes: number; tris: number; origin: number[]; cell: string }> = {};
  const bandMass: Record<string, { bytes: number; tris: number; origin: number[] }> = {};
  let bandCards: { bytes: number; tris: number; origin: number[]; cards: number } | null = null;
  let bandBlocks: Record<string, unknown> | null = null;
  // (P2-1021) the skyline rim past the band: one mesh, rim.kfl
  let rimEntry: Record<string, unknown> | null = null;
  // (P2-1023) the band's night lights: one MultiMesh buffer, lights.klt
  let lightsEntry: Record<string, unknown> | null = null;
  const offset = (index as unknown as { offset?: [number, number] }).offset;
  if (composite && offset) {
    const tb = Date.now();
    const design = (f: string): string => path.join(ROOT, 'harness', 'design', 'map', 'roads', f);
    const edgeDoc = JSON.parse(fs.readFileSync(design('edge.json'), 'utf8')) as EdgeRing;
    const warp = loadWarp(JSON.parse(fs.readFileSync(design('warp.json'), 'utf8')) as WarpFile);
    const ext = extendedGameToReal(warp);
    const { areas } = readRingAreas(ROOT);
    // the class raster over the areas' real box, 25 m
    let rx0 = Infinity, ry0 = Infinity, rx1 = -Infinity, ry1 = -Infinity;
    for (const a of areas) { rx0 = Math.min(rx0, a.box[0]); ry0 = Math.min(ry0, a.box[1]); rx1 = Math.max(rx1, a.box[2]); ry1 = Math.max(ry1, a.box[3]); }
    const RC = 0.025;
    const cg = new ClassGrid(rx0, ry0, RC, Math.ceil((rx1 - rx0) / RC), Math.ceil((ry1 - ry0) / RC));
    for (const a of [...areas].sort((p, q) => p.cls - q.cls)) cg.fill(a.rings, a.cls);
    const frame: Frame = { ox: offset[0], oz: offset[1] };
    const parts = ringParts(edgeDoc);
    const bin: BandInput = { frame, parts, polygon: edgeDoc.polygon, map: mapKeys, size, cell: SKY_CELL, classAt: (p) => cg.at(ext(p)) };
    const bc = bandCells(bin);
    // (P2-1040) the band's river starts where the map's water ends at the edge (the tiles' own or the river sheet's)
    const mapWater = (x: number, z: number): boolean => ground.kindAt(x, z) === KIND_WATER || (sheet?.wet.at(x, z) ?? false);
    const riverCells = riverCheckOnly ? 0 : continueRiver(bc, SKY_CELL, boundarySegments(mapKeys, size), size, mapWater);
    console.log(`band river: ${riverCells} band cells turned water where the map's water meets the edge`);
    // (P2-1033) the villages of the band's fields: their cells turn built (the shader's roof mosaic), their houses stand
    const edgeD = (x: number, z: number): number => edge(x, z).d;
    const villages = placeVillages(bc, SKY_CELL, edgeD);
    const vCells = applyVillages(bc, SKY_CELL, villages);
    const houses: House[] = villages.flatMap((v, i) => villageHouses(v, vCells[i] as [number, number][]));
    // (P2-1020) the warp's inverse past its data (real km to game km), for the band's OSM footprints and roads
    const r2g = extendedRealToGame((p) => warp.realToGame(p), ext);
    const ringRoads = readRingRoads(ROOT);
    const bandGround = new Map<string, { m: FarMesh; origin: [number, number, number] }>();
    const surf = new SurfaceIndex();
    for (const k of [...bc.cells.keys()].sort()) {
      const [cx, cz] = k.split('_').map(Number) as [number, number];
      const g = bc.cells.get(k) as Uint8Array;
      let lo = Infinity;
      for (let j = 0; j <= bc.per; j += bc.per / 4) for (let i = 0; i <= bc.per; i += bc.per / 4) lo = Math.min(lo, skirtY(cx * SKY_CELL + (i * SKY_CELL) / bc.per, cz * SKY_CELL + (j * SKY_CELL) / bc.per));
      const origin: [number, number, number] = [cx * SKY_CELL, Math.round(lo), cz * SKY_CELL];
      const fine = (x: number, z: number): boolean => touches(Math.floor(x / size), Math.floor(z / size));
      const m = bandMesh(k, g, bc.per, SKY_CELL, fine, skirtY, origin, (x, z) => edgeD(x, z) / FEATHER_M);
      surf.add(m, origin);
      bandGround.set(k, { m, origin });
    }
    // (P2-1028) the band's main roads painted on its ground (ROAD_RULES.md 19.3): ribbons in the skirt cell meshes, no
    // new draw; a piece on water is left out (a river bridge is the band blocks' deck)
    const tr = Date.now();
    const bandRoadsIn: BandRoad[] = [];
    for (const rd of ringRoads) {
      const cls = rd.tags.highway ?? (rd.tags.aeroway === 'runway' ? 'runway' : null);
      if (!cls) continue;
      const lanes = Number.parseInt(rd.tags.lanes ?? '', 10);
      const oneway = rd.tags.oneway === 'yes' || cls === 'motorway' || cls.endsWith('_link');
      bandRoadsIn.push({ line: rd.line.map((q) => toWorld(frame, r2g(q))), width: roadWidth(cls, Number.isFinite(lanes) ? lanes : null, oneway), cls, bridge: rd.tags.bridge !== undefined && rd.tags.bridge !== 'no' });
    }
    const keepRoad = (r: BandRoad, x: number, z: number): boolean => {
      const c = drawnClass(bc, SKY_CELL, x, z);
      return c !== 0 && c !== CLASS_WATER && !(r.bridge && c === CLASS_SAND);
    };
    const pieces = roadPieces(bandRoadsIn, keepRoad, SKY_CELL);
    const roadStats = { roads: bandRoadsIn.length, pieces: 0, km: 0, tris: 0, cells: 0, byClass: {} as Record<string, number> };
    // (P2-1033) the tree rows of the band's fields (never on a road), and the villages' houses, per skirt cell
    const blocked = (x: number, z: number, r: number): boolean => {
      const cx = Math.floor(x / SKY_CELL), cz = Math.floor(z / SKY_CELL);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        for (const p of pieces.get(`${cx + dx}_${cz + dz}`) ?? []) {
          const ux = p.b[0] - p.a[0], uz = p.b[1] - p.a[1], l2 = ux * ux + uz * uz;
          const t = l2 > 0 ? Math.min(1, Math.max(0, ((x - p.a[0]) * ux + (z - p.a[1]) * uz) / l2)) : 0;
          if (Math.hypot(x - p.a[0] - t * ux, z - p.a[1] - t * uz) < r + Math.hypot(p.sa[0], p.sa[1])) return true;
        }
      }
      return false;
    };
    // (P2-1040) no band tree row stands in water: its two ends and middle off the band's water and sand and off the
    // map's water (the tiles' own or the river sheet's); the rows that would are left out
    const wetRow = (x: number, z: number): boolean => { const c = drawnClass(bc, SKY_CELL, x, z); return c === CLASS_WATER || c === CLASS_SAND || mapWater(x, z); };
    const allRows = treeRows(bc, SKY_CELL, edgeD, blocked);
    const rowsWet = allRows.filter((r) => wetRow(r.a[0], r.a[1]) || wetRow(r.b[0], r.b[1]) || wetRow((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2));
    const rows = riverCheckOnly ? allRows : allRows.filter((r) => !rowsWet.includes(r));
    console.log(`band tree rows in water: ${rowsWet.length} of ${allRows.length}${riverCheckOnly ? ' (kept: --river=check)' : ' left out'}${rowsWet.length ? ` (first at ${rowsWet.slice(0, 4).map((r) => `${Math.round(r.a[0])}, ${Math.round(r.a[1])}`).join('; ')})` : ''}`);
    const fillBy = new Map<string, { rows: RowPiece[]; houses: House[] }>();
    const fillOf = (x: number, z: number): { rows: RowPiece[]; houses: House[] } => {
      const k = `${Math.floor(x / SKY_CELL)}_${Math.floor(z / SKY_CELL)}`;
      let f = fillBy.get(k);
      if (!f) { f = { rows: [], houses: [] }; fillBy.set(k, f); }
      return f;
    };
    for (const r of rows) fillOf((r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2).rows.push(r);
    for (const h of houses) if (!blocked(h.x, h.z, 6)) fillOf(h.x, h.z).houses.push(h);
    const fillStats = { villages: villages.length, villageCells: vCells.reduce((a, c) => a + c.length, 0), houses: 0, rows: rows.length, rowsInWater: rowsWet.length, rowKm: 0, tris: 0 };
    for (const r of rows) fillStats.rowKm += Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) / 1000;
    for (const k of [...bandGround.keys()].sort()) {
      const { m, origin } = bandGround.get(k) as { m: FarMesh; origin: [number, number, number] };
      const ps = pieces.get(k) ?? [];
      if (ps.length) {
        roadStats.tris += addRoads(m, ps, (x, z) => surf.y(x, z), skirtY, origin);
        roadStats.pieces += ps.length;
        roadStats.cells++;
        for (const p of ps) roadStats.km += Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / 1000;
      }
      const fill = fillBy.get(k);
      if (fill) {
        const gy = (x: number, z: number): number => surf.y(x, z) ?? skirtY(x, z);
        for (const r of fill.rows) fillStats.tris += rowMesh(m, r, gy, origin);
        for (const h of fill.houses) { fillStats.tris += houseMesh(m, h, gy, origin); fillStats.houses++; }
      }
      writeSkirt(k, m, origin);
    }
    fillStats.rowKm = Math.round(fillStats.rowKm * 10) / 10;
    console.log(`band fill: ${fillStats.villages} villages (${fillStats.villageCells} cells, ${fillStats.houses} houses), ${fillStats.rows} tree row pieces (${fillStats.rowKm} km), ${fillStats.tris} triangles in the skirt cells (no new draw)`);
    for (const r of bandRoadsIn) {
      const ps = roadPieces([r], keepRoad, SKY_CELL);
      let km = 0;
      for (const l of ps.values()) for (const p of l) km += Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) / 1000;
      if (km > 0) roadStats.byClass[r.cls] = Math.round(((roadStats.byClass[r.cls] ?? 0) + km) * 10) / 10;
    }
    roadStats.km = Math.round(roadStats.km * 10) / 10;
    console.log(`band roads: ${roadStats.km} km painted (${JSON.stringify(roadStats.byClass)}) as ${roadStats.pieces} pieces, ${roadStats.tris} triangles in ${roadStats.cells} of ${bandGround.size} skirt cells (no new draw) from ${bandRoadsIn.length} OSM roads; ${((Date.now() - tr) / 1000).toFixed(1)} s`);
    // the checks: coverage per part, the class against OSM at 500 points, the river at the edge, the warp past its data
    const cov = coverage(bin, bc);
    const cls = classSample(bin, bc, (p) => classOfAreas(ext(p), areas));
    const segs = boundarySegments(mapKeys, size);
    const yam = edgeDoc.stretches.find((st) => st.name === 'The Yamuna, south');
    const pl = (JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'grey_fly_places.json'), 'utf8')) as { places?: { id: string; name: string; x: number; z: number }[] } | { id: string; name: string; x: number; z: number }[]);
    const flyPlaces = Array.isArray(pl) ? pl : (pl.places ?? []);
    const at = (id: string): [number, number] => {
      const q = flyPlaces.find((r) => r.id === id);
      return q ? [q.x, q.z] : [NaN, NaN];
    };
    // the edge views of the seam check (scenario far_ring_edge): from 300 m over each place looking out away from
    // the map's middle (far_ring_rough's rule), the ground just inside and just outside the map's boundary every
    // 25 m in front of the camera: pairs [inside x, y, z, outside x, y, z], 30 m each side of the line
    const MID: [number, number] = [-1500, 750];
    const views: { id: string; name: string; x: number; z: number; look: [number, number]; pairs: number[][] }[] = [];
    for (const id of BAND_PLACES) {
      const q = flyPlaces.find((r) => r.id === id);
      if (!q) continue;
      const l = Math.hypot(q.x - MID[0], q.z - MID[1]) || 1;
      const look: [number, number] = [(q.x - MID[0]) / l, (q.z - MID[1]) / l];
      const pairs: number[][] = [];
      for (const [mx, mz, nx, nz] of segs) {
        for (let s2 = -size / 2 + 12.5; s2 < size / 2; s2 += 25) {
          const x = mx + (nz !== 0 ? s2 : 0), z = mz + (nx !== 0 ? s2 : 0);
          const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz);
          // in front (within about 40 degrees of the look), 200 to 1500 m out
          if (d < 200 || d > 1500 || (dx * look[0] + dz * look[1]) / d < 0.75) continue;
          const xi = x - nx * 30, zi = z - nz * 30, xo = x + nx * 30, zo = z + nz * 30;
          if (drawnClass(bc, SKY_CELL, xo, zo) === 0) continue;
          pairs.push([xi, ground.at(xi, zi), zi, xo, skirtY(xo, zo), zo].map((v) => Math.round(v * 10) / 10));
        }
      }
      views.push({ id, name: q.name, x: q.x, z: q.z, look: [Math.round(look[0] * 1000) / 1000, Math.round(look[1] * 1000) / 1000], pairs });
    }
    write('band_edge.json', new TextEncoder().encode(JSON.stringify({ _doc: 'P2-1019: the edge views of scenario far_ring_edge (tools/bake/lod/build.ts): per place its look (away from the map middle) and the ground pairs just inside and outside the map boundary in front of it, [inside x, y, z, outside x, y, z] world metres.', places: views }) + '\n'));
    console.log(`band edge views: ${views.map((v) => `${v.id} ${v.pairs.length} pairs`).join(', ')}`);
    // (P2-1040) water inside the map: the tiles' own water or the river sheet's (its wet mask)
    const insideWater = mapWater;
    const bandWater = (x: number, z: number): boolean => drawnClass(bc, SKY_CELL, x, z) === CLASS_WATER;
    const river = {
      exit_x4: riverJoin(segs, size, [at('exit_x4')], 1500, insideWater, bandWater),
      yamuna_south: riverJoin(segs, size, (yam?.p ?? []).map((q) => toWorld(frame, q)), 600, insideWater, bandWater),
    };
    // the fold check over the band, past the warp's data only
    const past: [number, number][] = [];
    for (const [k, g] of bc.cells) {
      const [cx, cz] = k.split('_').map(Number) as [number, number];
      for (let j = 0; j < bc.per; j += 5) for (let i = 0; i < bc.per; i += 5) {
        if (!g[j * bc.per + i]) continue;
        const km = toKm(frame, cx * SKY_CELL + (i + 0.5) * 50, cz * SKY_CELL + (j + 0.5) * 50);
        past.push(km);
      }
    }
    const pastWarp = past.filter((q) => !warp.gameToReal(q)).length;
    const fold = warpFold(ext, past);
    const counts: Record<string, number> = {};
    for (const g of bc.cells.values()) for (const v of g) if (v) counts[CLASS_NAMES[v] as string] = (counts[CLASS_NAMES[v] as string] ?? 0) + 1;
    // (P2-1020) the band's blocks from the OSM footprints, through the warp's inverse (held shift past its data)
    {
      const tk = Date.now();
      const { buildings } = readRingBuildings(ROOT);
      // the area types over the areas' real box, 25 m, the big areas first (a smaller one inside wins)
      const tg = new TypeGrid(rx0, ry0, RC, Math.ceil((rx1 - rx0) / RC), Math.ceil((ry1 - ry0) / RC));
      const boxArea = (a: { box: number[] }): number => ((a.box[2] as number) - (a.box[0] as number)) * ((a.box[3] as number) - (a.box[1] as number));
      for (const a of [...areas].filter((q) => q.type).sort((p, q) => boxArea(q) - boxArea(p))) tg.fill(a.rings, a.type);
      // (P2-1021) a rim mark's own footprints are the rim's: the band leaves them out (never drawn twice)
      const rows = skylineRows(ROOT);
      const marks = rimMarks(rows, readRimModels(ROOT, rows));
      // (P2-1037) the sight corridors through the band to the marks from their named views
      const sight = sightLines({ folder, frame, polygon: edgeDoc.polygon, r2g, baseY: (x, z) => edge(x, z).h }, marks, rows);
      const bbIn: BandBlocksInput = { frame, parts, polygon: edgeDoc.polygon, map: mapKeys, size, cell: SKY_CELL, groundY: skirtY, ...(sight.length ? { cap: (x: number, z: number, h: number) => sightCap(sight, x, z, h) } : {}) };
      for (const sl of sight) console.log(`band blocks: sight corridor ${sl.id} from ${sl.eye.map((v) => v.toFixed(1)).join(', ')} to ${sl.aim.map((v) => v.toFixed(1)).join(', ')}, ${sl.halfM.toFixed(0)} m half width at the mark`);
      const fps = placeFootprints(bbIn, buildings.map((bd) => {
        const c = bd.ring[0] as [number, number];
        return { ring: bd.ring, tags: bd.tags, type: tg.at(c) };
      }), r2g, (p) => warp.realToGame(p), rimSkip(marks));
      const shells2 = shellBlocks(bbIn, fps);
      // (section 19.6) the river bridges past the edge as deck masses, in the shell tile or massing cell of their middle
      const decks = bridgeDecks(bbIn, readRingBridges(ROOT), r2g, (p) => { const c = cg.at(p); return c === CLASS_WATER || c === CLASS_SAND; });
      const deckRgb = bucketRgb(colourBucket(0x737373));
      const deckAt = (unit: number): Map<string, Deck[]> => {
        const mp = new Map<string, Deck[]>();
        for (const d of decks) {
          if ((unit === size) !== (d.zone === 'shell')) continue;
          const k = `${Math.floor((d.a[0] + d.b[0]) / 2 / unit)}_${Math.floor((d.a[1] + d.b[1]) / 2 / unit)}`;
          if (!mp.has(k)) mp.set(k, []);
          (mp.get(k) as Deck[]).push(d);
        }
        return mp;
      };
      const shellDecks = deckAt(size), massDecks = deckAt(SKY_CELL);
      let sTris = 0, sBytes = 0;
      for (const k of [...new Set([...shells2.keys(), ...shellDecks.keys()])].sort()) {
        const [tx, tz] = k.split('_').map(Number) as [number, number];
        const bl = shells2.get(k);
        const origin: [number, number, number] = [tx * size, Math.round(skirtY((tx + 0.5) * size, (tz + 0.5) * size)), tz * size];
        const m = bl ? bandBlockMesh(bl, skirtY, BAND_SPEC, origin) : emptyMesh();
        for (const d of shellDecks.get(k) ?? []) deckMesh(m, d, skirtY, origin, deckRgb);
        if (m.idx.length === 0) continue;
        const bytes = encodeKFL1(m, origin);
        write(`band/${k}.kfl`, bytes);
        bandShells[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin, cell: `${Math.floor((tx * size) / SKY_CELL)}_${Math.floor((tz * size) / SKY_CELL)}` };
        sTris += m.idx.length / 3; sBytes += bytes.length;
      }
      const mc = massCells(bbIn, fps);
      let mTris = 0, mBytes = 0;
      const cards = emptyMesh();
      let nCards = 0;
      // the cards' origin: the middle of the band's cells, the lowest skirt cell origin
      const keys = [...new Set([...mc.cells.keys(), ...massDecks.keys()])].sort();
      const cxs = keys.map((k) => Number(k.split('_')[0])), czs = keys.map((k) => Number(k.split('_')[1]));
      const cOrigin: [number, number, number] = [Math.round(((Math.min(...cxs) + Math.max(...cxs) + 1) * SKY_CELL) / 2), Math.min(...Object.values(skirt).map((q) => q.origin[1] as number)), Math.round(((Math.min(...czs) + Math.max(...czs) + 1) * SKY_CELL) / 2)];
      for (const k of keys) {
        const [cx, cz] = k.split('_').map(Number) as [number, number];
        const mb = massBlocks(bbIn, mc, k, 'mass');
        if (mb || massDecks.has(k)) {
          const origin: [number, number, number] = [cx * SKY_CELL, Math.round(skirtY((cx + 0.5) * SKY_CELL, (cz + 0.5) * SKY_CELL)), cz * SKY_CELL];
          const m = mb ? bandBlockMesh(mb, skirtY, MASS_SPEC, origin) : emptyMesh();
          for (const d of massDecks.get(k) ?? []) deckMesh(m, d, skirtY, origin, deckRgb);
          if (m.idx.length > 0) {
            const bytes = encodeKFL1(m, origin);
            write(`mass/${k}.kfl`, bytes);
            bandMass[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin };
            mTris += m.idx.length / 3; mBytes += bytes.length;
          }
        }
        const cb = massBlocks(bbIn, mc, k, 'card');
        if (cb) nCards += cardMesh(cards, cb, skirtY, cOrigin, MASS_SPEC, bbIn.cap);
      }
      if (cards.idx.length > 0) {
        const bytes = encodeKFL1(cards, cOrigin);
        write('band_cards.kfl', bytes);
        bandCards = { bytes: bytes.length, tris: cards.idx.length / 3, origin: cOrigin, cards: nCards };
      }
      const cov2 = blockCoverage(bbIn, fps, shells2, mc, parts.map((q) => q.name));
      const from: Record<string, number> = { height: 0, levels: 0, type: 0 };
      const types: Record<string, { n: number; m2: number }> = {};
      const zones: Record<string, { n: number; m2: number }> = {};
      for (const f of fps) {
        from[f.from] = (from[f.from] ?? 0) + 1;
        const t = (types[f.type] = types[f.type] ?? { n: 0, m2: 0 });
        t.n++; t.m2 += f.areaM2;
        const z = (zones[f.zone] = zones[f.zone] ?? { n: 0, m2: 0 });
        z.n++; z.m2 += f.areaM2;
      }
      for (const v of [...Object.values(types), ...Object.values(zones)]) v.m2 = Math.round(v.m2);
      bandBlocks = {
        _doc: 'P2-1020: the backdrop band blocks (tools/bake/lod/bandblocks.ts): the OSM footprints of the band through the warp, 0 to shellKm past the edge as shells per 250 m tile (band/), shellKm to cardKm as massing per 1 km cell (mass/), cardKm to massEndKm as impostor cards (band_cards.kfl); coverage of the footprint area per band part; the area type height table (a footprint with no height or levels takes it).',
        shellKm: SHELL_KM, cardKm: CARD_KM, massEndKm: MASS_END_KM, sight: sight.map((q) => ({ id: q.id, eye: q.eye, aim: q.aim.map((v) => Math.round(v * 10) / 10), halfM: Math.round(q.halfM) })), footprintsRead: buildings.length, footprints: fps.length, heightFrom: from, zones, types,
        areaTypes: AREA_TYPES, coverage: cov2, bridges: { segments: decks.length, shell: decks.filter((d) => d.zone === 'shell').length, lengthM: Math.round(decks.reduce((a, d) => a + Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), 0)) },
        totals: { shellTiles: Object.keys(bandShells).length, shellTris: sTris, shellBytes: sBytes, massCells: Object.keys(bandMass).length, massTris: mTris, massBytes: mBytes, cards: nCards, cardTris: bandCards?.tris ?? 0, cardBytes: bandCards?.bytes ?? 0 },
      };
      console.log(`band blocks: ${buildings.length} OSM footprints read, ${fps.length} in the band (shell ${zones.shell?.n ?? 0}, mass ${zones.mass?.n ?? 0}, card ${zones.card?.n ?? 0}); height from tag ${from.height}, levels ${from.levels}, area type ${from.type}`);
      console.log(`band blocks: area type heights: ${AREA_TYPE_NAMES.map((t) => `${t} ${(AREA_TYPES[t] as { h: number }).h} m (${types[t]?.n ?? 0} footprints)`).join(', ')}`);
      for (const c of cov2) console.log(`band blocks coverage: ${c.part}: shells ${c.shellPct}% of ${c.shellM2} m2 (0 to ${SHELL_KM * 1000} m), mass or card ${c.massPct}% of ${c.massM2} m2 (${SHELL_KM * 1000} m to ${MASS_END_KM} km)`);
      console.log(`band blocks: river bridges past the edge: ${decks.length} deck segments, ${Math.round(decks.reduce((a, d) => a + Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]), 0))} m`);
      console.log(`band blocks: ${Object.keys(bandShells).length} shell tiles ${sTris} triangles ${(sBytes / 1048576).toFixed(1)} MB; ${Object.keys(bandMass).length} mass cells ${mTris} triangles ${(mBytes / 1048576).toFixed(1)} MB; ${nCards} cards ${bandCards?.tris ?? 0} triangles ${((bandCards?.bytes ?? 0) / 1048576).toFixed(1)} MB; ${((Date.now() - tk) / 1000).toFixed(1)} s`);
      // (P2-1021) the rim: the far floor's height as far_ring.gd draws it (the lowest sky or skirt origin less 20 m)
      let low = Infinity;
      for (const c of [...Object.values(sky), ...Object.values(skirt)]) low = Math.min(low, (c.origin as number[])[1] as number);
      const r = await bakeRim({
        root: ROOT, folder, frame, polygon: edgeDoc.polygon, r2g, groundY: skirtY, baseY: (x, z) => edge(x, z).h, floorY: (Number.isFinite(low) ? low : 200) - 20,
        bandAt: (x, z) => drawnClass(bc, SKY_CELL, x, z) !== 0, marks, rows,
      });
      write('rim.kfl', r.bytes);
      rimEntry = r.entry;
      // (P2-1023) the band's road lamps, the moving car lights of its highways and the runway approach lights
      const tl = Date.now();
      const roadsIn: LightRoadIn[] = [];
      let seed = 1;
      for (const rd of ringRoads) {
        const cls = rd.tags.highway;
        if (!cls) continue;
        const line = rd.line.map((q) => toWorld(frame, r2g(q)));
        const lanes = Number.parseInt(rd.tags.lanes ?? '', 10);
        const oneway = rd.tags.oneway === 'yes' || cls === 'motorway' || cls.endsWith('_link');
        roadsIn.push({ line, cls, oneway, lanes: Number.isFinite(lanes) && lanes > 0 ? lanes : cls === 'motorway' || cls === 'trunk' ? (oneway ? 3 : 4) : 2, bridge: rd.tags.bridge !== undefined && rd.tags.bridge !== 'no', seed: seed++ });
      }
      const ap = (edgeDoc as unknown as { airport?: { runways?: { ref: string; a: [number, number]; b: [number, number] }[] } }).airport;
      // the threshold of a landing from the west (the runway's west end `b`), the lights out away from `a`
      const runways = (ap?.runways ?? []).map((rw) => ({ a: toWorld(frame, rw.b), b: toWorld(frame, rw.a) }));
      const li = buildLights({
        frame, polygon: edgeDoc.polygon, inBand: (x, z) => drawnClass(bc, SKY_CELL, x, z) !== 0, groundY: skirtY,
        overWater: (x, z) => { const c = cg.at(ext(toKm(frame, x, z))); return c === CLASS_WATER || c === CLASS_SAND; }, deckM: DECK_TOP_M,
      }, roadsIn, runways);
      if (li.count > 0) {
        const bytes = encodeKLT1(li.buf);
        write('lights.klt', bytes);
        lightsEntry = { _doc: 'P2-1023: the band\'s night lights (tools/bake/lod/lights.ts): one MultiMesh buffer (lights.klt, KLT1), one draw call: road lamps of the main roads past the edge, the moving head and tail lights of its motorways and trunk roads, the runway approach lights of the climb-out wedges.', bytes: bytes.length, count: li.count, lamps: li.lamps, cars: li.cars, runway: li.runway, carKm: li.carKm, byClass: li.byClass };
      }
      console.log(`band lights: ${li.count} sprites (lamps ${li.lamps} ${JSON.stringify(li.byClass)}, cars ${li.cars} on ${li.carKm} km of carriageway, runway ${li.runway}) from ${roadsIn.length} OSM roads; ${((Date.now() - tl) / 1000).toFixed(1)} s`);
    }
    band = {
      _doc: 'P2-1019: the backdrop band of edge.json ring (tools/bake/lod/band.ts, ring.ts): per part the ring area, the share of it a skirt cell or a map tile covers and the worst corner past the outer rim; the class at 500 fixed points against OSM; the river along the map edge (metres of boundary); the warp past its data (held shift along rays from India Gate) and its smallest Jacobian determinant.',
      areas: areas.length, classCells50m: counts, coverage: cov, classSample: cls, river, roads: roadStats, fill: fillStats, featherM: FEATHER_M,
      warp: { samples: past.length, pastWarpData: pastWarp, minDet: Math.round(fold.minDet * 1000) / 1000, at: fold.at },
    };
    for (const c of cov) console.log(`band coverage: ${c.part}: ${c.km2} km2, skirt ${c.skirtPct}%, map tiles ${c.mapPct}%, gap ${c.gapPct}%, worst corner ${c.overMaxM} m past the rim, ${c.overPast250} past 250 m`);
    console.log(`band classes at ${cls.n} points: ${cls.matchPct}% match OSM; ${Object.entries(cls.perClass).map(([k, v]) => `${k} ${v.n} at ${v.matchPct}%`).join(', ')}`);
    for (const [k, v] of Object.entries(river)) console.log(`band river ${k}: boundary ${v.boundaryM} m, water inside ${v.insideWaterM} m, band water ${v.bandWaterM} m, both ${v.bothM} m, gap (inside water, band not) ${v.gapM} m, band only ${v.bandOnlyM} m`);
    console.log(`band warp: ${pastWarp} of ${past.length} samples past the warp's data, least Jacobian determinant ${fold.minDet.toFixed(3)} at ${JSON.stringify(fold.at)}; ${areas.length} OSM areas; ${((Date.now() - tb) / 1000).toFixed(1)} s`);
  } else {
    for (const k of [...skirtCells.keys()].sort()) {
      const [cx, cz] = k.split('_').map(Number) as [number, number];
      const list = skirtCells.get(k) as [number, number][];
      const hs = list.map(([tx, tz]) => edge((tx + 0.5) * size, (tz + 0.5) * size).h);
      const origin: [number, number, number] = [cx * SKY_CELL, Math.round(Math.min(...hs)), cz * SKY_CELL];
      writeSkirt(k, skirtMesh(list, size, touches, edge, origin), origin);
    }
  }
  // the hash of every file written, in name order: the same tiles give the same far meshes
  const h = crypto.createHash('sha256');
  for (const [rel, bytes] of files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) { h.update(rel); h.update(bytes); }
  const lodHash = h.digest('hex').slice(0, 16);
  const doc = {
    _doc: 'Far ring meshes of this tile folder (P2-012, tools/bake/lod/build.ts): shells/<tile>.kfl per 250 m tile (block shells and ground, the shells ring), sky/<cx>_<cz>.kfl per 1 km cell (the skyline, loaded by distance), skirt/<cx>_<cz>.kfl per 1 km cell (P2-554: the ground skirt past the map edge, loaded with the skyline). KFL1 format: tools/bake/lod/farlod.ts encodeKFL1. Read by game/world/systems/far_ring.gd, which refuses a folder whose bakeHash differs (the composite city: its compositeHash). lodHash: the hash of every file, the same on every run of the same tiles.',
    version: 1,
    bakeHash,
    composite,
    lodHash,
    skirtM: SKIRT_M,
    tileSize: size,
    skyCell: SKY_CELL,
    groundM: GROUND_M,
    shellSpec: SHELL_SPEC,
    skySpec: SKY_SPEC,
    totals: { shells: Object.keys(shells).length, shellTris, shellBytes, sky: Object.keys(sky).length, skyTris, skyBytes, skirt: Object.keys(skirt).length, skirtTris, skirtBytes },
    shells,
    sky,
    skirt,
    band,
    bandShells,
    bandMass,
    bandCards,
    bandBlocks,
    rim: rimEntry,
    lights: lightsEntry,
    river: riverEntry,
  };
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(doc) + '\n');
  console.log(`far rings: ${Object.keys(shells).length} shell tiles, ${shellTris} triangles, ${(shellBytes / 1048576).toFixed(1)} MB; ${Object.keys(sky).length} skyline cells, ${skyTris} triangles, ${(skyBytes / 1048576).toFixed(1)} MB; ${Object.keys(skirt).length} skirt cells, ${skirtTris} triangles, ${(skirtBytes / 1048576).toFixed(1)} MB; lodHash ${lodHash}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
