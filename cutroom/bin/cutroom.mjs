#!/usr/bin/env node
// cutroom: a film toolset run by agents. One project config, one adapter per project.
//   cutroom doctor [--config <file>]           check each part of the config: adapter, style, pieces, output, rules
//   cutroom validate <kind> <file> [...file]   check files against a schema (kinds: brief, plan, edit, sound, look, delivery)
//   cutroom cuts <edit file>                   print the cuts derived from an edit list's clips
//   cutroom --help                             this text
// --config defaults to ./cutroom.config.json. Exit 0 when all is ok, 1 when a check fails, 2 on a wrong flag or command.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, checkConfig, CONFIG_NAME } from '../src/config.mjs';
import { KINDS, validateFile, formatErrors, deriveCuts } from '../src/schemas.mjs';

const USAGE = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1)
  .filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//')))
  .map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

const COMMANDS = {
  doctor: { flags: ['config'], positional: 0 },
  validate: { flags: [], positional: -1 },
  cuts: { flags: [], positional: 1 },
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

function validateCmd(rest) {
  const [kind, ...files] = rest;
  if (!KINDS.includes(kind)) { console.error(`cutroom validate: kind must be one of ${KINDS.join(', ')}, got ${kind ?? '(none)'}`); return 2; }
  if (!files.length) { console.error('cutroom validate: name at least one file'); return 2; }
  let bad = 0;
  for (const f of files) {
    const r = validateFile(kind, f);
    if (r.ok) console.log(`ok    ${f}`);
    else { bad++; console.log(`FAIL  ${f}`); for (const l of formatErrors(kind, r.errors)) console.log(`  ${l}`); }
  }
  return bad ? 1 : 0;
}

function cutsCmd([file]) {
  const r = validateFile('edit', file);
  if (!r.ok) { for (const l of formatErrors('edit', r.errors)) console.log(l); return 1; }
  const edit = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const c of deriveCuts(edit)) console.log(`${String(c.at).padStart(6)}  ${c.type}${c.frames ? ` ${c.frames}f` : ''}  clip ${c.from} -> ${c.to}`);
  return 0;
}

export async function main(argv) {
  const a = parseArgv(argv);
  if (a.error) { console.error(`cutroom: ${a.error}\n\n${USAGE}`); return 2; }
  if (a.cmd === 'help') { console.log(USAGE); return 0; }
  if (a.cmd === 'doctor') return doctor(a.flags);
  if (a.cmd === 'validate') return validateCmd(a.rest);
  if (a.cmd === 'cuts') return cutsCmd(a.rest);
  return 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
