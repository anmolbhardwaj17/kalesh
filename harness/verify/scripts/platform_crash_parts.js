// P2-337 (P2-344 round 2 wrote the run): three head-on hits at 50 km/h into the course's wall across the flyover lane,
// real inputs only (each run staged on the flat lane facing south with car('fit', {at, heading}) as platform_fit stages
// it, then throttle with a speed hold into the wall; nothing writes a position or a damage flag). The breaking parts
// (game/vehicles/platform/damage/): after the first hit the front bumper hangs (hold under 0.5, turned 5 to 20
// degrees) and a head lamp is cracked; after the second that lamp is dead (no glow and its head lamp spot off: the night
// shot); after the third the bumper lies on the ground as a rigid piece within 6 m of the car. Each hit is found (the
// speed falls by over a third within 0.2 s), the car settles on 4 wheels, upright, body_pack_check passes, and while
// the engine runs (P2-338: three nose hits at 50 take most of its health) the car still drives (2 s of reverse moves it
// over 1 m). Printed: each hit's speed and speed change, the health and engine, the parts' states, the hanging step's
// cost. Shots platform_crash_parts_<n> (the nose from the side), platform_crash_parts_<n>_close (the bumper at 2 m),
// platform_crash_parts_night (the head lamps after the second hit), platform_crash_parts_piece (the bumper on the
// ground). params: {car (default suv_bichhoo), kmh (50), hits (3)}.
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
await D.car('repair');
await D.car('debris', { clear: true });
const kmh = () => D.state().player.speed * 3.6;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
let crackedLamp = null;

