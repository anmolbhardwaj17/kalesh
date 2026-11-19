#!/usr/bin/env node
// Split a four-view character turnaround sheet (front, left side, back, right side in one row) into four images,
// one per view, for image to 3D tools that want separate views (owner 2026-11-20).
//   node harness/bin/split4.mjs <sheet.png|jpg|webp> <id>
// Writes assets_inbox/turnarounds/<id>/1_front.png, 2_left.png, 3_back.png, 4_right.png and a contact sheet
// _check.png. Finds the four figures by the columns that differ from the plain background (sampled at the
// corners); falls back to four equal quarters when it does not find exactly four.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const NAMES = ['1_front', '2_left', '3_back', '4_right'];

export function findFigures(cols, width) {
  // cols: per-column count of non-background pixels. Returns [[x0, x1], ...] of the figure runs.
  const on = cols.map((c) => c > 2);
  let runs = [];
  for (let x = 0; x < width; x++) {
    if (!on[x]) continue;
    const s = x;
    while (x < width && on[x]) x++;
    runs.push([s, x - 1]);
  }
  const gap = Math.max(4, Math.round(width * 0.012)); // join hands, gamchha ends and hair strands to their figure
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r[0] - last[1] <= gap) last[1] = r[1];
    else merged.push([...r]);
  }
  const big = merged.filter((r) => r[1] - r[0] >= width * 0.04);
  if (big.length === 4) return big;
  const q = width / 4;
  return [0, 1, 2, 3].map((i) => [Math.round(i * q), Math.round((i + 1) * q) - 1]);
}

async function main() {
  const [src, id] = process.argv.slice(2);
  if (!src || !id) {
    console.error('usage: node harness/bin/split4.mjs <sheet image> <id>');
    process.exit(2);
  }
  const img = sharp(src).removeAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const px = (x, y) => { const i = (y * w + x) * ch; return [data[i], data[i + 1], data[i + 2]]; };
  const corners = [px(2, 2), px(w - 3, 2), px(2, h - 3), px(w - 3, h - 3)];
  const bg = [0, 1, 2].map((k) => corners.reduce((a, c) => a + c[k], 0) / 4);
  const cols = new Array(w).fill(0);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) {
    const p = px(x, y);
    if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 36) cols[x]++;
  }
  const figs = findFigures(cols, w);
  const found = figs.length === 4 && figs.some((f, i) => f[0] !== Math.round(i * w / 4));
  const out = path.join('assets_inbox', 'turnarounds', id);
  fs.mkdirSync(out, { recursive: true });
  const files = [];
  for (let i = 0; i < 4; i++) {
    const [x0, x1] = figs[i];
    const pad = Math.round((x1 - x0 + 1) * 0.12);
    const left = Math.max(0, x0 - pad);
    const right = Math.min(w - 1, x1 + pad);
    const file = path.join(out, `${NAMES[i]}.png`);
    // each view on its own background, padded to a 2:3 portrait so the figure keeps room around it
    const cw = right - left + 1;
    const tw = Math.max(cw, Math.round(h * 2 / 3));
    await sharp(src).removeAlpha().extract({ left, top: 0, width: cw, height: h })
      .extend({ left: Math.floor((tw - cw) / 2), right: Math.ceil((tw - cw) / 2), background: { r: Math.round(bg[0]), g: Math.round(bg[1]), b: Math.round(bg[2]) } })
      .png().toFile(file);
    files.push(file);
  }
  const thumbs = await Promise.all(files.map((f) => sharp(f).resize({ height: 600 }).png().toBuffer()));
  const metas = await Promise.all(thumbs.map((t) => sharp(t).metadata()));
  const total = metas.reduce((a, m) => a + m.width, 0);
  let x = 0;
  await sharp({ create: { width: total, height: 600, channels: 3, background: '#808080' } })
    .composite(thumbs.map((t, i) => { const c = { input: t, left: x, top: 0 }; x += metas[i].width; return c; }))
    .png().toFile(path.join(out, '_check.png'));
  console.log(`${id}: ${found ? 'four figures found' : 'split into equal quarters (figures not found)'} -> ${out}/{${NAMES.join(',')}}.png`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
