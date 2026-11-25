// P2-325: cost of the suspension per axle. Sixteen suv_mule cars (not the player) drive on the course straight; the cost
// per car is the median physics iteration with them less the iteration with the player alone, over 16 (the script time
// per car beside it). Acceptance: 0.0375 ms or less a car per tick, printed with the machine load. Windowed at time
// scale 4, so a drawn frame holds two or more ticks.
// P2-349: the cost cars' running gear poses at the level the camera needs (rig.gd level(): every part near, hubs and
// wheels past 25 m, nothing out of view). The same run then measures them with no rig posing (rig 'none') and with
// every part posed every tick (rig 'full', the P2-326 behaviour) and prints all three: the A/B of the pose cost.
// P2-357: the cost is judged against the empty-scene frame of the same run (the physics iteration with the player alone,
// measured by the same vehicle('cost') call just before the cars come). The raw ms of the same code moves up to 2.3x
// between game boots with the speed this process gets on the machine, not with the load average: the old step read
// 0.0342 to 0.0437 ms (empty frame 0.41 to 0.56 ms) at load 6 to 11 at car checkpoint 2, and 0.045 to 0.055 ms with the
// empty frame at 0.93 to 1.03 ms at load 2 to 3 in one P2-357 boot, where the with-cars median even fell under the empty
// one once (-0.006 ms). So: judged = ms per car x REF_BASE_MS / empty frame (the 0.0375 ms budget holds at the empty
// frame of a quiet boot, 0.49 ms: the passing run at load 8.1 on 2026-11-25); an empty frame over CLEAN_RATIO x
// REF_BASE_MS (the perf window's maxRefRatio, kit.config.json) is a slow boot whose number is noise: printed as NOT
// JUDGED, never a pass or a fail of the budget. The raw ms, the empty frame and the load are printed beside it.
const BUDGET_MS = 0.0375;
const REF_BASE_MS = 0.49;
const CLEAN_RATIO = 1.25;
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
const judged = +(r.msPerCar * REF_BASE_MS / r.physicsFrameBaseMs).toFixed(4);
const clean = r.physicsFrameBaseMs > 0 && r.physicsFrameBaseMs <= REF_BASE_MS * CLEAN_RATIO;
const verdict = !clean ? 'not_judged' : judged <= BUDGET_MS ? 'ok' : 'fail';
S.log(`suv_mule cost: judged ${judged} ms a car at the ${REF_BASE_MS} ms frame (raw ${r.msPerCar} ms, empty frame ${r.physicsFrameBaseMs} ms, script ${r.scriptMsPerCar} ms, load ${load1 && load1.avg1}): ${clean ? verdict : 'NOT JUDGED (empty frame over ' + (REF_BASE_MS * CLEAN_RATIO).toFixed(3) + ' ms: a slow boot)'}`);
S.log('cost per suv_mule', { ...r, judgedMsPerCar: judged, verdict, refBaseMs: REF_BASE_MS, fullPoseMsPerCar: ab.full.msPerCar, noPoseMsPerCar: ab.none.msPerCar, savingMsPerCar: saving, loadBefore: load0, loadAfter: load1 });
const problems = [];
if (!String(r.tune || '').includes('suv_mule')) problems.push(`the cost cars are ${r.tune}, not suv_mule`);
if (!(r.physicsFrameBaseMs > 0)) problems.push(`no empty-scene frame measured (${r.physicsFrameBaseMs})`);
if (verdict === 'fail') problems.push(`${judged} ms per car per tick at the reference frame (want ${BUDGET_MS} or less; raw ${r.msPerCar} ms with the empty frame ${r.physicsFrameBaseMs} ms; script ${r.scriptMsPerCar} ms; every part posed ${ab.full.msPerCar} ms; load ${load1 && load1.avg1} on ${load1 && load1.cores} cores)`);
return problems.length ? S.failed(problems.join('; '), r) : S.ok({ judgedMsPerCar: judged, verdict, msPerCar: r.msPerCar, emptyFrameMs: r.physicsFrameBaseMs, scriptMsPerCar: r.scriptMsPerCar, fullPoseMsPerCar: ab.full.msPerCar, noPoseMsPerCar: ab.none.msPerCar, savingMsPerCar: saving, rigLevels: r.rigLevels, load: load1 });
