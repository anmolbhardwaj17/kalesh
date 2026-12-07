// The baked band night lights (P2-1023): when npm run farlod:city has run, game/world/tiles_city/lod/lights.klt has moving
// lights on the highway past the Gurugram toll (exit_x1) and lamps at each of the six edge places (printed). Kept outside
// tools/bake/ because the bake purity rule (tools/bake/purity.test.ts) keeps file reads out of the pure bake code.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FLOATS } from '../bake/lod/lights.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

describe('baked band lights', () => {
  const lod = path.join(ROOT, 'game', 'world', 'tiles_city', 'lod');
  it.skipIf(!fs.existsSync(path.join(lod, 'lights.klt')))('the baked lights reach the six edge places and run past the toll', () => {
    const idx = JSON.parse(fs.readFileSync(path.join(lod, 'index.json'), 'utf8')) as { lights?: { count: number } };
    const b = fs.readFileSync(path.join(lod, 'lights.klt'));
    const n = new DataView(b.buffer, b.byteOffset, b.length).getUint32(8, true);
    expect(idx.lights?.count).toBe(n);
    const f = new Float32Array(b.buffer.slice(b.byteOffset + 16, b.byteOffset + b.length));
    const places = (JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'grey_fly_places.json'), 'utf8')) as { places: { id: string; x: number; z: number }[] }).places;
    const rows: string[] = [];
    for (const id of ['exit_x1', 'exit_x3', 'exit_x4', 'edge_civil_lines', 'edge_east_bund', 'edge_ring_rail']) {
      const p = places.find((q) => q.id === id) as { x: number; z: number };
      let lamps = 0, cars = 0;
      for (let i = 0; i < n; i++) {
        const v = f.subarray(i * FLOATS, (i + 1) * FLOATS);
        if (Math.hypot((v[3] as number) - p.x, (v[11] as number) - p.z) > 3000) continue;
        if (Math.hypot(v[16] as number, v[18] as number) > 0.01) cars++;
        else lamps++;
      }
      rows.push(`${id}: ${lamps} lamps, ${cars} moving within 3 km`);
      expect(lamps).toBeGreaterThan(0);
      if (id === 'exit_x1') expect(cars).toBeGreaterThan(50);
    }
    console.log(`band lights: ${n} sprites; ${rows.join('; ')}`);
  });
});
