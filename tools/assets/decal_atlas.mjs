#!/usr/bin/env node
// Decal atlases (P2-753, content pilot of harness/design/audits/2026-12-01_CONTENT_AUDIT.md section 8): builds the wall
// wear atlas (30 decals) and the ground atlas (25) from ambientCG decals and atlases (CC0), the owner's delivered decal
// sheets (public/assets/decals) and a few code recipes (soot, paan, cracks, painted notices, oil, skid, wet gutter,
// dust, paint, patches cut from the surface sets). Every source file is pinned in data/SOURCES.json. Writes
// game/assets/decals/<atlas>/: albedo.webp (sRGB colour, alpha the coverage), normal.webp (OpenGL, +Y green up),
// orm.webp (R occlusion, G roughness, B metal) and atlas.json (per entry: rect in px, uv, real size in metres, px per
// metre, class, anchor, source, licence, credit). Each cell fades to 0 at its border (no box edge) and has a gutter.
// One contact sheet per atlas: harness/reports/surfaces/decals_<atlas>.jpg. Nothing here runs the game; the placement
// tasks read the atlases (P2-754 wear_decals.gd, on by default in the golden corridor). Logic: decal_atlas_lib.mjs; sources: decal_atlas_src.mjs.
const USAGE = `usage: node tools/assets/decal_atlas.mjs [--atlas wall|ground] [--offline] [--list]
  --atlas    build only this atlas (default: both)
  --offline  no network: use the pinned files in data/decals/ (refused when a file is missing or its sha256 changed)
  --list     print the entry table (class, size, source) and the packing, and exit (no network, no writes)
  exit 0 both atlases written and every entry passed, 1 a refusal or a failed entry, 2 usage`;
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, parseArgs, checkCliArgs } from '../../harness/bin/lib.mjs';
import * as L from './decal_atlas_lib.mjs';
import { ensureSource, loadSource } from './decal_atlas_src.mjs';

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const raw = async (s) => { const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), w: info.width, h: info.height, c: info.channels }; };
const rawIn = (d, w, h, c) => sharp(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { raw: { width: w, height: h, channels: c } });

/** A layer the build works on: colour + alpha (Uint8 RGBA), height (Float32 0..1), roughness (Float32), optional
 * source normal (Uint8 RGB, GL). */
const layer = (w, h) => ({ w, h, rgba: new Uint8Array(w * h * 4), height: new Float32Array(w * h), rough: new Float32Array(w * h).fill(0.8), normal: null });

/** Share of a cell left clear round a cut piece (owner and library pieces with an outline of their own). */
export const MARGIN = 0.04;

/** Cuts the rect of one source map, turns it and scales it to the cell (w x h px). Returns raw. */
async function cut(src, map, rect, e, w, h, channels) {
  const data = map === 'rgba' ? src.rgba : src[map];
  const c = map === 'rgba' ? 4 : (map === 'normal' ? 3 : 1);
  let s = rawIn(data, src.w, src.h, c).extract({ left: rect[0], top: rect[1], width: rect[2], height: rect[3] });
  if (e.src.rotate90) s = sharp(await s.png().toBuffer()).rotate(90);
  if (e.rotate) s = sharp(await s.png().toBuffer()).rotate(e.rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  if (map === 'mask') s = sharp(await s.png().toBuffer()).normalise({ lower: 1, upper: 99 });
  // the piece sits inside a margin (MARGIN of the cell on each side) so its own edge, not the box, is its outline
  const flat = { r: map === 'normal' ? 128 : 0, g: map === 'normal' ? 128 : 0, b: map === 'normal' ? 255 : 0, alpha: 0 };
  const mx = Math.round(w * (e.margin ?? MARGIN)); const my = Math.round(h * (e.margin ?? MARGIN));
  s = sharp(await sharp(await s.png().toBuffer()).resize(w - 2 * mx, h - 2 * my, { fit: e.rotate ? 'contain' : 'fill', background: flat, kernel: 'lanczos3' }).png().toBuffer())
    .extend({ top: my, bottom: my, left: mx, right: mx, background: flat });
  if (channels === 4) s = s.ensureAlpha(); else if (channels === 3) s = s.removeAlpha(); else s = s.extractChannel(0);
  return raw(s);
}

/** One entry from a library or owner source. */
async function fromSource(e, w, h, ctx) {
  const src = await ctx.source(e.src.id);
  const out = layer(w, h);
  if (e.src.mask) {
    // a mask decal: the alpha is a map of the source (wet runs, grooves); the colour is the tint, shaded by the mask
    const key = e.src.mask === 'rough_inv' ? 'roughFile' : 'dispFile';
    const piece = await sharp(src.files[key]).extractChannel(0).extract({ left: e.src.rect[0], top: e.src.rect[1], width: e.src.rect[2], height: e.src.rect[3] }).toColourspace('b-w').png().toBuffer();
    const turned = e.src.rotate90 ? await sharp(piece).rotate(90).png().toBuffer() : piece;
    const m = await raw(sharp(await sharp(turned).normalise({ lower: 1, upper: 99 }).png().toBuffer()).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).extractChannel(0));
    const [lo, hi] = e.src.levels || [0.3, 0.9];
    const tint = hexRgb(e.tint);
    for (let i = 0; i < w * h; i++) {
      const v = m.data[i] / 255;
      const a = L.smoothstep(lo, hi, 1 - v);
      const shade = 0.85 + 0.3 * (0.5 - a);
      for (let k = 0; k < 3; k++) out.rgba[i * 4 + k] = clamp(tint[k] * shade, 0, 255);
      out.rgba[i * 4 + 3] = Math.round(255 * a * (e.alpha ?? 1));
      out.height[i] = a;
      out.rough[i] = e.rough ?? 0.8;
    }
    return out;
  }
  const c = await cut(src, 'rgba', e.src.rect, e, w, h, 4);
  out.rgba.set(c.data);
  if (e.src.key === 'bg') keyBackground(out.rgba, w * h);
  if (e.tint) {
    const t = hexRgb(e.tint);
    for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) out.rgba[i * 4 + k] = Math.round(out.rgba[i * 4 + k] * 0.5 + t[k] * 0.5);
  }
  if (src.normal) out.normal = (await cut(src, 'normal', e.src.rect, e, w, h, 3)).data;
  const r = src.rough ? (await cut(src, 'rough', e.src.rect, e, w, h, 1)).data : null;
  for (let i = 0; i < w * h; i++) {
    const lum = (0.3 * out.rgba[i * 4] + 0.59 * out.rgba[i * 4 + 1] + 0.11 * out.rgba[i * 4 + 2]) / 255;
    out.rough[i] = r ? r[i] / 255 : clamp((e.rough ?? 0.8) + (0.5 - lum) * 0.1);
    out.height[i] = (out.rgba[i * 4 + 3] / 255) * 0.7 + lum * 0.3;
  }
  return out;
}

