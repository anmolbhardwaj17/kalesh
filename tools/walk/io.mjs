// Walk shots (P2-135): the readers. A game folder (the checkout's game/ or an old build's copy under
// harness/reports/benchmark/builds/<sha>/game) gives the tile meshes of a rectangle (KTL1, world/tiles/), the landmarks
// with a kit, and the placement records the clone and pattern check reads: the trees and shrubs of
// data/vegetation/<id>.json (that build's own planting) and the props of world/tiles/plots/<id>.json.
import fs from 'node:fs';
import path from 'node:path';
import { MATERIAL_CLASS, tilesOver } from './walk.mjs';

function f32(buf, at, n) { const out = new Float32Array(n); new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4)); return out; }
function u32(buf, at, n) { const out = new Uint32Array(n); new Uint8Array(out.buffer).set(buf.subarray(at, at + n * 4)); return out; }

/** A KTL1 tile: its origin and the meshes of the materials the walk raster reads. */
export function readTile(buf) {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'KTL1') throw new Error('not a KTL1 tile');
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const meshes = head.meshes.filter((m) => m.material in MATERIAL_CLASS)
    .map((m) => ({ material: m.material, pos: f32(buf, base + m.pos, m.vertices * 3), idx: u32(buf, base + m.idx, m.indices) }));
  return { origin: head.origin, meshes };
}

/** Parametric kinds the dressing lays as runs of bays (asset library class parametric): left out of the clone check. */
export const RUN_KINDS = new Set(['cc_median_fence', 'kit_cables', 'wall_railing']);
const VEHICLES = new Set(['hatch', 'sedan', 'suv', 'van', 'taxi', 'auto', 'erick', 'scooter', 'moto', 'bus', 'truck', 'tempo', 'cycle_rick', 'police_van']);
const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/** The tile index of a game folder ({size, offset, tiles}), or null when the tiles are not baked there. */
export function tileIndex(gameDir) {
  return readJ(path.join(gameDir, 'world', 'tiles', 'index.json'));
}

/** The tiles over a rectangle (grown by margin) with their origins, and the landmarks with a kit. */
export function loadWorld(gameDir, rect, margin = 100) {
  const idx = tileIndex(gameDir);
  if (!idx) throw new Error(`no baked tiles in ${path.join(gameDir, 'world', 'tiles')} (npm run bake)`);
  const size = idx.size ?? 250;
  const files = new Map((idx.tiles || []).map((t) => [t.id, path.join('tiles', t.file)]));
  // (P2-469) a tile the pilot set does not have comes from the composite city (world/tiles_city/index.json, the frame
  // tiles of the whole map; its files are relative to world/), so a walk can run in a frame zone. Pilot tiles stay
  // the pilot set's own.
  const city = readJ(path.join(gameDir, 'world', 'tiles_city', 'index.json'));
  if (city) for (const t of city.tiles || []) if (!files.has(t.id)) files.set(t.id, t.file);
  const tiles = [];
  const origins = {};
  for (const id of tilesOver(rect, size, margin)) {
    const f = files.get(id);
    if (!f) continue;
    const t = readTile(fs.readFileSync(path.join(gameDir, 'world', f)));
    origins[id] = t.origin;
    tiles.push(t);
  }
  const lm = readJ(path.join(gameDir, 'world', 'tiles', 'landmarks.json'), { landmarks: [] });
  return { size, offset: idx.offset ?? [0, 0], tiles, origins, landmarks: (lm.landmarks || []).filter((l) => l.kit) };
}

/** The placement records over a rectangle (grown by margin): trees and shrubs from the build's vegetation data, props
 * from the plot files (p = [kind, x, y, z, yaw, draw]) and the street dressing (dress/<id>.json, P2-013). A tree's mesh is its species plus its variant (t[7], once the planting has variants; the game
 * draws every tree from one mesh deformed per species, vegetation.gd), a shrub's its kind plus variant, a prop's its
 * kind (plus the model a parked vehicle draws). Props have a front, plants do not. y is world metres (tile origin y plus the record's). */
