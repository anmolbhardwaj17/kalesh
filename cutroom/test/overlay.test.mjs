// The overlay renderer on the demo project (ffmpeg and a headless browser, no engine). The logic runs on a fake
// backend first (no browser, no media); then the titles01 piece is drawn in both shapes, the bad edit is refused, the
// titles are assembled over the cut into a scratch output and the composite is measured. A second style pack changes
// the look with no code change. Prints the numbers each acceptance line asks for.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readConfig } from '../src/config.mjs';
import { assemble, Refusal } from '../src/assemble.mjs';
import { renderTitles, OverlayRefusal, inkBox, evenBox, cropRgba } from '../src/overlay.mjs';
import { readTextPack, frameOf, keyIn, safeArea, titleEvents, boxErrors, fadeAlpha, crossedCuts, titlesKey, readTitles, fmtBox } from '../src/textstyle.mjs';
import { compositeDiff, tapFrames, frameAlpha } from '../src/overlay_sheet.mjs';
import { pageHtml } from '../src/overlay_page.mjs';
import { run } from '../src/media.mjs';
import { pngSize } from '../src/raster.mjs';
import { makeDemo } from '../fixtures/demo/make.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..');
const DEMO = path.join(PKG, 'fixtures', 'demo');
const PIECE = path.join(DEMO, 'pieces', 'titles01');
const STYLE = path.join(DEMO, 'style');
const STYLE_B = path.join(HERE, 'fixtures', 'style_b');
const LONG = 240000;
const readEdit = (name) => JSON.parse(fs.readFileSync(path.join(PIECE, `${name}.json`), 'utf8'));
let tmp;

/** The demo config with its output (and, when given, its style) in the temp folder. */
function config(over = {}) {
  const cfg = readConfig(path.join(DEMO, 'cutroom.config.json'));
  cfg.paths.output = path.join(tmp, 'out');
  Object.assign(cfg.paths, over);
  return cfg;
}

