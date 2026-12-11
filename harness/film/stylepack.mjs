#!/usr/bin/env node
// Kalesh's style pack for the film package (P2-492): the checks of the owner's text rules (harness/design/REELS.md
// "Text rules") against the one source game/data/cine/text_styles.json, the keyed wordmark end card, and the proof
// render on the golden street plate.
//   node harness/film/stylepack.mjs check [--style <dir>]
//        the pack resolves (harness/film/style/pack.json), the text styles hold the owner's numbers (title 30 px and
//        26 px top right at x 990, y 270; subtitle 34 px in a square box, bottom edge above y 1440; the safe area on
//        1080x1920; no box or shadow behind a title), the end card is the keyed owner wordmark (its record matches the
//        upload and the card file) on a dark field for 1.2 s, the sound map names the nine sfx_reel_* files and each
//        is there. Exit 1 on any failed row
//   node harness/film/stylepack.mjs key
//        keys the owner's wordmark (public/assets/keyart/keyart_kalesh_wordmark.webp) into the card
//        harness/film/style/cards/kalesh_wordmark.png with cutroom key; refused at 0.5 % light fringe or more
//   node harness/film/stylepack.mjs proof --plates <dir> [--out <dir>] [--style <dir>]
//        the test render: the 9:16 and 16:9 stills of <dir> (reel.mjs scout of harness/film/style/proof/
//        golden_plate.storyboard.json: market_fp_n_k0_v.jpg and _h.jpg) become 9 s plates; the hook line (frame 0),
//        the location title, the subtitle and the end card are drawn by cutroom overlay and laid on by cutroom
//        assemble into <out> (default harness/reports/film/p2_492/proof). Prints each event's box against the owner
//        position (within 2 px) in 9:16 and against the safe rectangle in 16:9, the ink seen in the master, the end
//        card's frames (1.2 s within one frame), the card's fringe and the phone sheets (390 px wide). Exit 1 when a
//        line fails
//   node harness/film/stylepack.mjs --help
// A wrong flag or command prints this text and exits 2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { stylePack } from '../../cutroom/src/stylepack.mjs';
import { readTextPack, frameOf, safeArea } from '../../cutroom/src/textstyle.mjs';
import { readSoundMap } from '../../cutroom/src/mix.mjs';
import { listLooks } from '../../cutroom/src/finish.mjs';
import { keyFile, fringe, recordPath, readImageRgba, KeyRefusal, MAX_FRINGE_PCT } from '../../cutroom/src/key.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const STYLE = path.join(ROOT, 'harness', 'film', 'style');
export const WORDMARK = path.join(ROOT, 'public', 'assets', 'keyart', 'keyart_kalesh_wordmark.webp');
export const CARD = path.join(STYLE, 'cards', 'kalesh_wordmark.png');
export const SFX = ['auto_passby', 'birds_morning', 'city_ambience', 'engine_passby', 'impact', 'night_crickets', 'riser', 'whoosh', 'wind_high'].map((s) => `sfx_reel_${s}`);
/** The owner's numbers (REELS.md "Text rules", 1080x1920). */
export const OWNER = {
  title: { right: 990, top: 270, sizes: [30, 26, 26], fonts: [['Geist', 600], ['Geist', 500], ['Geist Mono', null]] },
  subtitle: { size: 34, font: ['Geist', 500], bottomMax: 1440, x: 540 },
  safe: { top: 230, bottom: 1920 - 480, rightKeep: [940, 900, 1080, 1920] },
  cover: [240, 1680],
  end: { hold_s: 1.2, maxFieldLuma: 40 },
  tolPx: 2,
};
const USAGE = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1)
  .filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
const COMMANDS = { check: ['style'], key: [], proof: ['plates', 'out', 'style'] };

