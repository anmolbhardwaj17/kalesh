import { describe, expect, it } from 'vitest';
import edgeJson from '../../../harness/design/map/roads/edge.json' with { type: 'json' };
import warpJson from '../../../harness/design/map/roads/warp.json' with { type: 'json' };
import { loadWarp } from '../frame/warp';
import type { WarpFile } from '../frame/warp';
import { bandCells, bandMesh, boundarySegments, classSample, coverage, drawnClass, riverJoin, toKm, toWorld } from './band';
import type { BandInput } from './band';
import { decodeKFL1, encodeKFL1 } from './farlod';
import {
  CLASS_BUILT, CLASS_GREEN, CLASS_NONE, CLASS_RGB, CLASS_SAND, CLASS_WATER, ClassGrid, classOfAreas, classOfRgb, classOfTags, extendedGameToReal, inPolygon,
  ringAt, ringParts, warpFold,
} from './ring';
import type { EdgeRing } from './ring';

type P2 = [number, number];

// a toy map: the square -1..1 km, two stretches (west half 1 km wide, east half 2 km wide) and one wedge to the west
const square: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const toy: EdgeRing = {
  polygon: square,
  stretches: [
    { name: 'west', what: 'wall', ringKm: 1, p: [[0, -1], [-1, -1], [-1, 1], [0, 1]] },
    { name: 'east', what: 'river', ringKm: 2, p: [[0, 1], [1, 1], [1, -1], [0, -1]] },
  ],
  ring: { climbOutCorridors: [{ ref: 'w', p: [[-1, 0], [-5, -0.5], [-5, 0.5]] }] },
};

describe('the backdrop band outline (P2-1019)', () => {
  const parts = ringParts(toy);
  it('a stretch reaches its width past the edge, a wedge its triangle, nothing inside the edge', () => {
    expect(parts.map((p) => p.kind)).toEqual(['stretch', 'stretch', 'wedge']);
    expect(ringAt([0, 0], parts, square).inside).toBe(false);
    expect(ringAt([-1.9, 0.5], parts, square)).toMatchObject({ inside: true, part: 0 });
    expect(ringAt([-2.1, 0.8], parts, square).inside).toBe(false);
    expect(ringAt([2.9, 0], parts, square)).toMatchObject({ inside: true, part: 1 });
    expect(ringAt([3.1, 0], parts, square).inside).toBe(false);
    // the wedge past the west stretch's reach
    expect(ringAt([-4, 0], parts, square)).toMatchObject({ inside: true, part: 2 });
    expect(ringAt([-4, 1], parts, square).inside).toBe(false);
    expect(ringAt([-2.5, 0.8], parts, square).overshootKm).toBeCloseTo(0.5, 2);
  });

  it('the signed edge gives 22 parts and its band reaches the widths of section 19.2', () => {
    const edge = edgeJson as unknown as EdgeRing;
    const ps = ringParts(edge);
    expect(ps.length).toBe(edge.stretches.length + 4);
    expect(edge.stretches.length).toBe(18);
    const north = edge.stretches.find((s) => s.name === 'The Yamuna, north');
    expect(north?.ringKm).toBe(5);
    // 4.5 km north of the north river stretch's middle is band, 5.5 km is not
    const mid = north?.p[12] as P2;
    expect(ringAt([mid[0], mid[1] + 4.5], ps, edge.polygon).inside).toBe(true);
    expect(ringAt([mid[0], mid[1] + 5.5], ps, edge.polygon).inside).toBe(false);
    // the climb-out wedges reach 10 km west of the runways
    expect(ringAt([-18, 0], ps, edge.polygon).inside).toBe(true);
    expect(ringAt([-20, 0], ps, edge.polygon).inside).toBe(false);
  });
});