/** A backend with no browser: each event's box is a fixed rectangle around its anchor; it counts its shots. */
function fakeBackend(boxOf) {
  const calls = { shoot: 0, open: 0 };
  return {
    calls,
    name: 'fake',
    async open() {
      calls.open++;
      let events = [];
      return {
        load: async (html) => { events = [...html.matchAll(/class="ev" id="([^"]+)"/g)].map((m) => m[1]); },
        measure: async () => Object.fromEntries(events.map((id) => [id, boxOf(id)])),
        shoot: async () => { calls.shoot++; throw new Error('the fake backend draws nothing'); },
        close: async () => {},
      };
    },
  };
}

beforeAll(() => {
  makeDemo();
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-overlay-'));
}, LONG);
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

describe('text styles: the pack read for a frame', () => {
  const info = () => readTextPack(STYLE);

  it('picks the exact size, else the orientation, and scales pixels with the frame', () => {
    const { pack } = info();
    expect(keyIn(pack.shapes, 1080, 1920)).toBe('vertical');
    expect(keyIn({ '1080x1920': 1, vertical: 1 }, 1080, 1920)).toBe('1080x1920');
    expect(keyIn(pack.shapes, 1000, 1000)).toBe(null);
    const f = frameOf(pack, 540, 960);
    expect([f.key, f.sx, f.sy, f.s]).toEqual(['vertical', 0.5, 0.5, 0.5]);
    expect(() => frameOf(pack, 800, 800)).toThrow(/no entry for 800x800 \(nor square\)/);
    const { events } = titleEvents(readEdit('edit'), info(), f);
    expect(events[0].lines[0].size).toBe(32);
    expect([events[0].x, events[0].y]).toEqual([270, 350]);
  });

  it('intersects the safe rectangles of several platforms and adds up their keep-outs', () => {
    const { pack } = info();
    const f = frameOf(pack, 1080, 1920);
    expect(safeArea(pack, f).rect).toEqual([60, 230, 1020, 1440]);
    const both = safeArea(pack, f, ['instagram_reels', 'youtube_shorts']);
    expect(both.rect).toEqual([48, 260, 1032, 1400]);
    expect(both.avoid).toEqual([[940, 900, 1080, 1920], [930, 860, 1080, 1920]]);
    const odd = safeArea(pack, f, ['fax']);
    expect(odd.platforms).toEqual(['default']);
    expect(odd.notes[0]).toMatch(/no safe area for fax/);
  });

  it('fades in and out over its frames, never fully clear inside the event; whole is always 1', () => {
    expect(fadeAlpha(0, 30, 'whole', 5)).toBe(1);
    const a = Array.from({ length: 20 }, (_, k) => fadeAlpha(k, 20, 'fade', 4));
    expect(a[0]).toBeCloseTo(0.2);
    expect(a[3]).toBeCloseTo(0.8);
    expect(a.slice(4, 16).every((v) => v === 1)).toBe(true);
    expect(a.every((v) => v > 0)).toBe(true);
    expect(a).toEqual([...a].reverse());
  });

  it('knows which cuts an event crosses: inside a hard cut, any overlap of a transition, never the frame-0 entry', () => {
    const cuts = [{ at: 0, type: 'dip_black', frames: 6 }, { at: 90, type: 'smash', frames: 0 }, { at: 172, type: 'dissolve', frames: 8 }];
    expect(crossedCuts(0, 60, cuts)).toEqual([]);
    expect(crossedCuts(60, 120, cuts).map((c) => c.at)).toEqual([90]);
    expect(crossedCuts(90, 150, cuts)).toEqual([]); // starts on the cut
    expect(crossedCuts(60, 90, cuts)).toEqual([]); // ends on it
    expect(crossedCuts(175, 200, cuts).map((c) => c.at)).toEqual([172]); // starts inside the dissolve
    expect(crossedCuts(180, 200, cuts)).toEqual([]);
    expect(crossedCuts(150, 173, cuts).map((c) => c.at)).toEqual([172]);
  });

  it('lets text run across a seam but still refuses it across a real cut', () => {
    const edit = readEdit('edit');
    edit.text = [{ text: 'across', at: 80, out: 100, style: 'location' }];
    edit.cards = [];
    const f = frameOf(info().pack, 1080, 1920);
    expect(titleEvents(edit, info(), f).errors).toEqual(['text[0] (frames 80..99) crosses the smash at frame 90: text never runs across a cut']);
    edit.clips[1].cut = 'seam';
    expect(titleEvents(edit, info(), f).errors).toEqual([]);
    edit.text = [{ text: 'across', at: 160, out: 190, style: 'location' }];
    expect(titleEvents(edit, info(), f).errors).toEqual(['text[0] (frames 160..189) crosses the dissolve at frame 172 (8 frames): text never runs across a cut']);
  });

  it('refuses unknown styles and cards, line limits, cuts, short fades and empty lines, each naming its event', () => {
    const edit = readEdit('edit');
    edit.text = [
      { text: 'ok', at: 10, out: 60, style: 'nope' },
      { text: 'a\nb', at: 10, out: 60, style: 'line' },
      { text: 'x'.repeat(29), at: 10, out: 60, style: 'line' },
      { text: 'cut', at: 80, out: 100, style: 'location' },
      { text: 'short', at: 10, out: 20, style: 'line' },
      { text: 'one\n ', at: 100, out: 150, style: 'location' },
    ];
    edit.cards = [{ card: 'logo', at: 260, out: 300 }];
    const { events, errors } = titleEvents(edit, info(), frameOf(info().pack, 1080, 1920));
    expect(events.map((e) => e.id)).toEqual(['text[1]', 'text[2]', 'text[3]', 'text[4]', 'text[5]']);
    expect(errors).toEqual([
      'text[0]: style nope is not a text style of the pack (line, location, subtitle)',
      'text[1] (frames 10..59) "a / b" has 2 lines, style line allows 1',
      'text[2] (frames 10..59) line 1 "xxxxxxxxxxxxxxxxxxxxxxxxxxxxx" has 29 characters, style line allows 28',
      'text[3] (frames 80..99) crosses the smash at frame 90: text never runs across a cut',
      'text[4] (frames 10..19) lasts 10 frames, its fade of 5 in and out needs at least 11',
      'text[5] (frames 100..149) line 2 is empty',
      'cards[0]: card logo is not a card of the pack (end)',
    ]);
  });

  it('measures boxes against the safe rectangle and the keep-outs, naming the side and the pixels', () => {
    const { pack } = info();
    const safe = safeArea(pack, frameOf(pack, 1080, 1920));
    const ev = [{ id: 'text[0]', kind: 'text', text: 'a' }, { id: 'text[1]', kind: 'text', text: 'b' }, { id: 'cards[0]', kind: 'card', card: 'end' }];
    const errs = boxErrors(ev, { 'text[0]': { x0: 100, y0: 300, x1: 900, y1: 400 }, 'text[1]': { x0: 20, y0: 1400, x1: 600, y1: 1500 }, 'cards[0]': { x0: 800, y0: 1000, x1: 1000, y1: 1100 } }, safe);
    expect(errs).toEqual([
      'text[1] "b": its box 20..600 x 1400..1500 leaves the safe rectangle 60..1020 x 230..1440 of default by 40 px left, 60 px bottom',
      'cards[0] card end: its box 800..1000 x 1000..1100 enters the keep-out 940..1080 x 900..1920 of default',
    ]);
  });

  it('keys a rendered set by its events, cuts and pack, so a change makes it stale', () => {
    const edit = readEdit('edit');
    const k = titlesKey(edit, info(), []);
    expect(titlesKey(readEdit('edit'), info(), [])).toBe(k);
    const moved = readEdit('edit');
    moved.text[0].at += 1;
    expect(titlesKey(moved, info(), [])).not.toBe(k);
    const recut = readEdit('edit');
    recut.clips[0].out -= 2;
    expect(titlesKey(recut, info(), [])).not.toBe(k);
    expect(titlesKey(edit, info(), ['x'])).not.toBe(k);
    expect(titlesKey(edit, readTextPack(STYLE_B), [])).not.toBe(k);
  });

  it('crops ink to even pixels and scales only the alpha of a fade frame', () => {
    const W = 8, H = 6;
    const px = Buffer.alloc(W * H * 4);
    for (const [x, y] of [[3, 1], [4, 3]]) { const o = (y * W + x) * 4; px[o] = 200; px[o + 3] = 250; }
    const ink = inkBox(px, W, H);
    expect(ink).toEqual({ x0: 3, y0: 1, x1: 5, y1: 4 });
    expect(evenBox(ink, W, H)).toEqual({ x0: 2, y0: 0, x1: 6, y1: 4, w: 4, h: 4 });
    expect(inkBox(Buffer.alloc(16), 2, 2)).toBe(null);
    const half = cropRgba(px, W, evenBox(ink, W, H), 0.5);
    const o = (1 * 4 + 1) * 4;
    expect([half[o], half[o + 3]]).toEqual([200, 125]);
  });
});

describe('the composite measure', () => {
  const W = 8, H = 4;
  const frame = () => { const b = Buffer.alloc((W * H * 3) / 2, 100); return b; };

  it('passes a title that changes only pixels under its alpha, and catches any change outside it', () => {
    const alpha = Buffer.alloc(W * H);
    alpha[1 * W + 2] = 255; // one pixel: its 2x2 chroma block is (1, 0)
    const before = frame(), after = frame();
    after[1 * W + 2] = 250; // luma under the alpha
    after[W * H + 1] = 30; // U of the block under the alpha
    let d = compositeDiff(before, after, alpha, W, H);
    expect(d).toMatchObject({ max: 0, inside: 1, changed_inside: 1, outside: W * H - 1 });
    after[0] = 101; // luma outside
    after[W * H + 2] = 103; // U of a clear block
    d = compositeDiff(before, after, alpha, W, H);
    expect([d.max_y, d.max_uv, d.max]).toEqual([1, 3, 3]);
  });

  it('taps each title at its first, middle and last frame and builds the alpha of a frame from its layers', () => {
    expect(tapFrames([{ at: 10, out: 20 }, { at: 19, out: 22 }])).toEqual([10, 14, 19, 20, 21]);
    const layer = { at: 5, out: 9, kind: 'video', x: 2, y: 1, w: 2, h: 2, file: 'x' };
    const a = frameAlpha([layer], 6, 6, 4, (l, k) => Buffer.from([k, k, k, 9]));
    expect(a[1 * 6 + 2]).toBe(1);
    expect(a[2 * 6 + 3]).toBe(9);
    expect(frameAlpha([layer], 9, 6, 4, () => { throw new Error('not shown'); }).every((v) => v === 0)).toBe(true);
  });
});

describe('the overlay code holds no look', () => {
  it('has 0 hard-coded font sizes or positions in the overlay renderer', () => {
    const files = ['overlay.mjs', 'overlay_page.mjs', 'textstyle.mjs'].map((f) => path.join(PKG, 'src', f));
    const PATTERNS = [/\b[1-9]\d*(?:\.\d+)?px\b/, /font-?size\s*[:=]\s*['"`]?[1-9]/i, /\b(?:top|left|right|bottom|width|height|size|x|y)\s*:\s*[1-9]/, /\bfont\s*:\s*['"`]?\d/];
    const hits = [];
    for (const f of files) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (PATTERNS.some((p) => p.test(l))) hits.push(`${path.basename(f)}:${i + 1}: ${l.trim()}`); });
    }
    console.log(`overlay: ${hits.length} hard-coded font sizes or positions in ${files.map((f) => path.basename(f)).join(', ')} (grep ${PATTERNS.map(String).join(' ')})`);
    expect(hits).toEqual([]);
  });

  it('draws the page from the laid-out events only: another pack gives other sizes, places and fonts', () => {
    const edit = readEdit('edit');
    const a = readTextPack(STYLE), b = readTextPack(STYLE_B);
    const ea = titleEvents(edit, a, frameOf(a.pack, 1080, 1920)).events;
    const eb = titleEvents(edit, b, frameOf(b.pack, 1080, 1920)).events;
    const htmlA = pageHtml({ W: 1080, H: 1920, events: ea, fonts: a.pack.fonts, fontDir: a.dir });
    const htmlB = pageHtml({ W: 1080, H: 1920, events: eb, fonts: b.pack.fonts, fontDir: b.dir });
    expect(htmlA).toMatch(/font-size:64px/);
    expect(htmlB).toMatch(/font-size:44px/);
    expect(htmlB).toMatch(/Pack B Mono/);
    expect(htmlB).not.toMatch(/Demo Sans/);
    expect(ea.map((e) => [e.x, e.y])).not.toEqual(eb.map((e) => [e.x, e.y]));
  });
});

