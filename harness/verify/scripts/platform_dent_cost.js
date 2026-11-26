// P2-336 perf: the GPU cost of 16 dents on the player's car (the Bichhoo's gentle-cut body, 200,000 to 300,000
// triangles with its wheels) in the car bay's chase view (bay_chase): car('dents', {fill: 16}) lays 16 deep dents round
// the body (half of them scraped), then the A/B is the same field drawn (dent_n 16) against skipped (dent_n 0,
// car('dents', {on})). Budget 0.45 ms (P2-465: was 0.05; the 1, 4 and 16 dent numbers are in decisions.md).
// The perf window method of platform_exhaust_cost (harness/bin/perfwindow.mjs): a quiet machine is waited for, the
// reference measured before and after, the cost is the median of the alternating pairs with the largest dropped,
// printed with its spread, the load and the reference ratio. GPU times need the Vulkan driver on macOS
// (HARNESS_GODOT_ARGS="--rendering-driver vulkan"); under Metal the frame time pairs over the ballast are used. The
// amplifier: COPIES more copies of the body mesh on the same material at the body (car('dents', {copies})), so the
// pairs measure COPIES + 1 bodies and the cost of one is the pair over COPIES + 1.
// P2-465: params.fills (a list, e.g. [1, 4, 16]) measures each count of dents in turn (its own A/B pairs, the count
// printed as `fills`). The breakdown runs on the last only.
// P2-467 (decisions.md 2026-11-26 "Dent cost line"): params.budgets ({count: ms}, e.g. {"4": 0.30, "16": 0.55}) judges
// each count that has a line on its own pairs in the same window; the last count's line is budgetMs when budgets has
// none for it. Any count over its line in a clean window fails.
// params: {car (default suv_bichhoo), pairs, budgetMs (0.55), budgets, copies (7), ballast, fill (16), fills}.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const CAR = params.car || 'suv_bichhoo';
const PAIRS = params.pairs ?? PW.config.pairs;
const BUDGET = params.budgetMs ?? 0.55;
const BUDGETS = params.budgets && typeof params.budgets === 'object' ? params.budgets : {};
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const use = await D.vehicle('use', { id: CAR });
if (!use || use.ok === false) return S.failed(`vehicle('use') did not take ${CAR}`);
await D.car('block', { at: 'none' });
await S.waitSim(3.0);
await D.car('view', { name: 'bay_chase', body: true });
const COPIES = params.copies ?? 7;
const FILLS = Array.isArray(params.fills) && params.fills.length ? params.fills : [params.fill ?? 16];
const FILL = FILLS[FILLS.length - 1];
let fill = await D.car('dents', { fill: FILL, copies: COPIES, on: true });
const bd = await D.car('body');
const packTris = bd && bd.check && bd.check.stats ? bd.check.stats.tris : null;
S.log('dents', { fill, packTris, bodyMeshTris: fill.bodyTris });
const next = (n, f) => {
  if (!(f > 0)) return Math.round(n * 1.5);
  if (f < 12) return Math.round(n * Math.min(3, Math.max(1.5, 15 / f)));
  if (f > 20) return Math.max(1, Math.round(n * (15 / f)));
  return null;
};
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
const fills = {};
await D.bench('ballast', { n });
try {
  for (const F of FILLS) {
    fill = await D.car('dents', { fill: F, on: true, view: 0 });
    const fOn = [];
    const fOff = [];
    const fgOn = [];
    const fgOff = [];
    for (let r = 0; r < PAIRS; r++) {
      loads.push(PW.load());
      for (const shown of r % 2 ? [false, true] : [true, false]) {
        await D.car('dents', { on: shown });
        await D.perf(300);
        const w = await D.perf(1500);
        (shown ? fOn : fOff).push(w.frameMs?.p50);
        if (w.gpuMs && w.gpuMs.p50 > 0) (shown ? fgOn : fgOff).push(w.gpuMs.p50);
      }
    }
    const fs = fgOn.length === fOn.length && fgOn.length > 0 ? PW.pairStats(fgOn.map((v, i) => (v - fgOff[i]) / (COPIES + 1))) : PW.pairStats(fOn.map((v, i) => (v - fOff[i]) / (COPIES + 1)));
    fills[F] = { ...fs, gpu: fgOn.length === fOn.length && fgOn.length > 0, dents: fill.count };
    S.log(`${F} dents: ${PW.pairText(fs)} (load ${PW.load()})`);
    if (F === FILL) {
      on.push(...fOn);
      off.push(...fOff);
      gpuOn.push(...fgOn);
      gpuOff.push(...fgOff);
    }
  }
  // the vertex block and the pixel block apart (4 pairs each; the budget is judged on both together)
  for (const [name, view] of params.breakdown === false ? [] : (params.views || [['pixels', 4], ['pixel slope only', 20], ['pixel fetch only', 52], ['vertices', 8], ['vertex fetch no move', 9], ['neither', 12]])) {
    const d = [];
    for (let r = 0; r < 4; r++) {
      const pair = {};
      for (const shown of r % 2 ? [false, true] : [true, false]) {
        await D.car('dents', { on: shown, view: shown ? view : 0 });
        await D.perf(300);
        const w = await D.perf(1200);
        pair[shown] = w.gpuMs && w.gpuMs.p50 > 0 ? w.gpuMs.p50 : w.frameMs?.p50;
      }
      d.push((pair[true] - pair[false]) / (COPIES + 1));
    }
    breakdown[name] = PW.pairStats(d);
    S.log(`${name} alone: ${PW.pairText(breakdown[name])}`);
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.car('dents', { copies: 0, on: true, view: 0 });
}
loads.push(PW.load());
const refAfter = await measureRef();
const K = COPIES + 1;
const stats = PW.pairStats(on.map((v, i) => (v - off[i]) / K));
const gpuStats = gpuOn.length === on.length && gpuOn.length > 0 ? PW.pairStats(gpuOn.map((v, i) => (v - gpuOff[i]) / K)) : null;
const stt = gpuStats ?? stats;
const ms = stt ? stt.ms : null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
const win = PW.verdict({ loads, refMs: refs.length ? Math.max(...refs) : null, spread: stt?.spread ?? null, minMs: stt?.min ?? null, budget: BUDGETS[FILL] ?? BUDGET });
const verdict = PW.judge({ ms, budget: BUDGETS[FILL] ?? BUDGET, clean: win.clean, label: `bay_chase: ${FILL} dents GPU cost` });
// each other count with a line, judged in the same window (its own spread and smallest pair)
const lines = {};
for (const F of FILLS) {
  const b = F === FILL ? (BUDGETS[F] ?? BUDGET) : BUDGETS[F];
  if (b == null || !fills[F]) continue;
  const fs = fills[F];
  const w = F === FILL ? win : PW.verdict({ loads, refMs: refs.length ? Math.max(...refs) : null, spread: fs.spread ?? null, minMs: fs.min ?? null, budget: b });
  const v = F === FILL ? verdict : PW.judge({ ms: fs.ms, budget: b, clean: w.clean, label: `bay_chase: ${F} dents GPU cost` });
  lines[F] = { ms: fs.ms, budgetMs: b, clean: w.clean, verdict: v.level };
  S.log(`${F} dents: ${fs.ms == null ? '-' : fs.ms.toFixed(3)} ms against ${b} ms, ${w.clean ? 'clean' : 'not clean'}: ${v.level === 'not_judged' ? 'NOT JUDGED' : v.level} (load max ${Math.max(...loads.filter((l) => l != null))})`);
}
const out = { car: CAR, costMs: ms, bodies: K, gpu: !!gpuStats, rawPairsMs: (gpuStats ? gpuOn.map((v, i) => v - gpuOff[i]) : on.map((v, i) => v - off[i])).map((v) => Math.round(v * 1000) / 1000), budgetMs: BUDGET, pairStats: stt, frameStats: stats, ballastN: n, window: { ...win, loadStart: quiet.loadStart, waitedMs: quiet.waitedMs, forced: quiet.forced, refBefore, refAfter }, verdict: verdict.level, lines, breakdown, fills, loads, bodyTris: fill.bodyTris, packTris };
S.log(`bay_chase: ${PW.pairText(stt)}; ${PW.text(win)}; ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level}`);
S.log('dent cost', out);
await D.frames(4);
await S.shot('p2336_dent_cost_bay_chase');
const over = Object.entries(lines).filter(([, l]) => l.verdict === 'fail');
if (over.length) return S.failed(over.map(([F, l]) => `${F} dents GPU cost ${l.ms == null ? '-' : l.ms.toFixed(3)} ms, line ${l.budgetMs} ms`).join('; ') + ` (${PW.text(win)})`, out);
return S.ok(out);