/** The owner's grime sheet paints its marks on a pale, half-clear wall: keep only what differs from that wall (darker,
 * greener or rustier), so the mark sits on any wall colour without a pale panel round it. */
export const SHEET_WALL = [200, 194, 186];
export function keyBackground(rgba, n, bg = SHEET_WALL) {
  const lb = 0.3 * bg[0] + 0.59 * bg[1] + 0.11 * bg[2];
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4]; const g = rgba[i * 4 + 1]; const b = rgba[i * 4 + 2];
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    const dark = L.smoothstep(0.03, 0.22, (lb - lum) / lb);
    const chroma = L.smoothstep(14, 46, Math.hypot(r - lum - (bg[0] - lb), g - lum - (bg[1] - lb), b - lum - (bg[2] - lb)));
    rgba[i * 4 + 3] = Math.round(rgba[i * 4 + 3] * Math.max(dark, chroma));
  }
}

// --- code recipes ----------------------------------------------------------------------------------------------------
const put = (o, i, rgb, a) => { o.rgba[i * 4] = rgb[0]; o.rgba[i * 4 + 1] = rgb[1]; o.rgba[i * 4 + 2] = rgb[2]; o.rgba[i * 4 + 3] = Math.round(clamp(a) * 255); };
const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
/** Stamps a disc of radius r (px) into a Float32 field with soft edge, taking the max. */
function disc(f, w, h, cx, cy, r, v = 1, soft = 1.2) {
  for (let y = Math.max(0, Math.floor(cy - r - 2)); y < Math.min(h, cy + r + 2); y++) for (let x = Math.max(0, Math.floor(cx - r - 2)); x < Math.min(w, cx + r + 2); x++) {
    const d = Math.hypot(x - cx, y - cy);
    const a = v * L.smoothstep(r + soft, r - soft, d);
    if (a > f[y * w + x]) f[y * w + x] = a;
  }
}

