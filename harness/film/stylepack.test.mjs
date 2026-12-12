// Kalesh's style pack (P2-492): the real pack against the owner's numbers (read only), each owner row refusing a
// changed number, the keyed card against its upload, the proof's measuring logic and the command's usage. Nothing here
// writes harness state or reports: changed copies live in a temp folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { checkPack, ownerRows, cardRows, placeRows, safeRows, fieldFrames, diffBox, parseArgs, proofEdit, main, PROOF, STYLE, CARD, WORDMARK, SFX, OWNER } from './stylepack.mjs';
import { readTextPack } from '../../cutroom/src/textstyle.mjs';
import { validate } from '../../cutroom/src/schemas.mjs';

let tmp;
beforeAll(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-stylepack-')); });
afterAll(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });
const pack = () => JSON.parse(JSON.stringify(readTextPack(STYLE).pack));
const failed = (rows) => rows.filter((r) => !r.ok).map((r) => r.row);

describe('the Kalesh style pack', () => {
  it('resolves through pack.json to the one source and passes every row', () => {
    const rows = checkPack();
    expect(failed(rows)).toEqual([]);
    expect(rows.map((r) => r.row)).toEqual(expect.arrayContaining(['pack', 'text styles', 'title place', 'subtitle', 'safe 9:16', 'end card', 'card source', 'card fringe', 'sound map']));
    expect(readTextPack(STYLE).file).toMatch(/game\/data\/cine\/text_styles\.json$/);
    expect(SFX).toHaveLength(9);
  });

  it('every owner number refuses a change', () => {
    const cases = [
      ['title place', (p) => { p.styles.location.place.vertical.x = 980; }],
      ['title sizes', (p) => { p.styles.location.lines[1].size = 20; }],
      ['title fonts', (p) => { p.fonts.sans_semibold.family = 'Inter'; }],
      ['title whole', (p) => { p.styles.location.reveal = 'fade'; }],
      ['subtitle', (p) => { p.styles.subtitle.place.vertical.y = 1450; }],
      ['subtitle', (p) => { delete p.styles.subtitle.box; }],
      ['hook box', (p) => { p.styles.hook.box = { colour: 'rgba(0,0,0,0.4)', pad: [10, 10] }; }],
      ['safe 9:16', (p) => { p.shapes.vertical.safe.default.rect[1] = 200; }],
      ['safe 9:16', (p) => { p.shapes.vertical.safe.default.avoid = []; }],
      ['safe cover', (p) => { p.shapes.vertical.safe.cover.rect[3] = 1800; }],
      ['end card', (p) => { p.cards.end.hold_s = 1.0; }],
      ['end card', (p) => { p.cards.end.field = '#D5D5D5'; }],
    ];
    for (const [row, change] of cases) {
      const p = pack();
      change(p);
      expect(failed(ownerRows(p)), row).toContain(row);
    }
    expect(failed(ownerRows(pack()))).toEqual([]);
  });

  it('the card must be the keyed owner upload as it is now', () => {
    expect(failed(cardRows(CARD, WORDMARK))).toEqual([]);
    const changed = path.join(tmp, 'keyart_kalesh_wordmark.webp');
    fs.writeFileSync(changed, Buffer.concat([fs.readFileSync(WORDMARK), Buffer.from([0])]));
    expect(failed(cardRows(CARD, changed))).toEqual(['card source']);
    expect(cardRows(path.join(tmp, 'none.png'), WORDMARK)).toEqual([expect.objectContaining({ row: 'card key', ok: false })]);
  });
});

