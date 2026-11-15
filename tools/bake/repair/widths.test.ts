import { describe, expect, it } from 'vitest';
import type { BlockGraph, GraphEdge } from '../graph/build.ts';
import type { HeroSpec } from '../roads/hero.ts';
import type { RepairState } from './apply.ts';
import { applyWidthSurvey, surveyProblems, surveyToBlock } from './widths.ts';
import type { WidthEntry } from './widths.ts';

const edge = (id: string, name: string, x0: number, way: number, width = 1.8): GraphEdge =>
  ({
    id, name, a: 'n1', b: 'n2', pts: [{ x: x0, z: 0 }, { x: x0 + 50, z: 0 }], len: 50, oneway: false,
    pieces: [{ way: `way/${way}`, s0: 0, s1: 50, layer: 0, bridge: false, tunnel: false }],
    road: { cls: 'unclassified', link: false, carriageway: 'two_way', traffic: 'left', lanes: 2, lanesFrom: 'class', laneWidth: 3, width, widthFrom: 'lanes', footpath: { left: 0, right: 0 }, footpathFrom: 'class' },
    pairedWith: [],
  }) as unknown as GraphEdge;

const state = (edges: GraphEdge[]): RepairState => ({ graph: { edges } as unknown as BlockGraph, marks: { a: { width_from: 'buildings', width_was: 6 } }, geometryChanged: false });

const entry = (over: Partial<WidthEntry> = {}): WidthEntry => ({
  id: 'nai_sarak', name: 'Nai Sarak', width: 8, lanes: 2, points: [{ id: 'p1', lat: 28.65, lon: 77.23, width: 8 }],
  reference: { source: 'Esri World Imagery', fetched: '2026-11-15' }, ...over,
});

describe('measured road widths (P2-046)', () => {
  it('sets the measured width as a tag on every edge of the name and marks it', () => {
    const s = state([edge('a', 'Nai Sarak', 0, 1), edge('b', 'Nai Sarak', 50, 1, 6), edge('c', 'Other', 100, 2)]);
    const changes = applyWidthSurvey(s, surveyToBlock([entry()], () => ({ x: 0, z: 0 })));
    expect(changes.map((c) => c.edge)).toEqual(['a', 'b']);
    const a = s.graph.edges[0] as GraphEdge;
    expect(a.road.width).toBe(8);
    expect(a.road.widthFrom).toBe('tag');
    expect(a.road.lanesFrom).toBe('ahead');
    // the building narrowing is gone, the width it had before the survey is kept
    expect(s.marks['a']).toMatchObject({ width_from: 'survey', survey: 'nai_sarak', width_was: 6 });
    expect((s.graph.edges[2] as GraphEdge).road.width).toBe(1.8);
  });

  it('is applied once: a second run changes nothing', () => {
    const s = state([edge('a', 'Nai Sarak', 0, 1)]);
    const survey = surveyToBlock([entry()], () => ({ x: 0, z: 0 }));
    expect(applyWidthSurvey(s, survey)).toHaveLength(1);
    expect(applyWidthSurvey(s, survey)).toHaveLength(0);
    // a join renamed the edge: the piece carries the section and no mark, and is still left alone
    const a = s.graph.edges[0] as GraphEdge;
    s.graph.edges.push({ ...a, id: 'a/1', road: { ...a.road } } as GraphEdge);
    expect(applyWidthSurvey(s, survey)).toHaveLength(0);
  });

  it('holds only inside its circle when it has one, and leaves a hero road with a spec alone', () => {
    const s = state([edge('a', 'Nai Sarak', 0, 1), edge('b', 'Nai Sarak', 500, 1), edge('h', 'Nai Sarak', 20, 9)]);
    const spec = { covers: { osmWays: [9] } } as unknown as HeroSpec;
    const changes = applyWidthSurvey(s, surveyToBlock([entry({ near: { lat: 0, lon: 0, radius_m: 30 } })], () => ({ x: 10, z: 0 })), [spec]);
    expect(changes.map((c) => c.edge)).toEqual(['a']);
  });

  it('checks the file', () => {
    expect(surveyProblems([entry()])).toEqual([]);
    expect(surveyProblems([entry({ width: 1 }), entry({ lanes: 5, width: 6 })]).join(' ')).toMatch(/outside 1.8 to 30.*repeated id|repeated id.*under 1.8/);
    expect(surveyProblems([entry({ points: [] })])[0]).toMatch(/no measured point/);
  });
});
