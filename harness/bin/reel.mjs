#!/usr/bin/env node
// Plates and scout stills of a reel (P2-107, P2-488; harness/design/REELS.md). A thin CLI over harness/cine/plates.mjs.
// It never cuts, titles or mixes a reel: motion.mjs is the one path to a finished cut, the cover and the caption.
//
//   node harness/bin/reel.mjs plates <date> [--landscape] [--only <id,id>] [--keep] [--dry] [--storyboard <file>] [--build <sha>]
//   node harness/bin/reel.mjs scout <date> [--landscape] [--storyboard <file>]
//
// plates: renders every shot of harness/reports/reels/<date>/storyboard.json in the running game through Movie Maker
//   (60 fps, 1080x1920, or 1920x1080 with --landscape) into work/ (work_landscape/): <id>.mp4, a holdout matte
//   <id>__matte_<m>.mp4 per entry of a shot's `mattes`, and work/plates.json, which motion.mjs reads. --only re-renders
//   those shots and keeps the earlier clips of the others; --build <sha> renders the same storyboard in an old build
//   (harness/reports/play/<sha>, kept by playcopy.mjs) for before shots on the identical camera path; --keep keeps the
//   Movie Maker .avi files; --dry checks the storyboard and lists the plates.
// scout: renders the plates, then writes a still at every camera key of every shot and a labelled sheet into scout/
//   (scout_landscape/). The scout numbers (subject size, margins, movers, world edge) come with P2-489.
//
// Fails clearly when a shot's camera is inside geometry or its world does not load. Holds the heavy lock throughout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FPS, validateStoryboard, plateFrames } from './reel_lib.mjs';
import { readZones, zoneStates, zoneCounts } from './zones.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const COMMANDS = ['plates', 'scout'];
const VALUE_FLAGS = ['--only', '--storyboard', '--build'];

function opt(args, k, d = null) { const i = args.indexOf(k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; }
function log(...a) { console.log('reel:', ...a); }
function fail(msg) { console.log(`reel: FAIL ${msg}`); process.exit(1); }
function help() { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); }

async function main(argv) {
  const args = argv.slice(2);
  const words = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
  const [cmd, date] = words;
  if (!cmd || args.includes('--help') || cmd === 'help') { help(); return 0; }
  if (!COMMANDS.includes(cmd)) { help(); fail(`unknown command ${cmd}: reel.mjs makes ${COMMANDS.join(' and ')} only (motion.mjs makes the cut)`); }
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
  const frames = plateFrames(sb);
  log(`${cmd}: ${sb.shots.length} shots, ${(frames.reduce((a, f) => a + f.frames, 0) / FPS).toFixed(2)} s of plates, ${landscape ? '1920x1080' : '1080x1920'}`);
  for (const f of frames) log(`  ${f.id}: ${f.frames} frames`);
  if (args.includes('--dry')) return 0;

  const { renderPlates, scoutStills, workDir } = await import('../cine/plates.mjs');
  const build = opt(args, '--build');
  const r = await renderPlates({
    sb, date, landscape, build, keep: args.includes('--keep'), zones, log,
    work: workDir(dir, { landscape, build }),
    only: opt(args, '--only') ? new Set(opt(args, '--only').split(',')) : null,
  });
  log(`plates: wrote ${path.relative(ROOT, r.platesFile)} in ${r.wallS.toFixed(0)} s`);
  if (cmd === 'scout') {
    const s = await scoutStills({ sb, plates: r.plates, outDir: path.join(dir, landscape ? 'scout_landscape' : 'scout') });
    log(`scout: ${s.stills.length} stills and ${path.relative(ROOT, s.sheet)}`);
  }
  return 0;
}

main(process.argv).then((c) => process.exit(c ?? 0), (e) => fail(e.message));