async function fromCode(e, w, h, ppm, ctx) {
  const R = e.recipe; const rnd = L.rng(R.seed); const s = R.seed; const o = layer(w, h);
  const N = (x, y, f, oct = 5, k = 0) => L.fbm((x / ppm) * f, (y / ppm) * f, s + k, oct);
  const field = new Float32Array(w * h);
  if (R.kind === 'soot') {
    // soot over a shutter box: densest at the bottom edge (the box top), rising in tongues that thin upward
    const spread = R.spread ?? 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w; const v = 1 - y / h; // v = 0 at the bottom
      const tongue = N(x * 0.8, y * 0.25, 6, 4, 1);
      const width = 0.5 * spread * (0.75 + 0.6 * v) + 0.12 * (tongue - 0.5);
      const across = L.smoothstep(width, width * 0.35, Math.abs(u - 0.5) * (1 + 0.3 * (N(x, 0, 3, 3, 2) - 0.5)));
      const rise = Math.exp(-v * (1.1 + 1.2 * (1 - tongue)));
      // (P2-754, punch row 72) no haze box: the thin top of every tongue is cut off below a floor and the whole plume
      // fades out before the cell's sides and top, so nothing faint reaches the cell's edge
      const raw0 = across * rise * (0.55 + 0.6 * N(x, y, 14, 5, 3));
      const d = clamp((raw0 - 0.16) / 0.84) * L.smoothstep(0.98, 0.7, v) * L.smoothstep(0.5, 0.36, Math.abs(u - 0.5));
      field[y * w + x] = d;
      put(o, y * w + x, mix([38, 32, 27], [14, 12, 10], clamp(d * 1.3)), clamp(d * 1.15) * 0.92);
      o.rough[y * w + x] = 0.95;
    }
  } else if (R.kind === 'paan') {
    // a spat paan stain: a splash with a noisy rim, flecks round it, runs down the wall and an older brown halo
    const cx = w * (0.45 + 0.1 * rnd()); const cy = h * (0.28 + 0.06 * rnd()); const r0 = 0.07 * ppm;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / 1.15, y - cy) / r0 + (N(x, y, 18, 4, 1) - 0.5) * 0.9;
      field[y * w + x] = L.smoothstep(1.05, 0.85, d);
    }
    for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2; const dd = r0 * (1.1 + rnd() * 1.6); disc(field, w, h, cx + Math.cos(a) * dd, cy + Math.sin(a) * dd * 0.8, (0.002 + rnd() * 0.008) * ppm, 0.9); }
    const drips = R.drips ?? 4;
    for (let k = 0; k < drips; k++) {
      let x = cx + (rnd() - 0.5) * r0 * 1.4; const len = (0.12 + rnd() * 0.22) * ppm; const wd = (0.004 + rnd() * 0.006) * ppm;
      for (let t = 0; t < len; t += 1) { x += (rnd() - 0.5) * 0.6; disc(field, w, h, x, cy + r0 * 0.6 + t, wd * (1 - 0.6 * t / len), 0.85); }
      disc(field, w, h, x, cy + r0 * 0.6 + len, wd * 1.4, 0.9);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const f = field[i];
      const halo = L.smoothstep(2.4, 1.2, Math.hypot(x - cx, (y - cy) * 0.9) / r0 + (N(x, y, 8, 3, 4) - 0.5)) * 0.22;
      const a = Math.max(f * (0.7 + 0.3 * N(x, y, 30, 3, 5)), halo);
      // (P2-754, punch row 70) dull rust-brown, dried into the plaster (a fresh red read as blood on the wall): a
      // brick-brown core, a duller brown rim and an old tea-brown halo, matt
      put(o, i, f > halo ? mix([122, 62, 40], [88, 44, 30], N(x, y, 20, 3, 6)) : [104, 80, 58], a * 0.85);
      o.height[i] = f * 0.15; o.rough[i] = f > 0.3 ? 0.72 : 0.85;
    }
  } else if (R.kind === 'crack') {
    // a plaster crack: a jagged main run with two or three branches, a dark core and a thin dust-light lip
    const paths = [];
    // (P2-754) a plaster crack runs in short straight legs with sharp kinks (it follows the joints of the brick under
    // it), never a smooth worm: the heading holds for 8 to 20 px, then turns by up to 0.7 rad round its main way
    const walk = (x, y, ang, len, wd) => {
      const pts = []; const way = ang; let leg = 0;
      for (let t = 0; t < len; t += 2) {
        if (leg <= 0) { ang = way + (rnd() - 0.5) * 1.4; leg = 8 + rnd() * 12; }
        leg -= 2; x += Math.cos(ang) * 2; y += Math.sin(ang) * 2; pts.push([x, y, wd * (1 - 0.7 * t / len) * (0.7 + 0.6 * rnd())]);
        if (rnd() < 0.012 && paths.length < 5) paths.push(walk(x, y, ang + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.4, wd * 0.6));
      }
      return pts;
    };
    const along = R.across ? [w * 0.1, h * (0.4 + 0.2 * rnd()), 0.15 * (rnd() - 0.5), w * 0.85] : [w * (0.4 + 0.2 * rnd()), h * 0.08, Math.PI / 2 + 0.2 * (rnd() - 0.5), h * 0.85];
    // (P2-754, punch row 71) a break in the plaster, not a hair: a wider gap that swells and pinches, plaster spalled
    // off along it in chips (the brown-grey render under the paint shows), a shadow on the lower lip and a lit upper lip
    paths.push(walk(along[0], along[1], along[2], along[3], 0.008 * ppm));
    const spall = new Float32Array(w * h);
    for (const p of paths) for (const [k, [x, y, wd]] of p.entries()) {
      const swell = 0.6 + 0.8 * N(x, y, 3, 2, 21);
      disc(field, w, h, x, y, Math.max(1.0, wd * swell), 1, 0.9);
      if (k % 6 === 0 && rnd() < 0.7) disc(spall, w, h, x + (rnd() - 0.5) * wd * 3, y + (rnd() - 0.5) * wd * 3, wd * (2.0 + 3.0 * rnd()), 1, 2.0);
    }
    const lip = new Float32Array(w * h);
    for (const p of paths) for (const [x, y, wd] of p) disc(lip, w, h, x + 1.5, y + 2, Math.max(2, wd * 2.4), 0.6, 1.5);
    for (let i = 0; i < w * h; i++) {
      const f = field[i]; const sp = spall[i] * (0.75 + 0.25 * N(i % w, Math.floor(i / w), 22, 3, 23)); const l = Math.max(0, lip[i] - f - sp);
      const col = f > 0.5 ? [66, 56, 48] : (sp > l ? mix([156, 140, 120], [124, 110, 94], N(i % w, Math.floor(i / w), 16, 3, 24)) : [84, 72, 62]);
      put(o, i, col, Math.max(f * 0.92, sp * 0.8, l * 0.5));
      o.height[i] = clamp(1 - f - 0.5 * sp); o.rough[i] = 0.92;
    }
  } else if (R.kind === 'notice') {
    // a notice painted by hand on the wall: brush letters (and a lime band behind some), worn away in patches
    let band = null;
    if (R.band) {
      band = new Float32Array(w * h); const b = hexRgb(R.band);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / w; const v = y / h; const edge = 0.04 + 0.05 * N(x, y, 9, 3, 7);
        band[y * w + x] = L.smoothstep(0, edge, Math.min(u, 1 - u, v * 0.6, (1 - v) * 0.6) - 0.1 + 0.08 * (N(x, y, 4, 3, 8) - 0.5));
      }
      for (let i = 0; i < w * h; i++) put(o, i, b, band[i] * 0.88);
    }
    // each line is set large, trimmed to its ink and fitted into its share of the cell (84 percent of the width)
    const comps = [];
    for (const [k, t] of R.text.entries()) {
      const fam = /[a-z]/i.test(t.s) ? 'Helvetica Neue, Arial' : 'Kohinoor Devanagari';
      const svg = Buffer.from(`<svg width="${w * 4}" height="${Math.round(h * 2)}" xmlns="http://www.w3.org/2000/svg"><text x="10" y="${Math.round(h * 1.3)}" font-family="${fam}" font-weight="bold" font-size="${Math.round(h * t.size * 1.6)}" fill="${t.fill}">${t.s}</text></svg>`);
      const trimmed = await sharp(await sharp(svg).png().toBuffer()).trim({ threshold: 1 }).png().toBuffer();
      const share = R.text.length === 1 ? [0.18, 0.82] : (k === 0 ? [0.12, 0.56] : [0.62, 0.9]);
      const lh = Math.round(h * (share[1] - share[0]));
      const fitted = await sharp(trimmed).resize(Math.round(w * 0.84), lh, { fit: 'inside' }).png().toBuffer();
      const fm = await sharp(fitted).metadata();
      comps.push({ input: fitted, left: Math.round((w - fm.width) / 2), top: Math.round(h * share[0] + (lh - fm.height) / 2) });
    }
    const txt = await raw(sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).ensureAlpha());
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const ta = txt.data[i * 4 + 3] / 255;
      if (ta <= 0) continue;
      const wear = L.smoothstep(0.32, 0.52, N(x, y, 7, 5, 9)) * (0.75 + 0.25 * N(x, y, 60, 2, 10));
      const a = ta * wear * 0.92;
      const base = band ? [o.rgba[i * 4], o.rgba[i * 4 + 1], o.rgba[i * 4 + 2]] : null;
      const ba = band ? band[i] * 0.88 : 0;
      const outA = a + ba * (1 - a);
      const col = [0, 1, 2].map((k) => (base ? (txt.data[i * 4 + k] * a + base[k] * ba * (1 - a)) / Math.max(1e-6, outA) : txt.data[i * 4 + k]));
      put(o, i, col.map(Math.round), outA);
    }
    for (let i = 0; i < w * h; i++) { o.height[i] = o.rgba[i * 4 + 3] / 255 * 0.15; o.rough[i] = 0.75; }
  } else if (R.kind === 'patch') {
    // a road or footpath patch: a cut of a surface set, darker or lighter than the road, with a ragged hand-cut rim
    const tile = await raw(sharp(path.join(ctx.root, 'game', 'assets', 'surfaces', R.surface, 'albedo.webp')).removeAlpha());
    const nor = await raw(sharp(path.join(ctx.root, 'game', 'assets', 'surfaces', R.surface, 'normal.webp')).removeAlpha());
    const sc = tile.w / 2 / ppm; // the set is 2 m in its tile
    o.normal = new Uint8Array(w * h * 3);
    const ox = Math.floor(rnd() * tile.w); const oy = Math.floor(rnd() * tile.h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const u = x / w; const v = y / h;
      // a hand-laid patch: a lumpy, roughly squared blob well inside the cell, its rim ragged where the tar ran out
      const q = Math.pow(Math.pow(Math.abs(u - 0.5) * 2.3, 4) + Math.pow(Math.abs(v - 0.5) * 2.3, 4), 0.25);
      const d = q + 0.32 * (N(x, y, 1.6, 4, 12) - 0.5) + 0.1 * (N(x, y, 9, 3, 11) - 0.5);
      const m = L.smoothstep(0.98, 0.9, d);
      const tx = (Math.floor(x * sc) + ox) % tile.w; const ty = (Math.floor(y * sc) + oy) % tile.h; const j = ty * tile.w + tx;
      const shade = R.shade * (0.94 + 0.12 * N(x, y, 1.5, 3, 13));
      // (P2-754) dust ground in, tyre grime and a darker sealed rim, so a patch reads as old (not new tar or clean cement)
      const dust = (R.dust ?? 0) * L.smoothstep(0.35, 0.75, N(x, y, 3, 4, 25));
      const grime = (R.dust ?? 0) * 0.5 * L.smoothstep(0.55, 0.8, N(x, y, 7, 3, 26));
      const rim = L.smoothstep(0.8, 0.95, d) * 0.25;
      const base = [0, 1, 2].map((k) => tile.data[j * 3 + k] * shade);
      const c = base.map((v, k) => (v * (1 - dust) + [150, 138, 120][k] * dust) * (1 - grime - rim) + [40, 36, 32][k] * (grime + rim));
      put(o, i, c.map((v) => Math.round(clamp(v, 0, 255))), m);
      for (let k = 0; k < 3; k++) o.normal[i * 3 + k] = nor.data[j * 3 + k];
      o.height[i] = m; o.rough[i] = 0.85;
    }
  } else if (R.kind === 'oil') {
    // an engine-oil blot: dark, with a sheen (low roughness), soaked rings and drops; a trail is blots along a line
    const blots = R.trail ? Array.from({ length: 6 }, (_, k) => [w * (0.5 + 0.12 * (rnd() - 0.5)), h * (0.12 + 0.76 * k / 5), (0.05 + 0.06 * rnd()) * ppm]) : [[w * 0.5, h * 0.5, Math.min(w, h) * 0.34]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let f = 0;
      for (const [cx, cy, r] of blots) f = Math.max(f, L.smoothstep(1.0, 0.55, Math.hypot((x - cx) / 1.2, y - cy) / r + (N(x, y, 10, 4, 14) - 0.5) * 0.8));
      field[y * w + x] = f;
    }
    for (let i = 0; i < 18; i++) disc(field, w, h, w * (0.15 + 0.7 * rnd()), h * (0.1 + 0.8 * rnd()), (0.004 + rnd() * 0.01) * ppm, 0.7);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const f = field[i];
      const a = f * (R.faded ? 0.45 : 0.78) * (0.75 + 0.25 * N(x, y, 25, 3, 15));
      put(o, i, mix([34, 30, 26], [12, 11, 10], f), a);
      o.rough[i] = (R.faded ? 0.55 : 0.18) + (1 - f) * 0.4;
    }
  } else if (R.kind === 'skid') {
    // a rubber skid: a tread-width band along the cell, patchy, with grooves, faded in and out along its length
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const u = x / w; const v = y / h;
      const edge = 0.12 + 0.06 * (N(0, y, 4, 3, 16) - 0.5);
      const across = L.smoothstep(edge - 0.08, edge + 0.08, Math.min(u, 1 - u) + 0.04 * (N(x, y, 20, 2, 17) - 0.5));
      const along = L.smoothstep(0, 0.25, v) * L.smoothstep(1, 0.45, v) * (0.6 + 0.4 * N(0, y, 3, 3, 18));
      const groove = 0.75 + 0.25 * Math.sin(u * Math.PI * 10);
      const a = across * along * groove * (0.55 + 0.45 * N(x, y, 18, 4, 19)) * 0.62;
      put(o, i, [26, 24, 22], a); o.rough[i] = 0.55;
    }
  } else if (R.kind === 'gutter') {
    // the wet gutter line along a kerb foot (kerb at x = 0): wet and dark at the kerb, an irregular drying edge, silt
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const u = x / w; const v = y / h;
      const reach = 0.55 + 0.3 * N(0, y, 2.5, 4, 20);
      const k0 = 0.03 + 0.14 * N(0, y, 9, 4, 21); const kerb = L.smoothstep(k0, k0 + 0.06, u);
      const wet = L.smoothstep(reach, reach - 0.25, u + 0.08 * (N(x, y, 16, 3, 22) - 0.5)) * kerb;
      const ends = L.smoothstep(0, 0.12, v) * L.smoothstep(1, 0.88, v);
      const silt = L.smoothstep(0.55, 0.75, N(x, y, 9, 4, 23)) * wet;
      put(o, i, mix([46, 42, 36], [96, 86, 70], silt), wet * ends * (0.62 + 0.25 * silt));
      o.rough[i] = 0.1 + 0.6 * silt + 0.3 * (1 - wet);
    }
    for (let k = 0; k < (R.puddles ?? 0); k++) {
      const cx = w * (0.2 + 0.3 * rnd()); const cy = h * (0.2 + 0.6 * rnd()); const r = (0.05 + 0.05 * rnd()) * ppm;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; const p = L.smoothstep(1, 0.7, Math.hypot(x - cx, (y - cy) * 0.6) / r + 0.3 * (N(x, y, 14, 3, 24) - 0.5));
        if (p > 0) { o.rgba[i * 4 + 3] = Math.max(o.rgba[i * 4 + 3], Math.round(p * 0.7 * 255 * L.smoothstep(0, 0.12, y / h) * L.smoothstep(1, 0.88, y / h))); o.rough[i] = Math.min(o.rough[i], 0.05); }
      }
    }
  } else if (R.kind === 'dust') {
    // dust drift against a wall foot (wall along y = 0) or into a corner (walls along y = 0 and x = 0): grain heaped
    // at the wall, thinning outward in tongues
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const u = x / w; const v = y / h;
      const d = (R.corner ? Math.min(u, v) * 0.6 + Math.hypot(u, v) * 0.4 : v) + 0.15 * (N(x, y, 8, 3, 34) - 0.5);
      const reach = 0.25 + 0.7 * N(x, y * 0.4, 5, 4, 25);
      const along = R.corner ? 1 : L.smoothstep(0, 0.08 + 0.35 * N(x * 0.3, y, 6, 4, 26), Math.min(u, 1 - u));
      const near = L.smoothstep(0, 0.06 + 0.05 * N(x, y, 10, 3, 27), Math.min(u, v) + 0.05) ;
      const f = L.smoothstep(reach, 0.05, d) * along * (R.corner ? near : L.smoothstep(0, 0.07, v + 0.04 * N(x, 0, 12, 2, 28)));
      const grain = 0.6 + 0.4 * N(x, y, 120, 2, 29);
      put(o, i, mix([176, 160, 128], [140, 124, 96], N(x, y, 18, 3, 30)), f * grain * 0.8);
      o.height[i] = f * grain; o.rough[i] = 0.95;
    }
  } else if (R.kind === 'paint') {
    // a dried paint spill: a splash with a sharp rim and drops, scuffed by tyres in one direction
    const col = hexRgb(R.colour); const cx = w * 0.48; const cy = h * 0.5; const r0 = Math.min(w, h) * 0.28;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) field[y * w + x] = L.smoothstep(1.0, 0.9, Math.hypot(x - cx, (y - cy) * 1.1) / r0 + (N(x, y, 9, 4, 31) - 0.5) * 0.9);
    for (let i = 0; i < 30; i++) { const a = rnd() * 6.283; const dd = r0 * (1 + rnd() * 0.9); disc(field, w, h, cx + Math.cos(a) * dd, cy + Math.sin(a) * dd, (0.003 + rnd() * 0.012) * ppm, 1, 0.8); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; const scuff = L.smoothstep(0.35, 0.6, N(x * 0.15, y * 3, 12, 4, 32));
      const a = field[i] * (1 - 0.6 * scuff) * 0.95;
      put(o, i, mix(col, [120, 112, 100], 0.25 * scuff + 0.15 * N(x, y, 30, 2, 33)), a);
      o.height[i] = field[i] * 0.4; o.rough[i] = 0.45 + 0.3 * scuff;
    }
  } else if (R.kind === 'scatter') {
    // dry leaves blown into a loose heap: whole leaves of an ambientCG leaf atlas at real size, laid over each other
    const src = await ctx.source(R.from);
    const leaves = [[24, 88, 480, 296], [528, 120, 488, 296], [1048, 120, 472, 320], [1544, 104, 472, 320], [32, 600, 480, 296], [528, 608, 488, 288], [48, 1152, 440, 264], [1568, 1176, 432, 224], [40, 1688, 432, 224]];
    const comps = [];
    for (let k = 0; k < R.count; k++) {
      const r = leaves[Math.floor(rnd() * leaves.length)];
      const lw = Math.round(R.leaf_m * ppm * (0.75 + 0.5 * rnd())); const lh = Math.round(lw * r[3] / r[2]);
      const img = await rawIn(src.rgba, src.w, src.h, 4).extract({ left: r[0], top: r[1], width: r[2], height: r[3] }).png().toBuffer();
      const leaf = await sharp(await sharp(img).resize(lw, lh).png().toBuffer()).rotate(Math.round(rnd() * 360), { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      const m = await sharp(leaf).metadata();
      const ang = rnd() * 6.283; const rad = 0.32 * Math.sqrt(rnd());
      comps.push({ input: leaf, left: Math.round(clamp(w * (0.5 + rad * Math.cos(ang)) - m.width / 2, 0, w - m.width)), top: Math.round(clamp(h * (0.5 + rad * Math.sin(ang) * 0.9) - m.height / 2, 0, h - m.height)) });
    }
    const c = await raw(sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comps).ensureAlpha());
    o.rgba.set(c.data);
    for (let i = 0; i < w * h; i++) { o.height[i] = c.data[i * 4 + 3] / 255; o.rough[i] = 0.85; }
  } else throw new Error(`${e.id}: unknown recipe ${R.kind}`);
  return o;
}

