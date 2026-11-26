// P2-455: the Bichhoo's finish views, by day and by night, in the car bay (load('carbay')), the car staged as
// platform_import stages it (car('block'); nothing moves the car). The permanent test views of the faults the P2-344
// critic saw at 1 to 3 m (the cabin behind the glass as flat dark blocks, black slivers on the door shut lines, a
// faceted lower front bumper, bright dashes on the rear glass, the glass pure black at night) at the same cameras,
// plus closer ones (the front door's shut line at 1.3 m, the lower bumper at 1.2 m, the rear side glass at 1.6 m) and
// the critic's views (bay_front34, bay_rear34, bay_side, bay_chase, bay_lamp_fl, bay_wheel_fl by day; bay_front34,
// bay_rear34 and the side close at night, 21:00).
// params: {car (build sheet id, default suv_bichhoo), tag (shot suffix, default bichhoo), night (false: day only),
// only (a list of view names: those alone), paint ('#rrggbb': a respray before the views, P2-460 round 2: the
// _bichhoo and _raw views in the same grey, so a ripple compares fairly; a near-white paint hides it)}.
// Shots bichhoo_<view>_<tag> (day) and bichhoo_<view>_night_<tag>. Checks: the car is the asked pack and
// body_pack_check passes; every view is posed.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const TAG = P.tag || 'bichhoo';
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const use = await D.vehicle('use', { id: CAR });
if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}: ${use && use.error}`);
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
const b = await D.car('body');
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.slice(0, 6).join(', ')}`);
S.log('body', { ok: b.check.ok, tris: b.check.stats.tris, drawCalls: b.car.drawCalls });
if (P.paint) {
  const pr = await D.car('paint', { colour: P.paint });
  if (!pr || pr.ok === false) problems.push(`car('paint') did not take ${P.paint}: ${pr && pr.error}`);
  await D.frames(2);
}
// eye and target in the car's frame (front -Z, x right), metres; the first four are platform_import's close views
const CLOSE = {
  close_front34: [[-2.3, 1.5, -3.6], [-0.4, 0.8, -1.4], 40],
  close_front: [[0.35, 1.1, -4.6], [0.0, 0.85, -2.1], 40],
  close_side: [[-2.9, 1.25, 0.9], [-0.9, 1.1, 1.0], 40],
  close_rear: [[-0.35, 1.25, 4.8], [0.0, 1.05, 2.3], 40],
  close_shut: [[-2.15, 1.05, -0.15], [-0.95, 0.85, -0.05], 45],
  close_bumper: [[-1.5, 0.95, -3.35], [-0.55, 0.62, -2.35], 45],
  close_cabin: [[-2.45, 1.5, 0.75], [-0.85, 1.25, 0.95], 45],
};
const FIXED = ['bay_front34', 'bay_rear34', 'bay_side', 'bay_chase', 'bay_lamp_fl', 'bay_wheel_fl'];
const shoot = async (night) => {
  const sfx = night ? `night_${TAG}` : TAG;
  const pick = (list) => (P.only ? list.filter((v) => P.only.includes(v)) : list);
  const fixed = pick(night ? ['bay_front34', 'bay_rear34'] : FIXED);
  for (const v of fixed) {
    const r = await D.car('view', { name: v, body: true });
    if (r && r.error) problems.push(`${v}: ${r.error}`);
    await D.frames(4);
    await S.shot(`bichhoo_${v}_${sfx}`);
  }
  const close = pick(night ? ['close_side', 'close_front34', 'close_rear'] : Object.keys(CLOSE));
  for (const k of close) {
    const [eye, at, fov] = CLOSE[k];
    const r = await D.car('view', { name: 'bay_front', body: true, eye, target: at, fov });
    if (r && r.error) problems.push(`${k}: ${r.error}`);
    await D.frames(4);
    await S.shot(`bichhoo_${k}_${sfx}`);
  }
};
await shoot(false);
if (P.night !== false) {
  await D.timeOfDay({ hour: 21.0, pin: true });
  await S.waitSim(1.0);
  await shoot(true);
}
if (problems.length) return S.failed(problems.join('; '), { car: CAR });
return S.ok({ car: CAR, tris: b.check.stats.tris, drawCalls: b.car.drawCalls });
