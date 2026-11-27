// P2-549: the ride over a kerb and a median, input only. vehicle('run', {test: 'ride', kmh}) drives the course ride lane
// (course.gd RIDE_*: up a 0.15 m kerb onto a 100 m slab, off it, then over a 1.2 m raised median) with the player's keys
// holding the speed, and answers per event: heave against the level the body ends on, the rise over the higher level
// (a launch), the pitch, the wheel travel, the ticks each wheel is off the ground and the settle after the rear tyres'
// last edge (half swings past 5 mm and 0.25 degrees; cycles = half swings / 2). Each car at each speed in turn.
// Judged (the P2-549 acceptance), for the cars in params.judge (default all): every event settles within
// params.maxCycles (1.5), no wheel off the ground while it climbs the kerb at 40 km/h (kerb_up offTicks at 40), no
// launch: riseMm (the body over the highest ground a tyre stands on, the kerb's top) under params.maxRiseMm (60; a two
// mass quarter car of the Balloono's front corner with a 200 kN/m tyre over the same kerb rises 85 to 100 mm). The
// others are printed for comparison.
// Then a frame sequence in the game's chase camera (params.shots, the first car): the median at 40 km/h, real inputs
// (D.input), shots car_ride_<tag>_<k> at 0.0, 0.15, 0.3, 0.5, 0.8 and 1.2 s of sim time after the front tyres reach it.
// params: {cars: [ids], judge: [ids], speeds: [kmh], maxCycles, maxRiseMm, shots (true), tag}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CARS = P.cars || ['hatch_balloono', 'sedan_desire', 'mpv_yatriga', 'suv_bichhoo'];
const SPEEDS = P.speeds || [20, 40, 60];
const MAX_CYCLES = P.maxCycles ?? 1.5;
const MAX_RISE = P.maxRiseMm ?? 60;
const JUDGE = P.judge || CARS;
const TAG = P.tag || 'ride';
const problems = [];
const table = {};
await D.load('course');
D.hud(false);
for (const car of CARS) {
  const used = await D.vehicle('use', { id: car });
  if (!used || !used.tune || used.tune.id !== car) { problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not ${car}`); continue; }
  table[car] = {};
  for (const kmh of SPEEDS) {
    D.timeScale(4);
    await S.frames(2);
    const r = await D.vehicle('run', { test: 'ride', kmh });
    D.timeScale(1);
    if (!r || !r.finished) { const msg = `${car} at ${kmh}: the ride did not finish (${JSON.stringify(r).slice(0, 200)})`; if (JUDGE.includes(car)) problems.push(msg); else (table[car][kmh] = { note: msg }); continue; }
    const row = {};
    for (const [name, e] of Object.entries(r.events)) {
      const judged = JUDGE.includes(car);
      row[name] = `heave ${e.heaveMm} rise ${e.riseMm} pitch ${e.pitchDeg} settle ${e.settleS}s cyc ${e.cycles} off ${e.offTicks.join('/')} bump ${e.bumpMm.join('/')} droop ${e.droopMm.join('/')} bot ${e.bottomedTicks}`;
      if (!judged) continue;
      if (!(e.cycles <= MAX_CYCLES) || !e.settled) problems.push(`${car} ${name} at ${kmh} km/h: ${e.cycles} cycles to settle (${e.settleS} s, settled ${e.settled}; want ${MAX_CYCLES} or fewer)`);
      if (!(e.riseMm < MAX_RISE)) problems.push(`${car} ${name} at ${kmh} km/h: the body rose ${e.riseMm} mm over its level (a launch; want under ${MAX_RISE})`);
      if (name === 'kerb_up' && kmh === 40 && e.offTicks.some((n) => n > 0)) problems.push(`${car} kerb_up at 40 km/h: wheels off the ground ${e.offTicks.join('/')} ticks`);
    }
    table[car][kmh] = row;
    S.log(`${car} ride ${kmh}`, r);
  }
}
S.log('ride table', table);

if (P.shots !== false) {
  const car = CARS[0];
  await D.vehicle('use', { id: car });
  await D.teleport([450, 0, 100, 0]);
  await S.waitSim(1.5);
  // up onto the slab, along it and off it at a walk, then the run up to the median at 40 km/h
  D.input('throttle', 1);
  await S.until(() => D.state().player.speed * 3.6 > 40, { sim: 30, label: 'up to 40 km/h' });
  const hold = () => {
    const kmh = D.state().player.speed * 3.6;
    D.input('throttle', kmh < 40 ? Math.min(1, (40 - kmh) * 1.0) : 0);
  };
  // the front tyres reach the median's south edge (z -260) when the car's centre is about 1.6 m short of it
  await S.until(() => { hold(); return D.state().player.pos[2] < -258.0; }, { sim: 40, label: 'at the median' });
  const at = [0.0, 0.15, 0.3, 0.5, 0.8, 1.2];
  let prev = 0;
  for (let k = 0; k < at.length; k++) {
    if (at[k] > prev) await S.waitSim(at[k] - prev);
    prev = at[k];
    hold();
    await S.shot(`car_ride_${TAG}_${k}`);
  }
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(3);
  D.input('brake', 0);
}
return problems.length ? S.failed(problems.join('; '), table) : S.ok(table);