/** Normal (GL) from a height field: central differences, tilt by `k`, blended to flat where alpha is 0. */
function heightNormal(height, alpha, w, h, k, src = null) {
  const n = new Uint8Array(w * h * 3);
  const H = (x, y) => height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; const a = alpha[i * 4 + 3] / 255;
    let nx; let ny; let nz;
    if (src) { nx = src[i * 3] / 127.5 - 1; ny = src[i * 3 + 1] / 127.5 - 1; nz = src[i * 3 + 2] / 127.5 - 1; } else {
      nx = -(H(x + 1, y) - H(x - 1, y)) * k; ny = (H(x, y + 1) - H(x, y - 1)) * k; nz = 1;
    }
    nx *= a; ny *= a; nz = nz * a + (1 - a);
    const l = Math.hypot(nx, ny, nz) || 1;
    n[i * 3] = Math.round((nx / l * 0.5 + 0.5) * 255); n[i * 3 + 1] = Math.round((ny / l * 0.5 + 0.5) * 255); n[i * 3 + 2] = Math.round((nz / l * 0.5 + 0.5) * 255);
  }
  return n;
}

/** Fills the colour under transparent pixels from their neighbours (so mips do not bleed a black rim). */
async function bleed(rgba, w, h) {
  const pre = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3]; for (let k = 0; k < 3; k++) pre[i * 4 + k] = Math.round(rgba[i * 4 + k] * a / 255); pre[i * 4 + 3] = a; }
  const bl = await raw(rawIn(pre, w, h, 4).blur(Math.max(2, Math.min(w, h) / 12)));
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3]; const ba = bl.data[i * 4 + 3];
    if (a > 24 || ba < 1) continue;
    const t = 1 - a / 24;
    for (let k = 0; k < 3; k++) rgba[i * 4 + k] = Math.round(rgba[i * 4 + k] * (1 - t) + clamp(bl.data[i * 4 + k] * 255 / ba, 0, 255) * t);
  }
}

