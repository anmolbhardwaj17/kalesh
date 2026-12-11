// Text styles: the style pack's text.json read for one frame size, and every check a title event must pass before
// anything is drawn. No size, position, font or safe rectangle lives in this file: each comes from the pack.
//   readTextPack(styleDir)              { file, dir, fontDir, imageDir, pack } (validated) or throws a Refusal-shaped
//                                       error ({ lines }). The text file, the font folder and the card image folder
//                                       come from the pack's pack.json when it has one (stylepack.mjs)
//   frameOf(pack, W, H)                 the shape key (exact size, else orientation), the design frame and its scale
//   safeArea(pack, frame, platforms)    the safe rectangle and keep-outs in frame pixels (platforms intersect)
//   titleEvents(edit, pack, frame)      text and card events laid out in frame pixels, with the refusals of the
//                                       line limits, the cuts and the fades, each naming its event
//   boxErrors(events, boxes, safe)      the events whose box leaves the safe rectangle or enters a keep-out
//   fadeAlpha(k, len, reveal, n)        the opacity of frame k of an event (whole: 1; fade: in and out over n frames)
//   titlesKey(...) / titlesPath(...)    what makes a rendered title set stale, and where its manifest lives
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validate, formatErrors, deriveCuts } from './schemas.mjs';
import { stylePack } from './stylepack.mjs';

export const TEXT_FILE = 'text.json';
const refuse = (lines) => Object.assign(new Error(lines.join('\n')), { lines });

/** Reads <style>/text.json and checks it against the textstyles schema and its own cross references. */
export function readTextPack(styleDir) {
  const sp = stylePack(styleDir);
  if (sp.errors.length) throw refuse(sp.errors);
  const file = sp.text;
  const fontDir = sp.fonts, imageDir = sp.images;
  if (!fs.existsSync(file)) throw refuse([`text styles: no ${TEXT_FILE} in the style pack ${styleDir}`]);
  let pack;
  try { pack = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw refuse([`text styles: ${file} does not parse: ${e.message.split('\n')[0]}`]); }
  const v = validate('textstyles', pack);
  if (!v.ok) throw refuse(formatErrors('text styles', v.errors));
  const errors = [];
  for (const [fid, f] of Object.entries(pack.fonts)) if (!fs.existsSync(path.join(fontDir, f.file))) errors.push(`text styles: fonts.${fid}.file no file at ${f.file}${sp.raw && sp.raw.fonts ? ` in ${sp.raw.fonts}` : ''}`);
  for (const [sid, s] of Object.entries(pack.styles)) {
    s.lines.forEach((l, i) => { if (!pack.fonts[l.font]) errors.push(`text styles: styles.${sid}.lines[${i}].font ${l.font} is not a font of the pack (${Object.keys(pack.fonts).join(', ')})`); });
    if (s.reveal === 'fade' && !s.fade_frames) errors.push(`text styles: styles.${sid}.fade_frames is required for a fade`);
  }
  for (const [cid, c] of Object.entries(pack.cards || {})) {
    if (!fs.existsSync(path.join(imageDir, c.image))) errors.push(`text styles: cards.${cid}.image no file at ${c.image}${sp.raw && sp.raw.images ? ` in ${sp.raw.images}` : ''}`);
    if (c.reveal === 'fade' && !c.fade_frames) errors.push(`text styles: cards.${cid}.fade_frames is required for a fade`);
  }
  if (errors.length) throw refuse(errors);
  return { file, dir: styleDir, fontDir, imageDir, pack };
}

const orientation = (W, H) => (W > H ? 'wide' : H > W ? 'vertical' : 'square');

/** The key a size reads in a per-shape map: the exact size when the map has it, else the orientation. */
export const keyIn = (map, W, H) => (map && map[`${W}x${H}`] ? `${W}x${H}` : map && map[orientation(W, H)] ? orientation(W, H) : null);

/** The frame: { W, H, key, design, sx, sy, s }. Positions scale by sx and sy, sizes by s. */
export function frameOf(pack, W, H) {
  const key = keyIn(pack.shapes, W, H);
  if (!key) throw refuse([`text styles: shapes has no entry for ${W}x${H} (nor ${orientation(W, H)})`]);
  const [dw, dh] = pack.shapes[key].design;
  const sx = W / dw, sy = H / dh;
  return { W, H, key, design: [dw, dh], sx, sy, s: Math.min(sx, sy) };
}

const scaleRect = (r, f) => [r[0] * f.sx, r[1] * f.sy, r[2] * f.sx, r[3] * f.sy];

