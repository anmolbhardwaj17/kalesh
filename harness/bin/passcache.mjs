#!/usr/bin/env node
// P2-511 pass cache: runs a whole post-bake pass only when something it read changed.
// usage: node harness/bin/passcache.mjs <name> <script> [args...] [--pass-force]
//   Runs `node <script> [args]` under tools/passcache/track.mjs, which records every file the pass read, folder it
//   listed, path it probed and module it loaded, and every file it wrote; harness/reports/passes/<name>-<args>.json
//   keeps their hashes. The next run with the same args is skipped (in a second or two) while every input and output
//   is as recorded. --pass-force runs it anyway; args with --dry or --near are never cached; a run that fails or writes
//   nothing is not recorded. `npm run plots` and `npm run vegetation` go through it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, pathsOf, recordFile, recordOf, uncached } from '../../tools/passcache/cache.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(HERE, '..', '..');
const TRACK = path.resolve(HERE, '..', '..', 'tools', 'passcache', 'track.mjs');
const usage = () => fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 8).map((l) => l.replace(/^\/\/ ?/, '')).join('\n');

/** {name, script, args, force} or {exit, text}. Pure. */
export function parse(argv) {
  if (!argv.length || argv[0] === '--help' || argv[0] === '-h') return { exit: argv.length ? 0 : 2, text: usage() };
  const force = argv.includes('--pass-force');
  const rest = argv.filter((a) => a !== '--pass-force');
  const [name, script, ...args] = rest;
  if (!/^[a-z][a-z0-9_-]*$/.test(name ?? '')) return { exit: 2, text: `passcache: a pass name is lowercase letters, digits, _ or - (got ${name})\n${usage()}` };
  if (!script) return { exit: 2, text: `passcache ${name}: no script\n${usage()}` };
  return { name, script, args, force };
}

export function main(argv) {
  const p = parse(argv);
  if (p.exit !== undefined) { (p.exit ? console.error : console.log)(p.text); return p.exit; }
  const dir = path.join(ROOT, 'harness', 'reports', 'passes');
  const file = recordFile(dir, p.name, p.args);
  const look = uncached(p.args);
  const t0 = Date.now();
  if (!look && !p.force) {
    let rec = null;
    try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* none */ }
    const c = check(rec, { args: p.args, root: ROOT });
    if (c.fresh) {
      console.log(`passcache ${p.name}: skipped, ${c.inputs} inputs and ${c.outputs} outputs as recorded at ${rec.at} (checked in ${((Date.now() - t0) / 1000).toFixed(1)} s; --pass-force runs it)`);
      return 0;
    }
    console.log(`passcache ${p.name}: runs (${c.why})`);
  }
  fs.mkdirSync(dir, { recursive: true });
  const log = path.join(dir, `.${p.name}.${process.pid}.log`);
  fs.rmSync(`${log}.mods`, { force: true });
  const env = { ...process.env, PASSCACHE_ROOT: ROOT, PASSCACHE_LOG: log };
  const r = spawnSync(process.execPath, ['--max-old-space-size=8192', '--import', TRACK, path.resolve(ROOT, p.script), ...p.args], { cwd: ROOT, env, stdio: 'inherit' });
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  try {
    if (r.status !== 0) { fs.rmSync(file, { force: true }); console.log(`passcache ${p.name}: the pass failed (exit ${r.status}), nothing recorded`); return r.status ?? 1; }
    if (look) return 0;
    const seen = JSON.parse(fs.readFileSync(log, 'utf8'));
    const mods = fs.existsSync(`${log}.mods`) ? fs.readFileSync(`${log}.mods`, 'utf8').split('\n').filter(Boolean) : [];
    const paths = pathsOf(seen, mods, ROOT);
    if (!paths.outputs.length) { console.log(`passcache ${p.name}: the pass wrote nothing, not recorded`); return 0; }
    const rec = recordOf({ name: p.name, args: p.args, paths, root: ROOT, seconds });
    fs.writeFileSync(file, JSON.stringify(rec, null, 1) + '\n');
    console.log(`passcache ${p.name}: ran in ${seconds} s; recorded ${Object.keys(rec.inputs).length} inputs and ${Object.keys(rec.outputs).length} outputs (${path.relative(ROOT, file)})`);
    return 0;
  } finally {
    fs.rmSync(log, { force: true });
    fs.rmSync(`${log}.mods`, { force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
