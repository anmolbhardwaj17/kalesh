// The frame's plain building masses (P2-475, masses.ts with infill.ts in its rough mode): lots are cut along both
// sides of a road and never on it, no two lots overlap, the interior fill keeps to free ground and its own tile with
// lanes between rows, a mass's height follows its family and its shape (no slab tower on a thin lot), and the same
// input gives the same masses.
import families from '../../../harness/data/areas/families.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import type { P2 } from '../geom.ts';
import type { FamiliesDoc, Family, FamilyId } from './families.ts';
import { infillLots } from './infill.ts';
import type { Lot } from './infill.ts';
import { INTERIOR, MASSES, convexOverlap, interiorLots, mainAngle, massDepth, massOfLot, massSolids, massView, tileRecord } from './masses.ts';
import { F_DECK, F_ROAD, FlagRaster, RingIndex } from './space.ts';

const doc = families as unknown as FamiliesDoc;
const fam = (id: FamilyId): Family => doc.families[id];

/** A 300 m square with one straight road along x at z = 150, 8 m wide. */
function world(): { raster: FlagRaster; road: (x: number, z: number) => boolean } {
  const raster = new FlagRaster({ minX: 0, minZ: 0, maxX: 300, maxZ: 300 }, 1);
  const road = (_x: number, z: number): boolean => Math.abs(z - 150) <= 4;
  for (let j = 0; j < raster.h; j++) for (let i = 0; i < raster.w; i++) if (road(i + 0.5, j + 0.5)) raster.data[j * raster.w + i] = F_ROAD | F_DECK;
  return { raster, road };
}

function cut(id: FamilyId): Lot[] {
  const { raster } = world();
  const view = massView(id, fam(id));
  return infillLots({
    edges: [{ id: 'e1', pts: [{ x: 10, z: 150 }, { x: 290, z: 150 }], width: 8 }], raster, index: new RingIndex(16),
    viewAt: (x, z) => (x > 5 && x < 295 && z > 5 && z < 295 ? view : null), onRoad: () => 0, tileOf: () => ({ tx: 3, tz: 4 }),
    rough: { maxFrontM: MASSES.maxFrontM, depthM: () => massDepth(fam(id)) },
  }).lots;
}

const samples = (ring: readonly P2[]): P2[] => {
  const out: P2[] = [];
  const [a, b, , d] = ring as [P2, P2, P2, P2];
  for (let u = 0.02; u < 1; u += 0.08) for (let v = 0.02; v < 1; v += 0.08) out.push({ x: a.x + (b.x - a.x) * u + (d.x - a.x) * v, z: a.z + (b.z - a.z) * u + (d.z - a.z) * v });
  return out;
};

