#!/usr/bin/env node
// The cut maps of the pierced stone panels (P2-264, docs/ARCHITECTURE.md "Library props"): a kind that names a CUT in
// its script (game/world/props/kinds/<kind>.gd) gets <kind>_cut.png, the signed distance from each point of its panel
// to the nearest edge of a hole (red, 0.5 on the edge, over 0.5 in the stone; `range` metres either side), drawn here
// from its pattern. The game's library surface (lib_surface.gdshader LIB_CUT) cuts the holes from it and marches the
// view through the slab's thickness, so the walls of the holes show at an angle.
// Patterns (one definition each, by name in the kind's CUT):
//   chowk_floral   the Chandni Chowk screens (owner photo 05, 2026-11-14): a moulded border and an inner frame with
//                  braced top corners, a medallion in the middle (a ring round eight petals on a boss), quarter
//                  rosettes in the corners, and between them a field of scrolling vines: interlocking circles whose
//                  stone runs as curving tendrils round small lens and crescent shaped holes, each tendril carrying a
//                  leaf; a few centimetres a hole, as many as the photo's.
//   node tools/assets/prop_cut.mjs <pattern> <out.png> [--px 1024,792] [--size 1.06,0.82] [--range 0.02]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const len = (x, y) => Math.hypot(x, y);
/** Stone of a line of width w at distance d from its middle (positive inside). */
const band = (d, w) => w / 2 - Math.abs(d);

/** The signed distance (metres, positive in stone) of the chowk_floral panel at (x, y) from its lower left corner,
 * the panel `W` by `H` metres. Pure. */
export function chowkFloral(x, y, W, H) {
  const bx = Math.min(x, W - x);
  const by = Math.min(y, H - y);
  // the panel's own margin inside the rails and posts, 3.5 cm of stone all round
  const M = 0.035;
  let s = M - Math.min(bx, by);
  if (s > 0) return s;
  // the two top corners braced by diagonals (the photo's spandrels): stone with one round leaf hole each
  const brace = (bx + (H - y)) - 0.17;
  s = Math.max(s, band(brace / Math.SQRT2, 0.016));
  if (brace < 0) return Math.max(s, len(bx - 0.075, (H - y) - 0.075) - 0.015);
  const cx = W / 2; const cy = H / 2;
  const dx = x - cx; const dy = y - cy;
  const r = len(dx, dy);
  // the medallion: an outer ring, eight petals as outlines round a boss, a fine ring with small leaves between
  const R0 = 0.17;
  if (r < R0 + 0.01) {
    let m = band(r - R0, 0.02);
    m = Math.max(m, band(r - 0.122, 0.01));
    m = Math.max(m, 0.03 - r);
    for (let k = 0; k < 8; k++) {
      const t = (k + 0.5) * (Math.PI / 4);
      const px = Math.cos(t); const py = Math.sin(t);
      const u = dx * px + dy * py - 0.074; const v = -dx * py + dy * px;
      m = Math.max(m, band((len(u / 0.046, v / 0.022) - 1) * 0.022, 0.011));
      const t2 = k * (Math.PI / 4);
      const lu = dx * Math.cos(t2) + dy * Math.sin(t2) - 0.147; const lv = -dx * Math.sin(t2) + dy * Math.cos(t2);
      m = Math.max(m, band((len(lu / 0.019, lv / 0.0095) - 1) * 0.0095, 0.008));
    }
    return Math.max(s, m);
  }
  // the field: a diamond trellis, a curling tendril in every diamond (alternate ones curl the other way, as a carver
  // mirrors them), so the holes are the crescents and curls between a tendril's turns
  const L = 0.088;
  const u = (dx + dy) / Math.SQRT2 + L / 2; const v = (dx - dy) / Math.SQRT2 + L / 2;
  const iu = Math.floor(u / L); const iv = Math.floor(v / L);
  const fu = u - (iu + 0.5) * L; const fv = v - (iv + 0.5) * L;
  let f = band(L / 2 - Math.max(Math.abs(fu), Math.abs(fv)), 0.016);
  const dir = (iu + iv) & 1 ? -1 : 1;
  const turn = ((iu * 3 + iv * 5) % 4) * (Math.PI / 2);
  const cr = len(fu, fv);
  const ca = ((dir * Math.atan2(fv, fu) + turn) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const TMAX = 2.35 * Math.PI;
  const b = (L * 0.5) / TMAX;
  let ds = Infinity;
  for (let k = 0; k < 3; k++) {
    const th = ca + 2 * Math.PI * k;
    if (th < 0.9 || th > TMAX) continue;
    ds = Math.min(ds, Math.abs(cr - b * th));
  }
  f = Math.max(f, band(ds, 0.0105));
  // the knot the tendril curls round
  f = Math.max(f, 0.009 - cr);
  // the medallion's halo, that the trellis springs from
  f = Math.max(f, band(r - (R0 + 0.022), 0.014));
  return Math.max(s, f);
}

const PATTERNS = { chowk_floral: chowkFloral };

/** The cut map of a CUT ({pattern, px: [w, h], rect: [x0, y0, x1, y1], range}) as 8 bit RGBA (row 0 the panel's top). */
export function drawCut(cut) {
  const fn = PATTERNS[cut.pattern];
  if (!fn) throw new Error(`no cut pattern ${cut.pattern}`);
  const [w, h] = cut.px;
  const W = cut.rect[2] - cut.rect[0];
  const H = cut.rect[3] - cut.rect[1];
  const range = cut.range ?? 0.02;
  const out = new Uint8Array(w * h * 4);
  let stone = 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const x = ((c + 0.5) / w) * W;
    const y = (1 - (r + 0.5) / h) * H;
    const sd = fn(x, y, W, H);
    if (sd > 0) stone++;
    const v = Math.max(0, Math.min(255, Math.round((0.5 + sd / (2 * range)) * 255)));
    const k = (r * w + c) * 4;
    out[k] = v; out[k + 1] = v; out[k + 2] = v; out[k + 3] = 255;
  }
  return { w, h, data: out, open: 1 - stone / (w * h) };
}

/** Draws a kind's cut map into `file`. */
export async function cutMap(cut, file) {
  const img = drawCut(cut);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(Buffer.from(img.data), { raw: { width: img.w, height: img.h, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
  return img;
}

if (process.argv[1] && fs.realpathSync.native(path.resolve(process.argv[1])) === fs.realpathSync.native(fileURLToPath(import.meta.url))) {
  const [pattern, file, ...rest] = process.argv.slice(2);
  if (!pattern || !file) { console.log('usage: node tools/assets/prop_cut.mjs <pattern> <out.png> [--px 1024,792] [--size 1.06,0.82] [--range 0.02]'); process.exit(2); }
  const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1].split(',').map(Number) : d; };
  const [W, H] = opt('size', [1.06, 0.82]);
  cutMap({ pattern, px: opt('px', [1024, 792]), rect: [0, 0, W, H], range: opt('range', [0.02])[0] }, file).then((img) => console.log(`${file}: ${img.w}x${img.h}, ${Math.round(img.open * 100)}% open`));
}
