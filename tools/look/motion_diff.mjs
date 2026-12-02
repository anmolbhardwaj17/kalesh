#!/usr/bin/env node
// P2-058: what moves in a short clip of a fixed view. Reads the frames <view>_m<k>_<light>.png (p2058_motion.js) and
// writes one sheet per view: frame 0 beside the same frame with every pixel that changed by more than `--min` (8 of
// 255 in luma) in any later frame painted red, plus an optional zoomed crop (--crop x,y,w,h in frame pixels) of the
// first and the middle frame side by side. Prints the share of changed pixels in the whole frame and in the crop.
// People and cars move too: the sheet is read by eye for what else moved (trees, the flag, birds).
// Use: node tools/look/motion_diff.mjs --dir harness/reports/shots --view pd01_to_lahori --light day [--crop 1100,380,140,90] [--out <png>]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const dir = opt('dir', 'harness/reports/shots');
const view = opt('view');
const light = opt('light', 'day');
const min = Number(opt('min', '6'));
// the block (px) the luma is averaged over before comparing: the temporal anti-aliasing's jitter moves every edge by
// a pixel from frame to frame, which a block's mean does not see; a fold or a bird does
const block = Number(opt('block', '4'));
const crop = opt('crop') ? opt('crop').split(',').map(Number) : null;
const out = opt('out', path.join('harness/reports/look/p2058', `${view}_${light}_motion.png`));
if (!view) {
  console.error('motion_diff.mjs: --view <name> is required');
  process.exit(2);
}
const files = [];
for (let k = 0; k < 12; k++) {
  const f = path.join(dir, `${view}_m${k}_${light}.png`);
  if (fs.existsSync(f)) files.push(f);
}
if (files.length < 2) {
  console.error(`motion_diff.mjs: fewer than 2 frames of ${view}_m<k>_${light}.png in ${dir}`);
  process.exit(1);
}
const read = async (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const first = await read(files[0]);
const { width: W, height: H } = first.info;
const luma = (b, i) => 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2];
const BW = Math.ceil(W / block);
const BH = Math.ceil(H / block);
const means = (b) => {
  const m = new Float32Array(BW * BH);
  const n = new Float32Array(BW * BH);
  for (let p = 0; p < W * H; p++) {
    const q = Math.floor(Math.floor(p / W) / block) * BW + Math.floor((p % W) / block);
    m[q] += luma(b, p * 3);
    n[q]++;
  }
  for (let q = 0; q < m.length; q++) m[q] /= n[q];
  return m;
};
const m0 = means(first.data);
const movedB = new Uint8Array(BW * BH);
for (const f of files.slice(1)) {
  const mk = means((await read(f)).data);
  for (let q = 0; q < m0.length; q++) if (Math.abs(mk[q] - m0[q]) > min) movedB[q] = 1;
}
const moved = new Uint8Array(W * H);
for (let p = 0; p < W * H; p++) moved[p] = movedB[Math.floor(Math.floor(p / W) / block) * BW + Math.floor((p % W) / block)];
const heat = Buffer.alloc(W * H * 3);
let all = 0;
let inCrop = 0;
for (let p = 0; p < W * H; p++) {
  const x = p % W;
  const y = Math.floor(p / W);
  const c = crop && x >= crop[0] && x < crop[0] + crop[2] && y >= crop[1] && y < crop[1] + crop[3];
  if (moved[p]) {
    all++;
    if (c) inCrop++;
    heat[p * 3] = 255;
    heat[p * 3 + 1] = 30;
    heat[p * 3 + 2] = 30;
  } else {
    for (let ch = 0; ch < 3; ch++) heat[p * 3 + ch] = Math.round(first.data[p * 3 + ch] * 0.45);
  }
}
const half = Math.round(W / 2);
const hh = Math.round(H / 2);
const tiles = [
  { input: await sharp(files[0]).resize(half, hh).png().toBuffer(), left: 0, top: 0 },
  { input: await sharp(heat, { raw: { width: W, height: H, channels: 3 } }).resize(half, hh).png().toBuffer(), left: half, top: 0 },
];
let sheetH = hh;
if (crop) {
  const zw = half;
  const zh = Math.round((half * crop[3]) / crop[2]);
  const ext = { left: crop[0], top: crop[1], width: crop[2], height: crop[3] };
  const mid = files[Math.floor(files.length / 2)];
  tiles.push({ input: await sharp(files[0]).extract(ext).resize(zw, zh, { kernel: 'nearest' }).png().toBuffer(), left: 0, top: hh });
  tiles.push({ input: await sharp(mid).extract(ext).resize(zw, zh, { kernel: 'nearest' }).png().toBuffer(), left: half, top: hh });
  sheetH += zh;
}
fs.mkdirSync(path.dirname(out), { recursive: true });
await sharp({ create: { width: half * 2, height: sheetH, channels: 3, background: '#000' } }).composite(tiles).png().toFile(out);
const share = (n, d) => `${((100 * n) / d).toFixed(2)}%`;
console.log(`MOTION ${view} ${light}: ${files.length} frames, changed over ${min}/255 luma in ${block} px blocks: ${share(all, W * H)} of the frame` +
  (crop ? `, ${share(inCrop, crop[2] * crop[3])} of the crop ${crop.join(',')} (${inCrop} px)` : '') + `; sheet ${out}`);
