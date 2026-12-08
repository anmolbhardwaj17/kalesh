// The committed frame marks (P2-476, game/data/frame_marks.json) against their sources and the layout warp.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadWarp } from '../frame/warp.ts';
import type { WarpFile } from '../frame/warp.ts';
import { geoToWorld } from '../../geo/projection.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');

describe('frame marks on disk (P2-476)', () => {
  it('the committed marks stand at their warp places within 1 m, with their registry heights', () => {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/frame_marks.json'), 'utf8')) as { marks: { id: string; pos: number[]; heightM: number; realKm: number[] }[] };
    const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/frame_marks.json'), 'utf8')) as { marks: { id: string; height_m: number; position: { lat: number; lon: number } }[] };
    const warp = loadWarp(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/design/map/roads/warp.json'), 'utf8')) as WarpFile);
    // the composite index's offset (gitignored; the design origin's offset when it is not on disk)
    const cityFile = path.join(ROOT, 'game/world/tiles_city/index.json');
    const off = (fs.existsSync(cityFile) ? JSON.parse(fs.readFileSync(cityFile, 'utf8')).offset : [621.6, 467.2]) as [number, number];
    expect(doc.marks.map((m) => m.id).sort()).toEqual(src.marks.map((m) => m.id).sort());
    for (const s of src.marks) {
      const m = doc.marks.find((k) => k.id === s.id)!;
      const w = geoToWorld(s.position.lat, s.position.lon);
      const g = warp.realToGame([w.x / 1000, -w.z / 1000])!;
      expect(Math.hypot(m.pos[0]! - (g[0] * 1000 + off[0]), m.pos[2]! - (-g[1] * 1000 + off[1]))).toBeLessThan(1);
      expect(m.heightM).toBe(s.height_m);
    }
  });
});