const night = async (name) => {
  await D.timeOfDay({ hour: 21.0, pin: true });
  // the lamps and the smoke read the clock within a few ticks
  await S.waitSim(0.5);
  const pp = D.state().player.pos;
  await D.setCamera({ pos: [pp[0] + 2.0, pp[1] + 1.3, pp[2] + 6.5], target: [pp[0], pp[1] + 0.7, pp[2]], fov: 50 });
  await D.frames(6);
  await S.shot(name);
  const br = await D.car('breaks');
  await D.setCamera(null);
  await D.timeOfDay({ hour: 15.5, pin: true });
  await D.frames(2);
  return br.pool;
};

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
  // no pedal after the hit (the brake at a standstill is reverse): the car settles where the wall stopped it; a part
  // that hangs comes to rest, a piece that fell lands
  D.input('throttle', 0);
  await S.waitSim(3.0);
  const f = await D.car('fit', { settleS: 3 });
  const b = await D.car('body');
  const dm = await D.car('damage');
  const br = await D.car('breaks');
  const pp = D.state().player.pos;
  const bump = br.parts.bumper_f || { hold: 1 };
  const hang = br.hanging.bumper_f;
  const lamps = { l: br.parts.lamp_head_l ? br.parts.lamp_head_l.state : 'fine', r: br.parts.lamp_head_r ? br.parts.lamp_head_r.state : 'fine' };
  const piece = br.debris.find((d) => d.part === 'bumper_f');
  const row = { n, hitKmh: hit == null ? null : +hit.toFixed(1), deltaKmh: hit == null ? null : +(hit - after).toFixed(1), health: dm.health,
    engine: dm.wheels.engine, engineDead: dm.engineDead, smoke: dm.wheels.smoke, wheelsTouching: f.wheelsTouching, rollDeg: f.rollDeg,
    check: b.check.ok, bumperHold: bump.hold, bumperDeg: hang ? hang.deg : null, bumperLowestM: hang ? hang.lowestM : null, lamps,
    piece: piece ? { pos: piece.pos, fromCarM: +dist(piece.pos, pp).toFixed(2), speed: piece.speed } : null,
    changed: Object.keys(br.parts), cost: br.cost, events: br.events.slice(-8) };
  if (hit == null) problems.push(`hit ${n}: no contact found`);
  else if (!(hit >= TARGET * 0.85 && hit <= TARGET * 1.15)) problems.push(`hit ${n} at ${row.hitKmh} km/h (want within 15 percent of ${TARGET})`);
  if (f.wheelsTouching !== 4) problems.push(`hit ${n}: ${f.wheelsTouching} wheels down after it`);
  if (Math.abs(f.rollDeg || 0) > 10) problems.push(`hit ${n}: rolled ${f.rollDeg} degrees`);
  if (!b.check.ok) problems.push(`hit ${n}: body_pack_check fails: ${b.check.errors.slice(0, 4).join(', ')}`);
  if (n === 1) {
    if (!(bump.hold < 0.5 && hang && hang.deg >= 5 && hang.deg <= 20)) problems.push(`hit 1: the bumper does not hang 5 to 20 degrees (hold ${bump.hold}, ${hang ? hang.deg : 'not hanging'} deg)`);
    crackedLamp = lamps.l === 'cracked' ? 'l' : (lamps.r === 'cracked' ? 'r' : null);
    if (!crackedLamp) problems.push(`hit 1: no head lamp cracked (${JSON.stringify(lamps)})`);
  }
  if (n === 2) {
    if (!(hang && bump.hold > 0)) problems.push(`hit 2: the bumper should still hang (hold ${bump.hold})`);
    if (crackedLamp && lamps[crackedLamp] !== 'dead') problems.push(`hit 2: the cracked lamp ${crackedLamp} is ${lamps[crackedLamp]}, not dead`);
  }
  if (n === 3) {
    if (!piece) problems.push(`hit 3: the bumper is not a loose piece (hold ${bump.hold})`);
    else {
      if (!(row.piece.fromCarM < 6)) problems.push(`hit 3: the bumper lies ${row.piece.fromCarM} m from the car (want within 6)`);
      if (!(piece.pos[1] < pp[1] + 0.6 && piece.speed < 0.3)) problems.push(`hit 3: the bumper is not lying on the ground (y ${piece.pos[1]}, ${piece.speed} m/s)`);
    }
  }
  await D.setCamera({ pos: [pp[0] - 4.0, pp[1] + 1.4, pp[2] + 1.2], target: [pp[0], pp[1] + 0.7, pp[2] + 1.8], fov: 50 });
  await D.frames(3);
  await S.shot(`platform_crash_parts_${n}`);
  // the bumper at about 2.5 m off the car's front left corner (the car faces south: its front is +z, its left +x)
  await D.setCamera({ pos: [pp[0] + 2.7, pp[1] + 1.1, pp[2] + 0.9], target: [pp[0] + 0.4, pp[1] + 0.4, pp[2] + 2.1], fov: 50 });
  await D.frames(3);
  await S.shot(`platform_crash_parts_${n}_close`);
  if (n === 3 && piece) {
    await D.setCamera({ pos: [piece.pos[0] - 2.5, piece.pos[1] + 1.8, piece.pos[2] - 0.5], target: [piece.pos[0], piece.pos[1], piece.pos[2]], fov: 50 });
    await D.frames(3);
    await S.shot('platform_crash_parts_piece');
  }
  await D.setCamera(null);
  // it still drives while its engine runs: back off the wall
  const p0 = D.state().player.pos;
  D.input('brake', 1);
  await S.waitSim(2.0);
  D.input('brake', 0);
  const p1 = D.state().player.pos;
  row.reverseM = +Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2);
  if (!dm.engineDead && !(row.reverseM > 1)) problems.push(`hit ${n}: 2 s of reverse moved the car ${row.reverseM} m (over 1)`);
  if (dm.engineDead && row.reverseM > 0.3) problems.push(`hit ${n}: the engine is dead but reverse moved the car ${row.reverseM} m`);
  // the head lamps at night, from ahead of the car backed off the wall
  if (n === 2) row.pool = await night('platform_crash_parts_night');
  if (n === 2 && crackedLamp) {
    const spot = (row.pool || []).find((p) => p.name === `PoolLight_${crackedLamp}`);
    if (!spot || spot.visible || spot.energy > 0) problems.push(`hit 2: the dead lamp's spot still lights (${JSON.stringify(spot)})`);
  }
  sum.hits.push(row);
  S.log(`hit ${n}`, row);
}
sum.hangUsPerTick = sum.hits.length ? sum.hits[sum.hits.length - 1].cost.hangUsPerTick : null;
S.log('hanging step cost (us a tick, while a part hangs)', sum.hits.map((h) => h.cost));
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
