import { describe, expect, it } from 'vitest';
import type { P2 } from '../geom.ts';
import { fortInside, isFortWall } from './fortinterior.ts';
import { angleIn, buildKitInputs, compassOf, cpSectors, frontDistance, groundRings, hallOf, kitRecipe, machineOnly, onOpenGround, outsideWall, templeSides, wallRuns } from './kit.ts';
import { buildMassing, farSilhouette } from './massing.ts';
import type { PlaceFootprint, Placement } from './place.ts';

const arcRing = (r0: number, r1: number, a0: number, a1: number): P2[] => {
  const out: P2[] = [];
  const pt = (r: number, a: number): P2 => ({ x: r * Math.sin((a * Math.PI) / 180), z: -r * Math.cos((a * Math.PI) / 180) });
  for (let a = a0; a <= a1; a += 2) out.push(pt(r0, a));
  for (let a = a1; a >= a0; a -= 2) out.push(pt(r1, a));
  return out;
};
const fp = (id: string, ring: P2[]): PlaceFootprint => ({ id, ring, height: null, levels: null, tags: { building: 'yes' } });

describe('landmark parts kit inputs (P2-007)', () => {
  it('knows the pilot recipes by registry id', () => {
    expect(kitRecipe('india_gate')).toBe('india_gate');
    expect(kitRecipe('red_fort')).toBe('red_fort');
    expect(kitRecipe('cp_circle')).toBe('cp_circle');
    expect(kitRecipe('jama_masjid')).toBe('jama_masjid');
    expect(kitRecipe('jama_masjid_q19580828')).toBeNull();
    expect(kitRecipe('national_war_memorial_q17747063')).toBe('war_memorial');
    // the ground round a ring landmark by radius: a slope down to the east reads as its median and its lowest side
    const g = groundRings(0, 0, [10, 20], (x) => 100 - x * 0.05, 100);
    expect(g).toEqual([{ r: 10, y: 0, lo: -0.5 }, { r: 20, y: 0, lo: -1 }]);
  });

  it('the five princely houses share one recipe, and a house gets its hall and its front wall (P2-121)', () => {
    for (const id of ['hyderabad_house', 'baroda_house', 'patiala_house', 'jaipur_house', 'bikaner_house']) expect(kitRecipe(id)).toBe('princely_house');
    expect(kitRecipe('national_gallery_of_modern_art_q1338832')).toBeNull();
    // a butterfly plan: a square hall with two wings splayed to the south-west and the south-east
    const plan: P2[] = [{ x: -10, z: -12 }, { x: 10, z: -12 }, { x: 12, z: 0 }, { x: 34, z: 14 }, { x: 28, z: 24 }, { x: 8, z: 12 }, { x: 0, z: 16 }, { x: -8, z: 12 }, { x: -28, z: 24 }, { x: -34, z: 14 }, { x: -12, z: 0 }];
    const hall = hallOf(plan);
    // the hall is the widest part: in the square, on the axis of symmetry, about 11 m from its walls
    expect(Math.abs(hall.x)).toBeLessThan(1.5);
    expect(hall.z).toBeGreaterThan(-8);
    expect(hall.z).toBeLessThan(6);
    expect(hall.r).toBeGreaterThan(9.5);
    expect(hall.r).toBeLessThan(13);
    // the front wall along a bearing is the first wall met from the hall, not a wing beyond the forecourt
    expect(frontDistance(plan, { x: 0, z: 0 }, 180)).toBeCloseTo(16, 6); // south: the wall between the wings
    expect(frontDistance(plan, { x: 0, z: 0 }, 0)).toBeCloseTo(12, 6); // north: the back wall
    expect(frontDistance(plan, { x: 0, z: 0 }, 90)).toBeCloseTo(12, 6); // east
    const sq: P2[] = [{ x: -20, z: -10 }, { x: 20, z: -10 }, { x: 20, z: 10 }, { x: -20, z: 10 }];
    expect(hallOf(sq).r).toBeCloseTo(10, 0);
    expect(frontDistance(sq, { x: 0, z: 0 }, 270)).toBeCloseTo(20, 6);
    expect(frontDistance(sq, { x: 100, z: 100 }, 135)).toBe(0); // looking away from the ring: no wall
  });

  it('compass bearings: 0 north (-z), 90 east; angleIn wraps past 360', () => {
    expect(compassOf(0, -1)).toBeCloseTo(0);
    expect(compassOf(1, 0)).toBeCloseTo(90);
    expect(compassOf(0, 1)).toBeCloseTo(180);
    expect(angleIn(5, 350, 370)).toBe(true);
    expect(angleIn(345, 350, 370)).toBe(false);
  });

  it('a wall line becomes runs on the ground, open where a road passes', () => {
    const p = { x: 100, z: 50, walls: [{ pts: [{ x: 0, z: 0 }, { x: 200, z: 0 }], heights: [33, 33], closed: false, source: 'test' }] };
    // a road between x = 90 and x = 110 (NaN ground), elsewhere ground at 2 m
    const ground = (x: number): number => (x > 90 && x < 110 ? NaN : 2);
    const runs = wallRuns(p, ground, 1);
    expect(runs.length).toBe(2);
    for (const r of runs) {
      expect(r.pts.length).toBe(r.h.length);
      for (const q of r.pts) expect(q[1]).toBe(1);
    }
    // in metres from the landmark: the first run starts at x = -100
    expect(runs[0]!.pts[0]![0]).toBe(-100);
    expect(Math.max(...runs[0]!.pts.map((q) => q[0]))).toBeLessThanOrEqual(-10);
    expect(Math.min(...runs[1]!.pts.map((q) => q[0]))).toBeGreaterThanOrEqual(10);
  });

  it('Connaught Place: parts in two bands become ring sectors split at the radial roads and kept off the circles', () => {
    // inner blocks between 140 and 215 m, outer blocks between 250 and 300 m; radial roads every 60 degrees (8 degrees wide)
    const parts: PlaceFootprint[] = [];
    for (let k = 0; k < 6; k++) {
      const a0 = k * 60 + 5;
      parts.push(fp(`in${k}a`, arcRing(140, 215, a0, a0 + 24)));
      parts.push(fp(`in${k}b`, arcRing(140, 215, a0 + 25, a0 + 50)));
      parts.push(fp(`out${k}`, arcRing(250, 300, a0, a0 + 50)));
    }
    const isRoad = (x: number, z: number): boolean => {
      const r = Math.hypot(x, z);
      const a = compassOf(x, z);
      if (r < 132 || (r > 222 && r < 243) || r > 307) return true;
      return a % 60 < 4 || a % 60 > 56;
    };
    const ground = (x: number, z: number): number => (isRoad(x, z) ? NaN : 3);
    const p = { x: 0, z: 0, zone: { ring: arcRing(0, 330, 0, 360), clearM: 0, areaM2: 0, from: 'site' as const } };
    const { sectors, used } = cpSectors(p, parts, ground, () => 3, 2);
    expect(sectors.filter((s) => s.band === 'inner').length).toBe(6);
    expect(sectors.filter((s) => s.band === 'outer').length).toBe(6);
    expect(used.length).toBe(18);
    for (const s of sectors) {
      expect(s.base).toBe(1);
      expect(s.a1 - s.a0).toBeGreaterThan(40);
      expect(s.a1 - s.a0).toBeLessThan(52);
      // no corner on a road
      for (const r of [s.r0, s.r1]) {
        for (const a of [s.a0, s.a1]) expect(isRoad(r * Math.sin((a * Math.PI) / 180), -r * Math.cos((a * Math.PI) / 180))).toBe(false);
      }
    }
  });

  it('a fort building just outside its wall line is an outwork; one inside or far out is not', () => {
    const p = { x: 0, z: 0, walls: [{ pts: [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -100, z: 100 }], heights: [30, 30, 30, 30], closed: true, source: 'test' }] };
    expect(outsideWall({ x: 0, z: -140 }, p)).toBe(true);
    expect(outsideWall({ x: 0, z: -60 }, p)).toBe(false);
    expect(outsideWall({ x: 0, z: -200 }, p)).toBe(false);
  });

  it('the open ground before a fort: machine-learned footprints are left unbuilt, a building the map knows is a lodge (P2-275)', () => {
    const walls = [{ pts: [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -100, z: 100 }], heights: [30, 30, 30, 30], closed: true, source: 'test' }];
    const p = { x: 0, z: 0, walls };
    expect(onOpenGround({ x: 0, z: -200 }, p)).toBe(true);
    expect(onOpenGround({ x: 0, z: -140 }, p)).toBe(false);
    expect(onOpenGround({ x: 0, z: -60 }, p)).toBe(false);
    const ml = { ...fp('overture/a', []), source: 'overture:google', tags: {} };
    expect(machineOnly(ml)).toBe(true);
    expect(machineOnly({ ...ml, source: 'overture:microsoft', tags: { building: 'yes' } })).toBe(true);
    expect(machineOnly({ ...ml, source: 'osm' })).toBe(false);
    expect(machineOnly({ ...ml, levels: 2 })).toBe(false);
    expect(machineOnly({ ...ml, tags: { building: 'transportation' } })).toBe(false);
    expect(machineOnly({ ...ml, source: undefined })).toBe(false);
    const sq = (cx: number, cz: number): P2[] => [{ x: cx - 4, z: cz - 4 }, { x: cx + 4, z: cz - 4 }, { x: cx + 4, z: cz + 4 }, { x: cx - 4, z: cz + 4 }];
    const fps = new Map<string, PlaceFootprint>([
      ['tent', { id: 'tent', ring: sq(0, -220), height: null, levels: null, tags: {}, source: 'overture:google' }],
      ['metro', { id: 'metro', ring: sq(20, -230), height: null, levels: 2, tags: { building: 'transportation' }, source: 'osm' }],
      ['bastion', { id: 'bastion', ring: sq(0, -130), height: null, levels: null, tags: {}, source: 'overture:google' }],
      ['inside', { id: 'inside', ring: sq(0, 0), height: null, levels: null, tags: {}, source: 'overture:google' }],
    ]);
    const fort = { id: 'red_fort', mode: 'site', x: 0, z: 0, walls, body: [], footprint: null, pad: null, partIds: [...fps.keys()], zone: null } as unknown as Placement;
    const g = (): number => 0;
    const k = buildKitInputs([fort], fps, g, g, () => 0);
    expect(k.cleared.get('red_fort')).toEqual(['tent']);
    const blocks = k.inputs.get('red_fort')!.blocks;
    expect(blocks.map((b) => [b.id, b.kind])).toEqual([['metro', 'lodge'], ['bastion', 'rampart']]);
    // the cleared tent leaves the tile massing like the blocks; the fort's own buildings inside go to the kit too (P2-364)
    expect([...k.takenParts].sort()).toEqual(['bastion', 'inside', 'metro', 'tent']);
    expect(k.inputs.get('red_fort')!.interior!.map((b) => [b.id, b.kind])).toEqual([['inside', 'interior']]);
  });

  it('the buildings inside a fort: inside its outer wall line, not its barbican, not the wall strip; markers too (P2-364)', () => {
    // a 200 m square wall with a gate in the west side and its barbican 25 m out in front of it; an inner wall line
    const walls = [
      { pts: [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -100, z: 100 }, { x: -100, z: -100 }], heights: [30, 30, 30, 30, 30], closed: false, source: 'test' },
      { pts: [{ x: -125, z: -20 }, { x: -125, z: 20 }], heights: [12, 12], closed: false, source: 'barbican' },
      { pts: [{ x: -40, z: -30 }, { x: -40, z: 30 }], heights: [8, 8], closed: false, source: 'inner wall' },
    ];
    const inside = fortInside(walls, { x: 0, z: 0 }, [{ x: -100, z: 0 }]);
    expect(inside({ x: 0, z: 0 })).toBe(true);
    expect(inside({ x: -80, z: 0 })).toBe(true);
    expect(inside({ x: -60, z: 60 })).toBe(true);
    // a diagonal wall far out beside the gate still bounds the inside (P2-364, by the Delhi Gate)
    const diag = fortInside([{ pts: [{ x: -100, z: -100 }, { x: 100, z: -100 }, { x: 100, z: 100 }, { x: -60, z: 100 }, { x: -160, z: 0 }, { x: -100, z: -100 }], closed: false }, { pts: [{ x: -30, z: 40 }, { x: -20, z: 50 }], closed: false }], { x: 0, z: 0 }, [{ x: -100, z: -100 }]);
    expect(diag({ x: -80, z: 40 })).toBe(true);
    expect(diag({ x: -110, z: 70 })).toBe(false);
    // the wall's own body and the barbican in front of the gate are not inside
    expect(inside({ x: 98, z: 0 })).toBe(false);
    expect(inside({ x: -112, z: 0 })).toBe(false);
    expect(inside({ x: 0, z: -140 })).toBe(false);
    expect(isFortWall({ building: 'wall', historic: 'yes' })).toBe(true);
    expect(isFortWall({ building: 'yes' })).toBe(false);
    // a barbican is a block of its own, not the wall's strip
    expect(isFortWall({ building: 'yes', historic: 'citywalls' })).toBe(false);
    const sq = (cx: number, cz: number): P2[] => [{ x: cx - 4, z: cz - 4 }, { x: cx + 4, z: cz - 4 }, { x: cx + 4, z: cz + 4 }, { x: cx - 4, z: cz + 4 }];
    const fps = new Map<string, PlaceFootprint>([
      ['barrack', { id: 'barrack', ring: sq(20, 20), height: null, levels: 3, tags: { building: 'yes' }, source: 'osm' }],
      ['strip', { id: 'strip', ring: sq(0, -96), height: null, levels: null, tags: { building: 'wall', historic: 'citywalls' }, source: 'osm' }],
    ]);
    const fort = { id: 'red_fort', mode: 'site', x: 0, z: 0, walls, body: [], footprint: null, pad: null, partIds: [...fps.keys()], zone: null } as unknown as Placement;
    const hall = { id: 'diwan', name: 'Diwan-i-Aam', mode: 'structure', shape: 'block', x: 30, z: -30, heightM: 11, massingHeightM: 11, body: [sq(30, -30)] } as unknown as Placement;
    const outsideHall = { id: 'far', name: 'Far', mode: 'structure', shape: 'block', x: 300, z: 0, heightM: 9, massingHeightM: 9, body: [sq(300, 0)] } as unknown as Placement;
    const g = (): number => 0;
    const k = buildKitInputs([fort, hall, outsideHall], fps, g, g, () => 0);
    const inner = k.inputs.get('red_fort')!.interior!;
    expect(inner.map((b) => [b.id, b.levels, b.marker])).toEqual([['barrack', 3, null], ['diwan', null, 'diwan']]);
    expect(inner[1]!.name).toBe('Diwan-i-Aam');
    expect(inner[1]!.height).toBe(11);
    // the wall strip and the interior leave the tile massing; the marker is built by the fort
    expect([...k.takenParts].sort()).toEqual(['barrack', 'strip']);
    expect(k.builtBy.get('diwan')).toBe('red_fort');
    expect(k.builtBy.has('far')).toBe(false);
  });

  it('a temple knows which of its sides face a street (P2-275)', () => {
    // a 30 by 40 m temple; a paved street (NaN ground) north of it 2 m away, a road 25 m east, buildings elsewhere
    const ring: P2[] = [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 40 }, { x: 0, z: 40 }];
    const g = (x: number, z: number): number => (z < -2 || x > 55 ? NaN : 0);
    const sides = templeSides(ring, g, (q) => [q.x, q.z]);
    const north = sides.find((s) => s.a[1] === 0 && s.b[1] === 0)!;
    const east = sides.find((s) => s.a[0] === 30 && s.b[0] === 30)!;
    const south = sides.find((s) => s.a[1] === 40 && s.b[1] === 40)!;
    expect(north.streetM).toBe(3);
    expect(east.streetM).toBe(26);
    expect(south.streetM).toBe(-1);
    expect(kitRecipe('sri_digambar_lal_jain_temple_way_265824666')).toBe('jain_temple');
    expect(kitRecipe('shahi_sunehri_masjid_q16900897')).toBe('sunehri_masjid');
  });

  it('the tile massing leaves out what the kit builds', () => {
    const ring: P2[] = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 10 }, { x: 0, z: 10 }];
    const base = { id: 'india_gate', mode: 'structure', pad: { ring, level: 5, marginM: 4, areaM2: 200, cutFillM: 0, clipped: false, from: 'footprint' }, body: [ring], massingHeightM: 42, shape: 'gate', material: 'landmark', partIds: ['b1'], walls: [], y: 5 } as unknown as Placement;
    const fps = new Map([['b1', fp('b1', [{ x: 30, z: 0 }, { x: 40, z: 0 }, { x: 40, z: 10 }, { x: 30, z: 10 }])]]);
    const g = (): number => 5;
    expect(buildMassing([base], fps, g, g).triangles).toBeGreaterThan(0);
    expect(buildMassing([base], fps, g, g, { ids: new Set(['india_gate']), parts: new Set(['b1']) }).triangles).toBe(0);
    expect(buildMassing([base], fps, g, g, { ids: new Set(['india_gate']), parts: new Set() }).records[0]!.parts).toBe(1);
  });
});

describe('far silhouettes (P2-021)', () => {
  it('a palace with a measured extent facing east runs its front north to south', () => {
    const f = { id: 'p', wx: 0, wz: 0, heightM: 55, type: 'presidential palace', extent: { front_m: 190, depth_m: 160, facing_deg: 90 } } as unknown as Parameters<typeof farSilhouette>[0];
    const s = farSilhouette(f, 0);
    const xs = s.pos.filter((_, i) => i % 3 === 0);
    const zs = s.pos.filter((_, i) => i % 3 === 2);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(160, 0);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(190, 0);
    expect(Math.max(...s.pos.filter((_, i) => i % 3 === 1))).toBeCloseTo(55, 0);
    // the colonnade stands on the east (facing) side; a base and a colour from the extent
    expect(s.triangles).toBeGreaterThan(200);
    expect(s.triangles).toBeLessThan(2000);
    const g = farSilhouette({ ...f, extent: { front_m: 190, depth_m: 160, facing_deg: 90, base_m: 234, colour: '#ddd0b8' } } as typeof f, 217);
    expect(g.origin[1]).toBe(234);
    expect(g.colour).toBe('#ddd0b8');
    expect(farSilhouette(f, 217).origin[1]).toBe(217);
  });
});
