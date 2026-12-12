#!/usr/bin/env node
// The film CLI of Kalesh (P2X-009): a thin pass-through to the film package cutroom with the project config
// harness/film/cutroom.config.json, whose adapter (harness/film/adapter/) films the Godot game.
//
//   node harness/bin/film.mjs <cutroom command> [args] [--config <file>]
//   node harness/bin/film.mjs scout [--piece <id> | --plan <file>]
//   node harness/bin/film.mjs capture (--piece <id> | --plan <file>) --level previs|final --shape <WxH>
//   node harness/bin/film.mjs next <piece>          the producer loop's one next step
//   node harness/bin/film.mjs --help                this usage, then cutroom's
//
// Every command is cutroom's (doctor, validate, formats, new, cuts, scout, capture, status, next, brief, music, listen,
// assemble, mix, finish, overlay, key); --config is added unless given. The heavy lock is taken by the adapter, one
// hold per shot (harness/film/adapter/lock.mjs); scout and capture are refused while a window run holds the lock.
// A wrong flag or command prints this usage and exits 2.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main as cutroom } from '../../cutroom/bin/cutroom.mjs';
import { slotOwners } from './heavylock.mjs';
import { windowHolder } from '../film/adapter/lock.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CONFIG = path.join(ROOT, 'harness', 'film', 'cutroom.config.json');
/** Commands that take --config (the others read files only). */
const WITH_CONFIG = new Set(['doctor', 'validate', 'formats', 'new', 'scout', 'capture', 'status', 'next', 'brief', 'music', 'assemble', 'mix', 'finish', 'overlay']);

export function usage() {
  const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const end = lines.findIndex((l, i) => i > 0 && !l.startsWith('//'));
  return lines.slice(1, end).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');
}

/** The cutroom argv for a film argv: --config added for the commands that read it, unless given. */
export function cutroomArgs(argv) {
  const cmd = argv.find((a) => !a.startsWith('-'));
  const hasConfig = argv.some((a) => a === '--config' || a.startsWith('--config='));
  const needsConfig = cmd === 'music' ? !argv.some((a) => a === '--dir' || a.startsWith('--dir=')) : WITH_CONFIG.has(cmd);
  return needsConfig && !hasConfig ? [...argv, '--config', CONFIG] : argv;
}

export async function main(argv) {
  if (!argv.length || argv.includes('--help') || argv.includes('-h') || argv[0] === 'help') {
    console.log(usage());
    if (argv.length) { console.log(''); await cutroom(['--help']); }
    return argv.length ? 0 : 2;
  }
  const cmd = argv.find((a) => !a.startsWith('-'));
  if (cmd === 'scout' || cmd === 'capture') {
    const w = windowHolder(slotOwners());
    if (w) { console.error(`film: ${cmd} refused: a window run holds the heavy lock ("${w.label}", pid ${w.pid})`); return 1; }
  }
  const code = await cutroom(cutroomArgs(argv));
  if (code === 2) console.error(`\n${usage()}`);
  return code;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