/** Builds one entry's cell: colour+alpha, normal, ORM, and its measures. */
export async function buildEntry(e, w, h, ppm, ctx) {
  const o = e.src === 'code' ? await fromCode(e, w, h, ppm, ctx) : await fromSource(e, w, h, ctx);
  const win = L.cellWindow(w, h, e.fade, e.id.length * 7 + w);
  for (let i = 0; i < w * h; i++) o.rgba[i * 4 + 3] = Math.round(o.rgba[i * 4 + 3] * win[i]);
  const relief = e.relief ?? 0.2; const sign = e.sign ?? 1;
  let hsm = o.height;
  if (!o.normal) {
    const b = await raw(rawIn(Uint8Array.from(o.height, (v) => Math.round(clamp(v) * 255)), w, h, 1).blur(1.2));
    hsm = Float32Array.from(b.data, (v) => (v / 255) * sign);
  }
  const normal = heightNormal(hsm, o.rgba, w, h, relief * 6, o.normal);
  const orm = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const a = o.rgba[i * 4 + 3] / 255;
    const occ = sign < 0 ? 1 - 0.55 * clamp(1 - o.height[i]) * a : 1 - 0.15 * a * clamp(1 - o.height[i]);
    orm[i * 3] = Math.round(clamp(occ) * 255); orm[i * 3 + 1] = Math.round(clamp(o.rough[i]) * 255); orm[i * 3 + 2] = 0;
  }
  await bleed(o.rgba, w, h);
  const alpha = Uint8Array.from({ length: w * h }, (_, i) => o.rgba[i * 4 + 3]);
  return { rgba: o.rgba, normal, orm, w, h, measure: L.squareEdge(alpha, w, h), coverage: alpha.reduce((s, v) => s + v, 0) / (255 * w * h) };
}

