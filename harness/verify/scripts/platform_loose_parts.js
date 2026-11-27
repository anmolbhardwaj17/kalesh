// P2-337 #2: a bonnet off its latch and a loose door, driven on the course with real inputs (the pedals and the
// steering; each run staged with car('fit', {at, heading})). The latch and the door's hold are broken by car('hit')
// (the path a contact takes, aimed at the part's box from car('breaks', {boxes})); the motion is the car's own.
// - The bonnet (two 35 km/h hits on its top): it stays shut (under 2 degrees) at 30 km/h, lifts 10 to 35 degrees at
//   70 km/h (the mean over 3 s), flies off past 90 km/h and lies on the road as a loose piece. Shots
//   platform_loose_bonnet_70, platform_loose_bonnet_off.
// - The right front door (two 40 km/h hits on its side): in a hard left turn at 50 km/h it swings open 10 to 50 degrees
//   (the outer door); then straight, the hard brake and the hard throttle are read: the door swings forward on the
//   brake (a front hinged door does, decisions.md 2026-11-27 "A loose door under braking") and shuts (under 3 degrees)
//   on the throttle. Shots platform_loose_door_turn, platform_loose_door_brake, platform_loose_door_shut.
// params: {car (suv_bichhoo)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const problems = [];
const sum = { car: CAR };
await D.load('course');
await S.frames(3);
D.hud(false);
await D.vehicle('use', { id: CAR });
await D.car('repair');
await D.car('debris', { clear: true });
const st = () => D.state().player;
const hold = (want, v) => Math.max(0, Math.min(1, 0.3 + (want - v) * 0.12));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const B = (await D.car('breaks', { boxes: true })).boxes;
const deg = async (id) => {
  const h = (await D.car('breaks')).hanging[id];
  return h ? h.deg : null;
};
// a camera beside the car for one shot: off its right side (dx, dz in the car's frame: right, ahead)
const side = async (name, right, ahead, up, lookAhead) => {
  const p = st();
  const f = [Math.sin(p.heading), -Math.cos(p.heading)];
  const r = [Math.cos(p.heading), Math.sin(p.heading)];
  const at = (a, b, y) => [p.pos[0] + r[0] * a + f[0] * b, p.pos[1] + y, p.pos[2] + r[1] * a + f[1] * b];
  await D.setCamera({ pos: at(right, ahead, up), target: at(0, lookAhead, 0.8), fov: 50 });
  await D.frames(2);
  await S.shot(name);
  await D.setCamera(null);
};

// the bonnet
{
  const b = B.bonnet;
  const at = [b.c[0], b.c[1] + b.size[1] * 0.5, b.c[2] + b.size[2] * 0.15];
  await D.car('hit', { at, dir: [0, -1, 0], kmh: 35 });
  await D.car('hit', { at, dir: [0, -1, 0], kmh: 35 });
  const br = await D.car('breaks');
  sum.bonnet = { hold: br.parts.bonnet && br.parts.bonnet.hold, hanging: !!br.hanging.bonnet, changed: Object.keys(br.parts) };
  if (!br.hanging.bonnet) problems.push(`the bonnet's latch did not break (hold ${sum.bonnet.hold})`);
  await D.car('fit', { at: [0, 120], heading: 0, settleS: 2 });
  const phase = async (kmh, secs, sample) => {
    const out = [];
    for (let k = 0; k < 60 * secs; k++) {
      const p = st();
      D.input('throttle', hold(kmh, p.speed * 3.6));
      D.input('steer', Math.max(-0.2, Math.min(0.2, -wrap(p.heading) * 3 - p.pos[0] * 0.05)));
      if (k >= 60 * (secs - sample) && k % 6 === 0) out.push(await deg('bonnet'));
      await S.waitSim(1 / 60);
    }
    return out.filter((v) => v != null);
  };
  const a30 = await phase(30, 8, 3);
  const a70 = await phase(70, 10, 3);
  await side('platform_loose_bonnet_70', 3.2, 2.5, 1.3, 1.2);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  sum.bonnet.at30 = { max: Math.max(...a30), mean: +mean(a30).toFixed(2) };
  sum.bonnet.at70 = { min: Math.min(...a70), max: Math.max(...a70), mean: +mean(a70).toFixed(2) };
  if (!(sum.bonnet.at30.max < 2)) problems.push(`the loose bonnet opens ${sum.bonnet.at30.max} degrees at 30 km/h (want under 2)`);
  if (!(sum.bonnet.at70.mean >= 10 && sum.bonnet.at70.mean <= 35)) problems.push(`the loose bonnet lifts ${sum.bonnet.at70.mean} degrees at 70 km/h (want 10 to 35)`);
  // on past 90
  let off = null;
  let vmax = 0;
  for (let k = 0; k < 60 * 30; k++) {
    const p = st();
    vmax = Math.max(vmax, p.speed * 3.6);
    D.input('throttle', 1);
    D.input('steer', Math.max(-0.2, Math.min(0.2, -wrap(p.heading) * 3 - p.pos[0] * 0.05)));
    if (k % 6 === 0) {
      const br2 = await D.car('breaks');
      if (br2.parts.bonnet && br2.parts.bonnet.fallen) {
        off = { kmh: +(p.speed * 3.6).toFixed(1), at: p.pos };
        break;
      }
    }
    await S.waitSim(1 / 60);
  }
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(5.0);
  D.input('brake', 0);
  await S.waitSim(2.0);
  const br3 = await D.car('breaks');
  const piece = br3.debris.find((d) => d.part === 'bonnet');
  sum.bonnet.off = off;
  sum.bonnet.piece = piece || null;
  sum.bonnet.vmax = +vmax.toFixed(1);
  if (!off) problems.push(`the bonnet did not fly off (top ${vmax.toFixed(1)} km/h)`);
  else if (!(off.kmh > 90)) problems.push(`the bonnet flew off at ${off.kmh} km/h (want above 90)`);
  if (!piece) problems.push('the flown bonnet is not a loose piece');
  else {
    await D.setCamera({ pos: [piece.pos[0] - 3.5, piece.pos[1] + 2.2, piece.pos[2] + 3.5], target: piece.pos, fov: 50 });
    await D.frames(3);
    await S.shot('platform_loose_bonnet_off');
    await D.setCamera(null);
  }
  S.log('bonnet', sum.bonnet);
}

