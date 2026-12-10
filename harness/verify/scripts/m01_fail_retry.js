// P2-1076 (GAMEPLAY_TRACK.md GP-13): M01's fails, real inputs only. From the M01 auto stand (spawn pin pd01_auto_stand)
// M01 starts through mission('start') (as the elder gives it), the auto drives the GPS route to the family's hail and
// stops; the family boards and "New Delhi station before 6:10" starts its timer (checkpoint cp_station).
//  A. A crash: the auto runs at the kerb at speed (throttle and full left steer) until the family is thrown out. The
//     fail is mission:fail fail_m01_thrown, the fail card's first line says it in words (shot m01_fail), and Enter
//     (Retry checkpoint) gives control back at cp_station within 3 s of sim: running, the family seated in the auto,
//     the auto standing at the checkpoint's place with the checkpoint's timer.
//  B. The timer: the auto stands still (the sim at 6x, a player waiting) until the train leaves: mission:fail
//     fail_m01_late, the card says "The train left" (shot m01_fail_late), and Enter gives control back within 3 s of sim
//     at the last rolling checkpoint, with at least 2 periods (120 s) on the timer (mission_core.gd ROLL_FLOOR).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const card = () => (ms() && ms().card) || {};
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
// waits in render frames (the sim is held under a fail card)
async function untilFrames(pred, n, label) {
  for (let i = 0; i < n; i++) {
    if (pred()) return i;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames (card ${JSON.stringify(card())}, mission ${JSON.stringify(ms() && { state: ms().state, objective: ms().objective })})`);
}
const r = await D.mission('start', 'M01');
if (!r || r.id !== 'M01') return S.failed(`mission('start', 'M01') gave ${JSON.stringify(r)}`);
await S.until(() => ms() && ms().passengers && ms().passengers.length === 2 && ms().passengers[0].people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the family is drawn' });
await S.until(() => ms().objective === 0 && ms().route && ms().route.on && ms().route.points > 1, { sim: 3, label: 'the GPS route to the hail' });
await S.drive((await D.gps('info')).route.points, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'to the hail', onFrame: collect });
await S.until(() => ms().objective === 1 && ms().checkpoint === 'cp_station', { sim: 12, label: 'the family boards (checkpoint cp_station)' });
const snap0 = ms().snapshot;
out.atStation = { timer: ms().timer, snapshot: snap0 };

/** After a fail: the reason event, the card's words, a shot, then Enter and the time until control is back. */
async function failAndRetry(label, wantReason, wantWords, shot) {
  await untilFrames(() => card().kind === 'fail' && card().visible, 240, `${label}: the fail card`);
  await untilFrames(() => D.clock().paused, 240, `${label}: the fail card holds the sim`);
  const fails = evs('mission:fail');
  const ev = fails[fails.length - 1];
  const f = { reason: ev && ev.data.reason, words: card().lines[0], choices: card().choices, checkpoint: ms().checkpoint, snapshot: ms().snapshot };
  if (!(ev && ev.data.reason === wantReason)) problems.push(`${label}: mission:fail reason ${JSON.stringify(ev && ev.data)} (want ${wantReason})`);
  if (f.words !== wantWords) problems.push(`${label}: the fail card says "${f.words}" (want "${wantWords}")`);
  await S.shot(shot);
  const tr = D.clock().t;
  await key('Enter');
  await S.until(() => ms().state === 'running' && !card().visible && !D.clock().paused && st().player.mode === 'vehicle'
    && ms().passengers[0].state === 'riding', { sim: 3, label: `${label}: control back after Retry` });
  f.backS = +(D.clock().t - tr).toFixed(3);
  const p = st().player;
  const sn = f.snapshot && f.snapshot.vehicle;
  f.after = { pos: p.pos, timer: ms().timer, checkpoint: ms().checkpoint, objective: ms().objective };
  f.offSnapM = sn ? +Math.hypot(p.pos[0] - sn.x, p.pos[2] - sn.z).toFixed(2) : null;
  if (!(f.backS < 3)) problems.push(`${label}: control back after ${f.backS} s of sim (want under 3)`);
  if (!(f.offSnapM !== null && f.offSnapM < 2)) problems.push(`${label}: the auto is ${f.offSnapM} m from the checkpoint's place`);
  if (!(Math.abs(ms().timer - f.snapshot.timer) < 3.5)) problems.push(`${label}: the timer after Retry is ${ms().timer} (checkpoint ${f.snapshot.timer})`);
  if (ms().objective !== 1) problems.push(`${label}: retried into objective ${ms().objective} (want 1, the station)`);
  return f;
}

// ---- A. the crash: at the kerb at speed until the family is thrown out
const ev0 = evs('passenger:thrown').length;
D.input('throttle', 1);
await S.until(() => st().player.speed > 8.5, { sim: 8, label: 'up to 30 km/h' });
D.input('steer', -1);
try {
  await S.until(() => evs('passenger:thrown').length > ev0 || ms().state === 'failed', { sim: 10, label: 'the crash throws the family out' });
} finally {
  D.input('throttle', 0);
  D.input('steer', 0);
}
const crash = evs('passenger:crash').pop();
out.crash = crash && crash.data;
out.thrown = await failAndRetry('the crash', 'fail_m01_thrown', 'The family was thrown out', 'm01_fail');
if (out.thrown.checkpoint !== 'cp_station') problems.push(`the crash retried at ${out.thrown.checkpoint} (want cp_station)`);

// ---- B. the timer: the auto stands still until the train leaves
const scale0 = D.clock().scale;
D.timeScale(6);
try {
  await S.until(() => ms().state === 'failed', { sim: ms().timer + 15, wallMs: 600000, label: 'the timer runs out' });
} finally {
  D.timeScale(scale0);
}
out.late = await failAndRetry('the timer', 'fail_m01_late', 'The train left', 'm01_fail_late');
out.rolling = evs('mission:checkpoint').filter((e) => e.data.rolling).map((e) => [e.data.checkpoint, e.data.timer]);
if (!/^station_\d+$/.test(out.late.checkpoint)) problems.push(`the timer fail retried at ${out.late.checkpoint} (want the last rolling checkpoint station_n)`);
if (!(out.late.after.timer >= 119)) problems.push(`the timer after Retry is ${out.late.after.timer} s (want at least 120)`);
S.log('m01_fail_retry', out);
await D.mission('quit');
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ thrownBackS: out.thrown.backS, lateBackS: out.late.backS, lateTimer: out.late.after.timer, crashKmh: out.crash && out.crash.kmh, rolling: out.rolling.length });
