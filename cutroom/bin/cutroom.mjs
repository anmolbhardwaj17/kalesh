#!/usr/bin/env node
// cutroom: a film toolset run by agents. One project config, one adapter per project.
//   cutroom doctor [--config <file>]           check each part of the config: adapter, style, pieces, output, rules
//   cutroom validate <kind> <file> [...file] [--config <file>]
//                                              check files against a schema (kinds: brief, plan, edit, sound, look, delivery,
//                                              format, track, grade, textstyles, stylepack); a brief is also checked against its format row
//   cutroom formats [--config <file>]          list the format rows (the package's and the project's) and check each
//   cutroom new <id> --format <row> [--config <file>]
//                                              make the piece folder <pieces>/<id>/ with piece.json and print its stages
//   cutroom cuts <edit file>                   print the cuts derived from an edit list's clips
//   cutroom scout [--config <file>] [--piece <id> | --plan <file>]
//                                              the adapter's scout: all subjects, or with --piece before its plan the
//                                              subjects its brief names (refused when it names none), after it the
//                                              plan's clips; --piece writes the piece's scout.json (the scout stage);
//                                              --plan scouts a plan file outside the pieces folder (a fixture)
//   cutroom capture (--piece <id> | --plan <file>) --level <previs|final> --shape <WxH> [--config <file>]
//                                              the adapter's plates for a piece (or a plan file: its piece id names the
//                                              plates); writes <output>/plates/<piece>_<level>_<shape>.json
//   cutroom status <piece> [--config <file>]   the board of a piece: each stage, who runs it, its file and its state
//   cutroom next <piece> [--config <file>]     the one next step: RUN <command>, SPAWN <role> with its brief, READY,
//                                              SHELVED, or REFUSED (a verdict written at a maker stage) / HELD
//   cutroom brief <piece> --role <role> [--stage <stage>] [--config <file>]
//                                              a role's brief: its agent file, its inputs, its one output, the house
//                                              rules, its skills and the cutroom command line of this project
//   cutroom music [--config <file> | --dir <folder>] [--mood <m>] [--min-s <n>] [--piece <id>]
//                                              the music folder: each track by mood with its length, integrated loudness,
//                                              true peak, licence and whether a piece cut to it may be posted; refuses a
//                                              track with no sidecar, no licence or under --min-s seconds (default 30).
//                                              --piece (with --config) says whether that piece may be posted
//   cutroom listen <track> [--out <folder>] [--fps <n>] [--bpm <n>] [--edit <edit file> [--start <s>]] [--expect-drop <s>]
//                                              the beat map of a track or a finished mix: the tempo as a least-squares
//                                              grid on the onsets (with the half and double check), downbeats, sections
//                                              by energy and the drop. --bpm (else the sidecar's bpm) only picks the
//                                              metrical level; the grid is always fitted to the onsets. Writes <name>.beats.json and <name>.listen.png
//                                              (waveform, spectrogram, grid, sections) beside it or in --out. --edit
//                                              prints the share of its cuts within one frame of a beat (--start: the
//                                              track time of the edit's frame 0); --expect-drop fails when the drop is
//                                              over 0.5 s from that hand-marked time
//   cutroom assemble <piece> [--draft] [--edit <file>] [--config <file>]
//                                              the frame-exact conform of the piece's edit.json (or --edit) with ffmpeg
//                                              only: each clip trimmed to a lossless mezzanine, joined with its cut
//                                              (hard, dissolve, dip_black, dip_white, flash, whip), the overlay track
//                                              on top, then the titles of cutroom overlay at their own place (refused
//                                              when stale); --draft burns the DRAFT stamp. Writes the master, a half size
//                                              proxy, the frame strip and the conform report in <output>/cuts/<piece>/,
//                                              then measures the master: each cut's frame, repeated frames, the length;
//                                              with titles, the composite outside their alpha and the phone sheet.
//                                              A playback rate under 1 is refused unless <style>/style.json allows it
//   cutroom mix <piece> [--sound <file>] [--edit <file>] [--config <file>]
//                                              the sound mix of the piece's cue sheet (sound.json, or --sound) on the
//                                              timeline of its edit: the music from its beat map start point with
//                                              section edits, the bed, the plates' stems, spot cues with J and L leads,
//                                              ducks under marked hits, the one silence, fades; cue ids resolve through
//                                              the style pack's sounds.json (a cue with no file plays nothing and is
//                                              listed). Mastered to the format row's loudness and true peak. Writes the
//                                              mix, the report and the timeline view in <output>/cuts/<piece>/ and muxes
//                                              the mix into the assembled cut when it is there. Prints each cue's
//                                              measured onset against its planned frame, the stem and duck levels by
//                                              RMS, and the ebur128 loudness
//   cutroom finish <piece> [--draft] [--grade <file>] [--edit <file>] [--config <file>]
//                                              grade the conformed master with the look the piece's grade.json (or
//                                              --grade) picks: there is no default look. The look's grade (exposure,
//                                              contrast, saturation, temperature, tint, lift, gamma, gain), its own
//                                              3D LUT and each clip's trim are baked into one LUT per clip grade, then
//                                              the vignette, the grain (amount 0: no grain filter) and the letterbox
//                                              bars (checked against the piece's format row). Reads <name>_mix.mp4,
//                                              else <name>.mp4; writes <name>_graded.mp4, the report and the before and
//                                              after sheet (6 frames split down the middle) in <output>/cuts/<piece>/.
//                                              Prints each clip grade, the bars measured and the times
//   cutroom overlay <piece> [--edit <file>] [--platform <p,...>] [--config <file>]
//                                              the text events and image cards of the edit as clips with alpha, drawn
//                                              in a headless browser from the style pack's text.json (fonts, sizes,
//                                              places, safe rectangles per shape and platform; platforms from
//                                              --platform, else the piece's brief). Refuses, naming each event, any
//                                              that leaves its safe rectangle or enters a keep-out, runs across a cut,
//                                              or breaks its style's line limits, before a frame is drawn. Writes the
//                                              clips and <output>/titles/<piece>/<piece>_<shape>.titles.json, which the
//                                              assembly lays over the cut; prints each event's box
//   cutroom key <image> --out <png> [--max-fringe <pct>]
//                                              cut a logo or wordmark off its flat plain background into a card image
//                                              with alpha, tight: the background is the frame's outer ring (refused
//                                              when it is not flat), counters and slivers of it are cut too, the
//                                              matte choked 1 px and softened 1 px, the edge recoloured from the art.
//                                              Writes the PNG and <png>.key.json; prints the box and the fringe (edge
//                                              pixels still the old background's colour), refused at or over
//                                              --max-fringe percent (default 0.5)
//   cutroom check <piece> [--video <file>] [--write] [--save-facts <file>] [--config <file>]
//                                              the picture preflight: the piece's facts from its edit list, plan, brief,
//                                              scout log and track tempo, the frames of its first master (or --video),
//                                              then each check with its number, its limit (the format row and the
//                                              house rules data, never code) and the case it was tuned on. Refused when
//                                              the config's calibration set names no case for a check. --write writes
//                                              the piece's preflight.json; --save-facts writes the facts it read.
//                                              Prints the run time and the machine load
//   cutroom check --cases [--config <file>]    the calibration set: every case checked, each rejected cut's failed
//                                              checks beside its owner words; fails unless every rejected cut fails
//                                              for a reason its owner gave and every approved cut passes
//   cutroom demo                               make the demo project's media (clips, stills and sounds) from test sources
//   cutroom --help                             this text
// --config defaults to ./cutroom.config.json. Exit 0 when all is ok, 1 when a check fails, 2 on a wrong flag or command.
// next exits 0 on RUN, SPAWN and READY, 1 on SHELVED, REFUSED and HELD.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, checkConfig, openAdapter, CONFIG_NAME } from '../src/config.mjs';
import { KINDS, validateFile, formatErrors, deriveCuts } from '../src/schemas.mjs';
import { capture, checkCaptureOptions, pickSubjects, scoutClips } from '../src/adapter.mjs';
import { loadFormats, validateBrief, BUILTIN_FORMATS } from '../src/formats.mjs';
import { makePiece } from '../src/piece.mjs';
import { readBoard, nextStep, roleBrief, statusLines } from '../src/board.mjs';
import { loadRoles } from '../src/stages.mjs';
import { readLibrary, postingOf, piecePosting, MIN_TRACK_S } from '../src/music.mjs';
import { listenTrack } from '../src/listen.mjs';
import { editCutTimes, beatShare } from '../src/beat.mjs';
import { assemble, Refusal } from '../src/assemble.mjs';
import { mix } from '../src/mix.mjs';
import { finish } from '../src/finish.mjs';
import { renderTitles, OverlayRefusal, fmtBox } from '../src/overlay.mjs';
import { keyFile, KeyRefusal, MAX_FRINGE_PCT } from '../src/key.mjs';
import { loadRules } from '../src/checks/picture.mjs';
import { readCalibration, checkCut, calibrate, reportLines, calibrationLines } from '../src/checks/index.mjs';
import { factsFromPiece } from '../src/checks/facts.mjs';
import { stylePack } from '../src/stylepack.mjs';
import os from 'node:os';

