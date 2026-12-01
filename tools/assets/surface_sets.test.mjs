// Surface sets (P2-743): the tile plan, tone match, seam measure, tone sources, archive and set checks, and one offline
// run of the tool on a scratch HARNESS_ROOT (HARNESS_STATE=local) with small synthetic scans: it writes the 1024 px
// maps, set.json and the contact sheet there, refuses a non-tiling scan and a changed pinned file, and never touches
// the real data/, game/ or harness/reports/.
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import * as L from './surface_sets_lib.mjs';

let scratch;
let tool;
beforeAll(async () => {
  scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'surface-sets-'));
  process.env.HARNESS_ROOT = scratch;
  process.env.HARNESS_STATE = 'local';
  tool = await import('./surface_sets.mjs');
});
afterAll(() => {
  delete process.env.HARNESS_ROOT;
  delete process.env.HARNESS_STATE;
  fs.rmSync(scratch, { recursive: true, force: true });
});

/** A tiling noise image (sum of whole-period sines plus a hashed grain repeated with the period). */
function tilingImage(w, h, c = 3, seed = 1) {
  const d = new Uint8Array(w * h * c);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < c; k++) {
    const v = 0.5 + 0.18 * Math.sin((2 * Math.PI * 3 * x) / w + k + seed) + 0.14 * Math.sin((2 * Math.PI * 5 * y) / h + 2 * k) + 0.06 * Math.sin((2 * Math.PI * (7 * x + 4 * y)) / w);
    d[(y * w + x) * c + k] = Math.round(Math.min(1, Math.max(0, v)) * 255);
  }
  return d;
}
const flatNormal = (w, h) => { const d = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) { d[i * 3] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 4 * (i % w)) / w)); d[i * 3 + 1] = 128; d[i * 3 + 2] = 250; } return d; };

describe('tile plan', () => {
  it('keeps the scan whole: 1, 2, 4 or 8 repeats to about 2 m at 512 px per metre within 10 percent', () => {
    expect(L.tilePlan([2, 2])).toMatchObject({ repeats: [1, 1], repeatPx: [1024, 1024], ok: true });
    expect(L.tilePlan([1, 1])).toMatchObject({ repeats: [2, 2], repeatPx: [512, 512], ok: true });
    expect(L.tilePlan([0.5, 1])).toMatchObject({ repeats: [4, 2], ok: true });
    const a = L.tilePlan([1.85, 1.85]);
    expect(a.ok).toBe(true);
    expect(Math.round(a.pxPerM[0])).toBe(554);
  });
  it('refuses a scan that would move its scale by more than 10 percent, and a missing size', () => {
    expect(L.tilePlan([2.5, 2.5]).ok).toBe(false);
    expect(L.tilePlan([2.5, 2.5]).why).toMatch(/cannot make a 2 m tile/);
    expect(L.tilePlan([1.5, 1.5]).ok).toBe(false);
    expect(L.tilePlan([0, 2]).ok).toBe(false);
  });
});

describe('tone', () => {
  it('reads the tone from the palette, a material, a kit accent or a linear shader uniform', () => {
    const src = { palette: { market_red: '#b35c49' }, materials: { m: { surface: { tone: '#77746e' } } }, kits: { bazaar: { accent: ['#7a7d7e'] } }, shader: () => 'uniform vec3 tone = vec3(0.04, 0.038, 0.035);' };
    expect(L.resolveTone({ from: 'palette', key: 'market_red' }, src).hex).toBe('#b35c49');
    expect(L.resolveTone({ from: 'material', key: 'm' }, src).hex).toBe('#77746e');
    expect(L.resolveTone({ from: 'kit_accent', kit: 'bazaar', index: 0 }, src).hex).toBe('#7a7d7e');
    const sh = L.resolveTone({ from: 'shader', file: 'x', uniform: 'tone' }, src);
    expect(sh.linear).toEqual([0.04, 0.038, 0.035]);
    expect(sh.hex).toBe('#383735');
    expect(() => L.resolveTone({ from: 'palette', key: 'nope' }, src)).toThrow(/palette has no nope/);
    expect(() => L.resolveTone({ from: 'shader', file: 'x', uniform: 'other' }, src)).toThrow(/no vec3 uniform/);
    expect(() => L.resolveTone({ from: 'guess' }, src)).toThrow(/unknown tone source/);
  });
  it('moves the mean onto the tone within 1 percent and keeps the detail', () => {
    const img = tilingImage(64, 64);
    for (const hex of ['#b35c49', '#383735', '#d9c8a6']) {
      const t = L.hexToRgb(hex).map(L.srgbToLin);
      const m = L.toneMatch(img, t);
      expect(m.error).toBeLessThan(0.01);
      const lum = (d) => { const v = []; for (let i = 0; i < d.length; i += 3) v.push(d[i] + d[i + 1] + d[i + 2]); return v; };
      const l = lum(m.data);
      expect(Math.max(...l) - Math.min(...l)).toBeGreaterThan(30);
    }
  });
  it('the judge refuses a tone error of 5 percent or more', () => {
    const plan = L.tilePlan([2, 2]);
    const maps = { albedo: 1, normal: 1, orm: 1 };
    expect(L.judgeSet({ plan, seam: 0, toneError: 0.049, size: [1024, 1024], maps }).ok).toBe(true);
    expect(L.judgeSet({ plan, seam: 0, toneError: 0.05, size: [1024, 1024], maps }).why[0]).toMatch(/tone error/);
    expect(L.judgeSet({ plan, seam: 0.02, toneError: 0, size: [1024, 1024], maps }).why[0]).toMatch(/seam error/);
    expect(L.judgeSet({ plan, seam: 0, toneError: 0, size: [512, 512], maps: { albedo: 1 } }).why.join(' ')).toMatch(/no normal map.*no orm map.*size 512/);
  });
});

