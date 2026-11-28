// P2-447: a small platform car's engine and driven axle on the course, input only (vehicle('run') presses the InputMap
// actions; staging is place() the way teleport does). The car's build sheet names its chassis (mono_fwd: front drive;
// van_rwd: rear drive; ladder_suv: rear drive) and its engine (engine: <id>, game/vehicles/platform/chassis_fit.gd).
//  - engine: full throttle from rest on the straight (engine_routes.gd engine): the 0 to 100 km/h time within `tol`
//    (default 15 percent) of `want0100` (the sheet's figure); the drive force per wheel (wheelDriveN, N, mean over the
//    0 to 100 run, [front left, front right, rear left, rear right]) is printed, and the axle that is not driven reads
//    0 N on both wheels while the driven axle carries all of it.
//  - `same` (optional, {zeroTo100S, topSpeedKmh}): the numbers the car drove before a change; each must repeat within
//    1 percent (the old tunes check: the Bichhoo on ladder_suv).
// Then two shots with real inputs (D.input; staged with teleport as the other platform shots are): the launch with the
// front (or rear) wheels pulling, and the car at speed on the straight; each logs the engine readout and wheel forces.
// params: {car (build sheet id), tag (shot suffix), axle ('front' | 'rear' | 'all', the driven axle; 'all' four wheel drive, P2-569), want0100 (s), tol, same}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'hatch_mule';
const TAG = P.tag || CAR;
const AXLE = P.axle || '';
const TOL = P.tol || 0.15;
const problems = [];
await D.load('course');
const used = await D.vehicle('use', { id: CAR });
D.timeScale(4);
await S.frames(2);
if (!used || !used.tune || used.tune.id !== CAR || !used.tune.drivetrain) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id} without a drivetrain`);
const fit = used && used.tune ? used.tune : {};
S.log(`${CAR} tune`, { id: fit.id, mass: fit.mass, layout: fit.drivetrain && fit.drivetrain.layout, frontShare: fit.drivetrain && fit.drivetrain.front_share,
  ratios: fit.drivetrain && fit.drivetrain.ratios, finalDrive: fit.drivetrain && fit.drivetrain.final_drive, radius: fit.radius });
const r = await D.vehicle('run', { test: 'engine' });
const { trace, ...e } = r || {};
S.log(`${CAR} engine`, e);
if (trace) S.log(`${CAR} engine trace`, trace);
const sum = { car: CAR, zeroTo100S: e.zeroTo100S, topSpeedKmh: e.topSpeedKmh, wheelDriveN: e.wheelDriveN, launchWheelDriveN: e.launchWheelDriveN };
if (P.want0100) {
  const lo = P.want0100 * (1 - TOL);
  const hi = P.want0100 * (1 + TOL);
  sum.want0100 = [P.want0100, +lo.toFixed(2), +hi.toFixed(2)];
  if (!(e.zeroTo100S >= lo && e.zeroTo100S <= hi)) problems.push(`0 to 100 km/h in ${e.zeroTo100S} s (want ${P.want0100} s within ${TOL * 100} percent: ${lo.toFixed(2)} to ${hi.toFixed(2)})`);
}
if (AXLE) {
  const w = e.wheelDriveN || [];
  const lw = e.launchWheelDriveN || [];
  const [on, off] = AXLE === 'all' ? [[0, 1, 2, 3], []] : AXLE === 'front' ? [[0, 1], [2, 3]] : [[2, 3], [0, 1]];
  if (w.length !== 4 || lw.length !== 4) problems.push(`no drive force per wheel (${JSON.stringify(w)})`);
  else {
    for (const i of off) if (w[i] !== 0 || lw[i] !== 0) problems.push(`wheel ${i} (not on the ${AXLE} axle) got ${w[i]} N drive (launch ${lw[i]} N)`);
    for (const i of on) if (!(w[i] > 100 && lw[i] > 100)) problems.push(`driven wheel ${i} got only ${w[i]} N (launch ${lw[i]} N)`);
    sum.drivenShare = +(on.reduce((a, i) => a + w[i], 0) / Math.max(1, w.reduce((a, b) => a + Math.abs(b), 0))).toFixed(4);
  }
}
if (P.same) {
  sum.same = {};
  for (const k of ['zeroTo100S', 'topSpeedKmh']) {
    const a = P.same[k];
    const b = e[k];
    const d = a ? Math.abs(b - a) / a : 1;
    sum.same[k] = { before: a, now: b, diffPct: +(d * 100).toFixed(3) };
    if (!(d <= 0.01)) problems.push(`${k} ${b} vs ${a} before (${(d * 100).toFixed(2)} percent, want 1 percent or less)`);
  }
}
D.timeScale(1);

// shots, real inputs only; each is taken with the sim held and the camera placed for the eye
const info = async (label) => {
  const i = await D.vehicle('info');
  S.log(`${label} info`, { kmh: i.kmh, gear: i.gear, rpm: i.rpm, load: i.load, wheelDriveN: i.wheelDriveN });
  return i;
};
const shotAt = async (name, side, up, ahead, look = 0.6) => {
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
try {
  await D.teleport([0.5, 0, 60, 0]);
  await S.waitSim(1.0);
  D.input('throttle', 1);
  await S.waitSim(0.6);
  const l = await shotAt(`${TAG}_launch`, -4.5, 1.0, 1.0, 0.5);
  sum.shotLaunch = { kmh: l.kmh, rpm: l.rpm, wheelDriveN: l.wheelDriveN };
  if (AXLE && Array.isArray(l.wheelDriveN)) {
    const off = AXLE === 'all' ? [] : AXLE === 'front' ? [2, 3] : [0, 1];
    if (off.some((i) => l.wheelDriveN[i] !== 0)) problems.push(`the launch shot reads drive on the ${AXLE === 'front' ? 'rear' : 'front'} wheels (${JSON.stringify(l.wheelDriveN)})`);
  }
  await S.until(() => D.state().player.speed * 3.6 > 80, { sim: 40, label: 'up to 80 km/h' });
  const s = await shotAt(`${TAG}_speed`, -3.0, 1.4, -7.0, 0.6);
  sum.shotSpeed = { kmh: s.kmh, gear: s.gear, rpm: s.rpm };
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.until(() => D.state().player.speed < 0.4, { sim: 30, label: 'stopped' });
  D.input('brake', 0);
} catch (err) {
  problems.push(`shots: ${String(err && err.message || err).slice(0, 300)}`);
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