/** argv to { cmd, flags } or { error }. */
export function parseArgs(argv) {
  const flags = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') return { cmd: 'help', flags };
    if (a.startsWith('-')) {
      const m = /^--([a-z]+)(?:=(.*))?$/.exec(a);
      if (!m) return { error: `unknown flag ${a}` };
      const v = m[2] !== undefined ? m[2] : argv[i + 1];
      if (v === undefined || (m[2] === undefined && v.startsWith('-'))) return { error: `flag --${m[1]} needs a value` };
      if (m[2] === undefined) i++;
      flags[m[1]] = v;
    } else words.push(a);
  }
  const [cmd, ...rest] = words;
  if (!cmd) return { error: 'no command' };
  if (!COMMANDS[cmd]) return { error: `unknown command ${cmd}` };
  if (rest.length) return { error: `${cmd} takes no argument, got ${rest.join(' ')}` };
  for (const f of Object.keys(flags)) if (!COMMANDS[cmd].includes(f)) return { error: `unknown flag --${f} for ${cmd}` };
  if (cmd === 'proof' && !flags.plates) return { error: 'proof needs --plates <dir>' };
  return { cmd, flags };
}

const luma = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
const sameRect = (a, b) => a && b && a.length === 4 && a.every((v, i) => v === b[i]);

/** The owner rows of a text styles pack: [{ row, ok, detail }]. Pure: the pack object only. */
export function ownerRows(pack) {
  const rows = [];
  const add = (row, ok, detail) => rows.push({ row, ok: !!ok, detail });
  const font = (id) => pack.fonts[id] || {};
  const loc = pack.styles.location;
  if (!loc) add('title', false, 'no location style');
  else {
    const sizes = loc.lines.map((l) => l.size);
    add('title sizes', sizes.join() === OWNER.title.sizes.join(), `lines ${sizes.join(', ')} px (owner ${OWNER.title.sizes.join(', ')})`);
    const faces = loc.lines.map((l) => [font(l.font).family, font(l.font).weight]);
    add('title fonts', OWNER.title.fonts.every(([fam, w], i) => faces[i] && faces[i][0] === fam && (w === null || faces[i][1] === w)), faces.map((f) => f.join(' ')).join(', '));
    const p = loc.place.vertical || {};
    add('title place', p.anchor === 'top-right' && p.x === OWNER.title.right && p.y === OWNER.title.top, `${p.anchor} at ${p.x}, ${p.y} (owner top right at ${OWNER.title.right}, ${OWNER.title.top})`);
    add('title whole', loc.reveal === 'whole' && !loc.box, `reveal ${loc.reveal}, ${loc.box ? 'a box' : 'no box'}`);
  }
  const subs = Object.entries(pack.styles).filter(([id]) => id.startsWith('subtitle'));
  add('subtitles', subs.length >= 1, subs.map(([id, s]) => `${id} ${s.colour || pack.colour}`).join(', ') || 'none');
  for (const [id, s] of subs) {
    const f = font(s.lines[0].font);
    const p = s.place.vertical || {};
    add(`${id}`, s.lines[0].size === OWNER.subtitle.size && f.family === OWNER.subtitle.font[0] && f.weight === OWNER.subtitle.font[1] && s.max_lines === 1
      && s.box && !/radius/.test(JSON.stringify(s.box)) && p.anchor === 'bottom' && p.x === OWNER.subtitle.x && p.y <= OWNER.subtitle.bottomMax,
    `${f.family} ${f.weight} ${s.lines[0].size} px, ${s.max_lines} line, box ${s.box ? s.box.colour : 'none'}, ${p.anchor} at ${p.x}, ${p.y} (bottom above ${OWNER.subtitle.bottomMax})`);
  }
  for (const [id, s] of Object.entries(pack.styles)) {
    if (!id.startsWith('subtitle') && s.box) add(`${id} box`, false, 'a box behind a title (REELS.md never list)');
  }
  const v = (pack.shapes.vertical || {}).safe || {};
  const d = v.default || {};
  add('safe 9:16', d.rect && d.rect[1] === OWNER.safe.top && d.rect[3] === OWNER.safe.bottom && (d.avoid || []).some((a) => sameRect(a, OWNER.safe.rightKeep)),
    `rect ${JSON.stringify(d.rect)}, keep-out ${JSON.stringify(d.avoid || [])} (owner: clear top ${OWNER.safe.top}, bottom from ${OWNER.safe.bottom}, right ${JSON.stringify(OWNER.safe.rightKeep)})`);
  add('safe cover', v.cover && v.cover.rect[1] >= OWNER.cover[0] && v.cover.rect[3] <= OWNER.cover[1], `cover ${JSON.stringify(v.cover && v.cover.rect)} (the middle 1080x1440: y ${OWNER.cover.join(' to ')})`);
  add('safe 16:9', !!(pack.shapes.wide && pack.shapes.wide.safe.default), JSON.stringify(pack.shapes.wide && pack.shapes.wide.safe.default.rect));
  const end = (pack.cards || {}).end;
  add('end card', end && end.hold_s === OWNER.end.hold_s && end.field && luma(end.field) <= OWNER.end.maxFieldLuma && end.reveal === 'whole',
    end ? `${end.image} on ${end.field} for ${end.hold_s} s, ${end.reveal}` : 'no end card');
  add('fonts', Object.values(pack.fonts).every((f) => /^Geist( Mono)?$/.test(f.family)), Object.values(pack.fonts).map((f) => `${f.family} ${f.weight}`).join(', '));
  return rows;
}

