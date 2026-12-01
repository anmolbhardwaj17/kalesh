#!/usr/bin/env node
// Ad hoc screenshots and play-throughs of the game. Read the resulting PNGs with the Read tool. kit.config.json "target"
// picks the driver (driver.mjs): godot launches the pinned Godot windowed (godotdriver.mjs), web serves the build in Chromium.
import fs from 'node:fs';
import path from 'node:path';
import { PATHS, R, parseArgs, config } from './lib.mjs';
import { npmRun } from './browser.mjs';
import { loadDriver } from './driver.mjs';
import { bootWithRetry } from './bootretry.mjs';
import { judgeFence, otherGodots } from './fencewarn.mjs';
import { perfWindowConfig, readLoad } from './perfwindow.mjs';
import { readZones, zoneLine } from './zones.mjs';

const HELP = `shoot.mjs: screenshots of the game (target godot: the pinned Godot, windowed, with -- --debug --verify;
target web: serves the build folder, public/ first for new assets)

  --build                 run npm run build first (godot: the headless import; otherwise uses the existing build)
  --args "--scene=x --lockstep"              godot: extra game args after -- (docs/GAME_HOOKS.md "Args")
  --query "a=1&b"         godot: page params as game args (--a=1 --b); web: use --url
  --url "<path?query>"    web: page to open (default "index.html?<pageQuery from kit.config.json>")
  --play                  web: open /play/ on the dashboard instead (http://localhost:<port>/play/)
  --load L01 [--opts '{"checkpoint":1}']     window.__game.debug.load(id, opts)  (a level, scene or milestone)
  --teleport "x,y,z" | anchor_name           window.__game.debug.teleport(...)
  --camera "x,y,z;tx,ty,tz" | pose_name      window.__game.debug.setCamera(...) (applied after --keys)
  --quality low|medium|high                  the start preset (godot --quality=<q>; web &quality=<q>)
  --hud off                                  window.__game.debug.hud(false)
  --wait 1500             ms to wait before the first shot (default 1200)
  --input "move:0,1:1500 jump:1:100"         action:value[:holdMs] via debug.input (space separated; number, true/false or "x,y")
  --keys "KeyW:1500 Space Enter"             web: raw keyboard: key[:holdMs] (godot: use --input)
  --eval "<js expression>"                   run in the page (several: separate with ';;')
  --script harness/verify/scripts/x.js       a page-side script (async function body, returns {ok, reason, log}); may call await window.__shot(name)
  --params '{"shots":true}'                 with --script: its window.__scriptParams (JSON), as a scenario step's params
  --frames 4 --every 500  a sequence of shots (animation checks)
  --out name              file name (default shot_<time>) -> harness/reports/shots/<name>.png
  --size 1280x720 | --headed | --dpr 2     (--headed and --dpr: web only)
  --warm                  godot: use the warm game of this checkout (harness/bin/warmgame.mjs, P2-483): the first call
                          boots it, later calls with the same args, size and game files reset it instead of booting
                          (about 1 s, not a boot and a city load); a refused game (other args, game/ changed, busy) is
                          restarted or the call runs cold, and the line "warm:" says which. HARNESS_WARM=1 does the same.
  --zone PD-01            the zone the shot shows (harness/data/zones.json, P2-138): its state, blockout or final, is
                          printed with the shots; an id that is not a zone stops before the boot
Order: --load, --teleport, --keys, --camera, --hud, --script, --eval, --wait, --input, shots.
Prints the screenshot paths, console errors, debug.state() and "times:" (ready, steps, shots, close and total, in s). Hook contract: docs/GAME_HOOKS.md.`;

const args = parseArgs(process.argv.slice(2));
if (process.argv.length <= 2 || args.help) { console.log(HELP); process.exit(0); }
const CFG = config();
const DRV = await loadDriver(CFG);
const GODOT = DRV.kind === 'godot';
const str = (v) => (v === undefined || v === true ? undefined : String(v));
// P2-138: the zone the shot shows, checked before the game boots.
const ZONE = str(args.zone) ? zoneLine(readZones(), str(args.zone)) : null;
if (str(args.zone) && !ZONE) { console.log(`--zone ${args.zone} is not a zone of harness/data/zones.json (node harness/bin/zones.mjs list)`); process.exit(2); }

