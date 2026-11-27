// P2-338 perf: the GPU cost of one car's engine smoke (black, the larger and denser: car('smoke', {fx: 2}), 24
// particles) in the car bay view bay_front34 with the body, against the same view with the smoke off (fx 0). Budget
// 0.05 ms. The perf window method of platform_exhaust_cost (harness/bin/perfwindow.mjs): a quiet machine waited for,
// the reference before and after, alternating pairs with the largest dropped, the load printed; COPIES more emitters on
// the same spot as the amplifier (one car's smoke is the pair over COPIES + 1). GPU times need the Vulkan driver on
// macOS (HARNESS_GODOT_ARGS="--rendering-driver vulkan"); a number that is not clean is printed as not judged.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const PAIRS = params.pairs ?? PW.config.pairs;
const BUDGET = params.budgetMs ?? 0.05;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
await D.car('block', { at: 'none' });
await S.waitSim(3.0);
await D.car('view', { name: 'bay_front34', body: true });
const next = (n, f) => {
  if (!(f > 0)) return Math.round(n * 1.5);
  if (f < 12) return Math.round(n * Math.min(3, Math.max(1.5, 15 / f)));
  if (f > 20) return Math.max(1, Math.round(n * (15 / f)));
  return null;
};
// GPU timestamps (Vulkan) read the bay's own GPU work directly: the ballast (there only to lift light frames over the
// 120 fps cap for the frame time pairs) would add its 15 ms of GPU time and its noise to every window, so it runs only
// when the driver gives no GPU time
const probe = await D.perf(600);
const GPU = !!(probe.gpuMs && probe.gpuMs.p50 > 0) && params.ballast !== true;
let n = GPU ? 0 : 1200;
if (!GPU) await D.bench('blank', { on: true });
if (!GPU) try {
  for (let i = 0; i < 6; i++) {
    await D.bench('ballast', { n });
    await D.perf(300);
    const nn = next(n, (await D.perf(700)).frameMs?.p50);
    if (nn == null) break;
    n = nn;
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.bench('blank', { on: false });
}
S.log('gpu timing', { gpu: GPU, sceneGpuMs: probe.gpuMs ? probe.gpuMs.p50 : null, ballastN: n });
const REF_N = PW.config.refBallastN;
const measureRef = async () => {
  await D.bench('blank', { on: true });
  try {
    await D.bench('ballast', { n: REF_N });
    await D.perf(300);
    return (await D.perf(1200)).frameMs?.p50 ?? null;
  } finally {
    await D.bench('ballast', { n: 0 });
    await D.bench('blank', { on: false });
  }
};
// the amplifier: COPIES more pictures at the tip follow the A/B, so the pairs measure COPIES + 1 effects and the cost of
// one is the pair over COPIES + 1 (its spread too); one effect alone is under the window's noise
const COPIES = params.copies ?? 9;
await D.car('smoke', { copies: COPIES, fx: 2 });
await S.waitSim(3.0);
const quiet = await PW.waitQuiet();
S.log(`perf window ${PW.text(quiet)}`);
const loads = [quiet.load];
const refBefore = await measureRef();
const on = [];
const off = [];
const gpuOn = [];
const gpuOff = [];
let shareAll = null;
const breakdown = {};
await D.bench('ballast', { n });
try {
  for (let r = 0; r < PAIRS; r++) {
    loads.push(PW.load());
    for (const shown of r % 2 ? [false, true] : [true, false]) {
      const e = await D.car('smoke', { fx: shown ? 2 : 0 });
      if (shown && !shareAll) shareAll = e;
      if (shown) await S.waitSim(2.5);
      await D.perf(300);
      const w = await D.perf(1500);
      (shown ? on : off).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (shown ? gpuOn : gpuOff).push(w.gpuMs.p50);
    }
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.car('smoke', { fx: -1, copies: 0 });
}
loads.push(PW.load());
const refAfter = await measureRef();
const K = COPIES + 1;
const stats = PW.pairStats(on.map((v, i) => (v - off[i]) / K));
const gpuStats = gpuOn.length === on.length && gpuOn.length > 0 ? PW.pairStats(gpuOn.map((v, i) => (v - gpuOff[i]) / K)) : null;
const st = gpuStats ?? stats;
const ms = st ? st.ms : null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
const win = PW.verdict({ loads, refMs: refs.length ? Math.max(...refs) : null, spread: st?.spread ?? null, minMs: st?.min ?? null, budget: BUDGET });
const verdict = PW.judge({ ms, budget: BUDGET, clean: win.clean, label: 'bay_front34: engine smoke GPU cost' });
const out = { costMs: ms, copies: K, gpu: !!gpuStats, rawPairsMs: (gpuStats ? gpuOn.map((v, i) => v - gpuOff[i]) : on.map((v, i) => v - off[i])).map((v) => Math.round(v * 1000) / 1000), budgetMs: BUDGET, pairStats: st, frameStats: stats, ballastN: n, window: { ...win, loadStart: quiet.loadStart, waitedMs: quiet.waitedMs, forced: quiet.forced, refBefore, refAfter }, verdict: verdict.level, smoke: shareAll, loads };
S.log(`bay_front34 smoke: ${PW.pairText(st)}; ${PW.text(win)}; ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level}`);
S.log('smoke cost', out);
await D.car('smoke', { fx: 2 });
await S.waitSim(2.5);
await S.shot('bay_front34_smoke_black');
await D.car('smoke', { fx: -1 });
if (verdict.level === 'fail') return S.failed(`smoke GPU cost ${ms == null ? '-' : ms.toFixed(3)} ms (${PW.pairText(st)}; ${PW.text(win)}), budget ${BUDGET} ms`, out);
return S.ok(out);
