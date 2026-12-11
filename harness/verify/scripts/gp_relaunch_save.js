// P2-1141: quit and continue keeps the save. Scenario gp_relaunch_save starts at the CP auto stand from the harness save
// fixture m01 (M01 passed: its best, the Rs 450 fare, the flags m01_done, mission_paid_m01 and m01_bag), then:
//   part before  the play scene started the save from the fixture (state().progress); a short wait in play; the digest
//                (seq, the driver's money, the flags set, the missions) is logged and shot relaunch_before.
//   relaunch     (harness/bin/godotdriver.mjs) the window close path: SaveGame's "quit" autosave, the folder kept; the
//                game starts again with --save-continue=<slot> and no fixture and loads the profile (Continue).
//   part after   the digest read through state() equals the one the quit wrote (window.__relaunch.before): save seq, the
//                driver's money and the mission flags; the load picked the quit autosave; shot relaunch_continue.
// No position, flag or save writes: only the waits and the relaunch step's window close.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const part = String(P.part || '');
if (!['before', 'after'].includes(part)) return S.failed(`params.part must be before or after (got ${JSON.stringify(P.part)})`);
const st = () => D.state();
const pr = () => st().progress || {};
const digest = (p) => ({
  seq: p.seq, money: p.leads && p.leads.driver && p.leads.driver.money,
  flags: [...(p.flagsSet || [])].sort(), missions: Object.keys(p.missions || {}).sort().map((k) => `${k}:${p.missions[k].passes}:${p.missions[k].bestS}:${p.missions[k].medal}`),
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const problems = [];
await S.until(() => st().world && st().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.until(() => pr().started, { sim: 10, label: 'the save started for the play scene' });
await S.waitSim(2.0);
const p = pr();
const now = digest(p);
if (part === 'before') {
  S.log('before the relaunch', { digest: now, lastSave: p.lastSave, lastLoad: p.lastLoad, harness: p.harness });
  if (!p.harness) problems.push('a harness run must keep its saves apart (progress.harness false)');
  if (!(p.missions && p.missions.M01 && p.missions.M01.passes === 1)) problems.push(`the fixture m01 did not apply: ${JSON.stringify(p.missions)}`);
  for (const f of ['mission_paid_m01', 'm01_done', 'm01_bag']) if (!now.flags.includes(f)) problems.push(`no flag ${f} from the fixture (${now.flags})`);
  await S.shot('relaunch_before');
  return problems.length ? S.failed(problems.join('; '), { digest: now }) : S.ok({ part, digest: now, lastSave: p.lastSave });
}
const rl = window.__relaunch || null;
if (!rl || !rl.before) return S.failed('no relaunch summary (window.__relaunch): part after runs after a relaunch step');
const q = rl.before;
const before = { seq: q.seq, money: q.money.driver, flags: q.flags, missions: Object.keys(q.missions).sort().map((k) => `${k}:${q.missions[k].passes}:${q.missions[k].bestS}:${q.missions[k].medal}`) };
S.log('save before the quit', before);
S.log('save after the continue', now);
S.log('relaunch times', { quitMs: rl.quitMs, readyMs: rl.readyMs, controlMs: rl.controlMs, load: rl.load });
if (!(rl.quitSave && rl.quitSave.reason === 'quit' && rl.quitSave.ok)) problems.push(`the quit autosave did not write: ${JSON.stringify(rl.quitSave)}`);
if (!(p.lastLoad && p.lastLoad.ok && p.lastLoad.seq === rl.quitSave.seq)) problems.push(`the continue did not load the quit autosave: lastLoad ${JSON.stringify(p.lastLoad)}, quit seq ${rl.quitSave && rl.quitSave.seq}`);
if (!/auto\.json$/.test(String(p.lastLoad && p.lastLoad.file))) problems.push(`the continue loaded ${p.lastLoad && p.lastLoad.file}, not the autosave`);
for (const k of ['seq', 'money', 'flags', 'missions']) if (!same(before[k], now[k])) problems.push(`${k} before ${JSON.stringify(before[k])}, after ${JSON.stringify(now[k])}`);
if (p.lastSave) problems.push(`the continued game saved before any play: ${JSON.stringify(p.lastSave)} (a fixture applied again?)`);
await S.shot('relaunch_continue');
const summary = { part, before, after: now, quitMs: rl.quitMs, readyMs: rl.readyMs, controlMs: rl.controlMs, load: rl.load, lastLoad: p.lastLoad };
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
