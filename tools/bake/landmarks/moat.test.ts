// A fort's dry moat along its drawn walls (P2-311 round 2, moat.ts): the band runs on the high front only, from
// just inside the wall line out to its width, keeps clear of roads and the fort's own buildings; its outer bank
// (P2-440) is every edge but the ones under the wall, with contour rings inset by shares of the bank's run; the
// wall's registry height is from its footing, so over the ground outside it stands less the sunk part on the front
// and its own height at the back.
import { describe, expect, it } from 'vitest';
import type { PathsD } from 'clipper2-ts';
import { pointInRing, ringArea } from '../geom';
import type { P2 } from '../geom';
import { pointSegment } from '../geom';
import { MOAT_CONTOURS, MOAT_INSIDE_M, MOAT_UNDER_WALL_M, bankShare, moatAlongWalls, moatSpec, visibleHeight } from './moat';

const path = (r: P2[]): PathsD => [r.map((p) => ({ x: p.x, y: p.z }))];
const inAny = (p: P2, rings: P2[][]): boolean => rings.some((r) => pointInRing(p, r));

// a square fort 200 m across round (0, 0); x east, z south: its front (33 m) is the west wall, its back (18 m) the east
const W = 100;
const wallPts: P2[] = [{ x: -W, z: -W }, { x: -W, z: W }, { x: W, z: W }, { x: W, z: -W }, { x: -W, z: -W }];
const heightAt = (p: P2): number => (p.x < 0 ? 33 : 18);
const walls = [{ pts: wallPts, heights: wallPts.map(heightAt) }];
const spec = { widthM: 22, depthM: 2.5, bankM: 6, sunkM: 12 };
const none = { roads: [] as PathsD, water: [] as PathsD, parts: [] as P2[][], pads: [] as PathsD };

