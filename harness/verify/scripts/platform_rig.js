// P2-326: the visible running gear of the platform car in the car bay (load('carbay'), suv_mule, the bare chassis).
// Staging only through car('block') (a block under a wheel or the frame, then the car settles by physics, as a
// teleport stages); the drive is real inputs (D.input). Checks, each with its shots:
//  - at ride, with a 0.10 m block under the front left wheel, and with the frame on a stand so the wheels hang: the
//    drawn hub within 3 mm of the physics wheel, the drawn coil length within 5 mm of the physics one, every loaded
//    tyre on the ground with gap and sink under 5 mm (shots bay_wheel_fl_*, bay_under_*, bay_side_*);
//  - full right lock at rest: the inner front wheel turned 2 to 6 degrees more than the outer (shot bay_front_lock);
//  - car('stats') in bay_front34: one wheel 1,800 triangles or less, the gear without wheels 4,500, 18 draw calls;
//  - at 40 km/h the drawn wheel spin within 2 percent of the road speed (shot bay_drive_40), then the handbrake: the
//    rear wheels stop turning within 0.2 s.
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
const problems = [];
const sum = {};
const rigCheck = (tag, r, hanging = false) => {
  S.log(`rig ${tag}`, { worst: r.worst, touching: r.wheelsTouching, wheels: r.wheels.map((w) => ({ i: w.wheel, hubErrMm: w.hubErrMm, coilErrMm: w.coilErrMm, coilM: w.coilDrawnM, x: w.suspXM, gapMm: w.tyreGapMm, touches: w.touches })) });
  if (!(r.worst.hubMm <= 3)) problems.push(`${tag}: a drawn hub ${r.worst.hubMm} mm from the physics wheel (3 or less)`);
  if (!(r.worst.coilMm <= 5)) problems.push(`${tag}: a drawn coil ${r.worst.coilMm} mm off the physics length (5 or less)`);
  if (!(r.worst.tyreMm < 5)) problems.push(`${tag}: a loaded tyre ${r.worst.tyreMm} mm off the ground (under 5)`);
  if (hanging) {
    if (r.wheelsTouching !== 0) problems.push(`${tag}: ${r.wheelsTouching} wheels still touch with the frame on the stand`);
    for (const w of r.wheels) if (!(w.tyreGapMm > 20)) problems.push(`${tag}: wheel ${w.wheel} hangs only ${w.tyreGapMm} mm over the ground`);
  } else if (r.wheelsTouching !== 4) problems.push(`${tag}: ${r.wheelsTouching} of 4 wheels rest on the ground`);
  sum[tag] = { hubMm: r.worst.hubMm, coilMm: r.worst.coilMm, tyreMm: r.worst.tyreMm, touching: r.wheelsTouching };
};
const shots = async (tag, names) => {
  for (const n of names) {
    await D.car('view', { name: n });
    await S.shot(`${n}_${tag}`);
  }
};
const views = ['bay_wheel_fl', 'bay_under', 'bay_side'];
// 1. at ride
let b = await D.car('block', { at: 'none' });
rigCheck('ride', b.rig);
await shots('ride', views);
rigCheck('ride_after_shots', await D.car('rig'));
// 2. a 0.10 m block under the front left wheel
b = await D.car('block', { at: 'fl', h: 0.1 });
rigCheck('block_fl', b.rig);
const fl = b.rig.wheels[0];
// the block lifts that corner: the body tilts over it (the anti-roll bars share the load), so the wheel goes into bump
// by part of the block and the diagonal wheel by about as much
if (!(fl.suspXM > 0.01 && fl.suspXM > b.rig.wheels[1].suspXM)) problems.push(`the blocked front left wheel is pushed only ${fl.suspXM} m into bump (front right ${b.rig.wheels[1].suspXM})`);
sum.blockFlBumpM = fl.suspXM;
await shots('block_fl', views);
// 3. the frame on a stand, the wheels hanging at full droop
b = await D.car('block', { at: 'frame', h: 0.45 });
rigCheck('frame_stand', b.rig, true);
await shots('frame_stand', views);
// 4. full right lock at rest (real input)
await D.car('block', { at: 'none' });
D.input('steer', 1);
await S.waitSim(1.5);
const lock = await D.car('rig');
S.log('full lock', { steer: lock.wheels.slice(0, 2).map((w) => w.steerDeg), innerMinusOuter: lock.steerInnerMinusOuterDeg });
sum.lockSteerDeg = lock.wheels.slice(0, 2).map((w) => w.steerDeg);
sum.lockInnerMinusOuterDeg = lock.steerInnerMinusOuterDeg;
if (!(lock.steerInnerMinusOuterDeg >= 2 && lock.steerInnerMinusOuterDeg <= 6)) problems.push(`full lock: inner minus outer ${lock.steerInnerMinusOuterDeg} degrees (2 to 6)`);
// the inner wheel of a right turn is the right one (wheel 1)
if (!(Math.abs(lock.wheels[1].steerDeg) > Math.abs(lock.wheels[0].steerDeg))) problems.push('full right lock: the right (inner) wheel is not the one turned more');
await D.car('view', { name: 'bay_front' });
await S.shot('bay_front_lock');
D.input('steer', 0);
await S.waitSim(1.0);
// 5. the budgets
await D.car('view', { name: 'bay_front34' });
const st = await D.car('stats');
S.log('stats', st);
sum.stats = { wheelTris: st.wheelTris, gearTris: st.gearTris, drawCalls: st.drawCalls, frameGearDrawCalls: st.frameGearDrawCalls };
if (!(st.wheelTris <= 1800)) problems.push(`one wheel ${st.wheelTris} triangles (1,800 or less)`);
if (!(st.gearTris <= 4500)) problems.push(`the gear without wheels ${st.gearTris} triangles (4,500 or less)`);
if (!(st.drawCalls <= 18)) problems.push(`the bare chassis ${st.drawCalls} draw calls (18 or less)`);
await S.shot('bay_front34');
// 6. drive north up the strip to 40 km/h and hold it (real inputs), the chase camera
await D.car('view', { name: 'bay_chase' });
D.input('throttle', 1);
await S.until(() => D.state().player.speed * 3.6 > 38, { sim: 20, label: 'up to 40 km/h' });
for (let k = 0; k < 30; k++) {
  const kmh = D.state().player.speed * 3.6;
  D.input('throttle', Math.max(0, Math.min(1, 0.25 + (40 - kmh) * 0.12)));
  await S.waitSim(0.1);
}
const ratios = [];
for (let k = 0; k < 8; k++) {
  const r = await D.car('rig');
  const road = (r.kmh / 3.6) / r.tyreRadiusM;
  for (const w of r.wheels) ratios.push({ wheel: w.wheel, kmh: r.kmh, ratio: w.drawnSpinRadS / road });
  await S.waitSim(0.12);
}
const worstRatio = ratios.reduce((m, x) => Math.max(m, Math.abs(x.ratio - 1)), 0);
sum.spinAt40 = { worstPercent: +(worstRatio * 100).toFixed(2), kmh: +ratios[ratios.length - 1].kmh.toFixed(1) };
S.log('spin at 40 km/h', sum.spinAt40);
if (!(worstRatio <= 0.02)) problems.push(`at 40 km/h a drawn wheel turns ${(worstRatio * 100).toFixed(2)} percent off the road speed (2 or less)`);
await S.shot('bay_drive_40');
// 7. the handbrake: the rear wheels stop turning
D.input('throttle', 0);
const t0 = D.clock().t;
D.input('handbrake', true);
let stopS = null;
for (let k = 0; k < 60; k++) {
  const r = await D.car('rig');
  if (r.wheels[2].drawnSpinRadS === 0 && r.wheels[3].drawnSpinRadS === 0 && r.wheels[2].locked && r.wheels[3].locked) { stopS = D.clock().t - t0; break; }
}
sum.handbrakeStopS = stopS == null ? null : +stopS.toFixed(3);
S.log('handbrake', { stopS: sum.handbrakeStopS });
if (!(stopS != null && stopS <= 0.2)) problems.push(`the rear wheels kept turning ${stopS} s under the handbrake (0.2 or less)`);
await S.shot('bay_handbrake');
D.input('handbrake', false);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 15, label: 'stopped' });
D.input('brake', 0);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
