// P2-511 pass cache: preloaded into a pass (`node --import tools/passcache/track.mjs <pass>`, by harness/bin/passcache.mjs)
// to record what it reads and writes under PASSCACHE_ROOT: files read, folders listed, paths probed (exists, stat),
// files written, and every module loaded (hooks.mjs). Written as JSON to PASSCACHE_LOG at exit.
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.PASSCACHE_ROOT ? path.resolve(process.env.PASSCACHE_ROOT) : '';
const LOG = process.env.PASSCACHE_LOG ?? '';
const seen = { reads: new Set(), writes: new Set(), dirs: new Set(), probes: new Set() };
const orig = { writeFileSync: fs.writeFileSync };

const under = (p) => {
  if (p instanceof URL) p = fileURLToPath(p);
  if (typeof p !== 'string' || !ROOT) return null;
  const a = path.resolve(p);
  return a === ROOT || a.startsWith(ROOT + path.sep) ? a : null;
};
/** Wraps obj[name] so its first argument (or the one at `at`) is recorded in `set` (a function of the args). */
function wrap(obj, name, kind, at = 0) {
  const f = obj[name];
  if (typeof f !== 'function') return;
  obj[name] = function tracked(...args) {
    const p = under(args[at]);
    if (p) seen[typeof kind === 'function' ? kind(args) : kind].add(p);
    return f.apply(this, args);
  };
}
const openKind = (args) => (/[wa+]/.test(String(args[1] ?? 'r')) ? 'writes' : 'reads');

if (ROOT && LOG) {
  for (const n of ['readFileSync', 'readFile', 'createReadStream']) wrap(fs, n, 'reads');
  for (const n of ['writeFileSync', 'writeFile', 'appendFileSync', 'appendFile', 'createWriteStream']) wrap(fs, n, 'writes');
  for (const n of ['copyFileSync', 'renameSync', 'cpSync']) wrap(fs, n, 'writes', 1);
  wrap(fs, 'openSync', openKind);
  wrap(fs, 'readdirSync', 'dirs');
  for (const n of ['existsSync', 'statSync', 'lstatSync']) wrap(fs, n, 'probes');
  wrap(fs.promises, 'readFile', 'reads');
  wrap(fs.promises, 'readdir', 'dirs');
  for (const n of ['writeFile', 'appendFile']) wrap(fs.promises, n, 'writes');
  wrap(fs.promises, 'open', openKind);
  module.syncBuiltinESMExports();
  module.register('./hooks.mjs', import.meta.url, { data: { log: `${LOG}.mods` } });
  process.on('exit', () => {
    const out = Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v].sort()]));
    orig.writeFileSync.call(fs, LOG, JSON.stringify(out));
  });
}
