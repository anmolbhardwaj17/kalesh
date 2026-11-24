// The committed planting against the real tiles (P2-037 acceptance 3), checked on the exact triangles, not the grid the
// pass placed on: no trunk (its centre and four points 0.35 m round it) inside a carriageway, parking, median, footpath,
// kerb, walkway, building or plot triangle at ground level; every planting file belongs to the folder's bake. Reads the
// main checkout's tile folder game/world/tiles/ (gitignored: the test skips when it is missing or from another bake).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TILES = path.join(ROOT, 'game', 'world', 'tiles');
const VEG = path.join(ROOT, 'game', 'data', 'vegetation');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tilesIndex = fs.existsSync(path.join(TILES, 'index.json')) ? read(path.join(TILES, 'index.json')) : null;
const vegIndex = fs.existsSync(path.join(VEG, 'index.json')) ? read(path.join(VEG, 'index.json')) : null;
const skip = !tilesIndex ? 'no tile folder' : !vegIndex ? 'no planting' : tilesIndex.bakeHash !== vegIndex.bakeHash ? `planting is for bake ${vegIndex.bakeHash}, tiles are ${tilesIndex.bakeHash}` : '';
/** Materials no trunk may stand in (bushes may stand on a median). */
const HARD = new Set(['road', 'parking', 'gore', 'joint', 'median', 'footpath', 'kerb', 'walkway', 'planter', 'building', 'plot', 'landmark', 'landmark_red', 'wallbase', 'railbed', 'platform']);

function meshesOf(file) {
  const buf = fs.readFileSync(file);
  const hl = buf.readUInt32LE(8);
  const head = JSON.parse(buf.toString('utf8', 12, 12 + hl));
  const base = 12 + hl;
  const f32 = (at, n) => { const o = new Float32Array(n); new Uint8Array(o.buffer).set(buf.subarray(at, at + n * 4)); return o; };
  const u32 = (at, n) => { const o = new Uint32Array(n); new Uint8Array(o.buffer).set(buf.subarray(at, at + n * 4)); return o; };
  return head.meshes.filter((m) => HARD.has(m.material)).map((m) => ({ material: m.material, pos: f32(base + m.pos, m.vertices * 3), idx: u32(base + m.idx, m.indices) }));
}

/** Triangles bucketed by 4 m cell: cell key -> [material, ax, ay, az, bx, by, bz, cx, cy, cz][]. */
function bucket(meshes) {
  const cells = new Map();
  for (const m of meshes) {
    const p = m.pos;
    for (let q = 0; q + 2 < m.idx.length; q += 3) {
      const a = m.idx[q] * 3; const b = m.idx[q + 1] * 3; const c = m.idx[q + 2] * 3;
      const tri = [m.material, p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]];
      const i0 = Math.floor(Math.min(p[a], p[b], p[c]) / 4); const i1 = Math.floor(Math.max(p[a], p[b], p[c]) / 4);
      const j0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) / 4); const j1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) / 4);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4000) continue;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = i * 100000 + j;
        const l = cells.get(k);
        if (l) l.push(tri); else cells.set(k, [tri]);
      }
    }
  }
  return cells;
}

/** The material of the triangle under (x, z) within `dy` of height y (tile metres), or null. */
function hit(cells, x, y, z, dy) {
  for (const t of cells.get(Math.floor(x / 4) * 100000 + Math.floor(z / 4)) ?? []) {
    const [mat, ax, ay, az, bx, by, bz, cx, cy, cz] = t;
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det;
    const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const ty = ay + u * (by - ay) + v * (cy - ay);
    // roofs and massing stand above the ground: a building counts at any height over the trunk's foot
    const solid = mat === 'building' || mat === 'plot' || mat.startsWith('landmark') || mat === 'wallbase';
    if (solid ? ty > y - dy : Math.abs(ty - y) < dy) return mat;
  }
  return null;
}

describe.skipIf(!!skip)(`committed planting on the pilot tiles${skip ? ` (skipped: ${skip})` : ''}`, () => {
  it('no trunk stands on a road, a footpath, a kerb or in a building (exact triangles, every tile)', () => {
    const bad = [];
    let trees = 0;
    let bushes = 0;
    for (const id of Object.keys(vegIndex.tiles)) {
      const rec = read(path.join(VEG, `${id}.json`));
      const t = tilesIndex.tiles.find((q) => q.id === id);
      expect(t, id).toBeDefined();
      const meshes = bucket(meshesOf(path.join(TILES, t.file)));
      for (const tr of rec.t) {
        trees++;
        const [, x, y, z] = tr;
        // (a trunk on a wall median's raised top, P2-310: at least 0.25 m in from the top's edge (0.4 m on the wide top,
        // 0.25 on a narrow wall), every sample on the top itself within 0.3 m of its foot, the carriageway lying 0.45 m
        // or more below; elsewhere 0.35 m off every hard triangle)
        const bed = (m) => m === 'median' || m === 'planter';
        if (bed(hit(meshes, x, y, z, 0.3))) {
          for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
            const m = hit(meshes, x + dx, y, z + dz, 0.3);
            if (!bed(m)) { bad.push(`${id} median tree at ${x}, ${z} within 0.25 m of its top's edge (${m})`); break; }
          }
          continue;
        }
        for (const [dx, dz] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) {
          const m = hit(meshes, x + dx, y, z + dz, 1.0);
          if (m) { bad.push(`${id} tree at ${x}, ${z} on ${m}`); break; }
        }
      }
      for (const b of rec.b) {
        bushes++;
        // (bushes may stand on a median, and on a wall median's planted top, P2-310)
        const m = hit(meshes, b[1], b[2], b[3], 0.6);
        if (m && m !== 'median' && m !== 'planter') bad.push(`${id} bush at ${b[1]}, ${b[3]} on ${m}`);
      }
    }
    expect(trees).toBeGreaterThan(10000);
    expect(bushes).toBeGreaterThan(10000);
    expect(bad.slice(0, 10)).toEqual([]);
  }, 600000);
});
