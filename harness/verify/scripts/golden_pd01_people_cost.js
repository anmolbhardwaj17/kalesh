// P2-162 perf: the cost of the people of the golden street (GOLDEN_STREET.md section 6 rows 11 and 15: people 0.6 ms
// GPU or less for about 120 on a light rig; the sim's own time per tick is printed with it). GPU: the frame with the
// people drawn minus the frame with them hidden (stream('layers', {hide: ['people', 'animals']})), the ballast method
// of city_lamps_cost.js (harness/bin/ballast.mjs), the median of 4 alternating pairs, in three fixed views of section
// 7. CPU: people('info').tickUs (the whole tick of game/ai/people.gd: walking, the hour's reconcile, the bodies'
// writes), average and p95 over the last 240 ticks, read before the ballast goes on (under it the same tick reads
// about twice as long: the frame is 15 ms and several ticks run back to back). Budget: the people line.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const BUDGET = params.budgetMs ?? 0.6;
let out_wake = null;
const CPU_BUDGET_US = params.cpuBudgetUs ?? 1000;
const poses = params.poses || [
  ['pd01_market_fp_n', 1306.5, -4187.8, 10],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274],
  ['pd01_to_lahori', 1349.6, -4307.8, 84],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport([poses[0][1], 0, poses[0][2] + 14]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
let info = null;
await S.until(async () => { info = await D.people('info'); return info && info.ready; }, { sim: 40, label: 'the people zone is awake' });
out_wake = info.wakeMs;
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
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
const LAYERS = ['people', 'animals'];
const ab = async () => {
  const fa = [], fb = [], ga = [], gb = [];
  for (let r = 0; r < 4; r++) {
    for (const on of r % 2 ? [false, true] : [true, false]) {
      await D.stream('layers', on ? { show: LAYERS } : { hide: LAYERS });
      await D.perf(400);
      const w = await D.perf(1500);
      (on ? fa : fb).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (on ? ga : gb).push(w.gpuMs.p50);
    }
  }
  const frame = median(fa.map((v, i) => v - fb[i]));
  const gpu = ga.length === fa.length ? median(ga.map((v, i) => v - gb[i])) : null;
  return { ms: r3(gpu ?? frame), frameMs: r3(frame), gpuMs: r3(gpu), pairs: fa.map((v, i) => r3(v - fb[i])) };
};
const out = { ballastN: n, light: info.light, wakeMs: out_wake, poses: {} };
S.log(`PEOPLE WAKE ${JSON.stringify(out_wake)}`);
const problems = [];
for (const [name, x, z, heading] of poses) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + 1.7, z], target: [x + fx * 40, y + 2.2, z + fz * 40] });
  // the sim's own time first, with no ballast on the GPU: the last 240 ticks (4 s) of the people tick
  await S.waitSim(4.5);
  const quiet = (await D.people('info')).tickUs;
  const view = await D.people('view', { reach: 80 });
  const plain = await D.perf(1000);
  let cost;
  await D.bench('ballast', { n });
  try { cost = await ab(); } finally { await D.bench('ballast', { n: 0 }); await D.stream('layers', { show: LAYERS }); }
  info = await D.people('info');
  out.poses[name] = { cost, inView: view.count, alive: info.alive, draws: info.bodies.draws, triangles: info.bodies.triangles, levels: Object.fromEntries(Object.entries(info.bodies.bodies).map(([k, b]) => [k, b.levels])), drawCalls: plain.drawCalls ?? null, frameP95: r3(plain.frameMs?.p95), tickUs: quiet, tickUsUnderBallast: info.tickUs };
  S.log(`PEOPLE COST ${name} (${info.light}): GPU ${cost.ms} ms (pairs ${JSON.stringify(cost.pairs)}) for ${info.alive} people alive, ${view.count} in view, ${info.bodies.draws} draws, ${info.bodies.triangles} triangles; sim tick avg ${quiet.avg} us, p95 ${quiet.p95} us (walking ${quiet.walkAvg} us; under the GPU ballast avg ${info.tickUs.avg}, p95 ${info.tickUs.p95}); frame p95 ${r3(plain.frameMs?.p95)} ms, draw calls ${plain.drawCalls}`);
  if (!(cost.ms <= BUDGET)) problems.push(`${name}: people GPU cost ${cost.ms} ms, budget ${BUDGET} ms`);
  if (!(quiet.p95 <= CPU_BUDGET_US)) problems.push(`${name}: people sim tick p95 ${quiet.p95} us, budget ${CPU_BUDGET_US} us`);
}
await D.setCamera(null);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