describe('seam error', () => {
  it('is about 0 for a tiling image and large for a cut that does not wrap', () => {
    const w = 128;
    expect(L.seamError(tilingImage(w, w), w, w).max).toBeLessThan(0.005);
    const ramp = new Uint8Array(w * w * 3);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) ramp[(y * w + x) * 3 + k] = Math.round((x / (w - 1)) * 255);
    const e = L.seamError(ramp, w, w);
    expect(e.x).toBeGreaterThan(0.9);
    expect(e.y).toBe(0);
  });
  it('does not count a joint line that falls on the wrap edge (it steps like the joints inside)', () => {
    const w = 128;
    const d = new Uint8Array(w * w * 3).fill(160);
    // dark joint columns every 16 px, one of them at x = 0
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x += 16) for (let k = 0; k < 3; k++) d[(y * w + x) * 3 + k] = 40;
    const e = L.seamError(d, w, w);
    expect(e.seamX).toBeGreaterThan(0.4);
    expect(e.x).toBe(0);
  });
  it('a repeat keeps the tile seamless and renormalise keeps normals unit length', () => {
    const r = L.tileRepeat(tilingImage(32, 32), 32, 32, 2, 2);
    expect([r.w, r.h]).toEqual([64, 64]);
    expect(L.seamError(r.data, 64, 64).max).toBeLessThan(0.005);
    const n = L.renormalise(new Uint8Array([200, 128, 128, 128, 128, 255]));
    const v = [n[0], n[1], n[2]].map((c) => c / 127.5 - 1);
    expect(Math.hypot(...v)).toBeCloseTo(1, 1);
  });
});

describe('archives, maps and the set table', () => {
  it('refuses unsafe archive entries', () => {
    expect(L.unsafeEntries(['A_2K-PNG_Color.png', 'sub/A.png', '../x.png', '/etc/passwd', 'a\\b.png', 'C:x.png', 'a/../../b'])).toEqual(['../x.png', '/etc/passwd', 'a\\b.png', 'C:x.png', 'a/../../b']);
  });
  it('picks the ambientCG maps by name (GL normal, never DX)', () => {
    const names = ['X_2K-PNG_Color.png', 'X_2K-PNG_NormalDX.png', 'X_2K-PNG_NormalGL.png', 'X_2K-PNG_Roughness.png'];
    expect(L.pickAcgMap(names, 'normal')).toBe('X_2K-PNG_NormalGL.png');
    expect(L.pickAcgMap(names, 'ao')).toBeNull();
    expect(() => L.packOrm(null, null, null, 4)).toThrow(/roughness/);
    expect([...L.packOrm(null, new Uint8Array([9]), null, 1)]).toEqual([255, 9, 0]);
  });
  it('the 12 sets are valid; a bad row is named', () => {
    expect(Object.keys(L.SETS)).toHaveLength(12);
    expect(L.setProblems()).toEqual([]);
    const bad = L.setProblems({ X: { library: 'nowhere', asset: 'a b', metres: [3, 3], tone: { from: 'guess' } } });
    expect(bad.join('\n')).toMatch(/X: id must be lower case/);
    expect(bad.join('\n')).toMatch(/unknown library/);
    expect(bad.join('\n')).toMatch(/cannot make a 2 m tile/);
    expect(bad.join('\n')).toMatch(/tone.from/);
  });
});

