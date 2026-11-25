// P2-325: cost of the suspension per axle. Sixteen suv_mule cars (not the player) drive on the course straight; the cost
// per car is the median physics iteration with them less the iteration with the player alone, over 16 (the script time
// per car beside it). Acceptance: 0.0375 ms or less a car per tick, printed with the machine load. Windowed at time
// scale 4, so a drawn frame holds two or more ticks.
// P2-349: the cost cars' running gear poses at the level the camera needs (rig.gd level(): every part near, hubs and
// wheels past 25 m, nothing out of view). The same run then measures them with no rig posing (rig 'none') and with
// every part posed every tick (rig 'full', the P2-326 behaviour) and prints all three: the A/B of the pose cost.
const S = window.__sim;
const D = S.D;
await D.load('course');
await D.vehicle('use', { id: 'suv_mule' });
D.timeScale(4);
await S.frames(2);
const load0 = window.__hostLoad ? window.__hostLoad() : null;
const ab = {};
for (const rig of ['auto', 'none', 'full']) {
  ab[rig] = await D.vehicle('cost', { n: 16, id: 'suv_mule', rig });
  S.log(`cost per suv_mule, rig ${rig}`, ab[rig]);
}
const r = ab.auto;
const load1 = window.__hostLoad ? window.__hostLoad() : null;
D.timeScale(1);
const saving = +(ab.full.msPerCar - r.msPerCar).toFixed(4);
S.log('cost per suv_mule', { ...r, fullPoseMsPerCar: ab.full.msPerCar, noPoseMsPerCar: ab.none.msPerCar, savingMsPerCar: saving, loadBefore: load0, loadAfter: load1 });
const problems = [];
if (!String(r.tune || '').includes('suv_mule')) problems.push(`the cost cars are ${r.tune}, not suv_mule`);
if (!(r.msPerCar <= 0.0375)) problems.push(`${r.msPerCar} ms per car per tick (want 0.0375 or less; script ${r.scriptMsPerCar} ms; every part posed ${ab.full.msPerCar} ms; load ${load1 && load1.avg1} on ${load1 && load1.cores} cores)`);
return problems.length ? S.failed(problems.join('; '), r) : S.ok({ msPerCar: r.msPerCar, scriptMsPerCar: r.scriptMsPerCar, fullPoseMsPerCar: ab.full.msPerCar, noPoseMsPerCar: ab.none.msPerCar, savingMsPerCar: saving, rigLevels: r.rigLevels, load: load1 });
