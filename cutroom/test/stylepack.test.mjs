// The style pack's pointers (pack.json), the end card's field and hold, and the keyer. No browser and no demo media:
// each pack is built in a temp folder from the demo's committed fonts and generated card images.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { stylePack } from '../src/stylepack.mjs';
import { readTextPack, frameOf, titleEvents, titlesKey } from '../src/textstyle.mjs';
import { readSoundMap } from '../src/mix.mjs';
import { listLooks } from '../src/finish.mjs';
import { readConfig, checkConfig } from '../src/config.mjs';
import { renderTitles, OverlayRefusal } from '../src/overlay.mjs';
import { pageHtml } from '../src/overlay_page.mjs';
import { encodePng } from '../src/raster.mjs';
import { keyFlat, fringe, naiveKey, keyFile, readImageRgba, recordPath, KeyRefusal, MAX_FRINGE_PCT } from '../src/key.mjs';
import { main } from '../bin/cutroom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.join(HERE, '..', 'fixtures', 'demo', 'style', 'fonts');
let tmp;
const w = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : `${JSON.stringify(v, null, 2)}\n`); };

/** A solid rgba card image. */
const card = (W = 40, H = 20) => encodePng(W, H, Buffer.alloc(W * H * 4, 200), 4);

/** Text styles with one style and an end card (optionally with a field and a hold). */
function textDoc(cardOver = {}) {
  return {
    colour: '#FFFFFF',
    fonts: { sans: { file: 'Geist-Medium.woff2', family: 'T Sans', weight: 500 } },
    shapes: { vertical: { design: [1080, 1920], safe: { default: { rect: [60, 230, 1020, 1440] } } } },
    styles: { line: { lines: [{ font: 'sans', size: 40 }], max_lines: 1, max_chars: 30, line_height: 1.1, reveal: 'whole', place: { vertical: { anchor: 'center', x: 540, y: 800 } } } },
    cards: { end: { image: 'logo.png', width: { vertical: 600 }, reveal: 'whole', place: { vertical: { anchor: 'center', x: 540, y: 900 } }, ...cardOver } },
  };
}