/** Source metadata of an entry for the index. */
function credit(e) {
  if (e.src === 'code') {
    const c = L.LICENCES.code();
    const base = e.recipe.kind === 'patch' ? `; cut from the surface set ${e.recipe.surface} (game/assets/surfaces, CC0)` : e.recipe.kind === 'scatter' ? `; leaves of ambientCG ${L.SOURCES[e.recipe.from].asset} (CC0)` : '';
    return { source: `code recipe ${e.recipe.kind}${base}`, licence: c.licence + (base ? ' plus CC0-1.0 parts' : ''), credit: c.credit + (e.recipe.kind === 'scatter' ? `; ${L.LICENCES.ambientcg(L.SOURCES[e.recipe.from].asset).credit}` : '') };
  }
  const s = L.SOURCES[e.src.id];
  const lic = s.kind === 'acg' ? L.LICENCES.ambientcg(s.asset) : L.LICENCES.owner(s.request);
  return { source: s.kind === 'acg' ? `ambientCG ${s.asset} rect ${e.src.rect.join(',')}` : `${s.file} rect ${e.src.rect.join(',')}`, licence: lic.licence, credit: lic.credit };
}

/** Builds one atlas: packs, builds every cell, writes the maps and atlas.json. Returns { index, cells, maps }. */
export async function buildAtlas(name, entries, ctx) {
  const fit = L.fitAtlas(entries);
  if (!fit) throw new Error(`atlas ${name}: the entries do not fit 2048 px at ${Math.round(L.PX_PER_M * (1 - L.LIMITS.scale))} px per metre or more`);
  const S = L.ATLAS_PX;
  const alb = new Uint8Array(S * S * 4); const nor = new Uint8Array(S * S * 3); const orm = new Uint8Array(S * S * 3);
  for (let i = 0; i < S * S; i++) { nor[i * 3] = 128; nor[i * 3 + 1] = 128; nor[i * 3 + 2] = 255; orm[i * 3] = 255; orm[i * 3 + 1] = 255; }
  const index = []; const cells = [];
  for (const [k, e] of entries.entries()) {
    const [w, h] = fit.cells[k]; const [x0, y0] = fit.at[k];
    const c = await buildEntry(e, w, h, fit.ppm, ctx);
    for (let y = 0; y < h; y++) {
      alb.set(c.rgba.subarray(y * w * 4, (y + 1) * w * 4), ((y0 + y) * S + x0) * 4);
      nor.set(c.normal.subarray(y * w * 3, (y + 1) * w * 3), ((y0 + y) * S + x0) * 3);
      orm.set(c.orm.subarray(y * w * 3, (y + 1) * w * 3), ((y0 + y) * S + x0) * 3);
    }
    const cr = credit(e);
    const ppm = [w / e.size[0], h / e.size[1]];
    index.push({
      id: e.id, class: e.cls, rect: [x0, y0, w, h], uv: [x0 / S, y0 / S, (x0 + w) / S, (y0 + h) / S].map((v) => +v.toFixed(6)),
      size_m: e.size, px_per_m: ppm.map((v) => Math.round(v)), anchor: e.anchor || 'centre', ...cr,
      measures: { box_edge: +c.measure.edge.toFixed(4), straight: +c.measure.straight.toFixed(3), hard_square: c.measure.hard, coverage: +c.coverage.toFixed(3) },
    });
    cells.push({ e, c, ppm });
  }
  const dir = path.join(ctx.root, 'game', 'assets', 'decals', name);
  fs.mkdirSync(dir, { recursive: true });
  await rawIn(alb, S, S, 4).webp({ quality: 92, alphaQuality: 100, effort: 5, smartSubsample: true }).toFile(path.join(dir, 'albedo.webp'));
  await rawIn(nor, S, S, 3).webp({ lossless: true, effort: 5 }).toFile(path.join(dir, 'normal.webp'));
  await rawIn(orm, S, S, 3).webp({ lossless: true, effort: 5 }).toFile(path.join(dir, 'orm.webp'));
  const doc = {
    _doc: `Decal atlas "${name}" (P2-753, tools/assets/decal_atlas.mjs). ${S} px square. albedo.webp: sRGB colour, alpha the coverage (every cell fades to 0 at its border, colour bled under the clear parts, ${L.PAD} px gutter). normal.webp: OpenGL tangent normal (+X right, +Y green up; Godot convention), flat outside the cells. orm.webp: R occlusion, G roughness, B metal (linear). Per entry: rect [x, y, w, h] px from the top left, uv [u0, v0, u1, v1], size_m the real size [w, h] in metres (h up the wall for wall decals, along the travel for ground strips), px_per_m, class, anchor (top: hangs from a sill, bracket or outlet; bottom: stands on a wall foot or shutter box), source, licence, credit, measures. Placed by game/world/kits/wear_decals.gd (P2-754: on by default in the golden corridor, recipe game/data/wear_decals.json) and the tracer front (tracer_decals.gd).`,
    atlas: name, px: S, px_per_m: Math.round(fit.ppm), entries: index,
  };
  fs.writeFileSync(path.join(dir, 'atlas.json'), `${JSON.stringify(doc, null, 1)}\n`);
  return { index, cells, maps: { alb, nor, orm }, ppm: fit.ppm, dir };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (w, h, text, size = 13, fill = '#e8e8e8') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><text x="3" y="${Math.round(h * 0.75)}" font-family="Helvetica, Arial" font-size="${size}" fill="${fill}">${esc(text)}</text></svg>`);

/** The contact sheet of one atlas (1600 px wide JPEG): the atlas colour over a checker, its normal and its roughness,
 * then every entry lit by a low sun from the top left on the surface it sits on, at true relative scale inside its
 * panel, with its id, class, real size, px per metre and the edge measures. */
export async function contactSheet(file, name, built, ctx) {
  const Wd = 1600; const S = L.ATLAS_PX; const top = 520; const G2 = 8;
  const checker = Buffer.from(`<svg width="${top}" height="${top}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="c" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#9a9a9a"/><rect width="16" height="16" fill="#6e6e6e"/><rect x="16" y="16" width="16" height="16" fill="#6e6e6e"/></pattern></defs><rect width="${top}" height="${top}" fill="url(#c)"/></svg>`);
  const albT = await rawIn(built.maps.alb, S, S, 4).resize(top, top).png().toBuffer();
  const panels = [
    ['albedo and alpha over a checker', await sharp(checker).composite([{ input: albT }]).png().toBuffer()],
    ['normal (GL, +Y up)', await rawIn(built.maps.nor, S, S, 3).resize(top, top).png().toBuffer()],
    ['roughness (orm G)', await rawIn(built.maps.orm, S, S, 3).extractChannel(1).resize(top, top).png().toBuffer()],
  ];
  // the backdrop each entry is shown on: a surface set tile at the same px per metre
  const back = name === 'wall' ? 'lime_wash' : 'asphalt_worn';
  const bt = await raw(sharp(path.join(ctx.root, 'game', 'assets', 'surfaces', back, 'albedo.webp')).removeAlpha().resize(Math.round(1024 * built.ppm / 512)));
  const cols = 6; const P = Math.floor((Wd - G2 * (cols + 1)) / cols); const T = 34;
  const maxM = Math.max(...built.cells.map(({ e }) => Math.max(...e.size)));
  const tiles = [];
  for (const { e, c } of built.cells) {
    const { w, h } = c; const img = new Uint8Array(w * h * 4);
    const lx = -0.55; const ly = 0.55; const lz = 0.63; const flat = 0.35 + 0.75 * lz;
    for (let i = 0; i < w * h; i++) {
      const nx = c.normal[i * 3] / 127.5 - 1; const ny = c.normal[i * 3 + 1] / 127.5 - 1; const nz = c.normal[i * 3 + 2] / 127.5 - 1;
      const shade = clamp(0.35 + 0.75 * (nx * lx + ny * ly + nz * lz), 0, 1.3) / flat;
      for (let k = 0; k < 3; k++) img[i * 4 + k] = clamp(c.rgba[i * 4 + k] * shade, 0, 255);
      img[i * 4 + 3] = c.rgba[i * 4 + 3];
    }
    const sc = (P - 8) / (maxM * built.ppm) * 1.6;
    const fw = Math.min(P - 8, Math.max(8, Math.round(w * sc))); const fh = Math.min(P - 8, Math.max(8, Math.round(h * sc)));
    const k2 = Math.min(fw / w, fh / h);
    const pic = await rawIn(img, w, h, 4).resize(Math.max(4, Math.round(w * k2)), Math.max(4, Math.round(h * k2))).png().toBuffer();
    const bg = await sharp(await rawIn(bt.data, bt.w, bt.h, 3).resize(Math.max(P, Math.round(bt.w * k2)), Math.max(P, Math.round(bt.h * k2))).png().toBuffer()).extract({ left: 0, top: 0, width: P, height: P }).png().toBuffer();
    const m = await sharp(pic).metadata();
    const panel = await sharp(bg).composite([{ input: pic, left: Math.round((P - m.width) / 2), top: Math.round((P - m.height) / 2) }]).png().toBuffer();
    const meas = L.squareEdge(Uint8Array.from({ length: w * h }, (_, i) => c.rgba[i * 4 + 3]), w, h);
    tiles.push({ panel, l1: `${e.id}  (${e.cls})`, l2: `${e.size[0]} x ${e.size[1]} m  ${Math.round(w / e.size[0])} px/m  edge ${meas.edge.toFixed(3)} run ${meas.straight.toFixed(2)}${meas.hard ? '  HARD' : ''}` });
  }
  const rows = Math.ceil(tiles.length / cols);
  const head = 40; const H = head + top + T + G2 + rows * (P + T + G2) + 40;
  const comps = [{ input: label(Wd, 34, `decal atlas "${name}": ${built.cells.length} entries, 2048 px, ${Math.round(built.ppm)} px per metre (target 512 +-20 percent); entries shown on ${back}, lit from the top left`, 18, '#ffffff'), left: 8, top: 4 }];
  panels.forEach(([t, b], i) => { comps.push({ input: label(top, 22, t, 14), left: G2 + i * (top + G2), top: head }, { input: b, left: G2 + i * (top + G2), top: head + 22 }); });
  tiles.forEach((t, i) => {
    const x = G2 + (i % cols) * (P + G2); const y = head + top + T + G2 + Math.floor(i / cols) * (P + T + G2);
    comps.push({ input: t.panel, left: x, top: y }, { input: label(P, 16, t.l1, 12, '#ffffff'), left: x, top: y + P }, { input: label(P, 16, t.l2, 11, t.l2.includes('HARD') ? '#ff6060' : '#bbbbbb'), left: x, top: y + P + 16 });
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: Wd, height: H, channels: 3, background: '#26282a' } }).composite(comps).jpeg({ quality: 86 }).toFile(file);
  return file;
}

/** Runs the tool. Returns the exit code. `opts.root` points every path at a scratch copy in tests; `opts.fetch`
 * replaces the network; `opts.entries` and `opts.sources` replace the tables. */
export async function run(argv, opts = {}) {
  const args = parseArgs(argv, { booleans: ['offline', 'list'] });
  const chk = checkCliArgs(args, ['atlas', 'offline', 'list'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); return chk.exit; }
  const entries = opts.entries || L.ENTRIES;
  const atlases = args.atlas && args.atlas !== true ? [String(args.atlas)] : ['wall', 'ground'];
  if (atlases.some((a) => !L.CLASSES[a])) { console.log(`unknown atlas ${args.atlas}\n\n${USAGE}`); return 2; }
  const probs = L.entryProblems(entries, opts.sources || L.SOURCES);
  if (probs.length && !opts.entries) { console.log(`refused: the entry table has problems:\n${probs.join('\n')}`); return 1; }
  if (args.list) {
    for (const a of atlases) {
      const es = entries.filter((e) => e.atlas === a); const fit = L.fitAtlas(es);
      console.log(`atlas ${a}: ${es.length} entries, ${fit ? `${Math.round(fit.ppm)} px per metre` : 'DOES NOT FIT'}`);
      for (const e of es) console.log(`  ${e.id.padEnd(22)} ${e.cls.padEnd(15)} ${e.size.join(' x ').padEnd(12)} ${e.src === 'code' ? `code ${e.recipe.kind}` : e.src.id}`);
    }
    return 0;
  }
  const root = opts.root || ROOT;
  const sourcesFile = path.join(root, 'data', 'SOURCES.json');
  const pins = readJ(sourcesFile, { files: {} }); pins.files ||= {};
  const cache = new Map();
  const ctx = {
    root, offline: !!args.offline, pins, fetch: opts.fetch || fetch,
    source: async (id) => {
      if (!cache.has(id)) {
        const local = await ensureSource(id, ctx);
        if (!ctx.offline) fs.writeFileSync(sourcesFile, `${JSON.stringify(pins, null, 2)}\n`);
        const s = await loadSource(local);
        s.files = { roughFile: local.rough, dispFile: local.disp };
        cache.set(id, s);
      }
      return cache.get(id);
    },
  };
  let bad = 0;
  for (const a of atlases) {
    const es = entries.filter((e) => e.atlas === a);
    try {
      const built = await buildAtlas(a, es, ctx);
      const sheet = await contactSheet(path.join(root, 'harness', 'reports', 'surfaces', `decals_${a}.jpg`), a, built, ctx);
      console.log(`\natlas ${a}: ${es.length} entries at ${Math.round(built.ppm)} px per metre (${((built.ppm / L.PX_PER_M - 1) * 100).toFixed(1)} percent), ${path.relative(root, built.dir)}, sheet ${path.relative(root, sheet)}`);
      console.log(`${'entry'.padEnd(22)} ${'class'.padEnd(15)} ${'size m'.padEnd(12)} px/m     edge  run   cover`);
      for (const r of built.index) {
        const off = r.px_per_m.some((v) => Math.abs(v / L.PX_PER_M - 1) > L.LIMITS.scale);
        console.log(`${r.id.padEnd(22)} ${r.class.padEnd(15)} ${r.size_m.join(' x ').padEnd(12)} ${r.px_per_m.join('x').padEnd(8)} ${r.measures.box_edge.toFixed(3)} ${r.measures.straight.toFixed(2)}  ${r.measures.coverage.toFixed(2)}${r.measures.hard_square ? '  HARD SQUARE EDGE' : ''}${off ? '  SCALE OFF' : ''}`);
        if (r.measures.hard_square || off) bad++;
      }
    } catch (err) { console.log(`atlas ${a}: refused: ${err.message}`); if (process.env.DECAL_DEBUG) console.log(err.stack); bad++; }
  }
  console.log(`\n${bad ? `${bad} problem(s)` : 'every entry passed'} (no box edge over ${(L.LIMITS.boxEdge * 255).toFixed(0)}/255, no straight side run of ${L.LIMITS.straight * 100} percent or more, ${L.PX_PER_M} px per metre within ${L.LIMITS.scale * 100} percent)`);
  return bad ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  process.exit(await run(process.argv.slice(2)));
}
