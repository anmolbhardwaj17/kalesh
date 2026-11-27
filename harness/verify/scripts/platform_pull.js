// P2-338: a bent wheel and a flat tyre on the course, real inputs only (each run staged with car('fit', {at, heading})
// as platform_fit stages it; the pedals and the steering are the player's keys; nothing writes a position or a damage
// flag). game/vehicles/platform/damage/wheel_damage.gd.
// 1. Hands off at 60 km/h over 100 m on the straight, undamaged: the drift from the line the car held when it reached
//    60 (the tangent there) is under 0.2 m.
// 2. A kerb strike at 50 km/h: driving south at x 30 the left wheels climb the course's square kerb slab (0.15 m, x 30
//    to 50, its face at z -70): the front left toe bends 1 to 2 degrees (printed), and hands off the car drifts 1 to 4 m
//    to the left (the bent side) over 100 m; a heading hold finds the steer that keeps it straight, and that steer held
//    (3 to 10 percent) keeps the 100 m drift under 0.5 m.
// 3. A strike at 72 km/h punctures (the front left, and the rear left on the same kerb): the corner sits 30 to 40 mm
//    lower (car('wheels') cornerM against the stock car's; both left tyres flat drop the side whole, up to 46 mm; one
//    flat corner's drop is judged in platform_break_bay), hands off it pulls to the flat side, and full throttle with a
//    heading hold over 1,500 m reaches a top speed at least 20 percent under the stock car's. Shots platform_pull_toe
//    (the bent wheel at the slab), platform_pull_flat (the flat front left wheel from the side), platform_pull_flat_low.
// params: {car (suv_bichhoo), kmh (60), runM (100), strikeKmh (50), punctureKmh (72), topM (1500)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const KMH = P.kmh || 60;
const RUN_M = P.runM || 100;
const TOP_M = P.topM || 1500;
const problems = [];
const sum = { car: CAR };
await D.load('course');
await S.frames(3);
D.hud(false);
const use = await D.vehicle('use', { id: CAR });
if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}`);
const st = () => D.state().player;
const kmh = () => st().speed * 3.6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const stage = async (x, z, h) => {
  D.input('throttle', 0);
  D.input('steer', 0);
  await D.car('fit', { at: [x, z], heading: h, settleS: 2 });
};
const hold = (want, v) => Math.max(0, Math.min(1, 0.3 + (want - v) * 0.12));

// a run on the straight: from rest at (0, z0) heading north, the throttle holding KMH; steer: 'off' (hands off), a
// number (held), or 'hold' (a heading hold: the mean steer it used is answered). The drift: the lateral move over
// RUN_M from the line the car held when it first reached KMH (positive: to the right).
async function straight(steer, z0 = 120) {
  await stage(0, z0, 0);
  let p0 = null;
  let h0 = null;
  let sumSteer = 0;
  let n = 0;
  let out = null;
  for (let k = 0; k < 60 * 60; k++) {
    const p = st();
    const v = p.speed * 3.6;
    D.input('throttle', hold(KMH, v));
    if (p0 === null && v >= KMH - 0.5) {
      p0 = p.pos;
      h0 = p.heading;
    }
    let s = 0;
    if (typeof steer === 'number') s = p0 ? steer : 0;
    else if (steer === 'hold' && p0) {
      const err = wrap(p.heading - h0);
      const right = [Math.cos(h0), Math.sin(h0)];
      const lat = (p.pos[0] - p0[0]) * right[0] + (p.pos[2] - p0[2]) * right[1];
      s = Math.max(-0.3, Math.min(0.3, -err * 4.0 - lat * 0.08 + (n ? sumSteer / n : 0) * 0.0));
      sumSteer += s;
      n++;
    }
    D.input('steer', s);
    if (p0) {
      const fwd = [Math.sin(h0), -Math.cos(h0)];
      const o = [p.pos[0] - p0[0], p.pos[2] - p0[2]];
      const along = o[0] * fwd[0] + o[1] * fwd[1];
      if (along >= RUN_M) {
        const right = [Math.cos(h0), Math.sin(h0)];
        out = { driftM: +(o[0] * right[0] + o[1] * right[1]).toFixed(3), headingDeg: +((wrap(p.heading - h0) * 180) / Math.PI).toFixed(2), kmh: +v.toFixed(1),
          meanSteer: n ? +(sumSteer / n).toFixed(4) : null };
        break;
      }
    }
    await S.waitSim(1 / 60);
  }
  D.input('steer', 0);
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(3.0);
  D.input('brake', 0);
  return out || { error: 'did not finish the run' };
}

// over the square slab: south along x 30 at a speed, the left wheels climb its face at z -70
async function strike(at) {
  await stage(30.0, -175, Math.PI);
  let peak = 0;
  for (let k = 0; k < 60 * 30; k++) {
    const p = st();
    const v = p.speed * 3.6;
    D.input('throttle', p.pos[2] < -72 ? hold(at, v) : 0);
    if (p.pos[2] < -70) peak = v;
    if (p.pos[2] > -50) break;
    await S.waitSim(1 / 60);
  }
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(4.0);
  D.input('brake', 0);
  const w = await D.car('wheels');
  return { kmhAtFace: +peak.toFixed(1), wheels: w.wheels.map((r) => ({ toeDeg: r.toeDeg, camberDeg: r.camberDeg, flat: r.flat })), strikes: w.strikes };
}

// full throttle over TOP_M with a heading hold: the top speed reached
async function top() {
  await stage(0, 120, 0);
  const h0 = st().heading;
  const p0 = st().pos;
  let vmax = 0;
  let sumS = 0;
  let n = 0;
  for (let k = 0; k < 60 * 200; k++) {
    const p = st();
    vmax = Math.max(vmax, p.speed * 3.6);
    D.input('throttle', 1);
    const err = wrap(p.heading - h0);
    const lat = (p.pos[0] - p0[0]) * Math.cos(h0) + (p.pos[2] - p0[2]) * Math.sin(h0);
    const s = Math.max(-0.3, Math.min(0.3, -err * 4.0 - lat * 0.05));
    sumS += s;
    n++;
    D.input('steer', s);
    if (Math.hypot(p.pos[0] - p0[0], p.pos[2] - p0[2]) >= TOP_M) break;
    await S.waitSim(1 / 60);
  }
  D.input('throttle', 0);
  D.input('steer', 0);
  D.input('brake', 1);
  await S.waitSim(6.0);
  D.input('brake', 0);
  return { topKmh: +vmax.toFixed(1), meanSteer: +(sumS / Math.max(1, n)).toFixed(4) };
}

await D.car('repair');
// 1. stock
await stage(0, 120, 0);
await S.waitSim(1.0);
const w0 = await D.car('wheels');
sum.stockCornerM = w0.wheels.map((r) => r.cornerM);
sum.stock = await straight('off');
S.log('stock hands off', sum.stock);
if (!(Math.abs(sum.stock.driftM) < 0.2)) problems.push(`the stock car drifts ${sum.stock.driftM} m hands off over ${RUN_M} m (want under 0.2)`);
sum.stockTop = await top();
S.log('stock top', sum.stockTop);

// 2. the kerb strike at 50
sum.strike = await strike(P.strikeKmh || 50);
S.log('kerb strike', sum.strike);
const toe = sum.strike.wheels[0].toeDeg;
if (!(toe >= 1 && toe <= 2)) problems.push(`the strike at ${sum.strike.kmhAtFace} km/h bent the front left toe ${toe} degrees (want 1 to 2)`);
{
  const pp = st().pos;
  await D.setCamera({ pos: [pp[0] + 2.6, pp[1] + 0.7, pp[2] + 0.6], target: [pp[0] + 0.7, pp[1] + 0.35, pp[2] + 1.3], fov: 45 });
  await D.frames(3);
  await S.shot('platform_pull_toe');
  await D.setCamera(null);
}
sum.bent = await straight('off');
S.log('bent hands off', sum.bent);
if (!(sum.bent.driftM <= -1 && sum.bent.driftM >= -4)) problems.push(`the bent car drifts ${sum.bent.driftM} m hands off (want 1 to 4 m to the left: -1 to -4)`);
sum.heldFind = await straight('hold');
const s = sum.heldFind.meanSteer;
sum.held = await straight(s);
S.log('held steer', { find: sum.heldFind, held: sum.held });
if (!(s >= 0.03 && s <= 0.1)) problems.push(`the steer that keeps the bent car straight is ${(s * 100).toFixed(1)} percent (want 3 to 10)`);
if (!(Math.abs(sum.held.driftM) < 0.5)) problems.push(`with ${(s * 100).toFixed(1)} percent held it drifts ${sum.held.driftM} m (want under 0.5)`);

// 3. the puncture
await D.car('repair');
sum.puncture = await strike(P.punctureKmh || 72);
S.log('puncture strike', sum.puncture);
if (!sum.puncture.wheels[0].flat) problems.push(`the ${sum.puncture.kmhAtFace} km/h strike left the front left round`);
await stage(0, 120, 0);
await S.waitSim(1.0);
const w1 = await D.car('wheels');
sum.flatCornerM = w1.wheels.map((r) => r.cornerM);
sum.flatDropMm = sum.stockCornerM.map((c, i) => (c == null || sum.flatCornerM[i] == null ? null : +((c - sum.flatCornerM[i]) * 1000).toFixed(1)));
S.log('corner drop (mm, stock less flat)', sum.flatDropMm);
// (the strike flattens the rear left too: with both tyres on one side flat the side drops whole, about 40 mm; the one
// flat corner's 30 to 40 mm is judged in platform_break_bay)
if (!(sum.flatDropMm[0] >= 30 && sum.flatDropMm[0] <= 46)) problems.push(`the flat corner sits ${sum.flatDropMm[0]} mm lower (want 30 to 46 with both left tyres flat)`);
{
  const pp = st().pos;
  await D.setCamera({ pos: [pp[0] - 3.2, pp[1] + 0.5, pp[2] - 1.5], target: [pp[0] - 0.8, pp[1] + 0.2, pp[2] - 1.3], fov: 40 });
  await D.frames(3);
  await S.shot('platform_pull_flat');
  await D.setCamera({ pos: [pp[0] - 1.9, pp[1] + 0.12, pp[2] - 1.3], target: [pp[0] - 0.8, pp[1] + 0.12, pp[2] - 1.3], fov: 45 });
  await D.frames(3);
  await S.shot('platform_pull_flat_low');
  await D.setCamera(null);
}
sum.flat = await straight('off');
S.log('flat hands off', sum.flat);
if (!(sum.flat.driftM < -0.5)) problems.push(`with a flat front left it drifts ${sum.flat.driftM} m hands off (want a pull to the left, under -0.5)`);
sum.flatTop = await top();
S.log('flat top', sum.flatTop);
sum.topFallPct = +((1 - sum.flatTop.topKmh / sum.stockTop.topKmh) * 100).toFixed(1);
if (!(sum.topFallPct >= 20)) problems.push(`the flat's top speed ${sum.flatTop.topKmh} km/h is ${sum.topFallPct} percent under the stock ${sum.stockTop.topKmh} (want 20 or more)`);
await D.car('repair');
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
