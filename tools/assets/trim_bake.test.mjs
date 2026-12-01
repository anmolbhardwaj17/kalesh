// The old city trim sheet (P2-746): the row layout's texel density, the curvature's sign, and two Blender bakes that
// give the same bytes (skipped where Blender is not installed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { layout, curvature, bakeSheet, BLENDER, ROWS } from './trim_bake.mjs';

describe('trim_bake', () => {
  it('lays ten rows at 512 px a metre within 10 percent, inside the sheet', () => {
    const lay = layout(2048);
    expect(lay.rows.map((r) => r.id)).toEqual(ROWS.map((r) => r.id));
    expect(lay.rows.length).toBe(10);
    for (const r of lay.rows) for (const d of r.density) expect(Math.abs(d / 512 - 1)).toBeLessThan(0.1);
    expect(lay.used).toBeLessThanOrEqual(2048);
    for (let k = 1; k < lay.rows.length; k++) expect(lay.rows[k].y0).toBeGreaterThan(lay.rows[k - 1].y1);
  });

  it('reads a bump as convex and a groove as concave', () => {
    const w = 16; const h = 16;
    const n = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // a ridge along y at x 8: the normal leans left of it and right past it
      const s = Math.max(-0.5, Math.min(0.5, (x - 8) * 0.2));
      n.set([0.5 + s * 0.5, 0.5, 1, 1], (y * w + x) * 4);
    }
    const c = curvature(n, w, h);
    expect(c[8 * w + 8]).toBeGreaterThan(0.5);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) n[(y * w + x) * 4] = 1 - n[(y * w + x) * 4];
    expect(curvature(n, w, h)[8 * w + 8]).toBeLessThan(0.5);
  });

  it.skipIf(!fs.existsSync(BLENDER))('two bakes give the same sha256', async () => {
    const shas = [];
    for (let k = 0; k < 2; k++) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trimtest${k}-`));
      try {
        shas.push((await bakeSheet({ size: 256, samples: 8, out: dir, imports: false })).sha);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
    expect(Object.keys(shas[0]).sort()).toEqual(['albedo.png', 'normal.png', 'orm.png', 'rows.json']);
    expect(shas[1]).toEqual(shas[0]);
  }, 240000);
});
