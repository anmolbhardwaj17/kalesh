// P2-325: cost of the suspension per axle. Sixteen suv_mule cars (not the player) drive on the course straight; the cost
// per car is the median physics iteration with them less the iteration with the player alone, over 16 (the script time
// per car beside it). Acceptance: 0.0375 ms or less a car per tick, printed with the machine load. Windowed at time
// scale 4, so a drawn frame holds two or more ticks.
const S = window.__sim;
const D = S.D;
await D.load('course');
await D.vehicle('use', { id: 'suv_mule' });
D.timeScale(4);
await S.frames(2);
const load0 = window.__hostLoad ? window.__hostLoad() : null;
const r = await D.vehicle('cost', { n: 16, id: 'suv_mule' });
const load1 = window.__hostLoad ? window.__hostLoad() : null;
D.timeScale(1);
S.log('cost per suv_mule', { ...r, loadBefore: load0, loadAfter: load1 });
const problems = [];
if (!String(r.tune || '').includes('suv_mule')) problems.push(`the cost cars are ${r.tune}, not suv_mule`);
if (!(r.msPerCar <= 0.0375)) problems.push(`${r.msPerCar} ms per car per tick (want 0.0375 or less; script ${r.scriptMsPerCar} ms; load ${load1 && load1.avg1} on ${load1 && load1.cores} cores)`);
return problems.length ? S.failed(problems.join('; '), r) : S.ok({ msPerCar: r.msPerCar, scriptMsPerCar: r.scriptMsPerCar, load: load1 });
