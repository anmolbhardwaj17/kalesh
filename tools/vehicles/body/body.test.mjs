// The body intake's pure parts (P2-335): the triangle cutter, the flanges and CUSTOM0, the level shares, the map checks.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { erasePieces, STRIDE } from '../build.mjs';
import { CORNER, splitPoly } from './assign.mjs';
import { CLS_DARK, finishLevel, openEdges } from './finish.mjs';
import { layerLock } from './layers.mjs';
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

  it('erases only a badge piece inside the box, not the panel under it (P2-344 round 2)', () => {
    // a 1 m panel (two triangles) and a 4 cm badge (one triangle) over its middle
    const pos = Float32Array.from([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, -0.02, -0.02, 0.003, 0.02, -0.02, 0.003, 0, 0.02, 0.003]);
    const p = { pos, idx: Uint32Array.from([0, 1, 2, 0, 2, 3, 4, 5, 6]) };
    const kept = erasePieces(p, { at: [0, 0, 0], size: [0.1, 0.1, 0.1], max_m: 0.1 });
    expect(Array.from(kept)).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it('locks a trim layer over a panel of another class, never the inner skin of a panel (P2-344 round 2)', () => {
    // three 0.2 m squares: z 0 class 1 (paint), z 0.002 class 2 (trim, another layer), z -0.002 class 1 (an inner skin)
    const pts = [];
    const tris = [];
    const square = (z, cls) => {
      const b = pts.length;
      for (const [x, y] of [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]]) pts.push([x, y, z, cls]);
      tris.push([b, b + 1, b + 2], [b, b + 2, b + 3]);
    };
    square(0, 1);
    square(0.002, 2);
    square(-0.002, 1);
    const v = [];
    for (const [x, y, z, cls] of pts) v.push(x, y, z, 0, 0, 1, 0.5, 0.5, 0.5, 0, 0, cls, 1, 0, 0);
    const m = { v: Float32Array.from(v), idx: Uint32Array.from(tris.flat()) };
    const { lock } = layerLock(m, m.idx, { reach: 0.004 });
    // the paint square's corners see the trim 2 mm out: locked; the trim sees the paint (another class): locked
    expect(Array.from(lock.slice(0, 8))).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    // the inner skin sees only paint of its own class within reach: free
    expect(Array.from(lock.slice(8, 12))).toEqual([0, 0, 0, 0]);
  });

  it('P2-455: rewind winds a triangle that a cut left against its normals to agree with them', () => {
    // two triangles of one flat square, normals +z; the second wound clockwise (a fold left by a collapse)
    const m = buffer([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0, 0.1, 0]], [[0, 1, 2], [0, 3, 2]]);
    const faces = (lv) => {
      const out = [];
      for (let t = 0; t < lv.idx.length; t += 3) {
        const [a, b, c] = [lv.verts[lv.idx[t]], lv.verts[lv.idx[t + 1]], lv.verts[lv.idx[t + 2]]];
        out.push((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      }
      return out;
    };
    const opts = { id: 1, dent: 0, hinge: null, roleOf: () => 0, noFlange: true };
    expect(faces(finishLevel(m, m.idx, opts)).filter((z) => z < 0).length).toBe(1);
    const fin = finishLevel(m, m.idx, { ...opts, rewind: true });
    expect(fin.rewound).toBe(1);
    expect(faces(fin).every((z) => z > 0)).toBe(true);
  });

  it('P2-455: corners gives a corner normal that turns away from its face the face normal, on its own vertex', () => {
    // one triangle facing +z; the third corner's normal points along -x (a hem's normal left by a cut)
    const m = buffer([[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]], [[0, 1, 2]]);
    m.v[2 * STRIDE + 3] = -1;
    m.v[2 * STRIDE + 5] = 0;
    const opts = { id: 1, dent: 0, hinge: null, roleOf: () => 0, noFlange: true };
    expect(finishLevel(m, m.idx, opts).norms[2]).toEqual([-1, 0, 0]);
    const fin = finishLevel(m, m.idx, { ...opts, corners: true });
    expect(fin.cornersFixed).toBe(1);
    const n = fin.norms[fin.idx[2]];
    expect(n[2]).toBeCloseTo(1, 6);
    // the other two corners keep their own normals and vertices
    expect(Array.from(fin.idx.slice(0, 2))).toEqual([0, 1]);
  });
});

// P2-455: the Bichhoo pack as built (public/assets/vehicles/packs/suv_bichhoo.glb): no triangle of its player or first
// traffic level faces against its own vertex normals (seen near, such a face is drawn as a back face: black specks,
// holes in the seats) and none of the player level has a corner normal turned away from its face (it shades from lit
// to black: the slivers on the door shut lines). Before the fix the pack had 1,700 of the first kind at level 0.
const PACK = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../public/assets/vehicles/packs/suv_bichhoo.glb');
describe.skipIf(!fs.existsSync(PACK))('the Bichhoo pack', () => {
  it('has no triangle wound against its normals at levels 0 and 1 and no corner normal turned away from its face at level 0', async () => {
    const doc = await new NodeIO().read(PACK);
    const bad = {};
    for (const n of doc.getRoot().listNodes()) {
      if (!/^part_.*_l[01]$/.test(n.getName())) continue;
      const pr = n.getMesh().listPrimitives()[0];
      const P = pr.getAttribute('POSITION').getArray();
      const N = pr.getAttribute('NORMAL').getArray();
      const I = pr.getIndices().getArray();
      let k = 0;
      for (let t = 0; t < I.length; t += 3) {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
        const u = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]];
        const w = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
        const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const fl = Math.hypot(...f);
        if (fl < 1e-10) continue;
        let d = 0;
        let off = false;
        for (const v of [a, b, c]) {
          const dv = (f[0] * N[v * 3] + f[1] * N[v * 3 + 1] + f[2] * N[v * 3 + 2]) / fl;
          d += dv;
          // a corner normal more than about 76 degrees off its face (finish.mjs corners gives those the face's)
          if (dv < 0.24 && n.getName().endsWith('_l0')) off = true;
        }
        if (d < -0.05 || off) k++;
      }
      if (k) bad[n.getName()] = k;
    }
    expect(bad).toEqual({});
  });
});