describe('the warp carried on past its data', () => {
  // a toy warp: the game square -2..2 is the real square -3..3 (a uniform 1.5 squeeze), data only inside it
  const file: WarpFile = {
    rule: { coreRadiusKm: 0 },
    points: [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, y]) => ({ game: [x as number, y as number], real: [(x as number) * 1.5, (y as number) * 1.5] })),
    triangles: [[0, 1, 2], [0, 2, 3]],
  };
  const warp = loadWarp(file);
  const ext = extendedGameToReal(warp);
  it('is the warp where it has data and holds the shift along the ray past it', () => {
    expect(ext([1, 1])).toEqual(warp.gameToReal([1, 1]));
    expect(warp.gameToReal([3, 0])).toBeNull();
    const a = ext([3, 0]);
    expect(a[0]).toBeCloseTo(4, 5);
    expect(a[1]).toBeCloseTo(0, 5);
    // continuous across the end of the data
    const i = ext([1.999, 0.5]), o = ext([2.001, 0.5]);
    expect(Math.hypot(i[0] - o[0], i[1] - o[1])).toBeLessThan(0.01);
  });
  it('never folds over the band (the Jacobian stays positive)', () => {
    const pts: P2[] = [];
    for (let x = -4; x <= 4; x += 0.25) for (let y = -4; y <= 4; y += 0.25) if (Math.abs(x) > 2.1 || Math.abs(y) > 2.1) pts.push([x, y]);
    expect(warpFold(ext, pts).minDet).toBeGreaterThan(0);
  });
  it('the signed warp carried on past its data does not fold over the band', () => {
    const edge = edgeJson as unknown as EdgeRing;
    const w = loadWarp(warpJson as unknown as WarpFile);
    const e = extendedGameToReal(w);
    const ps = ringParts(edge);
    const pts: P2[] = [];
    for (let x = -19; x <= 11; x += 0.4) for (let y = -13; y <= 12; y += 0.4) if (ringAt([x, y], ps, edge.polygon).inside && !w.gameToReal([x, y])) pts.push([x, y]);
    expect(pts.length).toBeGreaterThan(100);
    expect(warpFold(e, pts).minDet).toBeGreaterThan(0.3);
  });
});

describe('the ground class map', () => {
  it('reads the class of an OSM area from its tags', () => {
    expect(classOfTags({ landuse: 'residential' })).toBe(CLASS_BUILT);
    expect(classOfTags({ landuse: 'farmland' })).toBe(CLASS_GREEN);
    expect(classOfTags({ leisure: 'park' })).toBe(CLASS_GREEN);
    expect(classOfTags({ natural: 'water', water: 'river' })).toBe(CLASS_WATER);
    expect(classOfTags({ waterway: 'riverbank' })).toBe(CLASS_WATER);
    expect(classOfTags({ natural: 'sand' })).toBe(CLASS_SAND);
    expect(classOfTags({ amenity: 'school' })).toBe(CLASS_NONE);
  });
  it('fills areas with holes, the higher class winning, built where no area says', () => {
    const g = new ClassGrid(0, 0, 0.1, 20, 20);
    // a field with a pond in a hole of the field, and a sand bar inside the pond
    const field: P2[] = [[0.2, 0.2], [1.8, 0.2], [1.8, 1.8], [0.2, 1.8]];
    const hole: P2[] = [[0.8, 0.8], [1.2, 0.8], [1.2, 1.2], [0.8, 1.2]];
    g.fill([field, hole], CLASS_GREEN);
    g.fill([[[0.7, 0.7], [1.3, 0.7], [1.3, 1.3], [0.7, 1.3]]], CLASS_WATER);
    g.fill([[[0.88, 0.88], [1.12, 0.88], [1.12, 1.12], [0.88, 1.12]]], CLASS_SAND);
    g.fill([field], CLASS_BUILT);
    expect(g.at([0.5, 0.5])).toBe(CLASS_GREEN);
    expect(g.at([0.75, 1.0])).toBe(CLASS_WATER);
    expect(g.at([1.0, 1.0])).toBe(CLASS_SAND);
    expect(g.at([0.05, 0.05])).toBe(CLASS_BUILT);
    expect(g.at([9, 9])).toBe(CLASS_BUILT);
    const areas = [{ cls: CLASS_GREEN, rings: [field, hole], box: [0.2, 0.2, 1.8, 1.8] as [number, number, number, number] }];
    expect(classOfAreas([0.5, 0.5], areas)).toBe(CLASS_GREEN);
    expect(classOfAreas([1.0, 1.0], areas)).toBe(CLASS_BUILT);
  });
  it('each class has its own colour, read back from the mesh', () => {
    const cs = [CLASS_BUILT, CLASS_GREEN, CLASS_WATER, CLASS_SAND];
    expect(new Set(cs.map((c) => (CLASS_RGB[c] as number[]).join(','))).size).toBe(4);
    for (const c of cs) expect(classOfRgb(CLASS_RGB[c] as number[])).toBe(c);
    // never the bare ground's key colour (far_lod.gdshader recolours that one by the near ground class)
    for (const c of cs) expect((CLASS_RGB[c] as number[]).join(',')).not.toBe('152,140,112');
  });
});

