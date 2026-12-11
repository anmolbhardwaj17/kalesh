#!/usr/bin/env node
// Finds the pinned Godot engine and runs it on the project in game/.
//
//   node harness/bin/godot.mjs --version        prints "<version> <binary path>" (the pinned version, checked)
//   node harness/bin/godot.mjs path             prints the binary path only
//   node harness/bin/godot.mjs check            headless import of the project; fails on any ERROR or SCRIPT ERROR line
//   node harness/bin/godot.mjs test             import, then the headless GDScript tests (game/tests/run_tests.gd), in the
//                                               parts of harness/verify/godot_parts.json, each with its own limit (P2-1187)
//   node harness/bin/godot.mjs parse            import, then load every .gd under game/ (game/tests/parse_all.gd)
//   node harness/bin/godot.mjs frame <out.png>  one windowed frame of the main scene through Movie Maker
//                                               (--frames N, default 30; --resolution WxH, default 1280x720)
//   node harness/bin/godot.mjs run -- <args>    the engine with any other arguments
// Options: --no-download (fail instead of downloading when no matching binary is found).
//
// Candidate order (kit.config.json "godot"): env GODOT, then tools/godot/, then /Applications/Godot.app. Each candidate's
// --version must start with the pinned version. Only when none matches does it download the official portable build of
// the pinned release for this platform into tools/godot/ (gitignored), checked against the release's SHA512-SUMS.txt.
// It never installs anything outside the repo. This Mac already has the engine; the download is for other machines.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PARTS_FILE, TIMES_FILE, checkParts, parseResults, planParts, readParts, readSuites, summaryOf, timingTable } from './godotparts.mjs';

const ROOT = process.env.HARNESS_ROOT
  ? path.resolve(process.env.HARNESS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAC_APP = '/Applications/Godot.app/Contents/MacOS/Godot';
const DEFAULTS = { version: '4.7.2.stable', release: '4.7.2-stable', project: 'game' };

export function godotConfig(root = ROOT) {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(path.join(root, 'harness', 'kit.config.json'), 'utf8')).godot || {}; } catch { /* defaults */ }
  return { ...DEFAULTS, ...c };
}

/** True when a `godot --version` output is the pinned version ("4.7.2.stable" matches "4.7.2.stable.official.ed1daf0bf"). */
export function versionMatches(output, pin) {
  const v = String(output || '').trim().split(/\s+/).pop() || '';
  return v === pin || v.startsWith(pin + '.');
}

/** The release zip for a platform and CPU, as named on the official GitHub release page. */
export function releaseAsset(platform, arch, release) {
  const base = `Godot_v${release}`;
  if (platform === 'darwin') return `${base}_macos.universal.zip`;
  if (platform === 'win32') return arch === 'arm64' ? `${base}_windows_arm64.exe.zip` : `${base}_win64.exe.zip`;
  if (platform === 'linux') return arch === 'arm64' ? `${base}_linux.arm64.zip` : `${base}_linux.x86_64.zip`;
  throw new Error(`no official Godot build for platform ${platform}`);
}

export function releaseUrl(release, file) {
  return `https://github.com/godotengine/godot/releases/download/${release}/${file}`;
}

/** The binary inside tools/godot/ after the zip is extracted (the console build on Windows, so output reaches the pipe). */
export function toolsBinary(root, platform, arch, release) {
  const dir = path.join(root, 'tools', 'godot');
  const base = `Godot_v${release}`;
  if (platform === 'darwin') return path.join(dir, 'Godot.app', 'Contents', 'MacOS', 'Godot');
  if (platform === 'win32') return path.join(dir, arch === 'arm64' ? `${base}_windows_arm64_console.exe` : `${base}_win64_console.exe`);
  return path.join(dir, arch === 'arm64' ? `${base}_linux.arm64` : `${base}_linux.x86_64`);
}