const sha1 = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');

/** The card's key record against the owner upload and the card file: [{ row, ok, detail }]. */
export function cardRows(cardFile, upload) {
  const rec = recordPath(cardFile);
  if (!fs.existsSync(cardFile) || !fs.existsSync(rec)) return [{ row: 'card key', ok: false, detail: `no keyed card at ${path.relative(ROOT, cardFile)}: run node harness/film/stylepack.mjs key` }];
  const r = JSON.parse(fs.readFileSync(rec, 'utf8'));
  const src = path.resolve(path.dirname(cardFile), r.source);
  const rows = [];
  rows.push({ row: 'card source', ok: src === path.resolve(upload) && fs.existsSync(upload) && r.source_sha1 === sha1(upload), detail: `${path.relative(ROOT, src)} ${r.source_sha1.slice(0, 10)} (the owner upload as it is now: ${fs.existsSync(upload) ? sha1(upload).slice(0, 10) : 'missing'})` });
  rows.push({ row: 'card file', ok: r.output_sha1 === sha1(cardFile), detail: `${path.relative(ROOT, cardFile)} ${r.size.join('x')} matches its record` });
  const img = readImageRgba(cardFile);
  const fr = fringe(img.rgba, img.W, img.H, r.bg);
  rows.push({ row: 'card fringe', ok: fr.fringe_pct < MAX_FRINGE_PCT, detail: `${fr.fringe} of ${fr.edge} edge pixels ${fr.tone} (${fr.fringe_pct}%, under ${MAX_FRINGE_PCT}%); a plain threshold key leaves ${r.naive_fringe_pct}%` });
  return rows;
}

/** Every check row of the pack in styleDir. */
export function checkPack(styleDir = STYLE, { upload = WORDMARK } = {}) {
  const rows = [];
  const sp = stylePack(styleDir);
  rows.push({ row: 'pack', ok: !sp.errors.length && !!sp.file, detail: sp.errors.join('; ') || `${path.relative(ROOT, sp.file || styleDir)}: text ${path.relative(ROOT, sp.text)}` });
  let info = null;
  try { info = readTextPack(styleDir); rows.push({ row: 'text styles', ok: true, detail: `${Object.keys(info.pack.styles).join(', ')}; cards ${Object.keys(info.pack.cards || {}).join(', ')}` }); } catch (e) { rows.push({ row: 'text styles', ok: false, detail: (e.lines || [e.message]).join('; ') }); }
  if (info) {
    rows.push(...ownerRows(info.pack));
    const end = (info.pack.cards || {}).end;
    if (end) rows.push(...cardRows(path.join(info.imageDir, end.image), upload));
  }
  const sm = readSoundMap(styleDir);
  const missing = SFX.filter((id) => !sm.map[id] || !fs.existsSync(sm.map[id]));
  rows.push({ row: 'sound map', ok: !sm.errors.length && !missing.length, detail: sm.errors.join('; ') || (missing.length ? `missing ${missing.join(', ')}` : `the nine reel effects (${Object.keys(sm.map).length} ids)`) });
  rows.push({ row: 'looks', ok: listLooks(styleDir).length > 0, detail: listLooks(styleDir).join(', ') || 'none' });
  rows.push({ row: 'music', ok: fs.existsSync(sp.music), detail: path.relative(ROOT, sp.music) });
  return rows;
}

// ---------- the proof render ----------

/** The proof timeline at 30 fps: the hook from frame 0, the location title, the subtitle, then the end card. */
export const PROOF = {
  fps: 30, frames: 270,
  text: [
    { text: 'Purani Dilli never sleeps.', at: 0, out: 66, style: 'hook' },
    { text: 'Chandni Chowk\nPurani Dilli\n3:00 PM', at: 72, out: 147, style: 'location' },
    { text: 'Chalo bhaiya, Lal Qila tak.', at: 153, out: 228, style: 'subtitle' },
  ],
  cards: [{ card: 'end', at: 234, out: 270 }],
};