const USAGE = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1)
  .filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//')))
  .map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

const COMMANDS = {
  doctor: { flags: ['config'], positional: 0 },
  validate: { flags: ['config'], positional: -1 },
  formats: { flags: ['config'], positional: 0 },
  new: { flags: ['config', 'format'], positional: 1, required: ['format'] },
  cuts: { flags: [], positional: 1 },
  scout: { flags: ['config', 'piece', 'plan'], positional: 0 },
  capture: { flags: ['config', 'piece', 'plan', 'level', 'shape'], positional: 0, required: ['level', 'shape'] },
  demo: { flags: [], positional: 0 },
  music: { flags: ['config', 'dir', 'mood', 'min-s', 'piece'], positional: 0 },
  status: { flags: ['config'], positional: 1 },
  next: { flags: ['config'], positional: 1 },
  brief: { flags: ['config', 'role', 'stage'], positional: 1, required: ['role'] },
  listen: { flags: ['out', 'fps', 'bpm', 'edit', 'start', 'expect-drop'], positional: 1 },
  assemble: { flags: ['config', 'draft', 'edit'], positional: 1 },
  mix: { flags: ['config', 'sound', 'edit'], positional: 1 },
  finish: { flags: ['config', 'draft', 'grade', 'edit'], positional: 1 },
  overlay: { flags: ['config', 'edit', 'platform'], positional: 1 },
  key: { flags: ['out', 'max-fringe'], positional: 1, required: ['out'] },
  check: { flags: ['config', 'video', 'write', 'cases', 'save-facts'], positional: -1 },
};
/** Flags that take no value. */
const SWITCHES = new Set(['draft', 'write', 'cases']);
const ALL_FLAGS = new Set(Object.values(COMMANDS).flatMap((c) => c.flags));

/** Splits argv into { cmd, flags, rest }; returns { error } on an unknown flag or a flag with no value. */
export function parseArgv(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { flags.help = true; continue; }
    if (a.startsWith('-')) {
      const m = /^--([a-z][a-z-]*)(?:=(.*))?$/.exec(a);
      if (!m || !ALL_FLAGS.has(m[1])) return { error: `unknown flag ${a.split('=')[0]}` };
      if (SWITCHES.has(m[1])) {
        if (m[2] !== undefined) return { error: `flag --${m[1]} takes no value` };
        flags[m[1]] = true;
        continue;
      }
      const val = m[2] !== undefined ? m[2] : argv[i + 1];
      if (val === undefined || (m[2] === undefined && val.startsWith('-'))) return { error: `flag --${m[1]} needs a value` };
      if (m[2] === undefined) i++;
      flags[m[1]] = val;
      continue;
    }
    rest.push(a);
  }
  const [cmd, ...pos] = rest;
  if (flags.help) return { cmd: 'help', flags, rest: pos };
  if (!cmd) return { error: 'no command' };
  const spec = COMMANDS[cmd];
  if (!spec) return { error: `unknown command ${cmd}` };
  for (const f of Object.keys(flags)) if (!spec.flags.includes(f)) return { error: `unknown flag --${f} for ${cmd}` };
  for (const f of spec.required || []) if (flags[f] === undefined) return { error: `${cmd} needs --${f}` };
  if (spec.positional >= 0 && pos.length !== spec.positional) return { error: `${cmd} takes ${spec.positional} argument${spec.positional === 1 ? '' : 's'}, got ${pos.length}` };
  return { cmd, flags, rest: pos };
}

