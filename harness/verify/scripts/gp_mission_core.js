// P2-1065 (GAMEPLAY_TRACK.md GP-2): the mission core in play. In the course scene the player takes the test mission
// CRS0 (game/data/missions/CRS0.json) through the debug hook mission('start'), as a player takes one from its giver,
// then plays it with real inputs only: drive north into the first marker (ride_to, 40 m), on to the timed stop zone at
// 90 m (the checkpoint), stop there and hold for 1 s. The mission passes: the 7 kinds it uses arrive in order (start,
// objective, checkpoint, done), the goal is set within 5 s of the start, the reward is paid through the ledger, the
// best time is in the save and the pass autosaves (the grey Saved note shows). No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await D.load('course');
await S.frames(3);
await S.waitSim(1.0);
const st = () => D.state();
const ms = () => st().mission;
const pr = () => st().progress;
const problems = [];
const out = {};
if (ms() !== null && ms().state !== 'idle') problems.push(`a mission runs before any start: ${JSON.stringify(ms())}`);
const money0 = pr().leads.driver.money;
const ev0 = D.events().length;
const r = await D.mission('start', 'CRS0');
const t0 = D.clock().t;
out.start = r;
await S.until(() => ms() && ms().goal !== '', { sim: 5, label: 'the goal is set' });
out.goalAfterS = +(D.clock().t - t0).toFixed(2);
out.goal = ms().goal;
if (!(out.goalAfterS <= 5)) problems.push(`the goal came ${out.goalAfterS} s after the start (want within 5)`);
await S.waitSim(0.3);
await S.shot('gp_mission_start');
// drive north at about 8 m/s until the stop zone, then brake
let guard = 0;
while (st().player.pos[2] > -80 && guard < 300) {
  D.input('throttle', st().player.speed < 8 ? 1 : 0);
  await S.waitSim(0.1);
  guard += 1;
}
D.input('throttle', 0);
out.atBrake = { pos: st().player.pos, speed: st().player.speed, mission: ms() };
if (ms().objective !== 1 || ms().checkpoint !== 'cp_stop') problems.push(`not at the checkpoint objective after the first marker: ${JSON.stringify(ms())}`);
await S.shot('gp_mission_checkpoint');
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.3, { sim: 8, label: 'the car stops' });
D.input('brake', 0);
await S.until(() => ms().done, { sim: 6, label: 'the mission passes' });
await S.until(() => pr().lastSave && pr().lastSave.reason === 'mission_crs0', { sim: 3, label: 'the pass autosaves' });
await S.waitSim(0.3);
const m = ms();
const p = pr();
out.done = m;
out.stopAt = st().player.pos;
out.kinds = [...new Set(D.events().slice(ev0).map((e) => e.type).filter((x) => x.startsWith('mission:')))];
out.reward = { money: p.leads.driver.money - money0, lastLedger: p.leads.driver.lastLedger, best: p.missions.CRS0, lastSave: p.lastSave };
const want = ['mission:start', 'mission:objective', 'mission:checkpoint', 'mission:done'];
if (out.kinds.join() !== want.join()) problems.push(`mission events ${out.kinds} (want ${want})`);
if (m.state !== 'completed' || m.fails !== 0) problems.push(`mission ${m.state}, fails ${m.fails}`);
if (out.reward.money !== 100) problems.push(`the reward paid ${out.reward.money} (want 100 once)`);
if (!p.missions.CRS0 || !(p.missions.CRS0.bestS > 0) || p.missions.CRS0.medal !== m.medal) problems.push(`best not in the save: ${JSON.stringify(p.missions.CRS0)}`);
if (!p.lastSave.ok) problems.push(`the autosave failed: ${JSON.stringify(p.lastSave)}`);
if (!p.note || !p.note.shown) problems.push('the Saved note is not on screen');
await S.shot('gp_mission_done');
S.log('mission core', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ goal: out.goal, goalAfterS: out.goalAfterS, timeS: m.elapsedS, medal: m.medal, paid: out.reward.money, kinds: out.kinds });