/** Candidate binaries in order, each with where it came from. */
export function candidates({ env = process.env, root = ROOT, platform = process.platform, arch = process.arch, release = DEFAULTS.release } = {}) {
  const list = [];
  if (env.GODOT) list.push({ source: 'env GODOT', path: env.GODOT });
  list.push({ source: 'tools/godot/', path: toolsBinary(root, platform, arch, release) });
  if (platform === 'darwin') list.push({ source: '/Applications', path: MAC_APP });
  return list;
}

/** Parses a SHA512-SUMS.txt ("<hash>  <file>" per line) into a Map of file to lower case hash. */
export function parseSums(text) {
  const m = new Map();
  for (const line of String(text).split(/\r?\n/)) {
    const hit = line.trim().match(/^([0-9a-fA-F]{128})\s+\*?(.+)$/);
    if (hit) m.set(hit[2].trim(), hit[1].toLowerCase());
  }
  return m;
}

/** Lines of Godot output that mean something went wrong: ERROR, SCRIPT ERROR, USER ERROR (and their WARNING-free kin). */
export function errorLines(output) {
  return stripAnsi(output).split(/\r?\n/).filter((l) => /^\s*(ERROR|SCRIPT ERROR|USER ERROR|USER SCRIPT ERROR)\b/.test(l));
}

/** Godot colours its output even into a pipe; drop the escape codes. */
export function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return String(text).replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
}

function runVersion(bin) {
  if (!fs.existsSync(bin)) return null;
  const r = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 30000 });
  return r.status === 0 ? String(r.stdout).trim() : null;
}

/** The first candidate whose version matches the pin, or null. `probe(path)` returns its --version text or null. */
export function findGodot({ pin = DEFAULTS.version, list = candidates(), probe = runVersion } = {}) {
  const tried = [];
  for (const c of list) {
    const v = probe(c.path);
    tried.push({ ...c, version: v });
    if (v && versionMatches(v, pin)) return { path: c.path, version: v, source: c.source, tried };
  }
  return { path: null, version: null, source: null, tried };
}