describe('a fort moat along its walls', () => {
  it('reads its width, depth, bank and sunk wall from the registry extent, none without width and depth', () => {
    expect(moatSpec({ moat_width_m: 22, moat_depth_m: 2.5, moat_bank_m: 6, wall_sunk_m: 12 })).toEqual(spec);
    // without a bank or a sunk height: the default run and the depth (the old section: the wall's height from the bed)
    expect(moatSpec({ moat_width_m: 22, moat_depth_m: 12 })).toEqual({ widthM: 22, depthM: 12, bankM: 6, sunkM: 12 });
    expect(moatSpec({ moat_width_m: 22 })).toBeNull();
    expect(moatSpec(null)).toBeNull();
  });

  it('runs on the high front only, from inside the wall line out to its width', () => {
    const cut = moatAlongWalls(walls, { x: 0, z: 0 }, 33, 18, spec, none);
    expect(cut.rings.length).toBe(1);
    // the west wall: the band holds the line itself, a point under the wall's body and the point 21 m out
    expect(inAny({ x: -W, z: 0 }, cut.rings)).toBe(true);
    expect(inAny({ x: -W + MOAT_INSIDE_M - 0.3, z: 0 }, cut.rings)).toBe(true);
    expect(inAny({ x: -W - 21, z: 0 }, cut.rings)).toBe(true);
    // not past its width, not inside the fort past the wall's body, not on the low back (east, 18 m)
    expect(inAny({ x: -W - 23, z: 0 }, cut.rings)).toBe(false);
    expect(inAny({ x: -W + MOAT_INSIDE_M + 0.5, z: 0 }, cut.rings)).toBe(false);
    expect(inAny({ x: W + 10, z: 0 }, cut.rings)).toBe(false);
    // the outer bank: the band's edges but the one under the wall (MOAT_INSIDE_M inside its line)
    expect(cut.bank.runM).toBe(6);
    expect(cut.bank.edges.length).toBeGreaterThan(0);
    const toBank = (p: P2): number => Math.min(...cut.bank.edges.map(([a, b]) => pointSegment(p, a, b).d));
    expect(toBank({ x: -W - 22, z: 0 })).toBeLessThan(0.01);
    expect(toBank({ x: -W + MOAT_INSIDE_M, z: 0 })).toBeGreaterThan(MOAT_UNDER_WALL_M);
    // the bank is a slope: at its edge the ground stays up, past its run the bed lies flat at the full depth, and on
    // the way down it only falls, never steeper than 1.25 times its mean
    expect(bankShare(0, 6)).toBe(0);
    expect(bankShare(6, 6)).toBe(1);
    expect(bankShare(14, 6)).toBe(1);
    let last = 0;
    for (let d = 0.25; d <= 6; d += 0.25) {
      const s = bankShare(d, 6);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(((s - last) * spec.depthM) / 0.25).toBeLessThanOrEqual((1.25 * spec.depthM) / 6 + 1e-9);
      last = s;
    }
    // the contours: a ring per share of the run, each inside the band, the toe's 6 m in from the outer edge
    expect(cut.bank.contours.length).toBe(MOAT_CONTOURS.length);
    for (const c of cut.bank.contours) for (const p of c) expect(inAny(p, cut.rings)).toBe(true);
    const toe = cut.bank.contours[cut.bank.contours.length - 1] as P2[];
    expect(inAny({ x: -W - 22 + 6 + 0.3, z: 0 }, [toe])).toBe(true);
    expect(inAny({ x: -W - 22 + 6 - 0.3, z: 0 }, [toe])).toBe(false);
  });

  it('keeps clear of a road and the fort building on its causeway', () => {
    const road: P2[] = [{ x: -140, z: -50 }, { x: -90, z: -50 }, { x: -90, z: -44 }, { x: -140, z: -44 }];
    const barbican: P2[] = [{ x: -160, z: 10 }, { x: -98, z: 10 }, { x: -98, z: 60 }, { x: -160, z: 60 }];
    const cut = moatAlongWalls(walls, { x: 0, z: 0 }, 33, 18, spec, { ...none, roads: path(road), parts: [barbican] });
    expect(inAny({ x: -110, z: -47 }, cut.rings)).toBe(false);
    expect(inAny({ x: -110, z: 35 }, cut.rings)).toBe(false);
    expect(inAny({ x: -110, z: 9.5 }, cut.rings)).toBe(false);
    expect(inAny({ x: -110, z: 0 }, cut.rings)).toBe(true);
    expect(inAny({ x: -110, z: 80 }, cut.rings)).toBe(true);
    for (const r of cut.rings) expect(Math.abs(ringArea(r))).toBeGreaterThan(30);
  });

  it('leaves out a sliver between the wall and a path at its foot, a ditch beyond the path, an inner wall and a barbican loop', () => {
    // a path 4 m wide along the west wall's foot, 4.6 m out, from z 20 to z 100: no moat on that stretch at all
    const pathRing: P2[] = [{ x: -W - 6.6, z: 20 }, { x: -W - 2.6, z: 20 }, { x: -W - 2.6, z: 100 }, { x: -W - 6.6, z: 100 }];
    // an inner wall 30 m in, and the loop of a barbican in front of the west wall
    const inner = { pts: [{ x: -W + 30, z: -60 }, { x: -W + 30, z: -20 }], heights: [33, 33] };
    const loopPts: P2[] = [{ x: -W, z: -40 }, { x: -W - 50, z: -40 }, { x: -W - 50, z: -10 }, { x: -W, z: -10 }];
    const loop = { pts: loopPts, heights: loopPts.map(() => 33) };
    const cut = moatAlongWalls([...walls, inner, loop], { x: 0, z: 0 }, 33, 18, spec, { ...none, roads: path(pathRing), parts: [loopPts] });
    expect(inAny({ x: -W - 1, z: 60 }, cut.rings)).toBe(false);
    expect(inAny({ x: -W - 15, z: 60 }, cut.rings)).toBe(false);
    expect(inAny({ x: -W + 29, z: -40 }, cut.rings)).toBe(false);
    expect(inAny({ x: -W - 30, z: -25 }, cut.rings)).toBe(false);
    expect(inAny({ x: -W - 10, z: -70 }, cut.rings)).toBe(true);
  });

  it('the wall over the ground outside: 33 m from its footing, 12 m of it sunk, is 21 m at the front, the back keeps its 18 m', () => {
    expect(visibleHeight(33, 33, 18, 12)).toBe(21);
    expect(visibleHeight(18, 33, 18, 12)).toBe(18);
    // the flanks blend: never higher than the front's crest over the ground nor lower than the back
    const mid = visibleHeight(25.5, 33, 18, 12);
    expect(mid).toBeGreaterThanOrEqual(18);
    expect(mid).toBeLessThanOrEqual(21);
  });
});
