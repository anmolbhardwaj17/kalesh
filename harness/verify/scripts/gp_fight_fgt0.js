// P2-1169 (gameplay lane, M03 and M04 block): the fight drill FGT0 (game/data/missions/FGT0.json) on Chandni Chowk east
// (PD-02, footpath pd02:walk_n 30 m in from its west end, outside every no-combat zone), real inputs only.
// Staging before the start: the player on foot at the drill's spot facing east (foot('stage')), the wanted level 0
// (wanted('reset')), the foot police held off (wanted('police', {on: false}): the drill's own officer is the only
// police, as the wanted scenarios stage it). Then mission('start', 'FGT0') spawns the three thugs and the officer.
// params.part:
//   win   the scripted player (combat('pilot') style full, keys only, the three thugs as its ids) wins the fight;
//         the officer saw it, so the lose objective starts at level 1 or more; then the player turns east with the
//         look keys and sprints along Chandni Chowk until the level clears; the drill passes (mission:done, the pass).
//         Shots gp_fgt0_fight (the play camera at 5 s), gp_fgt0_lose (the lose objective's start), gp_fgt0_done.
//   down  the scripted player never defends (style noblock) and is beaten: mission:fail names fail_m04_beaten and the
//         fail card says 'You were beaten'; mission('retry') returns control at the start checkpoint in under 3 s of
//         sim, the player's health full (R-050), the player up and walking, every thug back at its place with full
//         health. Shots gp_fgt0_down_card, gp_fgt0_retry_back.
//   busted (P2-1170) the player lands one punch on a thug in the officer's sight (level 1), walks back to the officer
//         (move_back) and stands blocking (hold block) by him: busted is a fail of the whole drill, so mission:fail
//         names fail_m04_busted and the card says 'The police got you'; no wake plays (wanted('info').wake.count
//         unchanged) and the money is unchanged; mission('retry') returns control at the start checkpoint in under 3 s
//         of sim with the level 0 and the money unchanged. Shots gp_fgt0_busted_card, gp_fgt0_busted_retry.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PART = P.part || 'win';
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = { part: PART };
const now = () => D.clock().t;
const ms = () => D.state().mission;
const THUGS = ['thug_a', 'thug_b', 'thug_c'];
const r2 = (v) => Number(Number(v).toFixed(2));

const spot = await D.combat('where', { path: 'pd02:walk_n', s: 30 });
out.spot = spot;
if (spot.zone) problems.push(`the drill spot stands in the no-combat zone ${spot.zone}`);
await D.foot('stage', { x: spot.x, z: spot.z, h: (spot.heading * 180) / Math.PI });
await S.waitSim(0.6);
await D.wanted('reset');
await D.wanted('police', { on: false });
await D.combat('reset');
await S.waitSim(0.2);

const ev0 = D.events().length ? D.events()[D.events().length - 1].seq : 0;
const t0 = now();
const st = await D.mission('start', 'FGT0');
if (!st || st.ok === false) problems.push(`mission('start', 'FGT0'): ${JSON.stringify(st)}`);
await S.until(() => ms() && ms().state === 'running' && ms().goal !== '', { sim: 5, label: 'the goal' });
out.goalS = r2(now() - t0);
const f0 = ms().fight;
out.start = { goal: ms().goal, fighters: Object.keys(f0.fighters), playerHealth: f0.playerHealth, seed: f0.seed };
S.log('start', out.start);
if (Object.keys(f0.fighters).length !== 4) problems.push(`the drill stands ${Object.keys(f0.fighters).length} fighters (want 3 thugs and the officer)`);
// the thugs' places in FGT0.json (plain world metres)
const spawn = { thug_a: { pos: [746.36, -4354.02] }, thug_b: { pos: [747.54, -4350.09] }, thug_c: { pos: [745.93, -4346.32] } };

