// Walls clear of other roads (P2-191): the rule a lowered wall follows next to a road of another level, and the gate.
import { describe, expect, it } from 'vitest';
import { CUT_EDGE } from './faces.ts';
import { FaceSet } from './faces.ts';
import { FaceGrid } from './structures.ts';
import type { KitEdge, KitWall } from './structures.ts';
import { checkWallsClear, ruleTops, surfacesInSpan, edgeOffsets } from './wallclear.ts';
import type { WallSpan } from './wallclear.ts';

/** A road face (piece 1) at height y over x 0..20, z 0..10. */
function roadAt(y: number): { fs: FaceSet; grid: FaceGrid } {
  const fs = new FaceSet();
  fs.add([{ x: 0, z: 0, y }, { x: 20, z: 0, y }, { x: 20, z: 10, y }, { x: 0, z: 10, y }], { piece: 1, kind: 'junction', cut: CUT_EDGE, raise: 0, sheet: 0 });
  return { fs, grid: new FaceGrid(fs) };
}

/** A wall of piece 0 along z = zLine from x 5 to 15, foot at 93 (a cut 7 m deep), top at the ground and a parapet (100.6). */
const wall = (zLine: number, hi = 100.6): WallSpan => ({ piece: 0, a: [5, zLine], b: [15, zLine], out: [0, 1], lo: [93, 93], hi: [hi, hi] });

describe('walls clear of other roads', () => {
  it('a cut wall under a road at grade stops at its surface', () => {
    const { fs, grid } = roadAt(100);
    const t = ruleTops(fs, grid, wall(5));
    expect(t?.[0]).toBeCloseTo(100, 6);
    expect(t?.[1]).toBeCloseTo(100, 6);
  });
  it('a cut wall beside the road keeps its parapet', () => {
    const { fs, grid } = roadAt(100);
    expect(ruleTops(fs, grid, wall(-1))).toBeNull();
  });
  it('a roofed wall under a road with cover is clear', () => {
    const { fs, grid } = roadAt(100);
    expect(ruleTops(fs, grid, wall(5, 98.5))).toBeNull();
  });
  it('a wall whose foot is at the other road surface is not built', () => {
    const { fs, grid } = roadAt(93);
    expect(ruleTops(fs, grid, wall(5))).toEqual([93, 93]);
  });
  it('a deck edge in a road at its own height stands in it; a deck high over a road does not', () => {
    const { fs, grid } = roadAt(100);
    const edge = (foot: number, top: number): WallSpan => ({ piece: 0, a: [5, 5], b: [15, 5], out: [0, -1], lo: [foot, foot], hi: [top, top] });
    expect(surfacesInSpan(fs, grid, edge(98.8, 100.9), edgeOffsets()).length).toBeGreaterThan(0);
    expect(surfacesInSpan(fs, grid, edge(105.5, 107.6), edgeOffsets()).length).toBe(0);
  });
  it('the gate counts a wall standing in a road and passes a capped one', () => {
    const { fs, grid } = roadAt(100);
    const w = (top: number): KitWall => ({ strip: 0, station: 0, side: 'L', a: [5, 93, 5], b: [15, 93, 5], top: [top, top], ground: [100, 100], roofed: false, parapet: false, out: [0, 1] });
    const none: KitEdge[] = [];
    expect(checkWallsClear(fs, grid, [w(100.6)], none).conflicts).toBe(1);
    expect(checkWallsClear(fs, grid, [w(100)], none).conflicts).toBe(0);
  });
});