/** The edit list of a proof piece over its plate. */
export function proofEdit(piece, shape, plate) {
  return { piece, stage: 'cut', fps: PROOF.fps, shape, clips: [{ source: plate, in: 0, out: PROOF.frames, cut: 'cut' }], text: PROOF.text, cards: PROOF.cards };
}

const within = (a, b, tol = OWNER.tolPx) => Math.abs(a - b) <= tol;
const inRect = (b, r) => b.x0 >= r[0] && b.y0 >= r[1] && b.x1 <= r[2] && b.y1 <= r[3];
const meets = (b, r) => b.x0 < r[2] && b.x1 > r[0] && b.y0 < r[3] && b.y1 > r[1];

/**
 * The owner position rows of a vertical titles manifest's events: the hook centred where the pack puts it, the title's
 * box right edge at 990 and top at 270, the subtitle centred on 540 with its bottom where the pack puts it and above
 * 1440. Each within tolPx. pack: the text styles. Returns [{ id, what, ok, want, got }].
 */
export function placeRows(events, pack, tol = OWNER.tolPx) {
  const rows = [];
  for (const e of events) {
    const b = e.box;
    if (e.kind === 'card') {
      const p = pack.cards[e.card].place.vertical;
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      rows.push({ id: e.id, what: `card ${e.card} centre`, ok: within(cx, p.x, tol) && within(cy, p.y, tol), want: `${p.x}, ${p.y}`, got: `${cx}, ${cy}` });
      continue;
    }
    if (e.style === 'location') rows.push({ id: e.id, what: 'title right, top', ok: within(b.x1, OWNER.title.right, tol) && within(b.y0, OWNER.title.top, tol), want: `${OWNER.title.right}, ${OWNER.title.top}`, got: `${b.x1}, ${b.y0}` });
    else if (e.style.startsWith('subtitle')) {
      const p = pack.styles[e.style].place.vertical;
      const cx = (b.x0 + b.x1) / 2;
      rows.push({ id: e.id, what: 'subtitle centre, bottom', ok: within(cx, OWNER.subtitle.x, tol) && within(b.y1, p.y, tol) && b.y1 <= OWNER.subtitle.bottomMax, want: `${OWNER.subtitle.x}, ${p.y} (<= ${OWNER.subtitle.bottomMax})`, got: `${cx}, ${b.y1}` });
    } else {
      const p = pack.styles[e.style].place.vertical;
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      rows.push({ id: e.id, what: `${e.style} centre`, ok: within(cx, p.x, tol) && within(cy, p.y, tol), want: `${p.x}, ${p.y}`, got: `${cx}, ${cy}` });
    }
  }
  return rows;
}

/** Each event's box and ink inside the safe rectangle and out of its keep-outs. safe: { rect, avoid }. */
export function safeRows(events, safe, inkOf = (e) => e.ink) {
  return events.map((e) => {
    const boxes = [['box', e.box], ...(e.field ? [] : [['ink', inkOf(e)]])].filter(([, b]) => b);
    const ok = boxes.every(([, b]) => inRect(b, safe.rect) && !safe.avoid.some((a) => meets(b, a)));
    return { id: e.id, what: e.kind === 'card' ? `card ${e.card}` : e.style, ok, got: boxes.map(([k, b]) => `${k} ${b.x0}..${b.x1} x ${b.y0}..${b.y1}`).join(', ') };
  });
}

/** The frames whose top band is the dark field: luma rows of a gray frame list ({ w, h, frames }). */
export function fieldFrames(gray, fieldLuma, tol = 6) {
  const out = [];
  gray.frames.forEach((f, k) => {
    const band = Math.max(1, Math.floor(gray.h / 10));
    let s = 0;
    for (let i = 0; i < band * gray.w; i++) s += f[i];
    if (Math.abs(s / (band * gray.w) - fieldLuma) <= tol) out.push(k);
  });
  return out;
}

