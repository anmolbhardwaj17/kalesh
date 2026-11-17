// Built lane direction against the design (P2-218, rule 21.5; tools/bake/frame/lanesense.ts).
import { describe, expect, it } from 'vitest';
import type { DesignPiece } from './designreach.ts';
import { LaneGrid } from './edgelanes.ts';
import type { BuiltLane } from './edgelanes.ts';
import { senseCheck } from './lanesense.ts';

const lane = (id: string, from: [number, number], to: [number, number], both = false): BuiltLane => ({ id, kind: 'lane', of: id, part: 0, both, cls: 'service', widthM: 3.5, layer: 0, modes: ['car'], next: [], back: [], pts: [from[0], 0, from[1], to[0], 0, to[1]] });
// design km, y north: a piece from (0, 0) 100 m east, and one 100 m further
const piece = (id: string, x0: number, oneway: boolean, y = 0): DesignPiece => ({ id, src: 'baked pilot', status: 'open', oneway, a: 0, b: 1, km: 0.1, cls: 'service', pattern: 'gali', pts: [[x0, y], [x0 + 0.1, y]] });
const run = (lanes: BuiltLane[], pieces: DesignPiece[], pieceOf: number[]): ReturnType<typeof senseCheck> => {
  const g = new LaneGrid(lanes);
  return senseCheck(lanes, pieces, pieceOf, { x: 0, z: 0 }, (x, z, r) => g.near(x, z, r));
};

describe('built lane direction against the design', () => {
  it('a two-way piece built with one lane one way differs (the pilot before P2-218); a lane both ways is right', () => {
    const before = run([lane('s1.1', [0, 0], [100, 0])], [piece('w1.0', 0, false)], [0]);
    expect(before.differ).toBe(1);
    expect(before.list[0]).toMatchObject({ id: 'w1.0', design: 'two-way', built: 'lanes one way only' });
    const after = run([lane('s1.1', [0, 0], [100, 0], true)], [piece('w1.0', 0, false)], [0]);
    expect(after.differ).toBe(0);
    expect(after.twoWay).toBe(1);
  });

  it('a two-way piece with a lane each way is right; a one-way piece with a lane against its sense differs', () => {
    expect(run([lane('s1.1', [0, 1.75], [100, 1.75]), lane('s1.2', [100, -1.75], [0, -1.75])], [piece('w1.0', 0, false)], [0, 0]).differ).toBe(0);
    const wrong = run([lane('s1.1', [100, 0], [0, 0])], [piece('w1.0', 0, true)], [0]);
    expect(wrong.differ).toBe(1);
    expect(wrong.list[0]?.built).toBe('lanes against its sense');
    expect(run([lane('s1.1', [0, 0], [100, 0])], [piece('w1.0', 0, true)], [0]).differ).toBe(0);
    expect(run([lane('s1.1', [0, 0], [100, 0], true)], [piece('w1.0', 0, true)], [0]).list[0]?.built).toBe('a lane both ways');
  });

  it('a two-way piece built as one carriageway of a pair is listed apart: the other carriageway runs the other way', () => {
    // two carriageways 10 m apart (design y north, world z south)
    const r = run([lane('s1.1', [0, 0], [100, 0]), lane('s2.1', [100, -10], [0, -10])], [piece('w1.0', 0, false), piece('w2.0', 0, false, 0.01)], [0, 1]);
    expect(r.differ).toBe(0);
    expect(r.carriagewayOfAPair).toBe(2);
  });

  it('a few metres of a lane piece mapped across a piece end are slack; a shut piece is not compared', () => {
    expect(run([lane('s1.1', [0, 0], [100, 0]), lane('s1.2', [8, 0], [0, 0])], [piece('w1.0', 0, true)], [0, 0]).differ).toBe(0);
    const shut = { ...piece('w1.0', 0, false), status: 'backdrop' };
    expect(run([lane('s1.1', [0, 0], [100, 0])], [shut], [0]).pieces).toBe(0);
  });
});
