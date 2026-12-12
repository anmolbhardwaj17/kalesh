// P2-1168 (gameplay lane, M03 and M04 block): the foot police at wanted level 1 (game/police/foot_police.gd).
// Chandni Chowk east (PD-02), the north walking lane (footpath pd02:walk_n) 30 m in from its west end, outside every
// no-combat zone. Real inputs only: the player raises the level with a pistol shot (input('attack') with the pistol
// staged by combat('player', {weapon})), walks and runs with move_*, sprint. Nobody is staged: the officers come from
// the nearest post on their own. wanted('info') and wanted('police') read; combat('watch') counts bodies inside the world.
// params.part:
//   foot     both officers start 120 m along the footpaths (over 60 m away or out of sight) and reach the player, who
//            stands still, in under 60 s; 0 ticks with an officer inside geometry (combat('watch').inside) or on a live
//            lane outside a crossing (wanted('police').watch.lane); 0 officer pistol shots. Shots wanted_chase_10m_<tag>
//            (the first officer about 10 m off, running in) and wanted_chase_reach_<tag> (at the player).
//   busted   a: the player walks up to the first officer as he comes in and stops beside him: busted after 3.0 s held,
//            within one tick (wanted('info').bust: bustedHeldS, bustedTicks 180 at 60 Hz; the event wanted:busted);
//            b: again from a new level, the player moves off (move_back, sprint) when the count reads 2.5 s: the count
//            ends 2.5 to 2.7 s (the body passes 0.5 m/s a few ticks after the key) with no bust. Officers fire 0 pistol shots at level 1 (shotsByLevel). Shot wanted_busted_<tag>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PART = P.part || 'foot';
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = { part: PART };
const now = () => D.clock().t;
const hour = D.state().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
const TICK = 1 / 60;
out.time = { hour, tag };

const spot = await D.combat('where', { path: 'pd02:walk_n', s: 30 });
out.spot = spot;
if (spot.zone) problems.push(`the spot stands in the no-combat zone ${spot.zone}`);
const hDeg = (spot.heading * 180) / Math.PI;
const W = () => D.wanted('info');
const FP = () => D.wanted('police');
const r2 = (v) => Number(Number(v).toFixed(2));

async function press(action, s = 0.1) {
  D.input(action, true);
  await S.waitSim(s);
  D.input(action, false);
  await S.waitSim(0.1);
}
async function stage() {
  await D.combat('reset');
  await D.combat('player', { weapon: 'fists' });
  await D.foot('stage', { x: spot.x, z: spot.z, h: hDeg });
  await S.waitSim(0.6);
  await D.wanted('reset');
  await D.wanted('police', { on: true });
  await D.combat('watch', { on: true, reset: true });
  await S.waitSim(0.1);
}
// level 1 from a shot in the air (no police near), then the fists back in hand
async function raise() {
  await D.combat('player', { weapon: 'pistol' });
  await S.waitSim(0.3);
  await press('attack');
  await S.waitSim(0.2);
  const w = await W();
  if (w.level !== 1) problems.push(`the shot gave level ${w.level} (want 1)`);
  await D.combat('player', { weapon: 'fists' });
  return w;
}
function nearest(fp, me) {
  let best = null;
  for (const [id, o] of Object.entries(fp.officers)) {
    if (!o.pos) continue;
    const d = Math.hypot(o.pos[0] - me[0], o.pos[1] - me[2]);
    if (!best || d < best.d) best = { id, d, o };
  }
  return best;
}
async function me() {
  return (await D.foot('info')).pos;
}