/** The box of the pixels that differ by more than thr in any channel between two rgb24 frames, or null. */
export function diffBox(a, b, W, H, thr = 40) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    if (Math.abs(a[o] - b[o]) > thr || Math.abs(a[o + 1] - b[o + 1]) > thr || Math.abs(a[o + 2] - b[o + 2]) > thr) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

async function proof(flags) {
  const t0 = Date.now();
  const { run } = await import('../../cutroom/src/media.mjs');
  const { readConfig } = await import('../../cutroom/src/config.mjs');
  const { renderTitles, OverlayRefusal } = await import('../../cutroom/src/overlay.mjs');
  const { assemble, Refusal } = await import('../../cutroom/src/assemble.mjs');
  const { readFrames } = await import('../../cutroom/src/media.mjs');
  const styleDir = path.resolve(flags.style || STYLE);
  const plates = path.resolve(flags.plates);
  const out = path.resolve(flags.out || path.join(ROOT, 'harness', 'reports', 'film', 'p2_492', 'proof'));
  const stills = { v: path.join(plates, 'market_fp_n_k0_v.jpg'), h: path.join(plates, 'market_fp_n_k0_h.jpg') };
  for (const f of Object.values(stills)) if (!fs.existsSync(f)) { console.error(`stylepack proof: no plate still ${f} (run reel.mjs scout on harness/film/style/proof/golden_plate.storyboard.json)`); return 1; }
  fs.mkdirSync(path.join(out, 'plates'), { recursive: true });
  const cfgFile = path.join(out, 'cutroom.config.json');
  fs.writeFileSync(cfgFile, `${JSON.stringify({ about: 'P2-492 proof render (made by harness/film/stylepack.mjs proof)', adapter: 'footage', style: path.relative(out, styleDir), pieces: './pieces', output: './out' }, null, 2)}\n`);
  const cfg = readConfig(cfgFile);
  if (cfg.errors.length) { console.error(cfg.errors.join('\n')); return 1; }
  const pack = readTextPack(styleDir).pack;
  const shapes = [['v', 1080, 1920], ['h', 1920, 1080]];
  const lines = [];
  let bad = 0;
  const say = (ok, l) => { lines.push(`  ${ok ? 'ok  ' : 'FAIL'}  ${l}`); if (!ok) bad++; };
  const results = {};
  for (const [k, W, H] of shapes) {
    const plate = path.join(out, 'plates', `plate_${k}.mp4`);
    run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-loop', '1', '-i', stills[k], '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=yuv420p`,
      '-r', String(PROOF.fps), '-frames:v', String(PROOF.frames), '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', plate]);
    const piece = `style_proof_${k}`;
    const pdir = path.join(out, 'pieces', piece);
    fs.mkdirSync(pdir, { recursive: true });
    fs.writeFileSync(path.join(pdir, 'edit.json'), `${JSON.stringify(proofEdit(piece, `${W}x${H}`, `../../plates/plate_${k}.mp4`), null, 2)}\n`);
    let titles, conform;
    try {
      titles = await renderTitles({ cfg, piece });
      conform = await assemble({ cfg, piece });
    } catch (e) {
      if (e instanceof OverlayRefusal || e instanceof Refusal) { console.error(`stylepack proof: ${piece} refused\n  ${e.lines.join('\n  ')}`); return 1; }
      throw e;
    }
    // the ink in the master: each event's middle frame against the plate
    const mids = titles.events.map((e) => Math.floor((e.at + e.out - 1) / 2));
    const master = readFrames(conform.files.master, { width: W, height: H, select: mids });
    const clean = readFrames(plate, { width: W, height: H, select: mids });
    const masterInk = {};
    titles.events.forEach((e, i) => { masterInk[e.id] = e.field ? null : diffBox(master.frames[i], clean.frames[i], W, H); });
    const frame = frameOf(pack, W, H);
    const safe = safeArea(pack, frame, []);
    results[k] = { titles: titles.file, conform: path.join(path.dirname(conform.files.master), `${path.basename(conform.files.master, '.mp4')}.conform.json`), sheet: conform.files.titles, masterInk, composite: conform.titles.composite && conform.titles.composite.max };
    lines.push(`${W}x${H}: ${titles.events.length} events, safe ${safe.rect.map(Math.round).join(', ')}${safe.avoid.length ? ` keep-out ${safe.avoid.map((a) => a.join(', ')).join('; ')}` : ''}`);
    if (k === 'v') for (const r of placeRows(titles.events, pack)) say(r.ok, `${r.id.padEnd(8)} ${r.what.padEnd(24)} want ${r.want}, box ${r.got}`);
    for (const r of safeRows(titles.events, safe)) say(r.ok, `${r.id.padEnd(8)} ${r.what.padEnd(16)} inside the safe rectangle: ${r.got}`);
    for (const r of safeRows(titles.events, safe, (e) => masterInk[e.id])) if (!titles.events.find((e) => e.id === r.id).field) say(r.ok, `${r.id.padEnd(8)} ${r.what.padEnd(16)} ink in the master inside: ${masterInk[r.id] ? `${masterInk[r.id].x0}..${masterInk[r.id].x1} x ${masterInk[r.id].y0}..${masterInk[r.id].y1}` : 'none seen'}`);
    // the end card: the frames of the master whose top band is the field
    const end = pack.cards.end;
    const fieldL = (() => { const n = parseInt(end.field.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); })();
    const gray = readFrames(conform.files.master, { width: 54, height: Math.round(54 * H / W), pix: 'gray' });
    const ff = fieldFrames({ ...gray, h: gray.h }, fieldL);
    const want = end.hold_s * PROOF.fps;
    const contiguous = ff.length && ff[ff.length - 1] - ff[0] + 1 === ff.length;
    say(Math.abs(ff.length - want) <= 1 && contiguous, `end card ${ff.length} frames (${(ff.length / PROOF.fps).toFixed(3)} s) at ${ff[0]}..${ff[ff.length - 1]}, want ${want} (${end.hold_s} s) within one frame`);
    const C = conform.titles.composite, L = conform.check.length;
    say(C && C.max < 1 && C.changed_inside > 0 && Math.abs(L.off) <= 1 && L.frames === PROOF.frames, `assembly: outside the titles' alpha the plate is unchanged (max difference ${C && C.max} of 255), master ${L.frames} frames of ${PROOF.frames}`);
    lines.push(`  sheet ${path.relative(ROOT, conform.files.titles)}`);
  }
  const cr = cardRows(CARD, WORDMARK).find((r) => r.row === 'card fringe');
  say(cr.ok, `wordmark ${cr.detail}`);
  const load = os.loadavg().map((x) => x.toFixed(2)).join(' ');
  lines.push(`  time ${((Date.now() - t0) / 1000).toFixed(1)} s; load ${load} on ${os.cpus().length} cpus`);
  fs.writeFileSync(path.join(out, 'proof.json'), `${JSON.stringify({ kind: 'style_proof', made: new Date().toISOString(), lines, results, load: os.loadavg() }, null, 2)}\n`);
  console.log(`stylepack proof: ${path.relative(ROOT, out)}`);
  for (const l of lines) console.log(l);
  console.log(bad ? `stylepack proof: ${bad} line${bad === 1 ? '' : 's'} fail` : 'stylepack proof: ok');
  return bad ? 1 : 0;
}

