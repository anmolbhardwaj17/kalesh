// Decal atlases (P2-753): the entry table, the packer, the cell window and the square-edge measures, the brand
// refusal, and the CLI refusals (wrong flag, unknown atlas). No network and no writes to the real data/ or game/.
import { describe, expect, it } from 'vitest';
import * as L from './decal_atlas_lib.mjs';
import { keyBackground, run } from './decal_atlas.mjs';

describe('entry table', () => {
  it('has 30 wall and 25 ground entries, every class known, no problem', () => {
    expect(L.ENTRIES.filter((e) => e.atlas === 'wall')).toHaveLength(30);
    expect(L.ENTRIES.filter((e) => e.atlas === 'ground')).toHaveLength(25);
    expect(L.entryProblems()).toEqual([]);
  });
  it('covers every class the task names on each atlas', () => {
    for (const a of ['wall', 'ground']) expect(new Set(L.ENTRIES.filter((e) => e.atlas === a).map((e) => e.cls))).toEqual(new Set(L.CLASSES[a]));
  });
  it('refuses a real brand in painted text, a wrong count, an unknown source and a bad size', () => {
    const bad = [...L.ENTRIES.slice(0, 29), { id: 'x', atlas: 'wall', cls: 'painted_notice', size: [1, 0.3], src: 'code', recipe: { kind: 'notice', text: [{ s: 'Drink Pepsi' }] } }];
    expect(L.entryProblems(bad).join('\n')).toMatch(/real brand name in its text: pepsi/);
    expect(L.entryProblems(L.ENTRIES.slice(1)).join('\n')).toMatch(/atlas wall: 29 entries/);
    expect(L.entryProblems([{ ...L.ENTRIES[0], src: { id: 'nope', rect: [0, 0, 1, 1] } }]).join('\n')).toMatch(/unknown source nope/);
    expect(L.entryProblems([{ ...L.ENTRIES[0], size: [9, 1] }]).join('\n')).toMatch(/size must be/);
  });
  it('brand check matches whole words only', () => {
    expect(L.brandHits('stick no bills')).toEqual([]);
    expect(L.brandHits('chai at tata corner')).toEqual(['tata']);
    expect(L.brandHits('sabhi ke liye')).toEqual([]);
  });
});

describe('packing', () => {
  it('fits both atlases within 20 percent of 512 px per metre', () => {
    for (const a of ['wall', 'ground']) {
      const f = L.fitAtlas(L.ENTRIES.filter((e) => e.atlas === a));
      expect(f).not.toBeNull();
      expect(f.ppm).toBeGreaterThanOrEqual(L.PX_PER_M * 0.8);
    }
  });
  it('never overlaps cells (with their gutter) and stays inside the square', () => {
    const cells = [[500, 900], [300, 300], [700, 200], [1000, 400], [64, 64]];
    const at = L.pack(cells, 2048);
    const box = cells.map(([w, h], i) => [at[i][0] - L.PAD, at[i][1] - L.PAD, w + 2 * L.PAD, h + 2 * L.PAD]);
    for (const [x, y, w, h] of box) { expect(x).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(2048); expect(y + h).toBeLessThanOrEqual(2048); }
    for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {
      const [a, b] = [box[i], box[j]];
      expect(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]).toBe(true);
    }
  });
  it('returns null when the cells cannot fit', () => {
    expect(L.pack([[2100, 10]], 2048)).toBeNull();
    expect(L.fitAtlas([{ size: [6, 6] }])).toBeNull();
  });
});

describe('square edges', () => {
  const W = 120; const H = 80;
  const rect = () => { const a = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = 255; return a; };
  it('flags a cut-out rectangle (box edge and straight runs)', () => {
    const m = L.squareEdge(rect(), W, H);
    expect(m.hard).toBe(true);
    expect(m.edge).toBe(1);
  });
  it('the cell window clears the outer ring and breaks the straight fade line', () => {
    const a = rect(); const win = L.cellWindow(W, H);
    for (let i = 0; i < W * H; i++) a[i] = Math.round(a[i] * win[i]);
    const m = L.squareEdge(a, W, H);
    expect(m.edge).toBe(0);
    const blob = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) blob[y * W + x] = Math.hypot((x - W / 2) / (W * 0.35), (y - H / 2) / (H * 0.35)) < 1 ? 255 : 0;
    expect(L.squareEdge(blob, W, H).hard).toBe(false);
  });
  it('keys the pale sheet wall out and keeps a dark or rusty mark', () => {
    const px = new Uint8Array([200, 194, 186, 255, 90, 88, 80, 255, 170, 90, 40, 255]);
    keyBackground(px, 3);
    expect(px[3]).toBe(0);
    expect(px[7]).toBeGreaterThan(200);
    expect(px[11]).toBeGreaterThan(200);
  });
});

describe('cli', () => {
  it('prints usage and exits 2 on a wrong flag or atlas; --list writes nothing', async () => {
    expect(await run(['--nope'])).toBe(2);
    expect(await run(['--atlas', 'roof'])).toBe(2);
    expect(await run(['--list', '--atlas', 'ground'])).toBe(0);
  });
});
