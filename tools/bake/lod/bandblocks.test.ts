import { describe, expect, it } from 'vitest';
import { loadWarp } from '../frame/warp';
import type { WarpFile } from '../frame/warp';
import { geoToWorld } from '../../geo/projection';
import { toWorld } from './band';
import {
  AREA_TYPES, CARD_KM, MASS_END_KM, SHELL_KM, TypeGrid, areaTypeOfTags, bandBlockMesh, blockCoverage, cardMesh, extendedRealToGame, footprintHeight,
  massBlocks, massCells, pastEdgeKm, placeFootprints, shellBlocks, zoneOf, BAND_SPEC, MASS_SPEC, bridgeDecks, deckMesh, DECK_TOP_M,
  SIGHT_PAD_M, sightCap,
} from './bandblocks';
import type { SightLine } from './bandblocks';
import type { BandBlocksInput } from './bandblocks';
import { Blocks, Grid, decodeKFL1, emptyMesh, encodeKFL1 } from './farlod';
import { extendedGameToReal, ringParts } from './ring';
import type { EdgeRing } from './ring';

type P2 = [number, number];

// the toy map of ring.test.ts: the square -1..1 km, a 1 km band west and a 2 km band east (real = game: no warp)
const square: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const toy: EdgeRing = {
  polygon: square,
  stretches: [
    { name: 'west', what: 'wall', ringKm: 1, p: [[0, -1], [-1, -1], [-1, 1], [0, 1]] },
    { name: 'east', what: 'river', ringKm: 4, p: [[0, 1], [1, 1], [1, -1], [0, -1]] },
  ],
  ring: { climbOutCorridors: [] },
};
const frame = { ox: 0, oz: 0 };
const map = new Set<string>();
for (let tz = -4; tz < 4; tz++) for (let tx = -4; tx < 4; tx++) map.add(`${tx}_${tz}`);
const bin: BandBlocksInput = { frame, parts: ringParts(toy), polygon: square, map, size: 250, cell: 1000, groundY: (x) => 100 - x / 1000 };
const same = (p: readonly [number, number]): [number, number] => [p[0], p[1]];
/** a 20 by 12 m footprint at a real km point */
const box = (x: number, y: number, w = 0.02, h = 0.012): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];

describe('the band blocks heights (P2-1020)', () => {
  it('takes the height tag, else the levels, else the area type height', () => {
    expect(footprintHeight({ height: '21' }, 'residential')).toEqual({ h: 21, from: 'height' });
    expect(footprintHeight({ height: '18 m' }, 'residential')).toEqual({ h: 18, from: 'height' });
    expect(footprintHeight({ levels: '4' }, 'industrial')).toEqual({ h: 4 * 3.2 + 1, from: 'levels' });
    expect(footprintHeight({ height: 'tall', levels: 'x' }, 'industrial')).toEqual({ h: AREA_TYPES.industrial?.h, from: 'type' });
    expect(footprintHeight({}, 'nowhere').h).toBe(AREA_TYPES.other?.h);
    for (const t of Object.values(AREA_TYPES)) {
      expect(t.shade).toBeGreaterThanOrEqual(0.36);
      expect(t.shade).toBeLessThanOrEqual(0.5);
    }
  });
  it('reads the area type from the land use and fills the smaller area over the bigger', () => {
    expect(areaTypeOfTags({ landuse: 'residential' })).toBe('residential');
    expect(areaTypeOfTags({ landuse: 'retail' })).toBe('commercial');
    expect(areaTypeOfTags({ landuse: 'military' })).toBe('military');
    expect(areaTypeOfTags({ landuse: 'farmland' })).toBe('rural');
    expect(areaTypeOfTags({ natural: 'water' })).toBe('');
    const g = new TypeGrid(0, 0, 0.1, 20, 20);
    g.fill([[[0, 0], [2, 0], [2, 2], [0, 2]]], 'military');
    g.fill([[[0.5, 0.5], [1, 0.5], [1, 1], [0.5, 1]]], 'residential');
    expect(g.at([0.2, 0.2])).toBe('military');
    expect(g.at([0.7, 0.7])).toBe('residential');
    expect(g.at([5, 5])).toBe('other');
  });
});

