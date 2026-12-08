#!/usr/bin/env node
// Stable game copy to play (P4-073, reworked for Godot in P0-027). Builders edit game/ all the time, so a copy of the
// project exported from a commit is what Anmol plays: it changes only when this script runs (after a verified commit, or
// the dashboard's "Refresh" button). A copy is `git archive <sha> game public` unpacked into harness/reports/play/<sha>/ (P2-317: public/ holds the delivered models) and
// imported once by the pinned Godot (headless), then npm run play opens it in a window. The gitignored full tile set is
// cloned in from the main checkout when its bake hash is the one the commit's game/world/tiles.hash names (tileset.mjs),
// else the copy stops with "rebake: npm run bake -- pilot".
//   npm run play                                  play the current copy (builds the newest verified commit if there is none)
//   node harness/bin/playcopy.mjs                 build HEAD into a new copy and make it current
//   node harness/bin/playcopy.mjs <commit>        build that commit
//   node harness/bin/playcopy.mjs --verified      build the newest commit with no unverified task commit at or before it
//   node harness/bin/playcopy.mjs --play [engine args]   launch the pinned Godot on the current copy (npm run play); any
//                                                 further args go to the engine (for example --quit-after 120)
//   node harness/bin/playcopy.mjs --status        print the current copy
//   npm run play -- --lead=danny --vehicle=auto   pick the lead (bittu, meera, danny) and the start vehicle (car, auto,
//                                                 scooter, patrol_car); --spawn=<pin> the start (P2-289, PLAY_CHOICES)
//   npm run play -- --vehicle=suv_mule            the platform test SUV (P2-420, a box mule body on the real chassis) in
//                                                 the city; with --scene=course on the test course (docs/DRIVE_THE_MULE.md)
//   npm run play -- --grey                        the grey drivable test (P2-206): the copy's frame tile set
//                                                 (game/world/tiles_frame/, cloned like the pilot set when its bake hash is
//                                                 the one the commit's tiles_frame.hash names), the game started with --grey
//                                                 and no India Gate pin, so it opens at Rafiq's stand in the auto
//   node harness/bin/playcopy.mjs --check-grey [--shot <png>]   boots the current copy with --grey off screen (debug on)
//                                                 and prints the start, the vehicle, the tiles and any error line
//   node harness/bin/playcopy.mjs --check-city [--dir <checkout>] [--shot <png>]   P2-553: boots the current copy (or a
//                                                 snapshot checkout) in the default city off screen: the composite with
//                                                 every tile of tiles_city/index.json in the index and 0 error lines;
//                                                 --at x,z (P2-1009) shoots from 70 m over a frame place and prints the masses
// P2-553: a copy also gets the composite city (game/world/tiles_city/, made from the two sets the commit names) and the
// far meshes (<set>/lod/) from the tile source, and the baked store (game/world/baked/lib/, so the first run builds nothing in
// script); without the composite the copy's city streams the pilot alone.
// P2-1029: a new copy's boot stores are warmed once off screen (warmstores.mjs, heavy lock); --no-warm skips it.
// Options: --force (rebuild a commit that already has a copy), --keep N (copies kept, default 3), --stale-frame (a complete
// frame set whose bake hash the commit does not name yet is cloned anyway and marked STALE, for a play before the next
// merge; never for verification), --tiles-from <checkout> (take the tile sets from that checkout, P2-484). KALESH_PLAY_PARK=1 keeps the --play window off screen (harness proofs only).
// Writes harness/reports/play/current.json. Older copies stay (newest N). The browser build (vite, dist/) is retired:
// harness/bin/browser.mjs stays for a later web demo.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, R, PATHS, readJSON } from './lib.mjs';
import { resolveGodot, errorLines, stripAnsi, windowArgs, windowEnv, startWindowHider, startFocusGuard } from './godot.mjs';
import { provideTiles, provideComposite, provideLod, provideBaked, provideVeg, vegLine, provideMasses, massesLine, checkSet, expectedTiles, haveTiles, SETS } from './tileset.mjs';
import { zoneCounts } from './zones.mjs';

export const COPY_ROOT = R('harness', 'reports', 'play');
export const CURRENT = path.join(COPY_ROOT, 'current.json');
const LOCK = path.join(COPY_ROOT, '.lock');
const SETTLED = new Set(['done', 'skipped', 'blocked', 'partial']); // partial (P2-129): merged below the bar, its verifier passed it as mergeable

