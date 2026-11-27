// P2-511 pass cache (docs/ARCHITECTURE.md "Incremental bake passes"): a whole post-bake pass (plots and dressing,
// planting) is skipped when nothing it read changed and what it wrote is still there as it wrote it. The pass runs once
// under track.mjs, which lists the files it read, the folders it listed, the paths it probed, the modules it loaded and
// the files it wrote; the record keeps a hash of each. Pure except the hashing helpers, which read files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** Files every record keys besides what the pass read: the installed packages (node_modules is not hashed). */
export const ALWAYS = ['package-lock.json'];
/** Args that make a pass a look, not a run: never cached (plots --dry and --near, vegetation --dry). */
export const NEVER = ['--dry', '--near'];

/** The key of one path: md5 of a file's bytes, "dir:" and the md5 of a folder's sorted names, or "absent". */
export function pathKey(abs) {
  let st;
  try { st = fs.statSync(abs); } catch { return 'absent'; }
  if (st.isDirectory()) return `dir:${crypto.createHash('md5').update(fs.readdirSync(abs).sort().join('\n')).digest('hex')}`;
  return crypto.createHash('md5').update(fs.readFileSync(abs)).digest('hex');
}

/** The probe key of a path: whether it is there, and whether it is a folder (an exists or stat call learns no more). */
export function probeKey(abs) {
  try { return fs.statSync(abs).isDirectory() ? 'is:dir' : 'is:file'; } catch { return 'absent'; }
}

/** The inputs and outputs of a tracked run, as root-relative paths sorted: {inputs: {path: kind}, outputs: [paths]}
 *  where kind is file, dir or probe. A path the pass wrote is an output, never an input; node_modules is left out
 *  (ALWAYS keys it); modules are files. Pure. */
export function pathsOf(log, mods, root) {
  const rel = (a) => path.relative(root, a).split(path.sep).join('/');
  const ok = (a) => a && !rel(a).startsWith('..') && !rel(a).split('/').includes('node_modules');
  const outputs = new Set((log.writes ?? []).filter(ok).map(rel));
  const inputs = {};
  const put = (a, kind) => {
    if (!ok(a)) return;
    const r = rel(a);
    if (outputs.has(r)) return;
    // a file read beats a probe of it; a listing beats a probe too
    if (inputs[r] === 'file' || inputs[r] === 'dir') return;
    inputs[r] = kind;
  };
  for (const a of log.reads ?? []) put(a, 'file');
  for (const u of mods) if (u.startsWith('file:')) put(fileURLToPath(u.split('?')[0]), 'file');
  for (const a of log.dirs ?? []) put(a, 'dir');
  for (const a of log.probes ?? []) put(a, 'probe');
  for (const f of ALWAYS) put(path.join(root, f), 'file');
  const sorted = {};
  for (const k of Object.keys(inputs).sort()) sorted[k] = inputs[k];
  return { inputs: sorted, outputs: [...outputs].sort() };
}

/** The record of a run: the args, each input with its key, each output with its key. */
export function recordOf({ name, args, paths, root, keyOf = pathKey, probeOf = probeKey, at = new Date().toISOString(), seconds = null }) {
  const inputs = {};
  for (const [p, kind] of Object.entries(paths.inputs)) inputs[p] = kind === 'probe' ? probeOf(path.join(root, p)) : keyOf(path.join(root, p));
  const outputs = {};
  for (const p of paths.outputs) outputs[p] = keyOf(path.join(root, p));
  return { _doc: 'P2-511 pass cache record (harness/bin/passcache.mjs, tools/passcache/cache.mjs): the inputs a pass read and the outputs it wrote, hashed. The pass is skipped while all match.', version: 1, name, args, at, seconds, inputs, outputs };
}

/** Whether a record still holds: {fresh, why, inputs, outputs} with why the first changed path. Probes are re-probed
 *  (is it there, a folder or a file), the rest re-hashed. A record of other args, or with no outputs, never holds. */
export function check(rec, { args, root, keyOf = pathKey, probeOf = probeKey }) {
  const n = { inputs: Object.keys(rec?.inputs ?? {}).length, outputs: Object.keys(rec?.outputs ?? {}).length };
  if (!rec || rec.version !== 1) return { fresh: false, why: 'no record', ...n };
  if (JSON.stringify(rec.args) !== JSON.stringify(args)) return { fresh: false, why: `args were ${JSON.stringify(rec.args)}`, ...n };
  if (!n.outputs) return { fresh: false, why: 'the record has no outputs', ...n };
  for (const [p, k] of Object.entries(rec.inputs)) {
    // ("absent" is the same for a probe and a file: a path that appears differs either way)
    const now = k.startsWith('is:') ? probeOf(path.join(root, p)) : keyOf(path.join(root, p));
    if (now !== k) return { fresh: false, why: `input ${p} changed`, ...n };
  }
  for (const [p, k] of Object.entries(rec.outputs)) if (keyOf(path.join(root, p)) !== k) return { fresh: false, why: `output ${p} changed or is gone`, ...n };
  return { fresh: true, why: 'every input and output as recorded', ...n };
}

/** True when the args make the run a look (NEVER): run it, never record or skip it. */
export const uncached = (args) => args.some((a) => NEVER.includes(a) || NEVER.some((n) => a.startsWith(`${n}=`)));

/** The record file of a pass and its args (the args' hash in the name: --tiles of another folder is another record). */
export function recordFile(dir, name, args) {
  return path.join(dir, `${name}-${crypto.createHash('md5').update(JSON.stringify(args)).digest('hex').slice(0, 8)}.json`);
}