/** The safe area for the platforms named (none: default): { rect, avoid, platforms, notes } in frame pixels. */
export function safeArea(pack, frame, platforms = []) {
  const safe = pack.shapes[frame.key].safe;
  const notes = [];
  const rows = [];
  for (const p of platforms) {
    if (safe[p]) rows.push([p, safe[p]]);
    else notes.push(`no safe area for ${p} on ${frame.key} in the pack: its default holds`);
  }
  if (!rows.length) rows.push(['default', safe.default]);
  const rect = rows.map(([, r]) => r.rect).reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
  return { rect: scaleRect(rect, frame), avoid: rows.flatMap(([, r]) => (r.avoid || []).map((x) => scaleRect(x, frame))), platforms: rows.map(([p]) => p), notes };
}

/** Opacity of frame k (0-based) of an event of len frames: a fade never shows a fully clear frame inside the event. */
export function fadeAlpha(k, len, reveal, n) {
  if (reveal !== 'fade') return 1;
  return Math.min(1, (k + 1) / (n + 1), (len - k) / (n + 1));
}

const lineLook = (style, i) => style.lines[Math.min(i, style.lines.length - 1)];
const SIDE = { left: 'left', right: 'right' };
/** The text align of an anchor's side: top-left aligns left, right aligns right, the rest centre. */
const anchorAlign = (anchor) => SIDE[anchor.split('-').pop()] || 'center';

/** Where an event sits on the cut: the cuts it crosses ([{ at, type, frames }]). A cut with a length is crossed
 * when the event overlaps it at all; a hard cut when it falls strictly inside the event. Entries at frame 0 are not cuts. */
export function crossedCuts(at, out, cuts) {
  return cuts.filter((c) => c.at > 0 && (c.frames > 0 ? at < c.at + c.frames && out > c.at : at < c.at && c.at < out));
}

/**
 * The text events (edit.text) and card events (edit.cards) laid out in frame pixels: { events, errors }.
 * An event: { id, kind, at, out, reveal, fade_frames, anchor, x, y, ... } plus, for text, lines with their
 * family, weight, size, tracking and colour, the line height, gap, align and box; for a card its image and width.
 */
export function titleEvents(edit, packInfo, frame) {
  const { pack, dir } = packInfo;
  const cuts = deriveCuts(edit);
  const events = [];
  const errors = [];
  const where = (e) => `${e.id} (frames ${e.at}..${e.out - 1})`;
  const common = (id, ev, look, label) => {
    const place = look.place[keyIn(look.place, frame.W, frame.H)];
    if (!place) { errors.push(`${id}: ${label} has no place for ${frame.key}`); return null; }
    const e = { id, at: ev.at, out: ev.out, reveal: look.reveal, fade_frames: look.reveal === 'fade' ? look.fade_frames : 0,
      anchor: place.anchor, x: place.x * frame.sx, y: place.y * frame.sy };
    for (const c of crossedCuts(e.at, e.out, cuts)) errors.push(`${where(e)} crosses the ${c.type} at frame ${c.at}${c.frames ? ` (${c.frames} frames)` : ''}: text never runs across a cut`);
    const need = 2 * e.fade_frames + 1;
    if (e.out - e.at < need) errors.push(`${where(e)} lasts ${e.out - e.at} frames, its fade of ${e.fade_frames} in and out needs at least ${need}`);
    return e;
  };
  (edit.text || []).forEach((t, i) => {
    const id = `text[${i}]`;
    const style = pack.styles[t.style];
    if (!style) { errors.push(`${id}: style ${t.style} is not a text style of the pack (${Object.keys(pack.styles).join(', ')})`); return; }
    const e = common(id, t, style, `style ${t.style}`);
    if (!e) return;
    const lines = t.text.split('\n');
    if (lines.length > style.max_lines) errors.push(`${where(e)} "${t.text.replace(/\n/g, ' / ')}" has ${lines.length} lines, style ${t.style} allows ${style.max_lines}`);
    lines.forEach((l, k) => {
      const n = [...l].length;
      if (n > style.max_chars) errors.push(`${where(e)} line ${k + 1} "${l}" has ${n} characters, style ${t.style} allows ${style.max_chars}`);
      if (!l.trim()) errors.push(`${where(e)} line ${k + 1} is empty`);
    });
    events.push({ ...e, kind: 'text', style: t.style, text: t.text,
      lines: lines.map((l, k) => {
        const look = lineLook(style, k);
        const font = pack.fonts[look.font];
        return { text: l, font: look.font, family: font.family, weight: font.weight, italic: !!font.italic, size: look.size * frame.s, design_size: look.size,
          tracking: look.tracking || 0, colour: look.colour || style.colour || pack.colour };
      }),
      line_height: style.line_height, gap: (style.gap || 0) * frame.s, align: style.align || anchorAlign(e.anchor),
      box: style.box ? { colour: style.box.colour, pad: style.box.pad.map((p) => p * frame.s) } : null });
  });
  (edit.cards || []).forEach((c, i) => {
    const id = `cards[${i}]`;
    const card = (pack.cards || {})[c.card];
    if (!card) { errors.push(`${id}: card ${c.card} is not a card of the pack (${Object.keys(pack.cards || {}).join(', ') || 'none'})`); return; }
    const width = card.width[keyIn(card.width, frame.W, frame.H)];
    if (!width) { errors.push(`${id}: card ${c.card} has no width for ${frame.key}`); return; }
    const e = common(id, c, card, `card ${c.card}`);
    if (!e) return;
    if (card.hold_s !== undefined) {
      const want = card.hold_s * edit.fps;
      if (Math.abs(e.out - e.at - want) > 1 + 1e-9) errors.push(`${where(e)} lasts ${e.out - e.at} frames, card ${c.card} holds ${card.hold_s} s (${Math.round(want * 100) / 100} frames at ${edit.fps} fps, one frame either way)`);
    }
    events.push({ ...e, kind: 'card', card: c.card, image: path.join(packInfo.imageDir || dir, card.image), width: width * frame.s, design_width: width,
      field: card.field || null, hold_s: card.hold_s ?? null });
  });
  return { events, errors };
}

