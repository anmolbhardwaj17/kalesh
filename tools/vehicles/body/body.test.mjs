// The body intake's pure parts (P2-335): the triangle cutter, the flanges and CUSTOM0, the level shares, the map checks.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import { erasePieces, STRIDE, stripHidden } from '../build.mjs';
import { CORNER, splitPoly } from './assign.mjs';
import { CLS_DARK, finishLevel, openEdges } from './finish.mjs';
import { layerLock } from './layers.mjs';
import { share } from './lods.mjs';
import { buildGrid, faceNormal, firstHit } from './rays.mjs';
import { keepSides } from './sides.mjs';
import { weldCopies } from './weld.mjs';
import { centreOffset, holesOf, loadLevel, shadeView, specksOf, VIEWS } from './shade.mjs';
import { planesOf, validate } from './map.mjs';
import { hingeOf, slideOf } from './measure.mjs';
import { emitterOf, lampRoles } from './lamps.mjs';
import { driverMark, recolour } from './intake.mjs';
import { fitWheels, nearWheel, rimPieces } from './wheel.mjs';
import * as THREE from 'three';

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

  it('welds the copies of a point that agree after the surface normals, and keeps a hard edge split (P2-460)', () => {
    // two triangles of one flat square with their own copies of the shared edge (a file's seam), and a third triangle
    // folded 90 degrees along x = 0.1 with its own normal: the seam welds, the fold keeps its copies
    const m = buffer([[0, 0, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0, 0, 0], [0.1, 0.1, 0], [0, 0.1, 0], [0.1, 0, 0], [0.1, 0.1, 0], [0.1, 0.05, -0.1]], [[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
    for (const j of [6, 7, 8]) m.v.set([1, 0, 0], j * STRIDE + 3);
    const r = weldCopies(m);
    expect(r).toEqual({ before: 9, after: 7 });
    expect(m.idx.length).toBe(9);
    // the square's two triangles share their diagonal again
    expect(m.idx[0]).toBe(m.idx[3]);
    expect(m.idx[2]).toBe(m.idx[4]);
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

  it('puts a sliding door on a track from its front bottom edge, out to its own side (P2-451)', () => {
    const door = [[-0.66, 0.4, -0.13], [-0.69, 0.42, -0.13], [-0.68, 1.7, -0.1], [-0.67, 0.4, 0.86], [-0.66, 1.7, 0.86]];
    const s = slideOf(door, { kind: 'slide', dir: [0, 0, 2], out_m: 0.055, travel_m: 0.76 });
    expect(s.kind).toBe('slide');
    expect(s.pivot).toEqual([-0.69, 0.4, -0.13]);
    expect(s.axis).toEqual([0, 0, 1]);
    expect(s.side).toBe(-1);
    expect(s.out_m).toBe(0.055);
    expect(s.travel_m).toBe(0.76);
    expect(slideOf(door.map(([x, y, z]) => [-x, y, z]), { kind: 'slide' }).side).toBe(1);
  });

  it('fits a file\'s wheels to the sheet: scaled about their ground contact, moved out to the track (P2-451)', () => {
    // two wheels in one node (a rear pair) and one alone: a ring of points round each centre, radius 0.277
    const ring = (cx, cz) => {
      const out = [];
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; out.push(cx, 0.277 + 0.277 * Math.cos(a), cz + 0.277 * Math.sin(a)); }
      return out;
    };
    const part = (label, pos) => {
      const box = new THREE.Box3();
      for (let i = 0; i < pos.length; i += 3) box.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
      return { label, pos: Float32Array.from(pos), box };
    };
    const parts = [part('REAR_TYRE', [...ring(-0.6125, 1.2), ...ring(0.6125, 1.2)]), part('FL_TYRE', ring(-0.6125, -1.2)), part('BODY', [0, 1, 0])];
    const r = fitWheels(parts, /TYRE/, { track_m: 1.28, radius_m: 0.292 });
    expect(r.k).toBeCloseTo(0.292 / 0.277, 3);
    const rear = parts[0].pos;
    const ys = [];
    for (let i = 0; i < rear.length; i += 3) ys.push(rear[i + 1]);
    expect(Math.min(...ys)).toBeCloseTo(0, 5);
    expect(Math.max(...ys)).toBeCloseTo(0.584, 4);
    expect(parts[0].box.min.x).toBeCloseTo(-0.64, 4);
    expect(parts[0].box.max.x).toBeCloseTo(0.64, 4);
    expect((parts[1].box.min.z + parts[1].box.max.z) / 2).toBeCloseTo(-1.2, 4);
    expect(Array.from(parts[2].pos)).toEqual([0, 1, 0]);
  });

  it('scales a file\'s tread across to the sheet\'s width (P2-452)', () => {
    // a tyre 0.16 m wide: two rings 0.16 apart round x -0.75
    const pos = [];
    for (const dx of [-0.08, 0.08]) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; pos.push(-0.75 + dx, 0.3 + 0.3 * Math.cos(a), -1.3 + 0.3 * Math.sin(a)); }
    const box = new THREE.Box3();
    for (let i = 0; i < pos.length; i += 3) box.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
    const parts = [{ label: 'FL_TYRE', pos: Float32Array.from(pos), box }];
    const r = fitWheels(parts, /TYRE/, { width_m: 0.185 });
    expect(r.k).toBe(1);
    expect(r.kx).toBeCloseTo(0.185 / 0.16, 3);
    expect(parts[0].box.max.x - parts[0].box.min.x).toBeCloseTo(0.185, 4);
    expect((parts[0].box.max.x + parts[0].box.min.x) / 2).toBeCloseTo(-0.75, 4);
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

// P2-455 round 2: the sheet keeper. A curved sheet of two painted faces 1 mm apart (the skin facing up, out of the
// car, and its inner face facing down, into it), as a door's skin and the inner face of its hem, over a floor (the
// rest of the car: the inner face does not see out). The cut keeps only the skin's two end columns (a chord 3 mm under
// the skin's crown) and all of the inner face: looking down at the crown, the first face met is the inner face's back
// (what vehicle_p draws near black: the shut-line slivers). keepSides moves the inner face along its normals (down,
// into the car) by `push`; the skin, which sees out, never moves.
describe('the lamps of an imported file (P2-341)', () => {
  const tri = (role, x = 0) => [0, 1, 2].flatMap((k) => { const c = corner(x + k * 0.01, k * 0.01, 0); c[CORNER - 1] = role; return c; });
  it('keeps a role on the lamp parts only (an indicator anywhere), keeps the cut flag, and lights a lens with its lamp', () => {
    const buckets = new Map([
      ['lamp_tail_l', { corners: [...tri(3), ...tri(3), ...tri(7)] }],
      ['lens_tail_l', { corners: tri(0) }],
      ['interior', { corners: [...tri(3), ...tri(64 + 6)] }],
      ['mirror_l', { corners: [...tri(1), ...tri(5)] }],
    ]);
    const map = { parts: { lens_tail_l: { mount: { kind: 'in', parent: 'lamp_tail_l' } } } };
    const r = lampRoles([...buckets.keys()], buckets, map);
    const roles = (pid) => { const c = buckets.get(pid).corners; const out = []; for (let k = 0; k < c.length; k += CORNER) out.push(c[k + CORNER - 1]); return out; };
    expect(roles('interior')).toEqual([0, 0, 0, 64, 64, 64]);
    expect(roles('mirror_l')).toEqual([0, 0, 0, 5, 5, 5]);
    expect(roles('lens_tail_l')).toEqual([3, 3, 3]);
    expect(roles('lamp_tail_l').filter((x) => x === 7)).toHaveLength(3);
    expect(r.lens).toEqual({ lens_tail_l: 3 });
    expect(r.cleared).toBe(9);
    // role_clear: a tail lamp's corners under a height lose the tail role (a bumper reflector)
    const low = new Map([['lamp_tail_l', { corners: [...tri(3), ...tri(4)] }]]);
    for (let k = 0; k < low.get('lamp_tail_l').corners.length; k += CORNER) low.get('lamp_tail_l').corners[k + 1] = 0.5;
    lampRoles(['lamp_tail_l'], low, { parts: {}, role_clear: [{ parts: '^lamp_tail_', below_y: 0.7, roles: [3] }] });
    const lc = low.get('lamp_tail_l').corners;
    expect([0, 2, 3, 5].map((i) => lc[i * CORNER + CORNER - 1])).toEqual([0, 0, 4, 4]);
    // P2-451: `set` gives the role another one, before a lens takes its lamp's top role (the Eeco's rear cluster carries
    // the head lamps' label: role 1 becomes the tail's 3, its middle cell the indicator's 5)
    const rear = new Map([['lamp_tail_l', { corners: [...tri(1), ...tri(1), ...tri(1)] }], ['lens_tail_l', { corners: tri(0) }]]);
    const rc = rear.get('lamp_tail_l').corners;
    for (let k = 0; k < rc.length; k += CORNER) rc[k + 1] = k < 3 * CORNER ? 0.88 : 0.97;
    const rr = lampRoles(['lamp_tail_l', 'lens_tail_l'], rear, { parts: { lens_tail_l: { mount: { kind: 'in', parent: 'lamp_tail_l' } } },
      role_clear: [{ parts: '^lamp_tail', below_y: 9, roles: [1], set: 3 }, { parts: '^lamp_tail', below_y: 0.93, roles: [3], set: 5 }] });
    expect([0, 3, 6].map((i) => rc[i * CORNER + CORNER - 1])).toEqual([5, 3, 3]);
    expect(rr.lens).toEqual({ lens_tail_l: 3 });
  });
  it('puts a head lamp mount at the centre of its light pieces, at their front', () => {
    const l0 = { verts: [[0, 1, -1], [0.2, 1.2, -1.1], [5, 5, -3]], cols: [[1, 1, 1], [0.9, 0.9, 0.9], [0.02, 0.02, 0.02]], custom: new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]) };
    expect(emitterOf(l0, 1, true)).toBeNull();
    const many = { verts: [], cols: [], custom: [] };
    for (let k = 0; k < 10; k++) { many.verts.push(k < 8 ? [0.1, 1, -1 - k * 0.001] : [9, 9, -9]); many.cols.push(k < 8 ? [1, 1, 1] : [0, 0, 0]); many.custom.push(0, 0, 0, 1); }
    expect(emitterOf(many, 1, true)).toEqual([0.1, 1, -1.007]);
  });
});

describe('the sheet keeper (P2-455 round 2)', () => {
  const K = 0.3;
  const COLS = 11;
  const sheet = () => {
    const pts = [];
    for (let i = 0; i < COLS; i++) {
      const x = -0.1 + (0.2 * i) / (COLS - 1);
      const y = -K * x * x;
      const l = Math.hypot(2 * K * x, 1);
      for (const z of [0, 0.1]) pts.push({ x, y, z, n: [(2 * K * x) / l, 1 / l, 0] });
    }
    return pts;
  };
  const vert = (v, p, y, n, part = 0) => v.push(p.x, y, p.z, n[0], n[1], n[2], 0.5, 0.5, 0.5, 0, 0, 0, 1, part, 0);
  // the strip's quads between columns a and b (vertex base o, two per column), wound to face `up`
  const quads = (o, cols, up) => {
    const t = [];
    for (let k = 0; k + 1 < cols.length; k++) {
      const [a0, a1, b0, b1] = [o + cols[k] * 2, o + cols[k] * 2 + 1, o + cols[k + 1] * 2, o + cols[k + 1] * 2 + 1];
      if (up) t.push(a0, a1, b1, a0, b1, b0);
      else t.push(a0, b1, a1, a0, b0, b1);
    }
    return t;
  };
  const build = (skinCols) => {
    const S = sheet();
    const v = [];
    for (const i of skinCols) for (const p of S.slice(i * 2, i * 2 + 2)) vert(v, p, p.y, p.n);
    const skin = quads(0, skinCols.map((_, k) => k), true);
    let o = skinCols.length * 2;
    for (const p of S) vert(v, p, p.y - 0.001, p.n.map((a) => -a));
    const inner = quads(o, [...Array(COLS).keys()], false);
    o += COLS * 2;
    // the floor 0.2 m below, facing up (part 1)
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vert(v, { x, z }, -0.2, [0, 1, 0], 1);
    const floor = [o, o + 3, o + 2, o, o + 2, o + 1];
    return { v: Float32Array.from(v), idx: Uint32Array.from([...skin, ...inner, ...floor]), skin, inner, floor };
  };
  // what a camera 1 m over the crown, looking down, meets first: 'front' or 'back'
  const look = (m) => {
    const n = m.v.length / STRIDE;
    const pos = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) for (let a = 0; a < 3; a++) pos[j * 3 + a] = m.v[j * STRIDE + a];
    const g = buildGrid(pos, m.idx, { cell: 0.02 });
    const h = firstHit(g, 0.001, 1, 0.05, 0, -1, 0);
    return faceNormal(g, h.tri)[1] > 0 ? 'front' : 'back';
  };
  it('the cut alone shows the inner face through the skin; keepSides puts it back behind and leaves the skin', () => {
    const file = build([...Array(COLS).keys()]);
    expect(look(file)).toBe('front');
    const cut = build([0, COLS - 1]);
    expect(look(cut)).toBe('back');
    const r = keepSides(file, cut, [Uint32Array.from([...cut.skin, ...cut.inner]), Uint32Array.from(cut.floor)], ['door_fl', 'quarter_l'], { push: 0.008 });
    // (a corner on the strip's very edge may miss its line's hit: at least the crown's)
    expect(r.backs).toBeGreaterThanOrEqual(COLS);
    expect(look(cut)).toBe('front');
    // the skin's chord and the floor are not moved
    expect(cut.v[1]).toBeCloseTo(-K * 0.01, 6);
    expect(cut.v[(4 + COLS * 2) * STRIDE + 1]).toBeCloseTo(-0.2, 6);
  });
  it('leaves an inner face that sees out of the car (no floor: an open sheet seen from both sides)', () => {
    const file = build([...Array(COLS).keys()]);
    const cut = build([0, COLS - 1]);
    // with the floor left out of both, every inner vertex's rays meet nothing
    const bare = (m) => ({ v: m.v, idx: Uint32Array.from([...m.skin, ...m.inner]) });
    const r2 = keepSides(bare(file), bare(cut), [bare(cut).idx], ['door_fl'], { push: 0.008 });
    expect(r2.backs).toBe(0);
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
          // a corner normal turned more than 90 degrees from its face at level 0: the side keeper (P2-455 round 2)
          // replaced round 1's `corners` (copies with the face's normal drew facets on the bumper), and its moves
          // never turn a normal, so a corner past 90 degrees is a fault of the cut itself
          if (dv < 0 && n.getName().endsWith('_l0')) off = true;
        }
        if (d < -0.05 || off) k++;
      }
      if (k) bad[n.getName()] = k;
    }
    expect(bad).toEqual({});
  });

  // P2-455 round 2: the shut-line slivers as the close cameras see them (shade.mjs: painted back faces met first; the
  // game draws them near black). Round 1's pack: close_shut 291, close_side 162; the full file 100 and 27 (all
  // classes). The sheet keeper's pack: about 84 and 93.
  it('shows few painted back faces at the shut lines from the close cameras', async () => {
    const lv = await loadLevel(PACK, 0);
    const g = buildGrid(lv.pos, lv.idx, { cell: 0.03 });
    const oz = centreOffset('suv_bichhoo');
    const n = (v) => shadeView(lv, g, VIEWS[v], { oz, w: 800 }).paintBack;
    expect(n('close_shut')).toBeLessThan(150);
    expect(n('close_side')).toBeLessThan(125);
  }, 120000);

  // P2-460: the front door's black tick at 1.3 m (the hinge's knuckle through the skin's cut chord) and the speck on
  // the front bumper's corner: no dark island inside the paint in those views (shade.mjs specks); every level keeps
  // its windscreen (the Prune steps took it from every traffic level); level 1 opens no see-through gap worth a
  // joint (shade.mjs holes at the bay's 6 to 7 m views)
  it('has no dark speck in the shut and front three quarter close views, a windscreen at every level, level 1 closed', async () => {
    const lv = await loadLevel(PACK, 0);
    const g = buildGrid(lv.pos, lv.idx, { cell: 0.03 });
    const oz = centreOffset('suv_bichhoo');
    const sp = (v) => specksOf(shadeView(lv, g, VIEWS[v], { oz, w: 1600 }), lv).filter((k) => !k.part.startsWith('interior'));
    // on the front door (the view's top left corner is the bonnet's shut line, a dark seam broken into dashes)
    expect(sp('close_shut').filter((k) => k.px > 300 && k.py > 200)).toEqual([]);
    // P2-460 round 2: the bumper corner's speck stays gone; the hinge pillar (quarter_l, dark) shows as 1 or 2 pixel
    // dashes inside the shut lines where the front door meets the wing and the A-pillar (read in bichhoo_close_front34
    // at 1600 px as part of the shut line, not a mark on a panel): at most 4, none over 2 pixels
    const f34 = sp('close_front34');
    expect(f34.filter((k) => k.part === 'bumper_f')).toEqual([]);
    const hinge = f34.filter((k) => k.part === 'quarter_l');
    expect(hinge.length).toBeLessThanOrEqual(4);
    expect(hinge.filter((k) => k.n > 2)).toEqual([]);
    for (const L of [1, 2, 3]) expect((await loadLevel(PACK, L)).part.filter((p) => p === 'glass_screen').length).toBeGreaterThan(4);
    const l1 = await loadLevel(PACK, 1);
    expect(l1.idx.length / 3).toBeLessThanOrEqual(5000);
    const g1 = buildGrid(l1.pos, l1.idx, { cell: 0.05 });
    let holes = 0;
    for (const v of ['bay_front34', 'bay_rear34', 'bay_side']) holes += holesOf(lv, g, l1, g1, VIEWS[v], { oz, w: 800 }).holes;
    expect(holes).toBeLessThan(1500);
  }, 180000);
});

