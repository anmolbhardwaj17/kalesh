#!/usr/bin/env node
// Plates, scouts and the plan lint of a reel (P2-107, P2-488, P2-489; harness/design/REELS.md). A thin CLI over
// harness/cine (plates.mjs, scout.mjs). It never cuts, titles or mixes a reel: motion.mjs is the one path to a cut.
//
//   node harness/bin/reel.mjs plates <date> [--landscape] [--only <id,id>] [--keep] [--dry] [--storyboard <file>] [--build <sha>]
//   node harness/bin/reel.mjs scout <date> [--shape vertical|landscape|both] [--only <id,id>] [--life on|off] [--storyboard <file>] [--out <dir>]
//   node harness/bin/reel.mjs lint <date> [--storyboard <file>] [--out <dir>]
//
// plates: renders every shot of harness/reports/reels/<date>/storyboard.json in the running game through Movie Maker
//   (60 fps, 1080x1920, or 1920x1080 with --landscape) into work/ (work_landscape/): <id>.mp4, a holdout matte
//   <id>__matte_<m>.mp4 per entry of a shot's `mattes`, and work/plates.json, which motion.mjs reads. --only re-renders
//   those shots and keeps the earlier clips of the others; --build <sha> renders the same storyboard in an old build
//   (harness/reports/play/<sha>, kept by playcopy.mjs) for before shots on the identical camera path; --keep keeps the
//   Movie Maker .avi files; --dry checks the storyboard and lists the plates.
// scout: stands the camera at every key of every game shot (both shapes by default) and writes into scout/ (--out):
//   a still per key and shape, scout.json (subject height and margins, horizon tilt, movers in view, world edge and
//   blockout zones in view; the plan's camera hash) and scout_sheet.jpg with the numbers under each still. A shot's
//   `subject` {kind, id} names what it films (default: the nearest landmark); `ground_rel` true reads key heights over
//   the ground. --life on wakes traffic and people before the first key; off keeps them out.
// lint: gate G1's scout check: refuses the plan when it has no scout or its scout is older than its last camera edit.
//
// Fails clearly when a shot's camera is inside geometry or its world does not load. Holds the heavy lock throughout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, validateStoryboard, plateFrames } from './reel_lib.mjs';
import { readZones, zoneStates, zoneCounts } from './zones.mjs';
import * as SCOUT from '../cine/scout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMANDS = ['plates', 'scout', 'lint'];
const VALUE_FLAGS = ['--only', '--storyboard', '--build', '--shape', '--life', '--out'];
const FLAGS = { plates: ['--landscape', '--only', '--keep', '--dry', '--storyboard', '--build'], scout: ['--shape', '--only', '--life', '--storyboard', '--out', '--dry'], lint: ['--storyboard', '--out'] };

function opt(args, k, d = null) { const i = args.indexOf(k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; }
function log(...a) { console.log('reel:', ...a); }
function fail(msg) { console.log(`reel: FAIL ${msg}`); process.exit(1); }
function help() { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 22).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); }

async function main(argv) {
  const args = argv.slice(2);
  const words = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
  const [cmd, date] = words;
  if (args.includes('--help') || cmd === 'help') { help(); return 0; }
  if (!cmd) { help(); fail('no command'); }
  if (!COMMANDS.includes(cmd)) { help(); fail(`unknown command ${cmd}: reel.mjs makes plates, scout and lint only (motion.mjs makes the cut)`); }
  const bad = args.filter((a) => a.startsWith('--') && a !== '--help' && !FLAGS[cmd].includes(a));
  if (bad.length) { help(); fail(`${cmd}: unknown flag ${bad.join(', ')}`); }
  for (const f of VALUE_FLAGS) if (args.includes(f) && FLAGS[cmd].includes(f) && !opt(args, f)) { help(); fail(`${cmd}: ${f} needs a value`); }
  if (opt(args, '--shape') && !['vertical', 'landscape', 'both'].includes(opt(args, '--shape'))) { help(); fail(`scout: --shape is vertical, landscape or both (got ${opt(args, '--shape')})`); }
  if (opt(args, '--life') && !['on', 'off'].includes(opt(args, '--life'))) { help(); fail(`scout: --life is on or off (got ${opt(args, '--life')})`); }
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
  if (cmd === 'scout') return scout(args, sb, scoutDir, zoneData);
  const frames = plateFrames(sb);
  log(`${cmd}: ${sb.shots.length} shots, ${(frames.reduce((a, f) => a + f.frames, 0) / FPS).toFixed(2)} s of plates, ${landscape ? '1920x1080' : '1080x1920'}`);
  for (const f of frames) log(`  ${f.id}: ${f.frames} frames`);
  if (args.includes('--dry')) return 0;

  const { renderPlates, workDir } = await import('../cine/plates.mjs');
  const build = opt(args, '--build');
  const r = await renderPlates({
    sb, date, landscape, build, keep: args.includes('--keep'), zones, log,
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

async function scout(args, sb, outDir, zoneData) {
  const shape = opt(args, '--shape', 'both');
  const life = opt(args, '--life');
  const only = opt(args, '--only') ? new Set(opt(args, '--only').split(',')) : null;
  const groups = SCOUT.scoutKeys(sb, only);
  log(`scout: ${groups.reduce((a, g) => a + g.keys.length, 0)} keys in ${groups.length} shots, ${shape === 'both' ? '9:16 and 16:9' : shape}${life ? `, life ${life}` : ''}`);
  if (args.includes('--dry')) return 0;
  const r = await SCOUT.runScout({ sb, outDir, shapes: shape === 'both' ? ['vertical', 'landscape'] : [shape], only, life, zones: zoneData, log });
  log(`scout: ${r.scout.stills.length} stills, ${path.relative(ROOT, r.file)} and ${path.relative(ROOT, r.sheet)} in ${r.wallS.toFixed(0)} s`);
  return 0;
}

main(process.argv).then((c) => process.exit(c ?? 0), (e) => fail(e.message));
