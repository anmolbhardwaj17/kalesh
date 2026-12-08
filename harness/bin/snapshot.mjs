#!/usr/bin/env node
// Verify snapshot (owner, 2026-10-09): check a finished task on a frozen commit while the next builder
// works in the main checkout. Puts the worktree .worktrees/verify at the given commit (default HEAD), shares the main
// node_modules, and prints its path. The verifier runs verify.mjs and shoot.mjs from that folder, so its reports and
// screenshots stay in .worktrees/verify/harness/reports and never touch the main checkout.
// The full tile set (game/world/tiles/) is copied from the main checkout when it carries the commit's game/world/tiles.hash;
// P2-553: the frame set (tiles_frame.hash), the composite city (tiles_city/) and the far meshes (lod/) the same way.
// P2-315: the street dressing the builder regenerated there (dress.json, dress/) is cloned in too, after a consistency and bake hash check.
// P2-306: the gitignored test inputs (data/pilot*, data/ual, the other data/ folders, harness/reports/map without its
// pictures) are cloned from the main checkout too (snapinputs.mjs), so npm test in the snapshot runs the same tests as
// in the main checkout; the last line says whether the builder's quick run covers the snapshot (freshreport --tree).
// P2-1029: after the import the boot stores are warmed (warmstores.mjs: the offline libraries step, then one boot off screen
// at each warm place until the wear marks have settled, heavy lock), so the first quick run of a fresh snapshot after a
// world code change does not pay the stores' rebuild and the cold cloned files in its load times; --no-warm skips it.
// Snapshot the builder's commit before any score, rule or merge commit lands on top of it.
// Usage: node harness/bin/snapshot.mjs [<commit>] [--name verify2] [--no-warm]   (--name: a second snapshot folder for the lane 2 verifier)
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { ROOT, R } from './lib.mjs';
import { provideTiles, provideComposite, provideLod, provideVeg, vegLine, provideMasses, massesLine, SETS } from './tileset.mjs';
import { provideInputs } from './snapinputs.mjs';
import { provideDress } from './snapdress.mjs';

const USAGE = 'Usage: node harness/bin/snapshot.mjs [<commit>] [--name <folder>] [--no-warm]   (default HEAD into .worktrees/verify; --name verify2 for the lane 2 verifier; --no-warm: no boot stores warm-up, P2-1029)';
const sh = (c, cwd = ROOT) => execSync(c, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const argv = process.argv.slice(2);
if (argv.includes('--help') || argv.includes('-h')) { console.log(USAGE); process.exit(0); }
let name = 'verify';
let warm = true;
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--name') {
    name = argv[++i];
    if (!name || name.startsWith('-') || !/^[\w.-]+$/.test(name)) { console.error(`snapshot: --name needs a folder name\n${USAGE}`); process.exit(2); }
  } else if (a === '--no-warm') warm = false;
  else if (a.startsWith('-')) { console.error(`snapshot: unknown flag ${a}\n${USAGE}`); process.exit(2); }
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
// P2-553: the city streams the composite (pilot, rim and frame tiles, city_index.gd): the frame set (tiles_frame.hash), the
// composite made from the two bakes (tiles_city/) and the far meshes (<set>/lod/) come along. Without the composite the
// city streams the pilot alone, so a missing one is printed, never a stop.
const frameSet = provideTiles(WT, ROOT, SETS.frame);
if (frameSet.status !== 'none') console.log(`frame tiles: ${frameSet.status} (${frameSet.reason})${frameSet.ok ? '' : '  <-- the city streams the pilot alone'}`);
// P2-645: the frame planting (tiles_frame/veg/, `npm run vegetation:frame`) when it is of the frame bake the snapshot carries; else a warning.
const vl = vegLine(provideVeg(WT, ROOT));
if (vl) console.log(vl);
// P2-1009: the frame masses (tiles_frame/masses/, the grey building blockout) the same way; a kept frame set has none of a rerun
const ml = massesLine(provideMasses(WT, ROOT));
if (ml) console.log(ml);
const comp = frameSet.ok ? provideComposite(WT, ROOT) : { status: 'none', reason: 'no frame set' };
console.log(`composite city: ${comp.status} (${comp.reason})`);
for (const set of [SETS.pilot, SETS.frame]) {
  const l = provideLod(WT, ROOT, set);
  if (l.status !== 'none') console.log(`far meshes (${set.name}): ${l.status} (${l.reason})`);
}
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
// P2-1029: warm the boot stores the game writes itself (wear plans keyed on the world code, libraries, room images) and the
// cloned files, once, before any check boots the snapshot; a failed warm-up is printed, never a stop.
if (warm && imp === 'ok') {
  try { console.log((await (await import('./warmstores.mjs')).warmStores(WT)).line); }
  catch (e) { console.log(`WARM FAILED: ${String(e.message || e).split('\n')[0]}`); }
}
// Does the builder's quick run in the main checkout cover this tree (lib.mjs treeHash; score and state files left out)?
const fresh = spawnSync(process.execPath, [path.join(WT, 'harness', 'bin', 'freshreport.mjs'), '--tree', ROOT], { cwd: WT, encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: WT } });
const freshLine = String(fresh.stdout || '').split('\n').find((l) => /^(FRESH|STALE)/.test(l));
if (freshLine) console.log(`builder's quick run: ${freshLine}`);
console.log(`SNAPSHOT ${sha} at ${WT} (godot import ${imp})`);
if (imp !== 'ok') process.exitCode = 1;