export async function main(argv) {
  const a = parseArgs(argv);
  if (a.error) { console.error(`stylepack: ${a.error}\n\n${USAGE}`); return 2; }
  if (a.cmd === 'help') { console.log(USAGE); return 0; }
  if (a.cmd === 'check') {
    const rows = checkPack(path.resolve(a.flags.style || STYLE));
    const w = Math.max(...rows.map((r) => r.row.length));
    for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.row.padEnd(w)}  ${r.detail}`);
    const n = rows.filter((r) => !r.ok).length;
    console.log(n ? `stylepack check: ${n} row${n === 1 ? '' : 's'} fail` : `stylepack check: all ${rows.length} rows ok`);
    return n ? 1 : 0;
  }
  if (a.cmd === 'key') {
    try {
      const r = keyFile(WORDMARK, CARD);
      console.log(`stylepack key: ${path.relative(ROOT, CARD)} ${r.size.join('x')} from ${path.relative(ROOT, WORDMARK)}, background rgb(${r.bg.join(', ')}), fringe ${r.fringe} of ${r.edge} edge pixels (${r.fringe_pct}%, under ${MAX_FRINGE_PCT}%)`);
      return 0;
    } catch (e) {
      if (e instanceof KeyRefusal) { console.error(`stylepack key: refused\n  ${e.lines.join('\n  ')}`); return 1; }
      throw e;
    }
  }
  return proof(a.flags);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
