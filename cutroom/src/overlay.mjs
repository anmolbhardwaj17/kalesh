// The overlay renderer: the text events and image cards of an edit list as clips with alpha, which the assembly
// lays over the plates. Every size, position, font and safe rectangle comes from the style pack's text.json
// (textstyle.mjs); nothing here sets one.
//   1. lay out each event for the edit's shape; refuse an unknown style, a line over the style's limits, an event
//      across a cut or too short for its fade
//   2. draw the page in the backend and measure each event's box; refuse one that leaves the safe rectangle of the
//      piece's platforms or enters a keep-out. Nothing is rendered before both refusals pass
//   3. shoot each event alone at full opacity (a frame with alpha), refuse ink outside the safe rectangle, crop to the
//      ink on even pixels, and write the clip: a PNG for a whole reveal, a PNG-in-MOV of every frame for a fade
//   4. write the manifest <output>/titles/<piece>/<piece>_<shape>.titles.json, which the assembly reads
// The backend is one interface, frames with alpha out: open({ W, H }) -> { load(html), measure(), shoot(id), close() }.
// The built-in one is a headless browser (browser.mjs) drawing overlay_page.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateFile, formatErrors } from './schemas.mjs';
import { run, started } from './media.mjs';
import { encodePng } from './raster.mjs';
import { openBrowser, browserStarted } from './browser.mjs';
import { pageHtml } from './overlay_page.mjs';
import { readTextPack, frameOf, safeArea, titleEvents, boxErrors, fadeAlpha, titlesKey, titlesDir, titlesPath, fmtBox } from './textstyle.mjs';

/** A refusal: an error whose lines each name an event or a field. */
export class OverlayRefusal extends Error {
  constructor(lines) { super(lines.join('\n')); this.lines = lines; }
}

const evIndex = (l) => { const m = /^(text|cards)\[(\d+)\]/.exec(l); return m ? (m[1] === 'text' ? 0 : 1e6) + Number(m[2]) : -1; };
/** Refusal lines in event order. */
const byEvent = (a, b) => evIndex(a) - evIndex(b);

/** The built-in backend: one headless browser page. */
export const browserBackend = {
  name: 'browser',
  async open({ W, H }) {
    const b = await openBrowser({ W, H });
    return {
      bin: b.bin,
      async load(html) { await b.load(html); await b.evaluate('window.__ready()'); },
      measure: () => b.evaluate('window.__measure()'),
      async shoot(id) { await b.evaluate(`window.__show(${JSON.stringify(id)})`); return b.shot(); },
      close: () => b.close(),
    };
  },
};