describe('the band blocks zones and the impostor cut', () => {
  it('cuts shells to 600 m, boxes to 1.5 km and cards to 3 km past the edge', () => {
    expect([SHELL_KM, CARD_KM, MASS_END_KM]).toEqual([0.6, 1.5, 3]);
    expect(zoneOf(-0.1)).toBeNull();
    expect(zoneOf(0.3)).toBe('shell');
    expect(zoneOf(1.0)).toBe('mass');
    expect(zoneOf(1.49)).toBe('mass');
    expect(zoneOf(1.51)).toBe('card');
    expect(zoneOf(3.1)).toBeNull();
    expect(pastEdgeKm([1.5, 0], square)).toBeCloseTo(0.5, 6);
    expect(pastEdgeKm([0.5, 0], square)).toBeCloseTo(-0.5, 6);
  });

  it('places footprints past the edge in their zone, none inside the edge, on a map tile or past the band', () => {
    // map tiles cover -1..1 km: a footprint at 1.2 km east is on tile 4_? (x 1200 m: tile 4, off the map)
    const list = [
      box(0.2, 0.2), // inside the edge
      box(1.2, 0.1), // shell (0.2 km past)
      box(2.0, 0.1), // mass (1.0 km past)
      box(3.0, 0.1), // card (2.0 km past)
      box(4.5, 0.1), // past MASS_END_KM
      box(-4.6, 0.1), // past MASS_END_KM to the west
    ].map((ring) => ({ ring, tags: {}, type: 'residential' }));
    const fps = placeFootprints(bin, list, same, same);
    expect(fps.map((f) => f.zone)).toEqual(['shell', 'mass', 'card']);
    // one coordinate system: game km x east is world +x, y north is world -z (toWorld), nothing mirrored
    const f = fps[0] as (typeof fps)[number];
    expect(f.c[0]).toBeCloseTo(1210, 0);
    expect(f.c[1]).toBeCloseTo(-106, 0);
    expect(f.areaM2).toBeCloseTo(240, 0);
    expect(toWorld({ ox: 621.6, oz: 467.2 }, [0, 1])).toEqual([621.6, -532.8]);
  });

  it('a known place lands at its projected position: India Gate is the origin, north is -z', () => {
    const ig = geoToWorld(28.612912, 77.229509);
    expect(Math.hypot(ig.x, ig.z)).toBeLessThan(50);
    const n = geoToWorld(28.622912, 77.229509), e = geoToWorld(28.612912, 77.239509);
    expect(n.z).toBeLessThan(ig.z - 1000);
    expect(e.x).toBeGreaterThan(ig.x + 900);
  });
});

