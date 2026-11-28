#!/usr/bin/env node
// The reel motion engine (P2-119, P2-488): the one path to a finished cut. Composes a reel as motion design from the
// editor's edit.json over game plates; a thin CLI over the offline production library harness/cine (compose.mjs).
//
//   node harness/bin/motion.mjs <date> [--landscape] [--edit <file: edit_<name>.json writes motion_<name>*>] [--frames <a-b>] [--concurrency <n>] [--dry]
//
// Reads harness/reports/reels/<date>/edit.json (format: harness/bin/motion_lib.mjs) and the plates that
// `reel.mjs plates <date>` rendered (work/plates.json, work_landscape/plates.json, and work_build_<sha>/ for plates
// with a `build`). Plates play at 1x with no scale keys; cutouts and art get no outline, border or shadow; a subtitle is
// one line of at most 42 characters (REELS.md). Outputs in the reel folder: motion.mp4 (1080x1920) or
// motion_landscape.mp4 (1920x1080), motion_sheet[_landscape].jpg (every 0.25 s plus every cut),
// motion_render[_landscape].json (with the stillness check). Holds the heavy lock while the browser renders.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEdit, resolveEdit } from './motion_lib.mjs';
import { workDir } from '../cine/plates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function opt(args, k, d = null) { const i = args.indexOf(k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; }
function log(...a) { console.log('motion:', ...a); }

/** The plate files of an edit: <plate id> -> {file, mattes, frames, fps, audio (the game sound stem, P2-490)}, from the plates.json of the main and build renders. */
export function plateFilesOf(raw, dir, { landscape = false, date = path.basename(dir) } = {}) {
  const out = {};
  for (const [pid, p] of Object.entries(raw.plates || {})) {
    const pj = path.join(workDir(dir, { landscape, build: p.build }), 'plates.json');
    if (!fs.existsSync(pj)) throw new Error(`plate ${pid}: no ${path.relative(ROOT, pj)} (run reel.mjs plates ${date}${landscape ? ' --landscape' : ''}${p.build ? ` --build ${p.build}` : ''})`);
    const pl = JSON.parse(fs.readFileSync(pj, 'utf8'));
    const s = pl.shots.find((x) => x.id === p.shot);
    if (!s) throw new Error(`plate ${pid}: no shot ${p.shot} in ${path.relative(ROOT, pj)}`);
    out[pid] = { file: path.join(ROOT, s.clip), mattes: Object.fromEntries(s.mattes.map((m) => [m.id, path.join(ROOT, m.clip)])), frames: s.frames, fps: pl.fps || 60, audio: s.audio ? path.join(ROOT, s.audio) : null };
  }
  return out;
}

async function main(argv) {
  const args = argv.slice(2);
  const date = args.find((a, i) => !a.startsWith('--') && !['--edit', '--frames', '--concurrency'].includes(args[i - 1]));
  if (!date || args.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  const landscape = args.includes('--landscape');
  const dir = path.join(ROOT, 'harness', 'reports', 'reels', date);
  const editFile = opt(args, '--edit') ? path.resolve(opt(args, '--edit')) : path.join(dir, 'edit.json');
  const raw = JSON.parse(fs.readFileSync(editFile, 'utf8'));
  const plateFiles = plateFilesOf(raw, dir, { landscape, date });
  const v = validateEdit(raw, Object.keys(plateFiles), Object.fromEntries(Object.entries(plateFiles).map(([id, p]) => [id, p.frames / p.fps])));
  for (const wn of v.warnings) log(`warning: ${wn}`);
  if (v.errors.length) { log(`FAIL edit.json:\n  ${v.errors.join('\n  ')}`); return 1; }
  const edit = resolveEdit(raw);
  log(`${edit.layers.length} layers, ${edit.duration_s} s at ${edit.bpm} bpm (${edit.beats.length} beats), ${edit.cuts.length} cuts, ${landscape ? '1920x1080' : '1080x1920'}`);
  if (args.includes('--dry')) return 0;
  const { renderCut } = await import('../cine/compose.mjs');
  await renderCut({
    raw, edit, plateFiles, dir, date, editFile, landscape, log,
    frameRange: opt(args, '--frames') ? opt(args, '--frames').split('-').map(Number) : null,
    concurrency: Number(opt(args, '--concurrency', '2')),
  });
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv).then((c) => process.exit(c ?? 0), (e) => { console.log(`motion: FAIL ${e.stack || e.message}`); process.exit(1); });
}