describe('frame masses: rough lots along a road', () => {
  it('cuts lots on both sides of the road, none on it and none overlapping', () => {
    const lots = cut('K8');
    const north = lots.filter((l) => samples(l.ring).every((p) => p.z < 150));
    const south = lots.filter((l) => samples(l.ring).every((p) => p.z > 150));
    expect(north.length).toBeGreaterThan(10);
    expect(south.length).toBeGreaterThan(10);
    expect(north.length + south.length).toBe(lots.length);
    for (const l of lots) for (const p of samples(l.ring)) expect(Math.abs(p.z - 150)).toBeGreaterThan(4);
    for (let i = 0; i < lots.length; i++) for (let j = i + 1; j < lots.length; j++) expect(convexOverlap((lots[i] as Lot).ring, (lots[j] as Lot).ring)).toBe(false);
  });

  it('draws fronts and depths from the family, past the 12 m cap of the street infill', () => {
    const lots = cut('K3');
    expect(lots.length).toBeGreaterThan(2);
    expect(Math.max(...lots.map((l) => l.widthM))).toBeGreaterThan(20);
    for (const l of lots) expect(l.depthM).toBeLessThanOrEqual(fam('K3').sizes.depth_m[1] + 1e-6);
  });

  it('gives the same lots and masses for the same input', () => {
    const ground = (): number => 210;
    const a = cut('K2').map((l) => massOfLot(l, 'K2', fam('K2'), { tx: 3, tz: 4 }, ground));
    const b = cut('K2').map((l) => massOfLot(l, 'K2', fam('K2'), { tx: 3, tz: 4 }, ground));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('frame masses: one mass per lot', () => {
  const lot = (w: number, d: number): Lot => ({ id: `lot/${w}_${d}`, ring: [{ x: 0, z: 0 }, { x: w, z: 0 }, { x: w, z: d }, { x: 0, z: d }], area: w * d, profile: 'family:K7', edge: 'e', widthM: w, depthM: d });
  it('stands from under the lowest ground to its height over the highest', () => {
    const ground = (x: number): number => 200 + x * 0.05;
    for (const id of ['K1', 'K4', 'K7'] as FamilyId[]) {
      const f = fam(id);
      const m = massOfLot(lot(40, 30), id, f, { tx: 0, tz: 0 }, ground);
      expect(m).not.toBeNull();
      if (!m) continue;
      expect(m.y0).toBeCloseTo(200 - MASSES.sinkM, 5);
      const h = m.y1 - 202;
      expect(h).toBeGreaterThanOrEqual(f.sizes.ground_storey_m + f.sizes.parapet_m - 0.01);
      expect(h).toBeLessThanOrEqual(MASSES.maxHeightM + 0.01);
      expect(m.shade).toBeGreaterThanOrEqual(0.36);
      expect(m.shade).toBeLessThanOrEqual(0.5);
    }
  });

  it('keeps a thin lot from becoming a slab tower', () => {
    const f = fam('K7');
    for (let k = 0; k < 20; k++) {
      const m = massOfLot({ ...lot(50, 5), id: `lot/thin${k}` }, 'K7', f, { tx: k, tz: 0 }, () => 0);
      expect(m && m.y1).toBeLessThanOrEqual(f.sizes.ground_storey_m + MASSES.slenderness * 5 + 0.01);
    }
  });

  it('is null where the ground is not known', () => {
    expect(massOfLot(lot(10, 10), 'K2', fam('K2'), { tx: 0, tz: 0 }, () => NaN)).toBeNull();
  });

  it('writes tile metres from the tile corner', () => {
    const m = massOfLot(lot(10, 10), 'K2', fam('K2'), { tx: 0, tz: 0 }, () => 5);
    const rec = tileRecord(m ? [m] : [], { x: -100, y: 5, z: 50 });
    expect(rec.m[0]?.slice(0, 1)).toEqual([1]);
    expect(rec.m[0]?.slice(4, 6)).toEqual([100, -50]);
  });

  it('gives the far ring each mass its own grey, not the stand-in cream (P2-1009)', () => {
    const rec = [1, 0, 20, 0.43, 0, 0, 10, 0, 10, 6, 0, 6];
    const s = massSolids([rec, [1, 0, 4, 0.36, 20, 0, 30, 0, 30, 6, 20, 6]], { x: 0, y: 0, z: 0 });
    expect(s.code.length).toBe((s.pos.length / 3) * 2);
    expect(s.code[0]).toBe(0x6e6e6e);
    expect(s.code[20 * 2]).toBe(0x5c5c5c);
    const tall = massSolids([rec, [1, 0, 4, 0.36, 20, 0, 30, 0, 30, 6, 20, 6]], { x: 0, y: 0, z: 0 }, 18);
    expect(tall.code.length).toBe(20 * 2);
  });
});

describe('frame masses: the interior fill', () => {
  it('fills free ground in rows with lanes, off the road, inside its own tile, without overlaps', () => {
    const { road } = world();
    const own = { minX: 0, minZ: 0, maxX: 250, maxZ: 250 };
    const free = (x: number, z: number): boolean => x > 0 && z > 0 && x < 300 && z < 300 && Math.abs(z - 150) > 4 + INTERIOR.clearM;
    const lots = interiorLots({ own, angle: 0, free, taken: () => false, famAt: () => 'K4', families: doc.families, tile: { tx: 0, tz: 0 } });
    expect(lots.length).toBeGreaterThan(40);
    for (const l of lots) {
      for (const p of samples(l.ring)) expect(road(p.x, p.z)).toBe(false);
      const c = l.ring.reduce((a, p) => ({ x: a.x + p.x / 4, z: a.z + p.z / 4 }), { x: 0, z: 0 });
      expect(c.x >= 0 && c.x < 250 && c.z >= 0 && c.z < 250).toBe(true);
    }
    for (let i = 0; i < lots.length; i++) for (let j = i + 1; j < lots.length; j++) expect(convexOverlap((lots[i] as Lot).ring, (lots[j] as Lot).ring)).toBe(false);
    // rows stand a lane apart: the z gaps between distinct rows are at least the lane
    const rows = [...new Set(lots.map((l) => Math.min(...l.ring.map((p) => p.z))))].sort((a, b) => a - b);
    const tops = new Map(lots.map((l) => [Math.min(...l.ring.map((p) => p.z)), Math.max(...l.ring.map((p) => p.z))]));
    for (let k = 1; k < rows.length; k++) expect((rows[k] as number) - (tops.get(rows[k - 1] as number) as number)).toBeGreaterThanOrEqual(INTERIOR.laneM - 0.01);
  });

  it('leaves taken ground and the ruin parks alone', () => {
    const own = { minX: 0, minZ: 0, maxX: 250, maxZ: 250 };
    expect(interiorLots({ own, angle: 0.3, free: () => true, taken: () => true, famAt: () => 'K2', families: doc.families, tile: { tx: 1, tz: 1 } })).toHaveLength(0);
    expect(interiorLots({ own, angle: 0.3, free: () => true, taken: () => false, famAt: () => 'K9', families: doc.families, tile: { tx: 1, tz: 1 } })).toHaveLength(0);
  });

  it('takes the main road direction modulo a right angle', () => {
    const a = (30 * Math.PI) / 180;
    const line = (t: number): P2[] => [{ x: 0, z: 0 }, { x: 100 * Math.cos(t), z: 100 * Math.sin(t) }];
    expect(mainAngle([line(a), line(a + Math.PI / 2), line(a + Math.PI)])).toBeCloseTo(a, 6);
    expect(mainAngle([])).toBe(0);
  });
});