async function doctor(flags) {
  const file = path.resolve(flags.config || CONFIG_NAME);
  const cfg = readConfig(file);
  console.log(`cutroom doctor: ${file}`);
  if (cfg.errors.length) {
    for (const e of cfg.errors) console.log(`  FAIL  ${e}`);
    if (!cfg.paths) return 1;
  }
  const rows = await checkConfig(cfg);
  const w = Math.max(...rows.map((r) => r.part.length));
  for (const r of rows) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.part.padEnd(w)}  ${r.path}  (${r.detail})`);
  const bad = rows.filter((r) => !r.ok).length + cfg.errors.length;
  console.log(bad ? `cutroom doctor: ${bad} problem${bad === 1 ? '' : 's'}` : `cutroom doctor: all ${rows.length} parts ok`);
  return bad ? 1 : 0;
}

/** The format folders: the package's, then the project's when a config names one. null after printing a refusal. */
function formatDirs(flags) {
  if (!flags.config) return [BUILTIN_FORMATS];
  const cfg = readConfig(path.resolve(flags.config));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return null; }
  return cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
}

function validateCmd(rest, flags) {
  const [kind, ...files] = rest;
  if (!KINDS.includes(kind)) { console.error(`cutroom validate: kind must be one of ${KINDS.join(', ')}, got ${kind ?? '(none)'}`); return 2; }
  if (!files.length) { console.error('cutroom validate: name at least one file'); return 2; }
  let rows = null;
  if (kind === 'brief') {
    const dirs = formatDirs(flags);
    if (!dirs) return 1;
    rows = loadFormats(dirs).rows;
  }
  let bad = 0;
  for (const f of files) {
    const r = rows ? briefFile(f, rows) : validateFile(kind, f);
    if (r.ok) console.log(`ok    ${f}`);
    else { bad++; console.log(`FAIL  ${f}`); for (const l of formatErrors(kind, r.errors)) console.log(`  ${l}`); }
  }
  return bad ? 1 : 0;
}

function briefFile(file, rows) {
  const r = validateFile('brief', file);
  return r.ok ? validateBrief(JSON.parse(fs.readFileSync(file, 'utf8')), rows) : r;
}

const lengthText = (r) => (r === null ? 'no length' : r.max === undefined ? `${r.min} s or more` : `${r.min} to ${r.max} s`);

function formatsCmd(flags) {
  const dirs = formatDirs(flags);
  if (!dirs) return 1;
  const { rows, errors, files } = loadFormats(dirs);
  console.log(`cutroom formats: ${rows.size} row${rows.size === 1 ? '' : 's'} from ${dirs.join(', ')}`);
  for (const r of [...rows.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const own = path.dirname(files.get(r.id)) === BUILTIN_FORMATS ? '' : '  (project)';
    console.log(`  ok    ${r.id.padEnd(18)} ${r.shapes.map((s) => s.size).join(' ').padEnd(20)} ${lengthText(r.length_s).padEnd(14)} ${String(r.stages.length).padStart(2)} stages${r.untested ? '  UNTESTED' : ''}${own}`);
  }
  for (const e of errors) console.log(`  FAIL  ${e}`);
  return errors.length ? 1 : 0;
}

function newCmd([id], flags) {
  const cfgFile = path.resolve(flags.config || CONFIG_NAME);
  const cfg = readConfig(cfgFile);
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
  const dirs = cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
  const { rows, errors } = loadFormats(dirs);
  const row = rows.get(flags.format);
  if (!row) {
    console.error(`cutroom new: format ${flags.format} names no row (rows: ${[...rows.keys()].sort().join(', ')})`);
    for (const e of errors) console.error(`  ${e}`);
    return 1;
  }
  let made;
  try { made = makePiece(cfg.paths.pieces, id, row); } catch (e) { console.error(`cutroom new: ${e.message}`); return 1; }
  console.log(`cutroom new: piece ${id}, format ${row.id} (${row.title})${row.untested ? ', UNTESTED row: no piece has passed with it yet' : ''}`);
  console.log(`  folder: ${made.dir}`);
  console.log(`  stages (${row.stages.length}): ${row.stages.join(' ')}`);
  console.log(`  shapes: ${row.shapes.map((s) => `${s.size} ${s.role}`).join(', ')}`);
  console.log(`  length: ${lengthText(row.length_s)}${row.fps.length ? ` at ${row.fps.join(' or ')} fps` : ''}`);
  console.log(`  next:   write ${path.join(made.dir, 'brief.json')} (the ${row.stages[0]} stage)`);
  return 0;
}

function cutsCmd([file]) {
  const r = validateFile('edit', file);
  if (!r.ok) { for (const l of formatErrors('edit', r.errors)) console.log(l); return 1; }
  const edit = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const c of deriveCuts(edit)) console.log(`${String(c.at).padStart(6)}  ${c.type}${c.frames ? ` ${c.frames}f` : ''}  clip ${c.from} -> ${c.to}`);
  return 0;
}

/** Config and adapter for scout and capture; prints the refusal and returns null when either fails. */
async function project(flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return null; }
  try {
    return { cfg, adapter: await openAdapter(cfg) };
  } catch (e) {
    console.error(`cutroom: ${e.message}`);
    return null;
  }
}

/** A piece's plan, checked against the plan schema; prints the refusal and returns null when it fails. */
function readPlan(cfg, piece) {
  const file = path.join(cfg.paths.pieces, piece, 'plan.json');
  if (!fs.existsSync(file)) { console.error(`cutroom: no plan at ${file}`); return null; }
  const r = validateFile('plan', file);
  if (!r.ok) { for (const l of formatErrors('plan', r.errors)) console.error(`cutroom: ${l}`); return null; }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** A plan file given by path, checked against the plan schema; prints the refusal and returns null when it fails. */
function readPlanFile(file) {
  if (!fs.existsSync(file)) { console.error(`cutroom: no plan at ${file}`); return null; }
  const r = validateFile('plan', file);
  if (!r.ok) { for (const l of formatErrors('plan', r.errors)) console.error(`cutroom: ${l}`); return null; }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function scoutCmd(flags) {
  if (flags.piece && flags.plan) { console.error(`cutroom scout: give --piece or --plan, not both\n\n${USAGE}`); return 2; }
  const p = await project(flags);
  if (!p) return 1;
  let plan = null;
  let shapes = [];
  let opts;
  if (flags.plan) {
    plan = readPlanFile(path.resolve(flags.plan));
    if (!plan) return 1;
    shapes = plan.shapes;
  } else if (flags.piece) {
    const dir = path.join(p.cfg.paths.pieces, flags.piece);
    if (!fs.existsSync(dir)) { console.error(`cutroom: no piece ${flags.piece} at ${dir}`); return 1; }
    // before the plan (the scout stage) the subjects the brief names are scouted in the piece's shapes, into the
    // piece's own scout folder; after it, the plan's clips
    if (fs.existsSync(path.join(dir, 'plan.json'))) {
      plan = readPlan(p.cfg, flags.piece);
      if (!plan) return 1;
      shapes = plan.shapes;
    } else {
      const rec = path.join(dir, 'piece.json');
      shapes = fs.existsSync(rec) ? JSON.parse(fs.readFileSync(rec, 'utf8')).shapes || [] : [];
      const briefFile = path.join(dir, 'brief.json');
      if (!fs.existsSync(briefFile)) { console.error(`cutroom scout: no brief at ${briefFile} (the scout films what the brief names)`); return 1; }
      const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8'));
      if (!shapes.length) shapes = brief.shapes || [];
      let list;
      try { list = await p.adapter.subjects(); } catch (e) { console.error(`cutroom scout: ${e.message}`); return 1; }
      const pick = pickSubjects(brief, list);
      if (pick.errors.length) { for (const e of pick.errors) console.error(`cutroom scout: ${e}`); return 1; }
      console.log(`cutroom scout: ${flags.piece} names ${pick.ids.join(', ')} (by its ${pick.by === 'subjects' ? 'subjects list' : 'text'})`);
      opts = { id: flags.piece, subjects: pick.ids, mood: brief.mood };
    }
  }
  let r;
  try { r = await (opts ? p.adapter.scout(plan, shapes, opts) : p.adapter.scout(plan, shapes)); } catch (e) { console.error(`cutroom scout: ${e.message}`); return 1; }
  if (flags.piece && r && r.log) {
    const out = path.join(p.cfg.paths.pieces, flags.piece, 'scout.json');
    const clips = scoutClips(r);
    if (!clips.length) { console.error(`cutroom scout: the adapter's scout of ${flags.piece} returned no clips or stills; ${out} is not written`); return 1; }
    fs.writeFileSync(out, `${JSON.stringify({ kind: 'scout', piece: flags.piece, made: new Date().toISOString(), log: r.log, sheet: r.sheet, shapes, clips }, null, 2)}\n`);
    console.log(`cutroom scout: the scout stage of ${flags.piece} is ${out} (${clips.length} clip${clips.length === 1 ? '' : 's'}: ${clips.join(', ')})`);
  }
  if (r && !Array.isArray(r.clips) && Array.isArray(r.stills)) {
    console.log(`cutroom scout: ${r.stills.length} still${r.stills.length === 1 ? '' : 's'}`);
    for (const s of r.stills) console.log(`  ${String(s.shot).padEnd(20)} ${String(s.label ?? '').padEnd(4)} ${String(s.shape ?? '').padEnd(10)} ${s.still}  ${JSON.stringify(s.numbers || {})}`);
    if (r.sheet) console.log(`  sheet:    ${r.sheet}`);
    return 0;
  }
  if (!r || !Array.isArray(r.clips)) { console.log('cutroom scout: done (the adapter returned no shot log)'); return 0; }
  console.log(`cutroom scout: ${r.clips.length} clip${r.clips.length === 1 ? '' : 's'}`);
  console.log(`  ${'clip'.padEnd(16)} ${'size'.padEnd(9)} ${'fps'.padStart(6)} ${'frames'.padStart(6)} ${'secs'.padStart(6)}  in..out    motion`);
  for (const c of r.clips) {
    console.log(`  ${c.id.padEnd(16)} ${`${c.width}x${c.height}`.padEnd(9)} ${String(c.fps).padStart(6)} ${String(c.frames).padStart(6)} ${c.duration_s.toFixed(2).padStart(6)}  ${`${c.in}..${c.out}`.padEnd(9)}  ${c.motion.mean.toFixed(4)} [${c.motion.per_second.map((v) => v.toFixed(4)).join(' ')}]`);
  }
  console.log(`  shot log: ${r.log}`);
  console.log(`  sheet:    ${r.sheet}`);
  return 0;
}

