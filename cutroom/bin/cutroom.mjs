#!/usr/bin/env node
// cutroom: a film toolset run by agents. One project config, one adapter per project.
//   cutroom doctor [--config <file>]           check each part of the config: adapter, style, pieces, output, rules
//   cutroom validate <kind> <file> [...file] [--config <file>]
//                                              check files against a schema (kinds: brief, plan, edit, sound, look, delivery,
//                                              format); a brief is also checked against its format row
//   cutroom formats [--config <file>]          list the format rows (the package's and the project's) and check each
//   cutroom new <id> --format <row> [--config <file>]
//                                              make the piece folder <pieces>/<id>/ with piece.json and print its stages
//   cutroom cuts <edit file>                   print the cuts derived from an edit list's clips
//   cutroom scout [--config <file>] [--piece <id>]
//                                              the adapter's scout: all subjects, or the clips of a piece's plan
//   cutroom capture --piece <id> --level <previs|final> --shape <WxH> [--config <file>]
//                                              the adapter's plates for a piece; writes <output>/plates/<piece>_<level>_<shape>.json
//   cutroom demo                               make the demo project's media (clips and sounds) from test sources
//   cutroom --help                             this text
// --config defaults to ./cutroom.config.json. Exit 0 when all is ok, 1 when a check fails, 2 on a wrong flag or command.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, checkConfig, openAdapter, CONFIG_NAME } from '../src/config.mjs';
import { KINDS, validateFile, formatErrors, deriveCuts } from '../src/schemas.mjs';
import { capture, checkCaptureOptions } from '../src/adapter.mjs';
import { loadFormats, validateBrief, BUILTIN_FORMATS } from '../src/formats.mjs';
import { makePiece } from '../src/piece.mjs';

const USAGE = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1)
  .filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//')))
  .map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

const COMMANDS = {
  doctor: { flags: ['config'], positional: 0 },
  validate: { flags: ['config'], positional: -1 },
  formats: { flags: ['config'], positional: 0 },
  new: { flags: ['config', 'format'], positional: 1, required: ['format'] },
  cuts: { flags: [], positional: 1 },
  scout: { flags: ['config', 'piece'], positional: 0 },
  capture: { flags: ['config', 'piece', 'level', 'shape'], positional: 0, required: ['piece', 'level', 'shape'] },
  demo: { flags: [], positional: 0 },
};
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

async function scoutCmd(flags) {
  const p = await project(flags);
  if (!p) return 1;
  const plan = flags.piece ? readPlan(p.cfg, flags.piece) : null;
  if (flags.piece && !plan) return 1;
  let r;
  try { r = await p.adapter.scout(plan, plan ? plan.shapes : []); } catch (e) { console.error(`cutroom scout: ${e.message}`); return 1; }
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
  const p = await project(flags);
  if (!p) return 1;
  const plan = readPlan(p.cfg, flags.piece);
  if (!plan) return 1;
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
  return 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