/** A PNG decoded to straight rgba bytes (by ffmpeg). */
export function decodeRgba(png, W, H) {
  const buf = run('ffmpeg', ['-v', 'error', '-nostdin', '-f', 'png_pipe', '-i', '-', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { input: png });
  if (buf.length !== W * H * 4) throw new Error(`overlay: a shot decoded to ${buf.length} bytes, want ${W * H * 4} for ${W}x${H}`);
  return buf;
}

/** The box of every pixel with alpha above 0 ({ x0, y0, x1, y1 }, x1 and y1 exclusive), or null when clear. */
export function inkBox(rgba, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const o = y * W * 4;
    for (let x = 0; x < W; x++) {
      if (rgba[o + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** A box grown to even edges inside the frame, so 4:2:0 chroma blocks line up with the plate's. */
export function evenBox(b, W, H) {
  const x0 = Math.max(0, b.x0 - (b.x0 % 2)), y0 = Math.max(0, b.y0 - (b.y0 % 2));
  const x1 = Math.min(W, b.x1 + (b.x1 % 2)), y1 = Math.min(H, b.y1 + (b.y1 % 2));
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** The rgba bytes of a box of an rgba frame W wide; alpha times a (0..1). */
export function cropRgba(rgba, W, box, a = 1) {
  const out = Buffer.alloc(box.w * box.h * 4);
  for (let y = 0; y < box.h; y++) rgba.copy(out, y * box.w * 4, ((box.y0 + y) * W + box.x0) * 4, ((box.y0 + y) * W + box.x0 + box.w) * 4);
  if (a < 1) for (let i = 3; i < out.length; i += 4) out[i] = Math.round(out[i] * a);
  return out;
}

/** The platforms a piece is made for: --platform, else its brief's, else none (the default safe area). */
export function piecePlatforms(pieceDir, given) {
  if (given) return String(given).split(',').map((s) => s.trim()).filter(Boolean);
  const brief = path.join(pieceDir, 'brief.json');
  if (!fs.existsSync(brief)) return [];
  try { return JSON.parse(fs.readFileSync(brief, 'utf8')).platforms || []; } catch { return []; }
}

/** Writes an event's clip: one PNG for a whole reveal, else every frame with its fade as PNG in MOV. */
function writeClip(e, rgba, W, box, fps, dir) {
  const base = path.join(dir, e.id.replace(/\[(\d+)\]/, '_$1'));
  const len = e.out - e.at;
  if (e.reveal !== 'fade') {
    const file = `${base}.png`;
    fs.writeFileSync(file, encodePng(box.w, box.h, cropRgba(rgba, W, box), 4));
    return { file, kind: 'image', frames: len };
  }
  const file = `${base}.mov`;
  const full = cropRgba(rgba, W, box);
  const frames = [];
  for (let k = 0; k < len; k++) {
    const a = fadeAlpha(k, len, e.reveal, e.fade_frames);
    frames.push(a === 1 ? full : cropRgba(rgba, W, box, a));
  }
  run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${box.w}x${box.h}`, '-framerate', String(fps), '-i', '-',
    '-c:v', 'png', '-pix_fmt', 'rgba', '-frames:v', String(len), file], { input: Buffer.concat(frames) });
  return { file, kind: 'video', frames: len };
}

/**
 * Renders a piece's titles. Returns the manifest (also written to titlesPath). Throws an OverlayRefusal, each line
 * naming its event, before anything is rendered when an event breaks a rule.
 */
export async function renderTitles({ cfg, piece, editFile = null, platforms = null, backend = browserBackend }) {
  const t0 = Date.now();
  const before = started();
  const browsersBefore = browserStarted();
  const pieceDir = path.join(cfg.paths.pieces, piece);
  const file = editFile ? path.resolve(editFile) : path.join(pieceDir, 'edit.json');
  if (!fs.existsSync(file)) throw new OverlayRefusal([`edit: no edit list at ${file}`]);
  const v = validateFile('edit', file);
  if (!v.ok) throw new OverlayRefusal(formatErrors('edit', v.errors));
  const edit = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (edit.piece !== piece) throw new OverlayRefusal([`edit: piece is ${edit.piece}, not ${piece}`]);
  let packInfo;
  try { packInfo = readTextPack(cfg.paths.style); } catch (e) { throw new OverlayRefusal(e.lines || [e.message]); }
  const [W, H] = edit.shape.split('x').map(Number);
  let frame;
  try { frame = frameOf(packInfo.pack, W, H); } catch (e) { throw new OverlayRefusal(e.lines || [e.message]); }
  const plats = piecePlatforms(path.dirname(file), platforms);
  const safe = safeArea(packInfo.pack, frame, plats);
  const { events, errors } = titleEvents(edit, packInfo, frame);
  if (!events.length) throw new OverlayRefusal(errors.length ? errors : [`edit: ${path.basename(file)} has no text events and no cards`]);

  const session = await backend.open({ W, H });
  const out = titlesDir(cfg.paths.output, piece);
  const shots = {};
  let boxes;
  const tr = Date.now();
  try {
    await session.load(pageHtml({ W, H, events, fonts: packInfo.pack.fonts, fontDir: packInfo.fontDir }));
    boxes = await session.measure();
    // every refusal at once, and all of them before a single frame is shot
    const errs = [...errors, ...boxErrors(events, boxes, safe, 'box')];
    if (errs.length) throw new OverlayRefusal(errs.sort(byEvent));
    for (const e of events) shots[e.id] = await session.shoot(e.id);
  } finally {
    await session.close();
  }
  const ink = {};
  const rgba = {};
  for (const e of events) {
    rgba[e.id] = decodeRgba(shots[e.id], W, H);
    ink[e.id] = inkBox(rgba[e.id], W, H);
    if (!ink[e.id]) throw new OverlayRefusal([`${e.id}: drew nothing (no pixel with alpha)`]);
  }
  // a card on a field inks the whole frame by design: its image's box was checked above
  const inkErrs = boxErrors(events.filter((e) => !e.field), ink, safe, 'ink');
  if (inkErrs.length) throw new OverlayRefusal(inkErrs);

  fs.mkdirSync(out, { recursive: true });
  const name = `${piece}_${edit.shape}`;
  const clipDir = path.join(out, name);
  fs.rmSync(clipDir, { recursive: true, force: true });
  fs.mkdirSync(clipDir, { recursive: true });
  const rows = events.map((e) => {
    const box = evenBox(ink[e.id], W, H);
    const clip = writeClip(e, rgba[e.id], W, box, edit.fps, clipDir);
    return {
      id: e.id, kind: e.kind, ...(e.kind === 'text' ? { text: e.text, style: e.style, sizes: e.lines.map((l) => ({ design: l.design_size, px: Math.round(l.size * 100) / 100 })) } : { card: e.card, width: Math.round(e.width), field: e.field, hold_s: e.hold_s }),
      at: e.at, out: e.out, reveal: e.reveal, fade_frames: e.fade_frames, anchor: e.anchor, x: Math.round(e.x * 100) / 100, y: Math.round(e.y * 100) / 100,
      box: boxes[e.id], ink: ink[e.id], clip: { ...clip, x: box.x0, y: box.y0, w: box.w, h: box.h },
    };
  });
  const renderS = (Date.now() - tr) / 1000;
  const after = started();
  const manifest = {
    kind: 'titles', piece, shape: edit.shape, fps: edit.fps, edit: file, made: new Date().toISOString(),
    key: titlesKey(edit, packInfo, plats), pack: packInfo.file, frame: { key: frame.key, design: frame.design, scale: [frame.sx, frame.sy] },
    platforms: plats, safe: { platforms: safe.platforms, rect: safe.rect.map((x) => Math.round(x * 100) / 100), avoid: safe.avoid, notes: safe.notes },
    backend: backend.name, events: rows,
    seconds: { render: renderS, total: (Date.now() - t0) / 1000 }, load: os.loadavg().map((x) => Math.round(x * 100) / 100), cpus: os.cpus().length,
    processes: { ...Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]])), browser: browserStarted() - browsersBefore },
  };
  const mf = titlesPath(cfg.paths.output, piece, edit.shape);
  fs.writeFileSync(mf, `${JSON.stringify(manifest, null, 2)}\n`);
  return { ...manifest, file: mf };
}

export { fmtBox };