async function fetchBuffer(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download failed: ${url} (HTTP ${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/** Downloads the pinned portable build into tools/godot/, checks its SHA512 against the release sums, extracts it. */
export async function downloadGodot({ root = ROOT, platform = process.platform, arch = process.arch, cfg = godotConfig(root) } = {}) {
  const asset = releaseAsset(platform, arch, cfg.release);
  const dir = path.join(root, 'tools', 'godot');
  fs.mkdirSync(dir, { recursive: true });
  console.log(`godot: no ${cfg.version} binary found, downloading ${asset} into tools/godot/`);
  const sums = parseSums((await fetchBuffer(releaseUrl(cfg.release, 'SHA512-SUMS.txt'))).toString('utf8'));
  const want = sums.get(asset);
  if (!want) throw new Error(`SHA512-SUMS.txt of ${cfg.release} has no line for ${asset}`);
  const zip = await fetchBuffer(releaseUrl(cfg.release, asset));
  const got = crypto.createHash('sha512').update(zip).digest('hex');
  if (got !== want) throw new Error(`checksum mismatch for ${asset}: got ${got.slice(0, 16)}..., want ${want.slice(0, 16)}...`);
  const zipPath = path.join(dir, asset);
  fs.writeFileSync(zipPath, zip);
  // tar (bsdtar) reads zip files on macOS and Windows 10+; unzip on Linux.
  const x = platform === 'linux'
    ? spawnSync('unzip', ['-o', '-q', zipPath, '-d', dir], { stdio: 'inherit' })
    : spawnSync('tar', ['-xf', zipPath, '-C', dir], { stdio: 'inherit' });
  if (x.status !== 0) throw new Error(`could not extract ${zipPath}`);
  fs.rmSync(zipPath, { force: true });
  const bin = toolsBinary(root, platform, arch, cfg.release);
  if (platform !== 'win32' && fs.existsSync(bin)) fs.chmodSync(bin, 0o755);
  return bin;
}

/** Resolves the pinned binary, downloading only when allowed and nothing matches. Exits with a message on failure. */
export async function resolveGodot({ allowDownload = true } = {}) {
  const cfg = godotConfig();
  const list = candidates({ release: cfg.release });
  let hit = findGodot({ pin: cfg.version, list });
  if (!hit.path && allowDownload) {
    await downloadGodot({ cfg });
    hit = findGodot({ pin: cfg.version, list });
  }
  if (!hit.path) {
    const lines = hit.tried.map((t) => `  ${t.source}: ${t.path} -> ${t.version || 'missing'}`).join('\n');
    throw new Error(`no Godot ${cfg.version} binary found. Tried:\n${lines}`);
  }
  return { ...hit, cfg };
}

// ---- Windowed runs stay off the owner's screen (P2-065, owner 2026-11-14) -----------------------------------------------
// Checked on this Mac (Godot 4.7.2, two displays): `--position 30000,30000` alone does NOT work. macOS clamps a titled
// window back onto the nearest display (it landed at the bottom right corner of the built-in screen), and `--minimized`
// is ignored. What works, in three layers:
//   1. engine arg --position 30000,30000 (windowArgs): the window opens in a corner instead of the centre;
//   2. HARNESS_PARK_WINDOW=1 in the game's environment: game/debug/debug_server.gd makes the window borderless (macOS does
//      not clamp a borderless window) and moves it to 30000,30000, far outside every display, as soon as it starts;
//   3. startWindowHider: hides the Godot app (NSRunningApplication.hide, no Accessibility permission needed) from the
//      moment it is launched, so even the first second before step 2 never shows a window (P2-226: it hides only when
//      the app is not hidden, see HIDE_SCRIPT).
// A parked, hidden window counts as occluded: Godot stops drawing it and the debug server force-draws (P1-047), so frames,
// shots and perf keep working. HARNESS_SHOW_WINDOW=1 switches all three off (window where the OS puts it, for debugging).
export const OFFSCREEN_POSITION = '30000,30000';

/** True when windowed harness runs must stay off screen (macOS only; HARNESS_SHOW_WINDOW=1 shows the window). */
export function parkWindows(env = process.env, platform = process.platform) {
  return platform === 'darwin' && String(env.HARNESS_SHOW_WINDOW || '') !== '1';
}

/** Engine args that keep a windowed run off the owner's screen ([] when HARNESS_SHOW_WINDOW=1 or the args already set a position). */
export function windowArgs(env = process.env, engineExtra = []) {
  if (String(env.HARNESS_SHOW_WINDOW || '') === '1') return [];
  if (engineExtra.some((a) => a === '--position' || String(a).startsWith('--position='))) return [];
  return ['--position', OFFSCREEN_POSITION];
}

/** The environment of a windowed game launch: HARNESS_PARK_WINDOW=1 tells the debug server to park the window. */
export function windowEnv(env = process.env, platform = process.platform) {
  return parkWindows(env, platform) ? { ...env, HARNESS_PARK_WINDOW: '1' } : env;
}

// P2-226: hide() only when the app is not hidden already. Each hide() is a message the game handles on its main thread
// between two frames, and some took 20 to 45 ms: a hide every 30 ms for the whole run gave the grey drive frames over
// 33 ms with no game work in them. Reading \`hidden\` does not reach the app. Stopping the hider once the window was
// parked was tried and was worse: something activates the app later in a run (verify), the parked window then counts as
// drawable now and then, and real draws mixed with forced ones gave hundreds of 33 ms frames. The loop ends when the app
// is gone (orphan hiders of dead runs had looped for a day on a pid that no longer existed).
export const HIDE_SCRIPT = `ObjC.import('AppKit');
function run(argv) {
  const pid = Number(argv[0]);
  const t0 = Date.now();
  let seen = false;
  let goneSince = 0;
  for (;;) {
    let gone = true;
    try {
      const a = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid);
      gone = !a || a.isNil() || a.terminated === true;
      // (a zero argument ObjC method runs on property access in JXA: \`a.hide\` is the call)
      if (!gone && a.hidden !== true) a.hide;
    } catch (e) { gone = false; }
    if (!gone) { seen = true; goneSince = 0; }
    else if (!goneSince) goneSince = Date.now();
    // (an app that has not finished launching is not listed yet: the loop ends only after 2 s of a listed app being
    // gone, or 30 s of never seeing it)
    if (goneSince && ((seen && Date.now() - goneSince > 2000) || (!seen && Date.now() - t0 > 30000))) return;
    delay(0.03);
  }
}`;

/** Keeps the launched Godot app hidden for as long as it lives (macOS), so no window shows before the game parks it and
 * the parked window never counts as drawable (HIDE_SCRIPT). Answers the osascript child, or null when no hider runs. */
export function startWindowHider(proc, env = process.env, platform = process.platform) {
  if (!parkWindows(env, platform) || !proc?.pid) return null;
  const h = spawn('osascript', ['-l', 'JavaScript', '-e', HIDE_SCRIPT, String(proc.pid)], { stdio: 'ignore' });
  h.on('error', () => {});
  h.unref?.();
  proc.once?.('exit', () => { try { h.kill(); } catch { /* already gone */ } });
  return h;
}

// ---- Keyboard focus guard (macOS) -------------------------------------------------------------------------------------
// A windowed Godot launch makes the engine the active app, so keys typed in the terminal are lost. Checked 2026-11-11:
// the no_focus window flag (display/window/size/no_focus) and --position do not stop the app activating on macOS, so the
// harness restores focus instead: it follows the frontmost app, and when the Godot process becomes frontmost it brings
// the last other app back (`open -b <bundle id>`, then osascript as a fallback). Uses lsappinfo, which needs no
// Accessibility or Automation permission. Applies to harness windowed runs only (godotclient launchGame, `frame`);
// `npm run play` (playcopy.mjs) does not use it. Set HARNESS_FOCUS=keep to turn it off.

const sh = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { encoding: 'utf8', timeout: 5000 }, (err, stdout) => resolve(err ? '' : String(stdout)));
});

