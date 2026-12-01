import { describe, expect, it } from 'vitest';
import { downsample, mhcloRefs, objFaces, objUv, raster, strandUv } from './mh_face.mjs';
import { FACE_PARTS, FACE_TRIS } from './mh_dress.mjs';

const OBJ = ['v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 1 1 0', 'vt 0 0', 'vt 1 0', 'vt 0 1', 'vt 1 1', 'f 1/1 2/2 4/4 3/3'].join('\n');

describe('mh_face (P2-705)', () => {
  it('reads each vertex UV of an OBJ and its faces', () => {
    const b = objUv(OBJ);
    expect(b.n).toBe(4);
    expect([...b.uv]).toEqual([0, 0, 1, 0, 0, 1, 1, 1]);
    expect(objFaces(OBJ)).toEqual([[0, 1, 3, 2]]);
  });

  it('reads the reference rows of an mhclo, one index rows weigh 1', () => {
    const refs = mhcloRefs('name x\nverts 0\n 0 1 2 0.5 0.25 0.25 0.001 0 0\n3\n\nmaterial m');
    expect(refs).toEqual([[[0, 1, 2], [0.5, 0.25, 0.25]], [[3, 3, 3], [1, 0, 0]]]);
  });

  it('places a strand vertex on the skin UV by its weights, v down as Godot reads it', () => {
    const uv = strandUv([[[0, 1, 2], [0.5, 0.5, 0]], [[3, 3, 3], [1, 0, 0]]], objUv(OBJ));
    expect(uv[0]).toBeCloseTo(0.5);
    expect(uv[1]).toBeCloseTo(1);
    expect(uv[2]).toBeCloseTo(1);
    expect(uv[3]).toBeCloseTo(0);
  });

  it('draws a triangle as coverage and box filters it', () => {
    const W = 8;
    const buf = new Uint8Array(W * W);
    const n = raster(buf, W, W, [0, 0, 1, 1], new Float64Array([0, 0, 1, 0, 0, 1]), [[0, 1, 2]]);
    expect(n).toBe(1);
    const lit = buf.reduce((a, x) => a + x, 0);
    expect(lit).toBeGreaterThan(24);
    expect(lit).toBeLessThan(40);
    const small = downsample(buf, 4, 4, 2);
    expect(small[0]).toBe(255);
    expect(small[15]).toBe(0);
  });

  it('keeps the face parts within the near level budget', () => {
    expect(FACE_PARTS.map((f) => f.slot)).toEqual(['eye', 'lash', 'teeth', 'tongue']);
    expect(FACE_TRIS).toBe(1500);
  });
});
