// P2-330 perf: the GPU cost of the car bay's test row (car('row', {parked: 40, traffic: 16}): suv_mule's versions from
// game/vehicles/platform/pack_models.gd, 40 parked in MultiMesh bands with their shadow-only bands, 16 traffic bodies
// with mesh LODs) in the view bay_row, against the same view with the row hidden (car('rowshow')). Target 0.4 ms, the
// vehicles line of harness/design/VEHICLE_PLATFORM.md section 9. The perf window method of platform_exhaust_cost
// (harness/bin/perfwindow.mjs): a quiet machine is waited for, the reference measured before and after, the cost is
// the median of alternating pairs with the largest dropped, printed with its spread and the load. GPU times need the
// Vulkan driver on macOS (HARNESS_GODOT_ARGS="--rendering-driver vulkan"); under Metal the frame time pairs over the
// ballast are used. A number that is not clean is printed as not judged.
// P2-464: a platform body (params.car other than suv_mule) is judged against the mule row, not the absolute budget
// (decisions.md 2026-11-26 "Platform car row cost judged against the mule row"): after the body's row the script builds
// suv_mule's row on the same spots and measures it the same way in the same session and window, and the body passes at
// a cost ratio of 1.35 or less (perfwindow.mjs judgeRatio; params.maxRatio). The ratio is not judged when a load read
// around the two rows went over the quiet limit (6). The 0.4 ms line stays printed as the street target (P2-454), not
// judged; the mule row alone (platform_row_cost) is a record against it unless params.budgetMs names a gate.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const PAIRS = params.pairs ?? PW.config.pairs;
const TARGET = 0.4; // the street target of the vehicles line (P2-454), printed
const BUDGET = params.budgetMs ?? null; // an absolute gate only when a scenario names one
const CAR = params.car || 'suv_mule';
const MULE = 'suv_mule';
const AGAINST = params.against === false || CAR === MULE ? null : (params.against || MULE);
const MAX_RATIO = params.maxRatio ?? PW.ratioMax ?? 1.35;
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
let built = await D.car('row', { car: CAR, parked: 40, traffic: 16, copies: COPIES });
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
// one row's cost: PAIRS alternating pairs of the whole row, then (breakdown) the traffic bodies, the parked bands and
// (params.bands, P2-455) each parked band's colour and shadow-only parts, 4 pairs each
const measureRow = async (label, { breakdown: withBreakdown }) => {
  const on = [];
  const off = [];
  const gpuOn = [];
  const gpuOff = [];
  const breakdown = {};
  const rowLoads = [];
  await D.bench('ballast', { n });
  try {
    for (let r = 0; r < PAIRS; r++) {
      rowLoads.push(PW.load());
      for (const shown of r % 2 ? [false, true] : [true, false]) {
        await D.car('rowshow', { on: shown });
        await D.perf(300);
        const w = await D.perf(1500);
        (shown ? on : off).push(w.frameMs?.p50);
        if (w.gpuMs && w.gpuMs.p50 > 0) (shown ? gpuOn : gpuOff).push(w.gpuMs.p50);
      }
    }
    const BANDS = params.bands ? ['close', 'near', 'mid', 'far'].flatMap((b) => [`band:${b}:colour`, `band:${b}:shadow`]) : [];
    for (const kind of withBreakdown ? ['traffic', 'parked', ...BANDS] : []) {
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
      S.log(`${label} ${kind} alone: ${PW.pairText(breakdown[kind])}`);
    }
  } finally {
    await D.bench('ballast', { n: 0 });
    await D.car('rowshow', { on: true });
  }
  rowLoads.push(PW.load());
  loads.push(...rowLoads);
  const stats = PW.pairStats(on.map((v, i) => (v - off[i]) / K));
  const gpuStats = gpuOn.length === on.length && gpuOn.length > 0 ? PW.pairStats(gpuOn.map((v, i) => (v - gpuOff[i]) / K)) : null;
  const st = gpuStats ?? stats;
  const rawPairsMs = (gpuStats ? gpuOn.map((v, i) => v - gpuOff[i]) : on.map((v, i) => v - off[i])).map((v) => Math.round(v * 1000) / 1000);
  return { car: label, costMs: st ? st.ms : null, gpu: !!gpuStats, pairStats: st, frameStats: stats, rawPairsMs, breakdown, loads: rowLoads, loadMax: Math.max(...rowLoads.filter((v) => typeof v === 'number')) };
};
const rowInfo = (b) => ({ bands: b.bands, levelTris: b.levelTris });
const body = await measureRow(CAR, { breakdown: params.breakdown !== false });
body.row = rowInfo(built);
S.log(`${CAR} row: ${PW.pairText(body.pairStats)}, load max ${body.loadMax}`);
// the mule row on the same spots, in the same session and window (P2-464)
let mule = null;
if (AGAINST) {
  built = await D.car('row', { car: AGAINST, parked: 40, traffic: 16, copies: COPIES });
  await D.car('view', { name: 'bay_row' });
  await S.waitSim(1.0);
  mule = await measureRow(AGAINST, { breakdown: false });
  mule.row = rowInfo(built);
  S.log(`${AGAINST} row: ${PW.pairText(mule.pairStats)}, load max ${mule.loadMax}`);
}
loads.push(PW.load());
const refAfter = await measureRef();
const refs = [refBefore, refAfter].filter((v) => v > 0);
const refMs = refs.length ? Math.max(...refs) : null;
const st = body.pairStats;
const ms = body.costMs;
// the spread rule of the perf window (pairs noisier than the line judged are not clean): the line is the ratio line in
// ms when a mule row is measured, else the gate or the street target
const lineMs = mule && mule.costMs > 0 ? mule.costMs * MAX_RATIO : (BUDGET ?? TARGET);
const spreadOf = (r) => r?.pairStats ? { spread: r.pairStats.spread, minMs: r.pairStats.min } : { spread: null, minMs: null };
const win = PW.verdict({ loads, refMs, ...spreadOf(body), budget: lineMs });
const muleWin = mule ? PW.verdict({ loads, refMs, ...spreadOf(mule), budget: lineMs }) : null;
const clean = win.clean && (!muleWin || muleWin.clean);
const loadMax = Math.max(...loads.filter((v) => typeof v === 'number'));
let verdict;
if (mule) verdict = PW.judgeRatio({ ms, refMs: mule.costMs, maxRatio: MAX_RATIO, loadMax, clean, label: `bay_row ${CAR}`, refLabel: `${AGAINST} row` });
else if (BUDGET != null) verdict = PW.judge({ ms, budget: BUDGET, clean: win.clean, label: 'bay_row: the test row GPU cost' });
else verdict = { level: 'record', message: `bay_row ${CAR} ${ms == null ? '-' : ms.toFixed(3)} ms: a record, the reference row of the platform bodies` };
const targetText = `street target ${TARGET} ms (P2-454): ${ms == null ? '-' : ms.toFixed(3)} ms ${ms != null && ms <= TARGET ? 'under' : 'over'}, not judged here`;
const out = {
  costMs: ms, car: CAR, copies: K, gpu: body.gpu, row: body.row, rawPairsMs: body.rawPairsMs, pairStats: st, frameStats: body.frameStats, breakdown: body.breakdown,
  against: mule ? { car: AGAINST, costMs: mule.costMs, pairStats: mule.pairStats, rawPairsMs: mule.rawPairsMs, loadMax: mule.loadMax, row: mule.row, window: muleWin } : null,
  ratio: verdict.ratio ?? null, maxRatio: mule ? MAX_RATIO : null, budgetMs: BUDGET, targetMs: TARGET, loadMax, ballastN: n,
  window: { ...win, loadStart: quiet.loadStart, waitedMs: quiet.waitedMs, forced: quiet.forced, refBefore, refAfter }, verdict: verdict.level, message: verdict.message, loads,
};
// verify.mjs prints the perf window poses and these lines under the scenario, and tracks a window that is not clean
const rowLine = `ROW COST ${CAR}: ${ms == null ? '-' : ms.toFixed(3)} ms${mule ? `; ${AGAINST} row ${mule.costMs == null ? '-' : mule.costMs.toFixed(3)} ms; ratio ${verdict.ratio == null ? '-' : verdict.ratio.toFixed(2)} (line ${MAX_RATIO})` : ''}; load max ${loadMax.toFixed(1)} (quiet limit ${PW.config.quietLoad}); ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level.toUpperCase()}`;
const pose = (r, w) => ({ ...w, costMs: r.costMs, budgetMs: mule ? Math.round(lineMs * 1000) / 1000 : BUDGET, spread: r.pairStats?.spread ?? null, loadMax: r.loadMax });
out.perfWindow = { limit: PW.config.quietLoad, clean, poses: { [CAR]: pose(body, win), ...(mule ? { [AGAINST]: pose(mule, muleWin) } : {}) } };
out.notJudged = verdict.level === 'not_judged' ? [verdict.message] : [];
out.printLines = [rowLine, verdict.message, targetText];
S.log(`ROW COST ${CAR}: ${ms == null ? '-' : ms.toFixed(3)} ms${mule ? `; ${AGAINST} row ${mule.costMs == null ? '-' : mule.costMs.toFixed(3)} ms; ratio ${verdict.ratio == null ? '-' : verdict.ratio.toFixed(2)} (line ${MAX_RATIO})` : ''}; load max ${loadMax.toFixed(1)} (quiet limit ${PW.config.quietLoad}); ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level.toUpperCase()}`);
S.log(`  ${verdict.message}`);
S.log(`  ${targetText}`);
S.log(`  ${PW.text(win)}`);
S.log('row cost', out);
await S.shot('bay_row_cost');
if (verdict.level === 'fail') return S.failed(mule ? `row cost ratio: ${verdict.message}; ${PW.text(win)}` : `row GPU cost ${ms == null ? '-' : ms.toFixed(3)} ms (${PW.pairText(st)}; ${PW.text(win)}), budget ${BUDGET} ms`, out);
return S.ok(out);
