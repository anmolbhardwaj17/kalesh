// P2-341: the Bichhoo's finish on the imported body in the car bay (load('carbay'); the car staged as
// platform_import stages it, car('block'), and moved only by the real pedals, D.input): its lamps by day and at
// night, the brake lamps on braking, the pool light at the lamp mount, the paint list, the badges and plates.
//  1. day (15:30): car('body'): body_pack_check passes, the player level's triangles (300,000 or less) and the whole
//     car's draw calls (24 or fewer); the lamps off (car('lamps')); car('paint'): the colour the sheet's list gave by
//     the car's seed. Shots p2341_<view>_<tag>: bay_lamp_fl, tail_close (the left tail lamp at about 2 m), bay_front,
//     bay_rear (the plates and badges at about 3 m), bay_front34, bay_rear34, badge_bonnet (the bonnet's word at 1.2 m).
//  2. paint: the six colours of the suv list on the body (car('paint', {colour})), bay_front34 each:
//     p2341_paint_<i>_<tag> (tools/vehicles/paint_sheet.mjs makes the 6-up sheet); 100 seeds through car('paint',
//     {seed}) count the colours they give (5 or more); then the car's own pick again.
//  3. night (21:00): the low beam on by itself (car('lamps') lowAuto and the night share), car('parts') pool: each head
//     lamp's spot 2 cm or less from its mount and from the lamp's lit pieces; shots bay_lamp_fl, tail_close,
//     bay_front34, bay_rear34, bay_pool at night.
//  4. the brake: roll forward on the throttle, the brake pedal while rolling: lamp_brake 1; shots tail_close and
//     bay_rear34 at night with the brake on. Foot off: the brake lamps off.
// params: {car (build sheet id, default suv_bichhoo), tag (default bichhoo), paint (false: skip 2)}.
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
const sum = {};
const held = async (fn) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};
// eye and target in the car's frame (front -Z, x right), metres
const CUSTOM = {
  tail_close: [[-1.75, 1.45, 3.95], [-0.72, 1.2, 2.1], 45],
  badge_bonnet: [[-0.25, 1.35, -3.5], [0.0, 1.05, -2.25], 35],
};
const view = async (name) => {
  const c = CUSTOM[name];
  const r = c ? await D.car('view', { name: 'bay_front', body: true, eye: c[0], target: c[1], fov: c[2] }) : await D.car('view', { name, body: true });
  if (r && r.error) problems.push(`${name}: ${r.error}`);
  await D.frames(4);
};
const shot = async (name, sfx) => { await view(name); await S.shot(`p2341_${name}_${sfx}`); };
const night = () => { const t = D.state().time; return t && t.live ? +t.live.night : 0; };
const lowOn = (l) => (l.lowAuto ? night() > 0.5 : l.lamp_low > 0);

const use = await D.vehicle('use', { id: CAR });
if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}: ${use && use.error}`);
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
await view('bay_front34');
const b = await D.car('body');
sum.check = { ok: b.check.ok, errors: b.check.errors.slice(0, 6), tris: b.check.stats.tris };
sum.drawCalls = b.car.drawCalls;
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.slice(0, 6).join(', ')}`);
if (!(b.check.stats.tris <= 300000)) problems.push(`the player level has ${b.check.stats.tris} triangles (300,000 or less)`);
// params.drawMax (default 24): since P2-535 the running gear's hidden parts draw as one skinned mesh (rig_merge.gd), so a
// mono_fwd car's rig is five surfaces (four wheels and the gear) and no scenario needs more than the default
if (!(b.car.drawCalls <= (P.drawMax ?? 24))) problems.push(`the car draws ${b.car.drawCalls} surfaces (${P.drawMax ?? 24} or fewer): ${JSON.stringify(b.car.byNode)}`);
S.log('body', sum);