describe('the band blocks meshes and coverage', () => {
  // a colony east of the edge: rows of 20 by 12 m houses with 6 m lanes, 0.1 to 2.9 km past the edge
  const list: { ring: P2[]; tags: { height?: string; levels?: string }; type: string }[] = [];
  for (let x = 1.1; x < 3.9; x += 0.026) for (let y = -0.3; y < 0.3; y += 0.018) list.push({ ring: box(x, y), tags: x > 2 && x < 2.3 ? { levels: '6' } : {}, type: 'residential' });
  const fps = placeFootprints(bin, list, same, same);
  const shells = shellBlocks(bin, fps);
  const mc = massCells(bin, fps);

  it('covers 95 percent of the footprint area in shells and 90 percent in boxes or cards', () => {
    const cov = blockCoverage(bin, fps, shells, mc, bin.parts.map((p) => p.name));
    const all = cov.find((c) => c.part === 'all');
    expect(all?.shellM2).toBeGreaterThan(0);
    expect(all?.massM2).toBeGreaterThan(0);
    expect(all?.shellPct).toBeGreaterThanOrEqual(95);
    expect(all?.massPct).toBeGreaterThanOrEqual(90);
  });

  it('draws one shell mesh per 250 m tile at the footprints height over the band ground', () => {
    expect(shells.size).toBeGreaterThan(1);
    for (const k of shells.keys()) {
      const [tx] = k.split('_').map(Number) as [number, number];
      expect(tx * 250).toBeGreaterThanOrEqual(1000);
    }
    const k = [...shells.keys()].sort()[0] as string;
    const m = bandBlockMesh(shells.get(k) as never, bin.groundY, BAND_SPEC, [1000, 98, 0]);
    const back = decodeKFL1(encodeKFL1(m, [1000, 98, 0])).mesh;
    expect(back.idx.length).toBeGreaterThan(0);
    // tops at the area type height (12 m) over the band ground (about 98.8 m), on the 3 m step, relative to the origin
    let top = -Infinity;
    for (let v = 1; v < back.pos.length; v += 3) top = Math.max(top, back.pos[v] as number);
    expect(top + 98).toBeGreaterThan(98.8 + 12 - 3);
    expect(top + 98).toBeLessThan(98.8 + 12 + 3);
  });

  it('cuts the massing into boxes before 1.5 km and cards past it, each card on one upright line', () => {
    const keys = [...mc.cells.keys()].sort();
    let boxes = 0, cards = 0;
    const cm = emptyMesh();
    for (const k of keys) {
      const b = massBlocks(bin, mc, k, 'mass');
      if (b) {
        const m = bandBlockMesh(b, bin.groundY, MASS_SPEC, [0, 0, 0]);
        boxes += m.idx.length / 3;
        // boxes stand before the cut (x under 1 + 1.5 km plus a cell)
        for (let v = 0; v < m.pos.length; v += 3) expect(m.pos[v] as number).toBeLessThanOrEqual((1 + CARD_KM) * 1000 + 20);
      }
      const c = massBlocks(bin, mc, k, 'card');
      if (c) cards += cardMesh(cm, c, bin.groundY, [0, 0, 0]);
    }
    expect(boxes).toBeGreaterThan(0);
    expect(cards).toBeGreaterThan(0);
    expect(cm.idx.length / 3).toBe(cards * 2);
    for (let q = 0; q < cards; q++) {
      const v = q * 4;
      // the four corners on one line (x, z), the half width signed in NORMAL.x, the card past the cut
      for (let k = 1; k < 4; k++) {
        expect(cm.pos[(v + k) * 3]).toBe(cm.pos[v * 3]);
        expect(cm.pos[(v + k) * 3 + 2]).toBe(cm.pos[v * 3 + 2]);
      }
      expect(cm.pos[v * 3] as number).toBeGreaterThanOrEqual((1 + CARD_KM) * 1000 - 20);
      expect(cm.nrm[v * 3] as number).toBeLessThan(0);
      expect(cm.nrm[(v + 1) * 3] as number).toBeGreaterThan(0);
      expect(cm.pos[(v + 2) * 3 + 1] as number).toBeGreaterThan(cm.pos[v * 3 + 1] as number);
    }
  });
});

describe('the warp inverse past its data', () => {
  // the toy warp of ring.test.ts: game -2..2 is real -3..3
  const file: WarpFile = {
    rule: { coreRadiusKm: 0 },
    points: [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, y]) => ({ game: [x as number, y as number], real: [(x as number) * 1.5, (y as number) * 1.5] })),
    triangles: [[0, 1, 2], [0, 2, 3]],
  };
  const warp = loadWarp(file);
  const ext = extendedGameToReal(warp);
  const r2g = extendedRealToGame((p) => warp.realToGame(p), ext);
  it('is the warp where it has data and the held shift undone past it', () => {
    expect(r2g([1.5, 1.5])).toEqual(warp.realToGame([1.5, 1.5]));
    for (const p of [[4, 0.2], [-5, 3], [0.5, -6]] as P2[]) {
      const q = r2g(p);
      const back = ext(q);
      expect(Math.hypot(back[0] - p[0], back[1] - p[1])).toBeLessThan(1e-4);
    }
    // a real point 1 km past the data's real end lands about 1 km past its game end
    const q = r2g([4, 0]);
    expect(q[0]).toBeCloseTo(3, 3);
    expect(q[1]).toBeCloseTo(0, 3);
  });
});

