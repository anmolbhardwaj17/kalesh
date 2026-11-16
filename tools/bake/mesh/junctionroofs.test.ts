import { describe, expect, it } from 'vitest';
import { HEADROOM } from '../roads/model';
import type { Strip } from '../roads/model';
import { MIN_HEADROOM_M, ROOF_COVER_M, roofedJunctions } from './junctionroofs';
import type { MeshJunction } from './input';
import { K_CUT, K_GRADE, K_TUNNEL } from './stripfaces';

const ROOF_DEPTH = HEADROOM + 0.7;
/** A strip of two stations at depth `d0` and `d1` under a ground of 100 m. */
const strip = (d0: number, d1: number): Strip => ({ id: 's', cls: 'tertiary', link: false, lanes: [], st: [{ x: 0, z: 0, h: 100 - d0, g: 100 }, { x: 10, z: 0, h: 100 - d1, g: 100 }] }) as unknown as Strip;
const junction = (arms: number[]): MeshJunction => ({ id: 'j', arms: arms.map((s) => ({ strip: s, end: 'end' })) }) as unknown as MeshJunction;
/** One junction face on a sheet, after the strips. */
const faces = (strips: number, sheet: number): { faces: number; piece: number[]; sheet: number[] } => ({ faces: 1, piece: [strips], sheet: [sheet] });

describe('junctions under a tunnel roof (P2-192)', () => {
  it('roofs a lowered junction where a tunnel arm is roofed, and names the arms that are open to the sky', () => {
    const strips = [strip(6.7, 6.7), strip(5.9, 6.0)];
    const kinds = [[K_TUNNEL, K_TUNNEL], [K_CUT, K_CUT]];
    const r = roofedJunctions({ strips, junctions: [junction([0, 1])], kinds }, faces(2, 2040), ROOF_DEPTH);
    expect(r).toHaveLength(1);
    expect(r[0]?.arms.map((a) => a.roofed)).toEqual([true, false]);
    // the ceiling keeps the cover under the ground at the shallowest arm
    expect(r[0]?.rise).toBeCloseTo(Math.min(HEADROOM, 6.0 - ROOF_COVER_M), 3);
  });

  it('leaves a junction alone on the ground sheet, with no roofed arm, with an arm at grade, or too shallow for the headroom', () => {
    const deep = [strip(6.7, 6.7), strip(5.9, 6.0)];
    const kinds = [[K_TUNNEL, K_TUNNEL], [K_CUT, K_CUT]];
    expect(roofedJunctions({ strips: deep, junctions: [junction([0, 1])], kinds }, faces(2, 0), ROOF_DEPTH)).toHaveLength(0);
    expect(roofedJunctions({ strips: [strip(5, 5), strip(5, 5)], junctions: [junction([0, 1])], kinds: [[K_CUT, K_CUT], [K_CUT, K_CUT]] }, faces(2, 2040), ROOF_DEPTH)).toHaveLength(0);
    expect(roofedJunctions({ strips: [strip(6.7, 6.7), strip(0, 0)], junctions: [junction([0, 1])], kinds: [[K_TUNNEL, K_TUNNEL], [K_GRADE, K_GRADE]] }, faces(2, 2040), ROOF_DEPTH)).toHaveLength(0);
    const shallow = [strip(6.7, 6.7), strip(3, MIN_HEADROOM_M + ROOF_COVER_M - 0.2)];
    expect(roofedJunctions({ strips: shallow, junctions: [junction([0, 1])], kinds }, faces(2, 2040), ROOF_DEPTH)).toHaveLength(0);
  });
});
