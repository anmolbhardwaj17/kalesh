// P2-344 round 2 (written before the damage tasks P2-336 to P2-338, which add dents, health loss and breaking parts to
// this same scenario): a platform car with its body pack into the course's wall across the flyover lane (course_scene.gd
// WALL_LO and WALL_HI, z 145 to 146, x 93 to 107), real inputs only. Each run stages the car on the flat lane facing
// south (car('fit', {at, heading}), as platform_fit stages it), then throttle with a speed hold to the target and on
// into the wall; no position or flag is written after the staging. Runs: 30 km/h, 60 km/h and a 3 km/h touch.
// Checks a run: the contact is found (the speed falls by over a third within 0.2 s of sim, or the car stops at the wall),
// the hit speed within 15 percent of the target, the car stays upright (roll under 10 degrees), after the hit and a
// settle all 4 wheels are down and the pack still passes body_pack_check with no part apart; the
// game logs no error. Printed: the speed at contact, the speed change, the health before and after (no loss model
// yet: P2-336; a touch must not change it), the furthest z the car's origin reached. Shots platform_crash_wall_<kmh> (chase view after the hit) and
// platform_crash_wall_<kmh>_side (the car's nose from the side, the sim held).
// params: {car (build sheet id, default suv_bichhoo), speeds ([30, 60]), touch (true)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const SPEEDS = P.speeds || [30, 60];
const WALL_Z = 145.0;
const LANE_X = 100.0;
await D.load('course');
await S.frames(3);
D.hud(false);
const use = await D.vehicle('use', { id: CAR });
const problems = [];
const usedId = use && (use.id || (use.tune && use.tune.id));
const sum = { car: usedId, runs: [] };
if (usedId !== CAR) problems.push(`vehicle('use') gave ${usedId}, not ${CAR}`);

const kmh = () => D.state().player.speed * 3.6;
// the car faces south (+z): the furthest z its origin reaches is printed (its nose is the front overhang ahead of it)
const nose = () => D.state().player.pos[2];
const health = async () => {
  const i = await D.vehicle('info');
  return i && i.health;
};

async function run(target, startZ) {
  await D.car('fit', { at: [LANE_X, startZ], heading: Math.PI, settleS: 2 });
  const h0 = await health();
  let prev = 0;
  let atContact = null;
  let contactT = null;
  let minAfter = Infinity;
  let maxZ = -Infinity;
  const samples = [];
  for (let k = 0; k < 60 * 40; k++) {
    const v = kmh();
    const z = nose();
    maxZ = Math.max(maxZ, z);
    if (atContact === null) {
      // speed hold: full throttle under the target, then a proportional hold
      D.input('throttle', target <= 5 ? Math.max(0, Math.min(0.35, 0.1 + (target - v) * 0.08)) : Math.max(0, Math.min(1, 0.25 + (target - v) * 0.12)));
      samples.push(v);
      if (samples.length > 12) samples.shift();
      const ref = Math.max(...samples);
      if (ref > target * 0.6 && v < ref * 0.66) {
        atContact = ref;
        contactT = k;
        D.input('throttle', 0);
      }
    } else {
      minAfter = Math.min(minAfter, v);
      if (k - contactT > 90) break;
    }
    prev = v;
    await S.waitSim(1 / 60);
  }
  // no pedal after the hit (the brake at a standstill is reverse): the car settles where the wall stopped it
  D.input('throttle', 0);
  await S.waitSim(1.0);
  const f = await D.car('fit', { settleS: 3 });
  const b = await D.car('body');
  const h1 = await health();
  const row = {
    target, startZ, contactKmh: atContact == null ? null : +atContact.toFixed(1), afterKmh: Number.isFinite(minAfter) ? +minAfter.toFixed(1) : null,
    deltaKmh: atContact == null ? null : +(atContact - minAfter).toFixed(1), healthBefore: h0, healthAfter: h1,
    originMaxZ: +maxZ.toFixed(3), wheelsTouching: f.wheelsTouching, pitchDeg: f.pitchDeg, rollDeg: f.rollDeg,
    check: b.check.ok, errors: b.check.errors.slice(0, 4), hidden: b.body.hidden, prevKmh: +prev.toFixed(1), restZ: +D.state().player.pos[2].toFixed(3),
  };
  sum.runs.push(row);
  S.log(`crash ${target} km/h`, row);
  return row;
}

for (const target of SPEEDS) {
  // run-up: 60 km/h needs about 60 m on this car; the lane is flat from z -50 to the wall
  const startZ = target >= 45 ? -30 : 60;
  const r = await run(target, startZ);
  if (r.contactKmh == null) problems.push(`${target} km/h: no contact with the wall found`);
  else if (!(r.contactKmh >= target * 0.85 && r.contactKmh <= target * 1.15)) problems.push(`${target} km/h: hit at ${r.contactKmh} km/h (want within 15 percent)`);
  if (r.wheelsTouching !== 4) problems.push(`${target} km/h: ${r.wheelsTouching} wheels down after the hit`);
  if (Math.abs(r.rollDeg || 0) > 10) problems.push(`${target} km/h: rolled ${r.rollDeg} degrees`);
  if (!r.check) problems.push(`${target} km/h: body_pack_check fails after the hit: ${r.errors.join(', ')}`);
  if (r.hidden && r.hidden.length) problems.push(`${target} km/h: parts apart after the hit: ${r.hidden}`);
  await S.shot(`platform_crash_wall_${target}`);
  // the nose at the wall from the side (the car stands after the brake)
  const pp = D.state().player.pos;
  await D.setCamera({ pos: [pp[0] - 4.2, pp[1] + 1.3, pp[2] + 1.6], target: [pp[0], pp[1] + 0.6, pp[2] + 1.8], fov: 50 });
  await D.frames(3);
  await S.shot(`platform_crash_wall_${target}_side`);
  await D.setCamera(null);
}

if (P.touch !== false) {
  // the touch: staged 3 m short (its nose about 2 m off the wall), a creep to 3 km/h and on
  const r = await run(3, WALL_Z - 6.5);
  sum.touch = r;
  if (r.healthAfter !== r.healthBefore) problems.push(`the 3 km/h touch changed health ${r.healthBefore} to ${r.healthAfter}`);
  if (!r.check) problems.push('body_pack_check fails after the touch');
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
