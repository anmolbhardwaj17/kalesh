// P2-448: a platform car's full brake from 100 km/h on the course straight, input only (vehicle('run', {test:
// 'straight'}) presses the InputMap actions: full throttle to 100 km/h, then the full brake; measured from the tick the
// speed falls through 100 km/h). The stop within `tol` (default 15 percent) of `want` (the sheet's 100 to 0 in metres),
// the car pulled under 0.5 m sideways; the support check: all four wheels in contact with the ground at rest before
// the run and after the stop (vehicle('info').contacts), and the 0 to 100 time of the same run printed.
// Shot <tag>_stopped: the car at rest after the stop, from the left rear quarter.
// params: {car (build sheet id), tag (shot name prefix), want (m), tol}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'sedan_desire';
const TAG = P.tag || `${CAR}_brake`;
const TOL = P.tol || 0.15;
const problems = [];
await D.load('course');
D.hud(false);
const used = await D.vehicle('use', { id: CAR });
if (!used || !used.tune || used.tune.id !== CAR) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not ${CAR}`);
await S.waitSim(1.5);
const rest0 = await D.vehicle('info');
D.timeScale(4);
await S.frames(2);
const r = await D.vehicle('run', { test: 'straight', until: '100' });
D.timeScale(1);
await S.waitSim(1.5);
const rest1 = await D.vehicle('info');
const sum = { car: CAR, brakeFrom100M: r.brakeFrom100M, brakeTimeS: r.brakeTimeS, zeroTo100S: r.zeroTo100S, lateralDriftM: r.lateralDriftM,
  contactsBefore: rest0.contacts, contactsAfter: rest1.contacts, mass: used && used.tune && used.tune.mass };
if (P.want) {
  const lo = P.want * (1 - TOL);
  const hi = P.want * (1 + TOL);
  sum.want = [P.want, +lo.toFixed(2), +hi.toFixed(2)];
  if (!(r.brakeFrom100M >= lo && r.brakeFrom100M <= hi)) problems.push(`100 to 0 in ${r.brakeFrom100M} m (want ${P.want} m within ${TOL * 100} percent: ${lo.toFixed(2)} to ${hi.toFixed(2)})`);
}
if (!(r.lateralDriftM < 0.5)) problems.push(`the car pulled ${r.lateralDriftM} m sideways under braking`);
for (const [k, i] of [['before the run', rest0], ['after the stop', rest1]]) if (i.contacts !== 4) problems.push(`${i.contacts} wheels on the ground ${k} (want 4)`);
const pl = D.state().player;
const h = pl.heading;
const fx = Math.sin(h);
const fz = -Math.cos(h);
await D.setCamera({ pos: [pl.pos[0] - fz * 4.5 - fx * 3.5, pl.pos[1] + 1.4, pl.pos[2] + fx * 4.5 - fz * 3.5], target: [pl.pos[0], pl.pos[1] + 0.5, pl.pos[2]] });
await D.frames(4);
await S.shot(`${TAG}_stopped`);
await D.setCamera(null);
S.log(`${CAR} brake`, sum);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