// P2-450: map `recolour` and `wheels.hub`
describe('recolour and the hub node (P2-450)', () => {
  const part = () => ({ label: 'misc_misc.1_0|misc_misc.1_0|misc.1', pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 5, 0, 0, 5, 0.1, 0, 5, 0, 0.1]), col: new Float32Array([0.1, 0.1, 0.8, 1, 0.2, 0.2, 1, 1, 0.1, 0.1, 0.8, 1, 0.1, 0.1, 0.8, 1, 0.1, 0.1, 0.8, 1, 0.1, 0.1, 0.8, 1]), idx: new Uint32Array([0, 1, 2, 3, 4, 5]) });
  it('turns a part to one colour with its luminance kept, and only inside a box when given', () => {
    const p = part();
    recolour([p], [{ parts: '^misc_misc\\.1_', rgb: [0.05, 0.05, 0.05] }]);
    expect(p.col[2]).toBeLessThan(0.1);
    expect(p.col[4]).toBeGreaterThan(p.col[0]);
    const q = part();
    recolour([q], [{ parts: '^misc_', rgb: [0.03, 0.03, 0.03], at: [5, 0.05, 0.05], size: [0.2, 0.2, 0.2] }]);
    expect(q.col[2]).toBeCloseTo(0.8);
    expect(q.col[12 + 2]).toBeCloseTo(0.03);
  });
  it('takes only the hub node triangles near a wheel', () => {
    const p = part();
    const near = nearWheel(p, { centre: [5, 0, 0], r: 0.3 });
    expect([...near.idx]).toEqual([3, 4, 5]);
    expect(p.idx.length).toBe(6);
  });
  it('reclasses the rim pieces of a one material wheel as metal and paints the big dark ones (P2-667)', () => {
    // a wheel about the x axis at y 0.4: a tyre piece out at 0.39 m, a black spoke piece inside 0.3 m (600 triangles
    // fanned round one point) and a small bright nut piece
    const pos = [];
    const col = [];
    const idx = [];
    const vert = (y, z, c) => {
      pos.push(0, 0.4 + y, z);
      col.push(c, c, c, 1);
      return pos.length / 3 - 1;
    };
    const t0 = vert(0.39, 0, 0);
    idx.push(t0, vert(0.36, 0.1, 0), vert(0.3, 0.2, 0));
    const hub = vert(0, 0, 0.01);
    let prev = vert(0.28, 0, 0.01);
    for (let k = 1; k <= 600; k++) {
      const a = (k / 600) * Math.PI * 2;
      const v = k === 600 ? prev - 599 : vert(0.28 * Math.cos(a), 0.28 * Math.sin(a), 0.01);
      idx.push(hub, prev, v);
      prev = v;
    }
    idx.push(vert(0.05, 0.05, 0.8), vert(0.06, 0.05, 0.8), vert(0.05, 0.06, 0.8));
    const p = { label: 'FL Wheel|Plane|Tyre', mname: 'Tyre', cls: 'tyre', pos: Float32Array.from(pos), nrm: new Float32Array(pos.length), col: Float32Array.from(col), idx: Uint32Array.from(idx) };
    const out = rimPieces([p], { centre: [0, 0.4, 0], r: 0.39 }, { materials: '^Tyre$', r_max: 0.8, rgb: [0.4, 0.41, 0.43] });
    expect(out.length).toBe(2);
    const [tyre, rim] = out;
    expect(tyre.cls).toBe('tyre');
    expect(tyre.idx.length).toBe(3);
    expect(rim.cls).toBe('metal');
    expect(rim.idx.length).toBe(601 * 3);
    // the spokes take the colour, the bright nut keeps its own, the tyre's colours are untouched
    expect(rim.col[(hub + 1) * 4]).toBeCloseTo(0.4);
    expect(rim.col[(pos.length / 3 - 1) * 4]).toBeCloseTo(0.8);
    expect(tyre.col[0]).toBe(0);
    expect(p.col[(hub + 1) * 4]).toBeCloseTo(0.01);
    // no map key, or another material: the parts as they were
    expect(rimPieces([p], { centre: [0, 0.4, 0], r: 0.39 }, undefined)[0]).toBe(p);
    expect(rimPieces([p], { centre: [0, 0.4, 0], r: 0.39 }, { materials: '^Rim$' })[0]).toBe(p);
  });
  it('keeps a cabin face only the driver sees (P2-630: stripHidden eyes)', () => {
    // a closed box (no ray from outside gets in) round a small panel facing +z, like a gauge face behind the seats
    const P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
      [-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]];
    const box = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
    const panel = [[8, 9, 10], [8, 10, 11]];
    const inner = (idx) => [...idx].filter((i) => i >= 8).length;
    expect(inner(stripHidden(buffer(P, [...box, ...panel]), null, true).idx)).toBe(0);
    const eye = [new THREE.Vector3(0, 0, 0.6)];
    expect(inner(stripHidden(buffer(P, [...box, ...panel]), null, true, eye).idx)).toBe(6);
    // an eye behind the panel's back sees no face of a one-sided panel
    expect(inner(stripHidden(buffer(P, [...box, ...panel]), null, true, [new THREE.Vector3(0, 0, -0.6)]).idx)).toBe(0);
  });

  it('stands a hub cover facing the driver 3 mm proud of the relief under it (P2-638: marks end driver)', () => {
    // a hub plate 0.2 m square facing +z at z 0 (either winding), a 5 mm relief in its middle, the eye up and behind
    const verts = [[-0.1, -0.1, 0], [0.1, -0.1, 0], [0.1, 0.1, 0], [-0.1, 0.1, 0], [-0.02, -0.02, 0.005], [0.02, -0.02, 0.005], [0.02, 0.02, 0.005], [-0.02, 0.02, 0.005]];
    const idx = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6];
    const map = { gentle: { cabin: { eye: [0, 0.25, 0.6] } } };
    const mk = driverMark({ id: 'badge_hub', cell: 'maroota', on: 'interior', at3: [0, 0, 0], size: [0.08, 0.07] }, map, ['interior'], [[{ verts, idx }]], (p) => p);
    expect(mk.dir[2]).toBeGreaterThan(0.999);
    expect(mk.centre[2]).toBeCloseTo(0.005 + 0.003 + 0.002, 4);
    expect(mk.size).toEqual([0.08, 0.07]);
    expect(mk.l0_only).toBe(true);
  });
});
