// P2-342 criterion 2: the Bichhoo's body motion on the course, input only (vehicle('run') presses the InputMap actions
// and stages with place(), as teleport does): roll at about 0.7 g on a steady 30 m circle (3 to 5 degrees), dive under
// the full brake from 100 km/h (1.5 to 3 degrees), squat at a full throttle launch (1 to 2.5 degrees), full lock at
// 20, 40, 60 and 80 km/h on flat ground (never tips), and five handbrake turns at 50 km/h aimed at 90 degrees (each
// ends within 25 degrees). Then three chase shots with real inputs (D.input) in the game's chase camera: rolled in a
// right hand circle, nose down under the brake, squatting at a launch. params: {car (default suv_bichhoo)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const car = P.car || 'suv_bichhoo';
await D.load('course');
const used = await D.vehicle('use', { id: car });
D.timeScale(4);
await S.frames(2);
const problems = [];
if (!used || !used.tune || used.tune.id !== car) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not ${car}`);
const run = async (test, o = {}) => {
  const r = await D.vehicle('run', { test, ...o });
  S.log(`${car} ${test}`, r);
  return r;
};
const c = await run('circle', { radius: 30, kmh: 52 });
if (!(c.meanRollDeg >= 3 && c.meanRollDeg <= 5)) problems.push(`circle roll ${c.meanRollDeg} degrees at ${c.lateralG} g (want 3 to 5)`);
if (!(c.lateralG >= 0.62 && c.lateralG <= 0.78)) problems.push(`the circle ran at ${c.lateralG} g, not about 0.7`);
const d = await run('dive', { kmh: 100 });
if (!(d.peakDiveDeg >= 1.5 && d.peakDiveDeg <= 3.0)) problems.push(`brake dive ${d.peakDiveDeg} degrees (want 1.5 to 3)`);
const q = await run('squat');
if (!(q.peakSquatDeg >= 1 && q.peakSquatDeg <= 2.5)) problems.push(`launch squat ${q.peakSquatDeg} degrees (want 1 to 2.5)`);
const l = await run('lock_ladder', { speeds: [20, 40, 60, 80] });
for (const row of l.rows || []) if (row.tipped) problems.push(`full lock at ${row.kmh} km/h tipped the car`);
const h = await run('handbrake_turn', { kmh: 50, runs: 5, aimDeg: 90, releaseDeg: P.releaseDeg || 55 });
if (!(h.within === 5)) problems.push(`${h.within} of 5 handbrake turns ended within 25 degrees of the aim (worst ${h.worstErrorDeg}; ${JSON.stringify((h.rows || []).map((x) => x.turnedDeg))})`);
D.timeScale(1);

// three chase shots in the game's chase camera, real inputs only (the start of each is staged, as teleport does)
const stopNow = async () => {
  D.input('throttle', 0);
  D.input('steer', 0);
  D.input('brake', 1);
  await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 12, label: 'stopped' });
  D.input('brake', 0);
};
await D.teleport([350, 0, -760, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 45, { sim: 20, label: 'up to 45 km/h' });
D.input('throttle', 0.6);
D.input('steer', 0.3);
await S.waitSim(4.0);
await S.shot('suv_motion_roll');
await stopNow();
await D.teleport([0.5, 0, 60, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 70, { sim: 30, label: 'up to 70 km/h' });
D.input('throttle', 0);
D.input('brake', 1);
await S.waitSim(0.45);
await S.shot('suv_motion_dive');
await stopNow();
await S.waitSim(1.0);
D.input('throttle', 1);
await S.waitSim(0.6);
await S.shot('suv_motion_squat');
await stopNow();
// P2-326 note: at full lock the rig's front arm legs dipped into the inner tyre (counted on the mule's tyre); count the
// rig and body vertices inside each front tyre at rest at full lock either way, on the Bichhoo's own wheels
const lockCross = {};
for (const [side, st] of [['right', 1], ['left', -1]]) {
  D.input('steer', st);
  await S.waitSim(1.5);
  const w = await D.car('wheels');
  lockCross[side] = (w.wheels || []).slice(0, 2).map((x) => [x.crossVerts ?? null, x.bodyCrossVerts ?? null]);
  D.input('steer', 0);
  await S.waitSim(1.0);
}
S.log('front tyres at full lock: [rig verts, body verts] inside, front left then front right', lockCross);
const crossTotal = Object.values(lockCross).flat().reduce((a, [r, b]) => a + (r || 0) + (b || 0), 0);
// counted and printed (test_rig bounds the rig's grazes at full lock; the clearance is a P2-342 follow-up)
if (crossTotal > 0) S.log(`at full lock ${crossTotal} rig or body vertices sit inside a front tyre`);
const sum = {
  circleRollDeg: c.meanRollDeg, circleG: c.lateralG, peakDiveDeg: d.peakDiveDeg, peakSquatDeg: q.peakSquatDeg,
  lockRows: (l.rows || []).map((x) => `${x.kmh}:${x.maxRollDeg}deg${x.tipped ? ' TIPPED' : ''}`).join(' '),
  handbrakeTurnedDeg: (h.rows || []).map((x) => x.turnedDeg), handbrakeWithin: h.within, lockCross, lockCrossTotal: crossTotal,
};
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
