// P2-478 (scaling review 2026-11-27, change 4): every anti-aliasing and upscaling option of game/render/anti_alias.gd
// measured and shot in one session, so the costs compare on the same machine state. At the worst-case frame of P2-508
// (pd01_market_fp_n with the full-density stand-ins of bench('worst'): far ring, 60 traffic, 300 people, 16 physics
// cars) each mode gets one window measured as worst_case_frame.js does (the split's CPU without the parked window's
// forced draw, the GPU cost by the ballast method, the larger is p95TrueMs), with the load read around it. A mode's
// first switch compiles its shaders (TAA: 9 to 60 s), so every mode is warmed (settle, then warmS of sim) before its
// window. Then the look shots: at each shot view every mode under the hard sun shadow filter and the temporal modes
// under the soft Low filter too (the filter's noise turns each frame under a temporal AA). Measures and shoots only:
// fails when a stand-in did not load, never on a number. params: {modes, softModes, windowMs, warmS, noWait, shots
// (false skips the shot views), shotViews: [[name, cam, target, fov]], perf (false skips the windows)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW && P.perf !== false) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const MODES = P.modes || ['off', 'fxaa', 'smaa', 'msaa2', 'taa', 'metalfx@0.67', 'metalfx@0.77', 'fsr2@0.67', 'fsr2@0.77'];
const SOFT = P.softModes || ['taa', 'metalfx@0.77', 'fsr2@0.77'];
const WIN = P.windowMs ?? 3000;
const WARM = P.warmS ?? 3;
const VIEW = P.view || ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7];
const SHOT_VIEWS = P.shotViews || [
  // the look judge's v07 (walk judge_PD-01_2026-11-25_1 w03_d2_day): leaf shadows on the road and median
  ['v07', [1203.71, 222.31, -4512.81], [1209.68, 221.92, -4513.44], 62],
  // the owner's corridor trees by the Red Fort wall (note mmwxvtlqo): crowns at 5 to 20 m
  ['trees', [1196.0, 222.3, -4512.0], [1215.0, 227.0, -4514.0], 62],
];
const CARS = P.cars || [
  [1305.9, -4057.9, 180], [1306.9, -4087.0, 180], [1307.7, -4116.3, 180], [1308.6, -4140.0, 180],
  [1311.0, -4170.0, 170], [1314.0, -4190.0, 170], [1317.0, -4205.0, 170], [1321.0, -4225.0, 170],
  [1325.0, -4250.0, 170], [1329.7, -4273.2, 170], [1335.0, -4305.8, 175], [1338.0, -4330.0, 175],
  [1341.4, -4361.8, 175], [1343.0, -4380.0, 175], [1344.5, -4393.3, 178], [1346.0, -4415.0, 178],
];
const RING = { innerM: 200, outerM: 900, cellM: 125, perCell: 36 };
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
const slug = (m) => m.replace('@0.', '_');
const stalls = [];
const settle = async (part) => {
  for (let i = 0; i < 4; i++) {
    try { return await S.frames(10); } catch (e) { stalls.push(`${part}: ${e && e.message ? e.message : e}`); }
  }
  throw new Error(`the game stalled 4 times after ${part}`);
};
const setMode = async (mode, at, y) => {
  const t0 = performance.now();
  const r = await D.bench('worst', { on: true, keep: true, at, y, aa: mode });
  await settle(mode);
  await S.waitSim(WARM);
  return { aa: r?.aa ?? null, switchMs: Math.round(performance.now() - t0) };
};
const setShadow = async (quality) => {
  const t0 = performance.now();
  await D.stream('shadow', { quality });
  await settle(`shadow ${quality}`);
  return Math.round(performance.now() - t0);
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
await D.timeOfDay({ hour: 15, pin: true });
const out = { modes: {}, soft: {}, shots: {}, loads: [], stalls };
const problems = [];

// the ballast size: a frame with no 3D takes 12 to 20 ms (as worst_case_frame.js)
let n = 1200;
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
  out.loads.push(...loads.map(r2));
  const gpuCostP95 = num(busy.frameMs?.p95) && num(blank.frameMs?.p95) ? r2(busy.frameMs.p95 - blank.frameMs.p95) : null;
  const gpuCostP50 = num(busy.frameMs?.p50) && num(blank.frameMs?.p50) ? r2(busy.frameMs.p50 - blank.frameMs.p50) : null;
  const cpuSplitP95 = r2(split.buckets?.cpu?.p95);
  const p95True = num(cpuSplitP95) ? (num(gpuCostP95) && gpuCostP95 > cpuSplitP95 ? gpuCostP95 : cpuSplitP95) : gpuCostP95;
  const win = PW.verdict({ loads });
  const row = {
    p95TrueMs: p95True, gpuCostP95Ms: gpuCostP95, gpuCostP50Ms: gpuCostP50, cpuSplitP95Ms: cpuSplitP95,
    forcedDrawP95Ms: r2(split.buckets?.forcedDraw?.p95), cpuP95Ms: r2(plain.cpuMs?.p95), avgFps: r2(plain.avgFps),
    drawCalls: plain.drawCalls ?? null, videoMB: r2(plain.gpuMB), load: r2(win.loadMax), loads: loads.map(r2), clean: win.clean,
  };
  S.log(`${label}: p95 ${p95True ?? '-'} ms (gpu cost p95 ${gpuCostP95 ?? '-'}, p50 ${gpuCostP50 ?? '-'}; split cpu ${cpuSplitP95 ?? '-'}; forced draw p95 ${row.forcedDrawP95Ms ?? '-'}), ${row.drawCalls ?? '-'} calls, ${row.videoMB ?? '-'} MB, load ${row.load}${win.clean ? '' : ' NOT QUIET'}`);
  return row;
};

