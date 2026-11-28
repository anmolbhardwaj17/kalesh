#!/usr/bin/env node
// Plates, scouts and the plan lint of a reel (P2-107, P2-488, P2-489, P2-490; harness/design/REELS.md). A thin CLI over
// harness/cine (plates.mjs, scout.mjs, blurcheck.mjs). It never cuts, titles or mixes a reel: motion.mjs is the one path to a cut.
//
//   node harness/bin/reel.mjs plates <date> [--landscape] [--only <id,id>] [--keep] [--dry] [--storyboard <file>] [--build <sha>] [--no-blur]
//   node harness/bin/reel.mjs scout <date> [--shape vertical|landscape|both] [--only <id,id>] [--life on|off] [--edit <file>] [--warm <frames>] [--storyboard <file>] [--out <dir>]
//   node harness/bin/reel.mjs lint <date> [--storyboard <file>] [--out <dir>]
//   node harness/bin/reel.mjs blurcheck [--size <w>x<h>] [--storyboard <file>] [--out <dir>]
//
// plates: renders every shot of harness/reports/reels/<date>/storyboard.json in the running game through Movie Maker
//   (1080x1920, or 1920x1080 with --landscape) into work/ (work_landscape/): 30 fps motion blur plates (240 fps, the
//   first 4 of each 8 sub-frames blended, the sim stepping every sub-frame) <id>.mp4 with the game's sound as a stem
//   <id>_plate_audio.wav, a holdout matte <id>__matte_<m>.mp4 per entry of a shot's `mattes`, and work/plates.json,
//   which motion.mjs reads. --no-blur is the old 60 fps path with no stem, for tests only. --only re-renders
//   those shots and keeps the earlier clips of the others; --build <sha> renders the same storyboard in an old build
//   (harness/reports/play/<sha>, kept by playcopy.mjs) for before shots on the identical camera path; --keep keeps the
//   Movie Maker .avi files; --dry checks the storyboard and lists the plates.
// scout: stands the camera at every key of every game shot (both shapes by default) and writes into scout/ (--out):
//   a still per key and shape, scout.json (subject height and margins, horizon tilt, movers in view, world edge and
//   blockout zones in view; the plan's camera hash) and scout_sheet.jpg with the numbers under each still. A shot's
//   `subject` {kind landmark|building|vehicle|person|place, id} names what it films; `ground_rel` true reads key
//   heights over the ground. --life on wakes traffic and people before the first key; off keeps them out. --edit (default
//   the reel's edit.json when there is one) adds the first and last frame the cut shows of each shot (keys in, out).
//   Each still waits for the prop bands; the first of each shape warms up --warm frames (30) and is checked against a
//   recheck (settle diff). Blockout zones are the zone map's block rings placed on the baked world (tile index offset).
// lint: gate G1's scout check: refuses the plan when it has no scout, a stale one, or a game shot with no subject.
// blurcheck: renders harness/fixtures/reel/blur_storyboard.json (a 90 degree pan in 2 s and a static camera) as blur
//   plates (default 540x960) and the pan on the 60 fps path, and prints the edge spread, repeated frames, render time
//   and stem length against their limits (harness/reports/reels/blurcheck/blurcheck.json, or --out). Exit 1 on a FAIL.
//
// Fails clearly when a shot's camera is inside geometry or its world does not load. Holds the heavy lock throughout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, validateStoryboard, plateFrames } from './reel_lib.mjs';
import { readZones, zoneStates, zoneCounts } from './zones.mjs';
import * as SCOUT from '../cine/scout.mjs';
import { SHUTTER } from '../cine/blur.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMANDS = ['plates', 'scout', 'lint', 'blurcheck'];
const VALUE_FLAGS = ['--only', '--storyboard', '--build', '--shape', '--life', '--out', '--edit', '--warm', '--size'];
const FLAGS = { plates: ['--landscape', '--only', '--keep', '--dry', '--storyboard', '--build', '--no-blur'], scout: ['--shape', '--only', '--life', '--edit', '--warm', '--storyboard', '--out', '--dry'], lint: ['--storyboard', '--out'], blurcheck: ['--size', '--storyboard', '--out'] };