async function captureCmd(flags) {
  const opts = { level: flags.level, shape: flags.shape };
  const bad = checkCaptureOptions(opts);
  if (bad.length) { console.error(`cutroom ${bad.join('; ')}`); return 2; }
  if (!flags.piece === !flags.plan) { console.error(`cutroom capture: give --piece or --plan (one of them)\n\n${USAGE}`); return 2; }
  const p = await project(flags);
  if (!p) return 1;
  const plan = flags.plan ? readPlanFile(path.resolve(flags.plan)) : readPlan(p.cfg, flags.piece);
  if (!plan) return 1;
  flags.piece = flags.piece || plan.piece;
  let plates;
  try { plates = await capture(p.adapter, plan, opts); } catch (e) { console.error(`cutroom capture: ${e.message}`); return 1; }
  const out = path.join(p.cfg.paths.output, 'plates', `${flags.piece}_${opts.level}_${opts.shape}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify({ kind: 'plates', piece: flags.piece, level: opts.level, shape: opts.shape, made: new Date().toISOString(), paths: 'relative to this file', plates: plates.map((pl) => ({ ...pl, file: path.relative(path.dirname(out), pl.file) })) }, null, 2)}\n`);
  console.log(`cutroom capture: ${plates.length} plate${plates.length === 1 ? '' : 's'}, level ${opts.level}, shape ${opts.shape}`);
  for (const pl of plates) {
    const extra = [pl.reencoded ? 'proxy' : 'source', pl.fit, pl.short_by ? `short by ${pl.short_by} f` : ''].filter(Boolean).join(', ');
    console.log(`  ${String(pl.shot).padEnd(5)} ${String(pl.clip).padEnd(14)} ${`${pl.width}x${pl.height}`.padEnd(9)} ${String(pl.fps).padStart(6)} fps ${String(pl.frames).padStart(5)} f ${Number(pl.duration_s).toFixed(2)} s  in ${pl.in} out ${pl.out}  plate ${pl.plate_in}..${pl.plate_out} (head ${pl.head}, tail ${pl.tail})  ${extra}`);
  }
  console.log(`  manifest: ${out}`);
  return 0;
}

const fixed = (v, n = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(n) : '-');

function musicCmd(flags) {
  if (flags.dir && flags.config) { console.error(`cutroom music: give --dir or --config, not both\n\n${USAGE}`); return 2; }
  if (flags.piece && !flags.config) { console.error(`cutroom music: --piece needs --config (the pieces folder)\n\n${USAGE}`); return 2; }
  const min_s = flags['min-s'] === undefined ? MIN_TRACK_S : Number(flags['min-s']);
  if (!Number.isFinite(min_s) || min_s < 0) { console.error(`cutroom music: --min-s must be a number of seconds, got ${flags['min-s']}\n\n${USAGE}`); return 2; }
  let dir = flags.dir ? path.resolve(flags.dir) : null;
  let cfg = null;
  if (!dir) {
    cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
    if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
    dir = cfg.paths.music;
  }
  const lib = readLibrary(dir, { min_s, mood: flags.mood });
  console.log(`cutroom music: ${lib.tracks.length} track${lib.tracks.length === 1 ? '' : 's'} in ${lib.moods.length} mood${lib.moods.length === 1 ? '' : 's'}, ${dir}`);
  for (const m of lib.moods) {
    console.log(`  ${m.mood} (${m.tracks.length})${m.tracks.length ? '' : '  empty: stand-ins are used until a track is here'}`);
    for (const t of lib.tracks.filter((x) => x.mood === m.mood)) {
      const me = t.measure || {};
      const p = postingOf(t);
      const s = t.sidecar || {};
      console.log(`    ${t.errors.length ? 'FAIL' : 'ok  '}  ${t.id.padEnd(18)} ${`${fixed(me.duration_s)} s`.padStart(8)} ${`${fixed(me.lufs)} LUFS`.padStart(11)} ${`TP ${fixed(me.true_peak_db)} dBFS`.padStart(14)}  ${String(s.licence || 'no licence').padEnd(16)} ${s.stand_in ? 'stand-in' : s.stand_in === false ? 'owner   ' : '-       '}  posting ${p.postable ? 'yes' : 'no'} (${p.why})`);
      for (const e of t.errors) console.log(`          ${t.id} ${e}`);
    }
  }
  for (const e of lib.errors) console.log(`  FAIL  ${e}`);
  if (flags.piece) {
    const file = path.join(cfg.paths.pieces, flags.piece, 'brief.json');
    if (!fs.existsSync(file)) { console.log(`  FAIL  piece ${flags.piece}: no brief at ${file}`); return 1; }
    const p = piecePosting(JSON.parse(fs.readFileSync(file, 'utf8')), lib);
    console.log(`piece ${flags.piece}: ${p.postable ? 'may be posted' : 'NOT FOR POSTING'} (${p.why})`);
  }
  const bad = lib.errors.length + lib.tracks.filter((t) => t.errors.length).length;
  console.log(bad ? `cutroom music: ${bad} problem${bad === 1 ? '' : 's'}` : 'cutroom music: all tracks ok');
  return bad ? 1 : 0;
}

async function demoCmd() {
  const { makeDemo } = await import('../fixtures/demo/make.mjs');
  try {
    const r = makeDemo();
    console.log(`cutroom demo: ${r.made.length} made, ${r.kept.length} kept, in ${r.dir}`);
    return 0;
  } catch (e) {
    console.error(`cutroom demo: ${e.message}`);
    return 1;
  }
}

/** Config, format rows and the board of a piece; prints the refusal and returns null when any fails. */
function board(id, flags) {
  const cfgFile = path.resolve(flags.config || CONFIG_NAME);
  const cfg = readConfig(cfgFile);
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return null; }
  const dirs = cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
  try {
    const { rows, files } = loadFormats(dirs);
    const b = readBoard({ cfg, id, rows, files });
    return { b, cfg, cfgFile, rel: short };
  } catch (e) {
    console.error(`cutroom: ${e.message}`);
    return null;
  }
}

function statusCmd([id], flags) {
  const p = board(id, flags);
  if (!p) return 1;
  for (const l of statusLines(p.b, p.rel)) console.log(l);
  const n = nextStep(p.b, prog(p.cfgFile));
  console.log(`next: ${n.kind}${n.role ? ` ${n.role}` : ''}${n.stage ? ` (${n.stage})` : ''}${n.command ? `  ${n.command}` : ''}`);
  return 0;
}

/** A path as the producer types it: relative to the working folder when inside it, else absolute. */
const short = (f) => {
  const r = path.relative(process.cwd(), f);
  return !r ? '.' : r.startsWith('..') || path.isAbsolute(r) ? f : r;
};
const prog = (cfgFile) => ({ head: ['node', short(fileURLToPath(import.meta.url))], tail: ['--config', short(cfgFile)] });

function nextCmd([id], flags) {
  const p = board(id, flags);
  if (!p) return 1;
  const n = nextStep(p.b, prog(p.cfgFile));
  if (n.kind === 'RUN') console.log(`RUN ${n.command}`);
  else if (n.kind === 'SPAWN') console.log(`SPAWN ${n.role}`);
  else if (n.kind === 'REFUSED') console.log(`REFUSED ${n.files.map(p.rel).join(' ')}`);
  else console.log(n.kind);
  console.log(`stage: ${n.stage || '-'}${p.b.round === 2 ? ' (fix round)' : ''}${p.b.machinery ? ', MACHINERY TEST' : ''}`);
  if (n.why) console.log(`why: ${n.why}`);
  if (n.kind === 'SPAWN') process.stdout.write(`\n${roleBrief(p.b, n.role, { stage: n.stage, rules: p.cfg.paths.rules, rel: p.rel, cli: prog(p.cfgFile) })}`);
  return n.kind === 'RUN' || n.kind === 'SPAWN' || n.kind === 'READY' ? 0 : 1;
}

