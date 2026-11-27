#!/usr/bin/env node
// Verify snapshot (owner, 2026-10-09): check a finished task on a frozen commit while the next builder
// works in the main checkout. Puts the worktree .worktrees/verify at the given commit (default HEAD), shares the main
// node_modules, and prints its path. The verifier runs verify.mjs and shoot.mjs from that folder, so its reports and
// screenshots stay in .worktrees/verify/harness/reports and never touch the main checkout.
// The full tile set (game/world/tiles/) is copied from the main checkout when it carries the commit's game/world/tiles.hash.
// P2-315: the street dressing the builder regenerated there (dress.json, dress/) is cloned in too, after a consistency and bake hash check.
// P2-306: the gitignored test inputs (data/pilot*, data/ual, the other data/ folders, harness/reports/map without its
// pictures) are cloned from the main checkout too (snapinputs.mjs), so npm test in the snapshot runs the same tests as
// in the main checkout; the last line says whether the builder's quick run covers the snapshot (freshreport --tree).
// P2-512: the generated sets (game/world/test_tiles/, game/data/layers/) come from the shared store by their pins (genstore.mjs).
// Snapshot the builder's commit before any score, rule or merge commit lands on top of it.
// Usage: node harness/bin/snapshot.mjs [<commit>] [--name verify2]   (--name: a second snapshot folder for the lane 2 verifier)
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { ROOT, R } from './lib.mjs';
import { provideTiles } from './tileset.mjs';
import { provideInputs } from './snapinputs.mjs';
import { provideDress } from './snapdress.mjs';
import { ensure as ensureGenerated, storeDir } from './genstore.mjs';

const USAGE = 'Usage: node harness/bin/snapshot.mjs [<commit>] [--name <folder>]   (default HEAD into .worktrees/verify; --name verify2 for the lane 2 verifier)';
const sh = (c, cwd = ROOT) => execSync(c, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) { console.log(USAGE); process.exit(0); }
let name = 'verify';
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--name') {
    name = argv[++i];
    if (!name || name.startsWith('-') || !/^[\w.-]+$/.test(name)) { console.error(`snapshot: --name needs a folder name\n${USAGE}`); process.exit(2); }
  } else if (a.startsWith('-')) { console.error(`snapshot: unknown flag ${a}\n${USAGE}`); process.exit(2); }
  else pos.push(a);
}
if (pos.length > 1) { console.error(`snapshot: one commit at most (got ${pos.join(' ')})\n${USAGE}`); process.exit(2); }
let sha;
try { sha = sh(`git rev-parse --short ${pos[0] || 'HEAD'}`); } catch { console.error(`snapshot: no commit ${pos[0]}\n${USAGE}`); process.exit(2); }
const WT = R('.worktrees', name);
if (!fs.existsSync(path.join(WT, '.git'))) { sh('git worktree prune'); sh(`git worktree add --detach "${WT}" ${sha}`); }
else sh(`git checkout --detach --force ${sha}`, WT);
const nm = path.join(WT, 'node_modules');
if (!fs.existsSync(nm)) fs.symlinkSync(R('node_modules'), nm, 'dir');
// The baked tiles are gitignored: the worktree gets the full set from the main checkout when its bake hash is the one this
// commit expects (game/world/tiles.hash), else the snapshot stops with the rebake message (P1-018).
const tiles = provideTiles(WT, ROOT);
if (!tiles.ok) { console.log(`SNAPSHOT ${sha} at ${WT} STOPPED: ${tiles.reason}`); process.exit(1); }
if (tiles.status !== 'none') console.log(`tiles: ${tiles.status} (${tiles.reason})`);
// P2-512: the generated sets (test tile block, per-tile layers JSON) are gitignored; the commit's pins name them and the
// shared store gives them (the post-checkout hook did it already when the commit has the hooks; this covers the rest).
const gen = ensureGenerated(WT, { store: storeDir(ROOT) });
const genBad = gen.filter((r) => !['ok', 'none', 'restored'].includes(r.status));
if (genBad.length) { console.log(`SNAPSHOT ${sha} at ${WT} STOPPED: ${genBad.map((r) => `${r.set} ${r.status}: ${r.reason}`).join('; ')}`); process.exit(1); }
if (gen.some((r) => r.status !== 'none')) console.log(`generated sets: ${gen.map((r) => `${r.set} ${r.status}`).join(', ')}`);
// The street dressing (game/world/tiles/dress.json and dress/) is regenerated without a rebake, so the tile check above keeps
// an older copy: clone the main checkout's dress when it is consistent and made for these tiles (P2-315, snapdress.mjs).
const dress = provideDress(WT, ROOT);
console.log(`dress: ${dress.status} (${dress.reason})${dress.status === 'refused' ? '  <-- the snapshot may lack the builder\'s dressing' : ''}`);
// The gitignored test inputs (P2-306): without them the snapshot's npm test skipped or failed tests the builder's passed.
const t0 = Date.now();
const inputs = provideInputs(WT, ROOT);
const mb = (b) => `${Math.round(b / 1048576)} MB`;
console.log(`test inputs: ${inputs.map((i) => (i.status === 'missing' ? `${i.path} missing` : i.files !== undefined ? `${i.path} (${i.files} files, ${mb(i.bytes)})` : i.path)).join(', ')} cloned in ${Date.now() - t0} ms`);
// A fresh worktree has no game/.godot import cache: without it the first lookproof run fails on every texture
// ("Unable to open res://.godot/imported/..."). Run the headless import there now (P0-036).
let imp = 'ok';
try { execSync('node harness/bin/godot.mjs check', { cwd: WT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
catch (e) { imp = 'FAILED'; process.stdout.write(String(e.stdout || '') + String(e.stderr || '')); }
// Does the builder's quick run in the main checkout cover this tree (lib.mjs treeHash; score and state files left out)?
const fresh = spawnSync(process.execPath, [path.join(WT, 'harness', 'bin', 'freshreport.mjs'), '--tree', ROOT], { cwd: WT, encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: WT } });
const freshLine = String(fresh.stdout || '').split('\n').find((l) => /^(FRESH|STALE)/.test(l));
if (freshLine) console.log(`builder's quick run: ${freshLine}`);
console.log(`SNAPSHOT ${sha} at ${WT} (godot import ${imp})`);
if (imp !== 'ok') process.exitCode = 1;