describe('cutroom overlay on the demo project', () => {
  it('refuses the 3 bad events by name before a frame is drawn (fake backend: no shot taken)', async () => {
    const backend = fakeBackend((id) => (id === 'text[0]' ? { x0: -21, y0: 664, x1: 1101, y1: 736 } : { x0: 400, y0: 600, x1: 600, y1: 660 }));
    const err = await renderTitles({ cfg: config(), piece: 'titles01', editFile: path.join(PIECE, 'edit_bad.json'), backend }).catch((e) => e);
    expect(err).toBeInstanceOf(OverlayRefusal);
    expect(err.lines.map((l) => l.split(' ')[0])).toEqual(['text[0]', 'text[1]', 'text[2]']);
    expect(backend.calls.shoot).toBe(0);
  });

  it('lays every event inside its safe rectangle in both shapes (boxes printed) and refuses the bad edit in the browser', async () => {
    for (const name of ['edit', 'edit_wide']) {
      const r = await renderTitles({ cfg: config(), piece: 'titles01', editFile: path.join(PIECE, `${name}.json`) });
      const rect = r.safe.rect;
      console.log(`overlay ${r.shape}: safe ${r.safe.platforms.join('+')} ${rect[0]}..${rect[2]} x ${rect[1]}..${rect[3]}; ${r.seconds.render.toFixed(1)} s, procs ${JSON.stringify(r.processes)}`);
      for (const e of r.events) {
        console.log(`  ${e.id.padEnd(8)} box ${fmtBox(e.box).padEnd(26)} ink ${fmtBox(e.ink).padEnd(26)} clip ${e.clip.kind} ${e.clip.w}x${e.clip.h}`);
        for (const b of [e.box, e.ink]) {
          expect(b.x0 >= rect[0] && b.y0 >= rect[1] && b.x1 <= rect[2] && b.y1 <= rect[3], `${r.shape} ${e.id}`).toBe(true);
          for (const a of r.safe.avoid) expect(b.x1 <= a[0] || b.x0 >= a[2] || b.y1 <= a[1] || b.y0 >= a[3], `${e.id} keep-out`).toBe(true);
        }
        expect(fs.existsSync(e.clip.file)).toBe(true);
      }
      expect(r.events.map((e) => e.id)).toEqual(['text[0]', 'text[1]', 'text[2]', 'cards[0]']);
      expect(r.processes.browser).toBe(1);
    }
    const err = await renderTitles({ cfg: config(), piece: 'titles01', editFile: path.join(PIECE, 'edit_bad.json') }).catch((e) => e);
    expect(err).toBeInstanceOf(OverlayRefusal);
    console.log(`overlay: the bad edit is refused before rendering:\n  ${err.lines.join('\n  ')}`);
    expect(err.lines).toHaveLength(3);
    expect(err.lines[0]).toMatch(/^text\[0\] "WE MOVE WHEN THE WORLD WAITS": its box .* leaves the safe rectangle/);
    expect(err.lines[1]).toMatch(/^text\[1\] \(frames 60\.\.119\) crosses the smash at frame 90/);
    expect(err.lines[2]).toMatch(/^text\[2\] .* has 2 lines, style line allows 1/);
  }, LONG);

  it('writes a fade as every frame with its alpha, and a whole reveal as one still', () => {
    const m = JSON.parse(fs.readFileSync(path.join(tmp, 'out', 'titles', 'titles01', 'titles01_1080x1920.titles.json'), 'utf8'));
    const fade = m.events.find((e) => e.id === 'text[0]');
    const whole = m.events.find((e) => e.id === 'text[1]');
    expect(whole.clip.kind).toBe('image');
    expect(pngSize(fs.readFileSync(whole.clip.file))).toEqual({ w: whole.clip.w, h: whole.clip.h });
    expect(fade.clip.kind).toBe('video');
    const maxAlpha = (k) => Math.max(...run('ffmpeg', ['-v', 'error', '-i', fade.clip.file, '-vf', `select=eq(n\\,${k}),format=rgba,alphaextract`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']));
    const len = fade.out - fade.at;
    const got = [0, 2, 5, 30, len - 1].map(maxAlpha);
    console.log(`overlay: text[0] fade of ${fade.fade_frames} frames, max alpha at frames 0, 2, 5, 30, ${len - 1}: ${got.join(' ')}`);
    expect(got).toEqual([0, 2, 5, 30, len - 1].map((k) => Math.round(255 * fadeAlpha(k, len, 'fade', fade.fade_frames))));
  }, LONG);

  it('a second style pack changes the look with 0 code changes', async () => {
    const r = await renderTitles({ cfg: config({ style: STYLE_B, output: path.join(tmp, 'out_b') }), piece: 'titles01' });
    const a = JSON.parse(fs.readFileSync(path.join(tmp, 'out', 'titles', 'titles01', 'titles01_1080x1920.titles.json'), 'utf8'));
    const lines = r.events.map((e, i) => `  ${e.id.padEnd(8)} pack A ${fmtBox(a.events[i].box).padEnd(26)} pack B ${fmtBox(e.box)}`);
    console.log(`overlay: one edit, two style packs, the same code:\n${lines.join('\n')}`);
    r.events.forEach((e, i) => expect(e.box, e.id).not.toEqual(a.events[i].box));
    expect(r.events.every((e) => e.reveal === 'whole' && e.clip.kind === 'image')).toBe(true);
    // the location title (a still in both): pack B's ink is yellow (#FFD400), pack A's near white (#F2EFE9)
    const rgba = (f) => run('ffmpeg', ['-v', 'error', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
    const solid = (buf) => { for (let i = 0; i < buf.length; i += 4) if (buf[i + 3] === 255) return [...buf.subarray(i, i + 3)]; return null; };
    expect(solid(rgba(r.events[1].clip.file))).toEqual([255, 212, 0]);
    expect(solid(rgba(a.events[1].clip.file))).toEqual([242, 239, 233]);
  }, LONG);

  it('the assembly lays the titles over the cut and leaves the plate unchanged outside their alpha, in both shapes', async () => {
    for (const name of ['edit', 'edit_wide']) {
      const r = await assemble({ cfg: config(), piece: 'titles01', editFile: path.join(PIECE, `${name}.json`) });
      const C = r.titles.composite;
      console.log(`assemble ${r.shape} with titles: composite max difference ${C.max} of 255 outside the alpha over ${C.frames.length} tapped frames (${C.frames.map((f) => f.frame).join(' ')}), ${C.changed_inside} pixels changed under it; sheet ${r.titles.sheet.size.join('x')} ${r.titles.sheet.file}`);
      expect(r.titles.status).toBe('ok');
      expect(C.max).toBeLessThan(1);
      expect(C.changed_inside).toBeGreaterThan(1000);
      expect(r.check.cuts_on_frame).toBe(r.check.cuts_measured);
      // P2X-014: the measures read the picture under the titles, not a frame the card field masks to nothing
      expect(r.check).toMatchObject({ picture: 'clean', analysed_share: 1 });
      expect(r.check.cuts_measured).toBeGreaterThan(0);
      expect(fs.existsSync(r.files.clean)).toBe(true);
      expect(pngSize(fs.readFileSync(r.titles.sheet.file)).w).toBeLessThanOrEqual(1600);
    }
  }, LONG);

  it('refuses stale titles and notes missing ones', async () => {
    const cfg = config();
    const edit = readEdit('edit');
    expect(readTitles({ output: cfg.paths.output, styleDir: cfg.paths.style, piece: 'titles01', edit }).status).toBe('ok');
    const changed = path.join(tmp, 'edit_changed.json');
    edit.text[0].text = 'Roof to the street';
    for (const c of edit.clips) c.source = path.resolve(PIECE, c.source);
    fs.writeFileSync(changed, JSON.stringify(edit));
    const err = await assemble({ cfg, piece: 'titles01', editFile: changed }).catch((e) => e);
    expect(err).toBeInstanceOf(Refusal);
    expect(err.lines[0]).toMatch(/^titles: .*titles01_1080x1920\.titles\.json is stale .*run cutroom overlay titles01/);
    const none = config({ output: path.join(tmp, 'out_none') });
    expect(readTitles({ output: none.paths.output, styleDir: none.paths.style, piece: 'titles01', edit }).status).toBe('missing');
  }, LONG);
});

describe('cutroom overlay command line', () => {
  it('prints the usage and exits 2 on a wrong flag or a missing piece', async () => {
    const { main } = await import('../bin/cutroom.mjs');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await main(['overlay', 'titles01', '--bogus', 'x'])).toBe(2);
      expect(err.mock.calls[0][0]).toMatch(/unknown flag --bogus[\s\S]*cutroom overlay <piece> \[--edit <file>\] \[--platform <p,...>\]/);
      expect(await main(['overlay'])).toBe(2);
      expect(err.mock.calls[1][0]).toMatch(/overlay takes 1 argument, got 0/);
    } finally {
      err.mockRestore();
    }
  });
});
