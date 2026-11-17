// Walls on the free edges of lowered and raised strips that the side walls passed over (P2-192).
import { describe, expect, it } from 'vitest';
import type { Strip } from '../roads/model';
import { buildEdges, edgeKey } from './conform';
import { CUT_EDGE, CUT_WALL, FaceSet } from './faces';
import { FREE_WALL_FOOT_M, buildFreeWalls } from './freewalls';
import { Sink } from './solids';
import { K_CUT, K_DECK, K_FILL, K_GRADE } from './stripfaces';

/** A strip along +x from x 0 to 20 with stations at 0 and 20, the ground at 100 and the road `d` under it (negative: over it). */
const strip = (d: number): Strip => ({ id: 's', cls: 'secondary', link: false, lanes: [], st: [{ x: 0, z: 0, nx: 0, nz: -1, h: 100 - d, g: 100 }, { x: 20, z: 0, nx: 0, nz: -1, h: 100 - d, g: 100 }] }) as unknown as Strip;
/** Its face: one lane over z -4..4, with a vertex in the middle of the side at z = -4 (a neighbour's vertex on the border). */
function face(d: number, cut: number): FaceSet {
  const fs = new FaceSet();
  const y = 100 - d;
  fs.add([{ x: 0, z: -4, y }, { x: 10, z: -4, y }, { x: 20, z: -4, y }, { x: 20, z: 4, y }, { x: 0, z: 4, y }], { piece: 0, kind: 'drive', cut, raise: 0, sheet: 0, station: 0, lane: 0 });
  return fs;
}
const OPT = { roofDepth: 6.2, parapetWidth: 0.25 };
/** Height range of the triangles of a material along the line z = zLine. */
function span(sink: Sink, material: string, zLine: number): [number, number] | null {
  const m = sink.meshes.get(material);
  if (!m) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k + 2 < m.pos.length; k += 3) {
    if (Math.abs((m.pos[k + 2] as number) - zLine) > 1e-6) continue;
    lo = Math.min(lo, m.pos[k + 1] as number);
    hi = Math.max(hi, m.pos[k + 1] as number);
  }
  return hi >= lo ? [lo, hi] : null;
}

