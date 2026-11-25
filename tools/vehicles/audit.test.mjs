// The body audit's geometry numbers (P2-331, tools/vehicles/audit_metrics.mjs and audit.mjs): outline overlap, face
// angles with feature strips left out, slivers, and the pass and fail lines of a report.
import { describe, it, expect } from 'vitest';
import { viewBox, project, silhouette, polygonMask, overlap, faceAngles, slivers } from './audit_metrics.mjs';
import { audit, referencePolys, tracePolys, TARGETS, BODY_OVERLAP } from './audit.mjs';

// a 1 m square in the side view (z, y), two triangles, at x = 0
const square = { verts: [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0], idx: [0, 1, 2, 0, 2, 3], strip: [0, 0] };

describe('outline overlap', () => {
  it('a mesh against its own outline is 1', () => {
    const poly = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const box = viewBox([poly, project(square, 'side')]);
    expect(overlap(silhouette(square, 'side', box), polygonMask([poly], box))).toBeGreaterThan(0.99);
  });
  it('half the outline is about one half', () => {
    const poly = [[0, 0], [0.5, 0], [0.5, 1], [0, 1]];
    const box = viewBox([[[0, 0], [1, 1]]]);
    const o = overlap(silhouette(square, 'side', box), polygonMask([poly], box));
    expect(o).toBeGreaterThan(0.47);
    expect(o).toBeLessThan(0.53);
  });
});

describe('face angles and slivers', () => {
  // two faces folded 90 degrees along the z axis, and a third the strip
  const fold = { verts: [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0], idx: [0, 1, 2, 0, 3, 1], strip: [0, 0] };
  it('measures the fold between neighbours', () => {
    expect(faceAngles(fold).maxDeg).toBeCloseTo(90, 1);
  });
  it('leaves feature strip faces out', () => {
    expect(faceAngles({ ...fold, strip: [1, 0] }).maxDeg).toBe(0);
  });
  it('finds short edges and thin triangles', () => {
    const thin = { verts: [0, 0, 0, 0, 0, 1, 0, 0.01, 0.5], idx: [0, 1, 2], strip: [0] };
    const s = slivers(thin);
    expect(s.thin).toBe(1);
    const short = { verts: [0, 0, 0, 0, 0, 0.003, 0, 0.003, 0], idx: [0, 1, 2], strip: [0] };
    expect(slivers(short).short).toBe(1);
    expect(slivers(square).short + slivers(square).thin).toBe(0);
  });
});

describe('audit report', () => {
  const ref = { side: [[0, 0], [1, 0], [1, 1], [0, 1]], top: [[0, 0.5], [1, 0.5]], front: [[[0.5, 0], [0.5, 1], [0, 1]], [[0.5, 0], [0.5, 1], [0, 1]]] };
  it('builds the front reference from the end sections and the strips between sections', () => {
    const polys = referencePolys(ref, 'front');
    // two end faces (each half and its mirror) and one strip quad per section segment, mirrored
    expect(polys.length).toBe(4 + 2 * 2);
  });
  it('fails a level out of its triangle range and passes the numbers it meets', () => {
    const lvl = (name, tris) => ({ name, tris, stations: 2, points: 2, ms: 1, faults: 0, faultSample: [], ...square });
    const dump = { buildMs: 10, cachedCallMs: 0, cachedSame: true, reference: ref, levels: [lvl('player', 2), lvl('traffic', 4500), lvl('l1', 1500), lvl('l2', 500)] };
    const r = audit(dump);
    expect(r.ok).toBe(false);
    expect(r.fails.some((f) => f.startsWith('player 2 triangles'))).toBe(true);
    expect(TARGETS.faceDeg.player).toBe(12);
  });
  it('measures a traced body against its traced outlines too, on the section 8 numbers (P2-339)', () => {
    const lvl = (name, tris) => ({ name, tris, stations: 2, points: 2, ms: 1, faults: 0, faultSample: [], ...square });
    const dump = { buildMs: 10, cachedCallMs: 0, cachedSame: true, reference: ref, levels: [lvl('player', 15000), lvl('traffic', 4500), lvl('l1', 1500), lvl('l2', 500)] };
    // the square itself in side view, then a trace of half of it (the square has no width, so only the side view counts)
    const trace = { side: [[0, 0], [1, 0], [1, 1], [0, 1]], front: [[0, 0], [0, 1]], top: [[0, 0.5], [1, 0.5]] };
    expect(tracePolys(trace, 'top')[0].length).toBe(4);
    const r = audit(dump, { overlap: BODY_OVERLAP, trace });
    expect(r.outline.side.trace).toBeGreaterThan(0.99);
    expect(r.targets).toEqual(BODY_OVERLAP);
    expect(r.fails.some((f) => f.startsWith('side outline overlap against the trace'))).toBe(false);
    const half = audit(dump, { overlap: BODY_OVERLAP, trace: { ...trace, side: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]] } });
    expect(half.outline.side.trace).toBeLessThan(0.55);
    expect(half.fails.some((f) => f.startsWith('side outline overlap against the trace'))).toBe(true);
  });
});
