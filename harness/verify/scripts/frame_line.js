// P2-829 (RP-168, analysis 2026-12-03 section 4.9 last paragraph): the frame line measure. At the CP trial views
// (harness/data/trial/cp_trial.json, the scenario's data file; params.cp names which) and three golden views (params.golden:
// [name, x, z, heading, h], the poses of golden_pd01_frame.js), in the hour the game booted with (--time) and with life on:
// per view a plain window with the CPU split on (bench('split'): the game's own CPU without the harness's forced draw of a
// parked window, P2-770), draw calls and triangles, then the GPU cost by the ballast method (a frame with the scene and
// the ballast minus the ballast alone, p95; Metal has no GPU timer), as worst_case_frame.js. The 1 minute load is read
// round every window and printed with every number; a window over the quiet limit is marked not clean (never judged).
// Measures only: no budget fails (node harness/bin/frameline.mjs writes the table and the CP share). Shots fl_<view>_<tag>.
// params: {cp: [view names], golden: [[name, x, z, heading, h]], tag, windowMs (3000)}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const TRIAL = window.__scriptData || {};
const trialViews = new Map((TRIAL.views || []).map((v) => [v.name, v]));
const VIEWS = [];
for (const name of P.cp || []) {
  const v = trialViews.get(name);
  if (!v) return S.failed(`frame_line.js: no view ${name} in the trial data`);
  VIEWS.push({ name, group: 'cp', eye: v.eye, h: v.h, target: v.target });
}
for (const [name, x, z, heading, h] of P.golden || []) {
  const rad = (heading * Math.PI) / 180;
  VIEWS.push({ name, group: 'golden', eye: [x, z], h, target: [x + Math.sin(rad) * 40, z - Math.cos(rad) * 40, h + 0.5] });
}
if (!VIEWS.length) return S.failed('frame_line.js: no views in the params');
const WIN = P.windowMs ?? 3000;
const TAG = P.tag || 'day';
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const t = D.state().time || {};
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
  try { await D.bench('ballast', { n: size }); await D.perf(400); return await D.perf(ms); } finally { await D.bench('ballast', { n: 0 }); await D.bench('blank', { on: false }); }
};
const refBefore = (await blankAt(PW.config.refBallastN, 1200)).frameMs?.p50 ?? null;
const loadsAll = [];
const out = { tag: TAG, hour: t.hour ?? null, lightCal: t.lightCal?.on ?? t.lightCal?.enabled ?? null, ballastN: n, windowMs: WIN, quietLimit: PW.config.quietLoad, views: {} };
const settled = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
for (const v of VIEWS) {
  const [ex, ez] = v.eye;
  const [tx, tz, th] = v.target;
  const fl = Math.hypot(tx - ex, tz - ez) || 1;
  await D.teleport([ex - ((tx - ex) / fl) * 14, 0, ez - ((tz - ez) / fl) * 14]);
  await settled(`${v.name}: tiles attached`);
  const s = ((await D.city('surface', { points: [[ex, ez]] })) || [])[0] || {};
  const gy = Number.isFinite(s.drawnY) && s.drawn !== false ? s.drawnY : Number.isFinite(s.colliderY) && s.hit ? s.colliderY : D.state().player.pos[1];
  await D.setCamera({ pos: [ex, gy + v.h, ez], target: [tx, gy + th, tz] });
  await S.waitSim(3);
  const quiet = await PW.waitQuiet();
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
  const gpu95 = num(busy.frameMs?.p95) && num(blank.frameMs?.p95) ? r2(busy.frameMs.p95 - blank.frameMs.p95) : null;
  const gpu50 = num(busy.frameMs?.p50) && num(blank.frameMs?.p50) ? r2(busy.frameMs.p50 - blank.frameMs.p50) : null;
  const win = PW.verdict({ loads });
  const b = split.buckets || {};
  const row = {
    group: v.group, gpuCostP95Ms: gpu95, gpuCostP50Ms: gpu50,
    cpuGameP95Ms: r2(b.cpu?.p95), cpuGameP50Ms: r2(b.cpu?.p50), cpuWithForcedDrawP95Ms: r2(plain.cpuMs?.p95), forcedDrawP95Ms: r2(b.forcedDraw?.p95),
    drawCalls: plain.drawCalls ?? null, drawCallsAvg: num(plain.drawCallsAvg) ? Math.round(plain.drawCallsAvg) : null, triangles: plain.triangles ?? null,
    videoMB: r2(plain.gpuMB), split: Object.fromEntries(Object.entries(b).map(([k, q]) => [k, { p50: r2(q?.p50), p95: r2(q?.p95) }])),
    loads: loads.map(r2), loadMax: win.loadMax, clean: win.clean, reasons: win.reasons,
    pose: { eye: [ex, r2(gy + v.h), ez], target: [tx, r2(gy + th), tz] },
  };
  row.frameP95Ms = num(gpu95) || num(row.cpuGameP95Ms) ? Math.max(gpu95 ?? 0, row.cpuGameP95Ms ?? 0) : null;
  row.bound = num(gpu95) && gpu95 >= (row.cpuGameP95Ms ?? 0) ? 'gpu' : 'cpu';
  out.views[v.name] = row;
  S.log(`FRAME ${v.name} ${TAG}: gpu ${gpu95 ?? '-'} ms p95 (p50 ${gpu50 ?? '-'}), game cpu ${row.cpuGameP95Ms ?? '-'} ms p95 (with forced draw ${row.cpuWithForcedDrawP95Ms ?? '-'}), ${row.drawCalls ?? '-'} draw calls, ${num(row.triangles) ? Math.round(row.triangles / 1000) + 'k' : '-'} tris; load ${loads.map(r2).join('/')} (limit ${PW.config.quietLoad})${win.clean ? '' : ' NOT CLEAN'}`);
  await D.hud(false);
  await S.shot(`fl_${v.name}_${TAG}`);
}
const refAfter = (await blankAt(PW.config.refBallastN, 1200)).frameMs?.p50 ?? null;
const refs = [refBefore, refAfter].filter((v) => v > 0);
out.whole = PW.verdict({ loads: loadsAll, refMs: refs.length ? Math.max(...refs) : null });
out.refBefore = refBefore;
out.refAfter = refAfter;
await D.setCamera(null);
S.log(`FRAME LINE ${TAG}: ${Object.keys(out.views).length} views at hour ${out.hour}; reference ${refBefore} / ${refAfter} ms; ${PW.text(out.whole)}`);
return S.ok(out);