/**
 * P2-138: the zone states the copy was built with (harness/data/zones.json at that commit): { final, total, finalIds }, or
 * null when the commit has no zone file. The play copy says which places are final and which are still blockout.
 */
export function copyZones(sha, root = ROOT) {
  try {
    const text = execFileSync('git', ['show', `${sha}:harness/data/zones.json`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 << 20 });
    const c = zoneCounts(JSON.parse(text));
    return { final: c.final, total: c.total, finalIds: c.finalIds };
  } catch { return null; }
}

/** Task ids named in a commit subject: `[P4-073][P4-051] ...`. */
export function taskIds(subject) {
  return [...String(subject || '').matchAll(/\[([A-Z0-9]+-[A-Z0-9-]+)\]/g)].map((m) => m[1]);
}

/**
 * The newest commit a verifier has passed, plus the untagged commits after it (state, content and art commits) up to the
 * next task commit still being verified. `commits` is newest first ({sha, subject}); `status(id)` gives a task's status.
 * A task commit counts as verified when all its ids are done, skipped or blocked: its snapshot passed, and that tree also
 * held every older commit. Null when no task commit in the list is verified.
 */
export function pickVerified(commits, status) {
  const pending = (c) => { const ids = taskIds(c.subject); return ids.length > 0 && ids.some((id) => !SETTLED.has(status(id))); };
  const k = commits.findIndex((c) => taskIds(c.subject).length > 0 && !pending(c));
  if (k < 0) return null;
  for (let i = k - 1; i >= 0; i--) if (pending(commits[i])) return commits[i + 1];
  return commits[0];
}

/** The current copy and the older kept ones, newest first: [{sha, dir, project, builtAt, subject}]. A copy needs its game/project.godot. */
export function readCopies(root = COPY_ROOT) {
  const cur = readJSON(path.join(root, 'current.json'), null);
  if (!cur || !Array.isArray(cur.copies)) return [];
  return cur.copies.filter((c) => c && c.sha && fs.existsSync(path.join(root, c.sha, 'game', 'project.godot')))
    .map((c) => ({ ...c, dir: path.join(root, c.sha), project: path.join(root, c.sha, 'game') }));
}

/** The command that plays the current copy, for the dashboard and docs. */
export const PLAY_COMMAND = 'npm run play';
/** The command that plays the grey drivable test on the current copy (P2-206). */
export const GREY_COMMAND = 'npm run play -- --grey';
/** Game (user) args that may be given before `--` on the play command line: they go after it. */
/** The owner's Play button start (owner 2026-11-20: "it should open car, and meera in game"): Meera in a car on
 * Netaji Subhash Marg by the golden street. --lead is read by the game from P2-289 on; before that the game ignores it. */
export const PLAY_START = { spawn: 'chandni_bollards_nsm', lead: 'meera', vehicle: 'sedan_sultan' };
/** Play choices the owner can copy (P2-289): the lead (--lead=bittu|meera|danny), the start pin (--spawn=<pin>, game/data/
 * spawn_pins.json) and the vehicle (--vehicle=car|auto|scooter|patrol_car or a platform car id such as suv_mule, else the
 * pin's). Shown on the dashboard. */
export const PLAY_CHOICES = [
  { label: 'Meera in the Maroota Sultan (the Mercedes 560 SEL) on Netaji Subhash Marg (the Play button)', command: 'npm run play' },
  { label: 'Meera in the Maroota Balloono (the Baleno) at the same start', command: 'npm run play -- --vehicle=hatch_balloono' },
  { label: 'Meera in the full-detail Scorpio N (raw import) at the same start', command: 'npm run play -- --vehicle=suv_n_raw' },
  { label: 'The platform test SUV (suv_mule) in the city', command: 'npm run play -- --vehicle=suv_mule' },
  { label: 'The full-detail Scorpio N on the test course', command: 'npm run play -- --scene=course --vehicle=suv_n_raw' },
  // P2-455: the game's own Bichhoo (the imported body cut for play), reachable from the dashboard by id
  // (POST /api/play?choice=bichhoo); no button of its own beside Play (owner 2026-11-25: one Play button)
  { id: 'bichhoo', args: ['--vehicle=suv_bichhoo'], label: 'Meera in the Mahabali Bichhoo (the game car from the imported Scorpio N) at the same start', command: 'npm run play -- --vehicle=suv_bichhoo' },
  { label: 'Bittu in his auto at the Janpath stand', command: 'npm run play -- --lead=bittu --spawn=cp_auto_stand' },
  { label: 'Danny on a scooter at the same start as Meera', command: 'npm run play -- --lead=danny --vehicle=scooter' },
];