const inside = (b, r) => b.x0 >= r[0] && b.y0 >= r[1] && b.x1 <= r[2] && b.y1 <= r[3];
const meets = (b, r) => b.x0 < r[2] && b.x1 > r[0] && b.y0 < r[3] && b.y1 > r[1];
const fmtRect = (r) => `${Math.round(r[0])}..${Math.round(r[2])} x ${Math.round(r[1])}..${Math.round(r[3])}`;
export const fmtBox = (b) => `${b.x0}..${b.x1} x ${b.y0}..${b.y1}`;

/** The events whose box ({ x0, y0, x1, y1 }, x1 and y1 exclusive) is outside the safe rectangle or in a keep-out. */
export function boxErrors(events, boxes, safe, what = 'box') {
  const errors = [];
  for (const e of events) {
    const b = boxes[e.id];
    if (!b) { errors.push(`${e.id}: no ${what} measured`); continue; }
    const label = e.kind === 'text' ? `"${e.text.replace(/\n/g, ' / ')}"` : `card ${e.card}`;
    if (!inside(b, safe.rect)) {
      const r = safe.rect;
      const by = [['left', r[0] - b.x0], ['top', r[1] - b.y0], ['right', b.x1 - r[2]], ['bottom', b.y1 - r[3]]].filter(([, v]) => v > 0).map(([k, v]) => `${Math.ceil(v)} px ${k}`);
      errors.push(`${e.id} ${label}: its ${what} ${fmtBox(b)} leaves the safe rectangle ${fmtRect(r)} of ${safe.platforms.join(' and ')} by ${by.join(', ')}`);
    }
    for (const a of safe.avoid) if (meets(b, a)) errors.push(`${e.id} ${label}: its ${what} ${fmtBox(b)} enters the keep-out ${fmtRect(a)} of ${safe.platforms.join(' and ')}`);
  }
  return errors;
}

const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

/** The key of a rendered title set: the events, the shape and rate, the cuts, the platforms, the pack and its files. */
export function titlesKey(edit, packInfo, platforms) {
  const { pack, dir, file } = packInfo;
  const fontDir = packInfo.fontDir || dir, imageDir = packInfo.imageDir || dir;
  const files = [...Object.values(pack.fonts).map((f) => path.join(fontDir, f.file)), ...Object.values(pack.cards || {}).map((c) => path.join(imageDir, c.image))].sort();
  return sha(JSON.stringify({
    v: 1, shape: edit.shape, fps: edit.fps, text: edit.text || [], cards: edit.cards || [], cuts: deriveCuts(edit), platforms,
    pack: sha(fs.readFileSync(file)), files: files.map((f) => [path.relative(dir, f), sha(fs.readFileSync(f))]),
  })).slice(0, 16);
}

/** Where the title set of a piece's edit is written. */
export const titlesDir = (output, piece) => path.join(output, 'titles', piece);
export const titlesPath = (output, piece, shape) => path.join(titlesDir(output, piece), `${piece}_${shape}.titles.json`);

/**
 * The rendered titles an edit needs: { status, file, manifest, why }. status: none (no text or cards), missing (not
 * rendered yet), stale (the edit, the cuts or the pack changed since), ok.
 */
export function readTitles({ output, styleDir, piece, edit }) {
  if (!(edit.text || []).length && !(edit.cards || []).length) return { status: 'none' };
  const file = titlesPath(output, piece, edit.shape);
  if (!fs.existsSync(file)) return { status: 'missing', file };
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  const key = titlesKey(edit, readTextPack(styleDir), manifest.platforms);
  if (manifest.key !== key) return { status: 'stale', file, manifest, why: 'the text, the cards, the cuts or the style pack changed since it was rendered' };
  const lost = manifest.events.filter((e) => !fs.existsSync(e.clip.file));
  if (lost.length) return { status: 'stale', file, manifest, why: `${lost.map((e) => e.id).join(', ')} lost ${lost.length === 1 ? 'its clip' : 'their clips'}` };
  return { status: 'ok', file, manifest };
}
