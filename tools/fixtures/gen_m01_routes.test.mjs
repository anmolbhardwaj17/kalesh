// P2-1076: the M01 route fixture (tools/fixtures/gen_m01_routes.mjs) on the composite city lane graph, and the lane
// router's maxTurnDeg (tools/fixtures/lanegraph.mjs).
import { describe, it, expect } from 'vitest';
import { build, withLaneChanges, GALI_BOX, MAIN_CLOSED } from './gen_m01_routes.mjs';
import { route } from './lanegraph.mjs';

const piece = (id, pts, next) => ({ id, cls: 'secondary', len: Math.hypot(pts[1][0] - pts[0][0], pts[1][2] - pts[0][2]), next, pts });
/** Pairs of points more than 60 m apart along a line but under 16 m apart in plan (the line passes near itself). */
function selfNear(pts) {
  const A = [0];
  for (let i = 1; i < pts.length; i++) A.push(A[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  let n = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (A[j] - A[i] > 60 && Math.hypot(pts[i][0] - pts[j][0], pts[i][2] - pts[j][2]) < 16) n++;
  return n;
}

describe('lane router turns and lane changes', () => {
  it('maxTurnDeg refuses a U-turn link', () => {
    const g = new Map([
      ['a', piece('a', [[0, 0, 0], [10, 0, 0]], ['u', 'r'])],
      ['u', piece('u', [[10, 0, 0], [0, 0, 1]], ['b'])],
      ['r', piece('r', [[10, 0, 0], [10, 0, 40]], ['b'])],
      ['b', piece('b', [[0, 0, 1], [-5, 0, 1]], [])],
    ]);
    expect(route(g, 'a', 'b')).toEqual(['a', 'u', 'b']);
    expect(route(g, 'a', 'b', { maxTurnDeg: 140 })).toEqual(['a', 'r', 'b']);
  });
  it('a lane links on to what its sibling lanes link to', () => {
    const g = new Map([
      ['s1.2:0', piece('s1.2:0', [[0, 0, 0], [50, 0, 0]], ['x'])],
      ['s1.3:0', piece('s1.3:0', [[0, 0, 3], [50, 0, 3]], ['y'])],
      ['x', piece('x', [[50, 0, 0], [80, 0, 0]], [])],
      ['y', piece('y', [[50, 0, 3], [50, 0, 40]], [])],
    ]);
    const l = withLaneChanges(g);
    expect(l.get('s1.2:0').next.sort()).toEqual(['x', 'y']);
    expect(g.get('s1.2:0').next).toEqual(['x']);
  });
});

describe('M01 route fixture', () => {
  const rec = build();
  it('the gali line runs through the gali, the main line keeps off the gali block and the slip road', () => {
    const inBox = (q) => { const x = q[0] - rec.offset[0]; const z = q[2] - rec.offset[1]; return x > GALI_BOX.x0 && x < GALI_BOX.x1 && z > GALI_BOX.z0 && z < GALI_BOX.z1; };
    expect(rec.gali.points.some(inBox)).toBe(true);
    expect(rec.main.points.some(inBox)).toBe(false);
    expect(MAIN_CLOSED.length).toBeGreaterThan(0);
    expect(rec.gali.lengthM).toBeLessThan(rec.main.lengthM);
  });
  it('no line loops back past itself (the projection of S.drive would jump)', () => {
    for (const k of ['gali', 'main', 'leg3']) expect([k, selfNear(rec[k].points)]).toEqual([k, 0]);
  });
  it('P2-1149: the Pahadi drop is in the kerb lane (the auto stops within 1.5 m of the kerb) and leg 3 ends there', () => {
    const k = rec.places.pahadi.kerbLine;
    expect(k).not.toBeNull();
    // the lane centre to the kerb face, less half an auto (0.7 m), is the gap at the kerb
    expect(k.offM - 0.7).toBeLessThan(1.5);
    expect(k.offM).toBeGreaterThan(1.0);
    const end = rec.leg3.points[rec.leg3.points.length - 1];
    expect(Math.hypot(end[0] - rec.places.pahadi.lane[0], end[2] - rec.places.pahadi.lane[2])).toBeLessThan(0.5);
  });
  it('the gali leg is under 3 km and leg 3 under 3 km (5 min legs at town speed)', () => {
    expect(rec.gali.lengthM).toBeLessThan(3000);
    expect(rec.leg3.lengthM).toBeLessThan(3000);
  });
});
