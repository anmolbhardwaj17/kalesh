// P2-336: a side scrape along a wall with a platform car (game/vehicles/platform/damage/), real inputs only. The car is
// staged in the course gali (course_scene.gd: a lane 3 m wide between walls 2.5 m high, x 300 to 303, running north
// from z -80) facing north (car('fit', {at, heading}), the staging of platform_crash_wall, and car('repair')), then
// a throttle hold to the target speed, a steer to the left (west) until the left side meets the wall, a light left
// steer that keeps it rubbing along the wall, and the brake before the corner. No position or flag is written after
// the staging. Checks: the scrape is found (a hit sliding at 15 km/h or more along the wall), its dents sit on the
// car's left side with a scrape amount, the car stays upright with 4 wheels down, the game logs no error. Printed: the
// hits, the dents, the health. Shots platform_scrape (chase view after), platform_scrape_side (the left side, 3 m off
// the wall's end) and, with `bay` true, the damage on a fresh car in the car bay (car('dstate') then car('dapply'),
// as a save loads it): p2336_scrape_{bay_side,bay_front34,close_side,close_front34}.
// params: {car (default suv_bichhoo), kmh (25), bay (true)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const KMH = P.kmh || 25;
const WALL_X = 300.0;
await D.load('course');
await S.frames(3);
D.hud(false);
const use = await D.vehicle('use', { id: CAR });
const problems = [];
const usedId = use && (use.id || (use.tune && use.tune.id));
if (usedId !== CAR) problems.push(`vehicle('use') gave ${usedId}, not ${CAR}`);
await D.car('fit', { at: [301.55, -82.0], heading: 0, settleS: 2 });
await D.car('repair');
const kmh = () => D.state().player.speed * 3.6;
const pl = () => D.state().player;
let phase = 0;
let touchZ = null;
let maxSlide = 0;
const trace = [];
for (let k = 0; k < 60 * 30; k++) {
  const p = pl();
  const v = kmh();
  const h = p.heading > Math.PI ? p.heading - 2 * Math.PI : p.heading;
  const z = p.pos[2];
  if (phase < 3) D.input('throttle', Math.max(0, Math.min(1, 0.3 + (KMH - v) * 0.12)));
  if (phase === 0) {
    // straight up the lane to speed
    D.input('steer', Math.max(-0.3, Math.min(0.3, -h * 2.0 + (301.55 - p.pos[0]) * -0.3)));
    if (z < -91 && v > KMH * 0.85) phase = 1;
  } else if (phase === 1) {
    // turn in: about 11 degrees to the left (heading below 0), a sideswipe
    D.input('steer', Math.max(-0.5, Math.min(0.2, (-0.2 - h) * 2.5)));
    if (p.pos[0] < WALL_X + 1.15) {
      phase = 2;
      touchZ = z;
    }
  } else if (phase === 2) {
    // a light left steer keeps the side on the wall
    D.input('steer', Math.max(-0.3, Math.min(0.15, (-0.03 - h) * 2.0 - 0.06)));
    if (z < -119) phase = 3;
  } else {
    D.input('steer', 0);
    D.input('throttle', 0);
    D.input('brake', 1);
    if (Math.abs(v) < 0.3) break;
  }
  if (k % 15 === 0) trace.push([k, phase, +p.pos[0].toFixed(3), +z.toFixed(2), +v.toFixed(1), +h.toFixed(3)]);
  await S.waitSim(1 / 60);
}
D.input('brake', 0);
D.input('steer', 0);
D.input('throttle', 0);
await S.waitSim(1.0);
const f = await D.car('fit', { settleS: 3 });
const dm = await D.car('damage', { measure: true });
for (const r of dm.log || []) maxSlide = Math.max(maxSlide, r.slideKmh);
const side = (dm.dents || []).filter((d) => d.c[0] < -0.6 && d.scrape > 0);
const sum = { car: CAR, touchZ, maxSlideKmh: maxSlide, health: dm.health, dents: dm.dents, impacts: dm.impacts, sideDents: side.length,
  wheelsTouching: f.wheelsTouching, rollDeg: f.rollDeg, overCap: dm.measure.overCap, glassMm: dm.measure.glassMm, lampMm: dm.measure.lampMm,
  parts: dm.measure.parts, cost: dm.cost, trace };
S.log('scrape', sum);
if (touchZ == null) problems.push('the car never reached the wall');
if (maxSlide < 15) problems.push(`no scrape: the fastest slide along the wall was ${maxSlide} km/h (want 15 or more)`);
if (side.length === 0) problems.push('no scraped dent on the left side');
if (f.wheelsTouching !== 4) problems.push(`${f.wheelsTouching} wheels down after the scrape`);
if (Math.abs(f.rollDeg || 0) > 10) problems.push(`rolled ${f.rollDeg} degrees`);
if (dm.measure.overCap > 0) problems.push(`${dm.measure.overCap} vertices past their part's cap`);
if (dm.measure.glassMm > 0 || dm.measure.lampMm > 0) problems.push(`glass moved ${dm.measure.glassMm} mm, lamps ${dm.measure.lampMm} mm`);
await S.shot('platform_scrape');
const pp = pl().pos;
await D.setCamera({ pos: [pp[0] + 1.3, pp[1] + 1.4, pp[2] - 4.2], target: [pp[0] - 0.9, pp[1] + 0.8, pp[2] + 0.2], fov: 55 });
await D.frames(3);
await S.shot('platform_scrape_side');
await D.setCamera(null);
if (P.bay !== false) {
  const saved = await D.car('dstate');
  sum.packedBytes = saved.packedBytes;
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: 15.5, pin: true });
  await D.vehicle('use', { id: CAR });
  await D.car('block', { at: 'none' });
  await S.waitSim(2.5);
  const ap = await D.car('dapply', { state: saved.state });
  if (ap.count !== (dm.dents || []).length) problems.push(`the bay car took ${ap.count} dents of ${(dm.dents || []).length}`);
  // P2-465: close_side aims at the scrape (the mean centre of the scraped dents, the car's frame), 2.4 m off the left side
  const sc = (ap.dents || []).filter((d) => d.scrape > 0);
  const at = sc.length ? [0, 1, 2].map((k) => sc.reduce((a, d) => a + d.c[k], 0) / sc.length) : [-0.9, 0.9, 0.0];
  sum.scrapeAt = at.map((v) => +v.toFixed(3));
  const CLOSE = { close_side: [[at[0] - 2.4, at[1] + 0.35, at[2] + 0.2], [at[0], at[1], at[2]], 42], close_front34: [[-2.3, 1.5, -3.6], [-0.4, 0.8, -1.4], 40] };
  for (const v of ['bay_side', 'bay_front34']) {
    await D.car('view', { name: v, body: true });
    await D.frames(4);
    await S.shot(`p2336_scrape_${v}`);
  }
  for (const [k, [eye, at, fov]] of Object.entries(CLOSE)) {
    await D.car('view', { name: 'bay_front', body: true, eye, target: at, fov });
    await D.frames(4);
    await S.shot(`p2336_scrape_${k}`);
  }
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
