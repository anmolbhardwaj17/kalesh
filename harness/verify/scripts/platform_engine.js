// P2-327: the engine and gearbox of the vehicle platform on the course, input only (vehicle('run') presses the InputMap
// actions; staging is place() the way teleport does). suv_mule (the ladder_suv chassis: the d22_130 diesel, a six speed
// box, rear drive, the mule_suv body's 1.2 m2 drag area), the ladder_suv numbers used as they are.
//  - engine: full throttle from rest on the straight: 0 to 100 km/h in 11.0 to 13.5 s; top speed 155 to 172 km/h (the
//    measured acceleration in the last gear fitted to zero, the straight is 2.5 km); the 1st to 2nd shift drops the
//    engine from about 3,900 rpm to 2,050 to 2,250 rpm; the engine never reads over 4,500 or under 750 rpm while moving.
//  - coast: foot off at 100 km/h on the flat: 85 to 92 km/h after 5 s.
//  - ramp: the course's north ramp (6 percent) entered at 100 km/h, full throttle over its grade: under 5 km/h lost.
//  - vehicle('info') carries rpm, gear and load.
//  - P2-328: the engine note, car('audio') sampled 5 times on a full throttle launch (see the audio block below).
// Then shots with real inputs (D.input; staged with teleport as the other platform shots are): the launch with the
// clutch slipping, the climb of the ramp at speed, and the car at speed on the straight; each logs the engine readout.
const S = window.__sim;
const D = S.D;
await D.load('course');
const used = await D.vehicle('use', { id: 'suv_mule' });
D.timeScale(4);
await S.frames(2);
const problems = [];
const run = async (test, o = {}) => {
  const r = await D.vehicle('run', { test, ...o });
  const { trace, ...short } = r || {};
  S.log(`suv_mule ${test}`, short);
  if (trace) S.log(`suv_mule ${test} trace`, trace);
  return r || {};
};
if (!used || !used.tune || used.tune.id !== 'suv_mule' || !used.tune.drivetrain) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id} without a drivetrain`);
if (used && used.tune && used.tune.linearDamp !== 0) problems.push(`suv_mule has linear damping ${used.tune.linearDamp} (want 0: real drag)`);
const e = await run('engine');
if (!(e.zeroTo100S >= 11.0 && e.zeroTo100S <= 13.5)) problems.push(`0 to 100 km/h in ${e.zeroTo100S} s (want 11.0 to 13.5)`);
if (!(e.topSpeedKmh >= 155 && e.topSpeedKmh <= 172)) problems.push(`top speed ${e.topSpeedKmh} km/h (want 155 to 172; reached ${e.reachedKmh} on the straight, computed ${e.computedTopKmh})`);
const s12 = (e.shifts || []).find((s) => s.from === 1 && s.to === 2);
if (!s12) problems.push('no 1st to 2nd shift');
else {
  if (!(s12.rpmBefore >= 3800 && s12.rpmBefore <= 4000)) problems.push(`1 to 2 shifted at ${s12.rpmBefore} rpm (want about 3,900)`);
  for (const k of ['rpmAtShift', 'rpmEngaged']) if (!(s12[k] >= 2050 && s12[k] <= 2250)) problems.push(`1 to 2 ${k} ${s12[k]} rpm (want 2,050 to 2,250)`);
}
if (!(e.maxRpmMoving <= 4500)) problems.push(`the engine read ${e.maxRpmMoving} rpm while moving (want 4,500 or less)`);
if (!(e.minRpmMoving >= 750)) problems.push(`the engine read ${e.minRpmMoving} rpm while moving (want 750 or more)`);
if (!(e.launchRpm >= 1300 && e.launchRpm <= 1500)) problems.push(`the launch held ${e.launchRpm} rpm (want about 1,400: the clutch slips)`);
const c = await run('coast', { kmh: 100 });
if (!(c.liftKmh >= 99.5 && c.liftKmh <= 102)) problems.push(`the coast lifted at ${c.liftKmh} km/h (want 100)`);
if (!(c.afterKmh >= 85 && c.afterKmh <= 92)) problems.push(`foot off from ${c.liftKmh} km/h: ${c.afterKmh} km/h after 5 s (want 85 to 92)`);
if (!(c.minRpm >= 750 && c.maxRpm <= 4500)) problems.push(`coast rpm ${c.minRpm} to ${c.maxRpm}`);
const r = await run('ramp', { kmh: 100 });
if (!r.finished) problems.push('the ramp run did not reach the end of the grade');
if (!(r.entryKmh >= 98 && r.entryKmh <= 102)) problems.push(`entered the ramp at ${r.entryKmh} km/h (want 100)`);
if (!(r.lostKmh < 5)) problems.push(`lost ${r.lostKmh} km/h on the 6 percent grade (want under 5)`);
if (!(r.minRpm >= 750 && r.maxRpm <= 4500)) problems.push(`ramp rpm ${r.minRpm} to ${r.maxRpm}`);
D.timeScale(1);

// shots, real inputs only; each is taken with the sim held and the camera placed for the eye
const info = async (label) => {
  const i = await D.vehicle('info');
  S.log(`${label} info`, { kmh: i.kmh, gear: i.gear, rpm: i.rpm, load: i.load, engine: i.engine });
  return i;
};
const stopNow = async () => {
  D.input('throttle', 0);
  D.input('steer', 0);
  D.input('brake', 1);
  // signed: the brake pedal at a standstill backs the car, so let go as soon as it is down to a crawl
  await S.until(() => D.state().player.speed < 0.4, { sim: 20, label: 'stopped' });
  D.input('brake', 0);
};
const shotAt = async (name, side, up, ahead, look = 0.7) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: `hold for ${name}` });
  const pl = D.state().player;
  const h = pl.heading;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = -fz;
  const rz = fx;
  const i = await info(name);
  await D.setCamera({ pos: [pl.pos[0] + rx * side + fx * ahead, pl.pos[1] + up, pl.pos[2] + rz * side + fz * ahead], target: [pl.pos[0], pl.pos[1] + look, pl.pos[2]] });
  await D.frames(3);
  await S.shot(name);
  await D.setCamera(null);
  await D.hold({ release: true });
  return i;
};
const infos = {};
try {
// the launch: full throttle from rest, the clutch slipping at about 1,400 rpm, the body squatting
await D.teleport([0.5, 0, 60, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.waitSim(0.5);
infos.launch = await shotAt('platform_engine_launch', -5.0, 1.0, 1.0, 0.6);
if (!(infos.launch.engine && infos.launch.engine.slipping)) problems.push(`the launch shot reads no clutch slip (${JSON.stringify(infos.launch.engine)})`);
for (const k of ['rpm', 'gear', 'load']) if (infos.launch[k] === null || infos.launch[k] === undefined) problems.push(`vehicle('info') has no ${k}`);
await stopNow();
// the climb: south toward the north flyover ramp at full throttle, on its 6 percent grade
await D.teleport([100, 0, -700, Math.PI]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.pos[2] > -380, { sim: 40, label: 'on the ramp grade' });
infos.ramp = await shotAt('platform_engine_ramp', -6.0, 1.6, -3.0, 0.8);
if (!(infos.ramp.kmh > 90)) problems.push(`the ramp shot runs at ${infos.ramp.kmh} km/h (want about 100)`);
await stopNow();
// at speed on the straight, from behind and to the side
await D.teleport([0.5, 0, 100, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 130, { sim: 60, label: 'up to 130 km/h' });
infos.speed = await shotAt('platform_engine_speed', -3.0, 1.5, -8.0, 0.8);
await stopNow();
} catch (err) {
  problems.push(`shots: ${String(err && err.message || err).slice(0, 300)}`);
}
// P2-328: the engine note (car('audio'), game/vehicles/platform/engine_audio.gd), sampled 5 times on a real full
// throttle launch from rest at time scale 1: idle, the launch (clutch slipping), high in 1st, 2nd after the shift, full
// load in 3rd. Each sample reads the Engine bus meter over a short real time window (peak hold and mean). Checks: the heard loops' pitch
// gives the engine rpm within 3 percent, never more than 2 loops heard, no gap over 20 ms through the shifts (the meter
// since the idle sample), full load 6 to 10 dB over idle on the bus meter, the script under 0.02 ms a tick.
// P2-363: the script cost is judged against a same-run reference: the raw ms of the same step read 0.0208 to 0.05 ms
// between boots with the speed this process gets on the machine (P2-357). The reference is the speed this boot runs
// GDScript on the sim tick: car('audio', {calibrate}) times a fixed workload of the audio step's kind (none of the
// game's code, so a slower note cannot slow its own reference) once a tick for AUDIO_CAL_PASSES ticks, just before and
// just after the five samples; their mean median is the boot's pass. The empty physics frame of platform_susp_cost
// (P2-357's reference) does not follow this speed: with Godot clamped to the efficiency cores the note's script ran 2x
// slower (0.0258 ms) while the empty frame stayed at 0.489 ms. judged = tickMs x AUDIO_CAL_REF_US / the pass; the
// 0.02 ms line holds at the pass of a quiet boot (68 us: 68 and 69 at load 4.4 on 2026-11-25, the note's raw step
// 0.0081 to 0.0114 ms that boot; clamped to the efficiency cores the pass read 178 us and the raw step 0.0178 to
// 0.0236 ms). A pass over AUDIO_CLEAN_RATIO x the reference (kit.config.json
// perfWindow.maxRefRatio) is a slow boot: the 0.02 line is NOT JUDGED there, but the judged number must still stay
// under AUDIO_SLOW_CEIL_MS (twice the line), so a step twice the budget fails on any boot. The raw ms, the pass and the
// load are printed with every sample.
const AUDIO_BUDGET_MS = 0.02;
const AUDIO_CAL_REF_US = 68;
const AUDIO_CAL_PASSES = 120;
const AUDIO_CLEAN_RATIO = 1.25;
const AUDIO_SLOW_CEIL_MS = 0.04;
const calibrate = async (label) => {
  const c = await D.car('audio', { calibrate: AUDIO_CAL_PASSES });
  const row = { label, us: c.calibrateUs, p10Us: c.p10Us, passes: c.passes, load: window.__hostLoad ? window.__hostLoad() : null };
  S.log(`audio reference pass ${label}`, row);
  return row;
};
const audio = { samples: [], ref: [] };
try {
  audio.ref.push(await calibrate('before'));
  const rpmNow = async () => { const a = await D.car('audio'); return { rpm: a.rpm, gear: a.gear, shifting: a.shifting }; };
  // waits in sim time until the engine reads as asked (the hook is async, so it is polled every 0.05 s of sim)
  const waitEngine = async (ok, simS, label) => {
    const t0 = D.clock().t;
    for (;;) {
      const r = await rpmNow();
      if (ok(r)) return r;
      if (D.clock().t - t0 > simS) throw new Error(`${label}: not reached in ${simS} s of sim (${JSON.stringify(r)})`);
      await S.waitSim(0.05);
    }
  };
  const sample = async (label, windowS) => {
    const a = await D.car('audio', { windowS });
    const row = { label, rpm: a.rpm, soundRpm: a.soundRpm, gear: a.gear, band: a.band, onLoad: a.onLoad, voices: a.voices.map((v) => [v.loop, v.pitch, v.pitchRpm, v.db, v.audible]), pitchErrPct: a.pitchErrPct, pitchErrPctMax: a.window.pitchErrPctMax, audibleMax: a.window.audibleMax, busMeanDb: a.window.busMeanDb, busHoldDb: a.window.busHoldDb, busPeakDb: a.busPeakDb, gapMs: a.gapMs, shifts: a.shifts, tickMs: a.tickMs, missing: a.missing, masterMuted: a.masterMuted };
    S.log(`audio ${label}`, row);
    audio.samples.push(row);
    return row;
  };
  await D.teleport([0.5, 0, 60, 0]);
  await S.waitSim(2.0);
  await D.car('audio', { reset: true });
  const idle = await sample('idle', 0.8);
  D.input('throttle', 1);
  await S.waitSim(0.35);
  const launch = await sample('launch', 0.25);
  await waitEngine((r) => r.gear === 1 && r.rpm > 3000, 20, 'high in 1st');
  await sample('first_high', 0.2);
  await waitEngine((r) => r.gear === 2 && !r.shifting && r.rpm > 2300, 20, '2nd after the shift');
  await sample('second', 0.25);
  await waitEngine((r) => r.gear === 3 && !r.shifting && r.rpm > 2700, 40, 'full load in 3rd');
  const full = await sample('third_full_load', 0.5);
  D.input('throttle', 0);
  await stopNow();
  audio.ref.push(await calibrate('after'));
  const passes = audio.ref.map((f) => f.us).filter((x) => x > 0);
  audio.passUs = passes.length === audio.ref.length ? Math.round(passes.reduce((a, b) => a + b, 0) / passes.length * 100) / 100 : null;
  audio.speed = audio.passUs > 0 ? Math.round(audio.passUs / AUDIO_CAL_REF_US * 1000) / 1000 : null;
  audio.clean = audio.speed > 0 && audio.speed <= AUDIO_CLEAN_RATIO;
  audio.load = audio.ref.map((f) => f.load && f.load.avg1);
  if (!(audio.passUs > 0)) problems.push(`audio: no reference pass measured (${JSON.stringify(audio.ref)})`);
  // the meter's reading is its peak hold over the window (the mean of block peaks reads a slow idle low: at 800 rpm many
  // 11 ms mix blocks hold no firing pulse); the mean lift is printed beside it
  audio.liftDb = Math.round((full.busHoldDb - idle.busHoldDb) * 100) / 100;
  audio.meanLiftDb = Math.round((full.busMeanDb - idle.busMeanDb) * 100) / 100;
  audio.gapMs = full.gapMs;
  audio.shifts = full.shifts;
  for (const r of audio.samples) {
    if (!(r.pitchErrPctMax <= 3 && r.pitchErrPct <= 3)) problems.push(`audio ${r.label}: loop pitch ${r.pitchErrPctMax}% off the engine rpm (3 or less)`);
    if (!(r.audibleMax <= 2)) problems.push(`audio ${r.label}: ${r.audibleMax} loops heard at once (2 or less)`);
    r.judgedMs = audio.speed > 0 ? Math.round(r.tickMs / audio.speed * 10000) / 10000 : null;
    r.verdict = !(audio.speed > 0) ? 'no_reference' : !audio.clean ? (r.judgedMs < AUDIO_SLOW_CEIL_MS ? 'not_judged' : 'fail') : r.judgedMs < AUDIO_BUDGET_MS ? 'ok' : 'fail';
    const at = `raw ${r.tickMs} ms, reference pass ${audio.passUs} us = ${audio.speed} x the quiet ${AUDIO_CAL_REF_US} us, load ${audio.load.join(' and ')}`;
    S.log(`audio ${r.label} script cost: judged ${r.judgedMs} ms a tick at a quiet boot's speed (${at}): ${audio.clean ? r.verdict : r.verdict === 'fail' ? 'FAIL (over ' + AUDIO_SLOW_CEIL_MS + ' ms on a slow boot)' : 'NOT JUDGED (the reference over ' + AUDIO_CLEAN_RATIO + ' x: a slow boot)'}`);
    if (r.verdict === 'fail') problems.push(`audio ${r.label}: the script costs ${r.judgedMs} ms a tick at a quiet boot's speed (want under ${audio.clean ? AUDIO_BUDGET_MS : AUDIO_SLOW_CEIL_MS + ' on a slow boot'}; ${at})`);
    if (r.missing && r.missing.length) problems.push(`audio ${r.label}: missing loops ${r.missing.join(', ')}`);
  }
  if (!(launch.onLoad && launch.rpm >= 1300 && launch.rpm <= 1500)) problems.push(`audio launch: ${launch.rpm} rpm, on load ${launch.onLoad} (want the clutch slip at about 1,400 on load)`);
  if (!(full.shifts >= 2)) problems.push(`audio: ${full.shifts} shifts metered (want 2: 1 to 2 and 2 to 3)`);
  if (!(full.gapMs <= 20)) problems.push(`audio: a gap of ${full.gapMs} ms on the bus through the shifts (20 or less)`);
  if (!(audio.liftDb >= 6 && audio.liftDb <= 10)) problems.push(`audio: full load ${audio.liftDb} dB over idle on the bus meter (6 to 10)`);
  if (!(idle.busMeanDb > -60)) problems.push(`audio: the bus reads ${idle.busMeanDb} dB at idle (the engine is not heard)`);
} catch (err) {
  problems.push(`audio: ${String(err && err.message || err).slice(0, 300)}`);
}
const sum = {
  audio: { liftDb: audio.liftDb, meanLiftDb: audio.meanLiftDb, gapMs: audio.gapMs, shifts: audio.shifts, passUs: audio.passUs, speed: audio.speed, clean: audio.clean, load: audio.load, ref: audio.ref, samples: audio.samples.map((r) => [r.label, r.rpm, r.gear, r.pitchErrPctMax, r.audibleMax, r.busHoldDb, r.busMeanDb, r.tickMs, r.judgedMs, r.verdict]) },
  zeroTo100S: e.zeroTo100S, topSpeedKmh: e.topSpeedKmh, reachedKmh: e.reachedKmh, computedTopKmh: e.computedTopKmh,
  shift12: s12 && [s12.rpmBefore, s12.rpmAtShift, s12.rpmEngaged], rpmMoving: [e.minRpmMoving, e.maxRpmMoving], launchRpm: e.launchRpm,
  coast: [c.liftKmh, c.afterKmh, c.gear], ramp: [r.entryKmh, r.minKmh, r.exitKmh, r.lostKmh],
  shots: Object.fromEntries(Object.entries(infos).map(([k, i]) => [k, [i.kmh, i.gear, i.rpm, i.load]])),
  shifts: (e.shifts || []).map((x) => [x.from, x.to, x.atKmh, x.rpmBefore, x.rpmAtShift, x.rpmEngaged]), topFit: e.topFit,
};
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
