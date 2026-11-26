// P2-330 perf: the GPU cost of the car bay's test row (car('row', {parked: 40, traffic: 16}): suv_mule's versions from
// game/vehicles/platform/pack_models.gd, 40 parked in MultiMesh bands with their shadow-only bands, 16 traffic bodies
// with mesh LODs) in the view bay_row, against the same view with the row hidden (car('rowshow')). Budget 0.4 ms, the
// vehicles line of harness/design/VEHICLE_PLATFORM.md section 9. The perf window method of platform_exhaust_cost
// (harness/bin/perfwindow.mjs): a quiet machine is waited for, the reference measured before and after, the cost is
// the median of alternating pairs with the largest dropped, printed with its spread and the load. GPU times need the
// Vulkan driver on macOS (HARNESS_GODOT_ARGS="--rendering-driver vulkan"); under Metal the frame time pairs over the
// ballast are used. A number that is not clean is printed as not judged.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const PAIRS = params.pairs ?? PW.config.pairs;
const BUDGET = params.budgetMs ?? 0.4;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
await D.car('block', { at: 'none' });
await S.waitSim(2.0);
// the amplifier: COPIES more rows on the same spots (each car drawn K times over: shaded again, as the depth test
// passes equal depths), so the pairs measure K rows and the cost of one is the pair over K: an upper bound
const COPIES = params.copies ?? 9;
const K = COPIES + 1;
const built = await D.car('row', { car: params.car || 'suv_mule', parked: 40, traffic: 16, copies: COPIES });
await D.car('view', { name: 'bay_row' });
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
const quiet = await PW.waitQuiet();
S.log(`perf window ${PW.text(quiet)}`);
const loads = [quiet.load];
const refBefore = await measureRef();
const on = [];
const off = [];
const gpuOn = [];
const gpuOff = [];
const breakdown = {};
await D.bench('ballast', { n });
try {
  for (let r = 0; r < PAIRS; r++) {
    loads.push(PW.load());
    for (const shown of r % 2 ? [false, true] : [true, false]) {
      await D.car('rowshow', { on: shown });
      await D.perf(300);
      const w = await D.perf(1500);
      (shown ? on : off).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (shown ? gpuOn : gpuOff).push(w.gpuMs.p50);
    }
  }
  // the traffic bodies and the parked bands alone (4 pairs each), printed for the record
  // params.bands (P2-455): each parked band alone, its colour and its shadow-only part apart
  const BANDS = params.bands ? ['close', 'near', 'mid', 'far'].flatMap((b) => [`band:${b}:colour`, `band:${b}:shadow`]) : [];
  for (const kind of params.breakdown === false ? [] : ['traffic', 'parked', ...BANDS]) {
    const d = [];
    for (let r = 0; r < 4; r++) {
      const pair = {};
      for (const shown of r % 2 ? [false, true] : [true, false]) {
        await D.car('rowshow', { on: shown, kind });
        await D.perf(300);
        const w = await D.perf(1200);
        pair[shown] = w.gpuMs && w.gpuMs.p50 > 0 ? w.gpuMs.p50 : w.frameMs?.p50;
      }
      d.push((pair[true] - pair[false]) / K);
    }
    breakdown[kind] = PW.pairStats(d);
    S.log(`${kind} alone: ${PW.pairText(breakdown[kind])}`);
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.car('rowshow', { on: true });
}
loads.push(PW.load());
const refAfter = await measureRef();
const stats = PW.pairStats(on.map((v, i) => (v - off[i]) / K));
const gpuStats = gpuOn.length === on.length && gpuOn.length > 0 ? PW.pairStats(gpuOn.map((v, i) => (v - gpuOff[i]) / K)) : null;
const st = gpuStats ?? stats;
const ms = st ? st.ms : null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
const win = PW.verdict({ loads, refMs: refs.length ? Math.max(...refs) : null, spread: st?.spread ?? null, minMs: st?.min ?? null, budget: BUDGET });
const verdict = PW.judge({ ms, budget: BUDGET, clean: win.clean, label: 'bay_row: the test row GPU cost' });
const out = { costMs: ms, copies: K, gpu: !!gpuStats, row: { bands: built.bands, levelTris: built.levelTris }, rawPairsMs: (gpuStats ? gpuOn.map((v, i) => v - gpuOff[i]) : on.map((v, i) => v - off[i])).map((v) => Math.round(v * 1000) / 1000), budgetMs: BUDGET, pairStats: st, frameStats: stats, ballastN: n, window: { ...win, loadStart: quiet.loadStart, waitedMs: quiet.waitedMs, forced: quiet.forced, refBefore, refAfter }, verdict: verdict.level, breakdown, loads };
S.log(`bay_row: ${PW.pairText(st)}; ${PW.text(win)}; ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level}`);
S.log('row cost', out);
await S.shot('bay_row_cost');
if (verdict.level === 'fail') return S.failed(`row GPU cost ${ms == null ? '-' : ms.toFixed(3)} ms (${PW.pairText(st)}; ${PW.text(win)}), budget ${BUDGET} ms`, out);
return S.ok(out);
