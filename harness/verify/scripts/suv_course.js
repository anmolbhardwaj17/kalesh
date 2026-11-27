// P2-342: the Bichhoo's course probes (GAME.md "Movement and camera feel", the SUV row), copies of the car ones
// (car_accel, car_top, car_brake, car_lock, car_kerb, car_flyover) with vehicle('use', {id: 'suv_bichhoo'}). Input only:
// vehicle('run') presses the InputMap actions and measures in sim ticks; it stages the car with place(), as teleport
// does. params: {test: accel | top | brake | lock | kerb | flyover, car (default suv_bichhoo)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const car = P.car || 'suv_bichhoo';
const test = P.test || 'accel';
await D.load('course');
const used = await D.vehicle('use', { id: car });
D.timeScale(4);
await S.frames(2);
const problems = [];
if (!used || !used.tune || used.tune.id !== car) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not ${car}`);
let r;
let sum;
if (test === 'accel') {
  r = await D.vehicle('run', { test: 'straight', until: '100' });
  if (!(r.zeroTo100S >= 11 && r.zeroTo100S <= 13)) problems.push(`0 to 100 km/h in ${r.zeroTo100S} s (want 11 to 13 s)`);
  if (r.latencyTicks !== 1 && r.latencyTicks !== 0) problems.push(`input answered after ${r.latencyTicks} ticks (want 1)`);
  if (!(r.lateralDriftM < 0.5)) problems.push(`the car drifted ${r.lateralDriftM} m sideways on the straight`);
  sum = { zeroTo100S: r.zeroTo100S, latencyTicks: r.latencyTicks, zeroTo100DistanceM: r.zeroTo100DistanceM };
} else if (test === 'top') {
  // the straight is 2.5 km long, short of the SUV's top speed: the drivetrain probe (engine_routes.gd engine) fits the
  // last gear's measured acceleration to zero (the car run 'straight' with until 'top' ran off the pad's end)
  r = await D.vehicle('run', { test: 'engine' });
  if (!(r.topSpeedKmh >= 150 && r.topSpeedKmh <= 170)) problems.push(`top speed ${r.topSpeedKmh} km/h (want 150 to 170; reached ${r.reachedKmh} on the straight, computed ${r.computedTopKmh})`);
  sum = { topSpeedKmh: r.topSpeedKmh, reachedKmh: r.reachedKmh, computedTopKmh: r.computedTopKmh, zeroTo100S: r.zeroTo100S };
} else if (test === 'brake') {
  r = await D.vehicle('run', { test: 'straight', until: '100' });
  if (!(r.brakeFrom100M >= 40 && r.brakeFrom100M <= 46)) problems.push(`100 to 0 in ${r.brakeFrom100M} m (want 40 to 46 m)`);
  if (!(r.lateralDriftM < 0.5)) problems.push(`the car pulled ${r.lateralDriftM} m sideways under braking`);
  sum = { brakeFrom100M: r.brakeFrom100M, brakeTimeS: r.brakeTimeS };
} else if (test === 'lock') {
  r = await D.vehicle('run', { test: 'walk_circle', kmh: 5 });
  if (!(r.turningCircleM >= 10.5 && r.turningCircleM <= 11.5)) problems.push(`turning circle ${r.turningCircleM} m kerb to kerb at ${r.kmhWant} km/h (want 10.5 to 11.5 m)`);
  if (!r.turnsRight) problems.push('steer right did not turn the car right');
  sum = { turningCircleM: r.turningCircleM, outerFrontRadiusM: r.outerFrontRadiusM };
} else if (test === 'kerb') {
  r = await D.vehicle('run', { test: 'kerb' });
  if (!r.finished) problems.push('the run did not reach the end of the slab');
  if (!(r.maxRollDeg < 8)) problems.push(`roll ${r.maxRollDeg} degrees at the kerb (want under 8)`);
  if (r.flipped) problems.push('the car flipped');
  sum = { maxRollDeg: r.maxRollDeg, speedLossPct: r.speedLossPct, bottomedTicks: r.bottomedTicks };
} else if (test === 'flyover') {
  r = await D.vehicle('run', { test: 'flyover' });
  if (!r.finished) problems.push('the run did not cross the deck');
  if (!(r.entryKmh >= 95)) problems.push(`entered the deck at ${r.entryKmh} km/h, not 100`);
  if (r.lossTicksBefore !== 0) problems.push(`${r.lossTicksBefore} wheel-off ticks outside the joint window`);
  if (r.flipped) problems.push('the car flipped');
  sum = { lossTicksBefore: r.lossTicksBefore, allWheelsTicksPct: r.allWheelsTicksPct, entryKmh: r.entryKmh, maxRollDeg: r.maxRollDeg };
} else problems.push(`unknown test ${test}`);
D.timeScale(1);
S.log(`${car} ${test}`, r);
return problems.length ? S.failed(problems.join('; '), r) : S.ok(sum);