describe('the band ground', () => {
  // the toy map in world metres: tiles of 250 m over the square, offset 0; a river (water) along x 1.2..1.6 km
  const frame = { ox: 0, oz: 0 };
  const map = new Set<string>();
  for (let tz = -4; tz < 4; tz++) for (let tx = -4; tx < 4; tx++) map.add(`${tx}_${tz}`);
  const parts = ringParts(toy);
  // a river 400 m wide crossing the east edge (y -0.2 to 0.2 km), green north of y 0.5, built elsewhere
  const river = (p: P2): number => (Math.abs(p[1]) < 0.2 && p[0] > 0.5 ? CLASS_WATER : p[1] > 0.5 ? CLASS_GREEN : CLASS_BUILT);
  const bin: BandInput = { frame, parts, polygon: square, map, size: 250, cell: 1000, classAt: river };
  const bc = bandCells(bin);

  it('covers the band outline and reaches no further than a cell past its rim', () => {
    const cov = coverage(bin, bc);
    const all = cov.find((c) => c.part === 'all');
    expect(all?.gapPct).toBe(0);
    expect(all?.skirtPct).toBeGreaterThan(99);
    expect(all?.overMaxM).toBeLessThanOrEqual(75);
    expect(cov.every((c) => c.overPast250 === 0)).toBe(true);
    // nothing on a map tile
    for (const [k, g] of bc.cells) {
      const [cx, cz] = k.split('_').map(Number) as [number, number];
      for (let j = 0; j < bc.per; j++) for (let i = 0; i < bc.per; i++) {
        if (!g[j * bc.per + i]) continue;
        const x = cx * 1000 + (i + 0.5) * 50, z = cz * 1000 + (j + 0.5) * 50;
        expect(map.has(`${Math.floor(x / 250)}_${Math.floor(z / 250)}`)).toBe(false);
      }
    }
  });

  it('draws the classes it samples, one KFL1 mesh per cell in their colours', () => {
    const s = classSample(bin, bc, river, 200);
    expect(s.n).toBe(200);
    expect(s.matchPct).toBe(100);
    expect(classSample(bin, bc, river, 200).perClass).toEqual(s.perClass);
    const k = [...bc.cells.keys()].sort()[0] as string;
    const m = bandMesh(k, bc.cells.get(k) as Uint8Array, bc.per, 1000, () => false, () => 10, [0, 0, 0]);
    const back = decodeKFL1(encodeKFL1(m, [0, 0, 0])).mesh;
    expect(back.idx.length).toBeGreaterThan(0);
    for (let v = 0; v < back.col.length / 4; v++) expect(classOfRgb(back.col.slice(v * 4, v * 4 + 3))).not.toBe(CLASS_NONE);
  });

  it('runs the river on from the edge with no gap', () => {
    const segs = boundarySegments(map, 250);
    expect(segs.length).toBe(32);
    const inside = (x: number, z: number): boolean => river(toKm(frame, x, z)) === CLASS_WATER;
    const band = (x: number, z: number): boolean => drawnClass(bc, 1000, x, z) === CLASS_WATER;
    const r = riverJoin(segs, 250, [toWorld(frame, [1, 0])], 600, inside, band);
    expect(r.insideWaterM).toBeGreaterThan(0);
    expect(r.gapM).toBe(0);
    expect(r.bothM).toBe(r.insideWaterM);
  });

  it('keeps the band outside the edge polygon or on its strip past the map tiles', () => {
    expect(inPolygon([0, 0], square)).toBe(true);
    expect(drawnClass(bc, 1000, 0, 0)).toBe(CLASS_NONE);
    expect(drawnClass(bc, 1000, 2500, 500)).toBe(CLASS_BUILT);
    expect(drawnClass(bc, 1000, 2500, 0)).toBe(CLASS_WATER);
  });
});