describe('the proof render logic', () => {
  it('its edit lists pass the edit schema: the hook on screen by 0.5 s, no event across a cut, the end card 1.2 s', () => {
    const e = proofEdit('style_proof_v', '1080x1920', '../../plates/plate_v.mp4');
    expect(validate('edit', e)).toEqual({ ok: true, errors: [] });
    const hook = e.text.find((t) => t.style === 'hook');
    expect(hook.at / PROOF.fps).toBeLessThanOrEqual(0.5);
    expect(e.cards[0].out - e.cards[0].at).toBe(1.2 * PROOF.fps);
    expect(e.text.length).toBeLessThanOrEqual(3);
  });

  it('judges the owner positions within 2 px, and fails at 3', () => {
    const p = pack();
    const ev = (dx, dy) => [
      { id: 'text[1]', kind: 'text', style: 'location', box: { x0: 760 + dx, y0: 270 + dy, x1: 990 + dx, y1: 372 + dy } },
      { id: 'text[2]', kind: 'text', style: 'subtitle', box: { x0: 313 + dx, y0: 1356 + dy, x1: 767 + dx, y1: 1420 + dy } },
      { id: 'text[0]', kind: 'text', style: 'hook', box: { x0: 174 + dx, y0: p.styles.hook.place.vertical.y - 26 + dy, x1: 906 + dx, y1: p.styles.hook.place.vertical.y + 26 + dy } },
      { id: 'cards[0]', kind: 'card', card: 'end', box: { x0: 160 + dx, y0: 725 + dy, x1: 920 + dx, y1: 1075 + dy } },
    ];
    expect(placeRows(ev(0, 0), p).every((r) => r.ok)).toBe(true);
    expect(placeRows(ev(2, -2), p).every((r) => r.ok)).toBe(true);
    expect(placeRows(ev(3, 0), p).filter((r) => !r.ok).map((r) => r.id)).toEqual(['text[1]', 'text[2]', 'text[0]', 'cards[0]']);
    expect(placeRows(ev(0, 3), p).filter((r) => !r.ok).map((r) => r.id)).toEqual(['text[1]', 'text[2]', 'text[0]', 'cards[0]']);
    expect(OWNER.tolPx).toBe(2);
  });

  it('checks box and ink against the safe rectangle and its keep-out; a field card by its image box', () => {
    const safe = { rect: [60, 230, 1020, 1440], avoid: [[940, 900, 1080, 1920]] };
    const inside = { id: 'a', kind: 'text', style: 'hook', box: { x0: 100, y0: 800, x1: 900, y1: 850 }, ink: { x0: 102, y0: 802, x1: 898, y1: 848 } };
    const keep = { ...inside, id: 'b', box: { x0: 100, y0: 950, x1: 945, y1: 1000 }, ink: { x0: 100, y0: 950, x1: 945, y1: 1000 } };
    const high = { ...inside, id: 'c', box: { x0: 100, y0: 200, x1: 300, y1: 260 }, ink: { x0: 100, y0: 229, x1: 300, y1: 260 } };
    const field = { id: 'd', kind: 'card', card: 'end', field: '#0B0B0C', box: { x0: 160, y0: 725, x1: 920, y1: 1075 }, ink: { x0: 0, y0: 0, x1: 1080, y1: 1920 } };
    expect(safeRows([inside, keep, high, field], safe).map((r) => r.ok)).toEqual([true, false, false, true]);
  });

  it('counts the end card frames by the field in the top band, and finds the ink of a difference', () => {
    const w = 4, h = 20;
    const frame = (v) => Buffer.alloc(w * h, v);
    const gray = (n, at) => ({ w, h, frames: Array.from({ length: 60 }, (_, k) => frame(k >= at && k < at + n ? 11 : 140)) });
    expect(fieldFrames(gray(36, 10), 11)).toHaveLength(36);
    expect(fieldFrames(gray(35, 10), 11)).toHaveLength(35);
    expect(fieldFrames(gray(0, 10), 11)).toHaveLength(0);
    const a = Buffer.alloc(10 * 10 * 3, 50), b = Buffer.from(a);
    expect(diffBox(a, b, 10, 10)).toBe(null);
    b[(3 * 10 + 4) * 3] = 200; b[(6 * 10 + 7) * 3 + 2] = 0;
    expect(diffBox(a, b, 10, 10)).toEqual({ x0: 4, y0: 3, x1: 8, y1: 7 });
  });
});

describe('the command', () => {
  it('parses its commands and refuses a wrong flag, a missing --plates and an unknown command', () => {
    expect(parseArgs(['check'])).toEqual({ cmd: 'check', flags: {} });
    expect(parseArgs(['proof', '--plates', 'x', '--out=y'])).toEqual({ cmd: 'proof', flags: { plates: 'x', out: 'y' } });
    expect(parseArgs(['--help']).cmd).toBe('help');
    expect(parseArgs(['check', '--plates', 'x']).error).toBe('unknown flag --plates for check');
    expect(parseArgs(['proof']).error).toBe('proof needs --plates <dir>');
    expect(parseArgs(['render']).error).toBe('unknown command render');
    expect(parseArgs(['key', 'extra']).error).toBe('key takes no argument, got extra');
    expect(parseArgs(['proof', '--plates']).error).toBe('flag --plates needs a value');
    expect(parseArgs([]).error).toBe('no command');
  });

  it('a wrong flag prints the usage and exits 2; --help prints it and exits 0', async () => {
    const out = [], err = [];
    const [log, error] = [console.log, console.error];
    console.log = (m) => out.push(String(m)); console.error = (m) => err.push(String(m));
    try {
      expect(await main(['check', '--bogus', '1'])).toBe(2);
      expect(err.join('\n')).toMatch(/unknown flag --bogus for check[\s\S]*node harness\/film\/stylepack\.mjs proof --plates <dir>/);
      expect(await main(['--help'])).toBe(0);
      expect(out.join('\n')).toMatch(/^Kalesh's style pack/);
    } finally { console.log = log; console.error = error; }
  });
});
