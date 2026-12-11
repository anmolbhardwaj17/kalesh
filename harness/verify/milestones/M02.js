// M02 "Who wants the bag" (P2-1077, GAMEPLAY_TRACK.md GP-14), played start to finish with real inputs only (keys and
// the steer and throttle actions; never a position, flag or save write). milestones.json M02: the page starts at the
// CP auto stand on Janpath (spawn pin cp_auto_stand, givers on, 19:30) from a saved game with M01 passed (the harness
// save fixture m01: game/core/save.gd apply_fixture); data harness/data/fixtures/route_m02.json
// (tools/fixtures/gen_m02_routes.mjs). Beats, each logged and shot:
//  1 text     Chacha's phone text after M01 (giver.after), Y replies: M02 starts; the goal 'Get away from the men
//             following you' and the objective marker on the compass or the minimap within 5 s of sim (M02_text, M02_goal)
//  2 chase    the dark car behind the auto (a rear view, M02_chase), north up Janpath and round the CP outer circle to
//             the Barakhamba mouth, then the main road; the car loses the auto (M02_lost)
//  3 jeep     SI Meera Rana's police jeep joins from behind and follows (M02_jeep: a camera within 10 m of the jeep's
//             cab), then turns off and goes (M02_jeep_gone)
//  4 hideout  the stop in the quiet Hailey lane by Agrasen ki Baoli, the radio news of the dead man (M02_hideout)
//  5 bag      look in the bag: the diary, three pages torn out (M02_bag); F: out of the auto to hide the bag
//  6 pass     the pass card: time, best, the fare money and the hook (the dead man and the jeep) (M02_pass)
// The drive runs the sim at 2.5x (a time hook, as a player's own clock would; inputs still go once a frame) so the whole
// run fits budgetMs on a loaded machine.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
const ROUTE = 'main';
if (!R[ROUTE] || !Array.isArray(R[ROUTE].points)) return S.failed('needs harness/data/fixtures/route_m02.json (node tools/fixtures/gen_m02_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'cp_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not cp_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const card = () => (ms() && ms().card) || {};
const key = (k) => D.fly('key', { key: k });
const chaser = (id) => ((ms() && ms().chasers) || []).find((c) => c.actor === id) || null;
const problems = [];
const beats = [];
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
const FAST = 2.5;
const scale0 = D.clock().scale;
async function beat(n, name, data, shot) {
  const b = { n, name, t: +D.clock().t.toFixed(1), ...data };
  beats.push(b);
  S.log(`beat ${n}: ${name}`, b);
  if (shot) await still(() => S.shot(shot));
}
/** A shot with the sim held (timeScale 0: no ticks, frames still draw), so a driven auto never runs on unsteered. */
async function still(fn) {
  const sc = D.clock().scale;
  D.timeScale(0);
  await S.frames(2);
  try { return await fn(); } finally { D.timeScale(sc); }
}
async function untilFrames(pred, n, label) {
  for (let i = 0; i < n; i++) {
    if (pred()) return i;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames (card ${JSON.stringify(card())})`);
}
/** A camera at `pos` looking at `target` for one shot, at the sim's own pace, then back to the chase camera. */
async function camShot(name, pos, target) {
  await still(async () => {
    await D.setCamera({ pos, target });
    await S.frames(4);
    await S.shot(name);
    await D.setCamera(null);
    await S.frames(1);
  });
}
/** A rear view: ahead of the auto looking back past it at a chaser. */
async function rearShot(name, c, up = 3.5, ahead = 8) {
  const p = st().player;
  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
  await camShot(name, [p.pos[0] + fx * ahead, p.pos[1] + up, p.pos[2] + fz * ahead], [(p.pos[0] + c.pos[0]) / 2, p.pos[1] + 0.8, (p.pos[2] + c.pos[2]) / 2]);
}
/** The jeep's cab from its right side and a little ahead, `m` metres away, at eye height. */
async function cabShot(name, c, m = 6) {
  const h = (c.heading * Math.PI) / 180;
  const fx = Math.sin(h), fz = -Math.cos(h);
  const rx = Math.cos(h), rz = Math.sin(h);
  const cab = [c.pos[0] + fx * 0.3, c.pos[1] + 1.2, c.pos[2] + fz * 0.3];
  const pos = [cab[0] + rx * m * 0.8 + fx * m * 0.6, c.pos[1] + 1.7, cab[2] + rz * m * 0.8 + fz * m * 0.6];
  await camShot(name, pos, cab);
  return +Math.hypot(pos[0] - cab[0], pos[1] - cab[1], pos[2] - cab[2]).toFixed(2);
}
let trace = [];
const failCheck = () => {
  if (ms() && ms().state === 'failed') {
    const j = chaser('jeep');
    throw new Error(`the mission failed: ${ms().reason} (beats ${beats.length}, player ${JSON.stringify(st().player.pos)} at ${st().player.speed}, jeep ${JSON.stringify(j && { state: j.state, distM: j.distM, pinS: j.pinS, pos: j.pos, speed: j.speed })}, trace ${JSON.stringify(trace.slice(-8))})`);
  }
};

// ---- 1. the phone text after the saved M01, Y replies
const pr0 = st().progress || {};
const saved = { m01: pr0.missions && pr0.missions.M01, flags: pr0.flagsSet, money: pr0.leads && pr0.leads.driver && pr0.leads.driver.money, load: pr0.lastLoad, save: pr0.lastSave };
if (!(saved.m01 && saved.m01.passes >= 1)) return S.failed(`no saved M01 pass in the save: ${JSON.stringify(saved)}`);
if (!(saved.flags || []).includes('m01_bag')) problems.push(`the save has no bag flag m01_bag: ${JSON.stringify(saved.flags)}`);
let g = null;
for (let k = 0; k < 2400; k++) {
  g = await D.hud('givers');
  if (g.card.visible && g.model.showing && String(g.model.showing.id).startsWith('giv_m02_text')) break;
  await S.frames(1);
}
if (!(g.card.visible && String(g.model.showing.id).startsWith('giv_m02_text'))) return S.failed(`no M02 phone text after the saved M01 (${JSON.stringify(g).slice(0, 500)})`);
const offer = g.offers.filter((o) => o.kind === 'phone').map((o) => o.id);
await S.waitSim(1.0);
await beat(1, 'the phone text', { saved, text: g.model.showing.id, offers: offer, reply: g.card.reply }, 'M02_text');
await S.press('phone_reply', 1, 0.1);
await S.until(() => ms() && ms().id === 'M02' && ms().state === 'running', { sim: 3, label: 'Y starts M02' });
const tStart = evs('mission:start').find((e) => e.data.id === 'M02').t;
await S.until(() => ms().goal, { sim: 5, label: 'the goal line within 5 s' });
const goalAtS = +(D.clock().t - tStart).toFixed(2);
const onScreen = (x) => (x.elements.compass.visible && (x.elements.compass.value.markers || []).some((m) => m.kind === 'objective'))
  || (x.elements.minimap.visible && !!x.elements.minimap.value.target);
let h = await D.hud('info');
while (!onScreen(h) && D.clock().t < tStart + 5) { await S.frames(1); h = await D.hud('info'); }
const goal = { goal: ms().goal, goalAtS, markerAtS: +(D.clock().t - tStart).toFixed(2), onScreen: onScreen(h), via: (await D.hud('givers')).lastStart };
if (goal.goal !== 'goal_m02_escape') problems.push(`the first goal is ${goal.goal}`);
if (!goal.onScreen) problems.push(`no objective marker on the compass or the minimap within 5 s of the start (${JSON.stringify(h.elements.compass.value).slice(0, 300)})`);
await S.until(() => chaser('dark_car') && chaser('dark_car').pos, { sim: 5, label: 'the dark car is spawned' });
await beat(1.5, 'the goal', { ...goal, darkCar: { distM: chaser('dark_car').distM, pos: chaser('dark_car').pos }, hints: ms().routeHints }, 'M02_goal');

// ---- 2 to 4. the chase, the jeep, the hide-out: one drive along the main line.
D.timeScale(FAST);
const line = R[ROUTE].points;
let shotChase = false, shotLost = false, shotJeep = false, shotGone = false;
let jeepCabM = null;
let jeepClose = null;
trace = [];
let traceAt = 0;
const onFrame = async (f) => {
  collect();
  const s = f.s;
  if (s > traceAt || (ms().objective >= 1 && (D.clock().t * 2) % 1 < 0.05)) { traceAt = s + 10; trace.push([Math.round(s), Math.round(f.speed * 3.6), ms().objective, (chaser('dark_car') || {}).state, (chaser('dark_car') || {}).distM, (chaser('jeep') || {}).state, (chaser('jeep') || {}).distM]); }
  failCheck();
  const dc = chaser('dark_car');
  if (!shotChase && dc && dc.los && dc.distM < 45 && s > 30) { shotChase = true; await rearShot('M02_chase', dc); await beat(2, 'the dark car behind', { distM: dc.distM, s: Math.round(s) }); }
  if (!shotLost && dc && dc.state === 'lost') { shotLost = true; await beat(2.5, 'the dark car lost the auto', { s: Math.round(s), distM: dc.distM, objective: ms().objective }, 'M02_lost'); }
  const jp = chaser('jeep');
  if (jp && jp.pos && jp.distM != null && (jeepClose === null || jp.distM < jeepClose)) jeepClose = jp.distM;
  if (!shotJeep && jp && jp.pos && jp.state === 'cameo' && jp.distM < 26) {
    shotJeep = true;
    jeepCabM = await cabShot('M02_jeep', jp);
    await beat(3, 'the police jeep follows', { distM: jp.distM, cabCameraM: jeepCabM, s: Math.round(s), lines: evs('dialogue:line').filter((e) => /m02_1[0-3]0/.test(e.data.id)).map((e) => e.data.id) });
  }
  if (shotJeep && !shotGone && jp && ['leave', 'off', 'lost'].includes(jp.state)) { shotGone = true; await rearShot('M02_jeep_gone', jp, 5, 6); await beat(3.5, 'the jeep turns off or is lost', { state: jp.state, turnPiece: jp.turnPiece, distM: jp.distM }); }
};
// one drive; the pace is the driver's: full pace in the chase, easing off once the dark car is lost (he thinks he is
// clear) until the jeep is on him, then full pace again (S.drive speedAt: the throttle follows it)
let easeFrom = null;
const speedAt = () => {
  const dc = chaser('dark_car');
  if (dc && dc.state === 'lost' && easeFrom === null) easeFrom = D.clock().t;
  const easing = easeFrom !== null && !shotJeep && D.clock().t - easeFrom < 45;
  return (easing ? 24 : 46) / 3.6;
};
let res = null;
try {
  res = await S.drive(line, { kmh: 46, minKmh: 12, bendLookM: 6, maxOffM: 9, stuckS: 12, sim: 600, label: 'the chase to the hide-out', speedAt, onFrame });
} catch (e) {
  S.log('M02 drive', { trace: trace.slice(-40), why: String(e.message || e) });
  await S.shot('M02_stuck');
  return S.failed(String(e.message || e), { beats: beats.map((b) => b.name), trace: trace.slice(-12) });
}
S.log('M02 drive', { trace, res: res && { s: Math.round(res.s), simS: +res.simS.toFixed(1), maxOffM: +res.maxOffM.toFixed(2) } });
try {
  await S.until(() => ms().objective >= 3 || ms().state === 'failed', { sim: 40, label: 'the hide-out stop (the jeep gone, the auto standing in the lane)' });
} catch (e) {
  const brief = (c) => c && { state: c.state, distM: c.distM, los: c.los, pos: c.pos, speed: c.speed, t: c.t, routes: c.routes, routeFails: c.routeFails, turnPiece: c.turnPiece, through: c.through, stops: c.stops, error: c.error, pinS: c.pinS };
  return S.failed(String(e.message || e).slice(0, 200), { objective: ms().objective, goal: ms().goal, trace, dark: brief(chaser('dark_car')), jeep: brief(chaser('jeep')), jeepClose, chaserEvents: evs('chaser:cameo_end').concat(evs('chaser:turn_off'), evs('chaser:off'), evs('chaser:lost')).map((e) => [e.type, e.data.actor, +e.t.toFixed(1)]) });
}
failCheck();
D.timeScale(scale0);
if (!shotLost) problems.push('the dark car never lost the auto on the drive');
if (!shotJeep) problems.push(`no jeep shot (closest ${jeepClose} m)`);
if (!(jeepCabM !== null && jeepCabM <= 10)) problems.push(`the jeep cab shot from ${jeepCabM} m (want 10 or nearer)`);
const news = evs('dialogue:line').filter((e) => ['m02_070', 'm02_080'].includes(e.data.id)).map((e) => e.data.id);
await S.waitSim(1.0);
await beat(4, 'the hide-out by Agrasen ki Baoli', { goal: ms().goal, objective: ms().objective, pos: st().player.pos, newsLines: news }, 'M02_hideout');

// ---- 5. look in the bag, then hide it (F: out of the auto with it)
await S.until(() => ms().objective === 3 && ms().goal === 'goal_m02_look', { sim: 3, label: 'Look in the bag' });
await S.waitSim(6);
await beat(5, 'the diary, three pages missing', { goal: ms().goal, lines: evs('dialogue:line').filter((e) => /m02_1[6-8]0/.test(e.data.id)).map((e) => e.data.id) }, 'M02_bag');
await S.until(() => ms().objective === 4 && ms().goal === 'goal_m02_hide', { sim: 20, label: 'Hide the bag' });
await S.press('enter_exit', 1, 0.1);
await untilFrames(() => card().kind === 'pass' && D.clock().paused, 2400, 'the pass card holds');
await untilFrames(() => card().phase === 'hook', 1200, 'the pass card shows its stats and the hook');
const L = card().lines.join(' | ');
const pass = { lines: card().lines, title: card().title, done: ms().done, medal: ms().medal, elapsedS: ms().elapsedS, flags: ms().flags };
if (!/^Time\s+\d+:\d\d\.\d/.test(card().lines[0] || '')) problems.push(`no time line on the pass card: ${L}`);
if (!/Best\s+\d+:\d\d\.\d/.test(L)) problems.push(`no best on the pass card: ${L}`);
if (!/Rs 200/.test(L)) problems.push(`no fare Rs 200 on the pass card: ${L}`);
if (!/dead/i.test(L) && !/jeep/i.test(L)) problems.push(`no hook (the dead man, the jeep) on the pass card: ${L}`);
await beat(6, 'the pass card', pass, 'M02_pass');
await key('Enter');
await untilFrames(() => !card().visible && !D.clock().paused, 60, 'Enter closes the pass card');
const pr = st().progress || {};
const after = { m02: pr.missions && pr.missions.M02, money: pr.leads && pr.leads.driver && pr.leads.driver.money, flags: pr.flagsSet };
if (!(after.m02 && after.m02.passes >= 1)) problems.push(`no M02 pass in the save: ${JSON.stringify(after)}`);
const fails = evs('mission:fail');
if (fails.length) problems.push(`the mission failed on the way: ${JSON.stringify(fails.map((e) => e.data.reason))}`);
const lines = evs('dialogue:line').filter((e) => String(e.data.id).startsWith('m02_')).map((e) => e.data.id);
const summary = { beats: beats.map((b) => `${b.n} ${b.name} @${b.t}`), simS: +D.clock().t.toFixed(1), fails: fails.length, lines: lines.length, after, jeepCabM, hour: st().time };
S.log('M02', summary);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