function briefCmd([id], flags) {
  const roles = loadRoles();
  if (!roles[flags.role]) { console.error(`cutroom brief: role must be one of ${Object.keys(roles).join(', ')}, got ${flags.role}${flags.role === 'producer' ? ' (the producer runs commands: cutroom next)' : ''}\n\n${USAGE}`); return 2; }
  const p = board(id, flags);
  if (!p) return 1;
  try {
    process.stdout.write(roleBrief(p.b, flags.role, { stage: flags.stage, rules: p.cfg.paths.rules, roles, rel: p.rel, cli: prog(p.cfgFile) }));
    return 0;
  } catch (e) {
    console.error(`cutroom brief: ${e.message}`);
    return 1;
  }
}

/** Max drop distance from a hand mark, in seconds. */
const DROP_TOL_S = 0.5;

function listenCmd([file], flags) {
  const num = (k, def) => {
    if (flags[k] === undefined) return def;
    const v = Number(flags[k]);
    return Number.isFinite(v) && v >= 0 ? v : NaN;
  };
  const fps = num('fps', 30), start = num('start', 0), expect = num('expect-drop', null), bpm = num('bpm', null);
  for (const [k, v] of [['fps', fps], ['start', start], ['expect-drop', expect], ['bpm', bpm]]) {
    if (Number.isNaN(v) || ((k === 'fps' || k === 'bpm') && v !== null && v <= 0)) { console.error(`cutroom listen: --${k} must be a number of ${k === 'fps' ? 'frames per second' : 'seconds'}, got ${flags[k]}\n\n${USAGE}`); return 2; }
  }
  if (flags.start !== undefined && !flags.edit) { console.error(`cutroom listen: --start needs --edit\n\n${USAGE}`); return 2; }
  if (!fs.existsSync(file)) { console.error(`cutroom listen: no file at ${file}`); return 1; }
  let edit = null;
  if (flags.edit) {
    const r = validateFile('edit', flags.edit);
    if (!r.ok) { console.error(`cutroom listen: ${flags.edit} is not a valid edit list`); for (const l of formatErrors('edit', r.errors)) console.error(`  ${l}`); return 1; }
    edit = JSON.parse(fs.readFileSync(flags.edit, 'utf8'));
  }
  const cuts = edit ? editCutTimes(edit, { start_s: start }) : null;
  let res;
  const t0 = Date.now();
  try { res = listenTrack(path.resolve(file), { out: flags.out && path.resolve(flags.out), fps: edit ? edit.fps : fps, cuts, bpm }); } catch (e) { console.error(`cutroom listen: ${e.message}`); return 1; }
  const m = res.map, tp = m.tempo;
  console.log(`cutroom listen: ${m.track}  ${m.duration_s.toFixed(1)} s  (${((Date.now() - t0) / 1000).toFixed(1)} s to read)`);
  if (!tp) { console.log(`  FAIL  no tempo: ${m.error}`); return 1; }
  const c = tp.check, alt = (x) => `${x.bpm}${x.score === null ? ` (${x.why})` : ` (salience ${x.salience}, score ${x.score})`}`;
  console.log(`  tempo     ${tp.bpm.toFixed(3)} BPM, period ${tp.period_s} s, first beat ${tp.first_beat_s} s; least-squares fit on ${tp.fit.inliers} of ${tp.fit.onsets} onsets, residual ${tp.fit.residual_ms} ms${tp.fit.half_beat_shift ? ', moved half a beat onto the low band' : ''}`);
  console.log(`  check     chosen ${alt(c.chosen)} by ${c.chosen.by}; half ${alt(c.half)}; double ${alt(c.double)}`);
  const d = m.drift;
  console.log(`  drift     ${d.max_ms === null ? 'not measured (track under one window)' : `worst ${d.max_ms} ms over ${d.window_s} s (${d.max_frames} frames at ${d.fps} fps, at ${d.worst_at_s} s), mean ${d.mean_ms} ms, ${d.windows} windows`}`);
  console.log(`  bars      ${m.downbeats.length} downbeats, phase ${m.bar_phase} (confidence ${m.downbeat_confidence})`);
  console.log(`  sections  ${m.sections.map((s) => `${s.name} ${s.start_s.toFixed(1)}-${s.end_s.toFixed(1)}`).join(' | ')}`);
  console.log(`  drop      ${m.drop ? `${m.drop.t.toFixed(3)} s (bar ${m.drop.bar}${m.drop.on_downbeat ? ', on a downbeat' : ''}, score ${m.drop.score})${m.drops.length > 1 ? `; others ${m.drops.slice(1).map((x) => `${x.t.toFixed(2)} s`).join(', ')}` : ''}` : 'none (no section rises enough)'}`);
  console.log(`  wrote     ${short(res.json)}`);
  console.log(`  wrote     ${short(res.png)} (${res.size[0]}x${res.size[1]})`);
  let code = 0;
  if (edit) {
    const s = beatShare(cuts, m.beats, { fps: edit.fps });
    console.log(`  cuts      ${s.on} of ${s.total} within 1 frame of a beat at ${edit.fps} fps: ${s.percent} percent${s.misses.length ? `; off: ${s.misses.map((x) => `${x.t} s (${x.off_frames} frames)`).join(', ')}` : ''}`);
  }
  if (expect !== null) {
    const off = m.drop ? Math.abs(m.drop.t - expect) : null;
    const ok = off !== null && off <= DROP_TOL_S;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'}      drop ${m.drop ? `${m.drop.t.toFixed(3)} s` : 'none'} against the hand mark ${expect} s: ${off === null ? 'no drop' : `${off.toFixed(3)} s off`} (limit ${DROP_TOL_S} s)`);
    if (!ok) code = 1;
  }
  return code;
}

const pad = (v, n) => String(v).padStart(n);

