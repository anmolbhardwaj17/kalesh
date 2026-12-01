#!/usr/bin/env node
// P2-730: the before and after video of the crowd's playback life on one street at one time, from the crowd_life
// scenario's frames (life_<tag>_<nnn>.png, 10 a second; run once with params tag before on the old code, keep its frames).
//   node harness/bin/lifevideo.mjs [--before <dir>] [--after <dir>] [--out <dir>] [--fps 10]
// Defaults: before harness/reports/characters/p2730/before, after harness/reports/shots, out harness/reports/characters/p2730.
// Writes life_before.mp4, life_after.mp4, life_side_by_side.mp4 (before left, after right, a caption over each) and
// life_sheet.jpg (frames 0, 2, 4 and 6 s of both, before above after, about 1600 px wide).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const opt = (a, k, d) => { const i = a.indexOf(k); return i >= 0 && a[i + 1] ? a[i + 1] : d; };

/** The frame files of a tag in a folder, sorted (life_<tag>_<nnn>.png). Pure over a file list. */
export function framesOf(files, tag) {
  const re = new RegExp(`^life_${tag}_\\d{3}\\.png$`);
  return files.filter((f) => re.test(f)).sort();
}

function caption(w, text) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round(w * 0.06)}"><rect width="100%" height="100%" fill="#000" fill-opacity="0.55"/>`
    + `<text x="${w / 2}" y="${w * 0.042}" font-size="${Math.round(w / 36)}" text-anchor="middle" fill="#ffd54a" font-family="sans-serif" font-weight="bold">${text}</text></svg>`);
}

async function labelled(src, dst, text) {
  const m = await sharp(src).metadata();
  await sharp(src).composite([{ input: caption(m.width, text), top: 0, left: 0 }]).png().toFile(dst);
}

async function main(argv) {
  const a = argv.slice(2);
  if (a.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 7).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  const before = path.resolve(opt(a, '--before', path.join(ROOT, 'harness/reports/characters/p2730/before')));
  const after = path.resolve(opt(a, '--after', path.join(ROOT, 'harness/reports/shots')));
  const out = path.resolve(opt(a, '--out', path.join(ROOT, 'harness/reports/characters/p2730')));
  const fps = Number(opt(a, '--fps', '10'));
  const sets = { before: [before, framesOf(fs.readdirSync(before), 'before')], after: [after, framesOf(fs.readdirSync(after), 'after')] };
  for (const [k, [, f]] of Object.entries(sets)) if (!f.length) { console.log(`lifevideo: no life_${k}_<nnn>.png frames`); return 1; }
  const n = Math.min(sets.before[1].length, sets.after[1].length);
  const work = path.join(out, 'work');
  fs.mkdirSync(work, { recursive: true });
  const text = { before: 'BEFORE: one 0.35 s fade, a march, one idle for life, no head', after: 'AFTER: stroll, idle cycles, fades per change, head and gaze' };
  for (const k of ['before', 'after']) {
    const [dir, files] = sets[k];
    for (let i = 0; i < n; i++) await labelled(path.join(dir, files[i]), path.join(work, `${k}_${String(i).padStart(3, '0')}.png`), text[k]);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(work, `${k}_%03d.png`), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', path.join(out, `life_${k}.mp4`)], { stdio: 'inherit' });
    if (r.status !== 0) return 1;
  }
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, 'life_before.mp4'), '-i', path.join(out, 'life_after.mp4'), '-filter_complex', 'hstack=inputs=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(out, 'life_side_by_side.mp4')], { stdio: 'inherit' });
  if (r.status !== 0) return 1;
  // the sheet: 4 moments of each, before above after
  const at = [0, 2, 4, 6].map((s) => Math.min(n - 1, s * fps));
  const tile = 400;
  const rows = [];
  for (const k of ['before', 'after']) for (const i of at) rows.push({ k, i });
  const m = await sharp(path.join(work, `before_000.png`)).metadata();
  const th = Math.round((tile * m.height) / m.width);
  const comps = await Promise.all(rows.map(async ({ k, i }, j) => ({ input: await sharp(path.join(work, `${k}_${String(i).padStart(3, '0')}.png`)).resize(tile).toBuffer(), left: (j % 4) * tile, top: Math.floor(j / 4) * th })));
  await sharp({ create: { width: tile * 4, height: th * 2, channels: 3, background: '#000' } }).composite(comps).jpeg({ quality: 85 }).toFile(path.join(out, 'life_sheet.jpg'));
  console.log(`lifevideo: ${n} frames a side at ${fps} fps: ${path.relative(ROOT, path.join(out, 'life_side_by_side.mp4'))}, life_before.mp4, life_after.mp4, life_sheet.jpg`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv).then((c) => process.exit(c));
