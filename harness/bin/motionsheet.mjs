#!/usr/bin/env node
// P2-727: the motion library comparison video and sheet from the motion_compare scenario's shots.
//   node harness/bin/motionsheet.mjs [--fps 12]
// Reads harness/reports/shots/motion_<action>_<frame>.png (verify.mjs --only motion_compare) and
// game/data/people/motion_test.json (actions, libraries). Writes harness/reports/characters/motion_compare.mp4 (each
// action's frames with a caption: the action and the three libraries left to right, a gap named) and
// motion_compare.jpg (one frame of each action, two columns, about 1600 px wide).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = path.join(ROOT, 'harness/reports/shots');
const OUT = path.join(ROOT, 'harness/reports/characters');

/** The caption of one action: its name and, per library left to right, the clip or "gap". Pure. */
export function caption(test, action) {
  const libs = test.libraries.map((l) => ({ id: l.id, clip: (l.clips || {})[action] || '' }));
  return { title: action.replace(/_/g, ' '), libs: libs.map((l) => `${l.id.toUpperCase()}: ${l.clip ? l.clip : 'gap'}`) };
}

/** The frame files of each action, sorted by frame: {action: [file]}. Pure over a file list. */
export function framesOf(files, actions) {
  const out = {};
  for (const a of actions) {
    const re = new RegExp(`^motion_${a}_(\\d{3})\\.png$`);
    out[a] = files.filter((f) => re.test(f)).sort();
  }
  return out;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function svgCaption(w, c) {
  const col = w / c.libs.length;
  const cells = c.libs.map((t, i) => `<text x="${col * i + col / 2}" y="${w * 0.085}" font-size="${Math.round(w / 52)}" text-anchor="middle" fill="#fff" font-family="sans-serif">${esc(t)}</text>`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round(w * 0.1)}"><rect width="100%" height="100%" fill="#000" fill-opacity="0.55"/>`
    + `<text x="${w / 2}" y="${w * 0.038}" font-size="${Math.round(w / 34)}" text-anchor="middle" fill="#ffd54a" font-family="sans-serif" font-weight="bold">${esc(c.title)}</text>${cells}</svg>`);
}

async function main() {
  const fps = Number(process.argv[process.argv.indexOf('--fps') + 1]) || 12;
  const test = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/motion_test.json'), 'utf8'));
  const frames = framesOf(fs.readdirSync(SHOTS), test.actions);
  const tmp = fs.mkdtempSync(path.join(OUT, '.motion_'));
  fs.mkdirSync(OUT, { recursive: true });
  let n = 0;
  const tiles = [];
  try {
    for (const a of test.actions) {
      if (!frames[a].length) { console.log(`motionsheet: no frames of ${a} (run verify.mjs --only motion_compare)`); process.exit(1); }
      const meta = await sharp(path.join(SHOTS, frames[a][0])).metadata();
      const cap = svgCaption(meta.width, caption(test, a));
      for (const f of frames[a]) {
        const buf = await sharp(path.join(SHOTS, f)).composite([{ input: cap, top: 0, left: 0 }]).png().toBuffer();
        fs.writeFileSync(path.join(tmp, `f${String(n++).padStart(5, '0')}.png`), buf);
      }
      const pick = frames[a][Math.floor(frames[a].length / 3)];
      tiles.push(await sharp(await sharp(path.join(SHOTS, pick)).resize(800, 450).toBuffer()).composite([{ input: svgCaption(800, caption(test, a)), top: 0, left: 0 }]).toBuffer());
    }
    const mp4 = path.join(OUT, 'motion_compare.mp4');
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f%05d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', mp4], { encoding: 'utf8' });
    if (r.status !== 0) { console.log(`motionsheet: ffmpeg failed ${r.stderr}`); process.exit(1); }
    const rows = Math.ceil(tiles.length / 2);
    const jpg = path.join(OUT, 'motion_compare.jpg');
    await sharp({ create: { width: 1600, height: rows * 450, channels: 3, background: '#000' } })
      .composite(tiles.map((b, i) => ({ input: b, left: (i % 2) * 800, top: Math.floor(i / 2) * 450 }))).jpeg({ quality: 82 }).toFile(jpg);
    console.log(`motionsheet: ${path.relative(ROOT, mp4)} (${n} frames, ${(n / fps).toFixed(1)} s, ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB), ${path.relative(ROOT, jpg)}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
