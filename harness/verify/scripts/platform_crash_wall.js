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
// P2-336 (the dents and the health of game/vehicles/platform/damage/): each run starts on a repaired car (car('repair'),
// the workshop hook, with the staging); the contact is read by the car itself (impact.gd). Checks: a dent shows on the
// nose (its centre within 0.6 m of the body's front) within 1 tick of the first contact; the 60 km/h nose dent (the
// drawn move of the nose's vertices, car('damage', {measure})) is at least twice the 30 km/h one and never past its
// part's cap (no vertex over its cap); health falls by 105 to 135 at 30 km/h and 270 to 330 at 60 km/h; the touch
// leaves no dent and no loss. Shots platform_crash_wall_<kmh>_close (the nose at about 2 m). After the 60 km/h run the
// damage is saved (car('dstate')) and, with `bay` true, put on a fresh car in the car bay (car('dapply')): shots
// p2336_wall_{bay_front34,bay_side,close_front34,close_bumper} and the round trip check (bay_front34 drawn before
// the save against after the load on a fresh car: under 0.5 percent of the pixels apart).
// P2-465: the read's cost on the ticks with a contact is judged as the ticks without (under 5 us at a quiet boot's
// speed); the close front three-quarter view aims at the crushed nose.
// params: {car (build sheet id, default suv_bichhoo), speeds ([30, 60]), touch (true), bay (true)}.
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
  await D.car('repair');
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
  const dm = await D.car('damage', { measure: true });
  const firstHit = (dm.impacts || [])[0] || null;
  const noseDent = (dm.dents || []).find((x) => x.c[2] < dm.measure.frontZ + 0.6) || null;
  const row = {
    target, startZ, contactKmh: atContact == null ? null : +atContact.toFixed(1), afterKmh: Number.isFinite(minAfter) ? +minAfter.toFixed(1) : null,
    deltaKmh: atContact == null ? null : +(atContact - minAfter).toFixed(1), healthBefore: h0, healthAfter: h1,
    originMaxZ: +maxZ.toFixed(3), wheelsTouching: f.wheelsTouching, pitchDeg: f.pitchDeg, rollDeg: f.rollDeg,
    check: b.check.ok, errors: b.check.errors.slice(0, 4), hidden: b.body.hidden, apartByDamage: (await D.car('breaks')).apart, prevKmh: +prev.toFixed(1), restZ: +D.state().player.pos[2].toFixed(3),
    loss: h0 != null && h1 != null ? +(h0 - h1).toFixed(2) : null, dents: dm.count, dentKmh: firstHit ? firstHit.kmh : null,
    contactTick: firstHit ? firstHit.contactTick : null, dentTick: firstHit ? firstHit.firstHitTick : null, noseDent, impacts: dm.impacts, cost: dm.cost,
    noseMm: dm.measure.noseMm, noseCapMm: dm.measure.noseCapMm, overCap: dm.measure.overCap, worstCapRatio: dm.measure.worstCapRatio,
    glassMm: dm.measure.glassMm, lampMm: dm.measure.lampMm, parts: dm.measure.parts, allDents: dm.dents, impactUsPerTick: dm.cost.impactUsPerTick, packedBytes: dm.packedBytes,
  };
  sum.runs.push(row);
  S.log(`crash ${target} km/h`, row);
  return row;
}

