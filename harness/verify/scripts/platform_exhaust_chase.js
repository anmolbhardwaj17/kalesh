// P2-545: the exhaust at the owner's play view (the chase camera) in the car bay (load('carbay')), by day (15:30) and
// at night (21:00), for one car (params.car, default suv_bichhoo; tag params.tag). Real inputs for the drive.
// Per light: vehicle('use') starts the engine cold (the cold-start puff and the thicker haze of a cold engine); then
//  - exh_<tag>_cold_<light>: the rear close (2.3 m behind the pipe) 0.6 s after the start,
//  - exh_<tag>_idle_<light>: the chase view at a warm idle (the cold haze forced off: car('exhaust', {cold: 0})),
//  - exh_<tag>_idle_close_<light>: the rear close at a warm idle,
//  - exh_<tag>_pull_<light>: the chase view 0.5 s into a pull away at 70 percent throttle (sim held for the shot),
//  - exh_<tag>_pull_close_<light>: the rear close side view of the same moment.
// Checks: 24 particles or fewer, no effect casts a shadow, each effect under 5 percent of the frame at the chase view,
// a puff fires on the pull away, the haze emits at idle.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const TAG = P.tag || 'bichhoo';
await D.load('carbay');
await S.frames(3);
D.hud(false);
const problems = [];
const sum = {};
const held = async (fn) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};
const fx = (tag, e, chase) => {
  const share = e.screenShare || {};
  S.log(`exhaust ${tag}`, { fuel: e.fuel, haze: e.haze, puff: e.puff, shimmer: e.shimmer, cold: e.cold, particles: e.particles, shadows: e.shadows, screenShare: share });
  if (!(e.particles <= 24)) problems.push(`${tag}: ${e.particles} particles (24 or fewer)`);
  if (!e.shadows) problems.push(`${tag}: an exhaust effect casts a shadow`);
  if (chase) for (const k of ['haze', 'puff', 'shimmer']) if (!(share[k] < 0.05)) problems.push(`${tag}: the ${k} covers ${share[k]} of the frame (under 0.05)`);
  return { haze: e.haze.ratio, puffs: e.puff.count, shimmer: e.shimmer.visible, cold: e.cold, share };
};
// the rear close: behind and a little to the pipe's side, in the car's frame (front -Z, x right)
const closeRear = async () => {
  const r = await D.car('view', { name: 'bay_front', body: true, eye: [1.6, 0.95, 4.6], target: [0.2, 0.45, 2.0], fov: 45 });
  if (r && r.error) problems.push(`rear close: ${r.error}`);
};
const closeSide = async () => {
  const r = await D.car('view', { name: 'bay_front', body: true, eye: [2.6, 1.0, 3.6], target: [0.0, 0.45, 2.6], fov: 45 });
  if (r && r.error) problems.push(`side close: ${r.error}`);
};
const pass = async (light, hour) => {
  await D.timeOfDay({ hour, pin: true });
  const use = await D.vehicle('use', { id: CAR });
  if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}: ${use && use.error}`);
  await D.car('block', { at: 'none' });
  await closeRear();
  await S.waitSim(0.6);
  await held(async () => {
    await D.frames(2);
    sum[`cold_${light}`] = fx(`cold_${light}`, await D.car('exhaust'), false);
    await S.shot(`exh_${TAG}_cold_${light}`);
  });
  // a warm idle: the cold haze off, a few seconds for the start puff to clear
  await D.car('exhaust', { cold: 0 });
  await S.waitSim(3.0);
  await D.car('view', { name: 'bay_chase', body: true });
  await S.waitSim(0.5);
  await held(async () => {
    await D.frames(2);
    const e = await D.car('exhaust');
    sum[`idle_${light}`] = fx(`idle_${light}`, e, true);
    if (!e.haze.emitting) problems.push(`idle_${light}: the haze does not emit at idle`);
    await S.shot(`exh_${TAG}_idle_${light}`);
    await closeRear();
    await D.frames(2);
    await S.shot(`exh_${TAG}_idle_close_${light}`);
  });
  await D.car('block', { at: 'none' });
  await D.car('view', { name: 'bay_chase', body: true });
  const before = (await D.car('exhaust')).puff.count;
  const t0 = D.clock().t;
  D.input('throttle', 0.7);
  await S.until(() => D.clock().t - t0 >= 0.5, { sim: 2, label: '0.5 s of pull away' });
  await held(async () => {
    await D.frames(2);
    const e = await D.car('exhaust');
    sum[`pull_${light}`] = fx(`pull_${light}`, e, true);
    if (!(e.puff.count > before)) problems.push(`pull_${light}: no puff on the pull away (${e.puff.count} after ${before})`);
    await S.shot(`exh_${TAG}_pull_${light}`);
    await closeSide();
    await D.frames(2);
    await S.shot(`exh_${TAG}_pull_close_${light}`);
  });
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(1.5);
  D.input('brake', 0);
};
await pass('day', 15.5);
await pass('night', 21.0);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
