import { describe, expect, it } from 'vitest';
import { layer, uvMask } from './mh_cloth.mjs';

// P2-707 round 2b: a garment's own detail, relief and occlusion strengths, its UV islands and an erased logo
const N = 32;
function flat(lum, alpha = 255) {
  const b = Buffer.alloc(N * N * 4);
  for (let i = 0; i < N * N; i++) { b[i * 4] = b[i * 4 + 1] = b[i * 4 + 2] = lum; b[i * 4 + 3] = alpha; }
  return b;
}

describe('mh_cloth', () => {
  it('uvMask covers a UV triangle and leaves the rest', () => {
    const obj = 'vt 0 0\nvt 0.5 0\nvt 0 0.5\nf 1/1 2/2 3/3\n';
    const m = uvMask(obj, N, 0);
    // v 0 is the bottom row: the triangle sits in the lower left
    expect(m[(N - 2) * N + 1]).toBe(1);
    expect(m[1 * N + (N - 2)]).toBe(0);
  });

  it('the median comes from the islands only, so a painted background does not darken the cloth', () => {
    const dif = flat(200);
    for (let y = 0; y < N; y++) for (let x = 0; x < N / 4; x++) { const i = y * N + x; dif[i * 4] = dif[i * 4 + 1] = dif[i * 4 + 2] = 60; }
    const mask = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N / 4; x++) mask[y * N + x] = 1;
    const l = layer(dif, null, N, { detail: 1 }, mask);
    expect(l.median).toBeCloseTo(60 / 255, 2);
    // a cloth texel reads as the median (0.5), the background neutral
    expect(l.data[(N / 2 * N + 2) * 4]).toBe(128);
    expect(l.data[(N / 2 * N + N - 2) * 4]).toBe(128);
  });

  it('detail 0 and bump 0 leave a flat plain cloth; an erased rect is the median', () => {
    const dif = flat(120);
    for (let i = 0; i < N * N; i += 3) { dif[i * 4] = dif[i * 4 + 1] = dif[i * 4 + 2] = 200; }
    const plain = layer(dif, null, N, { detail: 0, bump: 0, ao: 0 });
    for (let i = 0; i < N * N; i++) {
      expect(plain.data[i * 4]).toBe(128);
      expect(plain.data[i * 4 + 1]).toBe(128);
      expect(plain.data[i * 4 + 2]).toBe(128);
      expect(plain.data[i * 4 + 3]).toBe(255);
    }
    const logo = flat(120);
    for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) { const i = y * N + x; logo[i * 4] = 250; logo[i * 4 + 1] = 20; logo[i * 4 + 2] = 20; }
    const er = layer(logo, null, N, { detail: 1, erase: [[0.2, 0.2, 0.6, 0.6]] });
    expect(er.data[(12 * N + 12) * 4]).toBe(128);
  });
});

describe('uvFrame (P2-707 round 3)', () => {
  it('finds the metres a UV unit spans and the UV direction of the garment up', async () => {
    const { uvFrame } = await import('./mh_cloth.mjs');
    // a 2 dm x 2 dm square standing up (y), mapped to the UV square [0, 0.5]: v grows with y, so up is -v in Godot UV
    const obj = 'v 0 0 0\nv 2 0 0\nv 2 2 0\nv 0 2 0\nvt 0 0\nvt 0.5 0\nvt 0.5 0.5\nvt 0 0.5\nf 1/1 2/2 3/3\nf 1/1 3/3 4/4\n';
    const f = uvFrame(obj);
    expect(f.m).toBeCloseTo(0.4, 5);
    expect(f.up[0]).toBeCloseTo(0, 5);
    expect(f.up[1]).toBeCloseTo(-1, 5);
  });
});