function opt(args, k, d = null) { const i = args.indexOf(k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; }
function log(...a) { console.log('reel:', ...a); }
function fail(msg) { console.log(`reel: FAIL ${msg}`); process.exit(1); }
function help() {
  const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const end = lines.findIndex((l, i) => i > 0 && !l.startsWith('//'));
  console.log(lines.slice(1, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}

async function main(argv) {
  const args = argv.slice(2);
  const words = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
  const [cmd, date] = words;
  if (args.includes('--help') || cmd === 'help') { help(); return 0; }
  if (!cmd) { help(); fail('no command'); }
  if (!COMMANDS.includes(cmd)) { help(); fail(`unknown command ${cmd}: reel.mjs makes plates, scout, lint and blurcheck only (motion.mjs makes the cut)`); }
  const bad = args.filter((a) => a.startsWith('--') && a !== '--help' && !FLAGS[cmd].includes(a));
  if (bad.length) { help(); fail(`${cmd}: unknown flag ${bad.join(', ')}`); }
  for (const f of VALUE_FLAGS) if (args.includes(f) && FLAGS[cmd].includes(f) && !opt(args, f)) { help(); fail(`${cmd}: ${f} needs a value`); }
  if (opt(args, '--shape') && !['vertical', 'landscape', 'both'].includes(opt(args, '--shape'))) { help(); fail(`scout: --shape is vertical, landscape or both (got ${opt(args, '--shape')})`); }
  if (opt(args, '--life') && !['on', 'off'].includes(opt(args, '--life'))) { help(); fail(`scout: --life is on or off (got ${opt(args, '--life')})`); }
  if (opt(args, '--warm') && !/^\d+$/.test(opt(args, '--warm'))) { help(); fail(`scout: --warm is a number of frames (got ${opt(args, '--warm')})`); }
  if (opt(args, '--size') && !/^\d+x\d+$/.test(opt(args, '--size'))) { help(); fail(`blurcheck: --size is <w>x<h> (got ${opt(args, '--size')})`); }
  if (cmd === 'blurcheck') return blurcheck(args);
  if (!date) fail(`${cmd} needs a reel date (the folder under harness/reports/reels/)`);
  const landscape = args.includes('--landscape');
  const dir = path.join(ROOT, 'harness', 'reports', 'reels', date);
  const sbFile = opt(args, '--storyboard') ? path.resolve(opt(args, '--storyboard')) : path.join(dir, 'storyboard.json');
  if (!fs.existsSync(sbFile)) fail(`no storyboard at ${path.relative(ROOT, sbFile)}`);
  let sb;
  try { sb = JSON.parse(fs.readFileSync(sbFile, 'utf8')); } catch (e) { fail(`storyboard does not parse: ${e.message}`); }
  // P2-138: the reel reads the zone states; a shot of a blockout zone is logged as work in progress.
  const zoneData = readZones(path.join(ROOT, 'harness', 'data', 'zones.json'));
  const zones = zoneData ? zoneStates(zoneData) : null;
  if (zoneData) { const zc = zoneCounts(zoneData); log(`zones: ${zc.final} of ${zc.total} final${zc.final ? ` (${zc.finalIds.join(', ')})` : ', every place is blockout'}`); }
  const v = validateStoryboard(sb, { zones });
  if (v.errors.length) fail(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const scoutDir = opt(args, '--out') ? path.resolve(opt(args, '--out')) : path.join(dir, 'scout');
  if (cmd === 'lint') return lint(sb, scoutDir);
  if (cmd === 'scout') return scout(args, sb, scoutDir, zoneData, dir);
  const outFps = args.includes('--no-blur') ? FPS : SHUTTER.outFps;
  const frames = plateFrames(sb, outFps);
  log(`${cmd}: ${sb.shots.length} shots, ${(frames.reduce((a, f) => a + f.frames, 0) / outFps).toFixed(2)} s of plates at ${outFps} fps${outFps === FPS ? ' (the old path, tests only)' : ` (motion blur from ${SHUTTER.renderFps} fps, sound stems)`}, ${landscape ? '1920x1080' : '1080x1920'}`);
  for (const f of frames) log(`  ${f.id}: ${f.frames} frames`);
  if (args.includes('--dry')) return 0;

  const { renderPlates, workDir } = await import('../cine/plates.mjs');
  const build = opt(args, '--build');
  const r = await renderPlates({
    sb, date, landscape, build, keep: args.includes('--keep'), zones, log, blur: !args.includes('--no-blur'),
    work: workDir(dir, { landscape, build }),
    only: opt(args, '--only') ? new Set(opt(args, '--only').split(',')) : null,
  });
  log(`plates: wrote ${path.relative(ROOT, r.platesFile)} in ${r.wallS.toFixed(0)} s`);
  return 0;
}

function lint(sb, scoutDir) {
  const { lintPlan } = SCOUT;
  const f = path.join(scoutDir, 'scout.json');
  let scout = null;
  if (fs.existsSync(f)) { try { scout = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail(`${path.relative(ROOT, f)} does not parse: ${e.message}`); } }
  const errs = lintPlan(sb, scout);
  if (errs.length) { for (const e of errs) log(`REFUSED ${e}`); return 1; }
  log(`lint: ok (scout ${scout.at}, camera hash ${scout.cameraHash})`);
  return 0;
}

async function blurcheck(args) {
  const { blurCheck, FIXTURE } = await import('../cine/blurcheck.mjs');
  const sbFile = opt(args, '--storyboard') ? path.resolve(opt(args, '--storyboard')) : FIXTURE;
  const sb = readJSON(sbFile);
  if (!sb || (sb.shots || []).length < 2) fail(`blurcheck: ${path.relative(ROOT, sbFile)} needs a pan shot and a static shot`);
  const v = validateStoryboard(sb);
  if (v.errors.length) fail(`storyboard:\n  ${v.errors.join('\n  ')}`);
  const size = (opt(args, '--size') || '540x960').split('x').map(Number);
  const work = opt(args, '--out') ? path.resolve(opt(args, '--out')) : path.join(ROOT, 'harness', 'reports', 'reels', 'blurcheck');
  log(`blurcheck: ${sb.shots.map((s) => s.id).join(' and ')} at ${size.join('x')} into ${path.relative(ROOT, work)}`);
  const r = await blurCheck({ sb, work, size, log });
  for (const l of r.lines) log(l);
  log(`blurcheck: ${r.ok ? 'PASS' : 'FAIL'} (${path.relative(ROOT, path.join(work, 'blurcheck.json'))})`);
  return r.ok ? 0 : 1;
}

function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

async function scout(args, sb, outDir, zoneData, dir) {
  const shape = opt(args, '--shape', 'both');
  const life = opt(args, '--life');
  const only = opt(args, '--only') ? new Set(opt(args, '--only').split(',')) : null;
  const editFile = opt(args, '--edit') ? path.resolve(opt(args, '--edit')) : path.join(dir, 'edit.json');
  const edit = fs.existsSync(editFile) ? readJSON(editFile) : null;
  if (opt(args, '--edit') && !edit) fail(`scout: no edit at ${path.relative(ROOT, editFile)} (or it does not parse)`);
  if (edit) log(`scout: the cut's frames from ${path.relative(ROOT, editFile)}: ${Object.entries(SCOUT.cutSpans(sb, edit)).map(([s, v]) => `${s} ${v[0].in}-${v[0].out} s`).join(', ')}`);
  const groups = SCOUT.scoutKeys(sb, only, edit);
  const unnamed = sb.shots.filter((s) => groups.some((g) => g.shot === s.id) && !s.subject?.id).map((s) => s.id);
  if (unnamed.length) log(`scout: WARN ${unnamed.join(', ')} name no subject: the nearest landmark stands in, and reel.mjs lint refuses the plan`);
  // the blockout zones on the baked world grid (P2-682): the zone map's block rings placed by the tile index offset
  const zoneMap = readJSON(path.join(ROOT, 'harness', 'data', 'areas', 'zone_map.json'));
  const offset = readJSON(path.join(ROOT, 'game', 'world', 'tiles', 'index.json'))?.offset || [0, 0];
  const regions = SCOUT.blockoutRegions(zoneData, { zoneMap, offset });
  log(`scout: ${groups.reduce((a, g) => a + g.keys.length, 0)} keys in ${groups.length} shots, ${shape === 'both' ? '9:16 and 16:9' : shape}${life ? `, life ${life}` : ''}; ${regions.length} blockout regions (zone map, offset ${offset.join(', ')})`);
  if (args.includes('--dry')) return 0;
  const warmFrames = opt(args, '--warm') !== null ? Number(opt(args, '--warm')) : 30;
  const r = await SCOUT.runScout({ sb, outDir, shapes: shape === 'both' ? ['vertical', 'landscape'] : [shape], only, life, zones: zoneData, zoneMap, offset, edit, warmFrames, log });
  log(`scout: ${r.scout.stills.length} stills, ${path.relative(ROOT, r.file)} and ${path.relative(ROOT, r.sheet)} in ${r.wallS.toFixed(0)} s`);
  return 0;
}

main(process.argv).then((c) => process.exit(c ?? 0), (e) => fail(e.message));