async function main() {
  const tLock0 = process.uptime();
  await (await import('./heavylock.mjs')).acquire('shoot');
  const tLock = process.uptime() - tLock0;
  if (args.build) { const b = npmRun('build'); if (!b.ok) { console.log(`build failed:\n${b.tail}`); process.exit(1); } }
  const built = GODOT ? R(CFG.buildDir) : R(CFG.buildDir, 'index.html');
  if ((GODOT || !args.play) && !fs.existsSync(built)) { console.log(`${CFG.buildDir}${GODOT ? '' : '/index.html'} missing: run with --build`); process.exit(1); }
  const [w, h] = String(args.size || '1280x720').split('x').map(Number);
  const server = args.play || GODOT ? null : await DRV.startServer();
  const { browser, gl } = await DRV.launch({ headed: !!args.headed });
  let target;
  if (GODOT) target = { quality: str(args.quality), query: str(args.query), args: (str(args.args) || '').split(/\s+/).filter(Boolean) };
  else {
    const base = args.play ? `http://localhost:${CFG.dashboardPort}/play/` : server.url;
    target = base + (str(args.url) ? str(args.url).replace(/^\//, '') : `index.html?${CFG.pageQuery}`);
    if (str(args.quality)) target += `${target.includes('?') ? '&' : '?'}quality=${encodeURIComponent(str(args.quality))}`;
  }
  // P2-483: --warm (or HARNESS_WARM=1) uses the checkout's warm game; a refused one runs cold and says why
  let warm = null;
  if (GODOT && (args.warm || process.env.HARNESS_WARM === '1')) {
    const { warmPage } = await import('./warmgame.mjs');
    const { specArgs, engineArgs } = await import('./godotdriver.mjs');
    const spec = {
      binary: browser.binary, project: process.env.HARNESS_GODOT_PROJECT || CFG.godot?.project || 'game', projectDir: process.env.HARNESS_GODOT_PROJECT || '',
      extra: [...specArgs(target), ...target.args], engineExtra: engineArgs(), size: [w, h],
      show: process.env.HARNESS_SHOW_WINDOW || '', exported: process.env.HARNESS_EXPORTED_APP || '',
    };
    warm = spec.exported ? { cold: 'an exported app (HARNESS_EXPORTED_APP) runs cold' } : await warmPage(DRV, browser, spec, { gameDir: spec.projectDir || R(spec.project) });
    console.log(warm.cold ? `warm: cold, ${warm.cold}` : `warm: ${warm.warm.action}${warm.warm.reason ? ` (${warm.warm.reason})` : ''}, start ${(warm.warm.startMs / 1000).toFixed(1)} s, reset ${(warm.warm.resetMs / 1000).toFixed(1)} s${warm.warm.action === 'use' ? (warm.warm.soft ? ' (soft)' : ' (full)') : ''}`);
    if (warm.cold) warm = null;
  }
  // a hung boot (P2-216) is sampled into harness/reports/boot_hangs/ and booted once more (bootretry.mjs)
  const loadBefore = readLoad();
  const { page, log, ready, bootRetry } = warm || await bootWithRetry(DRV, () => DRV.openPage(browser, target, { width: w, height: h, dpr: str(args.dpr) ? Number(args.dpr) : 1 }), { label: `shoot-${str(args.out) || 'shot'}` });
  const tReady = process.uptime();
  const { debugCall, runStep } = DRV;
  const ctx = { page, shotsDir: PATHS.shots, shots: [], perf: null };
  const problems = [];
  const step = async (s) => { const r = await runStep(ctx, s); if (!r.ok) problems.push(r.error); else if (s.eval) console.log(`eval ${s.eval} => ${JSON.stringify(r.value) ?? 'undefined'}`); return r; };
  const xyz = (v) => v.split(',').map(Number);
  try {
    if (!ready.ok) problems.push(ready.reason);
    else {
      if (str(args.load)) await step({ call: 'load', args: [str(args.load), str(args.opts) ? JSON.parse(str(args.opts)) : {}], timeout: 90000 });
      if (str(args.teleport)) await step({ call: 'teleport', args: [str(args.teleport).includes(',') ? xyz(str(args.teleport)) : str(args.teleport)] });
      if (str(args.keys)) for (const tok of str(args.keys).split(/\s+/).filter(Boolean)) { const [key, ms] = tok.split(':'); await step(ms ? { hold: key, ms: Number(ms) } : { key }); }
      if (str(args.camera)) {
        const c = str(args.camera);
        await step({ call: 'setCamera', args: [c.includes(';') ? (() => { const [p, t] = c.split(';').map(xyz); return { pos: p, target: t }; })() : c] });
      }
      if (args.hud === 'off') await step({ call: 'hud', args: [false] });
      if (str(args.script)) {
        const r = await step({ script: str(args.script), timeout: Number(args.scriptTimeout || 180000), ...(str(args.params) ? { params: JSON.parse(str(args.params)) } : {}) });
        console.log(`script ${args.script}: ${r.ok ? 'ok' : 'FAIL ' + r.error}${r.value?.log ? '\n' + r.value.log.join('\n') : ''}`);
      }
      if (str(args.eval)) for (const e of str(args.eval).split(';;')) await step({ eval: e });
      await page.waitForTimeout(Number(args.wait || 1200));
      if (str(args.input)) for (const tok of str(args.input).split(/\s+/).filter(Boolean)) {
        const [action, value, ms] = tok.split(':');
        const v = value === undefined ? 1 : value === 'true' ? true : value === 'false' ? false : value.includes(',') ? xyz(value) : Number(value);
        await step({ input: action, value: v, ms: ms ? Number(ms) : 0 });
      }
    }
    const tSteps = process.uptime();
    const name = str(args.out) || `shot_${new Date().toISOString().replace(/[:.]/g, '-')}`;
    const frames = Number(args.frames || 1);
    for (let i = 0; i < frames; i++) { await step({ shot: frames > 1 ? `${name}_${i + 1}` : name }); if (i < frames - 1) await page.waitForTimeout(Number(args.every || 500)); }
    const st = await debugCall(page, 'state', [], 5000);
    const tShots = process.uptime();
    await page.close(); // a Godot run's last output lines (errors at quit) reach the log on close
    // P2-759: a Metal fence timeout under load is a counted load warning, at a quiet load an error (fencewarn.mjs)
    const fence = judgeFence(log, { loads: [loadBefore, readLoad()], others: otherGodots(), quietLoad: perfWindowConfig().quietLoad });
    const tEnd = process.uptime();
    const f = (x) => x.toFixed(1);
    console.log(`times: lock wait ${f(tLock)} s, ready ${f(tReady)} s (${f(tReady - tLock)} s without the lock wait), steps ${f(tSteps - tReady)} s, shots ${f(tShots - tSteps)} s, close ${f(tEnd - tShots)} s, total ${f(tEnd)} s (${warm ? `warm ${warm.warm.action}` : 'cold'})`);
    console.log(`${GODOT ? 'driver: godot,' : 'webgl:'} ${gl.renderer}${gl.software ? ' (software)' : ''}`);
    console.log(`screenshots:\n${ctx.shots.map((s) => '  ' + s).join('\n')}`);
    if (ZONE) console.log(`zone: ${ZONE}`);
    console.log(`state: ${st.ok ? JSON.stringify(st.value) : st.error}`);
    if (bootRetry) console.log(`boot retried once: ${bootRetry.reason}${bootRetry.sample ? ` (main thread sample ${bootRetry.sample}: ${bootRetry.mainThread || '?'})` : ''}`);
    if (fence) console.log(`load warnings: ${fence.loaded ? fence.count : 0} (${fence.line})`);
    console.log(`console errors: ${log.errors.length}${log.errors.length ? '\n' + log.errors.slice(0, 10).map((e) => '  ' + e.text).join('\n') : ''}`);
    if (log.failedRequests.length) console.log(`failed requests:\n${[...new Set(log.failedRequests)].slice(0, 10).map((r) => '  ' + r).join('\n')}`);
    if (problems.length) console.log(`problems:\n${problems.map((p) => '  ' + p).join('\n')}`);
  } finally { await page.close().catch(() => undefined); await browser.close(); await server?.close(); }
  process.exitCode = problems.length || log.errors.length ? 1 : 0;
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
