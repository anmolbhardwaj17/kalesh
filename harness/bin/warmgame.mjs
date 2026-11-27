#!/usr/bin/env node
// The warm game for shots (P2-483): one hidden Godot per checkout kept open between `shoot.mjs --warm` calls, so a shot
// call no longer boots the engine and loads the city each time.
//   node harness/bin/warmgame.mjs status | stop | --help
// HARNESS_WARM_RESET=full makes the reset load the boot scene again (about 5 s) instead of the soft reset (the city
// stays, the player goes back to its spawn pin).
//   (internal) node harness/bin/warmgame.mjs serve --spec <file.json>   the keeper; shoot.mjs --warm starts it
// How: a detached keeper process (serve) launches the game windowed and parked like every harness run, appends its
// engine output to harness/reports/warm/game.log and writes harness/reports/warm/game.json (keeper pid, game pid, debug
// port, key, game fingerprint, busy, lastUsed). A shoot call attaches a new debug client to that port
// (godotdriver.mjs attachPage), calls warm({reset: true}) (game/debug/warm_reset.gd: boot args, clocks, inputs, camera,
// then the boot scene loaded again) and, when it ends, warm({idle: true}): the sim held and the frame cap at 4 fps.
// Refusals (reuseVerdict): a game started with other args, size, engine or env (key), a game whose game/ files changed
// since it started (fingerprint), a game busy with another live shoot call (that call runs cold), a dead keeper or game.
// The heavy lock: the keeper never takes a slot; each shoot call holds its own slot while it uses the game, so an idle
// warm game holds none. The keeper quits the game after KALESH_WARM_IDLE_MIN minutes (default 10) with no call, when
// `stop` is run, when its state file goes, or when the game exits.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.HARNESS_ROOT
  ? path.resolve(process.env.HARNESS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SELF = fileURLToPath(import.meta.url);

export const USAGE = `usage: node harness/bin/warmgame.mjs status | stop | diff <a.png> <b.png> | --help
  diff     how far two shots differ: share of pixels off by more than 8 of 255 in any channel, mean difference
  status   the warm game of this checkout: pid, port, key, busy, idle minutes, what the next shoot --warm would do
  stop     quits the warm game (the keeper quits Godot and removes its state)
  (shoot.mjs --warm starts and uses it; KALESH_WARM_IDLE_MIN sets the idle minutes before it quits, default 10)`;

export const IDLE_MIN_DEFAULT = 10;
/** Folders under game/ that never count for the fingerprint: the engine import cache, the game's own library store
 *  (it writes stale entries back while it runs, P2-509) and the GDScript tests (never loaded by a game run). */
export const FINGERPRINT_SKIP = ['.godot', 'world/baked/lib', 'tests'];

export function warmPaths(root = ROOT) {
  const dir = path.join(root, 'harness', 'reports', 'warm');
  return { dir, state: path.join(dir, 'game.json'), log: path.join(dir, 'game.log'), spec: path.join(dir, 'spec.json') };
}

export function idleMs(env = process.env) {
  const m = Number(env.KALESH_WARM_IDLE_MIN);
  return (m > 0 ? m : IDLE_MIN_DEFAULT) * 60000;
}

/** What makes two launches the same game: binary, project, game args, engine args, window size and the window env. */
export function warmKey(spec) {
  const k = {
    binary: spec.binary || '', project: spec.project || '', extra: spec.extra || [], engineExtra: spec.engineExtra || [],
    size: spec.size || [1280, 720], show: spec.show || '', exported: spec.exported || '',
  };
  return crypto.createHash('sha1').update(JSON.stringify(k)).digest('hex').slice(0, 12);
}

/** The game files a running game loaded: a hash of path, size and mtime of every file under `dir`, except the skips. */
export function gameFingerprint(dir, skip = FINGERPRINT_SKIP) {
  const h = crypto.createHash('sha1');
  let files = 0;
  const walk = (rel) => {
    let ents;
    try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of ents) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (skip.includes(r)) continue;
      if (e.isDirectory()) walk(r);
      else if (e.isFile()) {
        try { const st = fs.statSync(path.join(dir, r)); h.update(`${r}\0${st.size}\0${Math.round(st.mtimeMs)}\n`); files++; } catch { /* went */ }
      }
    }
  };
  walk('');
  return { hash: h.digest('hex').slice(0, 16), files };
}