// the door
{
  await D.car('repair');
  await D.car('debris', { clear: true });
  const b = B.door_fr;
  const at = [b.c[0] + b.size[0] * 0.5, b.c[1] - 0.15, b.c[2]];
  await D.car('hit', { at, dir: [-1, 0, 0], kmh: 40 });
  await D.car('hit', { at, dir: [-1, 0, 0], kmh: 40 });
  const br = await D.car('breaks');
  sum.door = { hold: br.parts.door_fr && br.parts.door_fr.hold, hanging: !!br.hanging.door_fr };
  if (!br.hanging.door_fr) problems.push(`the door is not loose (hold ${sum.door.hold})`);
  // west of the straight, open pad: north, then a hard left
  await D.car('fit', { at: [-80, -300], heading: 0, settleS: 2 });
  let k = 0;
  for (; k < 60 * 12; k++) {
    const p = st();
    D.input('throttle', hold(50, p.speed * 3.6));
    D.input('steer', Math.max(-0.2, Math.min(0.2, -wrap(p.heading) * 3 - (p.pos[0] + 80) * 0.05)));
    if (p.speed * 3.6 > 49 && k > 120) break;
    await S.waitSim(1 / 60);
  }
  const straightDeg = await deg('door_fr');
  const turn = [];
  for (let j = 0; j < 60 * 2.5; j++) {
    const p = st();
    D.input('throttle', hold(50, p.speed * 3.6));
    D.input('steer', -1);
    if (j % 6 === 0) turn.push(await deg('door_fr'));
    if (j === 60 * 2) await side('platform_loose_door_turn', 3.8, 1.5, 1.4, -0.3);
    await S.waitSim(1 / 60);
  }
  const t2 = turn.filter((v) => v != null);
  sum.door.straightDeg = straightDeg;
  sum.door.turn = { max: Math.max(...t2), last: t2[t2.length - 1], kmh: +(st().speed * 3.6).toFixed(1) };
  if (!(sum.door.turn.max >= 10 && sum.door.turn.max <= 50)) problems.push(`the loose door opens ${sum.door.turn.max} degrees in the hard turn (want 10 to 50)`);
  // straight again, then the hard brake
  D.input('steer', 0);
  const brake = [];
  D.input('throttle', 0);
  D.input('brake', 1);
  for (let j = 0; j < 60 * 2.0; j++) {
    if (j % 6 === 0) brake.push(await deg('door_fr'));
    if (j === 30) await side('platform_loose_door_brake', 3.8, 1.5, 1.4, -0.3);
    await S.waitSim(1 / 60);
  }
  D.input('brake', 0);
  // and the hard throttle from rest
  const thr = [];
  for (let j = 0; j < 60 * 4.0; j++) {
    const p = st();
    D.input('throttle', 1);
    D.input('steer', 0);
    if (j % 6 === 0) thr.push(await deg('door_fr'));
    await S.waitSim(1 / 60);
  }
  await side('platform_loose_door_shut', 3.8, 1.5, 1.4, -0.3);
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(4.0);
  D.input('brake', 0);
  const b2 = brake.filter((v) => v != null);
  const th = thr.filter((v) => v != null);
  sum.door.brake = { start: b2[0], max: Math.max(...b2), end: b2[b2.length - 1] };
  sum.door.throttle = { min: Math.min(...th), end: th[th.length - 1] };
  if (!(sum.door.throttle.end < 3)) problems.push(`the loose door is ${sum.door.throttle.end} degrees open after the hard throttle (want shut, under 3)`);
  S.log('door', sum.door);
}
await D.car('repair');
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