// 1. day
let lp = await D.car('lamps');
sum.lampsDay = { lowOn: lowOn(lp), night: night(), brake: lp.lamp_brake, pool: lp.pool };
if (lowOn(lp) || lp.lamp_brake || lp.lamp_reverse || lp.lamp_high || lp.lamp_hazard) problems.push(`by day a lamp is on: ${JSON.stringify(lp)}`);
if ((lp.pool || []).some((p) => p.visible)) problems.push('by day the pool lights are on');
const own = await D.car('paint');
sum.paintOwn = own;
if (!own.colours || !own.colours.includes(own.paint)) problems.push(`the car's paint ${own.paint} is not of its list ${own.list}`);
for (const v of ['bay_lamp_fl', 'tail_close', 'bay_front', 'bay_rear', 'bay_front34', 'bay_rear34', 'badge_bonnet']) await shot(v, TAG);

// 2. the paint list
if (P.paint !== false) {
  // the distinct colours in list order (the car list holds its whites twice, P2-448)
  // params.pick (P2-453): indices into those distinct colours, so the sheet shows six that read apart (the car list's
  // first two whites, #eeeeec and #e9e8e2, look the same at 1600 px)
  const all = [...new Set(own.colours || [])];
  const cols = Array.isArray(P.pick) ? P.pick.map((k) => all[k]).filter(Boolean) : all;
  sum.paintSheet = cols.slice(0, 6);
  if (cols.length < 6) problems.push(`the paint list has ${cols.length} colours (6 for the sheet)`);
  for (let i = 0; i < Math.min(6, cols.length); i++) {
    await D.car('paint', { colour: cols[i] });
    await view('bay_front34');
    await S.shot(`p2341_paint_${i}_${TAG}`);
  }
  const seen = new Set();
  for (let s = 0; s < 100; s++) seen.add((await D.car('paint', { seed: s })).paint);
  sum.seedColours = [...seen];
  if (seen.size < 5) problems.push(`100 seeds give ${seen.size} colours (5 or more)`);
  await D.car('paint', { colour: own.paint });
}

// 3. night
await D.timeOfDay({ hour: 21.0, pin: true });
await S.waitSim(1.0);
lp = await D.car('lamps');
sum.lampsNight = { lowOn: lowOn(lp), night: night(), pool: lp.pool };
if (!lowOn(lp)) problems.push(`at night the low beam is off: ${JSON.stringify(lp)}`);
const parts = await D.car('parts');
sum.pool = parts.pool;
for (const p of parts.pool || []) {
  if (!(p.toMountMm <= 20)) problems.push(`${p.light}: ${p.toMountMm} mm from its lamp mount (20 or less)`);
  if (!(p.toLightMm !== null && p.toLightMm <= 20)) problems.push(`${p.light}: ${p.toLightMm} mm from the lamp's lit pieces (20 or less)`);
  if (!p.visible) problems.push(`${p.light} is off at night`);
}
if ((parts.pool || []).length !== 2) problems.push(`${(parts.pool || []).length} pool lights (2)`);
S.log('night', sum.lampsNight, sum.pool);
const NS = `night_${TAG}`;
for (const v of ['bay_lamp_fl', 'tail_close', 'bay_front34', 'bay_rear34', 'bay_pool']) await shot(v, NS);

// 4. the brake while rolling (real pedals)
D.input('throttle', 0.7);
await S.until(() => D.state().player.speed * 3.6 > 20, { sim: 15, label: 'up to 20 km/h' });
D.input('throttle', 0);
D.input('brake', 0.6);
await S.waitSim(0.15);
await held(async () => {
  const l = await D.car('lamps');
  sum.brake = { kmh: +(D.state().player.speed * 3.6).toFixed(2), lamp_brake: l.lamp_brake };
  if (l.lamp_brake !== 1) problems.push(`braking at ${sum.brake.kmh} km/h: the brake lamps are off`);
  await shot('tail_close', `brake_${TAG}`);
  await shot('bay_rear34', `brake_${TAG}`);
});
D.input('brake', 0);
await S.waitSim(0.3);
lp = await D.car('lamps');
sum.brakeOff = lp.lamp_brake;
// standing still with the pedal up the brake lamps are off (a stop backs the car only with the pedal held)
if (lp.lamp_brake) problems.push(`foot off: the brake lamps still on ${JSON.stringify(lp)}`);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