async function assembleCmd([piece], flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
  let r;
  try {
    r = await assemble({ cfg, piece, draft: flags.draft === true, editFile: flags.edit });
  } catch (e) {
    if (e instanceof Refusal) { console.error(`cutroom assemble: refused, ${e.lines.length} problem${e.lines.length === 1 ? '' : 's'}`); for (const l of e.lines) console.error(`  ${l}`); return 1; }
    console.error(`cutroom assemble: ${e.message}`);
    return 1;
  }
  const c = r.check;
  const cutsN = r.cuts.filter((x) => x.at > 0).length;
  console.log(`cutroom assemble: ${r.piece} ${r.shape} at ${r.fps} fps, ${r.clips.length} clips, ${cutsN} cuts, ${r.length} frames (${r.length_s.toFixed(2)} s)${r.draft ? ', DRAFT' : ''}`);
  for (const k of r.clips) {
    const range = k.kind === 'image' ? `still ${k.in}..${k.out}` : `${k.in}..${k.out}${k.rate !== 1 ? ` rate ${k.rate}` : ''} ${k.speed}x`;
    console.log(`  clip ${pad(k.index, 2)}  T ${pad(k.T, 5)}  ${pad(k.L, 4)} f  ${k.cut.padEnd(9)} ${k.n ? `${pad(k.n, 2)} f` : '    '}  ${String(k.label).slice(0, 26).padEnd(26)} ${range.padEnd(20)} ${k.fit}`);
  }
  console.log(`  cuts derived: ${r.cuts.map((x) => `${x.at} ${x.type}${x.frames ? ` ${x.frames}f` : ''}`).join(', ')}`);
  const T = r.titles;
  if (T.status === 'missing') console.log(`  titles ${r.text_events} text events and ${r.cards} cards not rendered yet: run cutroom overlay ${r.piece}${flags.edit ? ` --edit ${flags.edit}` : ''} first (laid over the cut once rendered)`);
  if (T.status === 'ok') {
    console.log(`  titles ${T.events} clips with alpha laid over the cut from ${short(T.file)}`);
    const C = T.composite;
    console.log(`         composite ${C.max < 1 ? 'ok  ' : 'FAIL'} outside the titles' alpha the picture is unchanged: max difference ${C.max} of 255 (luma ${Math.max(...C.frames.map((x) => x.max_y))}, chroma ${Math.max(...C.frames.map((x) => x.max_uv))}) over ${C.frames.length} tapped frames ${C.frames.map((x) => x.frame).join(' ')}; ${C.changed_inside} pixels changed under the alpha`);
  }
  console.log(`  mezzanines ${r.mezzanines.count} (${r.mezzanines.made} made, ${r.mezzanines.reused} reused); overlays ${r.overlays}`);
  const offs = c.cuts.map((x) => `${x.planned}${x.measured === x.planned ? '' : `->${x.measured}`}`).join(' ');
  console.log(`  check  cuts: ${c.cuts_on_frame} of ${c.cuts_measured} measured on their planned frame, worst ${c.max_off} frames off (${offs})${c.cuts.length > c.cuts_measured ? `; ${c.cuts.length - c.cuts_measured} too low in contrast to measure` : ''}`);
  for (const m of c.seams || []) console.log(`         seam at ${m.at}: ${m.meets ? 'meets' : 'FAIL, the two clips do not meet'} (step ${m.step} against ${m.local} each side, limit ${m.limit})`);
  console.log(`         repeated frames: ${c.repeats.count} in ${c.repeats.pairs} moving pairs${c.repeats.count ? ` (${c.repeats.frames.slice(0, 10).join(', ')})` : ''}; frame exact: ${c.exact.frames} of ${c.exact.checked} body frames${c.exact.off.length ? ` (off at ${c.exact.off.slice(0, 10).join(', ')})` : ''}`);
  console.log(`         length: ${c.length.frames} frames decoded, ${c.length.probed} in the container (${c.length.duration_s} s), sum of clips ${c.length.sum_of_clips}: ${c.length.off === 0 ? 'equal' : `${c.length.off} off`}`);
  if (c.stamp) console.log(`         stamp: on ${c.stamp.carried} of ${c.stamp.sampled} sampled frames (mean difference ${c.stamp.mean_diff.join(' ')})`);
  const s = r.seconds;
  console.log(`  time   render ${s.render.toFixed(1)} s (mezzanines ${s.mezzanines.toFixed(1)}, join ${s.join.toFixed(1)}), check and strip ${s.check.toFixed(1)}, total ${s.total.toFixed(1)} s; load ${r.load.join(' ')} on ${r.cpus} cpus`);
  console.log(`  procs  ${Object.entries(r.processes).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  for (const [k, f] of Object.entries(r.files)) if (f) console.log(`  ${k.padEnd(6)} ${short(f)}`);
  const ok = c.cuts_on_frame === c.cuts_measured && (c.seams || []).every((m) => m.meets) && c.repeats.count === 0 && Math.abs(c.length.off) <= 1 && (!c.stamp || c.stamp.carried === c.stamp.sampled)
    && (T.status !== 'ok' || (T.composite.max < 1 && T.composite.changed_inside > 0));
  console.log(ok ? 'cutroom assemble: ok' : 'cutroom assemble: the master does not match its edit list');
  return ok ? 0 : 1;
}

const sgn = (v, n = 2) => (v === null || v === undefined ? '-' : `${v >= 0 ? '+' : ''}${v.toFixed(n)}`);
const f2 = (v, n = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '-' : v.toFixed(n));

async function mixCmd([piece], flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
  const dirs = cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
  let r;
  try {
    r = await mix({ cfg, piece, soundFile: flags.sound, editFile: flags.edit, rows: loadFormats(dirs).rows });
  } catch (e) {
    if (e instanceof Refusal) { console.error(`cutroom mix: refused, ${e.lines.length} problem${e.lines.length === 1 ? '' : 's'}`); for (const l of e.lines) console.error(`  ${l}`); return 1; }
    console.error(`cutroom mix: ${e.message}`);
    return 1;
  }
  console.log(`cutroom mix: ${r.piece} at ${r.fps} fps, ${r.frames} frames (${f2(r.length_s)} s), ${r.cues.length} cues${r.missing.length ? ` (${r.missing.length} missing)` : ''}, ${r.rate} Hz stereo; cuts at ${r.cuts.join(', ') || 'none'}`);
  if (r.music) console.log(`  music  ${r.music.id}: ${r.music.tempo ? `${r.music.tempo.toFixed(2)} BPM` : 'no tempo'}, ${r.music.segments.map((s) => `${f2(s.at_s)} s <- track ${f2(s.src_s)} s for ${f2(s.len_s)} s`).join('; ')}`);
  for (const o of r.onsets) console.log(`  onset  ${o.ok ? 'ok  ' : 'FAIL'}  ${o.id.padEnd(14)} ${o.kind.padEnd(7)} planned frame ${f2(o.planned_frame).padStart(7)}  measured ${f2(o.measured_frame).padStart(7)}  off ${sgn(o.off_frames)} f  (ncc ${f2(o.ncc)})${o.lead ? `  ${o.lead} lead ${o.lead_frames} f` : ''}`);
  for (const l of r.leads) console.log(`  lead   ${l.ok ? 'ok  ' : 'FAIL'}  ${l.id}: ${l.lead} cut at picture frame ${l.picture_frame}, audio measured from frame ${f2(l.audio_frame)}${l.lead_s !== null ? `: ${f2(l.lead_s, 3)} s before the picture (set ${f2(l.frames / r.fps, 3)} s)` : ''}`);
  for (const s of r.stems) {
    if (s.measured === null) { console.log(`  stem   -     ${s.id}: not measured, ${s.why}`); continue; }
    console.log(`  stem   ${s.ok ? 'ok  ' : 'FAIL'}  ${s.id}: set ${sgn(s.set_db, 1)} dB, measured ${sgn(s.gain_db, 1)} dB (RMS ${f2(s.rms_db, 1)} dBFS against its source ${f2(s.src_rms_db, 1)} dBFS, ${f2(s.window_s[0])} to ${f2(s.window_s[1])} s)${s.music_rms_db !== null ? `; music there ${f2(s.music_rms_db, 1)} dBFS, the stem ${f2(Math.abs(s.under_music_db), 1)} dB ${s.under_music_db >= 0 ? 'under' : 'OVER'} it` : ''}`);
  }
  for (const d of r.ducks) {
    if (d.measured === null) { console.log(`  duck   -     ${d.track} under ${d.by}: not measured, ${d.why}`); continue; }
    console.log(`  duck   ${d.ok ? 'ok  ' : 'FAIL'}  ${d.track} (${d.kind}) under ${d.by}: set ${sgn(d.set_db, 1)} dB, measured ${sgn(d.measured_db, 1)} dB (RMS ${f2(d.before_rms_db, 1)} dBFS before, ${f2(d.under_rms_db, 1)} dBFS under the hit; depth by RMS against the source in each window)`);
  }
  const L = r.loudness;
  console.log(`  loud   ${L.ok ? 'ok  ' : 'FAIL'}  ebur128 on the master: I ${f2(L.lufs, 1)} LUFS (target ${L.target_lufs}${L.row ? `, row ${L.row}` : ''}, off ${sgn(L.off_lu)} LU), true peak ${f2(L.true_peak_db, 1)} dBTP (under ${L.tp_limit_db}), LRA ${f2(L.lra, 1)} LU; gain ${sgn(L.master_gain_db, 1)} dB in ${L.passes.length} pass${L.passes.length === 1 ? '' : 'es'}`);
  if (L.muxed) console.log(`  loud   ${L.muxed.ok ? 'ok  ' : 'FAIL'}  ebur128 on the muxed cut (AAC): I ${f2(L.muxed.lufs, 1)} LUFS, true peak ${f2(L.muxed.true_peak_db, 1)} dBTP`);
  for (const m of r.missing) console.log(`  missing  ${m.id} (${m.kind}, source ${m.source}): plays nothing${m.why ? `, ${m.why}` : ''}`);
  for (const w of r.warnings) console.log(`  note   ${w}`);
  for (const [k, f] of Object.entries(r.files)) if (f) console.log(`  ${k.padEnd(8)} ${short(f)}`);
  console.log(`  time   ${f2(r.seconds, 1)} s`);
  console.log(r.ok ? 'cutroom mix: ok' : 'cutroom mix: a check fails');
  return r.ok ? 0 : 1;
}

const fmtGrade = (g) => {
  const n = (k, v, d) => (v === d ? null : `${k} ${d === 1 ? `x${f2(v)}` : sgn(v, 2)}`);
  const rgb = (k, v, d) => (v.every((x, i) => x === d[i]) ? null : `${k} ${v.join(' ')}`);
  return [n('exp', g.exposure, 0), n('con', g.contrast, 1), n('sat', g.saturation, 1), n('temp', g.temperature, 0), n('tint', g.tint, 0),
    rgb('lift', g.lift, [0, 0, 0]), rgb('gamma', g.gamma, [1, 1, 1]), rgb('gain', g.gain, [1, 1, 1])].filter(Boolean).join(', ') || 'neutral';
};

async function finishCmd([piece], flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
  const dirs = cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
  let r;
  try {
    r = await finish({ cfg, piece, gradeFile: flags.grade, editFile: flags.edit, draft: !!flags.draft, rows: loadFormats(dirs).rows });
  } catch (e) {
    if (e instanceof Refusal) { console.error(`cutroom finish: refused, ${e.lines.length} problem${e.lines.length === 1 ? '' : 's'}`); for (const l of e.lines) console.error(`  ${l}`); return 1; }
    console.error(`cutroom finish: ${e.message}`);
    return 1;
  }
  console.log(`cutroom finish: ${r.piece} ${r.shape} at ${r.fps} fps, ${r.frames} frames, look ${r.look.id}${r.look.lut ? ` (LUT ${path.basename(r.look.lut)})` : ''}, ${r.segments.length} clip grade${r.segments.length === 1 ? '' : 's'} baked at ${r.lut_size} points`);
  for (const s of r.segments) console.log(`  grade  g${s.k}  clips ${s.clips.join(', ')}  frames ${s.ranges.map(([a, b]) => `${a}..${b - 1}`).join(', ')}  ${s.trim ? 'trimmed: ' : ''}${fmtGrade(s.grade)}`);
  console.log(`  grain  amount ${r.grain.amount}${r.grain.strength ? `: luma noise strength ${r.grain.strength}, seed ${r.grain.seed}` : ': none, no filter'}`);
  console.log(`  vign   amount ${r.vignette.amount}${r.vignette.angle ? `: angle ${r.vignette.angle} rad` : ': none'}`);
  const L = r.letterbox;
  console.log(`  bars   ${L.ok ? 'ok  ' : 'FAIL'}  ${L.ratio ? `letterbox ${L.ratio}: ${L.bar} px top and bottom planned (active ${L.active} px)` : 'no letterbox'}, measured ${L.measured.top} top and ${L.measured.bottom} bottom`);
  console.log(`  frames ${r.out.ok ? 'ok  ' : 'FAIL'}  ${r.out.frames} in the graded master, the edit ${r.frames}${r.out.audio ? ', sound copied' : ', no sound'}`);
  for (const w of r.warnings) console.log(`  note   ${w}`);
  for (const [k, f] of Object.entries(r.files)) if (f) console.log(`  ${k.padEnd(6)} ${short(f)}`);
  if (r.sheet) console.log(`         the sheet is ${r.sheet.size.join('x')}, frames ${r.sheet.frames.join(', ')}`);
  console.log(`  time   render ${f2(r.seconds.render, 1)} s, total ${f2(r.seconds.total, 1)} s; load ${r.load.join(' ')} on ${r.cpus} cpus; procs ${Object.entries(r.processes).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log(r.ok ? 'cutroom finish: ok' : 'cutroom finish: a check fails');
  return r.ok ? 0 : 1;
}

async function overlayCmd([piece], flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return 1; }
  let r;
  try {
    r = await renderTitles({ cfg, piece, editFile: flags.edit, platforms: flags.platform });
  } catch (e) {
    if (e instanceof OverlayRefusal) { console.error(`cutroom overlay: refused before rendering, ${e.lines.length} problem${e.lines.length === 1 ? '' : 's'}`); for (const l of e.lines) console.error(`  ${l}`); return 1; }
    console.error(`cutroom overlay: ${e.message}`);
    return 1;
  }
  const rect = r.safe.rect.map((v) => Math.round(v));
  console.log(`cutroom overlay: ${r.piece} ${r.shape} at ${r.fps} fps, ${r.events.length} event${r.events.length === 1 ? '' : 's'}, text styles ${short(r.pack)} (${r.frame.key}, design ${r.frame.design.join('x')})`);
  console.log(`  safe   ${r.safe.platforms.join(' and ')}: ${rect[0]}..${rect[2]} x ${rect[1]}..${rect[3]}${r.safe.avoid.length ? `, keep-out ${r.safe.avoid.map((a) => `${Math.round(a[0])}..${Math.round(a[2])} x ${Math.round(a[1])}..${Math.round(a[3])}`).join(', ')}` : ''}`);
  for (const n of r.safe.notes) console.log(`  note   ${n}`);
  for (const e of r.events) {
    const what = e.kind === 'text' ? `${e.style.padEnd(9)} "${e.text.replace(/\n/g, ' / ')}" ${e.sizes.map((x) => `${x.design}->${x.px} px`).join(', ')}` : `card ${e.card} ${e.width} px wide`;
    console.log(`  ok     ${e.id.padEnd(8)} frames ${e.at}..${e.out - 1} ${e.reveal}${e.fade_frames ? ` ${e.fade_frames}f` : ''}  box ${fmtBox(e.box)}  ink ${fmtBox(e.ink)}  inside  ${what}`);
  }
  for (const e of r.events) console.log(`  clip   ${e.id.padEnd(8)} ${e.clip.kind} ${e.clip.w}x${e.clip.h} at ${e.clip.x},${e.clip.y}, ${e.clip.frames} frames  ${short(e.clip.file)}`);
  console.log(`  titles ${short(r.file)}`);
  console.log(`  time   render ${f2(r.seconds.render, 1)} s, total ${f2(r.seconds.total, 1)} s; load ${r.load.join(' ')} on ${r.cpus} cpus; procs ${Object.entries(r.processes).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  console.log('cutroom overlay: ok');
  return 0;
}

function keyCmd([input], flags) {
  const max = flags['max-fringe'] === undefined ? MAX_FRINGE_PCT : Number(flags['max-fringe']);
  if (!(max > 0 && max <= 100)) { console.error(`cutroom key: --max-fringe is a percent above 0, got ${flags['max-fringe']}\n\n${USAGE}`); return 2; }
  let r;
  try {
    r = keyFile(input, flags.out, { maxFringePct: max });
  } catch (e) {
    if (e instanceof KeyRefusal) { console.error('cutroom key: refused'); for (const l of e.lines) console.error(`  ${l}`); return 1; }
    console.error(`cutroom key: ${e.message}`);
    return 1;
  }
  console.log(`cutroom key: ${short(path.resolve(input))} ${r.source_size.join('x')}, background rgb(${r.bg.join(', ')}) (${r.ring_flat_pct}% of the outer ring)`);
  console.log(`  box    ${r.box.x0}..${r.box.x1} x ${r.box.y0}..${r.box.y1}, card ${r.size.join('x')}`);
  console.log(`  fringe ${r.fringe} of ${r.edge} edge pixels ${r.tone} (${r.fringe_pct}%, limit under ${r.max_fringe_pct}%); a plain threshold key leaves ${r.naive_fringe_pct}%`);
  console.log(`  card   ${short(path.resolve(flags.out))} and its record ${short(path.resolve(flags.out).replace(/\.png$/i, '.key.json'))}`);
  console.log(`  time   ${f2(r.seconds, 2)} s`);
  console.log('cutroom key: ok');
  return 0;
}

const loadText = () => `load ${os.loadavg().map((v) => v.toFixed(2)).join(' ')} on ${os.cpus().length} cores`;
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);

/** Config, format rows, rules and the calibration set for check; prints the refusal and returns null when any fails. */
function checkSetup(flags) {
  const cfg = readConfig(path.resolve(flags.config || CONFIG_NAME));
  if (cfg.errors.length) { for (const e of cfg.errors) console.error(`cutroom: ${e}`); return null; }
  if (!cfg.paths.calibration) { console.error('cutroom check: the config names no calibration set (calibration): no check without a case'); return null; }
  const cal = readCalibration(cfg.paths.calibration);
  if (cal.errors.length) { for (const e of cal.errors) console.error(`cutroom check: ${e}`); return null; }
  const dirs = cfg.paths.formats ? [BUILTIN_FORMATS, cfg.paths.formats] : [BUILTIN_FORMATS];
  return { cfg, cal, rows: loadFormats(dirs).rows, rules: loadRules(cfg.paths.checks ? [cfg.paths.checks] : []) };
}

async function checkCmd(rest, flags) {
  if (flags.cases ? rest.length !== 0 : rest.length !== 1) { console.error(`cutroom check: give one piece, or --cases alone\n\n${USAGE}`); return 2; }
  const p = checkSetup(flags);
  if (!p) return 1;
  const t0 = Date.now();
  if (flags.cases) {
    let rows;
    try { rows = await calibrate({ cal: p.cal, rows: p.rows, rules: p.rules }); } catch (e) { console.error(`cutroom check: ${e.message}`); return 1; }
    console.log(`cutroom check --cases: ${rows.length} case${rows.length === 1 ? '' : 's'} in ${short(p.cal.file)}`);
    for (const l of calibrationLines(rows)) console.log(l);
    console.log(`time ${((Date.now() - t0) / 1000).toFixed(1)} s, ${loadText()}`);
    return rows.every((r) => r.ok) ? 0 : 1;
  }
  const [id] = rest;
  const dir = path.join(p.cfg.paths.pieces, id);
  const edit = readJson(path.join(dir, 'edit.json'));
  if (!edit) { console.error(`cutroom check: no edit list at ${path.join(dir, 'edit.json')} (the picture is checked on the cut)`); return 1; }
  const rec = readJson(path.join(dir, 'piece.json')) || {};
  const brief = readJson(path.join(dir, 'brief.json'));
  const row = p.rows.get(rec.format || brief?.format);
  if (!row) { console.error(`cutroom check: piece ${id} names no format row (${rec.format || brief?.format || 'none'})`); return 1; }
  const scoutRec = readJson(path.join(dir, 'scout.json'));
  const scoutLog = scoutRec?.log ? readJson(path.resolve(dir, scoutRec.log)) : null;
  let bpm = null;
  if (brief?.track?.id && p.cfg.paths.music) {
    // the track's sidecar by mood folder (no loudness scan: only the tempo is read)
    const moods = fs.existsSync(p.cfg.paths.music) ? fs.readdirSync(p.cfg.paths.music) : [];
    const side = moods.map((m) => path.join(p.cfg.paths.music, m, `${brief.track.id}.json`)).find((f) => fs.existsSync(f));
    bpm = side ? readJson(side).bpm ?? null : null;
  }
  const pack = stylePack(p.cfg.paths.style);
  const roots = [dir, p.cfg.dir, path.dirname(p.cfg.dir), path.dirname(path.dirname(p.cfg.dir))];
  const findFile = (f) => (path.isAbsolute(f) ? f : roots.map((r) => path.resolve(r, f)).find((x) => fs.existsSync(x)) || null);
  const facts = factsFromPiece({ id, edit, plan: readJson(path.join(dir, 'plan.json')), brief, scoutLog, bpm, textStyles: readJson(pack.text), findFile });
  let video = flags.video ? path.resolve(flags.video) : null;
  if (!video) {
    const del = readJson(path.join(dir, 'delivery.json'));
    const m = (del?.masters || []).find((x) => x.shape === edit.shape) || del?.masters?.[0];
    if (m?.file) video = path.resolve(dir, m.file);
  }
  if (video && !fs.existsSync(video)) { console.error(`cutroom check: no video at ${video}`); return 1; }
  let r;
  try { r = await checkCut({ facts, video, row, rules: p.rules, cal: p.cal }); } catch (e) { console.error(`cutroom check: ${e.message}`); return 1; }
  console.log(`cutroom check: ${id}, format ${row.id}, ${facts.shots.length} shots, ${(facts.frames / facts.fps).toFixed(2)} s at ${facts.fps} fps${bpm ? `, ${bpm} bpm` : ''}`);
  console.log(`  video: ${video ? short(video) : 'none (no master in delivery.json)'}`);
  for (const l of reportLines(r)) console.log(l);
  if (flags['save-facts']) {
    const out = path.resolve(flags['save-facts']);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(facts, null, 2)}\n`);
    console.log(`  facts: ${short(out)}`);
  }
  if (flags.write) {
    const out = path.join(dir, 'preflight.json');
    fs.writeFileSync(out, `${JSON.stringify({ kind: 'preflight', piece: id, made: new Date().toISOString(), verdict: r.verdict, checks: r.checks.map(({ id: cid, pass, stage, value, limit, note, case: c }) => ({ id: cid, pass, stage, ...(value !== undefined ? { value } : {}), ...(limit !== undefined ? { limit } : {}), note, case: c })) }, null, 2)}\n`);
    console.log(`  preflight: ${short(out)}`);
  }
  console.log(`time ${((Date.now() - t0) / 1000).toFixed(1)} s for a ${(facts.frames / facts.fps).toFixed(1)} s cut, ${loadText()}`);
  return r.verdict === 'pass' ? 0 : 1;
}