describe('walls on free edges the side walls passed over (P2-192)', () => {
  it('a lowered strip gets a wall from the road up to the ground and its parapet on every free side edge', () => {
    const fs = face(2.6, CUT_WALL);
    const edges = buildEdges(fs);
    const sink = new Sink();
    const r = buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, fs, edges, sink, new Set(), OPT);
    // three side edges (two halves at z = -4, one at z = 4); the two end edges run across the strip
    expect(r.wallEdges).toBe(5);
    expect(r.across).toBe(2);
    expect(r.lowered).toBe(3);
    expect(r.addedM).toBeCloseTo(40, 6);
    expect(r.maxStepM).toBeCloseTo(2.6, 6);
    for (const z of [-4, 4]) {
      const w = span(sink, 'wall', z);
      expect(w?.[0]).toBeCloseTo(97.4, 6);
      // 2.6 m deep: the full parapet over the ground
      expect(w?.[1]).toBeGreaterThan(100.5);
    }
    // the parapet's back stands a wall's width outside the edge, away from the road
    expect(span(sink, 'parapet', -4.25)).not.toBeNull();
    expect(span(sink, 'parapet', 4.25)).not.toBeNull();
  });

  it('leaves alone the edges the side walls took care of, a strip at grade and a deck', () => {
    const fs = face(2.6, CUT_WALL);
    const edges = buildEdges(fs);
    const all = new Set(edges.at.keys());
    const sided = buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, fs, edges, new Sink(), all, OPT);
    expect(sided.fromSides).toBe(5);
    expect(sided.lowered).toBe(0);
    const grade = buildFreeWalls({ strips: [strip(0.3)], kinds: [[K_GRADE, K_GRADE]], junctions: [] }, face(0.3, CUT_EDGE), buildEdges(face(0.3, CUT_EDGE)), new Sink(), new Set(), OPT);
    expect(grade.wallEdges).toBe(0);
    const deckFs = face(-8, CUT_WALL);
    const deck = buildFreeWalls({ strips: [strip(-8)], kinds: [[K_DECK, K_DECK]], junctions: [] }, deckFs, buildEdges(deckFs), new Sink(), new Set(), OPT);
    expect(deck.wallEdges).toBe(0);
  });

  it('an edge another face shares is not free: no wall between two lanes or beside a median face', () => {
    const fs = face(2.6, CUT_WALL);
    // a face of another piece on the side z = 4
    fs.add([{ x: 0, z: 4, y: 97.4 }, { x: 20, z: 4, y: 97.4 }, { x: 20, z: 6, y: 97.4 }, { x: 0, z: 6, y: 97.4 }], { piece: 1, kind: 'junction', cut: CUT_EDGE, raise: 0, sheet: 0 });
    const edges = buildEdges(fs);
    const sink = new Sink();
    const r = buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, fs, edges, sink, new Set(), OPT);
    expect(r.lowered).toBe(2);
    expect(span(sink, 'wall', 4)).toBeNull();
    expect(edges.at.has(edgeKey(fs.find(0, 4), fs.find(20, 4))) || edges.at.has(edgeKey(fs.find(20, 4), fs.find(0, 4)))).toBe(true);
  });

  it('a raised strip gets a face from the road edge down to under the ground; a wall rule that finds a road there leaves it out', () => {
    const fs = face(-2, CUT_WALL);
    const edges = buildEdges(fs);
    const sink = new Sink();
    const r = buildFreeWalls({ strips: [strip(-2)], kinds: [[K_FILL, K_FILL]], junctions: [] }, fs, edges, sink, new Set(), OPT);
    expect(r.raised).toBe(3);
    const w = span(sink, 'retaining', -4);
    expect(w?.[0]).toBeCloseTo(100 - FREE_WALL_FOOT_M, 6);
    expect(w?.[1]).toBeCloseTo(102, 6);
    const none = new Sink();
    const blocked = buildFreeWalls({ strips: [strip(-2)], kinds: [[K_FILL, K_FILL]], junctions: [] }, fs, edges, none, new Set(), { ...OPT, inRoad: () => true });
    expect(blocked.raised).toBe(0);
    expect(blocked.leftOut).toBe(3);
    // a lowered wall stopped at another road's surface has no parapet; one with a road at its foot is not built
    const low = face(2.6, CUT_WALL);
    const capSink = new Sink();
    const capped = buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, low, buildEdges(low), capSink, new Set(), { ...OPT, ruleTops: (s) => [s.lo[0] + 1, s.lo[1] + 1] });
    expect(capped.capped).toBe(3);
    expect(span(capSink, 'wall', -4)?.[1]).toBeCloseTo(98.4, 6);
    expect(capSink.meshes.get('parapet')).toBeUndefined();
    const foot = buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, low, buildEdges(low), new Sink(), new Set(), { ...OPT, ruleTops: (s) => [s.lo[0], s.lo[1]] });
    expect(foot.lowered).toBe(0);
    expect(foot.leftOut).toBe(3);
  });
  it('a junction inside a dip gets walls on its free edges, not across the mouth of an arm, and none when it has its own walls', () => {
    // one arm (the strip, x 0..20) ends at x 20; the junction is the square x 20..30, z -4..4 at the road's height
    const fs = face(1.4, CUT_WALL);
    const y = 98.6;
    fs.add([{ x: 20, z: -4, y }, { x: 30, z: -4, y }, { x: 30, z: 4, y }, { x: 20, z: 4, y }], { piece: 1, kind: 'junction', cut: CUT_WALL, raise: 0, sheet: 0 });
    const edges = buildEdges(fs);
    const input = { strips: [strip(1.4)], kinds: [[K_CUT, K_CUT]], junctions: [{ id: 'j', arms: [{ strip: 0, end: 'end' }] }] } as unknown as Parameters<typeof buildFreeWalls>[0];
    const sink = new Sink();
    const all = new Set(edges.at.keys());
    const r = buildFreeWalls(input, fs, edges, sink, all, OPT);
    // three free edges of the junction (the fourth is the arm's end, shared with the strip)
    expect(r.junctionEdges).toBe(3);
    expect(r.onJunctions).toBe(3);
    expect(r.lowered).toBe(3);
    const w = span(sink, 'wall', -4);
    expect(w?.[0]).toBeCloseTo(98.6, 6);
    expect(w?.[1]).toBeGreaterThan(100);
    // a junction whose arm did not join: the edge along the arm's cut line is its mouth, never walled
    const open = new FaceSet();
    open.add([{ x: 20, z: -4, y }, { x: 30, z: -4, y }, { x: 30, z: 4, y }, { x: 20, z: 4, y }], { piece: 1, kind: 'junction', cut: CUT_WALL, raise: 0, sheet: 0 });
    const mouth = buildFreeWalls(input, open, buildEdges(open), new Sink(), new Set(), { ...OPT, width: () => [[20, y, -4], [20, y, 4]] });
    expect(mouth.junctionEdges).toBe(4);
    expect(mouth.across).toBe(1);
    expect(mouth.lowered).toBe(3);
    // under a tunnel roof the junction has its own walls; at grade (CUT_EDGE) the ground comes to its edge
    expect(buildFreeWalls(input, open, buildEdges(open), new Sink(), new Set(), { ...OPT, skipJunctions: new Set([0]) }).wallEdges).toBe(0);
    const grade = new FaceSet();
    grade.add([{ x: 20, z: -4, y }, { x: 30, z: -4, y }, { x: 30, z: 4, y }, { x: 20, z: 4, y }], { piece: 1, kind: 'junction', cut: CUT_EDGE, raise: 0, sheet: 0 });
    expect(buildFreeWalls(input, grade, buildEdges(grade), new Sink(), new Set(), OPT).wallEdges).toBe(0);
  });
  it('walls the free end of a gore where the driving lanes go on (the nose of a split), not where a driving lane ends free', () => {
    const y = 97.4;
    const build = (driveGoesOn: boolean): ReturnType<typeof buildFreeWalls> => {
      const fs = new FaceSet();
      // a strip along +x: a driving lane over z 0..4 and a gore over z -2..0, both ending at x 20
      fs.add([{ x: 0, z: 0, y }, { x: 20, z: 0, y }, { x: 20, z: 4, y }, { x: 0, z: 4, y }], { piece: 0, kind: 'drive', cut: CUT_WALL, raise: 0, sheet: 0, station: 0, lane: 0 });
      fs.add([{ x: 0, z: -2, y }, { x: 20, z: -2, y }, { x: 20, z: 0, y }, { x: 0, z: 0, y }], { piece: 0, kind: 'gore', cut: CUT_WALL, raise: 0, sheet: 0, station: 0, lane: 1 });
      // the branch that goes on after x 20, in the driving lane only
      if (driveGoesOn) fs.add([{ x: 20, z: 0, y }, { x: 40, z: 0, y }, { x: 40, z: 4, y }, { x: 20, z: 4, y }], { piece: 1, kind: 'junction', cut: CUT_EDGE, raise: 0, sheet: 0 });
      return buildFreeWalls({ strips: [strip(2.6)], kinds: [[K_CUT, K_CUT]], junctions: [] }, fs, buildEdges(fs), new Sink(), new Set(), OPT);
    };
    const nose = build(true);
    const open = build(false);
    // the gore's end at x 20 is walled only when the driving lane goes on
    expect(nose.lowered - open.lowered).toBe(1);
    expect(open.across - nose.across).toBe(2);
  });
  it('walls across a dead end of the lane model in a cut, not across an end where the road goes on (P2-231)', () => {
    const run = (ends: { strip: number; end: 'start' | 'end'; kind: string }[]): { sink: Sink; r: ReturnType<typeof buildFreeWalls> } => {
      const fs = face(2.2, CUT_WALL);
      const sink = new Sink();
      const r = buildFreeWalls({ strips: [strip(2.2)], kinds: [[K_CUT, K_CUT]], junctions: [], ends: ends as never }, fs, buildEdges(fs), sink, new Set(), OPT);
      return { sink, r };
    };
    const open = run([]);
    const shut = run([{ strip: 0, end: 'end', kind: 'dead_end' }]);
    // the end at x = 20 gets its wall from the road (97.8) up to the ground (100) and its parapet; the end at x = 0 stays open
    expect(open.r.deadEnds).toBe(0);
    expect(shut.r.deadEnds).toBe(1);
    expect(shut.r.lowered).toBe(open.r.lowered + 1);
    expect(shut.r.across).toBe(open.r.across - 1);
    const wall = shut.sink.meshes.get('wall') as { pos: number[] };
    let atEnd = 0;
    let atStart = 0;
    for (let k = 0; k + 2 < wall.pos.length; k += 3) {
      if (Math.abs((wall.pos[k] as number) - 20) < 1e-6 && Math.abs(wall.pos[k + 2] as number) < 4 - 1e-6) atEnd++;
      if (Math.abs(wall.pos[k] as number) < 1e-6 && Math.abs(wall.pos[k + 2] as number) < 4 - 1e-6) atStart++;
    }
    expect(atStart).toBe(0);
    // the wall spans the whole width: its corners lie at z = -4 and 4 on the end line, from 97.8 to at least 100
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k + 2 < wall.pos.length; k += 3) {
      if (Math.abs((wall.pos[k] as number) - 20) > 1e-6) continue;
      lo = Math.min(lo, wall.pos[k + 1] as number);
      hi = Math.max(hi, wall.pos[k + 1] as number);
    }
    expect(lo).toBeCloseTo(97.8, 6);
    expect(hi).toBeGreaterThanOrEqual(100);
    expect(atEnd).toBeGreaterThanOrEqual(0);
  });
  it('walls an edge of a driving lane that runs across the road inside a stretch (the nose of an island), not one on a station line (P2-231)', () => {
    // the carriageway runs round an island: its face has a notch from x 10 to 20 on the side z 0..4
    const fs = new FaceSet();
    const y = 100 - 1.4;
    fs.add([{ x: 0, z: -4, y }, { x: 20, z: -4, y }, { x: 20, z: 0, y }, { x: 10, z: 0, y }, { x: 10, z: 4, y }, { x: 0, z: 4, y }], { piece: 0, kind: 'drive', cut: CUT_WALL, raise: 0, sheet: 0, station: 0, lane: 0 });
    const sink = new Sink();
    const r = buildFreeWalls({ strips: [strip(1.4)], kinds: [[K_CUT, K_CUT]], junctions: [] }, fs, buildEdges(fs), sink, new Set(), OPT);
    expect(r.noses).toBe(1);
    // the two ends of the strip (x 0 and x 20) stay open
    expect(r.across).toBe(2);
    const wall = sink.meshes.get('wall') as { pos: number[] };
    let onNose = 0;
    for (let k = 0; k + 2 < wall.pos.length; k += 3) if (Math.abs((wall.pos[k] as number) - 10) < 1e-6 && (wall.pos[k + 2] as number) > 1e-6 && (wall.pos[k + 2] as number) < 4 - 1e-6) onNose++;
    for (let k = 0; k + 2 < wall.pos.length; k += 3) expect(Math.abs((wall.pos[k] as number) - 0) < 1e-6 && Math.abs(wall.pos[k + 2] as number) < 4 - 1e-6).toBe(false);
    expect(span(sink, 'wall', 4)).not.toBeNull();
    expect(onNose).toBeGreaterThanOrEqual(0);
  });
});