/** The play args of a dashboard play button (P2-420): the `args` of the PLAY_CHOICES row with that id, or null for an
 * unknown id (the dashboard passes nothing else, so a request can never put its own args on the command line). */
export function choiceArgs(id, choices = PLAY_CHOICES) {
  const c = choices.find((x) => x.id && x.id === id && Array.isArray(x.args));
  return c ? [...c.args] : null;
}
const GAME_FLAGS = new Set(['--grey', '--debug', '--verify', '--lockstep', '--mute']);
const GAME_KEYS = ['--lead=', '--vehicle=', '--spawn=', '--tiles=', '--style=', '--quality=', '--light=', '--time=', '--scene=', '--fps=', '--debug-port='];

/**
 * The Godot command line of a play run from the args given after `npm run play --`: engine args (for example
 * --quit-after 600, --resolution) stay before `--`, game args (--grey, --spawn=<pin> and the rest of game_args.gd, or
 * anything after a `--`) go after it. Without --grey and without --spawn the owner's start is India Gate (owner
 * 2026-11-15); the grey test keeps the game's own start, Rafiq's stand in the auto (spawn_pins.json default).
 * Pure: {engine, game, grey}.
 */
export function playArgs(extra, defaultSpawn = PLAY_START.spawn, defaultLead = PLAY_START.lead, defaultVehicle = PLAY_START.vehicle) {
  const engine = [], game = [];
  const sep = extra.indexOf('--');
  const before = sep < 0 ? extra : extra.slice(0, sep);
  if (sep >= 0) game.push(...extra.slice(sep + 1));
  for (const a of before) (GAME_FLAGS.has(a) || GAME_KEYS.some((k) => a.startsWith(k)) ? game : engine).push(a);
  const grey = game.includes('--grey');
  const plain = !game.some((a) => /^--(lead|spawn|vehicle|scene)=/.test(a));
  if (!grey && !game.some((a) => a.startsWith('--spawn='))) game.push(`--spawn=${defaultSpawn}`);
  if (!grey && defaultLead && !game.some((a) => a.startsWith('--lead='))) game.push(`--lead=${defaultLead}`);
  // owner 2026-11-28 ("can u make mercedes 560 sel as a main car in play latest build"): the plain Play button opens the game in the Maroota Sultan (sedan_sultan); before that the Baleno (hatch_balloono, owner 2026-11-27), still a choice;
  // owner 2026-11-26 had it in the full-detail Scorpio N (suv_n_raw), still a choice; a run that
  // names a lead, start, vehicle or scene keeps its own vehicle
  if (!grey && plain && defaultVehicle) game.push(`--vehicle=${defaultVehicle}`);
  return { engine, game, grey };
}

/** The frame tile set of a copy for the grey test: {ok, status, reason, bakeHash, expected}. */
export function frameState(copyDir) {
  const want = expectedTiles(copyDir, SETS.frame);
  if (!want) return { ok: false, status: 'none', reason: `this commit has no ${SETS.frame.hash}: it predates the grey test` };
  const c = checkSet(copyDir, want, SETS.frame);
  const have = haveTiles(copyDir, SETS.frame);
  if (c.ok) return { ok: true, status: 'kept', bakeHash: have.bakeHash, expected: want.bakeHash, reason: c.reason };
  if (c.hashOnly) return { ok: false, status: 'stale', bakeHash: have?.bakeHash ?? null, expected: want.bakeHash, reason: c.reason };
  return { ok: false, status: 'missing', bakeHash: have?.bakeHash ?? null, expected: want.bakeHash, reason: c.reason };
}

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

