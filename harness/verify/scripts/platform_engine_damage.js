// P2-338 #3: engine health on the course, real inputs only (each run staged with car('fit', {at, heading}) as
// platform_crash_parts stages it; the throttle with a speed hold into the course's wall; nothing writes a damage
// number). Hits on the nose take the engine 1.5 times the car's loss (9 points a km/h above 10), so each next hit's
// speed is picked from the engine's health to land in the next band:
// - stock: 0 to 100 km/h on the straight (full throttle, a heading hold);
// - grey (engine 150 to 300): grey smoke from the bonnet's front edge (shots p2338_engine_grey_day, _night);
// - black (under 150): black smoke, 0.6 of the power: 0 to 100 km/h takes at least 1.4 times as long (shots _black_*);
// - dead (0): the engine stops: smoke stays black, no note, the car rolls to a halt after the hit and the throttle (3 s)
//   and the reverse moves it under 0.3 m (shots _dead_*).
// The smoke: 24 particles or fewer, no shadow (car('smoke')). params: {car (suv_bichhoo)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const problems = [];
const sum = { car: CAR, hits: [] };
await D.load('course');
await S.frames(3);
D.hud(false);
await D.vehicle('use', { id: CAR });
await D.car('repair');
await D.car('debris', { clear: true });
const st = () => D.state().player;
const hold = (want, v) => Math.max(0, Math.min(1, 0.3 + (want - v) * 0.12));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const engine = async () => (await D.car('damage')).wheels;

async function zeroTo100() {
  await D.car('fit', { at: [0, 120], heading: 0, settleS: 2 });
  let ticks = 0;
  let ok = false;
  for (; ticks < 60 * 60; ticks++) {
    const p = st();
    if (p.speed * 3.6 >= 100) {
      ok = true;
      break;
    }
    D.input('throttle', 1);
    D.input('steer', Math.max(-0.2, Math.min(0.2, -wrap(p.heading) * 3 - p.pos[0] * 0.05)));
    await S.waitSim(1 / 60);
  }
  D.input('throttle', 0);
  D.input('steer', 0);
  D.input('brake', 1);
  await S.waitSim(6.0);
  D.input('brake', 0);
  return ok ? +(ticks / 60).toFixed(2) : null;
}

async function wall(target) {
  await D.car('fit', { at: [100, -20], heading: Math.PI, settleS: 2 });
  const samples = [];
  let hit = null;
  let t0 = 0;
  let rebound = 0;
  for (let k = 0; k < 60 * 40; k++) {
    const v = st().speed * 3.6;
    if (hit === null) {
      D.input('throttle', hold(target, v));
      samples.push(v);
      if (samples.length > 12) samples.shift();
      const ref = Math.max(...samples);
      if (ref > target * 0.6 && v < ref * 0.66) {
        hit = ref;
        t0 = k;
        D.input('throttle', 0);
      }
    } else {
      rebound = Math.max(rebound, Math.abs(v));
      if (k - t0 > 90) break;
    }
    await S.waitSim(1 / 60);
  }
  D.input('throttle', 0);
  await S.waitSim(2.5);
  const e = await engine();
  const row = { target, hitKmh: hit == null ? null : +hit.toFixed(1), engine: e.engine, smoke: e.smoke, power: e.power, dead: e.dead, reboundKmh: +rebound.toFixed(1),
    restKmh: +(st().speed * 3.6).toFixed(2) };
  sum.hits.push(row);
  S.log('wall hit', row);
  return row;
}

// the next hit's speed for an engine health aim (9 points a km/h above 10 on the nose)
const speedFor = (from, aim) => Math.max(22, Math.min(70, (from - aim) / 9 + 10));
const shots = async (tag) => {
  // in the open on the straight (staged as each run is), so the smoke rises against the sky, not the wall
  await D.car('fit', { at: [0, 120], heading: 0, settleS: 2 });
  for (const [name, hour] of [['day', 15.5], ['night', 21.0]]) {
    await D.timeOfDay({ hour, pin: true });
    await S.waitSim(2.5);
    const pp = st().pos;
    // the car faces north: its nose at -z, the camera off its right side, low, the smoke against the sky
    await D.setCamera({ pos: [pp[0] + 4.6, pp[1] + 1.0, pp[2] - 0.6], target: [pp[0], pp[1] + 1.7, pp[2] - 1.9], fov: 50 });
    await D.frames(3);
    await S.shot(`p2338_engine_${tag}_${name}`);
  }
  await D.setCamera(null);
  await D.timeOfDay({ hour: 15.5, pin: true });
};

