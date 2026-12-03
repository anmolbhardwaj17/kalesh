#!/usr/bin/env node
// Look guards (P2-947, enforcement E3): frozen code prop kinds and a noise ceiling in the five look shaders. They fail
// (owner rules, not size limits), unlike the P2-481 warning tripwires of tripwire.mjs. Logic and the exact meaning of a
// "noise call" in lookguard_lib.mjs; harness/bin/lookguard.test.mjs runs the same checks in npm test.
//   node harness/bin/lookguard.mjs [check]     both checks (exit 1 if either fails)
//   node harness/bin/lookguard.mjs kinds       every file of game/world/props/kinds/ is in harness/data/blockout_kinds.json
//   node harness/bin/lookguard.mjs noise       noise calls per shader against harness/data/noise_ceiling.json
//   node harness/bin/lookguard.mjs lines <shader>   the counted noise lines of one shader (to write an exception row)
//   node harness/bin/lookguard.mjs lower       lower each ceiling to today's count where it fell (never raises one)
//   --json  machine output    --root <dir>  another repo root (tests, snapshots)    --help  this text
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KINDS_FILE, CEILING_FILE, EXCEPTIONS_FILE, KINDS_DIR,
  listKindFiles, checkKinds, countAll, checkNoise, lowerCeiling,
} from './lookguard_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(HERE, '..', '..');
export const USAGE = 'usage: node harness/bin/lookguard.mjs [check|kinds|noise|lower|lines <shader>] [--json] [--root <dir>] [--help]';
const COMMANDS = new Set(['check', 'kinds', 'noise', 'lower', 'lines']);

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

export function parseArgs(argv) {
  const out = { cmd: 'check', json: false, root: DEFAULT_ROOT, shader: null, help: false, error: null };
  let cmdSet = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--json') out.json = true;
    else if (a === '--root') { const v = argv[++i]; if (!v) { out.error = '--root needs a folder'; break; } out.root = path.resolve(v); }
    else if (a.startsWith('-')) { out.error = `unknown flag ${a}`; break; }
    else if (!cmdSet && COMMANDS.has(a)) { out.cmd = a; cmdSet = true; }
    else if (cmdSet && out.cmd === 'lines' && !out.shader) out.shader = a;
    else { out.error = `unknown argument ${a}`; break; }
  }
  if (!out.error && out.cmd === 'lines' && !out.shader && !out.help) out.error = 'lines needs a shader name';
  return out;
}

export function runKinds(root) {
  const files = listKindFiles(path.join(root, KINDS_DIR));
  const r = checkKinds(files, readJson(path.join(root, KINDS_FILE)));
  return { ...r, count: files.length };
}

export function runNoise(root) {
  const ceiling = readJson(path.join(root, CEILING_FILE));
  const exceptions = readJson(path.join(root, EXCEPTIONS_FILE));
  const c = countAll(root, ceiling, exceptions);
  const r = checkNoise(c.counts, ceiling, exceptions, c.missing);
  for (const e of c.staleExceptions) r.notes.push(`${EXCEPTIONS_FILE}: stale row, no counted line ${JSON.stringify(e.line)} in ${e.file}`);
  return { ...r, counts: c.counts, ceiling };
}

function main(argv) {
  const a = parseArgs(argv);
  if (a.error) { console.error(`lookguard: ${a.error}`); console.error(USAGE); return 2; }
  if (a.help) { console.log(USAGE); return 0; }
  const root = a.root;
  if (a.cmd === 'lines') {
    const n = runNoise(root);
    const c = n.counts[a.shader];
    if (!c) { console.error(`lookguard: no shader ${a.shader} in ${CEILING_FILE} (${Object.keys(n.ceiling.shaders || {}).join(', ')})`); return 2; }
    if (a.json) console.log(JSON.stringify(c.hits, null, 2));
    else for (const h of c.hits) console.log(`${h.file}:${h.line}  [${h.what}]  ${h.text}`);
    return 0;
  }
  if (a.cmd === 'lower') {
    const ceiling = readJson(path.join(root, CEILING_FILE));
    const exceptions = readJson(path.join(root, EXCEPTIONS_FILE));
    const { counts } = countAll(root, ceiling, exceptions);
    const { ceiling: next, lowered } = lowerCeiling(ceiling, counts);
    if (lowered.length) fs.writeFileSync(path.join(root, CEILING_FILE), JSON.stringify(next, null, 2) + '\n');
    if (a.json) console.log(JSON.stringify({ lowered }));
    else console.log(lowered.length ? lowered.map((l) => `${l.shader}: ceiling ${l.from} -> ${l.to}`).join('\n') : 'no ceiling to lower');
    return 0;
  }
  const out = {};
  let ok = true;
  if (a.cmd === 'check' || a.cmd === 'kinds') { out.kinds = runKinds(root); ok = ok && out.kinds.ok; }
  if (a.cmd === 'check' || a.cmd === 'noise') { out.noise = runNoise(root); ok = ok && out.noise.ok; }
  if (a.json) {
    if (out.noise) for (const c of Object.values(out.noise.counts)) delete c.hits;
    console.log(JSON.stringify({ ok, ...out }, null, 2));
    return ok ? 0 : 1;
  }
  if (out.kinds) {
    const k = out.kinds;
    console.log(`kinds: ${k.count} files in ${KINDS_DIR}, ${k.ok ? 'all listed' : 'FAIL'}${k.stale.length ? `; stale list rows: ${k.stale.join(', ')}` : ''}`);
    for (const e of k.errors) console.log(`  FAIL ${e}`);
  }
  if (out.noise) {
    const n = out.noise;
    console.log(`noise: ${n.rows.map((r) => `${r.shader} ${r.count}/${r.ceiling}${r.excepted ? ` (+${r.excepted} excepted)` : ''}`).join(', ')}${n.ok ? '' : '  FAIL'}`);
    for (const e of n.errors) console.log(`  FAIL ${e}`);
    for (const t of n.notes) console.log(`  note ${t}`);
  }
  return ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
