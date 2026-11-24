// P2-324: the vehicle platform's first car on the course, input only. vehicle('use') swaps in suv_mule (the ladder_suv
// chassis fitted to the mule_suv box body from data, game/vehicles/platform/). At rest on the flat straight (car('fit'),
// staged with place() as teleport does): all 4 wheels touch, the sill clearance (rays from the box bottom at mid wheelbase,
// both sides) reads 0.195 to 0.205 m, each wheel's static sag is inside its travel. Then a full throttle run on the
// straight (vehicle('run') presses the InputMap actions) reaches 100 km/h in 9 to 16 s of sim (time printed).
const S = window.__sim;
const D = S.D;
await D.load('course');
const used = await D.vehicle('use', { id: 'suv_mule' });
D.timeScale(4);
await S.frames(2);
const f = await D.car('fit', { at: [0.5, 100] });
const fit = f.fit || {};
S.log('suv_mule fit', {
  totalKg: fit.mass && fit.mass.totalKg, comHeightM: fit.mass && fit.mass.comHeightM, frontShare: fit.mass && fit.mass.frontShare,
  springsNPerM: fit.springs && [fit.springs.front.rateNPerM, fit.springs.rear.rateNPerM], lockOuterRad: fit.steering && fit.steering.lockOuterRad,
  engineNPerDrivenWheel: fit.engineFit && fit.engineFit.engineNPerDrivenWheel, gears: fit.engineFit && fit.engineFit.gears, notes: fit.notes,
});
S.log('suv_mule at rest', { wheelsTouching: f.wheelsTouching, sillClearanceM: f.sillClearanceM, sillLeftRightM: f.sillLeftRightM, wheels: f.wheels, travelM: f.travelM, pitchDeg: f.pitchDeg, rollDeg: f.rollDeg, stillTicks: f.stillTicks });
const r = await D.vehicle('run', { test: 'straight', until: '100' });
D.timeScale(1);
S.log(`suv_mule 0 to 100 km/h: ${r.zeroTo100S} s`, r);
const problems = [];
if (!used || !used.tune || used.tune.id !== 'suv_mule') problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not suv_mule`);
if (!f.platform) problems.push('the vehicle carries no platform fit report');
if (f.wheelsTouching !== 4) problems.push(`${f.wheelsTouching} wheels touch at rest (want 4)`);
for (const s of f.sillLeftRightM || []) if (!(s >= 0.195 && s <= 0.205)) problems.push(`sill clearance ${s} m (want 0.195 to 0.205)`);
if (!(f.sillLeftRightM || []).length) problems.push('no sill clearance read');
(f.wheels || []).forEach((w, i) => { if (!w.inTravel) problems.push(`wheel ${i}: static sag ${w.sagM} m is not inside the travel (bump left ${w.bumpLeftM} m)`); });
if (!(r.zeroTo100S >= 9 && r.zeroTo100S <= 16)) problems.push(`0 to 100 km/h in ${r.zeroTo100S} s (want 9 to 16 s)`);
if (!(r.lateralDriftM < 0.5)) problems.push(`drifted ${r.lateralDriftM} m sideways on the straight`);
return problems.length ? S.failed(problems.join('; '), { f, r }) : S.ok({ zeroTo100S: r.zeroTo100S, sillClearanceM: f.sillClearanceM, wheelsTouching: f.wheelsTouching, topSpeedKmh: r.topSpeedKmh });