// ---- foot: they come along the footpaths and reach the player ------------------------------------------------------
async function foot() {
  await stage();
  const t0 = now();
  await raise();
  let fp = await FP();
  const shots = { m10: false, reach: false };
  const track = { samples: 0, minD: Infinity, modes: {} };
  for (;;) {
    await S.waitSim(1 / 15);
    fp = await FP();
    const p = await me();
    const n = nearest(fp, p);
    track.samples++;
    for (const o of Object.values(fp.officers)) track.modes[o.mode] = (track.modes[o.mode] || 0) + 1;
    if (n) track.minD = Math.min(track.minD, n.d);
    if (n && !shots.m10 && n.d <= 10.5) {
      shots.m10 = { d: r2(n.d), mode: n.o.mode, brain: n.o.brain, t: r2(now() - t0) };
      await S.shot(`wanted_chase_10m_${tag}`);
    }
    const reached = Object.values(fp.officers).filter((o) => o.reachedT >= 0);
    if (!shots.reach && n && n.d <= 2.2) {
      shots.reach = { d: r2(n.d), t: r2(now() - t0) };
      await S.shot(`wanted_chase_reach_${tag}`);
    }
    if (fp.dispatches.length >= 2 && reached.length >= 2) break;
    if (now() - t0 > 70) { problems.push(`not both officers at the player after 70 s (${JSON.stringify(fp.officers).slice(0, 500)}; why ${fp.why}; tried ${JSON.stringify(fp.tried).slice(0, 900)}; nodes ${fp.graphNodes})`); break; }
  }
  const w = await W();
  out.foot = { dispatches: fp.dispatches, officers: fp.officers, whistles: fp.whistles, barks: fp.barks, watch: fp.watch,
    poolWatch: { ticks: fp.poolWatch.ticks, inside: fp.poolWatch.inside, under: fp.poolWatch.under, worst: fp.poolWatch.worst },
    shotsByLevel: fp.shotsByLevel, shots, track, level: w.level, state: w.state, tickUs: w.tickUs, footUs: fp.tickUs };
  S.log('foot', out.foot);
  if (fp.dispatches.length !== 2) problems.push(`${fp.dispatches.length} officers sent at level 1 (want 2)`);
  for (const d of fp.dispatches) {
    if (!(d.routeM >= 119.5)) problems.push(`officer ${d.id} started ${d.routeM} m along the footpaths (want 120)`);
    if (!(d.awayM > 60 || !d.seenAtSpawn)) problems.push(`officer ${d.id} started ${d.awayM} m away in sight (want over 60 m or out of sight)`);
  }
  for (const [id, o] of Object.entries(fp.officers)) {
    if (!(o.reachedT >= 0 && o.reachedT < 60)) problems.push(`officer ${id} reached the player after ${o.reachedT} s (want under 60)`);
    if (o.weapon !== 'lathi') problems.push(`officer ${id} holds ${o.weapon} at level 1 (want the lathi)`);
  }
  if (fp.watch.lane !== 0) problems.push(`${fp.watch.lane} ticks with an officer on a live lane outside a crossing (want 0): ${JSON.stringify(fp.watch.worst).slice(0, 300)}`);
  if (fp.poolWatch.inside !== 0) problems.push(`${fp.poolWatch.inside} ticks with a fighter inside geometry (want 0): ${JSON.stringify(fp.poolWatch.worst).slice(0, 300)}`);
  if (!(fp.watch.ticks > 0 && fp.poolWatch.ticks > 0)) problems.push('the watches counted no ticks');
  if ((fp.shotsByLevel[1] || 0) !== 0) problems.push(`officers fired ${fp.shotsByLevel[1]} pistol shots at level 1`);
  if (!shots.m10 || !shots.reach) problems.push(`shots: ${JSON.stringify(shots)} (want the 10 m and the reach shot)`);
  if (!(fp.whistles >= 1 && fp.barks.some((b) => b.kind === 'seen'))) problems.push(`no whistle or seen bark: ${fp.whistles} whistles, barks ${JSON.stringify(fp.barks)}`);
}

