// The body intake's pure parts (P2-335): the triangle cutter, the flanges and CUSTOM0, the level shares, the map checks.
import { describe, expect, it } from 'vitest';
import { STRIDE } from '../build.mjs';
import { CORNER, splitPoly } from './assign.mjs';
import { CLS_DARK, finishLevel, openEdges } from './finish.mjs';
import { share } from './lods.mjs';
import { planesOf, validate } from './map.mjs';
import { hingeOf } from './measure.mjs';

const corner = (x, y, z) => [x, y, z, 0, 0, 1, 0.5, 0.5, 0.5, 0, 0, 0].slice(0, CORNER);
const area = (poly) => {
  let a = 0;
  for (let i = 1; i + 1 < poly.length; i++) {
    const [p, q, r] = [poly[0], poly[i], poly[i + 1]];
    a += 0.5 * Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]));
  }
  return a;
};

/** A buffer of the build layout (STRIDE floats a vertex) from points and triangles. */
function buffer(points, tris, cls = 0) {
  const v = [];
  for (const p of points) v.push(p[0], p[1], p[2], 0, 0, 1, 0.5, 0.5, 0.5, 0, 0, cls, 1, 0, 0);
  return { v: Float32Array.from(v), idx: Uint32Array.from(tris.flat()) };
}

describe('body intake', () => {
  it('cuts a triangle on a region border and leaves the gap open', () => {
    const tri = [corner(0, 0, 0), corner(1, 0, 0), corner(0, 1, 0)];
    const planes = planesOf({ box: [[-1, -1, -1], [0.5, 1, 1]] });
    const [inP, outs] = splitPoly(tri, planes, 0.002);
    // inside: x <= 0.498; outside: x >= 0.502; the 4 mm strip between is gone
    expect(inP.every((c) => c[0] <= 0.498 + 1e-9)).toBe(true);
    for (const o of outs) expect(o.every((c) => c[0] >= 0.502 - 1e-9)).toBe(true);
    const total = area(inP) + outs.reduce((s, o) => s + area(o), 0);
    expect(total).toBeGreaterThan(0.5 - 0.004);
    expect(total).toBeLessThan(0.5);
  });

  it('flanges every open edge dark and 6 mm deep, and writes CUSTOM0', () => {
    // a 10 cm square of two triangles: 4 open edges
    const m = buffer([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0, 0.1, 0]], [[0, 1, 2], [0, 2, 3]]);
    expect(openEdges([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0, 0.1, 0]], [0, 1, 2, 0, 2, 3]).length).toBe(4);
    const lv = finishLevel(m, m.idx, { id: 7, dent: 0.5, hinge: { pivot: [0, 0, 0], axis: [0, 1, 0] }, flange_m: 0.006 });
    expect(lv.border).toBe(4);
    expect(lv.flangeTris).toBe(4);
    expect(lv.idx.length / 3).toBe(6);
    // every edge used once is dark at both ends (body_pack.gd loose_edges counts none)
    const key = (p) => p.map((x) => Math.round(x * 1e4)).join(',');
    const count = new Map();
    for (let t = 0; t < lv.idx.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = lv.idx[t + e];
      const b = lv.idx[t + ((e + 1) % 3)];
      const k = [key(lv.verts[a]), key(lv.verts[b])].sort().join('|');
      count.set(k, [(count.get(k)?.[0] || 0) + 1, a, b]);
    }
    let loose = 0;
    for (const [n, a, b] of count.values()) if (n === 1 && !(lv.uv2s[a][0] === CLS_DARK && lv.uv2s[b][0] === CLS_DARK)) loose++;
    expect(loose).toBe(0);
    // the flange's deep row sits 6 mm behind the face (normal +Z)
    const deep = lv.verts.filter((p) => Math.abs(p[2] + 0.006) < 1e-6);
    expect(deep.length).toBe(4); // every border vertex has its deep twin (used by the next edge's triangle)
    // CUSTOM0: the part id everywhere, 1 on the border, no dent at the hinge (x = 0)
    for (let j = 0; j < lv.verts.length; j++) {
      expect(lv.custom[j * 4]).toBe(7);
      expect(lv.custom[j * 4 + 2]).toBe(255);
      if (Math.hypot(lv.verts[j][0], lv.verts[j][2]) < 0.03) expect(lv.custom[j * 4 + 1]).toBe(0);
    }
  });

  it('shares a level budget by weight, capped by what each part has', () => {
    const s = share(['a', 'b', 'c'], { a: 1, b: 1, c: 2 }, { a: 100, b: 10000, c: 10000 }, 1000);
    expect(s.a).toBe(100);
    expect(s.b + s.c).toBeLessThanOrEqual(900);
    expect(s.c).toBeGreaterThan(s.b);
  });

  it('hinges a door on its front edge at its outermost point, a tailgate on its top', () => {
    const door = [[0.9, 0.4, -1.0], [0.95, 1.2, -1.0], [0.85, 0.4, 0.0], [0.8, 1.2, 0.0]];
    const h = hingeOf(door, { edge: 'front', door: true });
    expect(h.pivot[0]).toBe(0.95);
    expect(h.pivot[2]).toBe(-1.0);
    expect(h.axis).toEqual([0, 1, 0]);
    const gate = [[-0.6, 0.6, 2.2], [0.6, 0.6, 2.2], [-0.6, 1.7, 1.9], [0.6, 1.7, 1.9]];
    const g = hingeOf(gate, { edge: 'top' });
    expect(g.pivot[1]).toBeCloseTo(1.69, 6);
    expect(g.axis).toEqual([-1, 0, 0]);
  });

  it('refuses a map with named reasons', () => {
    expect(() => validate({ source: { file: 'x.glb' }, rules: [] })).toThrow(/map_source:length_m.*map_rules:none/);
    expect(() => validate({ source: { file: 'x.glb', length_m: 4 }, rules: [{ part: 'Bad Id' }] })).toThrow(/map_rule:0:part/);
    const ok = validate({ source: { file: 'x.glb', length_m: 4 }, rules: [{ part: 'roof' }] });
    expect(ok.gap_m).toBe(0.004);
    expect(ok.flange_m).toBe(0.006);
  });

  it('keeps STRIDE the build layout', () => {
    expect(STRIDE).toBe(15);
  });
});
