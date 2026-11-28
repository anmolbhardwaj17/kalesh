// Gitignored test inputs for a verify snapshot (P2-306). The tests read files git does not carry: the source data under
// data/ (data/pilot, data/pilot_centre, data/frame, data/ual, data/polyhaven: the pilot tests and the character tests
// skip without them) and the bake reports in harness/reports/map (lanes.json, issues.json, context.json, health.json,
// the zoning and landmark reports). snapshot.mjs gives the snapshot worktree a copy of each from the main checkout, the
// way tileset.mjs gives it the tiles: an APFS clone (cp -c: instant, no extra space, copy on write, so a later rebake in
// the main checkout or a test in the snapshot never changes the other side). Pictures of harness/reports/map are left
// out (no test reads them; the live strip would show them). Without these the snapshot's npm test skipped the pilot
// tests and failed the ones that read the map reports, so its pass count never matched the builder's.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cloneDir } from './tileset.mjs';

/** The inputs: `data` every gitignored entry of data/ (folders cloned whole); `reports` a folder cloned without pictures. */
export const SNAPSHOT_INPUTS = [
  { dir: 'data', kind: 'ignored' },
  { dir: path.join('harness', 'reports', 'map'), kind: 'noPictures' },
  // P2-509: the baked libraries (tools/libs/bake.mjs). Safe to share: an entry is read only under its sources' key, so
  // a snapshot whose code differs builds what changed and writes it on its own side of the clone.
  { dir: path.join('game', 'world', 'baked', 'lib'), kind: 'noPictures' },
  // P2-727: the built FBX copies of the owner's MakeHuman bodies (tools/characters/crowd_build.mjs, gitignored); without
  // them test:godot in a snapshot fails on 'Resource file not found ... male.fbx' (P2-701 verifier)
  { dir: path.join('game', 'characters', 'mh_src'), kind: 'noPictures' },
];
const PICTURE = /\.(png|jpe?g|webp|svg|gif|mp4|webm)$/i;

/** True when git ignores rel in root (a gitignored entry: the snapshot's checkout of the commit has no copy). */
function ignored(root, rel) {
  return spawnSync('git', ['check-ignore', '-q', '--', rel], { cwd: root, stdio: 'ignore' }).status === 0;
}

function cloneFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_FICLONE);
}

function cloneNoPictures(src, dest, rel = '', out = { files: 0, bytes: 0 }) {
  let ents;
  try { ents = fs.readdirSync(path.join(src, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) cloneNoPictures(src, dest, r, out);
    else if (e.isFile() && !PICTURE.test(e.name)) {
      cloneFile(path.join(src, r), path.join(dest, r));
      out.files += 1; out.bytes += fs.statSync(path.join(src, r)).size;
    }
  }
  return out;
}

/**
 * Gives `dest` (a snapshot worktree) the gitignored test inputs of `source` (the main checkout), replacing what an earlier
 * snapshot left there. Returns [{path, status: 'cloned' | 'missing', files?, bytes?}], one per entry. Never runs on the
 * source itself.
 */
export function provideInputs(dest, source) {
  if (path.resolve(dest) === path.resolve(source)) throw new Error('provideInputs: the snapshot is the main checkout');
  const out = [];
  for (const inp of SNAPSHOT_INPUTS) {
    const from = path.join(source, inp.dir);
    if (!fs.existsSync(from)) { out.push({ path: inp.dir, status: 'missing' }); continue; }
    if (inp.kind === 'ignored') {
      for (const name of fs.readdirSync(from).sort()) {
        const rel = path.join(inp.dir, name);
        if (!ignored(source, rel)) continue;
        const to = path.join(dest, rel);
        fs.rmSync(to, { recursive: true, force: true });
        if (fs.statSync(path.join(source, rel)).isDirectory()) cloneDir(path.join(source, rel), to);
        else cloneFile(path.join(source, rel), to);
        out.push({ path: rel, status: 'cloned' });
      }
    } else {
      const to = path.join(dest, inp.dir);
      fs.rmSync(to, { recursive: true, force: true });
      out.push({ path: inp.dir, status: 'cloned', ...cloneNoPictures(from, to) });
    }
  }
  return out;
}