/** The frontmost app as { asn, pid, bundleId, type } (type "Foreground" for a normal app, "UIElement" for helpers like SystemUIServer), or null (not macOS, or lsappinfo failed). */
export async function frontApp() {
  if (process.platform !== 'darwin') return null;
  const asn = (await sh('lsappinfo', ['front'])).trim();
  if (!asn.startsWith('ASN:')) return null;
  if (appCache.has(asn)) return appCache.get(asn);
  const info = await sh('lsappinfo', ['info', '-only', 'bundleid', '-only', 'pid', '-only', 'applicationtype', asn]);
  const pid = Number((info.match(/pid\s*=\s*(\d+)/) || [])[1]);
  const bundleId = (info.match(/bundleID="([^"]+)"/) || [])[1] || null;
  const type = (info.match(/type="([^"]+)"/) || [])[1] || null;
  const app = { asn, pid: Number.isFinite(pid) ? pid : null, bundleId, type };
  if (app.pid) appCache.set(asn, app); // an ASN keeps its pid and bundle id; one lsappinfo call per poll after the first
  return app;
}
const appCache = new Map();

async function activateApp(app) {
  if (app.bundleId) { await sh('open', ['-b', app.bundleId]); return; }
  if (app.pid) await sh('osascript', ['-e', `tell application "System Events" to set frontmost of first process whose unix id is ${app.pid} to true`]);
}

// Terminal apps the owner types in. The guard only protects focus when one of these was frontmost at launch
// (owner 2026-11-11: when he is in another app he wants to watch the Godot windows). Extra ids: HARNESS_FOCUS_APPS=a,b.
export const TERMINAL_APPS = new Set([
  'com.apple.Terminal', 'com.googlecode.iterm2', 'dev.warp.Warp-Stable', 'dev.warp.Warp', 'com.mitchellh.ghostty',
  'net.kovidgoyal.kitty', 'io.alacritty', 'org.alacritty', 'com.github.wez.wezterm', 'co.zeit.hyper', 'com.microsoft.VSCode',
  'com.todesktop.230313mzl4w4u92', 'com.anthropic.claudefordesktop',
  ...String(process.env.HARNESS_FOCUS_APPS || '').split(',').map((x) => x.trim()).filter(Boolean),
]);