describe('the river bridges past the edge (section 19.6)', () => {
  // a river at x 1.8 to 2.2 km; a primary road bridge across it, a footbridge, a short culvert and a dry bridge
  const river = (p: P2): boolean => p[0] > 1.8 && p[0] < 2.2;
  const list = [
    { line: [[1.7, 0.2], [2.3, 0.2]] as P2[], tags: { highway: 'primary' } },
    { line: [[1.7, 0.4], [2.3, 0.4]] as P2[], tags: { highway: 'footway' } },
    { line: [[1.95, 0.6], [2.0, 0.6]] as P2[], tags: { highway: 'primary' } },
    { line: [[1.2, 0.8], [1.6, 0.8]] as P2[], tags: { railway: 'rail' } },
  ];
  it('keeps the road and rail bridges over the river, long enough, as decks in their zone', () => {
    const decks = bridgeDecks(bin, list, same, river);
    expect(decks.length).toBe(1);
    const d = decks[0] as (typeof decks)[number];
    expect(d.w).toBe(16);
    expect(d.zone).toBe('mass');
    expect(d.a).toEqual([1700, -200]);
    const m = emptyMesh();
    deckMesh(m, d, () => 100, [0, 0, 0], [115, 115, 115]);
    // the slab (4 quads) and a pier every 45 m along 600 m
    expect(m.idx.length / 6).toBe(4 + 13 * 4);
    let top = -Infinity;
    for (let v = 1; v < m.pos.length; v += 3) top = Math.max(top, m.pos[v] as number);
    expect(top).toBeCloseTo(100 + DECK_TOP_M, 6);
  });
});

describe('the sight corridors through the band (P2-1037)', () => {
  // an eye 10 m over a 220 m ground at the origin, a mark's foot 1 km south (+z) at 210 m, 40 m wide each side
  const line: SightLine = { id: 'mark:view', eye: [0, 230, 0], aim: [0, 210, 1000], halfM: 40 };
  it('holds a block on the line under it by the pad, and leaves the band off the line, behind the eye and past the mark', () => {
    expect(sightCap([line], 0, 500)).toBeCloseTo(220 - SIGHT_PAD_M, 6);
    // the wedge widens from the pad at the eye to the mark's half width plus the pad at the mark
    expect(sightCap([line], 25, 500)).toBeCloseTo(220 - SIGHT_PAD_M, 6);
    expect(sightCap([line], 30, 500)).toBe(Infinity);
    expect(sightCap([line], 45, 990)).toBeLessThan(220);
    expect(sightCap([line], 0, -10)).toBe(Infinity);
    expect(sightCap([line], 0, 1010)).toBe(Infinity);
    // a card turns to the camera: its half width counts
    expect(sightCap([line], 60, 500, 40)).toBeCloseTo(220 - SIGHT_PAD_M, 6);
    expect(sightCap([], 0, 500)).toBe(Infinity);
  });
  it('the band blocks keep under the cap: a shell, a massing box and a card on the line are lowered or left out', () => {
    const ground = (): number => 200;
    const cap = (x: number, z: number, h: number): number => sightCap([{ id: 'k', eye: [0, 215, -2000], aim: [0, 200, 4000], halfM: 60 }], x, z, h);
    const lineY = (z: number): number => 215 - (15 * (z + 2000)) / 6000 - SIGHT_PAD_M;
    // a card at z 3000 on the line: its top held to the line under the pad, or none when that is under its foot
    const bl = new Blocks(new Grid(-50, 2950, 20, 5, 5));
    for (let q = 0; q < 25; q++) { bl.top[q] = 230; bl.bucket[q] = 0; }
    const m = emptyMesh();
    const nCap = cardMesh(m, bl, ground, [0, 0, 0], MASS_SPEC, cap);
    const nFree = cardMesh(emptyMesh(), bl, ground, [0, 0, 0], MASS_SPEC);
    expect(nFree).toBe(1);
    if (lineY(3000) <= 200 - MASS_SPEC.sinkM + 1) expect(nCap).toBe(0);
    else for (let i = 1; i < m.pos.length; i += 3) expect(m.pos[i] as number).toBeLessThanOrEqual(lineY(3000) + 1e-6);
  });
});