export function loadPlacements(gameDir, rect, { origins = {}, size = 250, margin = 160, formal = false } = {}) {
  const items = [];
  const vIdx = readJ(path.join(gameDir, 'data', 'vegetation', 'index.json'), null);
  const species = (vIdx?.species || []).map((s) => s.id);
  const bushes = (vIdx?.bushes || []).map((b) => b.id);
  const inside = (x, z) => x >= rect.x0 - margin && x < rect.x1 + margin && z >= rect.z0 - margin && z < rect.z1 + margin;
  for (const id of tilesOver(rect, size, margin)) {
    const [tx, tz] = id.split('_').map(Number);
    const oy = origins[id]?.[1] ?? 0;
    const ox = tx * size, oz = tz * size;
    const veg = vIdx?.tiles?.[id] ? readJ(path.join(gameDir, 'data', 'vegetation', `${id}.json`), null) : null;
    (veg?.t || []).forEach((t, k) => {
      const x = ox + t[1], z = oz + t[3];
      if (!inside(x, z)) return;
      const sp = species[t[0]] ?? `sp${t[0]}`;
      items.push({ id: `t:${id}:${k}`, cls: 'tree', kind: sp, mesh: `tree:${sp}:${t[7] ?? 0}`, x, y: oy + t[2], z, yaw: t[4], h: t[5], scale: t[5], spread: t[6] / t[5], front: false });
    });
    (veg?.b || []).forEach((b, k) => {
      const x = ox + b[1], z = oz + b[3];
      if (!inside(x, z)) return;
      const kind = bushes[b[0]] ?? `bush${b[0]}`;
      // (P2-436) a shrub's width factor (b[7]) is its spread: one drawn wider is told apart like a wider crown
      items.push({ id: `b:${id}:${k}`, cls: 'bush', kind, mesh: `bush:${kind}:${b[6] ?? 0}`, x, y: oy + b[2], z, yaw: b[4], h: b[5], scale: b[5], spread: b[7] ?? null, front: false });
    });
    const plots = readJ(path.join(gameDir, 'world', 'tiles', 'plots', `${id}.json`), null);
    (plots?.p || []).forEach((p, k) => {
      const x = ox + p[1], z = oz + p[3];
      if (!inside(x, z)) return;
      // p[5] is a draw in [0, 1): a parked vehicle picks its model by it (plot_dress.gd, about four per kind), the other
      // props are one mesh per kind
      const kind = String(p[0]);
      const variant = VEHICLES.has(kind) ? Math.floor(Number(p[5] || 0) * 4) : 0;
      items.push({ id: `p:${id}:${k}`, cls: 'prop', kind, mesh: `prop:${kind}:${variant}`, x, y: oy + p[2], z, yaw: p[4], h: 1.2, scale: 1, spread: null, front: true });
    });
    // the street dressing by recipe (P2-013, dress/<id>.json d = [kind, x, y, z, yaw, scale]): one library mesh per kind,
    // turned and scaled per place (a round bollard turned is still told apart by its own seams and wear)
    const dress = readJ(path.join(gameDir, 'world', 'tiles', 'dress', `${id}.json`), null);
    (dress?.d || []).forEach((d, k) => {
      const x = ox + d[1], z = oz + d[3];
      if (!inside(x, z)) return;
      const kind = String(d[0]);
      // a bay of a run (a fence round a bed, a cable span) is a piece of one fence, not a prop of its own (P2-160)
      if (RUN_KINDS.has(kind)) return;
      // a formal item (d[6] = 1, P2-310: the Chowk's bollard lines, the median modules, benches square to the kerb) is a
      // designed row, not a copy: the owner asked for equal spacing and one facing (2026-11-22)
      // (P2-432: `formal` keeps them, marked, for the identical rows check of tools/walk/identical_rows.mjs)
      if (d[6] === 1 && !formal) return;
      items.push({ id: `d:${id}:${k}`, cls: 'prop', kind, mesh: `lib:${kind}`, x, y: oy + d[2], z, yaw: d[4], h: 1.0, scale: Number(d[5] ?? 1), spread: null, front: true, ...(d[6] === 1 ? { formal: true } : {}) });
    });
  }
  return items;
}
