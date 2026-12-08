// P2-1066 (GAMEPLAY_TRACK.md GP-3): the mission runner in the city. From the M01 auto stand (spawn pin
// pd01_auto_stand) the player takes the test mission DRV0 (game/data/missions/DRV0.json) through the debug hook
// mission('start'), as a player takes one from its giver, then plays it with real inputs only: the auto follows the
// GPS route the runner set for each objective (S.drive presses the InputMap actions, as a player's keys do) south down
// Netaji Subhash Marg into the first marker, then on to the timed drop zone (the checkpoint) and stops there.
// Checks: the goal within 5 s of sim, a GPS route with points within 1 s of each objective, both objectives complete,
// mission:done fires and the reward is in state().progress. Shots gp_drv0_ribbon (the chevrons to the first marker on
// the golden street, from 9 m up behind the auto), gp_drv0_ribbon_chase, gp_drv0_checkpoint, gp_drv0_done. No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const pr = () => st().progress;
const problems = [];
const out = { startPos: st().player.pos, vehicle: st().player.vehicle };
const money0 = pr().leads.driver.money;
const ev0 = D.events().length;
const r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
const t0 = D.clock().t;
await S.until(() => ms() && ms().goal !== '', { sim: 5, label: 'the goal is set' });
out.goalAfterS = +(D.clock().t - t0).toFixed(2);
out.goal = ms().goal;
if (!(out.goalAfterS <= 5)) problems.push(`the goal came ${out.goalAfterS} s after the start (want within 5)`);

// the GPS route of an objective: non-empty within 1 s of sim of the objective's start
async function routeOf(objective) {
  const ta = D.clock().t;
  await S.until(() => ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 1.0, label: `the GPS route of objective ${objective + 1}` });
  const g = await D.gps('info');
  return { afterS: +(D.clock().t - ta).toFixed(2), lengthM: g.route.lengthM, points: g.route.points, end: g.route.end, target: g.target, ok: g.route.ok };
}
const route1 = await routeOf(0);
out.route1 = { afterS: route1.afterS, lengthM: route1.lengthM, n: route1.points.length, end: route1.end, target: route1.target, ok: route1.ok };
out.nodesAtStart = ms().nodes;
await S.waitSim(0.6);
out.chevronsAtStart = ms().route.chevrons;
if (!(ms().route.chevrons > 0)) problems.push(`the route ribbon draws no chevrons to the first marker (${JSON.stringify(ms().route)})`);
// the chase camera sits low behind the auto, which hides the near chevrons of its own lane: the ribbon shot looks
// from 9 m up behind the auto toward the first marker, then hands the camera back
{
  const pp = st().player.pos;
  const pts = route1.points;
  const ahead = pts[Math.min(pts.length - 1, Math.floor(pts.length * 0.45))];
  const dx = ahead[0] - pp[0];
  const dz = ahead[2] - pp[2];
  const dl = Math.hypot(dx, dz) || 1;
  await D.setCamera({ pos: [pp[0] - (dx / dl) * 10, pp[1] + 9, pp[2] - (dz / dl) * 10], target: [ahead[0], ahead[1], ahead[2]] });
  await S.frames(3);
  await S.shot('gp_drv0_ribbon');
  await D.setCamera(null);
  await S.frames(2);
}
await S.shot('gp_drv0_ribbon_chase');
// drive the first route into the marker without stopping
await S.drive(route1.points, { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 to the first marker' });
await S.until(() => ms().objective === 1, { sim: 8, label: 'the first objective completes', });
// a ride_to in reach before the end of its route: keep rolling while the next route comes
const route2 = await routeOf(1);
out.route2 = { afterS: route2.afterS, lengthM: route2.lengthM, n: route2.points.length, end: route2.end, target: route2.target, ok: route2.ok };
if (ms().checkpoint !== 'cp_stop') problems.push(`not at the checkpoint after the first marker: ${JSON.stringify(ms())}`);
await S.shot('gp_drv0_checkpoint');
await S.drive(route2.points, { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, label: 'DRV0 to the drop zone' });
await S.until(() => ms().done, { sim: 6, label: 'the mission passes' });
await S.waitSim(0.5);
const m = ms();
const p = pr();
out.done = { state: m.state, elapsedS: m.elapsedS, medal: m.medal, fails: m.fails, nodes: m.nodes, route: m.route };
out.stopAt = st().player.pos;
out.kinds = [...new Set(D.events().slice(ev0).map((e) => e.type).filter((x) => x.startsWith('mission:')))];
out.reward = { money: p.leads.driver.money - money0, best: p.missions.DRV0, lastSave: p.lastSave };
const want = ['mission:start', 'mission:objective', 'mission:checkpoint', 'mission:done'];
if (out.kinds.join() !== want.join()) problems.push(`mission events ${out.kinds} (want ${want})`);
if (m.state !== 'completed' || m.objective !== 1) problems.push(`mission ${m.state} at objective ${m.objective}`);
if (out.reward.money !== 150) problems.push(`the reward paid ${out.reward.money} (want 150)`);
if (!p.missions.DRV0 || !(p.missions.DRV0.bestS > 0)) problems.push(`no DRV0 best in state().progress: ${JSON.stringify(p.missions.DRV0)}`);
if (m.route && m.route.on) problems.push('the GPS target is still set after the pass');
if (m.nodes !== 0) problems.push(`${m.nodes} mission nodes left after the pass`);
await S.shot('gp_drv0_done');
S.log('drv0', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ goal: out.goal, goalAfterS: out.goalAfterS, route1S: out.route1.afterS, route2S: out.route2.afterS, timeS: m.elapsedS, medal: m.medal, paid: out.reward.money, kinds: out.kinds });
