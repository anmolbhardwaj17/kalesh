// P2-1077 (GAMEPLAY_TRACK.md GP-14): M02's fails, real inputs only. From the CP auto stand (spawn pin cp_auto_stand,
// 19:30) M02 starts through mission('start') (as Chacha's text gives it).
//  A. Caught: the auto stands at the stand while the dark car comes up (within 10 m for 8 s): mission:fail
//     fail_m02_caught, the fail card's first line says it in words (shot M02_fail), and Enter (Retry) gives control back
//     within 3 s of sim at the last checkpoint (the start): running, in the auto, at the start's place.
//  B. The police: the auto drives the main line of route_m02.json until the dark car has lost it and the jeep is on it,
//     then stops beside the jeep (standing within 20 m of it for pin_s): mission:fail fail_m02_police, the card says
//     "The police stopped you" (shot M02_fail_police), and Enter gives control back within 3 s of sim at cp_jeep.
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.main || !Array.isArray(R.main.points)) return S.failed('needs harness/data/fixtures/route_m02.json (node tools/fixtures/gen_m02_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'cp_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not cp_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const card = () => (ms() && ms().card) || {};
const key = (k) => D.fly('key', { key: k });
const chaser = (id) => ((ms() && ms().chasers) || []).find((c) => c.actor === id) || null;
const problems = [];
const out = {};
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
async function untilFrames(pred, n, label) {
  for (let i = 0; i < n; i++) {
    if (pred()) return i;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames (card ${JSON.stringify(card())}, mission ${JSON.stringify(ms() && { state: ms().state, objective: ms().objective })})`);
}
/** After a fail: the reason event, the card's words, a shot, then Enter and the sim time until control is back. */
async function failAndRetry(label, wantReason, wantWords, wantCp, wantObjective, shot) {
  await untilFrames(() => card().kind === 'fail' && card().visible, 240, `${label}: the fail card`);
  await untilFrames(() => D.clock().paused, 240, `${label}: the fail card holds the sim`);
  const fails = evs('mission:fail');
  const ev = fails[fails.length - 1];
  const f = { reason: ev && ev.data.reason, words: card().lines[0], choices: card().choices, checkpoint: ms().checkpoint, snapshot: ms().snapshot };
  if (!(ev && ev.data.reason === wantReason)) problems.push(`${label}: mission:fail reason ${JSON.stringify(ev && ev.data)} (want ${wantReason})`);
  if (f.words !== wantWords) problems.push(`${label}: the fail card says "${f.words}" (want "${wantWords}")`);
  if (f.checkpoint !== wantCp) problems.push(`${label}: failed at checkpoint ${f.checkpoint} (want ${wantCp})`);
  await S.shot(shot);
  const tr = D.clock().t;
  await key('Enter');
  await S.until(() => ms().state === 'running' && !card().visible && !D.clock().paused && st().player.mode === 'vehicle', { sim: 3, label: `${label}: control back after Retry` });
  f.backS = +(D.clock().t - tr).toFixed(3);
  const p = st().player;
  const sn = f.snapshot && f.snapshot.vehicle;
  f.after = { pos: p.pos, checkpoint: ms().checkpoint, objective: ms().objective, goal: ms().goal };
  f.offSnapM = sn ? +Math.hypot(p.pos[0] - sn.x, p.pos[2] - sn.z).toFixed(2) : null;
  if (!(f.backS < 3)) problems.push(`${label}: control back after ${f.backS} s of sim (want under 3)`);
  if (f.offSnapM !== null && !(f.offSnapM < 2)) problems.push(`${label}: the auto is ${f.offSnapM} m from the checkpoint's place`);
  if (ms().objective !== wantObjective) problems.push(`${label}: retried into objective ${ms().objective} (want ${wantObjective})`);
  return f;
}
const r = await D.mission('start', 'M02');
if (!r || r.id !== 'M02') return S.failed(`mission('start', 'M02') gave ${JSON.stringify(r)}`);
await S.until(() => chaser('dark_car') && chaser('dark_car').pos, { sim: 5, label: 'the dark car is spawned' });

// ---- A. caught: stand still until the dark car has the auto
const scale0 = D.clock().scale;
D.timeScale(2);
try {
  await S.until(() => ms().state === 'failed', { sim: 60, label: 'the dark car catches the standing auto' });
} finally {
  D.timeScale(scale0);
}
out.caught = await failAndRetry('caught', 'fail_m02_caught', 'They got you', 'start', 0, 'M02_fail');
out.darkAfter = chaser('dark_car') && { state: chaser('dark_car').state, distM: chaser('dark_car').distM };

// ---- B. the police: drive until the jeep is on the auto, then stop beside it
D.timeScale(2.5);
let lostAt = null, jeepOn = false;
const jtrace = [];
let jAt = 0;
const speedAt = () => {
  const dc = chaser('dark_car');
  if (dc && dc.state === 'lost' && lostAt === null) lostAt = D.clock().t;
  return (lostAt !== null ? 24 : 46) / 3.6;
};
try {
  await S.drive(R.main.points, {
    kmh: 46, minKmh: 12, bendLookM: 6, maxOffM: 9, stuckS: 12, sim: 400, label: 'to the jeep', speedAt,
    onFrame: async () => {
      collect();
      if (ms().state === 'failed') throw new Error(`failed early: ${ms().reason}`);
      const jp = chaser('jeep');
      if (D.clock().t > jAt) { jAt = D.clock().t + 4; jtrace.push([Math.round(D.clock().t), ms().objective, (chaser('dark_car') || {}).state, jp && jp.state, jp && jp.distM]); }
      if (jp && jp.state === 'cameo' && jp.distM < 30) { jeepOn = true; throw new Error('STOP'); }
    },
  });
} catch (e) {
  if (!jeepOn) {
    D.timeScale(scale0);
    out.jtrace = jtrace;
    S.log('m02_fail_retry', out);
    return S.failed(`B: ${String(e.message || e).slice(0, 200)}`, out);
  }
}
out.jtrace = jtrace;
if (!jeepOn) { D.timeScale(scale0); return S.failed('B: the drive ended without the jeep within 30 m in its cameo', out); }
out.jeepAt = { objective: ms().objective, checkpoint: ms().checkpoint, jeep: chaser('jeep') && chaser('jeep').distM };
D.input('throttle', -1);
try {
  await S.until(() => st().player.speed < 0.3 || ms().state === 'failed', { sim: 8, label: 'the auto stops by the jeep' });
} finally {
  D.input('throttle', 0);
}
try {
  await S.until(() => ms().state === 'failed', { sim: 20, label: 'the jeep pins the standing auto' });
} catch (e) {
  const jp = chaser('jeep');
  out.pinWait = jp && { state: jp.state, distM: jp.distM, pinS: jp.pinS, speed: jp.speed, player: st().player.speed };
  return S.failed(String(e.message || e).slice(0, 120), out);
} finally {
  D.timeScale(scale0);
}
out.police = await failAndRetry('police', 'fail_m02_police', 'The police stopped you', 'cp_jeep', 1, 'M02_fail_police');
S.log('m02_fail_retry', out);
await D.mission('quit');
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ caughtBackS: out.caught.backS, policeBackS: out.police.backS, caughtWords: out.caught.words, policeWords: out.police.words });