// ---- busted -------------------------------------------------------------------------------------------------------
// The officers come in; the player steps up to the first one (move_forward) and stops within reach.
async function meet(label) {
  const t0 = now();
  for (;;) {
    await S.waitSim(1 / 30);
    const fp = await FP();
    const n = nearest(fp, await me());
    if (n && n.d <= 9) return n;
    if (now() - t0 > 70) throw new Error(`${label}: no officer within 9 m after 70 s (why ${fp.why}, ${JSON.stringify(fp.officers).slice(0, 300)})`);
  }
}
async function stepUp(label) {
  await meet(label);
  D.input('move_forward', 1);
  const t0 = now();
  for (;;) {
    await S.waitSim(1 / 60);
    const n = nearest(await FP(), await me());
    if (n && n.d <= 1.9) break;
    if (now() - t0 > 6) { problems.push(`${label}: never within 1.9 m of an officer walking up`); break; }
  }
  D.input('move_forward', 0);
}
async function busted() {
  // a: stopped beside an officer
  await stage();
  await raise();
  await stepUp('busted a');
  const tStop = now();
  let w;
  let firstHold = null;
  for (;;) {
    await S.waitSim(TICK);
    w = await W();
    if (firstHold === null && w.holdS > 0) firstHold = { t: r2(now() - tStop), startT: w.bust.startT };
    if (w.outcome && w.outcome.kind) break;
    if (now() - tStop > 12) { problems.push(`busted a: no bust 12 s after stopping beside the officer (${JSON.stringify(w.bust)}, hold ${w.holdS})`); break; }
  }
  // the event as the game sent it on GameEvents (the runtime's count; the page's event buffer may have scrolled past it)
  const ev = D.events().filter((e) => e.type === 'wanted:busted');
  const a = { bust: w.bust, outcome: w.outcome && w.outcome.kind, firstHold, events: w.bust.events || 0, pageEvents: ev.length, fp: await FP() };
  out.bustedA = { bust: a.bust, outcome: a.outcome, firstHold, events: a.events, pageEvents: a.pageEvents, barks: a.fp.barks, officers: a.fp.officers };
  S.log('busted a', out.bustedA);
  if (a.outcome !== 'busted') problems.push(`busted a: outcome ${a.outcome} (want busted)`);
  if (!(Math.abs(a.bust.bustedHeldS - 3.0) <= TICK + 1e-6 && Math.abs(a.bust.bustedTicks - 180) <= 1)) problems.push(`busted a: busted after ${a.bust.bustedHeldS} s held, ${a.bust.bustedTicks} ticks (want 3.0 s within one tick, 180 ticks)`);
  if (!(Math.abs(a.bust.bustedT - a.bust.startT - 3.0) <= 2 * TICK)) problems.push(`busted a: ${r2(a.bust.bustedT - a.bust.startT)} s from the count's start to the bust (want 3.0)`);
  if (!a.fp.barks.some((b) => b.kind === 'busted')) problems.push('busted a: no busted bark');
  if (a.events < 1) problems.push('busted a: no wanted:busted event');
  await S.shot(`wanted_busted_${tag}`);

  // b: moving off at 2.5 s escapes it
  await stage();
  await raise();
  await stepUp('busted b');
  const tb = now();
  for (;;) {
    await S.waitSim(TICK);
    w = await W();
    if (w.holdS >= 2.5) break;
    if (w.outcome && w.outcome.kind) { problems.push('busted b: busted before 2.5 s'); break; }
    if (now() - tb > 12) { problems.push(`busted b: the count never read 2.5 s (${w.holdS})`); break; }
  }
  const at = { holdS: w.holdS, t: r2(now() - tb) };
  D.input('sprint', true);
  D.input('move_back', 1);
  let after = null;
  const tm = now();
  for (;;) {
    await S.waitSim(TICK);
    w = await W();
    if (w.outcome && w.outcome.kind) { after = { busted: true, t: r2(now() - tm) }; break; }
    if (now() - tm > 2.0) { after = { busted: false, holdS: w.holdS, last: w.bust.last }; break; }
  }
  D.input('move_back', 0);
  D.input('sprint', false);
  const fp = await FP();
  out.bustedB = { at, after, shotsByLevel: fp.shotsByLevel };
  S.log('busted b', out.bustedB);
  if (after.busted) problems.push(`busted b: busted ${after.t} s after moving off at ${at.holdS} s held (want no bust)`);
  // the body needs a few ticks to pass busted.stoppedMS (0.5 m/s) from a stand: the count ends 2.5 to 2.7 s
  else if (!(after.last && after.last.heldS >= 2.5 && after.last.heldS <= 2.7)) problems.push(`busted b: the count ended at ${JSON.stringify(after.last)} (want 2.5 to 2.7 s, no bust)`);
  if ((fp.shotsByLevel[1] || 0) !== 0) problems.push(`officers fired ${fp.shotsByLevel[1]} pistol shots at level 1 (want 0)`);
  await D.wanted('reset');
  await D.combat('reset');
}

try {
  if (PART === 'foot') await foot();
  else if (PART === 'busted') await busted();
  else problems.push(`unknown part ${PART}`);
} catch (e) {
  problems.push(String(e && e.message ? e.message : e));
}
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
