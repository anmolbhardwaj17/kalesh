// P2-328: the exhaust of the platform car in the car bay (load('carbay'), suv_mule, the d22 diesel; the afternoon light,
// so the heat shimmer shows). The drive is real inputs (D.input); staging is car('block') as in platform_rig, and the
// drawn running gear is posed at its travel ends only with the sim held (car('exhaust', {pose})) for the under shots.
//  1. bay_rear34 with the body at idle: the haze emits, no puff, the shimmer shows (afternoon), no effect casts a
//     shadow, 24 particles or fewer, each effect under 5 percent of the frame (car('exhaust') screenShare).
//  2. full throttle from rest (real input): 0.3 s later one puff is out (shot bay_rear34_puff, sim held); then foot off
//     and the brake; 2.0 s after the throttle the puff is gone (its last particle's life is over: goneAfterS under 2,
//     shot bay_rear34_puff_2s).
//  3. bay_under (bare chassis) at ride, full bump and full droop: the drawn exhaust clears the frame and every part
//     that moves with the wheels by 5 mm or more (car('exhaust') clearance), shots bay_under_exhaust_*; the droop is
//     also checked on the physics (the frame on a stand, the wheels hanging).
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
const fxCheck = (tag, e, want) => {
  const share = e.screenShare || {};
  S.log(`exhaust ${tag}`, { haze: e.haze, puff: e.puff, shimmer: e.shimmer, particles: e.particles, shadows: e.shadows, screenShare: share, tip: e.tip });
  if (!(e.particles <= 24)) problems.push(`${tag}: ${e.particles} particles (24 or fewer)`);
  if (!e.shadows) problems.push(`${tag}: an exhaust effect casts a shadow`);
  for (const k of ['haze', 'puff', 'shimmer']) if (!(share[k] < 0.05)) problems.push(`${tag}: the ${k} covers ${share[k]} of the frame (under 0.05)`);
  if (want.haze !== undefined && e.haze.emitting !== want.haze) problems.push(`${tag}: haze emitting ${e.haze.emitting} (want ${want.haze})`);
  if (want.shimmer !== undefined && e.shimmer.visible !== want.shimmer) problems.push(`${tag}: shimmer ${e.shimmer.visible} (want ${want.shimmer})`);
  return { haze: e.haze.emitting, hazeRatio: e.haze.ratio, puffs: e.puff.count, puffAgeS: e.puff.ageS, shimmer: e.shimmer.visible, heat: e.shimmer.heat, share };
};
const clearCheck = (tag, e) => {
  const c = e.clearance;
  S.log(`exhaust clearance ${tag}`, c);
  if (!(c.moving.minM >= 0.005)) problems.push(`${tag}: the exhaust ${c.moving.minM} m from ${c.moving.worst} (5 mm or more)`);
  if (!(c.frame.minM >= 0.005)) problems.push(`${tag}: the exhaust ${c.frame.minM} m from ${c.frame.worst} (5 mm or more)`);
  return { movingM: c.moving.minM, movingWorst: c.moving.worst, frameM: c.frame.minM, frameWorst: c.frame.worst };
};
const held = async (fn) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};

// 1. idle at ride, the body on
await D.car('block', { at: 'none' });
await S.waitSim(3.0);
await D.car('view', { name: 'bay_rear34', body: true });
await S.waitSim(1.5);
sum.idle = fxCheck('idle', await D.car('exhaust'), { haze: true, shimmer: true });
if (sum.idle.puffs !== 0) problems.push(`idle: ${sum.idle.puffs} puffs before any throttle`);
await S.shot('bay_rear34_idle');

// 2. the hard throttle: the puff at 0.3 s, gone by 2 s
const t0 = D.clock().t;
D.input('throttle', 1);
await S.until(() => D.clock().t - t0 >= 0.3, { sim: 2, label: '0.3 s of throttle' });
await held(async () => {
  await D.car('view', { name: 'bay_rear34', body: true });
  await D.frames(2);
  const e = await D.car('exhaust');
  sum.puff = fxCheck('puff', e, {});
  if (!(e.puff.count === 1 && e.puff.ageS <= 0.35)) problems.push(`puff: ${e.puff.count} puffs, the last ${e.puff.ageS} s old (want one, about 0.3 s)`);
  if (!(e.puff.goneAfterS < 2)) problems.push(`puff: lives ${e.puff.goneAfterS} s (gone within 2)`);
  await S.shot('bay_rear34_puff');
});
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => D.clock().t - t0 >= 2.0, { sim: 4, label: '2 s after the throttle' });
await held(async () => {
  await D.car('view', { name: 'bay_rear34', body: true });
  await D.frames(2);
  const e = await D.car('exhaust');
  sum.after2s = fxCheck('after_2s', e, {});
  if (!(e.puff.count === 1 && e.puff.ageS >= e.puff.goneAfterS)) problems.push(`2 s on: the puff is ${e.puff.ageS} s old and lives ${e.puff.goneAfterS} s (want gone)`);
  await S.shot('bay_rear34_puff_2s');
});
D.input('brake', 0);

// 3. the drawn exhaust under the car at ride, full bump and full droop
await D.car('block', { at: 'none' });
await S.waitSim(2.0);
await D.car('view', { name: 'bay_under', body: false });
await held(async () => {
  sum.ride = clearCheck('ride', await D.car('exhaust', { pose: 'ride' }));
  await S.shot('bay_under_exhaust_ride');
  sum.bump = clearCheck('bump', await D.car('exhaust', { pose: 'bump' }));
  await S.shot('bay_under_exhaust_bump');
  sum.twist = clearCheck('twist', await D.car('exhaust', { pose: 'twist' }));
});
const st = await D.car('block', { at: 'frame', h: 0.45 });
await D.car('view', { name: 'bay_under', body: false });
sum.droopPhysics = clearCheck('droop_physics', await D.car('exhaust'));
if (st.rig.wheelsTouching !== 0) problems.push(`droop: ${st.rig.wheelsTouching} wheels touch with the frame on the stand`);
await held(async () => {
  sum.droop = clearCheck('droop', await D.car('exhaust', { pose: 'droop' }));
  await S.shot('bay_under_exhaust_droop');
});
await D.car('block', { at: 'none' });
const stats = await D.car('stats');
sum.stats = { gearTris: stats.gearTris, drawCalls: stats.drawCalls, frame: stats.parts && stats.parts.rig_frame };
if (!(stats.gearTris <= 4500)) problems.push(`the running gear with the exhaust: ${stats.gearTris} triangles (4,500 or less)`);
if (!(stats.drawCalls <= 18)) problems.push(`the bare chassis with the exhaust: ${stats.drawCalls} draw calls (18 or less)`);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