// Seconds of no keyboard or mouse input after which the owner counts as watching, not typing (HARNESS_FOCUS_IDLE_S).
const TYPING_IDLE_S = Number(process.env.HARNESS_FOCUS_IDLE_S || 5);
/** True when there was keyboard or mouse input in the last TYPING_IDLE_S seconds (HIDIdleTime; no permission needed). */
export async function recentInput() {
  const m = (await sh('ioreg', ['-c', 'IOHIDSystem', '-d', '4'])).match(/"HIDIdleTime" = (\d+)/);
  if (!m) return true; // unknown: keep the old behaviour
  return Number(m[1]) / 1e9 < TYPING_IDLE_S;
}

/**
 * Hands keyboard focus back to the terminal when a Godot window grabs it on open (macOS activates the app on launch).
 * Acts only if a terminal app was frontmost at launch, and only during the first windowMs after launch, so a click
 * on the Godot window later is respected and a run started while the owner is in another app is left alone.
 */
export function startFocusGuard(proc, { headless = false, intervalMs = 25, windowMs = 4000 } = {}) {
  let stopped = false;
  let timer = null;
  const handle = { restored: 0, stop() { stopped = true; clearInterval(timer); } };
  if (process.platform !== 'darwin' || process.env.HARNESS_FOCUS === 'keep' || headless || !proc?.pid) return handle;
  const t0 = Date.now();
  let last = null;
  let busy = false;
  const tick = async () => {
    if (busy || stopped) return;
    if (Date.now() - t0 > windowMs) { handle.stop(); return; }
    busy = true;
    try {
      const f = await frontApp();
      if (!f || stopped) return;
      if (f.pid === proc.pid) {
        // Only when the owner is actually using the terminal: keyboard or mouse input in the last few seconds
        // (owner 2026-11-13: a terminal that is merely frontmost while he watches must let Godot come forward).
        if (last && TERMINAL_APPS.has(last.bundleId)) {
          if (await recentInput()) { await activateApp(last); handle.restored++; } else handle.stop();
        }
      } else if (f.type === 'Foreground') {
        last = f; // helpers (SystemUIServer and the like) flash to the front and are never restored
      }
    } finally { busy = false; }
  };
  // Remember the app that is frontmost right now, before Godot's window opens.
  frontApp().then((f) => { if (f && f.type === 'Foreground' && f.pid !== proc.pid && !stopped && !last) last = f; });
  timer = setInterval(tick, intervalMs);
  timer.unref?.();
  proc.once?.('exit', () => handle.stop());
  return handle;
}

function runGodot(bin, args, { timeoutMs = 300000, echo = true, env = null } = {}) {
  const r = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, ...(env ? { env: { ...process.env, ...env } } : {}) });
  const out = stripAnsi(`${r.stdout || ''}${r.stderr || ''}`);
  if (echo && out.trim()) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
  return { status: r.status ?? (r.signal ? 1 : 0), out, timedOut: r.error?.code === 'ETIMEDOUT' };
}

/** Like runGodot but async, with the focus guard: for windowed runs (a window must not take keyboard focus from the terminal). */
function runGodotWindowed(bin, args, { timeoutMs = 300000, echo = true } = {}) {
  return new Promise((resolve) => {
    const proc = spawn(bin, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    startWindowHider(proc);
    const guard = startFocusGuard(proc);
    let out = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; proc.kill(); }, timeoutMs);
    proc.stdout.on('data', (d) => { out += d; });
    proc.stderr.on('data', (d) => { out += d; });
    proc.on('exit', (code, signal) => {
      clearTimeout(timer); guard.stop();
      out = stripAnsi(out);
      if (echo && out.trim()) process.stdout.write(out.endsWith('\n') ? out : out + '\n');
      resolve({ status: code ?? (signal ? 1 : 0), out, timedOut, focusRestores: guard.restored });
    });
  });
}

