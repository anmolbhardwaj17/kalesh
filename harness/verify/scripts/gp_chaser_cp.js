// P2-1075 (GAMEPLAY_TRACK.md GP-12): the chaser at Connaught Place, real inputs only. From the CP auto stand (spawn pin
// cp_auto_stand, Janpath northbound) the test mission CHS0 (game/data/missions/CHS0.json) starts through
// mission('start') as a player takes one; its dark car (game/missions/actors/chaser.gd, a hunt chaser) starts about
// 120 m south on Janpath and hunts the auto on lane router routes. Part 1: the player stays parked: caught (within 10 m
// for 8 s) within 30 s of sim (shot gp_chaser_close: the car held behind the auto), mission:fail fail_chs_caught ('They got you'), shot gp_chaser_caught. The fail card's R
// restarts the mission (the game's own retry). Part 2: an escape of about 600 m north up Janpath and west into the
// lanes behind the CP blocks (a gps('plan') auto route, driven by S.drive with the InputMap actions): the car loses
// the auto (chaser:lost) within 60 s of sim and the mission passes; shots gp_chaser_escape and gp_chaser_lost. Both
// parts check the chaser's route log: 0 pieces its mode (car) may not use, 0 stands over 5 s away from the player.
// No position, flag or save writes. P2-1149 (R-128): the escape's margin to the 60 s line is printed (marginS) and must be
// 5 s or more.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'cp_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not cp_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const ch = () => (ms() && ms().chasers && ms().chasers[0]) || null;
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = { start: st().player.pos, heading: st().player.heading };
const evFrom = (i) => D.events().slice(i).filter((e) => String(e.type).startsWith('chaser:') || String(e.type).startsWith('mission:'));
const brief = (c) => c && { state: c.state, distM: c.distM, los: c.los, speed: c.speed, closeS: c.closeS, lostS: c.lostS, small: c.small, routes: c.routes, routeFails: c.routeFails, routeMs: c.routeMs, routeMsMax: c.routeMsMax, pieces: c.pieces, badPieces: c.badPieces, stops: c.stops.length, maxStopS: c.maxStopS, unsticks: c.unsticks, pos: c.pos };
let lastC = null;
function routeLog(label, c = ch() || lastC) {
  if (!c) { problems.push(`${label}: no chaser`); return null; }
  const r = { pieces: c.pieces, badPieces: c.badPieces, bad: c.bad, stops: c.stops, maxStopS: c.maxStopS, unsticks: c.unsticks, routes: c.routes, routeFails: c.routeFails, routeMsMax: c.routeMsMax };
  if (c.badPieces !== 0) problems.push(`${label}: the route log has ${c.badPieces} pieces the car may not use (${c.bad})`);
  if (c.stops.length !== 0 || c.maxStopS > 5) problems.push(`${label}: ${c.stops.length} stands over 5 s away from the player (max ${c.maxStopS} s: ${JSON.stringify(c.stops)})`);
  if (c.error) problems.push(`${label}: chaser error ${c.error}`);
  return r;
}
// a camera ahead of the auto looking back past it at the chaser (the rear view), then back to the chase camera
async function rearShot(name, up = 4, ahead = 9) {
  const p = st().player;
  const c = ch();
  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
  const tgt = c && c.pos ? [(p.pos[0] + c.pos[0]) / 2, p.pos[1] + 0.8, (p.pos[2] + c.pos[2]) / 2] : [p.pos[0] - fx * 12, p.pos[1], p.pos[2] - fz * 12];
  await D.setCamera({ pos: [p.pos[0] + fx * ahead, p.pos[1] + up, p.pos[2] + fz * ahead], target: tgt });
  await S.frames(3);
  await S.shot(name);
  await D.setCamera(null);
  await S.frames(2);
}

// ---- part 1: parked, caught
let ev0 = D.events().length;
const r = await D.mission('start', 'CHS0');
if (!r || r.id !== 'CHS0') return S.failed(`mission('start', 'CHS0') gave ${JSON.stringify(r)}`);
const t0 = D.clock().t;
await S.until(() => ch() && ch().pos, { sim: 5, label: 'the dark car is spawned' });
out.spawn = brief(ch());
const samples = [];
let lastS = -1;
// the hold behind the parked auto, before the catch: a rear view of both
await S.until(() => ch() && ch().closeS > 3, { sim: 28, label: 'the dark car holds behind the auto' });
await rearShot('gp_chaser_close', 3.2, 7);
await S.until(() => {
  const c = ch();
  const t = D.clock().t - t0;
  if (c && t - lastS >= 2) { lastS = t; samples.push([+t.toFixed(1), c.state, c.distM, c.speed, c.los]); }
  return (c && c.state === 'caught') || (ms() && ms().state === 'failed');
}, { sim: 32, label: 'the parked auto is caught' });
out.caughtAfterS = +(D.clock().t - t0).toFixed(2);
out.huntSamples = samples;
out.caught = brief(ch());
out.part1Log = routeLog('parked');
const ev1 = evFrom(ev0);
out.part1Events = ev1.map((e) => `${e.type}${e.data && e.data.distM != null ? '@' + e.data.distM : ''}${e.data && e.data.reason ? ':' + e.data.reason : ''}`);
if (!(out.caughtAfterS <= 30)) problems.push(`caught after ${out.caughtAfterS} s (want within 30)`);
if (!ev1.some((e) => e.type === 'chaser:close')) problems.push('no chaser:close before the catch');
if (!ev1.some((e) => e.type === 'chaser:caught')) problems.push('no chaser:caught');
await S.until(() => ms().state === 'failed' && ms().reason === 'fail_chs_caught', { sim: 3, label: "the mission fails with 'They got you'" });
await S.until(() => ms().card && ms().card.visible && ms().card.kind === 'fail', { sim: 3, label: 'the fail card shows' });
out.failCard = { title: ms().card.title, sub: ms().card.sub };
await S.frames(30);
await S.shot('gp_chaser_caught');
// R: restart the mission (the fail card's choice)
await key('R');
await S.until(() => ms().state === 'running' && ch() && ch().state === 'hunt' && !(ms().card && ms().card.visible && ms().card.kind === 'fail'), { sim: 5, wallMs: 60000, label: 'R restarts the mission' });
await S.waitSim(0.5);
out.restart = { player: st().player.pos, chaser: brief(ch()) };