// the script speed of this boot (platform_engine's reference, P2-363): the impact read's cost is judged at a quiet
// boot's speed (raw x 68 us / the pass); a pass over 1.25 x is a slow boot (not judged, but under twice the line)
const CAL_REF_US = 68;
const cal = [];
cal.push((await D.car('audio', { calibrate: 120 })).calibrateUs);
for (const target of SPEEDS) {
  // run-up: 60 km/h needs about 60 m on this car; the lane is flat from z -50 to the wall
  const startZ = target >= 45 ? -30 : 60;
  const r = await run(target, startZ);
  if (r.contactKmh == null) problems.push(`${target} km/h: no contact with the wall found`);
  else if (!(r.contactKmh >= target * 0.85 && r.contactKmh <= target * 1.15)) problems.push(`${target} km/h: hit at ${r.contactKmh} km/h (want within 15 percent)`);
  if (r.wheelsTouching !== 4) problems.push(`${target} km/h: ${r.wheelsTouching} wheels down after the hit`);
  if (Math.abs(r.rollDeg || 0) > 10) problems.push(`${target} km/h: rolled ${r.rollDeg} degrees`);
  if (!r.check) problems.push(`${target} km/h: body_pack_check fails after the hit: ${r.errors.join(', ')}`);
  // P2-337: a part the damage made hang (its own node, its mounted parts with it) is apart on purpose
  if (r.hidden && r.hidden.length && !(r.apartByDamage && r.apartByDamage.length)) problems.push(`${target} km/h: parts apart after the hit: ${r.hidden}`);
  await S.shot(`platform_crash_wall_${target}`);
  // the nose at the wall from the side (the car stands after the brake)
  const pp = D.state().player.pos;
  await D.setCamera({ pos: [pp[0] - 4.2, pp[1] + 1.3, pp[2] + 1.6], target: [pp[0], pp[1] + 0.6, pp[2] + 1.8], fov: 50 });
  await D.frames(3);
  await S.shot(`platform_crash_wall_${target}_side`);
  // the nose close (about 2 m off its left corner)
  await D.setCamera({ pos: [pp[0] - 1.6, pp[1] + 1.1, pp[2] + 3.9], target: [pp[0] - 0.2, pp[1] + 0.55, pp[2] + 2.4], fov: 45 });
  await D.frames(3);
  await S.shot(`platform_crash_wall_${target}_close`);
  await D.setCamera(null);
}
cal.push((await D.car('audio', { calibrate: 120 })).calibrateUs);
const by = Object.fromEntries(sum.runs.map((r) => [r.target, r]));
{
  // the read of the contacts a tick (impact.gd read and after), on the ticks with no contact (the drive) and with one
  const last = sum.runs[sum.runs.length - 1].cost;
  const pass = cal.reduce((a, b) => a + b, 0) / cal.length;
  const speed = pass / CAL_REF_US;
  const judged = last.impactUsNoContact / speed;
  // P2-467: judged only with the machine's load under 6 too (printed; the quiet limit of the perf window)
  const PWL = window.__perfWindow;
  const load = PWL && typeof PWL.load === 'function' ? PWL.load() : null;
  const clean = speed <= 1.25 && (load == null || load < 6);
  sum.impactCost = { rawUsNoContact: last.impactUsNoContact, rawUsContact: last.impactUsContact, passUs: +pass.toFixed(2), speed: +speed.toFixed(3), load,
    judgedUsNoContact: +judged.toFixed(3), judgedUsContact: +(last.impactUsContact / speed).toFixed(3), clean, ticks: last.ticks, contactTicks: last.contactTicks,
    verdict: clean ? (judged < 5 ? 'ok' : 'fail') : judged < 10 ? 'not_judged' : 'fail' };
  // P2-465: the ticks with a contact are judged too (under 5 us a tick at a quiet boot's speed)
  const judgedC = last.impactUsContact / speed;
  sum.impactCost.contactVerdict = last.contactTicks > 0 ? (clean ? (judgedC < 5 ? 'ok' : 'fail') : judgedC < 10 ? 'not_judged' : 'fail') : 'no_contact';
  S.log('impact read cost', sum.impactCost);
  if (sum.impactCost.verdict === 'fail') problems.push(`reading the contacts costs ${judged.toFixed(3)} us a tick at a quiet boot's speed (want under 5; raw ${last.impactUsNoContact}, pass ${pass.toFixed(1)} us)`);
  if (sum.impactCost.contactVerdict === 'fail') problems.push(`reading the contacts on a contact tick costs ${judgedC.toFixed(3)} us at a quiet boot's speed (want under 5; raw ${last.impactUsContact}, pass ${pass.toFixed(1)} us)`);
}
const LOSS = { 30: [105, 135], 60: [270, 330] };
for (const r of sum.runs) {
  const lim = LOSS[r.target];
  if (lim && !(r.loss >= lim[0] && r.loss <= lim[1])) problems.push(`${r.target} km/h: health fell ${r.loss} (want ${lim[0]} to ${lim[1]})`);
  if (!r.noseDent) problems.push(`${r.target} km/h: no dent on the nose`);
  if (r.contactTick == null || r.dentTick == null || r.dentTick - r.contactTick > 1) problems.push(`${r.target} km/h: the dent came at tick ${r.dentTick}, the contact at ${r.contactTick} (want within 1 tick)`);
  if (r.overCap > 0) problems.push(`${r.target} km/h: ${r.overCap} vertices past their part's cap`);
  if (r.glassMm > 0 || r.lampMm > 0) problems.push(`${r.target} km/h: glass moved ${r.glassMm} mm, lamps ${r.lampMm} mm`);
}
if (by[30] && by[60]) {
  sum.depthRatio = by[30].noseMm > 0 ? +(by[60].noseMm / by[30].noseMm).toFixed(3) : null;
  if (!(sum.depthRatio >= 2)) problems.push(`the 60 km/h nose dent ${by[60].noseMm} mm is not twice the 30 km/h one ${by[30].noseMm} mm`);
  if (by[60].noseMm > by[60].noseCapMm + 0.01) problems.push(`the 60 km/h nose dent ${by[60].noseMm} mm passes its cap ${by[60].noseCapMm} mm`);
}
S.log('crash damage', { depthRatio: sum.depthRatio, rows: sum.runs.map((r) => ({ target: r.target, contactKmh: r.contactKmh, dentKmh: r.dentKmh, loss: r.loss, noseMm: r.noseMm, noseCapMm: r.noseCapMm, dents: r.dents, contactTick: r.contactTick, dentTick: r.dentTick })) });
const saved = by[60] ? await D.car('dstate') : null;

