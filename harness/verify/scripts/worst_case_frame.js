// P2-508: the worst-case frame (scaling review 2026-11-27, change 1, harness/design/audits/2026-11-27_SCALING_REVIEW.md).
// At the golden street's busiest bazaar views (GOLDEN_STREET.md section 7) with life on: first the street as it is
// (base), then with the full-density stand-ins of the review: a far ring of merged shells 200 to 900 m out, 60 traffic
// vehicles (the ring of game/ai/traffic.gd), 300 people (the zone's counts scaled to the crowd cap), 16 V2 physics cars
// driving slow circles, and TAA on (bench('worst'), game/debug/worst_case.gd). Each window answers frame p95 (the larger
// of cpu p95 and the GPU cost by the ballast method, as golden_pd01_frame.js), draw calls, triangles, video memory and
// the CPU split by system (bench('split'), game/debug/cpu_split.gd: sim scripts by file, physics, streaming, animation,
// other process, render CPU). The load is read around every window and printed with every number; a window that is not
// quiet is printed and marked notJudged. Measures only: it fails when a stand-in did not load (a worst case that is not
// the worst case is refused), never on the frame budget; `node harness/bin/worstcase.mjs report` turns the numbers into
// the table against the review's projection. params: {views: [[name, x, z, heading, height]], windowMs, traffic,
// people, cars: [[x, z, heading]], ring, aa, base (false skips the base windows)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const VIEWS = P.views || [
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
];
const WIN = P.windowMs ?? 4000;
const TRAFFIC = P.traffic ?? 60;
const PEOPLE = P.people ?? 300;
const AA = P.aa ?? 'taa';
const RING = P.ring ?? { innerM: 200, outerM: 900, cellM: 125, perCell: 36 };
// 16 physics cars on Netaji Subhash Marg by the Chowk and the market road, 12 to 15 m apart (lane points of the stream routes)
const CARS = P.cars || [
  [1305.9, -4057.9, 180], [1306.9, -4087.0, 180], [1307.7, -4116.3, 180], [1308.6, -4140.0, 180],
  [1311.0, -4170.0, 170], [1314.0, -4190.0, 170], [1317.0, -4205.0, 170], [1321.0, -4225.0, 170],
  [1325.0, -4250.0, 170], [1329.7, -4273.2, 170], [1335.0, -4305.8, 175], [1338.0, -4330.0, 175],
  [1341.4, -4361.8, 175], [1343.0, -4380.0, 175], [1344.5, -4393.3, 178], [1346.0, -4415.0, 178],
];
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
// S.until polls a sync check; the people hook answers by a promise, so poll it every half second of sim
const peopleAwake = async (simS, label) => {
  const t0 = S.clock().t;
  for (;;) {
    const p = await D.people('info');
    if (p.ready === true) return p;
    if (S.clock().t - t0 > simS) throw new Error(`${label}: not awake after ${simS} s of sim (state ${p.state}, ${p.alive} people, ${p.error || 'no error'})`);
    await S.waitSim(0.5);
  }
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const hour = D.state().time ? D.state().time.hour : 15;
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
const out = { hour, ballastN: n, stand: { traffic: TRAFFIC, people: PEOPLE, cars: CARS.length, ring: RING, aa: AA }, windows: {}, loads: [], perfWindow: { limit: PW.config.quietLoad, refBefore } };
const problems = [];
const loadsAll = [];
// 10 drawn frames; a frames call that times out (the client waits 60 s) is a stall: noted and waited out (3 tries)
const stalls = [];
const settle = async (part) => {
  for (let i = 0; i < 3; i++) {
    try { return await S.frames(10); } catch (e) { stalls.push(`${part}: ${e && e.message ? e.message : e}`); }
  }
  throw new Error(`the game stalled 3 times after ${part}`);
};
// each stand-in step with its wall time, so a hook that stalls names itself
const trace = [];
const step = async (label, fn) => {
  const t0 = performance.now();
  trace.push({ step: label, ms: null });
  const v = await fn();
  trace[trace.length - 1].ms = Math.round(performance.now() - t0);
  return v;
};

// one measured window at the current pose: plain (cpu, draws, split), then busy and blank for the GPU cost
const measure = async (label) => {
  const quiet = await PW.waitQuiet(P.noWait ? { maxMs: 0 } : {});
  const loads = [quiet.load];
  await D.bench('split', { on: true });
  const plain = await D.perf(WIN);
  const split = (await D.bench('split', { on: false })) || {};
  loads.push(PW.load());
  await D.bench('ballast', { n });
  let busy;
  try { await D.perf(500); busy = await D.perf(WIN); } finally { await D.bench('ballast', { n: 0 }); }
  const blank = await blankAt(n, 1200);
  loads.push(PW.load());
  loadsAll.push(...loads);
  const gpuCostP95 = num(busy.frameMs?.p95) && num(blank.frameMs?.p95) ? r2(busy.frameMs.p95 - blank.frameMs.p95) : null;
  const cpuP95 = r2(plain.cpuMs?.p95);
  const p95 = num(gpuCostP95) && gpuCostP95 > (cpuP95 ?? 0) ? gpuCostP95 : cpuP95;
  const win = PW.verdict({ loads });
  // a parked window is drawn by hand inside the logic (debug_server.gd _keep_drawing): perf's cpuMs then holds that GPU
  // wait; the split's cpu leaves it out, so p95TrueMs is the larger of the split's cpu p95 and the GPU cost
  const cpuSplitP95 = r2(split.buckets?.cpu?.p95);
  const p95True = num(cpuSplitP95) ? (num(gpuCostP95) && gpuCostP95 > cpuSplitP95 ? gpuCostP95 : cpuSplitP95) : null;
  const row = {
    p95TrueMs: p95True, cpuSplitP95Ms: cpuSplitP95, forcedDraws: plain.forcedDraws ?? null, forcedFrames: split.forcedFrames ?? null,
    p95Ms: p95, bound: p95 === gpuCostP95 && num(gpuCostP95) ? 'gpu' : 'cpu', cpuP95Ms: cpuP95, gpuCostP95Ms: gpuCostP95,
    frameIntervalP95Ms: r2(plain.frameMs?.p95), frameIntervalMaxMs: r2(plain.frameMs?.max), avgFps: r2(plain.avgFps),
    drawCalls: plain.drawCalls ?? null, drawCallsAvg: plain.drawCallsAvg != null ? Math.round(plain.drawCallsAvg) : null,
    triangles: plain.triangles ?? null, videoMB: r2(plain.gpuMB), textureMB: r2(plain.textureMB),
    split: split.buckets || null, bySystem: split.bySystem || null, processNodes: split.processNodes || null, splitFrames: split.frames ?? 0, mixers: split.mixers ?? null,
    load: win.loadMax, loads: loads.map((l) => r2(l)), clean: win.clean, reasons: win.reasons,
  };
  const b = row.split || {};
  const sp = ['sim', 'physics', 'streaming', 'animation', 'forcedDraw', 'process', 'render'].map((k) => `${k} ${b[k] ? b[k].p50 + '/' + b[k].p95 : '-'}`).join(', ');
  S.log(`${label}: p95 ${p95 ?? '-'} ms (${row.bound}; cpu ${cpuP95 ?? '-'}, gpu cost ${gpuCostP95 ?? '-'}), without the forced draw ${p95True ?? '-'} (split cpu ${cpuSplitP95 ?? '-'}; ${row.forcedDraws ?? '-'} forced draws), ${row.avgFps ?? '-'} fps, ${row.drawCalls ?? '-'} calls, ${row.triangles != null ? Math.round(row.triangles / 1000) + 'k' : '-'} tris, ${row.videoMB ?? '-'} MB; split p50/p95 ms: ${sp}; ${PW.text(win)}${win.clean ? '' : ' NOT JUDGED'}`);
  return row;
};

for (const [name, x, z, heading, h] of VIEWS) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.bench('worst', { on: false });
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await peopleAwake(40, `${name}: the people of the zone`);
  await S.waitSim(2);
  const w = { pose: { x, z, heading, h, y } };
  if (P.base !== false) {
    const t0 = await D.traffic('info');
    const p0 = await D.people('info');
    w.base = await measure(`${name} base (traffic ${t0.count ?? '-'}, people ${p0.alive})`);
    w.base.counts = { traffic: t0.count ?? null, people: p0.alive };
  }
  // the stand-ins: traffic ring of 60 round the view, then the far ring, the physics cars, the people and AA
  // params.parts: which stand-ins to put on (default all; a diagnosis runs them one at a time)
  const parts = P.parts || ['traffic', 'ring', 'cars', 'people', 'aa'];
  const has = (k) => parts.includes(k);
  let st;
  try {
    if (has('traffic')) await step('traffic start', () => D.traffic('start', { count: TRAFFIC, radius: 220, at: [x, z], seed: 7 }));
    // one part a call, each followed by 10 drawn frames, so a long stall (seen twice: a hook call over 60 s) names its part
    const opts = { aa: { aa: AA }, ring: { ring: RING }, cars: { cars: CARS }, people: { people: PEOPLE } };
    for (const k of ['aa', 'ring', 'cars', 'people']) {
      if (!has(k)) continue;
      st = await step(`worst ${k}`, () => D.bench('worst', { on: true, keep: true, at: [x, z], y, ...opts[k] }));
      await step(`frames after ${k}`, () => settle(k));
    }
    await step('scaled crowd awake', () => peopleAwake(60, `${name}: the scaled crowd`));
  } catch (e) {
    return S.failed(`${name}: ${e && e.message ? e.message : e} (steps: ${trace.map((t) => `${t.step} ${t.ms} ms`).join(', ')})`, { trace, windows: out.windows });
  }
  await S.waitSim(4);
  const t1 = await D.traffic('info');
  const p1 = await D.people('info');
  const counts = { traffic: t1.count ?? (t1.agents || []).length, people: p1.alive, cars: st?.cars?.placed ?? 0, ringCells: st?.ring?.cells ?? 0, aa: st?.aa ?? null, peopleAsked: st?.people ?? null };
  S.log(`${name} stand-ins: ${JSON.stringify(counts)}`);
  // a worst case without its load is not the worst case: refuse it (the numbers are still printed)
  if (has('traffic') && !(counts.traffic >= TRAFFIC * 0.8)) problems.push(`${name}: only ${counts.traffic} traffic vehicles of ${TRAFFIC}`);
  if (has('people') && !(counts.people >= Math.min(PEOPLE, 300) * 0.6)) problems.push(`${name}: only ${counts.people} people of ${PEOPLE}`);
  if (has('cars') && counts.cars !== CARS.length) problems.push(`${name}: ${counts.cars} physics cars of ${CARS.length}`);
  if (has('ring') && !(counts.ringCells > 0)) problems.push(`${name}: no far ring cells`);
  w.worst = await measure(`${name} worst`);
  w.worst.counts = counts;
  w.worst.parts = parts;
  w.trace = trace.splice(0);
  await S.shot(`worst_case_frame_${name}`);
  await D.bench('worst', { on: false });
  await D.traffic('stop');
  out.windows[name] = w;
}
await D.bench('worst', { on: false });
await D.setCamera(null);
const refAfter = (await blankAt(PW.config.refBallastN, 1200)).frameMs?.p50 ?? null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
const whole = PW.verdict({ loads: loadsAll, refMs: refs.length ? Math.max(...refs) : null });
out.perfWindow.refAfter = refAfter;
out.perfWindow.whole = whole;
out.loads = loadsAll.map((l) => r2(l));
out.judged = whole.clean && Object.values(out.windows).every((w) => (!w.base || w.base.clean) && w.worst.clean);
const worst = Object.values(out.windows).map((w) => w.worst.p95Ms).filter(num);
out.worstP95Ms = worst.length ? Math.max(...worst) : null;
out.stalls = stalls;
if (stalls.length) S.log(`stalls (a hook call over 60 s): ${stalls.join('; ')}`);
S.log(`worst case: p95 ${out.worstP95Ms} ms over ${worst.length} views; reference ${refBefore} / ${refAfter} ms; ${PW.text(whole)}; ${out.judged ? 'judged (quiet)' : 'NOT JUDGED: rerun in the daily quiet session (perfwindow.mjs --session worst_case_frame)'}`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