export async function main(argv) {
  const a = parseArgv(argv);
  if (a.error) { console.error(`cutroom: ${a.error}\n\n${USAGE}`); return 2; }
  if (a.cmd === 'help') { console.log(USAGE); return 0; }
  if (a.cmd === 'doctor') return doctor(a.flags);
  if (a.cmd === 'validate') return validateCmd(a.rest, a.flags);
  if (a.cmd === 'formats') return formatsCmd(a.flags);
  if (a.cmd === 'new') return newCmd(a.rest, a.flags);
  if (a.cmd === 'cuts') return cutsCmd(a.rest);
  if (a.cmd === 'scout') return scoutCmd(a.flags);
  if (a.cmd === 'capture') return captureCmd(a.flags);
  if (a.cmd === 'demo') return demoCmd();
  if (a.cmd === 'music') return musicCmd(a.flags);
  if (a.cmd === 'status') return statusCmd(a.rest, a.flags);
  if (a.cmd === 'next') return nextCmd(a.rest, a.flags);
  if (a.cmd === 'brief') return briefCmd(a.rest, a.flags);
  if (a.cmd === 'listen') return listenCmd(a.rest, a.flags);
  if (a.cmd === 'assemble') return assembleCmd(a.rest, a.flags);
  if (a.cmd === 'mix') return mixCmd(a.rest, a.flags);
  if (a.cmd === 'finish') return finishCmd(a.rest, a.flags);
  if (a.cmd === 'overlay') return overlayCmd(a.rest, a.flags);
  if (a.cmd === 'key') return keyCmd(a.rest, a.flags);
  if (a.cmd === 'check') return checkCmd(a.rest, a.flags);
  return 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