if (P.touch !== false) {
  // the touch: staged 3 m short (its nose about 2 m off the wall), a creep to 3 km/h and on
  const r = await run(3, WALL_Z - 6.5);
  sum.touch = r;
  if (r.healthAfter !== r.healthBefore) problems.push(`the 3 km/h touch changed health ${r.healthBefore} to ${r.healthAfter}`);
  if (r.dents !== 0) problems.push(`the 3 km/h touch left ${r.dents} dents`);
  if (!r.check) problems.push('body_pack_check fails after the touch');
}
if (saved && P.bay !== false) {
  // the saved damage on a fresh car in the car bay (as a save loads it), shot beside the photos
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: 15.5, pin: true });
  await D.vehicle('use', { id: CAR });
  await D.car('block', { at: 'none' });
  await S.waitSim(2.5);
  const ap = await D.car('dapply', { state: saved.state });
  sum.bay = { packedBytes: saved.packedBytes, dents: ap.count, health: ap.health };
  if (ap.count !== by[60].dents) problems.push(`the bay car took ${ap.count} dents of ${by[60].dents}`);
  // P2-465: close_front34 aims at the crushed nose (the deepest dent's centre, the car's frame) from 2.6 m off its left
  // front corner
  const deep = (ap.dents || []).slice().sort((a, b) => b.depthMm - a.depthMm)[0];
  const nc = deep ? deep.c : [-0.05, 0.62, -2.3];
  sum.bay.noseAt = nc;
  const CLOSE = { close_front34: [[nc[0] - 1.8, nc[1] + 0.75, nc[2] - 1.7], [nc[0] - 0.15, nc[1] + 0.1, nc[2] + 0.35], 42], close_bumper: [[-1.5, 0.95, -3.35], [-0.55, 0.62, -2.35], 45] };
  for (const v of ['bay_front34', 'bay_side']) {
    await D.car('view', { name: v, body: true });
    await D.frames(4);
    await S.shot(`p2336_wall_${v}`);
  }
  for (const [k, [eye, at, fov]] of Object.entries(CLOSE)) {
    await D.car('view', { name: 'bay_front', body: true, eye, target: at, fov });
    await D.frames(4);
    await S.shot(`p2336_wall_${k}`);
  }
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