describe('the command (scratch HARNESS_ROOT)', () => {
  it('prints the usage and exits 2 on a wrong flag or set; --help exits 0', async () => {
    expect(await tool.run(['--bogus'], { root: scratch })).toBe(2);
    expect(await tool.run(['--ids', 'nope'], { root: scratch })).toBe(2);
    expect(await tool.run(['--help'], { root: scratch })).toBe(0);
  });

  it('conforms pinned scans offline, refuses a non-tiling one and a changed file, and writes only under the scratch root', async () => {
    const root = scratch;
    const w = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
    w(path.join(root, 'game/world/kits/kits.json'), JSON.stringify({ palette: { market_red: '#b35c49' }, kits: {} }));
    w(path.join(root, 'game/data/materials.json'), JSON.stringify({ materials: {} }));
    w(path.join(root, 'harness/data/licence_records.json'), JSON.stringify({ records: [{ id: 'polyhaven_cc0' }] }));
    w(path.join(root, 'data/SOURCES.json'), JSON.stringify({ files: {} }));
    const sets = {
      good_wall: { name: 'test wall', library: 'polyhaven', asset: 'test_good', metres: [0.25, 0.25], tone: { from: 'palette', key: 'market_red' }, replaces: 'test' },
      cut_wall: { name: 'non-tiling wall', library: 'polyhaven', asset: 'test_cut', metres: [0.25, 0.25], tone: { from: 'palette', key: 'market_red' }, replaces: 'test' },
    };
    const pins = { files: {} };
    for (const [id, s] of Object.entries(sets)) {
      const dir = path.join(root, 'data/surfaces/polyhaven', s.asset);
      fs.mkdirSync(dir, { recursive: true });
      let alb = tilingImage(256, 256, 3, id.length);
      if (id === 'cut_wall') { alb = new Uint8Array(alb); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) for (let k = 0; k < 3; k++) alb[(y * 256 + x) * 3 + k] = Math.round((x / 255) * 200) + 20; }
      const raw = { raw: { width: 256, height: 256, channels: 3 } };
      await sharp(Buffer.from(alb), raw).png().toFile(path.join(dir, 'diff.png'));
      await sharp(Buffer.from(flatNormal(256, 256)), raw).png().toFile(path.join(dir, 'nor_gl.png'));
      await sharp(Buffer.from(tilingImage(256, 256, 3, 7)), raw).png().toFile(path.join(dir, 'arm.png'));
      fs.writeFileSync(path.join(dir, 'info.json'), JSON.stringify({ authors: { 'Test Author': 'All' } }));
      const set = { ...s, id };
      for (const [m, f] of [['info', 'info.json'], ['albedo', 'diff.png'], ['normal', 'nor_gl.png'], ['orm', 'arm.png']]) tool.pin(pins, `surface_ph_${s.asset}_${m}`, path.join(dir, f), { root, url: `https://example.org/${f}`, set, note: 'test' });
    }
    fs.writeFileSync(path.join(root, 'data/SOURCES.json'), JSON.stringify(pins));
    const code = await tool.run(['--offline'], { root, sets });
    expect(code).toBe(1);
    const out = path.join(root, 'game/assets/surfaces/good_wall');
    for (const f of ['albedo.webp', 'normal.webp', 'orm.webp']) {
      const m = await sharp(path.join(out, f)).metadata();
      expect([m.width, m.height]).toEqual([1024, 1024]);
    }
    const meta = JSON.parse(fs.readFileSync(path.join(out, 'set.json'), 'utf8'));
    expect(meta.repeats).toEqual([8, 8]);
    expect(meta.tone.hex).toBe('#b35c49');
    expect(meta.tone_error).toBeLessThan(0.05);
    expect(meta.seam_error).toBeLessThan(0.02);
    expect(meta.source.credit).toMatch(/Test Author/);
    expect(fs.existsSync(path.join(root, 'harness/reports/surfaces/good_wall.jpg'))).toBe(true);
    // the cut scan is refused: kept for a look under reports, never in game/
    expect(fs.existsSync(path.join(root, 'game/assets/surfaces/cut_wall'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'harness/reports/surfaces/refused/cut_wall/set.json'), 'utf8')).seam_error).toBeGreaterThan(0.02);
    const idx = JSON.parse(fs.readFileSync(path.join(root, 'game/assets/surfaces/surfaces.json'), 'utf8'));
    expect(Object.keys(idx.sets)).toEqual(['good_wall']);
    // a pinned file that changed is refused
    fs.appendFileSync(path.join(root, 'data/surfaces/polyhaven/test_good/diff.png'), 'x');
    expect(await tool.run(['--offline', '--ids', 'good_wall'], { root, sets })).toBe(1);
    // and with no licence record the run is refused before any work
    fs.writeFileSync(path.join(root, 'harness/data/licence_records.json'), JSON.stringify({ records: [] }));
    expect(await tool.run(['--offline', '--ids', 'good_wall'], { root, sets })).toBe(1);
  }, 60000);
});
