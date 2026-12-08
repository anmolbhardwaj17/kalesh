// P2-1066 (GAMEPLAY_TRACK.md GP-3): the instant retry of the mission runner in the city. From the M01 auto stand the
// player takes DRV0 (mission('start')) and drives the GPS route into the first marker with real inputs; objective 2
// (the timed drop zone) starts with the checkpoint cp_stop. The player drives on about 40 m and waits there: the 60 s
// timer runs out and mission:fail names fail_drv0_late. mission('retry') (the fail card's choice) returns control at
// the checkpoint: the sim time from the retry until the mission runs again with the goal on screen is printed (under
// 3 s), the auto stands at its snapshot pose with its health, the timer is the snapshot's and the throttle moves the
// auto again. Then 5 retries in a row, each after a short drive: the mission's own node count and the scene's node
// count are equal before and after. Shots gp_retry_fail, gp_retry_back. No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const problems = [];
const out = {};
const r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
await S.until(() => ms() && ms().objective === 0 && ms().route && ms().route.points > 1, { sim: 5, label: 'the first route' });
const g1 = await D.gps('info');
await S.drive(g1.route.points, { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 to the first marker' });
await S.until(() => ms().objective === 1 && ms().checkpoint === 'cp_stop', { sim: 8, label: 'the checkpoint' });
const tCp = D.clock().t;
// the snapshot is taken when the checkpoint starts: read the pose there (the auto still rolls)
const snap = ms().snapshot;
if (!snap || !snap.vehicle) return S.failed(`no checkpoint snapshot in state().mission: ${JSON.stringify(ms())}`);
const cpPos = [snap.vehicle.x, st().player.pos[1], snap.vehicle.z];
const cpTimer = snap.timer;
out.checkpoint = { snapshot: snap, speed: st().player.speed };
// on a little, stop, and wait out the timer
let guard = 0;
while (Math.hypot(st().player.pos[0] - cpPos[0], st().player.pos[2] - cpPos[2]) < 25 && guard < 200) {
  D.input('throttle', st().player.speed < 6 ? 1 : 0);
  await S.waitSim(0.1);
  guard++;
}
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.3, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
const away = st().player.pos.slice();
await S.until(() => ms().state === 'failed', { sim: 70, label: 'the timer runs out' });
const failEv = D.events().filter((e) => e.type === 'mission:fail').pop();
out.fail = { afterS: +(D.clock().t - tCp).toFixed(2), reason: failEv && failEv.data.reason, state: ms() && ms().state, away };
if (!failEv || failEv.data.reason !== 'fail_drv0_late') problems.push(`the fail reason is ${failEv && failEv.data.reason} (want fail_drv0_late)`);
await S.shot('gp_retry_fail');
const health0 = (await D.vehicle('info')).health;
const mem0 = await D.stream('mem');
// the retry
const tr = D.clock().t;
await D.mission('retry');
await S.until(() => ms().state === 'running' && ms().goal !== '', { sim: 3, label: 'control back after the retry' });
const backS = +(D.clock().t - tr).toFixed(3);
await S.waitSim(0.3);
const back = st().player.pos.slice();
const info = await D.vehicle('info');
const mem1 = await D.stream('mem');
out.retry = { tilesLive: [mem0.live, mem1.live], tilesHeld: [mem0.held, mem1.held], backS, pos: back, offM: +Math.hypot(back[0] - cpPos[0], back[2] - cpPos[2]).toFixed(2), timer: ms().timer, health: info.health, healthBefore: health0, objective: ms().objective, nodes: ms().nodes };
S.log(`retry: control back ${backS} s of sim after mission('retry'); ${out.retry.offM} m from the checkpoint pose; timer ${out.retry.timer}`);
if (!(backS < 3)) problems.push(`control came back ${backS} s after the retry (want under 3)`);
if (out.retry.offM > 1.5) problems.push(`the auto is ${out.retry.offM} m from the checkpoint pose`);
if (ms().objective !== 1 || ms().checkpoint !== 'cp_stop') problems.push(`after the retry: ${JSON.stringify(ms())}`);
if (Math.abs(info.health - snap.vehicle.health) > 0.01) problems.push(`the auto's health after the retry is ${info.health} (snapshot ${snap.vehicle.health})`);
if (!(ms().timer > cpTimer - 1.0 && ms().timer <= cpTimer)) problems.push(`the timer after the retry is ${ms().timer} (snapshot ${cpTimer})`);
await S.shot('gp_retry_back');
// control: the throttle moves the auto again
const p0 = st().player.pos.slice();
D.input('throttle', 1);
await S.waitSim(1.5);
D.input('throttle', 0);
const moved = Math.hypot(st().player.pos[0] - p0[0], st().player.pos[2] - p0[2]);
out.movedAfterRetryM = +moved.toFixed(2);
if (moved < 2) problems.push(`the auto moved ${moved.toFixed(2)} m under throttle after the retry`);
// 5 retries in a row: node counts equal
const nodesOf = async () => { const m = await D.stream('mem'); return { mission: ms().nodes, scene: m.nodes, live: m.live, held: m.held }; };
await D.mission('retry');
await S.until(() => ms().state === 'running', { sim: 3, label: 'retry 0' });
await S.waitSim(1.0);
const n0 = await nodesOf();
const loop = [];
for (let i = 0; i < 5; i++) {
  D.input('throttle', 1);
  await S.waitSim(1.0);
  D.input('throttle', 0);
  const t1 = D.clock().t;
  await D.mission('retry');
  await S.until(() => ms().state === 'running' && ms().objective === 1, { sim: 3, label: `retry ${i + 1}` });
  loop.push(+(D.clock().t - t1).toFixed(3));
  await S.waitSim(1.0);
}
const n1 = await nodesOf();
out.loop = { backS: loop, before: n0, after: n1 };
if (n0.mission !== n1.mission) problems.push(`mission nodes ${n0.mission} before 5 retries, ${n1.mission} after`);
if (n0.scene !== null && n0.scene !== n1.scene) problems.push(`scene nodes ${n0.scene} before 5 retries, ${n1.scene} after`);
const rec = st().player;
out.end = { pos: rec.pos, mission: ms() };
await D.mission('quit');
S.log('retry', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ backS, offM: out.retry.offM, timer: out.retry.timer, health: out.retry.health, loopS: loop, nodes: out.loop });
