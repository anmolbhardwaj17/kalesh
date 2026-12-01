// P2-010 perf: the GPU cost of the generated buildings (shells plus the area kit modules; budget perf_budgets.json
// world.gpuMs.generatedBuildings, 2.0 ms) and the frame's draw calls (2,500 at most, scenes.city warn) in the busiest
// pilot views: the Chandni Chowk 40 m view of the city perf base (look view city_busiest_40m) and a street-eye view along
// Chandni Chowk. The GPU is kept busy with the ballast (harness/bin/ballast.mjs method: under the 120 fps cap a light
// frame reads no cost); the cost is the frame with the buildings shown minus the frame with them hidden (stream
// layers: the shells and every module MultiMesh). Fails over either line.
// P2-108 perf window (harness/bin/perfwindow.mjs): before each pose it waits for a quiet machine (load at or under the
// kit.config.json limit) and measures the reference (the ballast alone at a fixed size) before and after the pairs; the
// cost is the median of 8 alternating pairs with the single largest dropped, printed with its spread, the load and the
// reference ratio. A pose that is not clean (load over the limit, or the reference over its quiet value by more than the
// allowed ratio) is printed and never passes or fails the budget; the draw call line is judged always.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const PAIRS = params.pairs ?? PW.config.pairs;
const BUDGET = params.budgetMs ?? 2.0;
const CALLS = params.drawCalls ?? 2500;
// the stream layers the A/B hides (P2-048: ['buildings_*_p*'] measures the small pieces alone, the sign boards among them)
const LAYERS = params.layers || ['buildings'];
// or an A/B of one shader parameter on those layers' materials instead of hiding them (P2-048 round 3: {name, on, off}:
// `shell_signs` 1 against 0 is the cost of the signs the kit shader draws on shell walls, at the densest setting)
const PARAM = params.param || null;
// or the material library's own A/B (P2-083): every library surface drawn (1) against the plain tone it replaced (0)
const LIBRARY = params.library || false;
// or the sun's shadow setup (P2-265): {on: {quality, atlas}, off: {quality, atlas}} through stream('shadow'); the cost is on
// minus off (the frame with `on` against the frame with `off`)
const SHADOW = params.shadow || null;
// or the heat shimmer pass (P2-356): {on, off} options of city('heat') (game/debug/heat_probe.gd): {shimmer: true} against
// {shimmer: false} is the pass, {variant: 'now'} against {variant: 'before'} the cost of a change to its shader
const HEAT = params.heat || null;
const poses = params.poses || [
  { id: 'busiest_40m', tp: [1093.5, 222.2, -4316.2], pos: [1120, 262, -4280], target: [1090, 222, -4320] },
  { id: 'chandni_street', tp: [982.0, 223.3, -4321.0], pos: [992.2, 224.9, -4323.3], target: [939.9, 226.7, -4322.1] },
];
// P2-155: params.scene runs the same A/B in a scene with no streamed city (the props test street, scene `props`):
// it loads that scene and the poses need no teleport
const SCENE = params.scene || null;
if (SCENE) {
  await D.load(SCENE);
  await S.until(() => D.state().scene === SCENE, { sim: 20, label: `the ${SCENE} scene is loaded` });
  await D.hud(false);
} else await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
// (P2-744, scenario city_buildings_busiest_sets) the scanned wall sets are loaded and read before anything is measured
if (params.sets) await S.until(() => ((D.state().world.buildings || {}).surfaceSets || {}).loaded, { sim: 300, label: 'the surface sets loaded (low priority pool work: behind the boot landmark builds on a loaded machine)' });
const next = (n, f) => {
  if (!(f > 0)) return Math.round(n * 1.5);
  if (f < 12) return Math.round(n * Math.min(3, Math.max(1.5, 15 / f)));
  if (f > 20) return Math.max(1, Math.round(n * (15 / f)));
  return null;
};
let n = 1200;
await D.bench('blank', { on: true });
try {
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
const median = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
// the same-run reference: the ballast alone (3D off) at the fixed reference size, frame p50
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
const out = { ballastN: n, pairsAsked: PAIRS, perfWindow: { limit: PW.config.quietLoad, refBallastN: REF_N, refKey: PW.config.refKey, quietRefMs: PW.config.quietRefMs, clean: true, poses: {} }, poses: {} };
const problems = [];
for (const p of poses) {
  // P2-296: a pose may name its own layers or parameter A/B (the per-kind cost profile of city_dressing_kinds: the same
  // camera with one kind's nodes hidden at a time); `same` reuses the previous pose's place (no teleport, no wait)
  const layers = p.layers || LAYERS;
  const param = p.param !== undefined ? p.param : PARAM;
  if (!SCENE && !p.same) {
    await D.teleport(p.tp);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 20, label: `${p.id}: tiles attached` });
  }
  // P2-054: the vehicle cost runs this with traffic (params.traffic {count, radius, seed}) put down round the pose and
  // layers ['Agent*'] (the traffic bodies)
  if (params.traffic) await D.traffic('start', { ...params.traffic, at: [p.tp[0], p.tp[2]] });
  await D.setCamera({ pos: p.pos, target: p.target });
  await S.waitSim(2);
  // (P2-761) a shader A/B (param.warm) draws both sides once before measuring, so no pair pays a pipeline compile
  if (param && param.warm) {
    for (const v of [param.off, param.on]) {
      await D.stream('layers', { param: { [param.name]: v }, of: layers, ...(param.extra || {}) });
      await D.perf(param.warm);
    }
  }
  const plain = await D.perf(1000);
  const b = D.state().world ? D.state().world.buildings : null;
  const quiet = await PW.waitQuiet();
  S.log(`${p.id}: perf window ${PW.text(quiet)}`);
  const loads = [quiet.load];
  const refBefore = await measureRef();
  const on = [];
  const off = [];
  const gpuOn = [];
  const gpuOff = [];
  // P2-296: the draw calls of the frame with the layers shown and hidden (the A/B's own count: a cost that the draw
  // calls carry, not the pixels, shows here)
  const callsOn = [];
  const callsOff = [];
  await D.bench('ballast', { n });
  try {
    for (let r = 0; r < PAIRS; r++) {
      loads.push(PW.load());
      for (const shown of r % 2 ? [false, true] : [true, false]) {
        if (SHADOW) await D.stream('shadow', shown ? SHADOW.on : SHADOW.off);
        else if (HEAT) await D.city('heat', shown ? HEAT.on : HEAT.off);
        else if (LIBRARY) await D.city('materials', { detail: shown ? 1 : 0, only: 'detail' });
        else if (param) await D.stream('layers', { param: { [param.name]: shown ? param.on : param.off }, of: layers, ...(param.extra || {}) });
        else await D.stream('layers', shown ? { show: layers } : { hide: layers });
        await D.perf(300);
        const w = await D.perf(1500);
        (shown ? on : off).push(w.frameMs?.p50);
        if (w.drawCalls != null) (shown ? callsOn : callsOff).push(w.drawCalls);
        if (w.gpuMs && w.gpuMs.p50 > 0) (shown ? gpuOn : gpuOff).push(w.gpuMs.p50);
      }
    }
  } finally {
    await D.bench('ballast', { n: 0 });
    if (SHADOW) await D.stream('shadow', SHADOW.on);
    else if (HEAT) await D.city('heat', HEAT.on);
    else if (LIBRARY) await D.city('materials', { detail: 1, only: 'detail' });
    else if (param) await D.stream('layers', { param: { [param.name]: param.on }, of: layers, ...(param.extra || {}) });
    else await D.stream('layers', { show: layers });
  }
  loads.push(PW.load());
  const refAfter = await measureRef();
  const pairs = on.map((v, i) => v - off[i]);
  const stats = PW.pairStats(pairs);
  const gpuStats = gpuOn.length === on.length ? PW.pairStats(gpuOn.map((v, i) => v - gpuOff[i])) : null;
  const cost = stats ? stats.ms : null;
  const gpuCost = gpuStats ? gpuStats.ms : null;
  const ms = gpuCost ?? cost;
  const refs = [refBefore, refAfter].filter((v) => v > 0);
  const st = gpuStats ?? stats;
  const win = PW.verdict({ loads, refMs: refs.length ? Math.max(...refs) : null, spread: st?.spread ?? null, minMs: st?.min ?? null, budget: BUDGET });
  const winRec = { ...win, costMs: ms, budgetMs: BUDGET, spread: (gpuStats ?? stats)?.spread ?? null, loadStart: quiet.loadStart, waitedMs: quiet.waitedMs, forced: quiet.forced, refBefore, refAfter, costShareOfRef: ms != null && win.refMs ? Math.round((ms / win.refMs) * 10000) / 10000 : null };
  out.perfWindow.poses[p.id] = winRec;
  if (!win.clean) out.perfWindow.clean = false;
  const calls = plain.drawCalls ?? plain.draws ?? null;
  out.poses[p.id] = { layers, costMs: cost, gpuCostMs: gpuCost, pairs: pairs.map((v) => Math.round(v * 1000) / 1000), pairStats: gpuStats ?? stats, drawCalls: calls, triangles: plain.triangles ?? null, frameOnP50: median(on), frameOffP50: median(off), drawCallsOn: callsOn.length ? median(callsOn) : null, drawCallsOff: callsOff.length ? median(callsOff) : null, window: winRec, buildings: b };
  const verdict = PW.judge({ ms, budget: BUDGET, clean: win.clean, label: `${p.id}: GPU cost` });
  out.poses[p.id].verdict = verdict.level;
  S.log(`${p.id}: ${PW.pairText(gpuStats ?? stats)}; ${PW.text(win)}; cost / ref ${winRec.costShareOfRef ?? '-'}; ${verdict.level === 'not_judged' ? 'NOT JUDGED' : verdict.level}`);
  S.log(p.id, out.poses[p.id]);
  if (params.traffic) out.poses[p.id].traffic = { count: (await D.traffic('info')).count, models: (await D.traffic('info')).models };
  await S.shot(`${params.shotPrefix || 'city_buildings_busiest'}_${p.id}`);
  if (params.traffic) await D.traffic('stop');
  if (verdict.level === 'fail') problems.push(`${p.id}: buildings GPU cost ${ms == null ? '-' : ms.toFixed(3)} ms (${PW.pairText(gpuStats ?? stats)}; ${PW.text(win)}), budget ${BUDGET} ms`);
  if (verdict.level === 'not_judged') (out.notJudged ||= []).push(`${verdict.message} (${win.reasons.join('; ')})`);
  if (calls != null && calls > CALLS) problems.push(`${p.id}: ${calls} draw calls, budget ${CALLS}`);
}
await D.setCamera(null);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
