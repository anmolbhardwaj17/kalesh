// The ground class grid (P2-471): the class of a zone by its set and its own id, the belt dither, and acceptance 1:
// 200 sample points across the frame land on the ground class of their zone (100 percent, printed) in the written
// grid (game/data/ground_class.bin) that the game reads.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ZoneField } from './zonemap.ts';
import type { Zone, ZoneMapFile } from './zonemap.ts';
import { GC, GROUND_CLASSES, cellHash, classOfZone, gridClassAt, pickClass } from './groundclass.ts';

const OFFSET = { x: 621.6, z: 467.2 };

describe('ground class', () => {
  it('a zone takes its own class over its set, and an unlisted set is built ground', () => {
    expect(classOfZone({ id: 'RL/R-01', set: 'ridge_forest' })).toBe(GC.ridge);
    expect(classOfZone({ id: 'X/Y', set: 'ruins_park' })).toBe(GC.lawn);
    expect(classOfZone({ id: 'X/Y', set: 'riverside' })).toBe(GC.sand);
    expect(classOfZone({ id: 'AR/AR-H1', set: 'open_ground' })).toBe(GC.dry_grass);
    expect(classOfZone({ id: 'AR/Z-AIR', set: 'open_ground' })).toBe(GC.airside);
    expect(classOfZone({ id: 'AR/AR-S1', set: 'open_ground' })).toBe(GC.apron);
    expect(classOfZone({ id: 'X/Y', set: 'old_city_bazaar' })).toBe(GC.built);
    expect(classOfZone(null)).toBe(GC.built);
  });

  it('a belt dithers its classes by their weights', () => {
    const w = [0.3, 0.7, 0, 0, 0, 0, 0];
    let lawn = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (pickClass(w, cellHash(i, 7)) === GC.lawn) lawn++;
    expect(lawn / n).toBeGreaterThan(0.66);
    expect(lawn / n).toBeLessThan(0.74);
    expect(pickClass([0, 0, 1, 0, 0, 0, 0], 0.99)).toBe(GC.ridge);
  });

  it('200 sample points across the frame land on the class of their zone (acceptance 1)', () => {
    const meta = JSON.parse(fs.readFileSync('game/data/ground_class.json', 'utf8'));
    const bytes = new Uint8Array(fs.readFileSync('game/data/ground_class.bin'));
    expect(bytes.length).toBe(meta.w * meta.h);
    expect(meta.classes).toEqual([...GROUND_CLASSES]);
    const grid = { ...meta, bytes };
    const map = JSON.parse(fs.readFileSync('harness/data/areas/zone_map.json', 'utf8')) as ZoneMapFile;
    const field = new ZoneField(map);
    // a fixed draw: points over the composite city's world box (bake frame), only where one zone has all the weight
    // (inside a belt a cell is a dither of two classes by design); 140 anywhere, then 10 inside each other class so
    // every class is checked
    let seed = 471;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const box = { x0: -9000 - OFFSET.x, x1: 6250 - OFFSET.x, z0: -6500 - OFFSET.z, z1: 8250 - OFFSET.z };
    const pts: { x: number; z: number; want: number; zone: string }[] = [];
    const take = (x: number, z: number, cls?: number): boolean => {
      const ws = field.weightsAt(x, z);
      if (ws.length !== 1) return false;
      const zone = field.zones[(ws[0] as { zone: number }).zone] as Zone;
      const want = classOfZone(zone);
      if (cls !== undefined && want !== cls) return false;
      pts.push({ x, z, want, zone: zone.id });
      return true;
    };
    for (let tries = 0; pts.length < 140 && tries < 100000; tries++) take(box.x0 + rnd() * (box.x1 - box.x0), box.z0 + rnd() * (box.z1 - box.z0));
    for (let k = 1; k < GROUND_CLASSES.length; k++) {
      const zs = field.zones.filter((z) => classOfZone(z) === k);
      let got = 0;
      for (let tries = 0; got < 10 && tries < 200000; tries++) {
        const z = zs[Math.floor(rnd() * zs.length)] as Zone;
        const ring = z.rings[0] as [number, number][];
        const xs = ring.map((p) => p[0]);
        const ys = ring.map((p) => p[1]);
        const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs));
        const y = Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys));
        if (take(x, y, k)) got++;
      }
      expect(got, `10 points inside ${GROUND_CLASSES[k]}`).toBe(10);
    }
    expect(pts.length).toBe(200);
    const miss = pts.filter((p) => gridClassAt(grid, p.x, p.z) !== p.want);
    const byClass: Record<string, number> = {};
    for (const p of pts) byClass[GROUND_CLASSES[p.want] as string] = (byClass[GROUND_CLASSES[p.want] as string] ?? 0) + 1;
    console.log(`ground class: ${pts.length - miss.length} of ${pts.length} sample points on their zone's class (${(((pts.length - miss.length) / pts.length) * 100).toFixed(1)} percent); by class ${JSON.stringify(byClass)}`);
    expect(miss.map((p) => `${p.zone} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}: ${gridClassAt(grid, p.x, p.z)} not ${p.want}`)).toEqual([]);
  });
});