if (PART === 'busted') {
  await bustedPart();
  await D.mission('quit');
  await D.wanted('reset');
  await D.wanted('police', { on: true });
  await D.combat('reset');
  S.log('result', out);
  return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
}
async function bustedPart() {
  const money0 = D.state().progress.leads[D.state().progress.lead].money;
  const wake0 = ((await D.wanted('info')).wake || {}).count || 0;
  const tb = now();
  // one landed punch in the officer's sight: level 1
  let w = await D.wanted('info');
  while (w.level < 1) {
    const fs = ms().fight.fighters;
    const p = (await D.foot('info')).pos;
    const near = THUGS.map((id) => fs[id]).filter((f) => f && f.pos).map((f) => Math.hypot(f.pos[0] - p[0], f.pos[1] - p[2]));
    if (near.length && Math.min(...near) <= 1.6) {
      D.input('attack', true);
      await S.waitSim(0.1);
      D.input('attack', false);
      await S.waitSim(0.5);
    } else await S.waitSim(0.1);
    w = await D.wanted('info');
    if (now() - tb > 20 || ms().state !== 'running') { problems.push(`no level after 20 s of the fight (level ${w.level}, state ${ms().state})`); return; }
  }
  out.levelS = r2(now() - tb);
  // back to the officer (the camera looks east: move_back walks west), then stand blocking by him
  D.input('move_back', 1);
  const tw = now();
  for (;;) {
    await S.waitSim(1 / 30);
    const o = ms().fight.fighters.officer;
    const p = (await D.foot('info')).pos;
    if (o && o.pos && Math.hypot(o.pos[0] - p[0], o.pos[1] - p[2]) <= 1.8) break;
    if (now() - tw > 15 || ms().state !== 'running') break;
  }
  D.input('move_back', 0);
  D.input('block', true);
  const ts = now();
  for (;;) {
    await S.waitSim(0.1);
    if (ms().state !== 'running' || now() - ts > 60) break;
  }
  D.input('block', false);
  const m = ms();
  out.fail = { s: r2(now() - ts), state: m.state, reason: m.reason, checkpoint: m.checkpoint, objective: m.objective };
  S.log('busted fail', out.fail);
  if (m.state !== 'failed' || m.reason !== 'fail_m04_busted') { problems.push(`the drill did not fail busted: ${JSON.stringify(out.fail)}`); return; }
  await S.frames(45);
  const card = ms().card || {};
  const words = [card.title, card.sub, ...(card.lines || [])].join(' | ');
  out.card = { visible: card.visible, kind: card.kind, words };
  if (!/The police got you/.test(words)) problems.push(`the fail card says '${words}' (want 'The police got you')`);
  await S.shot('gp_fgt0_busted_card');
  const wk = (await D.wanted('info')).wake || {};
  if ((wk.count || 0) !== wake0) problems.push(`a wake played inside the drill (count ${wake0} -> ${wk.count})`);
  const tr = now();
  await D.mission('retry');
  let back = null;
  await S.until(() => {
    const mm = ms();
    if (mm && mm.state === 'running' && mm.fight && mm.fight.playerHealth >= 100 && !mm.fight.playerOut) {
      back = back ?? now();
      return true;
    }
    return false;
  }, { sim: 5, label: 'control back after the retry' });
  await S.waitSim(0.1);
  const after = await D.wanted('info');
  const mm = ms();
  const money1 = D.state().progress.leads[D.state().progress.lead].money;
  out.retry = { backS: r2(back - tr), checkpoint: mm.checkpoint, objective: mm.objective, level: after.level, outcome: after.outcome, money0, money1, wakeCount: (after.wake || {}).count };
  S.log('busted retry', out.retry);
  if (!(out.retry.backS < 3)) problems.push(`control came back ${out.retry.backS} s of sim after the retry (want under 3)`);
  if (mm.checkpoint !== 'start' || mm.objective !== 0) problems.push(`the retry went to ${mm.checkpoint} objective ${mm.objective} (want the start)`);
  if (after.level !== 0 || (after.outcome && after.outcome.kind)) problems.push(`after the retry: level ${after.level}, outcome ${JSON.stringify(after.outcome)} (want 0, none)`);
  if (money1 !== money0) problems.push(`money ${money0} -> ${money1} inside the drill (want unchanged)`);
  await S.shot('gp_fgt0_busted_retry');
  const p0 = (await D.foot('info')).pos;
  D.input('move_back', 1);
  await S.waitSim(1.0);
  D.input('move_back', 0);
  const p1 = (await D.foot('info')).pos;
  out.retry.walkedM = r2(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
  if (!(out.retry.walkedM > 1)) problems.push(`the player walked ${out.retry.walkedM} m in 1 s after the retry`);
}

await D.combat('pilot', { style: PART === 'down' ? 'noblock' : 'full', limitS: 80, ids: THUGS });
let shot = false;
for (;;) {
  await S.waitSim(0.25);
  const m = ms();
  if (!shot && now() - t0 >= 5) {
    await S.shot('gp_fgt0_fight');
    shot = true;
  }
  if (m.state !== 'running' || m.objective !== 0 || now() - t0 > 85) break;
}
const fp = await D.combat('fighters');
await D.combat('pilot', { style: 'off' });
out.fight = { s: r2(now() - t0), state: ms().state, objective: ms().objective, reason: ms().reason, pilot: fp.pilot, playerHealth: ms().fight.playerHealth, wanted: ms().fight.wanted, beaten: ms().fight.beaten, maxAttackers: fp.maxAttackers, thinkUsMean: fp.thinkUsMean, stepUs: fp.stepUs };
S.log('fight', out.fight);

if (PART === 'win') {
  if (ms().objective !== 1 || ms().state !== 'running') problems.push(`the fight was not won: ${JSON.stringify(out.fight)}`);
  const w = await D.wanted('info');
  out.lose = { level: w.level, state: w.state, seenBy: w.seenBy, goal: ms().goal, checkpoint: ms().checkpoint };
  S.log('lose objective', out.lose);
  if (!(w.level >= 1)) problems.push(`the officer's sight raised no level (level ${w.level}): the lose objective has nothing to lose`);
  await S.shot('gp_fgt0_lose');
  // the escape: the look keys turn the camera east along the lane, then sprint while keeping it there
  const tl = now();
  let level = w.level;
  let maxLevel = w.level;
  let run = false;
  for (;;) {
    const fi = await D.foot('info');
    const err = Math.atan2(Math.sin(spot.heading - fi.camera.yaw), Math.cos(spot.heading - fi.camera.yaw));
    const k = Math.min(1, Math.abs(err) * 2.5);
    D.input('look_left', err < -0.03 ? k : 0);
    D.input('look_right', err > 0.03 ? k : 0);
    if (!run && Math.abs(err) < 0.2) {
      D.input('sprint', true);
      D.input('move_forward', 1);
      run = true;
    }
    await S.waitSim(0.1);
    const m = ms();
    if (m.fight) level = m.fight.wanted;
    maxLevel = Math.max(maxLevel, level);
    if (m.state !== 'running' || now() - tl > 90) break;
  }
  for (const a of ['sprint', 'move_forward', 'look_left', 'look_right']) D.input(a, 0);
  const done = D.events().filter((e) => e.seq > ev0 && e.type === 'mission:done');
  const fi = await D.foot('info');
  out.escape = { s: r2(now() - tl), state: ms().state, reason: ms().reason, level, maxLevel, ranM: r2(Math.hypot(fi.pos[0] - spot.x, fi.pos[2] - spot.z)), done: done.map((e) => e.data) };
  S.log('escape', out.escape);
  if (ms().state !== 'completed' || done.length !== 1) problems.push(`the drill did not pass: ${JSON.stringify(out.escape)}`);
  await S.waitSim(0.5);
  await S.shot('gp_fgt0_done');
} else {
  if (ms().state !== 'failed' || ms().reason !== 'fail_m04_beaten') problems.push(`the player was not beaten: ${JSON.stringify(out.fight)}`);
  // the fail card holds the sim (cards.gd): wait in frames for it to show
  await S.frames(45);
  const card = ms().card || {};
  const words = [card.title, card.sub, ...(card.lines || [])].join(' | ');
  out.card = { visible: card.visible, kind: card.kind, words };
  S.log('fail card', out.card);
  if (!/You were beaten/.test(words)) problems.push(`the fail card says '${words}' (want 'You were beaten')`);
  await S.shot('gp_fgt0_down_card');
  const tr = now();
  await D.mission('retry');
  let back = null;
  await S.until(() => {
    const m = ms();
    if (m && m.state === 'running' && m.fight && m.fight.playerHealth >= 100 && !m.fight.playerOut) {
      back = back ?? now();
      return true;
    }
    return false;
  }, { sim: 5, label: 'control back after the retry' });
  const backS = r2(back - tr);
  const m = ms();
  const fb = await D.combat('fighters');
  const thugs = {};
  for (const id of THUGS) {
    const f = m.fight.fighters[id];
    const s = spawn[id];
    thugs[id] = f ? { offM: r2(Math.hypot(f.pos[0] - s.pos[0], f.pos[1] - s.pos[1])), health: f.health, phase: f.phase, beaten: m.fight.beaten[id] } : null;
  }
  out.retry = { backS, objective: m.objective, checkpoint: m.checkpoint, playerHealth: m.fight.playerHealth, playerPhase: fb.player.phase, thugs };
  S.log('retry', out.retry);
  if (!(backS < 3)) problems.push(`control came back ${backS} s of sim after the retry (want under 3)`);
  if (m.objective !== 0 || m.checkpoint !== 'start') problems.push(`the retry went to objective ${m.objective} at ${m.checkpoint} (want 0 at start)`);
  if (fb.player.phase !== 'idle' && fb.player.phase !== 'recovery') problems.push(`the player's fighter is ${fb.player.phase} after the retry`);
  for (const id of THUGS) {
    const x = thugs[id];
    if (!x || x.offM > 0.5 || x.health < 100 || x.beaten) problems.push(`${id} after the retry: ${JSON.stringify(x)} (want at its place within 0.5 m, health 100, in the fight)`);
  }
  await S.shot('gp_fgt0_retry_back');
  // the player walks: control is back
  const p0 = (await D.foot('info')).pos;
  D.input('move_back', 1);
  await S.waitSim(1.0);
  D.input('move_back', 0);
  const p1 = (await D.foot('info')).pos;
  out.retry.walkedM = r2(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
  if (!(out.retry.walkedM > 1)) problems.push(`the player walked ${out.retry.walkedM} m in 1 s after the retry (control not back)`);
}
await D.mission('quit');
await D.wanted('reset');
await D.wanted('police', { on: true });
await D.combat('reset');
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
