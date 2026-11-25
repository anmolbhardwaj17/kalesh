// P2-344 round 2 (written before the breaking parts task P2-337, which adds hanging, cracked and fallen parts to this
// same scenario): three head-on hits at 50 km/h into the course's wall across the flyover lane, real inputs only (each
// run staged on the flat lane facing south with car('fit', {at, heading}) as platform_fit stages it, then throttle with
// a speed hold into the wall). Today's checks, what the body pack must keep through repeated hits: every hit is found
// (the speed falls by over a third within 0.2 s), after each the car settles on 4 wheels, upright, body_pack_check still
// passes, every part is still in the merged body (no part apart: none can come off before P2-337), the doors, bonnet and
// tailgate still open about their hinges (car('open') at 1.0 then shut, the hinge edge under 5 mm), and the car still
// drives (2 s of throttle in reverse moves it over 1 m). Printed: each hit's speed and speed change, the health (no loss
// model yet, P2-336). Shots platform_crash_parts_<n> (the nose from the side after hit n) and a night shot
// platform_crash_parts_night (the head lamps after the third hit). params: {car (default suv_bichhoo), kmh (50), hits (3)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const TARGET = P.kmh || 50;
const HITS = P.hits || 3;
const LANE_X = 100.0;
await D.load('course');
await S.frames(3);
D.hud(false);
const use = await D.vehicle('use', { id: CAR });
const problems = [];
const usedId = use && (use.id || (use.tune && use.tune.id));
const sum = { car: usedId, hits: [] };
if (usedId !== CAR) problems.push(`vehicle('use') gave ${usedId}, not ${CAR}`);
const kmh = () => D.state().player.speed * 3.6;

for (let n = 1; n <= HITS; n++) {
  await D.car('fit', { at: [LANE_X, -20], heading: Math.PI, settleS: 2 });
  const samples = [];
  let hit = null;
  let after = Infinity;
  let t0 = null;
  for (let k = 0; k < 60 * 40; k++) {
    const v = kmh();
    if (hit === null) {
      D.input('throttle', Math.max(0, Math.min(1, 0.25 + (TARGET - v) * 0.12)));
      samples.push(v);
      if (samples.length > 12) samples.shift();
      const ref = Math.max(...samples);
      if (ref > TARGET * 0.6 && v < ref * 0.66) {
        hit = ref;
        t0 = k;
        D.input('throttle', 0);
      }
    } else {
      after = Math.min(after, v);
      if (k - t0 > 90) break;
    }
    await S.waitSim(1 / 60);
  }
  // no pedal after the hit (the brake at a standstill is reverse): the car settles where the wall stopped it
  D.input('throttle', 0);
  await S.waitSim(1.0);
  const f = await D.car('fit', { settleS: 3 });
  const b = await D.car('body');
  const info = await D.vehicle('info');
  const row = { n, hitKmh: hit == null ? null : +hit.toFixed(1), deltaKmh: hit == null ? null : +(hit - after).toFixed(1), health: info && info.health,
    wheelsTouching: f.wheelsTouching, rollDeg: f.rollDeg, check: b.check.ok, errors: b.check.errors.slice(0, 4), hidden: b.body.hidden };
  if (hit == null) problems.push(`hit ${n}: no contact found`);
  else if (!(hit >= TARGET * 0.85 && hit <= TARGET * 1.15)) problems.push(`hit ${n} at ${row.hitKmh} km/h (want within 15 percent of ${TARGET})`);
  if (f.wheelsTouching !== 4) problems.push(`hit ${n}: ${f.wheelsTouching} wheels down after it`);
  if (Math.abs(f.rollDeg || 0) > 10) problems.push(`hit ${n}: rolled ${f.rollDeg} degrees`);
  if (!b.check.ok) problems.push(`hit ${n}: body_pack_check fails: ${b.check.errors.slice(0, 4).join(', ')}`);
  if (b.body.hidden && b.body.hidden.length) problems.push(`hit ${n}: parts apart: ${b.body.hidden}`);
  const pp = D.state().player.pos;
  await D.setCamera({ pos: [pp[0] - 4.0, pp[1] + 1.4, pp[2] + 1.2], target: [pp[0], pp[1] + 0.7, pp[2] + 1.8], fov: 50 });
  await D.frames(3);
  await S.shot(`platform_crash_parts_${n}`);
  await D.setCamera(null);
  // the hinged parts still open about their hinges
  row.open = {};
  for (const part of ['door_fl', 'door_fr', 'bonnet', 'tailgate']) {
    const r = await D.car('open', { part, amount: 1.0 });
    row.open[part] = r && r.hingeEdgeMm;
    if (!(r && r.hingeEdgeMm < 5)) problems.push(`hit ${n}: ${part} opens with its hinge edge ${r && r.hingeEdgeMm} mm off (under 5)`);
    await D.car('open', { part, amount: 0 });
  }
  // it still drives: back off the wall
  const p0 = D.state().player.pos;
  D.input('brake', 1);
  await S.waitSim(2.0);
  D.input('brake', 0);
  const p1 = D.state().player.pos;
  row.reverseM = +Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2);
  if (!(row.reverseM > 1)) problems.push(`hit ${n}: 2 s of reverse moved the car ${row.reverseM} m (over 1)`);
  sum.hits.push(row);
  S.log(`hit ${n}`, row);
}
// the head lamps after the third hit, at night (no dead lamp model yet: P2-337)
await D.timeOfDay({ hour: 21.0, pin: true });
const pp = D.state().player.pos;
await D.setCamera({ pos: [pp[0] + 2.5, pp[1] + 1.3, pp[2] + 6.0], target: [pp[0], pp[1] + 0.7, pp[2]], fov: 50 });
await D.frames(5);
await S.shot('platform_crash_parts_night');
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
