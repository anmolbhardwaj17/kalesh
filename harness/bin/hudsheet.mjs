#!/usr/bin/env node
// P2-1116: the HUD side by side sheet. Puts our shot (or a crop of it) beside a crop of a reference image, one row per
// pair, about 1600 px wide, under harness/reports/hud/<task id>/<name>.png, for an independent reader.
//   node harness/bin/hudsheet.mjs --task P2-1116 --name caption \
//     --row "harness/reports/shots/gp_hud_style_day.png@560,820,960,200=harness/design/reference/hud_owner_2026-12-10/caption_and_prompt.png@72,520,570,440" \
//     [--row ...] [--width 1600] [--title "text"]
// A row is OURS[@x,y,w,h]=REF[@x,y,w,h] (crop boxes in source pixels; no box takes the whole image). Each row scales
// both crops to one height so the pair fills the width with a gap, ours on the left, the reference on the right, each
// with a small caption. Pure layout in layoutRow and parseRow (tested in hudsheet.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
export const GAP = 16;
export const PAD = 16;
export const CAPTION_H = 28;

/** "file@x,y,w,h" to {file, box|null}. */
export function parseSide(s) {
  const at = s.lastIndexOf('@');
  if (at < 0) return { file: s, box: null };
  const nums = s.slice(at + 1).split(',').map(Number);
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n) || n < 0) || nums[2] <= 0 || nums[3] <= 0) throw new Error(`bad crop box in "${s}" (want x,y,w,h)`);
  return { file: s.slice(0, at), box: { left: nums[0], top: nums[1], width: nums[2], height: nums[3] } };
}

/** "OURS[@box]=REF[@box]" to {ours, ref}. */
export function parseRow(s) {
  const eq = s.indexOf('=');
  if (eq < 0) throw new Error(`a row is OURS[@x,y,w,h]=REF[@x,y,w,h] (got "${s}")`);
  return { ours: parseSide(s.slice(0, eq)), ref: parseSide(s.slice(eq + 1)) };
}

/** Clamps a box to an image of w by h (null: the whole image). */
export function clampBox(box, w, h) {
  if (!box) return { left: 0, top: 0, width: w, height: h };
  const left = Math.min(Math.max(0, Math.round(box.left)), w - 1);
  const top = Math.min(Math.max(0, Math.round(box.top)), h - 1);
  return { left, top, width: Math.max(1, Math.min(Math.round(box.width), w - left)), height: Math.max(1, Math.min(Math.round(box.height), h - top)) };
}

/** One row's layout: both crops at one height so a + gap + b fills the inner width. Answers {h, a: {w, h}, b: {w, h}}. */
export function layoutRow(a, b, width) {
  const inner = width - 2 * PAD - GAP;
  const ra = a.width / a.height;
  const rb = b.width / b.height;
  let h = inner / (ra + rb);
  // a very flat pair would be tiny: cap the height at the inner width so a tall crop does not run off the sheet
  h = Math.min(h, inner);
  const wa = Math.round(h * ra);
  const wb = Math.round(h * rb);
  return { h: Math.round(h), a: { w: wa, h: Math.round(h) }, b: { w: wb, h: Math.round(h) } };
}

function label(text, w) {
  const esc = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${CAPTION_H}"><text x="0" y="20" font-family="Helvetica, Arial, sans-serif" font-size="17" fill="#e8e8e4">${esc}</text></svg>`);
}

async function crop(side) {
  const f = path.resolve(ROOT, side.file);
  if (!fs.existsSync(f)) throw new Error(`no file ${side.file}`);
  const m = await sharp(f).metadata();
  const box = clampBox(side.box, m.width, m.height);
  return { buf: await sharp(f).extract(box).png().toBuffer(), box, name: path.basename(side.file), file: side.file };
}

/** The right side's caption word: "reference" for a file under a reference folder, else "ours" (our own shot). */
export function sideKind(file) {
  return /(^|[\\/])reference[\\/]/.test(String(file)) ? 'reference' : 'ours';
}

export async function makeSheet({ rows, width = 1600, out, title = '' }) {
  const comps = [];
  let y = PAD;
  if (title) { comps.push({ input: label(title, width - 2 * PAD), left: PAD, top: y }); y += CAPTION_H + 4; }
  for (const r of rows) {
    const a = await crop(r.ours);
    const b = await crop(r.ref);
    const L = layoutRow(a.box, b.box, width);
    comps.push({ input: label(`ours: ${a.name}`, L.a.w), left: PAD, top: y });
    comps.push({ input: label(`${sideKind(b.file)}: ${b.name}`, L.b.w), left: PAD + L.a.w + GAP, top: y });
    y += CAPTION_H;
    comps.push({ input: await sharp(a.buf).resize(L.a.w, L.a.h).png().toBuffer(), left: PAD, top: y });
    comps.push({ input: await sharp(b.buf).resize(L.b.w, L.b.h).png().toBuffer(), left: PAD + L.a.w + GAP, top: y });
    y += L.h + GAP;
  }
  const height = y - GAP + PAD;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: { r: 24, g: 25, b: 28 } } }).composite(comps).png().toFile(out);
  return { out, width, height };
}

function args(argv) {
  const o = { rows: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--row') { o.rows.push(parseRow(v)); i++; }
    else if (k === '--task') { o.task = v; i++; }
    else if (k === '--name') { o.name = v; i++; }
    else if (k === '--width') { o.width = Number(v); i++; }
    else if (k === '--title') { o.title = v; i++; }
    else if (k === '--help' || k === '-h') o.help = true;
    else throw new Error(`unknown argument ${k}`);
  }
  return o;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  try {
    const o = args(process.argv.slice(2));
    if (o.help || !o.task || !o.name || !o.rows.length) {
      console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
      process.exit(o.help ? 0 : 1);
    }
    if (!/^[A-Za-z0-9_-]+$/.test(o.task) || !/^[A-Za-z0-9_-]+$/.test(o.name)) throw new Error('--task and --name are plain words');
    const out = path.join(ROOT, 'harness', 'reports', 'hud', o.task, `${o.name}.png`);
    const r = await makeSheet({ rows: o.rows, width: o.width || 1600, out, title: o.title || '' });
    console.log(`hudsheet: ${path.relative(ROOT, r.out)} (${r.width}x${r.height})`);
  } catch (e) {
    console.error(`hudsheet: ${e.message}`);
    process.exit(1);
  }
}