function judge(label, r) {
  const errs = errorLines(r.out);
  if (r.timedOut) { console.log(`godot ${label}: FAIL (timed out)`); return 1; }
  if (r.status !== 0 || errs.length) {
    console.log(`godot ${label}: FAIL (exit ${r.status}, ${errs.length} error line(s))`);
    for (const e of errs.slice(0, 20)) console.log(`  ${e.trim()}`);
    return 1;
  }
  console.log(`godot ${label}: ok`);
  return 0;
}

async function main(argv) {
  const args = argv.slice(2);
  const allowDownload = !args.includes('--no-download');
  const cmd = args.find((a) => !a.startsWith('--')) || (args.includes('--version') ? '--version' : 'help');
  if (cmd === 'help') {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 14).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  const g = await resolveGodot({ allowDownload });
  const project = path.join(ROOT, g.cfg.project);
  if (cmd === '--version') { console.log(`${g.cfg.version} ${g.path}`); return 0; }
  if (cmd === 'path') { console.log(g.path); return 0; }
  if (cmd === 'check') {
    const r = runGodot(g.path, ['--headless', '--path', project, '--import'], { echo: false });
    const code = judge('check', r);
    if (code) process.stdout.write(r.out);
    return code;
  }
  if (cmd === 'test') {
    // (P2-1187) refuse a broken parts config before anything runs
    const partsCfg = readParts(ROOT);
    const suites = readSuites(ROOT);
    const refused = checkParts(partsCfg, suites);
    if (refused.length) {
      for (const e of refused) console.log(`godot test: REFUSED ${PARTS_FILE}: ${e}`);
      return 1;
    }
    const imp = runGodot(g.path, ['--headless', '--path', project, '--import'], { echo: false });
    if (judge('import', imp)) { process.stdout.write(imp.out); return 1; }
    // The timeout is the safety net if the runner dies before quit(). --quit-after counts frames, and a headless loop
    // runs thousands a second while a test waits for engine frames (test_sim_clock.gd), so it is set far out. The cap is 7 minutes: the suite passed 3 minutes on a loaded machine once the car replay tests joined (P2-325). The run
    // only counts with the runner's own summary line: an engine that quits early must not read as a pass.
    // P2-1008: with three lanes on the machine the suite ran past 7 minutes after 663 passes and 0 failures, so the cap
    // follows the load like the P2-999 timing tests: busy (1 minute load over half the cores) gives three times the
    // quiet cap; KALESH_GODOT_TEST_MS overrides both.
    // P2-1187: the suite runs in parts (harness/verify/godot_parts.json, harness/bin/godotparts.mjs), each its own engine
    // run with its own cap: the main part, then the slow set (the traffic soak tests). Every part runs every time.
    const load = os.loadavg()[0];
    const busy = load > os.cpus().length / 2;
    const only = process.env.GODOT_TEST_ONLY || '';
    const parts = planParts(partsCfg, suites, { only, busy, overrideMs: Number(process.env.KALESH_GODOT_TEST_MS) || 0 });
    if (!parts.length) { console.log(`godot test: FAIL (GODOT_TEST_ONLY=${only} keeps no test)`); return 1; }
    let code = 0;
    const tests = [];
    const report = { at: new Date().toISOString(), load: Number(load.toFixed(1)), only, parts: [], tests };
    for (const p of parts) {
      console.log(`godot test: part ${p.name}, ${p.tests} tests, limit ${Math.round(p.limitMs / 1000)} s (load ${os.loadavg()[0].toFixed(1)} on ${os.cpus().length} cores, ${busy ? 'busy: limit x3' : 'quiet'})`);
      const t0 = Date.now();
      const r = runGodot(g.path, ['--headless', '--path', project, '-s', 'res://tests/run_tests.gd', '--quit-after', '50000000'], { timeoutMs: p.limitMs, env: p.env });
      const sec = (Date.now() - t0) / 1000;
      const got = parseResults(r.out).map((x) => ({ ...x, part: p.name }));
      tests.push(...got);
      const sum = summaryOf(r.out);
      report.parts.push({ name: p.name, sec: Number(sec.toFixed(1)), limitS: Math.round(p.limitMs / 1000), tests: p.tests, passed: sum?.passed ?? got.filter((x) => x.status === 'PASS').length, failed: sum?.failed ?? got.filter((x) => x.status === 'FAIL').length, timedOut: r.timedOut });
      console.log(`godot test: part ${p.name} took ${sec.toFixed(1)} s of ${Math.round(p.limitMs / 1000)} s${r.timedOut ? `, cut after ${got.length} of ${p.tests} tests` : ''}`);
      if (!(sum && sum.failed === 0) && r.status === 0 && !r.timedOut) {
        console.log(`godot test: FAIL part ${p.name} (the runner never printed its summary line: it quit before every test ran)`);
        code = 1;
        continue;
      }
      if (judge(`test ${p.name}`, r)) code = 1;
    }
    for (const l of timingTable(tests)) console.log(l);
    // a full run is last.json (godotparts.mjs times); a GODOT_TEST_ONLY run (the merge check) goes beside it
    const timesFile = path.join(ROOT, only ? TIMES_FILE.replace(/\.json$/, '_only.json') : TIMES_FILE);
    try {
      fs.mkdirSync(path.dirname(timesFile), { recursive: true });
      fs.writeFileSync(timesFile, JSON.stringify(report, null, 1) + '\n');
    } catch (e) { console.log(`godot test: timings not written (${e.message})`); }
    console.log(`godot test: ${code ? 'FAIL' : 'ok'} (${report.parts.map((p) => `${p.name} ${p.passed} passed ${p.failed} failed in ${p.sec} s of ${p.limitS} s${p.timedOut ? ' TIMED OUT' : ''}`).join('; ')})`);
    return code;
  }
  if (cmd === 'parse') {
    const imp = runGodot(g.path, ['--headless', '--path', project, '--import'], { echo: false });
    if (judge('import', imp)) { process.stdout.write(imp.out); return 1; }
    const r = runGodot(g.path, ['--headless', '--path', project, '-s', 'res://tests/parse_all.gd', '--quit-after', '600'], { timeoutMs: 120000, echo: false });
    const code = judge('parse', r);
    if (code) process.stdout.write(r.out);
    return code;
  }
  if (cmd === 'frame') {
    const out = args[args.indexOf('frame') + 1];
    if (!out || out.startsWith('--')) throw new Error('usage: godot.mjs frame <out.png> [--frames N] [--resolution WxH]');
    const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
    const frames = Number(opt('--frames', '30'));
    const res = opt('--resolution', '1280x720');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-frame-'));
    try {
      const imp = runGodot(g.path, ['--headless', '--path', project, '--import'], { echo: false });
      if (judge('import', imp)) return 1;
      const r = await runGodotWindowed(g.path, ['--path', project, '--resolution', res, ...windowArgs(), '--write-movie', path.join(tmp, 'f.png'), '--fixed-fps', '60', '--quit-after', String(frames)]);
      const pngs = fs.readdirSync(tmp).filter((f) => f.endsWith('.png')).sort();
      if (!pngs.length) { console.log('godot frame: FAIL (Movie Maker wrote no PNG)'); return 1; }
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      fs.copyFileSync(path.join(tmp, pngs[pngs.length - 1]), path.resolve(out));
      console.log(`godot frame: wrote ${path.resolve(out)} (frame ${pngs.length} of ${pngs.length})`);
      return judge('frame', r);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  if (cmd === 'run') {
    const rest = args.includes('--') ? args.slice(args.indexOf('--') + 1) : [];
    return spawnSync(g.path, rest, { stdio: 'inherit', cwd: ROOT }).status ?? 1;
  }
  throw new Error(`unknown command ${cmd} (run with no arguments for help)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv).then((code) => process.exit(code), (e) => { console.log(`godot: ${e.message}`); process.exit(1); });
}
