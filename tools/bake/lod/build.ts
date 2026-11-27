// The far ring bake (P2-012): reads a baked tile folder and writes its far meshes beside the tiles, in <folder>/lod/:
//   shells/<tx>_<tz>.kfl   the block shells and ground of one 250 m tile (the shells ring, about 375 to 900 m)
//   sky/<cx>_<cz>.kfl      the skyline of one 1 km cell (always loaded, drawn past the shells)
//   index.json             what was written, the bake hash it was made from and the level settings
// It reads only the finished tiles (no source data), so it runs after `npm run bake -- pilot` in about a minute and
// never moves the map. Usage: node tools/bake/lod/build.ts [folder] (default game/world/tiles).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeT1 } from '../tile/codec.ts';
import { BLOCK_MATERIALS, Blocks, GROUND_KINDS, Ground, Grid, SHELL_SPEC, SKY_SPEC, encodeKFL1, farMesh } from './farlod.ts';
import type { FarMesh } from './farlod.ts';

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
  const index = JSON.parse(fs.readFileSync(path.join(folder, 'index.json'), 'utf8')) as { bakeHash: string; size: number; tiles: { id: string; x: number; z: number; file: string }[] };
  const t0 = Date.now();
  const tiles = index.tiles.map((t) => readTile(path.join(folder, t.file)));
  const size = index.size;
  // the world ground grid over every tile (whole 1 km cells, so the skyline's ground is inside it too)
  const cx0 = Math.floor(Math.min(...tiles.map((t) => t.tx * size)) / SKY_CELL), cx1 = Math.floor(Math.max(...tiles.map((t) => (t.tx + 1) * size - 1)) / SKY_CELL);
  const cz0 = Math.floor(Math.min(...tiles.map((t) => t.tz * size)) / SKY_CELL), cz1 = Math.floor(Math.max(...tiles.map((t) => (t.tz + 1) * size - 1)) / SKY_CELL);
  const gx0 = cx0 * SKY_CELL, gz0 = cz0 * SKY_CELL;
  const ground = new Ground(new Grid(gx0, gz0, GROUND_M, ((cx1 - cx0 + 1) * SKY_CELL) / GROUND_M, ((cz1 - cz0 + 1) * SKY_CELL) / GROUND_M));
  for (const t of tiles) for (const s of t.ground) ground.addLow(s.pos, s.idx);
  for (const t of tiles) for (const s of t.ground) ground.addKind(s.pos, s.idx, s.kind);
  ground.fill();
  const out = path.join(folder, 'lod');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'shells'), { recursive: true });
  fs.mkdirSync(path.join(out, 'sky'), { recursive: true });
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
    fs.writeFileSync(path.join(out, 'shells', `${t.key}.kfl`), bytes);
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
    for (const t of list) addBlocks(b, t);
    const origin: [number, number, number] = [x0, Math.min(...list.map((t) => t.origin[1])), z0];
    // the ground of a skyline cell only where its tiles are (a cell at the map's edge has no ground past it)
    const m: FarMesh = farMesh(b, ground, SKY_SPEC, origin, [x0, z0, x0 + SKY_CELL, z0 + SKY_CELL], 3.0);
    const bytes = encodeKFL1(m, origin);
    fs.writeFileSync(path.join(out, 'sky', `${k}.kfl`), bytes);
    sky[k] = { bytes: bytes.length, tris: m.idx.length / 3, origin };
    skyTris += m.idx.length / 3;
    skyBytes += bytes.length;
  }
  const doc = {
    _doc: 'Far ring meshes of this tile folder (P2-012, tools/bake/lod/build.ts): shells/<tile>.kfl per 250 m tile (block shells and ground, the shells ring), sky/<cx>_<cz>.kfl per 1 km cell (the skyline, always loaded). KFL1 format: tools/bake/lod/farlod.ts encodeKFL1. Read by game/world/systems/far_ring.gd, which refuses a folder whose bakeHash differs.',
    version: 1,
    bakeHash: index.bakeHash,
    tileSize: size,
    skyCell: SKY_CELL,
    groundM: GROUND_M,
    shellSpec: SHELL_SPEC,
    skySpec: SKY_SPEC,
    totals: { shells: Object.keys(shells).length, shellTris, shellBytes, sky: Object.keys(sky).length, skyTris, skyBytes },
    shells,
    sky,
  };
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(doc) + '\n');
  console.log(`far rings: ${Object.keys(shells).length} shell tiles, ${shellTris} triangles, ${(shellBytes / 1048576).toFixed(1)} MB; ${Object.keys(sky).length} skyline cells, ${skyTris} triangles, ${(skyBytes / 1048576).toFixed(1)} MB; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

main();