/** A project whose text styles, fonts and card live outside the style folder, reached through pack.json. */
function pointerProject(dir, { cardOver = {}, pack = {} } = {}) {
  w(path.join(dir, 'data', 'text_styles.json'), textDoc(cardOver));
  fs.mkdirSync(path.join(dir, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(FONTS, 'Geist-Medium.woff2'), path.join(dir, 'fonts', 'Geist-Medium.woff2'));
  w(path.join(dir, 'film', 'style', 'cards', 'logo.png'), '');
  fs.writeFileSync(path.join(dir, 'film', 'style', 'cards', 'logo.png'), card());
  w(path.join(dir, 'sfx', 'hit.wav'), 'x');
  w(path.join(dir, 'film', 'style', 'sounds.json'), { sounds: { hit: '../../sfx/hit.wav' } });
  w(path.join(dir, 'film', 'style', 'grades', 'warm.json'), { id: 'warm', grade: {} });
  fs.mkdirSync(path.join(dir, 'music'), { recursive: true });
  w(path.join(dir, 'RULES.md'), '# rules\n');
  w(path.join(dir, 'film', 'style', 'pack.json'), {
    text: '../../data/text_styles.json', fonts: '../../fonts', images: 'cards', sounds: 'sounds.json', looks: 'grades', music: '../../music', rules: ['../../RULES.md'], ...pack,
  });
  return path.join(dir, 'film', 'style');
}

/** A fake overlay backend (no browser): each event's box is the given rectangle. */
function fakeBackend(boxOf) {
  const calls = { shoot: 0 };
  return {
    calls, name: 'fake',
    async open() {
      let ids = [];
      return {
        load: async (html) => { ids = [...html.matchAll(/class="ev" id="([^"]+)"/g)].map((m) => m[1]); },
        measure: async () => Object.fromEntries(ids.map((id) => [id, boxOf(id)])),
        shoot: async () => { calls.shoot++; throw new Error('the fake backend draws nothing'); },
        close: async () => {},
      };
    },
  };
}

beforeAll(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-pack-')); });
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

describe('style pack pointers (pack.json)', () => {
  it('with no pack.json every part sits in the style folder', () => {
    const dir = path.join(tmp, 'plain');
    fs.mkdirSync(dir, { recursive: true });
    const sp = stylePack(dir);
    expect(sp.errors).toEqual([]);
    expect(sp.file).toBe(null);
    expect([sp.text, sp.fonts, sp.images, sp.sounds, sp.looks, sp.music]).toEqual([
      path.join(dir, 'text.json'), dir, dir, path.join(dir, 'sounds.json'), path.join(dir, 'looks'), path.join(dir, 'music')]);
  });

  it('reads the text styles, fonts and cards from where pack.json points, and the sound map relative to itself', () => {
    const style = pointerProject(path.join(tmp, 'p1'));
    const info = readTextPack(style);
    expect(info.file).toBe(path.join(tmp, 'p1', 'data', 'text_styles.json'));
    expect(info.fontDir).toBe(path.join(tmp, 'p1', 'fonts'));
    expect(info.imageDir).toBe(path.join(style, 'cards'));
    const { events, errors } = titleEvents({ piece: 'x', fps: 30, shape: '1080x1920', clips: [{ source: 'a.mp4', in: 0, out: 90, cut: 'cut' }], cards: [{ card: 'end', at: 0, out: 36 }] }, info, frameOf(info.pack, 1080, 1920));
    expect(errors).toEqual([]);
    expect(events[0].image).toBe(path.join(style, 'cards', 'logo.png'));
    expect(readSoundMap(style).map).toEqual({ hit: path.join(tmp, 'p1', 'sfx', 'hit.wav') });
    expect(listLooks(style)).toEqual(['warm']);
    expect(titlesKey({ shape: '1080x1920', fps: 30, clips: [{ source: 'a.mp4', in: 0, out: 90, cut: 'cut' }] }, info, [])).toMatch(/^[0-9a-f]{16}$/);
  });

  it('gives the config its music folder and shows the pack in doctor', async () => {
    const root = path.join(tmp, 'p2');
    const style = pointerProject(root);
    w(path.join(root, 'cutroom.config.json'), { adapter: 'footage', style: './film/style', pieces: './pieces', output: './out' });
    fs.mkdirSync(path.join(root, 'pieces'), { recursive: true });
    const cfg = readConfig(path.join(root, 'cutroom.config.json'));
    expect(cfg.paths.music).toBe(path.join(root, 'music'));
    const rows = await checkConfig(cfg);
    expect(rows.find((r) => r.part === 'style')).toMatchObject({ ok: true, detail: '1 look, parts from pack.json' });
    expect(style).toBe(path.join(root, 'film', 'style'));
  });

  it('refuses a pack.json that does not parse, has an unknown field, or points at nothing, naming the field', () => {
    const style = pointerProject(path.join(tmp, 'p3'));
    fs.writeFileSync(path.join(style, 'pack.json'), '{ "text": ');
    expect(stylePack(style).errors[0]).toMatch(/^style pack: .*pack\.json does not parse/);
    w(path.join(style, 'pack.json'), { text: '../../data/text_styles.json', colour: '#fff' });
    expect(stylePack(style).errors).toEqual(['style pack: colour is not a known field']);
    w(path.join(style, 'pack.json'), { text: '../../data/none.json', fonts: '../../nofonts', sounds: 'none.json', rules: ['../../NONE.md'] });
    expect(stylePack(style).errors).toEqual([
      'style pack: text no file at ../../data/none.json', 'style pack: fonts no folder at ../../nofonts',
      'style pack: sounds no file at none.json', 'style pack: rules[0] no file at ../../NONE.md']);
    expect(() => readTextPack(style)).toThrow(/text no file at/);
    expect(readSoundMap(style).errors[0]).toMatch(/text no file at/);
  });

  it('refuses a font or card missing from the folder pack.json names', () => {
    const style = pointerProject(path.join(tmp, 'p4'));
    fs.rmSync(path.join(tmp, 'p4', 'fonts', 'Geist-Medium.woff2'));
    fs.rmSync(path.join(style, 'cards', 'logo.png'));
    let err;
    try { readTextPack(style); } catch (e) { err = e; }
    expect(err.lines).toEqual([
      'text styles: fonts.sans.file no file at Geist-Medium.woff2 in ../../fonts',
      'text styles: cards.end.image no file at logo.png in cards']);
  });
});

describe('the end card: a field behind the image and a hold length', () => {
  const edit = (len, fps = 30) => ({ piece: 'endcard', fps, shape: '1080x1920', clips: [{ source: 'a.mp4', in: 0, out: 120, cut: 'cut' }], cards: [{ card: 'end', at: 60, out: 60 + len }] });

  it('refuses an end card more than one frame off its hold, at any rate', () => {
    const info = readTextPack(pointerProject(path.join(tmp, 'h1'), { cardOver: { hold_s: 1.2, field: '#0B0B0C' } }));
    const f = frameOf(info.pack, 1080, 1920);
    for (const [len, fps, ok] of [[36, 30, true], [35, 30, true], [37, 30, true], [34, 30, false], [38, 30, false], [29, 24, true], [30, 25, true], [27, 24, false]]) {
      const { errors } = titleEvents(edit(len, fps), info, f);
      expect(errors.length === 0, `${len} frames at ${fps} fps`).toBe(ok);
      if (!ok) expect(errors[0]).toMatch(new RegExp(`lasts ${len} frames, card end holds 1.2 s \\(${Math.round(1.2 * fps * 100) / 100} frames at ${fps} fps, one frame either way\\)`));
    }
    const { events } = titleEvents(edit(36), info, f);
    expect(events[0]).toMatchObject({ field: '#0B0B0C', hold_s: 1.2 });
  });

  it('draws the field full frame under the image, and measures the image', () => {
    const info = readTextPack(pointerProject(path.join(tmp, 'h2'), { cardOver: { field: '#0B0B0C' } }));
    const { events } = titleEvents(edit(36), info, frameOf(info.pack, 1080, 1920));
    const html = pageHtml({ W: 1080, H: 1920, events, fonts: info.pack.fonts, fontDir: info.fontDir });
    expect(html).toMatch(/<div class="ev" id="cards\[0\]" style="left:0;top:0;width:1080px;height:1920px;background:#0B0B0C;"><img class="box"/);
    expect(html).toMatch(/querySelector\('\.box'\) \|\| el/);
    expect(html).not.toMatch(/shadow/);
  });

  it('checks the image box of a field card against the safe area, before any shot', async () => {
    const root = path.join(tmp, 'h3');
    pointerProject(root, { cardOver: { field: '#0B0B0C', hold_s: 1.2 } });
    w(path.join(root, 'pieces', 'endcard', 'edit.json'), edit(36));
    const cfg = { paths: { pieces: path.join(root, 'pieces'), style: path.join(root, 'film', 'style'), output: path.join(root, 'out') } };
    const off = fakeBackend(() => ({ x0: 0, y0: 700, x1: 1080, y1: 1100 }));
    const err = await renderTitles({ cfg, piece: 'endcard', backend: off }).catch((e) => e);
    expect(err).toBeInstanceOf(OverlayRefusal);
    expect(err.lines[0]).toMatch(/^cards\[0\] card end: its box 0\.\.1080 x 700\.\.1100 leaves the safe rectangle 60\.\.1020 x 230\.\.1440 of default by 60 px left, 60 px right/);
    expect(off.calls.shoot).toBe(0);
    w(path.join(root, 'pieces', 'endcard', 'edit.json'), edit(30));
    const short = await renderTitles({ cfg, piece: 'endcard', backend: fakeBackend(() => ({ x0: 240, y0: 750, x1: 840, y1: 1050 })) }).catch((e) => e);
    expect(short.lines).toEqual(['cards[0] (frames 60..89) lasts 30 frames, card end holds 1.2 s (36 frames at 30 fps, one frame either way)']);
  });
});

/** A synthetic wordmark: a flat grey ground, a cream bar with a red rim, a counter (a hole of ground) inside it, a
 * small dark speck of the art, and anti-aliased edges (the rim mixed half with the ground on its outer pixel). */
function wordmark(W = 160, H = 80, bg = [213, 213, 213]) {
  const px = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[i * 4] = bg[0]; px[i * 4 + 1] = bg[1]; px[i * 4 + 2] = bg[2]; px[i * 4 + 3] = 255; }
  const set = (x, y, c) => { const o = (y * W + x) * 4; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; };
  const mix = (a, b) => a.map((v, i) => Math.round((v + b[i]) / 2));
  for (let y = 20; y < 60; y++) for (let x = 30; x < 130; x++) {
    const rim = x < 33 || x >= 127 || y < 23 || y >= 57;
    set(x, y, rim ? [180, 20, 20] : [250, 222, 180]);
  }
  // two anti-aliased rings: half art, then a tenth of art (close to the ground: what a plain key leaves as a halo)
  const ring = (k, c) => {
    for (let y = 20 - k; y < 60 + k; y++) { set(30 - k, y, c); set(129 + k, y, c); }
    for (let x = 30 - k; x < 130 + k; x++) { set(x, 20 - k, c); set(x, 59 + k, c); }
  };
  ring(1, mix([180, 20, 20], bg));
  ring(2, [180, 20, 20].map((v, i) => Math.round(0.1 * v + 0.9 * bg[i])));
  for (let y = 32; y < 46; y++) for (let x = 70; x < 82; x++) set(x, y, bg); // a counter: 168 px of ground
  for (let y = 30; y < 33; y++) for (let x = 45; x < 48; x++) set(x, y, [60, 40, 30]); // a dark speck of the art
  return { rgba: px, W, H, bg };
}

describe('the keyer', () => {
  it('cuts the ground and the counter, keeps the art, trims tight on even edges, and leaves no fringe', () => {
    const m = wordmark();
    const k = keyFlat(m.rgba, m.W, m.H);
    expect(k.bg).toEqual([213, 213, 213]);
    expect(k.box).toEqual({ x0: 26, y0: 16, x1: 134, y1: 64 });
    expect([k.w % 2, k.h % 2]).toEqual([0, 0]);
    const at = (x, y) => k.rgba[((y - k.box.y0) * k.w + (x - k.box.x0)) * 4 + 3];
    expect(at(75, 38)).toBe(0); // the counter is cut
    expect(at(46, 31)).toBe(255); // the speck of art stays
    expect(at(100, 40)).toBe(255); // the cream face
    expect(at(26, 40)).toBe(0); // the ground
    expect(k.stats.fringe).toBe(0);
    expect(k.stats.fringe_pct).toBeLessThan(MAX_FRINGE_PCT);
    expect(k.stats.tone).toBe('light');
  });

  it('a plain threshold key leaves the old ground on the edge, and the fringe measure catches it', () => {
    const m = wordmark();
    const fr = fringe(naiveKey(m.rgba, m.W, m.H, m.bg, 8), m.W, m.H, m.bg);
    expect(fr.fringe_pct).toBeGreaterThan(20);
    const keyed = keyFlat(m.rgba, m.W, m.H);
    expect(fringe(keyed.rgba, keyed.w, keyed.h, m.bg).fringe_pct).toBeLessThan(MAX_FRINGE_PCT);
  });

  it('refuses a ground that is not flat, an image already cut out, and an image with nothing on it', () => {
    const m = wordmark();
    const noisy = Buffer.from(m.rgba);
    for (let i = 0; i < m.W * m.H; i++) noisy[i * 4] = (i * 37) % 255;
    expect(() => keyFlat(noisy, m.W, m.H)).toThrow(/the background is not flat/);
    const cut = Buffer.from(m.rgba);
    for (let i = 0; i < m.W * m.H; i++) cut[i * 4 + 3] = 0;
    expect(() => keyFlat(cut, m.W, m.H)).toThrow(/already cut out/);
    const blank = Buffer.alloc(16 * 16 * 4, 255);
    expect(() => keyFlat(blank, 16, 16)).toThrow(/nothing to key/);
  });

  it('keyFile writes the card and its record, and refuses a fringe at the limit', () => {
    const m = wordmark();
    const src = path.join(tmp, 'key', 'mark.png');
    w(src, '');
    fs.writeFileSync(src, encodePng(m.W, m.H, m.rgba, 4));
    const out = path.join(tmp, 'key', 'cards', 'mark_keyed.png');
    const r = keyFile(src, out);
    expect(fs.existsSync(out)).toBe(true);
    const rec = JSON.parse(fs.readFileSync(recordPath(out), 'utf8'));
    expect(rec).toMatchObject({ kind: 'key', source: '../mark.png', output: 'mark_keyed.png', size: [108, 48], fringe: 0, max_fringe_pct: 0.5 });
    expect(rec.naive_fringe_pct).toBeGreaterThan(0);
    expect(readImageRgba(out)).toMatchObject({ W: 108, H: 48 });
    expect(r.output_sha1).toMatch(/^[0-9a-f]{40}$/);
    expect(() => keyFile(src, out, { maxFringePct: 0 })).toThrow(KeyRefusal);
    expect(() => keyFile(src, path.join(tmp, 'key', 'x.jpg'))).toThrow(/output must be a \.png/);
    expect(() => keyFile(path.join(tmp, 'key', 'none.png'), out)).toThrow(/no image at/);
  });

  it('cutroom key: a wrong flag or a missing --out prints the usage and exits 2; a refusal exits 1', async () => {
    const errs = [];
    const orig = console.error;
    console.error = (m) => errs.push(String(m));
    try {
      expect(await main(['key', 'a.png', '--bogus', '1'])).toBe(2);
      expect(errs.pop()).toMatch(/unknown flag --bogus[\s\S]*cutroom key <image> --out <png>/);
      expect(await main(['key', 'a.png'])).toBe(2);
      expect(errs.pop()).toMatch(/key needs --out/);
      expect(await main(['key', 'a.png', '--out', 'b.png', '--max-fringe', '0'])).toBe(2);
      expect(await main(['key', path.join(tmp, 'none.png'), '--out', path.join(tmp, 'b.png')])).toBe(1);
      expect(errs.join('\n')).toMatch(/no image at/);
    } finally { console.error = orig; }
  });
});
