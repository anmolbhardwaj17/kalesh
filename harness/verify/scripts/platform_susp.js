// P2-325: the suspension per axle of the vehicle platform on the course, input only (vehicle('run') presses the InputMap
// actions; the bounce probe's push on the bumper is the one force that is not a key). suv_mule (the ladder_suv chassis
// under the mule_suv body): bounce (a push at each axle at rest: ride frequency front 1.15 to 1.35 Hz, rear 1.35 to 1.55
// Hz, settled within 2 cycles), a steady 30 m circle at 52 km/h (roll 3 to 5 degrees, all four wheels down), the full
// brake from 100 km/h (dive 1.5 to 3.0 degrees), full lock at 60 km/h (never tips), the one-sided course kerb at 40 km/h
// (roll under 8 degrees, fewer than 6 bottomed ticks), the flyover deck joints at 100 km/h (no wheel off outside the
// joint window), a hard launch and the handbrake (the wheel spin state). Then shots with real inputs (D.input): the mule
// with its right wheels up the kerb slab, rolled in a right hand circle, nose down under the brake.
const S = window.__sim;
const D = S.D;
await D.load('course');
const used = await D.vehicle('use', { id: 'suv_mule' });
D.timeScale(4);
await S.frames(2);
const problems = [];
const run = async (test, o = {}) => {
  const r = await D.vehicle('run', { test, ...o });
  S.log(`suv_mule ${test}`, r);
  return r;
};
if (!used || !used.tune || used.tune.id !== 'suv_mule' || !used.tune.axleSprings) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id} without the suspension per axle`);
const b = await run('bounce');
for (const [axle, lo, hi] of [['front', 1.15, 1.35], ['rear', 1.35, 1.55]]) {
  const a = b[axle] || {};
  if (!a.ok) problems.push(`${axle} bounce not read (${JSON.stringify(a)})`);
  else {
    if (!(a.rideHz >= lo && a.rideHz <= hi)) problems.push(`${axle} bounce ${a.rideHz} Hz (want ${lo} to ${hi}; damped ${a.dampedHz} Hz, zeta bump ${a.zetaBump} rebound ${a.zetaRebound})`);
    if (!(a.settledCycles <= 2)) problems.push(`${axle} bounce settled after ${a.settledCycles} cycles (want 2 or fewer)`);
  }
}
const c = await run('circle', { radius: 30, kmh: 52 });
if (!(c.meanRollDeg >= 3 && c.meanRollDeg <= 5)) problems.push(`circle roll ${c.meanRollDeg} degrees at ${c.lateralG} g (want 3 to 5)`);
if (c.minWheelsInContact !== 4) problems.push(`a wheel left the ground in the circle (${c.minWheelsInContact} down)`);
if (!(c.lateralG >= 0.62 && c.lateralG <= 0.78)) problems.push(`the circle ran at ${c.lateralG} g, not about 0.7 (radius ${c.turnRadiusM} m at ${c.heldKmh} km/h)`);
const d = await run('dive', { kmh: 100 });
if (!(d.peakDiveDeg >= 1.5 && d.peakDiveDeg <= 3.0)) problems.push(`brake dive ${d.peakDiveDeg} degrees (want 1.5 to 3.0; mean ${d.meanDiveDeg})`);
const l = await run('lock', { kmh: 60 });
if (l.flipped) problems.push('full lock at 60 km/h tipped the car');
const k = await run('kerb');
if (!k.finished) problems.push('the kerb run did not reach the end of the slab');
if (!(k.maxRollDeg < 8)) problems.push(`kerb roll ${k.maxRollDeg} degrees (want under 8)`);
if (!(k.bottomedTicks < 6)) problems.push(`${k.bottomedTicks} bottomed ticks on the kerb (want fewer than 6)`);
const f = await run('flyover');
if (!f.finished) problems.push('the flyover run did not reach the last joint');
if (f.lossTicksBefore !== 0) problems.push(`${f.lossTicksBefore} wheel-off ticks before the joint window`);
const sp = await run('spin');
if (!(sp.rearLockedTicks > 0 && sp.rearLockedTicks === sp.handbrakeRollingTicks)) problems.push(`the rear wheels read locked ${sp.rearLockedTicks} of ${sp.handbrakeRollingTicks} rolling ticks under the handbrake`);
if (!(sp.maxDrivenSlipMs > 0)) problems.push(`the driven wheels never turned ahead of the ground on the launch (${sp.maxDrivenSlipMs} m/s)`);
D.timeScale(1);

// shots, real inputs only; each is taken with the sim held and the camera placed for the eye
const stopNow = async () => {
  D.input('throttle', 0);
  D.input('steer', 0);
  D.input('brake', 1);
  await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 10, label: 'stopped' });
  D.input('brake', 0);
};
const shotAt = async (name, side, up, ahead, look = 0.7) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: `hold for ${name}` });
  const pl = D.state().player;
  const h = pl.heading;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  // right of the car is (cos h, sin h) in x, z
  const rx = -fz;
  const rz = fx;
  await D.setCamera({ pos: [pl.pos[0] + rx * side + fx * ahead, pl.pos[1] + up, pl.pos[2] + rz * side + fz * ahead], target: [pl.pos[0], pl.pos[1] + look, pl.pos[2]] });
  await D.frames(3);
  await S.shot(name);
  await D.setCamera(null);
  await D.hold({ release: true });
};
// the kerb: right wheels on the side slab (x 60.2 to 70, z -60 to -90), left on the road
await D.teleport([59.725, 0, -40, 0]);
await S.waitSim(1.0);
D.input('throttle', 0.35);
await S.until(() => D.state().player.pos[2] < -64, { sim: 20, label: 'both axles up the kerb' });
await stopNow();
await S.waitSim(1.0);
await shotAt('platform_susp_kerb', -1.2, 1.0, 6.5, 0.6);
// a right hand circle at about 45 km/h: the body rolls out of the turn
await D.teleport([350, 0, -760, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 40, { sim: 20, label: 'up to 40 km/h' });
D.input('throttle', 0.55);
D.input('steer', 0.28);
await S.waitSim(4.0);
await shotAt('platform_susp_circle', 0, 1.1, 7.0, 0.7);
await stopNow();
// under the full brake from about 70 km/h: the nose dives
await D.teleport([0.5, 0, 60, 0]);
await S.waitSim(1.0);
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 70, { sim: 30, label: 'up to 70 km/h' });
D.input('throttle', 0);
D.input('brake', 1);
await S.waitSim(0.5);
await shotAt('platform_susp_dive', -4.5, 0.8, 0, 0.6);
await stopNow();
const sum = {
  bounceFrontHz: b.front && b.front.rideHz, bounceRearHz: b.rear && b.rear.rideHz, circleRollDeg: c.meanRollDeg, circleG: c.lateralG,
  peakDiveDeg: d.peakDiveDeg, lock60Flipped: l.flipped, kerbRollDeg: k.maxRollDeg, kerbBottomed: k.bottomedTicks, flyoverLossBefore: f.lossTicksBefore,
  rearLockedTicks: sp.rearLockedTicks, launchSlipMs: sp.maxDrivenSlipMs,
};
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