function gitLog(n) {
  const out = execFileSync('git', ['log', `-${n}`, '--format=%h%x09%s'], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').filter(Boolean).map((l) => { const [sha, ...s] = l.split('\t'); return { sha, subject: s.join('\t') }; });
}

/** Unpacks the game/ folder of a commit into dest and imports it once (headless), so a window run starts at once. */
async function buildCopy(sha, dest, { staleFrame = false, tilesFrom = ROOT } = {}) {
  const tar = path.join(COPY_ROOT, `.tmp-${sha}-${process.pid}.tar`);
  const tmp = path.join(COPY_ROOT, `.tmp-${sha}-${process.pid}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  try {
    // P2-317: public/ (delivered vehicle models, textures, manifest) sits next to game/; without it the copy draws box stand-ins
    execFileSync('git', ['archive', '--format=tar', '-o', tar, sha, 'game', 'public'], { cwd: ROOT });
    execFileSync('tar', ['-xf', tar, '-C', tmp]);
    if (!fs.existsSync(path.join(tmp, 'game', 'project.godot'))) throw new Error(`commit ${sha} has no game/project.godot`);
    // the baked tiles are gitignored: the copy gets the full set from the main checkout when it is the one the commit expects (P1-018)
    const tiles = provideTiles(tmp, tilesFrom);
    if (!tiles.ok) throw new Error(tiles.reason);
    if (tiles.status !== 'none') console.log(`tiles: ${tiles.status} (${tiles.reason})`);
    // P2-206: the grey test's frame set, cloned the same way. A copy without it still plays the city; --grey refuses.
    const frame = provideTiles(tmp, tilesFrom, SETS.frame, { allowStale: staleFrame });
    if (frame.status !== 'none') console.log(`frame tiles: ${frame.status} (${frame.reason})`);
    // P2-553: the composite city the game streams by default (tiles_city/, made from the two sets) and the far meshes
    provideExtras(tmp, tilesFrom, frame);
    const g = await resolveGodot({ allowDownload: true });
    const r = spawnSync(g.path, ['--headless', '--path', path.join(tmp, 'game'), '--import'], { encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
    const out = stripAnsi(`${r.stdout || ''}${r.stderr || ''}`);
    const errs = errorLines(out);
    if (r.status !== 0 || errs.length) {
      console.log(errs.slice(0, 12).join('\n') || out.split('\n').slice(-12).join('\n'));
      throw new Error(`the Godot import of ${sha} failed`);
    }
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(tmp, dest);
  } finally {
    fs.rmSync(tar, { force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** P2-553: the composite city (only on a usable frame set) and the far meshes of each set, printed; never a stop. */
export function provideExtras(dest, from, frame) {
  const comp = frame.ok && frame.status !== 'stale' ? provideComposite(dest, from) : { status: 'none', reason: 'no frame set of the commit\'s bake' };
  console.log(`composite city: ${comp.status} (${comp.reason})${comp.status === 'mismatch' ? '  <-- the city streams the pilot alone' : ''}`);
  for (const set of [SETS.pilot, SETS.frame]) {
    const l = provideLod(dest, from, set);
    if (l.status !== 'none') console.log(`far meshes (${set.name}): ${l.status} (${l.reason})`);
  }
  // P2-645: the frame planting (tiles_frame/veg/) when it is of the frame bake the copy carries, else a warning naming npm run vegetation:frame
  const vl = vegLine(provideVeg(dest, from));
  if (vl) console.log(vl);
  // P2-1009: the frame masses (tiles_frame/masses/, the grey blockout) the same way, so a rerun of the masses pass reaches the copy
  const ml = massesLine(provideMasses(dest, from));
  if (ml) console.log(ml);
  const b = provideBaked(dest, from);
  if (b.status !== 'none') console.log(`baked store: ${b.status} (${b.libs} libraries)`);
  return comp;
}

/** Opens the pinned Godot on the current copy; resolves with its exit code. */
async function play(copy, extra = []) {
  const g = await resolveGodot({ allowDownload: true });
  // The owner's play session starts at India Gate (owner 2026-11-15) unless a --spawn=<pin> is given; the grey test
  // starts at Rafiq's stand (playArgs).
  const { engine, game, grey } = playArgs(extra, process.env.KALESH_PLAY_SPAWN || PLAY_START.spawn);
  if (grey) {
    const f = frameState(copy.dir);
    if (!f.ok && !(f.status === 'stale' && copyFrame(copy.sha)?.status === 'stale')) {
      console.log(`PLAY GREY refused: the copy ${copy.sha} has no usable frame tiles: ${f.reason}`);
      return 1;
    }
    console.log(`PLAY GREY ${copy.sha}: frame tiles ${f.ok ? 'ok' : `STALE: bake ${f.bakeHash}, the commit names ${f.expected} (built with --stale-frame)`}`);
  }
  console.log(`PLAY ${copy.sha} (${copy.subject}) with Godot ${g.cfg.version}: ${[...engine, '--', ...game].join(' ')}`);
  const park = process.env.KALESH_PLAY_PARK === '1';
  const args = ['--path', copy.project, ...engine, ...(park ? windowArgs(process.env, engine) : []), '--', ...game];
  const proc = spawn(g.path, args, { stdio: 'inherit', env: park ? windowEnv() : process.env });
  if (park) { startWindowHider(proc); startFocusGuard(proc); }
  return new Promise((resolve) => proc.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0))));
}

/** What current.json records of a copy's frame set: status ok, stale (played with --stale-frame), mismatch, missing or none. */
export function frameRecord(fr, staleFrame = false) {
  let status = fr.ok ? (fr.status === 'stale' ? 'stale' : 'ok') : fr.status;
  if (!fr.ok && fr.status === 'stale') status = staleFrame ? 'stale' : 'mismatch';
  return { status, bakeHash: fr.bakeHash ?? null, expected: fr.expected ?? null };
}

/** Gives an existing copy the frame tiles when it lacks them (a copy made before P2-206, or after a frame bake). */
function ensureFrame(copy, staleFrame) {
  const f = frameState(copy.dir);
  if (f.ok) return f;
  const r = provideTiles(copy.dir, ROOT, SETS.frame, { allowStale: staleFrame });
  if (r.ok) { markFrame(copy.sha, frameRecord(r, staleFrame)); console.log(`frame tiles: ${r.status} (${r.reason})`); return r; }
  // the copy keeps the stale set it was built with (--stale-frame) until a bake the commit names is there
  if (f.status === 'stale' && copyFrame(copy.sha)?.status === 'stale') return { ...f, ok: true };
  console.log(`frame tiles: ${r.status} (${r.reason})`);
  return r;
}

/** The frame record current.json keeps for a copy, or null. */
function copyFrame(sha) { return (readJSON(CURRENT, {}).copies || []).find((c) => c.sha === sha)?.frame || null; }

/** Records the frame tile state of a copy in current.json. */
function markFrame(sha, frame) {
  const cur = readJSON(CURRENT, null);
  if (!cur || !Array.isArray(cur.copies)) return;
  for (const c of cur.copies) if (c.sha === sha) c.frame = frame;
  if (cur.sha === sha) cur.frame = frame;
  const tmpJson = `${CURRENT}.tmp`;
  fs.writeFileSync(tmpJson, JSON.stringify(cur, null, 1) + '\n');
  fs.renameSync(tmpJson, CURRENT);
}

/** The composite city's tile count of a copy (its tiles_city/index.json), or null when it has none. */
export function compositeTiles(copyDir) {
  try { return JSON.parse(fs.readFileSync(path.join(copyDir, 'game', 'world', 'tiles_city', 'index.json'), 'utf8')).tiles.length; } catch { return null; }
}

/** The verdict of a city boot (P2-553): booted on the composite with every tile in the index and no error line. Pure. */
export function cityBootOk(hello, want) {
  const why = [];
  if (!hello.booted) why.push('the city did not boot');
  if (!hello.city) why.push('no composite (state().world.city is null: the pilot streamed alone)');
  if (want == null) why.push('the copy has no composite city (tiles_city/index.json)');
  else if (hello.indexTiles !== want) why.push(`${hello.indexTiles} tiles in the index, the composite lists ${want}`);
  if (hello.errors) why.push(`${hello.errors} tile errors`);
  if (hello.engineErrors) why.push(`${hello.engineErrors} engine or script error lines`);
  return { ok: why.length === 0, why };
}

/** Boots a copy (or a snapshot checkout) in the default city off screen and checks the composite (P2-553; heavy lock). */
async function checkCity(copy, { shot = null, at = null, quitAfter = 6000 } = {}) {
  const want = compositeTiles(copy.dir);
  const release = await (await import('./heavylock.mjs')).acquire('playcopy --check-city');
  const { launchGame } = await import('./godotclient.mjs');
  const run = await launchGame({ projectDir: copy.project, extra: [], quitAfter, connectTimeoutMs: 120000 });
  let code = 1;
  try {
    const t0 = Date.now();
    let st = null;
    while (Date.now() - t0 < 240000) {
      st = await run.client.call('state');
      if (st?.world?.booted) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    const w = st?.world || {};
    const hello = { copy: copy.sha, folder: w.folder, booted: !!w.booted, ready: !!w.ready, tiles: w.tiles, indexTiles: w.indexTiles, composite: want,
      city: w.city ? { sets: w.city.sets, live: w.city.live, compositeHash: w.city.compositeHash, bridges: w.city.bridges } : null, errors: (w.errors || []).length, loadMs: w.loadMs, player: st?.player?.pos };
    // P2-1009: --at x,z stages the shot from the air over a frame place (teleport, then the camera 70 m up and 150 m south
    // looking north), and the line carries the frame masses the copy streams there
    if (at) {
      hello.teleport = await run.client.call('teleport', [at[0], 0, at[1]]);
      const y = Number((await run.client.call('state'))?.player?.pos?.[1]) || 0;
      await run.client.call('hud', false);
      await run.client.call('setCamera', { pos: [at[0], y + 70, at[1] + 150], target: [at[0], y, at[1] - 120] });
      await run.client.call('frames', 90);
    }
    hello.masses = (await run.client.call('state'))?.world?.city?.masses ?? null;
    if (shot) { await new Promise((r) => setTimeout(r, 1500)); const s = await run.client.call('shot', path.resolve(shot)); hello.shot = s?.path || null; }
    await run.client.call('quit').catch(() => null);
    await Promise.race([run.exited, new Promise((r) => setTimeout(r, 15000))]);
    const errs = errorLines(run.log.join('\n'));
    hello.engineErrors = errs.length;
    const v = cityBootOk(hello, want);
    console.log(`CHECK CITY ${v.ok ? 'OK' : 'FAIL'} ${JSON.stringify(hello)}${v.ok ? '' : `\n  ${v.why.join('; ')}`}`);
    if (errs.length) console.log(errs.slice(0, 12).join('\n'));
    const tilesLine = run.log.find((l) => l.startsWith('tiles: '));
    if (tilesLine) console.log(tilesLine);
    code = v.ok ? 0 : 1;
  } finally {
    try { run.client?.close(); } catch { /* closed */ }
    try { run.proc.kill(); } catch { /* gone */ }
    release();
  }
  return code;
}

/** Boots the current copy with --grey off screen and reports the start (P2-206 proof; takes the heavy lock). */
async function checkGrey(copy, { shot = null, quitAfter = 6000 } = {}) {
  const f = frameState(copy.dir);
  if (!f.ok && !(f.status === 'stale' && copyFrame(copy.sha)?.status === 'stale')) { console.log(`CHECK GREY FAIL: ${f.reason}`); return 1; }
  const release = await (await import('./heavylock.mjs')).acquire('playcopy --check-grey');
  const { launchGame } = await import('./godotclient.mjs');
  const run = await launchGame({ projectDir: copy.project, extra: ['--grey'], quitAfter, connectTimeoutMs: 120000 });
  let code = 1;
  try {
    const t0 = Date.now();
    let st = null;
    while (Date.now() - t0 < 240000) {
      st = await run.client.call('state');
      if (st?.world?.booted) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    const w = st?.world || {};
    const v = await run.client.call('vehicle', 'info').catch(() => null);
    const hello = { copy: copy.sha, frame: f.ok ? 'ok' : 'STALE', folder: w.folder, bakeHash: w.bakeHash, booted: !!w.booted, ready: !!w.ready, tiles: w.tiles, indexTiles: w.indexTiles,
      errors: (w.errors || []).length, loadMs: w.loadMs, spawn: w.spawn, vehicle: v?.tune?.id ?? null, player: st?.player?.pos, style: st?.style, grey: !!st?.grey };
    if (shot) { await run.client.call('hud', true).catch(() => null); await new Promise((r) => setTimeout(r, 1500)); const s = await run.client.call('shot', path.resolve(shot)); hello.shot = s?.path || null; }
    await run.client.call('quit').catch(() => null);
    await Promise.race([run.exited, new Promise((r) => setTimeout(r, 15000))]);
    const errs = errorLines(run.log.join('\n'));
    hello.engineErrors = errs.length;
    console.log(`CHECK GREY ${JSON.stringify(hello)}`);
    if (errs.length) console.log(errs.slice(0, 12).join('\n'));
    const tilesLine = run.log.find((l) => l.startsWith('tiles: '));
    if (tilesLine) console.log(tilesLine);
    code = hello.booted && hello.spawn?.pin && hello.vehicle === 'auto' && !errs.length && !hello.errors ? 0 : 1;
  } finally {
    try { run.client?.close(); } catch { /* closed */ }
    try { run.proc.kill(); } catch { /* gone */ }
    release();
  }
  return code;
}

// P2-645: printed by --help and by a flag nobody knows (exit 2); the full list is the header of this file.
export const USAGE = [
  'Usage: node harness/bin/playcopy.mjs [<commit> | --verified] [--force] [--keep N] [--stale-frame] [--tiles-from <checkout>] [--grey] [--no-warm]',
  '       node harness/bin/playcopy.mjs --play [engine args] | --status | --check-grey [--shot <png>] | --check-city [--dir <checkout>] [--shot <png>] [--at x,z] | --help',
  '  builds a play copy of a commit (default HEAD; --verified: the newest verified one) with its tile sets, the frame planting',
  '  (tiles_frame/veg/, printed as "frame planting: copied (<n> tiles)", or a warning naming npm run vegetation:frame), the frame masses',
  '  (tiles_frame/masses/, "frame masses: copied (<n> tiles)", P2-1009), the composite city and the baked store.',
].join('\n');

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) { console.log(USAGE); return; }
  const flag = (f) => { const i = argv.indexOf(f); if (i >= 0) { argv.splice(i, 1); return true; } return false; };
  const opt = (f, d) => { const i = argv.indexOf(f); if (i >= 0) { const v = argv[i + 1]; argv.splice(i, 2); return v; } return d; };
  if (flag('--status')) {
    const c = readCopies();
    console.log(c.length ? c.map((x, i) => `${i ? 'older  ' : 'CURRENT'} ${x.sha} ${x.builtAt} ${x.subject}${x.zones ? ` (zones: ${x.zones.final} of ${x.zones.total} final)` : ''}`).join('\n') : `No play copy yet: run "node harness/bin/playcopy.mjs --verified", or ${PLAY_COMMAND} builds one.`);
    return;
  }
  if (flag('--check-city')) {
    // P2-553: boots a copy (the current play copy, or --dir <checkout>: a snapshot worktree) in the default city
    const shot = opt('--shot', null);
    const dir = opt('--dir', null);
    const c = dir ? { sha: path.basename(path.resolve(dir)), dir: path.resolve(dir), project: path.join(path.resolve(dir), 'game') } : readCopies()[0];
    if (!c) { console.log('CHECK CITY FAIL: no play copy yet'); process.exit(1); }
    const atRaw = opt('--at', null);
    const at = atRaw ? atRaw.split(',').map(Number) : null;
    if (at && (at.length !== 2 || !at.every(Number.isFinite))) { console.error('--at wants x,z in world metres'); process.exit(2); }
    process.exit(await checkCity(c, { shot, at }));
  }
  if (flag('--check-grey')) {
    const shot = opt('--shot', null);
    const c = readCopies()[0];
    if (!c) { console.log('CHECK GREY FAIL: no play copy yet'); process.exit(1); }
    process.exit(await checkGrey(c, { shot }));
  }
  const wantPlay = flag('--play');
  const force = flag('--force');
  const staleFrame = flag('--stale-frame');
  const noWarm = flag('--no-warm');
  // P2-484: take the tile sets from another checkout (a worktree whose bake matches the commit) when the main checkout
  // holds a task's bake
  const tilesFromOpt = opt('--tiles-from', null);
  const tilesFrom = tilesFromOpt ? path.resolve(tilesFromOpt) : ROOT;
  const keep = Math.max(2, Number(opt('--keep', 3)) || 3);
  const extra = wantPlay ? argv.splice(0) : [];
  const wantGrey = wantPlay ? playArgs(extra).grey : flag('--grey');
  const rest = argv.filter((a) => a !== '--verified');
  const badArg = rest.find((a) => a.startsWith('-')) || (rest.length > 1 ? rest[1] : null);
  if (badArg) { console.error(`playcopy: unknown flag or extra argument ${badArg}\n${USAGE}`); process.exit(2); }
  if (wantPlay && readCopies()[0]) {
    const c = readCopies()[0];
    if (wantGrey) ensureFrame(c, staleFrame);
    process.exit(await play(c, extra));
  }
  let target;
  if (flag('--verified') || wantPlay) {
    const tasks = readJSON(PATHS.backlog, { tasks: [] }).tasks || [];
    const byId = new Map(tasks.map((t) => [t.id, t.status]));
    const pick = pickVerified(gitLog(60), (id) => byId.get(id) || 'done');
    if (!pick) { console.log('PLAYCOPY no verified commit in the last 60'); process.exit(1); }
    target = pick.sha;
  } else target = argv[0] || 'HEAD';
  const sha = execFileSync('git', ['rev-parse', '--short', target], { cwd: ROOT, encoding: 'utf8' }).trim();
  const subject = execFileSync('git', ['log', '-1', '--format=%s', sha], { cwd: ROOT, encoding: 'utf8' }).trim();
  fs.mkdirSync(COPY_ROOT, { recursive: true });
  const copies = readCopies();
  if (!force && copies[0]?.sha === sha) {
    console.log(`PLAYCOPY ${sha} is already current`);
    if (wantGrey) { const r = ensureFrame(copies[0], staleFrame); console.log(`frame tiles of ${sha}: ${r.ok ? r.status : 'NOT USABLE'} (${r.reason})`); }
    provideExtras(copies[0].dir, tilesFrom, frameState(copies[0].dir));
    return;
  }

  if (fs.existsSync(LOCK)) {
    const pid = Number(fs.readFileSync(LOCK, 'utf8'));
    if (alive(pid)) { console.log(`PLAYCOPY busy: pid ${pid} is building a copy`); process.exit(2); }
  }
  fs.writeFileSync(LOCK, String(process.pid));
  try {
    const t0 = Date.now();
    const dest = path.join(COPY_ROOT, sha);
    const have = !force && fs.existsSync(path.join(dest, 'game', 'project.godot'));
    if (!have) {
      await buildCopy(sha, dest, { staleFrame, tilesFrom });
      console.log(`built ${sha} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      // P2-1029: the boot stores the copy's game writes itself (wear plans keyed on the world code, room images, any stale
      // library) are written once off screen now, so the owner's first boot of the copy does not pay them
      if (!noWarm) {
        try { console.log((await (await import('./warmstores.mjs')).warmStores(dest)).line); }
        catch (e) { console.log(`WARM FAILED: ${String(e.message || e).split('\n')[0]}`); }
      }
    }
    // Current first, then the older ones; drop copies past `keep`.
    // P2-206: the frame set of the copy (grey test). A kept copy that lacks it gets it now.
    let fr = frameState(dest);
    if (!fr.ok && fr.status !== 'none' && !(fr.status === 'stale' && staleFrame)) {
      const r = provideTiles(dest, ROOT, SETS.frame, { allowStale: staleFrame });
      if (!r.ok) console.log(`frame tiles: ${r.status} (${r.reason})`);
      fr = r.ok ? r : frameState(dest);
    }
    const frame = frameRecord(fr, staleFrame);
    // P2-553: a kept copy gets the composite and the far meshes too (a copy built before them, or after a rimtiles run)
    if (have) provideExtras(dest, tilesFrom, fr);
    const zones = copyZones(sha);
    const entry = { sha, subject, builtAt: new Date().toISOString(), frame, ...(zones ? { zones } : {}) };
    const list = [entry, ...copies.filter((c) => c.sha !== sha).map(({ sha: s, subject: sub, builtAt, frame: f, zones: z }) => ({ sha: s, subject: sub, builtAt, ...(f ? { frame: f } : {}), ...(z ? { zones: z } : {}) }))];
    const kept = list.slice(0, keep);
    const tmpJson = `${CURRENT}.tmp`;
    fs.writeFileSync(tmpJson, JSON.stringify({ sha, subject, builtAt: entry.builtAt, frame, ...(zones ? { zones } : {}), copies: kept }, null, 1) + '\n');
    fs.renameSync(tmpJson, CURRENT);
    for (const c of list.slice(keep)) fs.rmSync(path.join(COPY_ROOT, c.sha), { recursive: true, force: true });
    for (const f of fs.readdirSync(COPY_ROOT)) if (f.startsWith('.tmp-') && !f.endsWith(`-${process.pid}`) && !f.includes(`-${process.pid}.`)) fs.rmSync(path.join(COPY_ROOT, f), { recursive: true, force: true });
    console.log(`PLAYCOPY ${sha} current (${subject}); frame tiles ${frame.status}${frame.bakeHash ? ` (${frame.bakeHash}${frame.expected && frame.expected !== frame.bakeHash ? `, the commit names ${frame.expected}` : ''})` : ''}; zones ${zones ? `${zones.final} of ${zones.total} final${zones.final ? '' : ' (every place is blockout)'}` : 'none at this commit'}; keeping ${kept.map((c) => c.sha).join(', ')}`);
  } finally {
    try { fs.unlinkSync(LOCK); } catch { /* gone */ }
  }
  if (wantPlay) process.exit(await play(readCopies()[0], extra));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.log(`PLAYCOPY FAILED: ${String(e.message || e).split('\n')[0]}`); process.exit(1); });
}