export function readState(root = ROOT) {
  try { return JSON.parse(fs.readFileSync(warmPaths(root).state, 'utf8')); } catch { return null; }
}
export function writeState(st, root = ROOT) {
  const p = warmPaths(root);
  fs.mkdirSync(p.dir, { recursive: true });
  const tmp = `${p.state}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2));
  fs.renameSync(tmp, p.state);
}
export function clearState(root = ROOT, keeperPid = null) {
  const st = readState(root);
  if (st && keeperPid !== null && st.keeperPid !== keeperPid) return false;
  try { fs.rmSync(warmPaths(root).state, { force: true }); } catch { /* gone */ }
  return true;
}

export function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/**
 * Whether a shoot call may use the warm game in state `st`. want: {key, fingerprint, pid}. Pure (alive is passed in).
 * {action: 'use'} | {action: 'start', reason} (none there, or gone: start one) | {action: 'restart', reason} (stop
 * the one there, start a new one) | {action: 'wait', reason} (one with this key is starting) | {action: 'cold', reason}
 * (busy with another live call: this call runs cold and leaves it alone).
 */
export function reuseVerdict(st, want, { isAlive = alive } = {}) {
  if (!st) return { action: 'start', reason: 'no warm game yet' };
  if (!isAlive(st.keeperPid)) return { action: 'start', reason: `the keeper (pid ${st.keeperPid}) is gone` };
  if (st.error) return { action: 'restart', reason: `the warm game failed to start: ${st.error}` };
  if (st.busy && st.busy !== want.pid && isAlive(st.busy)) return { action: 'cold', reason: `the warm game is busy with pid ${st.busy}` };
  if (st.key !== want.key) return { action: 'restart', reason: `it was started with other args, size or engine (key ${st.key}, wanted ${want.key})` };
  if (st.fingerprint !== want.fingerprint) return { action: 'restart', reason: `game/ changed since it started (fingerprint ${st.fingerprint}, now ${want.fingerprint})` };
  if (!st.ready) return { action: 'wait', reason: 'the warm game is still booting' };
  if (!isAlive(st.godotPid)) return { action: 'restart', reason: `the game (pid ${st.godotPid}) is gone` };
  return { action: 'use' };
}

/** True when the keeper should quit the game: not busy with a live call and unused for longer than ms. Pure. */
export function idleExpired(st, now, ms, { isAlive = alive } = {}) {
  if (!st || !st.ready) return false;
  if (st.busy && isAlive(st.busy)) return false;
  return now - Date.parse(st.lastUsed || st.readyAt || st.startedAt) > ms;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Asks the keeper to stop (its state goes, it quits Godot); kills what is left after timeoutMs. */
export async function stopWarm(root = ROOT, { timeoutMs = 15000 } = {}) {
  const st = readState(root);
  if (!st) return { stopped: false, reason: 'no warm game' };
  clearState(root);
  if (alive(st.keeperPid)) { try { process.kill(st.keeperPid, 'SIGTERM'); } catch { /* gone */ } }
  const until = Date.now() + timeoutMs;
  while (Date.now() < until && (alive(st.keeperPid) || alive(st.godotPid))) await sleep(200);
  for (const pid of [st.godotPid, st.keeperPid]) if (alive(pid)) { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
  return { stopped: true };
}

/**
 * For shoot.mjs --warm: a page on the warm game for this launch spec, starting or restarting the game when needed.
 * spec: {binary, project, extra, engineExtra, size: [w, h], show, exported}. Returns {page, log, ready, warm} or
 * {cold: reason} (the call runs cold). warm: {action, reason, startMs, resetMs, readyMs}.
 */
export async function warmPage(drv, browser, spec, { root = ROOT, print = console.log, gameDir } = {}) {
  const t0 = Date.now();
  const key = warmKey(spec);
  const fp = gameFingerprint(gameDir || path.join(root, 'game')).hash;
  const want = { key, fingerprint: fp, pid: process.pid };
  let v = reuseVerdict(readState(root), want);
  const info = { action: v.action, reason: v.reason || '', startMs: 0, resetMs: 0, readyMs: 0 };
  if (v.action === 'cold') return { cold: v.reason };
  if (v.action === 'restart') { print(`warm game: restarting, ${v.reason}`); await stopWarm(root); v = { action: 'start' }; }
  else if (v.action === 'start' && readState(root)) {
    const old = readState(root);
    if (alive(old.godotPid)) { try { process.kill(old.godotPid, 'SIGKILL'); } catch { /* gone */ } } // an orphan of a dead keeper
    clearState(root);
  }
  if (v.action === 'start') {
    const s0 = Date.now();
    const p = warmPaths(root);
    fs.mkdirSync(p.dir, { recursive: true });
    fs.writeFileSync(p.spec, JSON.stringify({ ...spec, key, fingerprint: fp, root }, null, 2));
    const env = { ...process.env };
    delete env.KALESH_HEAVY_LOCK; delete env.KALESH_HEAVY_SLOTS_HELD; delete env.KALESH_HEAVY_HOLDER;
    const child = spawn(process.execPath, [SELF, 'serve', '--spec', p.spec], { detached: true, stdio: 'ignore', env, cwd: root });
    child.unref();
    v = { action: 'wait' };
    info.startMs = -s0; // finished below
  }
  if (v.action === 'wait') {
    const until = Date.now() + 180000;
    let st = readState(root);
    while (Date.now() < until) {
      st = readState(root);
      if (st?.ready || st?.error || (st && !alive(st.keeperPid))) break;
      await sleep(200);
    }
    if (info.startMs < 0) info.startMs = Date.now() + info.startMs;
    if (!st?.ready) return { cold: `the warm game did not start: ${st?.error || 'no ready state in 180 s'}` };
    const again = reuseVerdict(st, want);
    if (again.action !== 'use') return { cold: `the warm game is not usable: ${again.reason}` };
  }
  const st = readState(root);
  writeState({ ...st, busy: process.pid, lastUsed: new Date().toISOString(), uses: (st.uses || 0) + 1 }, root);
  const release = () => {
    const cur = readState(root);
    if (cur && cur.busy === process.pid) { try { writeState({ ...cur, busy: null, lastUsed: new Date().toISOString() }, root); } catch { /* gone */ } }
  };
  process.once('exit', release);
  const { page, log } = await drv.attachPage(browser, { port: st.port, logFile: warmPaths(root).log, godotPid: st.godotPid }, { width: spec.size[0], height: spec.size[1] });
  const close = page.close;
  page.close = async () => { await close(); release(); };
  // a game that served a call before is put back to its boot state; a game just started is that state already
  if (info.action === 'use' && page.client) {
    const r0 = Date.now();
    try { info.soft = process.env.HARNESS_WARM_RESET !== 'full'; await page.client.callLong(180000, 'warm', { reset: true, soft: info.soft }); } catch (e) { log.errors.push({ text: `warm reset failed: ${String(e.message || e)}` }); }
    info.resetMs = Date.now() - r0;
  }
  const ready = await drv.waitReady(page);
  info.readyMs = Date.now() - t0;
  return { page, log, ready, warm: info };
}

// ---------------------------------------------------------------- the keeper

async function serve(specFile) {
  const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
  const root = spec.root || ROOT;
  const p = warmPaths(root);
  const { launchGame, freePort } = await import('./godotclient.mjs');
  fs.mkdirSync(p.dir, { recursive: true });
  fs.writeFileSync(p.log, '');
  const out = fs.createWriteStream(p.log, { flags: 'a' });
  const port = await freePort();
  const base = { keeperPid: process.pid, godotPid: null, port, key: spec.key, fingerprint: spec.fingerprint, size: spec.size,
    extra: spec.extra, startedAt: new Date().toISOString(), ready: false, busy: null, uses: 0 };
  writeState(base, root);
  let run = null;
  let ending = false;
  const end = async (why) => {
    if (ending) return;
    ending = true;
    out.write(`warmgame: keeper ends (${why})\n`);
    if (run && run.client && !run.client.closed) { try { await Promise.race([run.client.call('quit'), sleep(5000)]); } catch { /* gone */ } }
    else if (run) {
      // the keeper's own client is closed after ready: a new one asks the game to quit
      const { GodotDebugClient } = await import('./godotclient.mjs');
      const c = new GodotDebugClient();
      try { await c.connect(port, { timeoutMs: 3000 }); await Promise.race([c.call('quit'), sleep(5000)]); } catch { /* gone */ }
      c.close();
    }
    if (run) { const code = await Promise.race([run.exited, sleep(10000).then(() => 'timeout')]); if (code === 'timeout') run.proc.kill('SIGKILL'); }
    clearState(root, process.pid);
    out.end(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => end(s));
  try {
    run = await launchGame({
      debug: true, verify: true, headless: false, resolution: `${spec.size[0]}x${spec.size[1]}`, quitAfter: 50000000,
      binary: spec.binary, extra: spec.extra, engineExtra: spec.engineExtra, port, projectDir: spec.projectDir || undefined,
      onLog: (l) => out.write(`${l}\n`),
    });
    run.exited.then((code) => { if (!ending) end(`the game exited (code ${code})`); });
    await Promise.race([
      run.client.waitSnapshot((s) => s.ready, { timeoutMs: 120000 }),
      run.exited.then((code) => { throw new Error(`the game exited (code ${code}) before ready`); }),
    ]);
    const now = new Date().toISOString();
    writeState({ ...base, godotPid: run.proc.pid, ready: true, readyAt: now, lastUsed: now, bootMs: Date.now() - Date.parse(base.startedAt) }, root);
    run.client.close();
  } catch (e) {
    writeState({ ...base, error: String(e.message || e).split('\n')[0] }, root);
    if (run?.proc) run.proc.kill('SIGKILL');
    ending = true;
    out.end(() => process.exit(1));
    return;
  }
  const ms = idleMs();
  setInterval(() => {
    const st = readState(root);
    if (!st || st.keeperPid !== process.pid) end('stopped');
    else if (idleExpired(st, Date.now(), ms)) end(`idle for ${Math.round(ms / 60000)} min`);
  }, 2000);
}

/** Share of pixels whose largest channel difference is over `tol` (0..255) and the mean channel difference. */
export function pixelDiff(a, b, tol = 8) {
  if (a.length !== b.length) return null;
  let off = 0; let sum = 0;
  const n = a.length / 4;
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (d > tol) off++;
    sum += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
  }
  return { offShare: off / n, meanDiff: sum / n, pixels: n };
}

async function diffFiles(fa, fb) {
  const sharp = (await import('sharp')).default;
  const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = await Promise.all([raw(fa), raw(fb)]);
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) return `diff: sizes differ (${a.info.width}x${a.info.height} and ${b.info.width}x${b.info.height})`;
  const d = pixelDiff(a.data, b.data);
  return `diff ${path.basename(fa)} ${path.basename(fb)}: ${(d.offShare * 100).toFixed(2)} % of pixels off by more than 8, mean difference ${d.meanDiff.toFixed(2)} of 255`;
}

function statusLine(root = ROOT) {
  const st = readState(root);
  if (!st) return 'warm game: none';
  const idleMin = st.lastUsed ? ((Date.now() - Date.parse(st.lastUsed)) / 60000).toFixed(1) : '?';
  const live = alive(st.keeperPid) ? 'keeper alive' : 'keeper GONE';
  return `warm game: ${st.ready ? 'ready' : st.error ? `failed (${st.error})` : 'booting'}, ${live}, keeper pid ${st.keeperPid}, game pid ${st.godotPid}, port ${st.port}, key ${st.key}, fingerprint ${st.fingerprint}, size ${(st.size || []).join('x')}, uses ${st.uses || 0}, busy ${st.busy || 'no'}, idle ${idleMin} min (quits after ${idleMs() / 60000}), boot ${st.bootMs ?? '?'} ms`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === '--help' || cmd === '-h' || cmd === 'help') { console.log(USAGE); process.exit(0); }
  if (cmd === 'status' && !rest.length) { console.log(statusLine()); process.exit(0); }
  if (cmd === 'stop' && !rest.length) { const r = await stopWarm(); console.log(r.stopped ? 'warm game: stopped' : `warm game: ${r.reason}`); process.exit(0); }
  if (cmd === 'diff' && rest.length === 2 && !rest.some((r) => r.startsWith('--'))) { console.log(await diffFiles(rest[0], rest[1])); process.exit(0); }
  if (cmd === 'serve' && rest[0] === '--spec' && rest[1]) { await serve(rest[1]); }
  else { console.log(`warmgame.mjs: unknown command or flag: ${[cmd, ...rest].filter(Boolean).join(' ') || '(none)'}\n${USAGE}`); process.exit(2); }
}