// ---- part 2: the escape into the lanes behind the CP blocks
ev0 = D.events().length;
const p1 = st().player;
const to = [out.start[0] - 450, out.start[2] - 300];
const plan = await D.gps('plan', { from: p1.pos, to, mode: 'auto', heading: p1.heading });
out.escapePlan = { ok: plan.ok, lengthM: plan.lengthM, pieces: plan.pieces && plan.pieces.length, classes: [...new Set(plan.classes || [])], end: plan.end };
if (!plan.ok || !(plan.lengthM > 550)) return S.failed(`no escape route of about 600 m (${JSON.stringify(out.escapePlan)})`, out);
const t1 = D.clock().t;
let lostAt = null;
let caughtAt = null;
let shotEscape = false;
let escM = null;
const esc = [];
let lastE = -1;
try {
  out.drive = await S.drive(plan.points, {
    kmh: 52, minKmh: 16, bendLookM: 8, maxOffM: 9, stuckS: 10, label: 'the escape', stop: true,
    onFrame: async (i) => {
      const c = ch();
      const t = D.clock().t - t1;
      if (!c) return;
      lastC = c;
      if (c && t - lastE >= 2) { lastE = t; esc.push([+t.toFixed(1), Math.round(i.s), c.state, c.distM, c.speed, c.los, c.small]); }
      if (c && c.state === 'lost' && lostAt === null) { lostAt = t; escM = i.s; throw new Error('LOST'); }
      if (c && c.state === 'caught' && caughtAt === null) caughtAt = t;
      if (!shotEscape && t > 8 && c && c.los && c.distM < 130) { shotEscape = true; await rearShot('gp_chaser_escape', 5, 10); }
    },
  });
} catch (e) {
  if (String(e && e.message) !== 'LOST') problems.push(String(e && e.message ? e.message : e));
}
out.escapeSamples = esc;
if (lostAt === null && caughtAt === null && ms().state === 'running') {
  try {
    await S.until(() => { const c = ch(); if (c) lastC = c; return !c || c.state === 'lost' || c.state === 'caught'; }, { sim: Math.max(1, 60 - (D.clock().t - t1)), label: 'the car loses the auto' });
  } catch (e) { /* judged below */ }
  if (lastC && lastC.state === 'lost' || ms().done) lostAt = D.clock().t - t1;
}
out.lostAfterS = lostAt === null ? null : +lostAt.toFixed(2);
out.escaped = brief(ch() || lastC);
out.escapeM = escM !== null ? Math.round(escM) : (out.drive ? Math.round(out.drive.s) : null);
const ev2 = evFrom(ev0);
out.part2Events = ev2.map((e) => `${e.type}${e.data && e.data.distM != null ? '@' + e.data.distM : ''}`);
if (caughtAt !== null) problems.push(`the escape was caught at ${caughtAt.toFixed(1)} s`);
if (!(out.lostAfterS !== null && out.lostAfterS <= 60)) problems.push(`the car did not lose the auto within 60 s (${out.lostAfterS})`);
// P2-1149 (R-128): the margin to the 60 s line, printed; the CHS0 cap (top_kmh) is tuned so it is at least 5 s
out.marginS = out.lostAfterS === null ? null : +(60 - out.lostAfterS).toFixed(2);
out.capKmh = (ms().chasers && ms().chasers[0] && ms().chasers[0].topKmh) || null;
if (out.marginS !== null && out.marginS < 5) problems.push(`the car lost the auto with only ${out.marginS} s of margin to 60 s (want 5 or more)`);
if (!ev2.some((e) => e.type === 'chaser:lost')) problems.push('no chaser:lost');
out.part2Log = routeLog('escape');
await S.frames(2);
await S.shot('gp_chaser_lost');
try { await S.until(() => ms().done, { sim: 4, label: 'the mission passes' }); } catch (e) { problems.push(String(e.message || e)); }
out.done = { state: ms().state, elapsedS: ms().elapsedS, nodes: ms().nodes };
S.log('chaser', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ caughtAfterS: out.caughtAfterS, lostAfterS: out.lostAfterS, marginS: out.marginS, capKmh: out.capKmh, escapeM: out.escapeM, part1Log: out.part1Log, part2Log: out.part2Log, failCard: out.failCard });