const [vname, vx, vz, vh, vy] = VIEW;
const rad = (vh * Math.PI) / 180;
const fx = Math.sin(rad);
const fz = -Math.cos(rad);
await D.teleport([vx - fx * 14, 0, vz - fz * 14]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${vname}: tiles attached` });
const y = D.state().player.pos[1];
await D.setCamera({ pos: [vx, y + vy, vz], target: [vx + fx * 40, y + vy + 0.5, vz + fz * 40] });

if (P.perf !== false) {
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
  out.ballastN = n;
  // the stand-ins of the worst case, one part a call
  await D.traffic('start', { count: 60, radius: 220, at: [vx, vz], seed: 7 });
  let st = null;
  for (const part of [{ ring: RING }, { cars: CARS }, { people: 300 }]) {
    st = await D.bench('worst', { on: true, keep: true, at: [vx, vz], y, ...part });
    await settle(Object.keys(part)[0]);
  }
  await S.waitSim(6);
  const t1 = await D.traffic('info');
  const p1 = await D.people('info');
  out.counts = { traffic: t1.count ?? (t1.agents || []).length, people: p1.alive, cars: st?.cars?.placed ?? 0, ringCells: st?.ring?.cells ?? 0 };
  S.log(`stand-ins: ${JSON.stringify(out.counts)}`);
  if (!(out.counts.traffic >= 48)) problems.push(`only ${out.counts.traffic} traffic vehicles of 60`);
  if (!(out.counts.people >= 180)) problems.push(`only ${out.counts.people} people of 300`);
  if (out.counts.cars !== CARS.length) problems.push(`${out.counts.cars} physics cars of ${CARS.length}`);
  out.shadowHardSwitchMs = await setShadow(0);
  for (const mode of MODES) {
    const sw = await setMode(mode, [vx, vz], y);
    const row = await measure(`${vname} worst, ${mode} (hard shadow; switch ${sw.switchMs} ms)`);
    out.modes[mode] = { ...row, switchMs: sw.switchMs, applied: sw.aa };
    await S.shot(`aa_${vname}_${slug(mode)}`);
  }
  out.shadowSoftSwitchMs = await setShadow(2);
  for (const mode of SOFT) {
    const sw = await setMode(mode, [vx, vz], y);
    const row = await measure(`${vname} worst, ${mode} (soft Low shadow; switch ${sw.switchMs} ms)`);
    out.soft[mode] = { ...row, switchMs: sw.switchMs };
    await S.shot(`aa_${vname}_${slug(mode)}_soft`);
  }
  await D.bench('worst', { on: false });
  await D.traffic('stop');
}

if (P.shots !== false) {
  for (const [name, cam, target, fov] of SHOT_VIEWS) {
    await D.teleport([cam[0] - 14, 0, cam[2]]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: `${name}: tiles attached` });
    await D.setCamera({ pos: cam, target, fov });
    for (const [q, list] of [[0, P.shotModes || MODES], [2, ['off', ...SOFT]]]) {
      await setShadow(q);
      for (const mode of list) {
        await setMode(mode, [cam[0], cam[2]], cam[1]);
        const tag = `aa_${name}_${slug(mode)}${q ? '_soft' : ''}`;
        await S.shot(tag);
        (out.shots[name] ||= []).push(tag);
      }
    }
  }
  await D.bench('worst', { on: false });
}
await D.setCamera(null);
if (PW) {
  const whole = PW.verdict({ loads: out.loads.filter(num) });
  out.whole = { clean: whole.clean, loadMax: r2(whole.loadMax), text: PW.text(whole) };
}
S.log(`aa_compare: ${Object.entries(out.modes).map(([m, r]) => `${m} ${r.p95TrueMs}`).join(', ')}; soft ${Object.entries(out.soft).map(([m, r]) => `${m} ${r.p95TrueMs}`).join(', ')}; ${out.whole ? out.whole.text : 'shots only'}`);
if (stalls.length) S.log(`stalls: ${stalls.join('; ')}`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