sum.stock0to100 = await zeroTo100();
S.log('stock 0 to 100 km/h (s)', sum.stock0to100);
// into the grey band
let e = (await engine()).engine;
let r = await wall(50);
for (let i = 0; i < 3 && !(r.engine < 300 && r.engine >= 150); i++) {
  if (r.engine < 150) break;
  r = await wall(speedFor(r.engine, 225));
}
const sm1 = await D.car('smoke');
sum.grey = { engine: r.engine, smoke: sm1 };
if (!(r.engine < 300 && r.engine >= 150 && sm1.level === 'grey' && sm1.emitting)) problems.push(`grey: engine ${r.engine}, smoke ${JSON.stringify(sm1)}`);
if (!(sm1.particles <= 24 && sm1.shadow === 0)) problems.push(`the smoke has ${sm1.particles} particles (24 at most), shadow ${sm1.shadow}`);
await shots('grey');
// into the black band
r = await wall(speedFor(r.engine, 75));
for (let i = 0; i < 2 && !(r.engine < 150 && r.engine > 0); i++) {
  if (r.engine <= 0) break;
  r = await wall(speedFor(r.engine, 75));
}
const sm2 = await D.car('smoke');
sum.black = { engine: r.engine, power: r.power, smoke: sm2 };
if (!(r.engine < 150 && r.engine > 0 && sm2.level === 'black' && r.power === 0.6)) problems.push(`black: engine ${r.engine}, power ${r.power}, smoke ${sm2.level}`);
await shots('black');
sum.black0to100 = await zeroTo100();
sum.ratio = sum.black0to100 && sum.stock0to100 ? +(sum.black0to100 / sum.stock0to100).toFixed(3) : null;
S.log('black 0 to 100 km/h (s)', { stock: sum.stock0to100, black: sum.black0to100, ratio: sum.ratio });
if (!(sum.ratio >= 1.4)) problems.push(`0 to 100 km/h takes ${sum.black0to100} s with black smoke against ${sum.stock0to100} s stock (want 1.4 times or more)`);
// dead
r = await wall(35);
const e3 = await D.car('damage');
sum.dead = { engine: e3.wheels.engine, dead: e3.engineDead, reboundKmh: r.reboundKmh, restKmh: r.restKmh, smoke: e3.smoke.level };
if (!e3.engineDead) problems.push(`the engine did not stop (engine ${e3.wheels.engine})`);
const p0 = st().pos;
D.input('throttle', 1);
await S.waitSim(3.0);
D.input('throttle', 0);
const p1 = st().pos;
D.input('brake', 1);
await S.waitSim(2.0);
D.input('brake', 0);
const p2 = st().pos;
sum.dead.throttleMoveM = +Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(3);
sum.dead.reverseMoveM = +Math.hypot(p2[0] - p1[0], p2[2] - p1[2]).toFixed(3);
sum.dead.audio = await D.car('audio');
if (!(sum.dead.throttleMoveM < 0.3 && sum.dead.reverseMoveM < 0.3)) problems.push(`the dead engine still drives the car (${sum.dead.throttleMoveM} m on the throttle, ${sum.dead.reverseMoveM} m in reverse)`);
if (!(sum.dead.restKmh < 0.5)) problems.push(`the car did not roll to a halt after the hit (${sum.dead.restKmh} km/h)`);
if (sum.dead.audio && sum.dead.audio.playing) problems.push('the dead engine still plays its note');
S.log('dead', { ...sum.dead, audio: sum.dead.audio && { playing: sum.dead.audio.playing, audible: sum.dead.audio.audible } });
await shots('dead');
await D.car('repair');
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
