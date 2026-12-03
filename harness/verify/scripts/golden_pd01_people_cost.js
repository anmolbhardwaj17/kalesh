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
// P2-824: measureOnly reports the numbers without failing on the budgets (a cost survey); shots shoots each view
// before its ballast (pc_<view>_<tag>); every view also prints its level split (people and triangles near, mid, far)
// and the near triangles of each dressed row it draws.
const MEASURE_ONLY = params.measureOnly === true;
const SHOTS = params.shots === true;
const TAG = params.tag || 'day';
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
const ab = async (LAYERS = ['people', 'animals']) => {
  const fa = [], fb = [], ga = [], gb = [], ca = [], cb = [], da = [], db = [];
  for (let r = 0; r < 4; r++) {
    for (const on of r % 2 ? [false, true] : [true, false]) {
      await D.stream('layers', on ? { show: LAYERS } : { hide: LAYERS });
      await D.perf(400);
      const w = await D.perf(1500);
      (on ? fa : fb).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (on ? ga : gb).push(w.gpuMs.p50);
      if (w.cpuMs?.p50 != null) (on ? ca : cb).push(w.cpuMs.p50);
      if (w.drawCallsAvg != null) (on ? da : db).push(w.drawCallsAvg);
    }
  }
  const frame = median(fa.map((v, i) => v - fb[i]));
  const gpu = ga.length === fa.length ? median(ga.map((v, i) => v - gb[i])) : null;
  // P2-824: the people's own CPU frame time (cpuMs, the main thread's frame) and draw calls, drawn minus hidden
  const cpu = ca.length === fa.length && cb.length === fa.length ? median(ca.map((v, i) => v - cb[i])) : null;
  const calls = da.length === fa.length && db.length === fa.length ? median(da.map((v, i) => v - db[i])) : null;
  return { ms: r3(gpu ?? frame), frameMs: r3(frame), gpuMs: r3(gpu), cpuMs: r3(cpu), drawCalls: calls == null ? null : Math.round(calls), pairs: fa.map((v, i) => r3(v - fb[i])) };
};
const out = { ballastN: n, light: info.light, wakeMs: out_wake, poses: {} };
S.log(`PEOPLE WAKE ${JSON.stringify(out_wake)}`);
const problems = [];
const out_split = {};
out.split = out_split;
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
  if (SHOTS) await S.shot(`pc_${name.replace(/^pd01_/, '')}_${TAG}`);
  let cost;
  await D.bench('ballast', { n });
  // P2-824 lever probe: the far level alone (people_*_lod2, 40 to 135 m) drawn minus hidden, the ceiling of what a
  // far impostor saves (an impostor's own cost, a quad a person, is left out)
  let far = null;
  try {
    cost = await ab();
    if (params.leverFar) far = await ab(['people_*_lod2']);
    // leverNear: the near level (people_*_lod0) drawn minus hidden; in a view with no one near it is the cost of the
    // empty level nodes alone (their draw calls and shadow passes)
    if (params.leverNear) {
      const nr = await ab(['people_*_lod0']);
      S.log(`PEOPLE LEVER NEAR ${name}: the near level costs GPU ${nr.ms} ms (pairs ${JSON.stringify(nr.pairs)}), ${nr.drawCalls} draw calls`);
      (out.nearLever ||= {})[name] = nr;
    }
  } finally { await D.bench('ballast', { n: 0 }); await D.stream('layers', { show: LAYERS }); await D.stream('layers', { show: ['people_*_lod2', 'people_*_lod0'] }); }
  if (far) S.log(`PEOPLE LEVER FAR ${name}: the far level costs GPU ${far.ms} ms (pairs ${JSON.stringify(far.pairs)}), ${far.drawCalls} draw calls`);
  info = await D.people('info');
  const split = { near: [0, 0], mid: [0, 0], far: [0, 0] };
  const dressedNear = {};
  for (const [k, b] of Object.entries(info.bodies.bodies)) {
    (b.levels || []).forEach((c, l) => {
      const key = ['near', 'mid', 'far'][Math.min(l, 2)];
      split[key][0] += c;
      split[key][1] += c * ((b.lodTris || [])[l] || 0);
    });
    if (/_o\d+[mf]?$/.test(k) && (b.levels || [])[0] > 0) dressedNear[k] = (b.lodTris || [])[0];
  }
  S.log(`PEOPLE CPU ${name} (${info.light}): frame cpu ${cost.cpuMs} ms and ${cost.drawCalls} draw calls drawn minus hidden (people and animals)`);
  S.log(`PEOPLE SPLIT ${name} (${info.light}): near ${split.near[0]} people ${split.near[1]} triangles, mid ${split.mid[0]} / ${split.mid[1]}, far ${split.far[0]} / ${split.far[1]}; dressed rows drawn near: ${JSON.stringify(dressedNear)}`);
  out_split[name] = { split, dressedNear };
  out.poses[name] = { cost, far, inView: view.count, alive: info.alive, draws: info.bodies.draws, triangles: info.bodies.triangles, levels: Object.fromEntries(Object.entries(info.bodies.bodies).map(([k, b]) => [k, b.levels])), drawCalls: plain.drawCalls ?? null, frameP95: r3(plain.frameMs?.p95), tickUs: quiet, tickUsUnderBallast: info.tickUs };
  S.log(`PEOPLE COST ${name} (${info.light}): GPU ${cost.ms} ms (pairs ${JSON.stringify(cost.pairs)}) for ${info.alive} people alive, ${view.count} in view, ${info.bodies.draws} draws, ${info.bodies.triangles} triangles; sim tick avg ${quiet.avg} us, p95 ${quiet.p95} us (walking ${quiet.walkAvg} us; under the GPU ballast avg ${info.tickUs.avg}, p95 ${info.tickUs.p95}); frame p95 ${r3(plain.frameMs?.p95)} ms, draw calls ${plain.drawCalls}`);
  if (MEASURE_ONLY) continue;
  if (!(cost.ms <= BUDGET)) problems.push(`${name}: people GPU cost ${cost.ms} ms, budget ${BUDGET} ms`);
  if (!(quiet.p95 <= CPU_BUDGET_US)) problems.push(`${name}: people sim tick p95 ${quiet.p95} us, budget ${CPU_BUDGET_US} us`);
}
await D.setCamera(null);
// every street row loaded (the drawn rows): its near triangles, the dressed rows' range
const rows = Object.entries(info.bodies.bodies).map(([k, b]) => [k, (b.lodTris || [])[0] || 0]);
const dressed = rows.filter(([k]) => /_o\d+[mf]?$/.test(k)).map(([, t]) => t).sort((a, b) => a - b);
out.rowsNear = Object.fromEntries(rows);
if (dressed.length) S.log(`PEOPLE ROWS ${rows.length} street rows loaded, ${dressed.length} dressed: near triangles min ${dressed[0]}, median ${dressed[dressed.length >> 1]}, max ${dressed[dressed.length - 1]}; ${JSON.stringify(out.rowsNear)}`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
