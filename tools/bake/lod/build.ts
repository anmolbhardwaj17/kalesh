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
import { BLOCK_MATERIALS, KIND_NONE, Blocks, GROUND_KINDS, Ground, Grid, SHELL_SPEC, SKIRT_M, SKY_SPEC, encodeKFL1, farMesh, skirtMesh, skirtSquares } from './farlod.ts';
import type { FarMesh } from './farlod.ts';
import { MASSES, massSolids } from '../areas/masses.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SKY_CELL = 1000;
const GROUND_M = 5;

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

function readTile(file: string): TileMeshes {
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
    const pos = world(d.f32(m.pos, m.vertices * 3));
    const idx = d.u32(m.idx, m.indices);
    if (isBlock) out.blocks.push({ pos, idx, code: m.uv2 !== undefined ? d.f32(m.uv2, m.vertices * 2) : null });
    else out.ground.push({ pos, idx, kind: kind as number });
  }
  return out;
}

function main(): void {
  const folder = path.resolve(ROOT, process.argv[2] ?? 'game/world/tiles');
  const index = JSON.parse(fs.readFileSync(path.join(folder, 'index.json'), 'utf8')) as { bakeHash?: string; compositeHash?: string; size: number; tiles: { id: string; x: number; z: number; file: string }[] };
  // (P2-554) the composite city: files relative to game/world/, its hash the composite's
  const composite = typeof index.compositeHash === 'string';
  const base = composite ? path.dirname(folder) : folder;
  const bakeHash = composite ? (index.compositeHash as string) : (index.bakeHash as string);
  const t0 = Date.now();
  const tiles = [...index.tiles].sort((a, b) => a.z - b.z || a.x - b.x).map((t) => readTile(path.join(base, t.file)));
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
  const out = path.join(folder, 'lod');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'shells'), { recursive: true });
  fs.mkdirSync(path.join(out, 'sky'), { recursive: true });
  fs.mkdirSync(path.join(out, 'skirt'), { recursive: true });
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
    const bytes = encodeKFL1(m, t.origin);
    write(`shells/${t.key}.kfl`, bytes);
    shells[t.key] = { bytes: bytes.length, tris: m.idx.length / 3 };
    shellTris += m.idx.length / 3;
    shellBytes += bytes.length;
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
  for (const k of [...skirtCells.keys()].sort()) {
    const [cx, cz] = k.split('_').map(Number) as [number, number];
    const list = skirtCells.get(k) as [number, number][];
    const hs = list.map(([tx, tz]) => edge((tx + 0.5) * size, (tz + 0.5) * size).h);
    const origin: [number, number, number] = [cx * SKY_CELL, Math.round(Math.min(...hs)), cz * SKY_CELL];
    const m = skirtMesh(list, size, touches, edge, origin);
    const bytes = encodeKFL1(m, origin);
    write(`skirt/${k}.kfl`, bytes);
    skirt[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin };
    skirtTris += m.idx.length / 3;
    skirtBytes += bytes.length;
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
  };
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(doc) + '\n');
  console.log(`far rings: ${Object.keys(shells).length} shell tiles, ${shellTris} triangles, ${(shellBytes / 1048576).toFixed(1)} MB; ${Object.keys(sky).length} skyline cells, ${skyTris} triangles, ${(skyBytes / 1048576).toFixed(1)} MB; ${Object.keys(skirt).length} skirt cells, ${skirtTris} triangles, ${(skirtBytes / 1048576).toFixed(1)} MB; lodHash ${lodHash}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

main();
