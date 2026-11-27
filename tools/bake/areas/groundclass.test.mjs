// The written ground class grid (P2-471, acceptance 1): 200 sample points across the frame land on the ground class of
// their zone (100 percent, printed) in game/data/ground_class.bin that the game reads. Reads files, so it is a data
// test and not part of the pure .ts tests (bake purity, P2-641).
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ZoneField } from './zonemap.ts';
import { GROUND_CLASSES, classOfZone, gridClassAt } from './groundclass.ts';

const OFFSET = { x: 621.6, z: 467.2 };

describe('ground class grid on disk', () => {
  it('200 sample points across the frame land on the class of their zone (acceptance 1)', () => {
    const meta = JSON.parse(fs.readFileSync('game/data/ground_class.json', 'utf8'));
    const bytes = new Uint8Array(fs.readFileSync('game/data/ground_class.bin'));
    expect(bytes.length).toBe(meta.w * meta.h);
    expect(meta.classes).toEqual([...GROUND_CLASSES]);
    const grid = { ...meta, bytes };
    const map = JSON.parse(fs.readFileSync('harness/data/areas/zone_map.json', 'utf8'));
    const field = new ZoneField(map);
    // a fixed draw: points over the composite city's world box (bake frame), only where one zone has all the weight
    // (inside a belt a cell is a dither of two classes by design); 140 anywhere, then 10 inside each other class so
    // every class is checked
    let seed = 471;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const box = { x0: -9000 - OFFSET.x, x1: 6250 - OFFSET.x, z0: -6500 - OFFSET.z, z1: 8250 - OFFSET.z };
    const pts = [];
    const take = (x, z, cls) => {
      const ws = field.weightsAt(x, z);
      if (ws.length !== 1) return false;
      const zone = field.zones[ws[0].zone];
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
        const z = zs[Math.floor(rnd() * zs.length)];
        const ring = z.rings[0] ;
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
    const byClass = {};
    for (const p of pts) byClass[GROUND_CLASSES[p.want] ] = (byClass[GROUND_CLASSES[p.want] ] ?? 0) + 1;
    console.log(`ground class: ${pts.length - miss.length} of ${pts.length} sample points on their zone's class (${(((pts.length - miss.length) / pts.length) * 100).toFixed(1)} percent); by class ${JSON.stringify(byClass)}`);
    expect(miss.map((p) => `${p.zone} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}: ${gridClassAt(grid, p.x, p.z)} not ${p.want}`)).toEqual([]);
  });
});
