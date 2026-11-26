// P2-163: the frame cost of the golden street (block PD-01, GOLDEN_STREET.md section 6 row 15) at its ten fixed views
// (section 7, the poses of golden_pd01_views.js) in the light the game starts with (--time=15, 19 or 22) and with life
// on (traffic=on, people=on in the scenario query). At each view: a plain 3 s window (cpu p95, frame interval p95, fps,
// draw calls, triangles) and the GPU cost at full clock by the ballast method (harness/bin/ballast.mjs: a frame with the
// scene and the ballast minus the ballast alone, p95; Metal has no GPU timer). The view's frame p95 is the larger of the
// cpu p95 and that GPU cost (perfgate.mjs). Budget: p95 10.0 ms warn, 12.0 fail, fps floor 55, city draw calls warn
// 2,500, fail 3,500. P2-108/P2-309 perf window: the load is read around every view and the same-run reference (the
// ballast alone at the fixed size) is measured at the start and the end; a view that is not clean is printed and never
// fails (notJudged). Measures only: no shot rules, no pipeline change. params: {only: [view names], windowMs (3000),
// views: [[name, x, z, heading, height m, drop m]] in place of the ten (P2-441: the fort's night views; drop lowers the
// target 40 m ahead by that many metres, a view from over the walls looking down)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const VIEWS = P.views || [
  // [name, x, z, heading, camera height m] (GOLDEN_STREET.md section 7, the same as golden_pd01_views.js)
  ['pd01_top', 1341.6, -4232.8, -1, 320],
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_market_fp_s', 1323.8, -4287.8, 190, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
  ['pd01_chowk_mouth_w', 1313.6, -4304.8, 274, 1.7],
  ['pd01_chowk_to_fort', 1281.6, -4306.8, 94, 1.7],
  ['pd01_to_lahori', 1349.6, -4307.8, 84, 1.7],
  ['pd01_fortside_to_market', 1340.6, -4229.8, 275, 1.7],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7],
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4],
];
const WARN = P.warnMs ?? 10.0;
const FAIL = P.failMs ?? 12.0;
const FPS_FLOOR = P.fpsFloor ?? 55;
const CALLS = P.drawCalls ?? { warn: 2500, fail: 3500 };
const WIN = P.windowMs ?? 3000;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
// the ballast size: a frame with no 3D takes 12 to 20 ms (ballast.mjs calibrateBallast)
let n = 1200;
await D.bench('blank', { on: true });
try {
  for (let i = 0; i < 6; i++) {
    await D.bench('ballast', { n });
    await D.perf(300);
    const f = (await D.perf(700)).frameMs?.p50;
    const nn = !(f > 0) ? Math.round(n * 1.5) : f < 12 ? Math.round(n * Math.min(3, Math.max(1.5, 15 / f))) : f > 20 ? Math.max(1, Math.round(n * (15 / f))) : null;
    if (nn == null) break;
    n = nn;
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.bench('blank', { on: false });
}
const blankAt = async (size, ms) => {
  await D.bench('blank', { on: true });
  try {
    await D.bench('ballast', { n: size });
    await D.perf(400);
    return await D.perf(ms);
  } finally {
    await D.bench('ballast', { n: 0 });
    await D.bench('blank', { on: false });
  }
};
const refBefore = (await blankAt(PW.config.refBallastN, 1200)).frameMs?.p50 ?? null;
const out = { light, hour, ballastN: n, budget: { warnMs: WARN, failMs: FAIL, fpsFloor: FPS_FLOOR, drawCalls: CALLS }, views: {}, perfWindow: { limit: PW.config.quietLoad, refKey: PW.config.refKey, quietRefMs: PW.config.quietRefMs, refBefore, clean: true, poses: {} } };
const problems = [];
const warns = [];
const notJudged = [];
const loadsAll = [];
for (const [name, x, z, heading, h, drop] of VIEWS) {
  if (P.only && !P.only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = heading < 0 ? 0 : Math.sin(rad);
  const fz = heading < 0 ? 0 : -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.06], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5 - (drop || 0), z + fz * 40] });
  await S.waitSim(2);
  const quiet = await PW.waitQuiet();
  const loads = [quiet.load];
  const plain = await D.perf(WIN);
  loads.push(PW.load());
  await D.bench('ballast', { n });
  let busy;
  try { await D.perf(500); busy = await D.perf(WIN); } finally { await D.bench('ballast', { n: 0 }); }
  const blank = await blankAt(n, 1200);
  loads.push(PW.load());
  loadsAll.push(...loads);
  const gpuCostP95 = num(busy.frameMs?.p95) && num(blank.frameMs?.p95) ? r2(busy.frameMs.p95 - blank.frameMs.p95) : null;
  const gpuCostP50 = num(busy.frameMs?.p50) && num(blank.frameMs?.p50) ? r2(busy.frameMs.p50 - blank.frameMs.p50) : null;
  const cpuP95 = r2(plain.cpuMs?.p95);
  const p95 = num(gpuCostP95) && gpuCostP95 > (cpuP95 ?? 0) ? gpuCostP95 : cpuP95;
  const bound = p95 === gpuCostP95 && num(gpuCostP95) ? 'gpu' : 'cpu';
  const calls = plain.drawCalls ?? null;
  const win = PW.verdict({ loads });
  const row = { p95Ms: p95, bound, cpuP95Ms: cpuP95, gpuCostP95Ms: gpuCostP95, gpuCostP50Ms: gpuCostP50, frameIntervalP95Ms: r2(plain.frameMs?.p95), frameIntervalMaxMs: r2(plain.frameMs?.max), avgFps: r2(plain.avgFps), drawCalls: calls, drawCallsAvg: plain.drawCallsAvg ?? null, triangles: plain.triangles ?? null, forcedDraws: plain.forcedDraws ?? null, loadMax: win.loadMax, clean: win.clean, reasons: win.reasons };
  let level = 'ok';
  if (num(p95) && p95 > FAIL) level = 'fail';
  else if (num(plain.avgFps) && plain.avgFps < FPS_FLOOR) level = 'fail';
  else if (num(p95) && p95 > WARN) level = 'warn';
  if (num(calls) && calls > CALLS.fail) { problems.push(`${name}: ${calls} draw calls, fail ${CALLS.fail}`); row.callsLevel = 'fail'; }
  else if (num(calls) && calls > CALLS.warn) { warns.push(`${name}: ${calls} draw calls over the warn ${CALLS.warn}`); row.callsLevel = 'warn'; }
  row.level = level === 'ok' ? 'ok' : !win.clean ? 'not_judged' : level;
  out.views[name] = row;
  out.perfWindow.poses[name] = { ...win, costMs: p95, budgetMs: FAIL };
  if (!win.clean) out.perfWindow.clean = false;
  const text = `${name}_${light}: p95 ${p95 ?? '-'} ms (${bound}; cpu ${cpuP95 ?? '-'}, gpu cost ${gpuCostP95 ?? '-'}), ${row.avgFps ?? '-'} fps, ${calls ?? '-'} calls, ${row.triangles != null ? Math.round(row.triangles / 1000) + 'k' : '-'} tris; ${PW.text(win)}; ${row.level}`;
  S.log(text);
  if (row.level === 'fail') problems.push(text);
  else if (row.level === 'warn') warns.push(text);
  else if (row.level === 'not_judged') notJudged.push(`${text}: not judged (${win.reasons.join('; ')})`);
}
const refAfter = (await blankAt(PW.config.refBallastN, 1200)).frameMs?.p50 ?? null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
const whole = PW.verdict({ loads: loadsAll, refMs: refs.length ? Math.max(...refs) : null });
out.perfWindow.refAfter = refAfter;
out.perfWindow.whole = whole;
if (!whole.clean) {
  out.perfWindow.clean = false;
  // a shared GPU (the reference over its ratio) makes every view of the run not judged
  for (const [name, row] of Object.entries(out.views)) if (row.level === 'fail' || row.level === 'warn') { row.level = 'not_judged'; notJudged.push(`${name}: not judged (${whole.reasons.join('; ')})`); }
  for (let i = problems.length - 1; i >= 0; i--) if (!/draw calls/.test(problems[i])) problems.splice(i, 1);
}
const vals = Object.values(out.views).map((v) => v.p95Ms).filter(num);
out.worstP95Ms = vals.length ? Math.max(...vals) : null;
out.medianP95Ms = vals.length ? vals.slice().sort((a, b) => a - b)[vals.length >> 1] : null;
out.warnings = warns;
if (notJudged.length) out.notJudged = notJudged;
await D.setCamera(null);
S.log(`${light}: worst p95 ${out.worstP95Ms} ms, median ${out.medianP95Ms} ms over ${vals.length} views; reference ${refBefore} / ${refAfter} ms; ${PW.text(whole)}`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
