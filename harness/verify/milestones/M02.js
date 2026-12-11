// M02 "Who wants the bag" (P2-1077, GAMEPLAY_TRACK.md GP-14), played start to finish with real inputs only (keys and
// the steer and throttle actions; never a position, flag or save write). milestones.json M02: the page starts at the
// CP auto stand on Janpath (spawn pin cp_auto_stand, givers on, 19:30) from a saved game with M01 passed (the harness
// save fixture m01: game/core/save.gd apply_fixture); data harness/data/fixtures/route_m02.json
// (tools/fixtures/gen_m02_routes.mjs). Beats, each logged and shot:
//  1 text     Chacha's phone text after M01 (giver.after), Y replies: M02 starts; the goal 'Get away from the men
//             following you' and the objective marker on the compass or the minimap within 5 s of sim (M02_text, M02_goal)
//  2 chase    the dark car behind the auto (a rear view, M02_chase), north up Janpath and round the CP outer circle to
//             the Barakhamba mouth, then the main road; the car loses the auto (M02_lost)
//  3 jeep     SI Meera Rana's police jeep joins from a side road ahead (P2-1152: held up a side arm of a junction
//             ahead, out of sight, released as the auto nears; state().mission.chasers entry names the arm), noses out to
//             its stop line and meets the auto there (the driver slows to a crawl for the police: auto and jeep within
//             15 m at low speed for about 2 s, the chase camera's view M02_jeep_meet), Meera at the wheel seen through the
//             windscreen (M02_jeep: a camera 12 m or nearer over the bonnet, looking down at the driver; M02_jeep_side the
//             front three-quarter on her side; M02_jeep_car the whole jeep with its police marks), then
//             it follows, turns off and goes (M02_jeep_gone); two men sit in the dark car (riders)
//  4 hideout  the stop in the quiet Hailey lane by Agrasen ki Baoli, the radio news of the dead man (M02_hideout)
//  5 bag      look in the bag: the diary, three pages torn out (M02_bag); F: out of the auto to hide the bag
//  6 pass     the pass card: time, best, the fare money and the hook (the dead man and the jeep) (M02_pass)
// P2-1149: M02_goal at the chase camera with the marker's pin and the nearest two chevrons on screen and not behind the
// auto (the every frame scan of a ride is the lockstep scenario gp_mission_frame; reads inside this 2.5x drive cost it
// its line); the M02_chase rear shot with the dark car in sight within 45 m is required (R-201: it starts
// 50 m behind now).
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
  await still(() => camRaw(name, pos, target));
}
/** camShot inside a still() already running (two still() calls back to back read the held scale 0 as the pace). */
async function camRaw(name, pos, target) {
  await D.setCamera({ pos, target });
  await S.frames(4);
  await S.shot(name);
  await D.setCamera(null);
  await S.frames(1);
}
/** A rear view: ahead of the auto looking back past it at a chaser. */
async function rearShot(name, c, up = 3.5, ahead = 8) {
  const p = st().player;
  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
  await camShot(name, [p.pos[0] + fx * ahead, p.pos[1] + up, p.pos[2] + fz * ahead], [(p.pos[0] + c.pos[0]) / 2, p.pos[1] + 0.8, (p.pos[2] + c.pos[2]) / 2]);
}
/** P2-1152: the driver at the wheel through the windscreen: the camera `ahead` m ahead of the driver's head, `side` m
 * to her side (right hand drive) and `up` m over it, looking down at her head, shoulders and hands on the wheel, so the
 * jeep's headlamps stay under the frame, not in it (attempt 2: the reader saw them blown out). The head comes from the
 * seated lead's dress (police_marks.gd, the Lean frame), else an estimate. Raised over the auto when it stands
 * between. Answers the camera's distance to the driver's head. Call it inside still(). */
function jeepHead(c) {
  const h = (c.heading * Math.PI) / 180;
  const f = [Math.sin(h), -Math.cos(h)], r = [Math.cos(h), Math.sin(h)];
  const d = ((c.riders || [])[0] || {}).dress;
  const l = d && Array.isArray(d.head) ? d.head : [0.37, 1.05, 0.05];
  return { f, r, head: [c.pos[0] + r[0] * l[0] - f[0] * l[2], c.pos[1] + l[1], c.pos[2] + r[1] * l[0] - f[1] * l[2]] };
}
async function windscreenShot(name, c, ahead = 2.8, side = 0.3, up = 0.9) {
  const { f, r, head } = jeepHead(c);
  const pos = [head[0] + f[0] * ahead + r[0] * side, head[1] + up, head[2] + f[1] * ahead + r[1] * side];
  const ap = st().player.pos;
  if (Math.hypot(ap[0] - pos[0], ap[2] - pos[2]) < 3) pos[1] += 2.0;
  const target = [head[0] + f[0] * 0.15, head[1] - 0.16, head[2] + f[1] * 0.15];
  await camRaw(name, pos, target);
  return +Math.hypot(pos[0] - head[0], pos[1] - head[1], pos[2] - head[2]).toFixed(2);
}
// P2-1149: the framing read (game/debug/mission_frame.gd)
const fscan = { samples: 0, chevBehindPlayer: 0, markerBehindPlayer: 0, bothOnScreen: 0, pinShown: 0, actorCovers: 0, coveredBy: {}, examples: [] };
function frameTake(f, where) {
  if (!f || !f.ok || !f.player || f.player.kind !== 'vehicle') return;
  fscan.samples++;
  const ch = f.chevrons || [];
  if (ch.length >= 2 && ch[0].onScreen && ch[1].onScreen) fscan.bothOnScreen++;
  if (f.pin && f.pin.shown) fscan.pinShown++;
  let bad = false;
  for (const c of ch) {
    if (c.behindPlayer) { fscan.chevBehindPlayer++; bad = true; }
    if (c.behind.length) { fscan.actorCovers++; for (const id of c.behind) fscan.coveredBy[id] = (fscan.coveredBy[id] || 0) + 1; }
  }
  if (f.marker && f.marker.behindPlayer) { fscan.markerBehindPlayer++; bad = true; }
  if (bad && fscan.examples.length < 4) fscan.examples.push({ where, t: +D.clock().t.toFixed(1), player: f.player, chevrons: ch, marker: f.marker, view: f.view });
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
// P2-1152: two men in the dark car (the world lane's seat call)
const darkRiders = chaser('dark_car').riders || [];
if (!(darkRiders.length === 2 && darkRiders.every((r) => r.ok))) problems.push(`the dark car's riders: ${JSON.stringify(darkRiders)}`);
await S.until(() => ms().route && ms().route.on, { sim: 3, label: 'the GPS route is set' });
// the GPS from the CP stand reaches the hide-out only as an interim stub (the lane walk ends after 39 pieces, a world
// lane graph fault): no ribbon to check then, printed as routeInterim; with a full route the ribbon must show
const gpsGoal = (await D.gps('info')).route || {};
const routeInterim = !!gpsGoal.interim;
if (!routeInterim) await S.until(() => ms().route.chevrons > 0, { sim: 3, label: 'the ribbon is drawn' });
// P2-1149: at the chase camera (the sim held for the read and the shot): the pin, the nearest two chevrons
const fGoal = await still(() => D.mission('frame', 2));
frameTake(fGoal, 'goal');
const chG = fGoal.chevrons || [];
if (!(fGoal.player && fGoal.player.kind === 'vehicle')) problems.push(`M02_goal: not in the auto (${JSON.stringify(fGoal.player)})`);
if (!routeInterim && !(chG.length >= 2 && chG[0].onScreen && chG[1].onScreen)) problems.push(`M02_goal: the nearest two chevrons not both on screen: ${JSON.stringify(chG)}`);
if (chG.some((c) => c.behindPlayer)) problems.push(`M02_goal: a near chevron behind the auto: ${JSON.stringify(chG)}`);
if (!(fGoal.pin && fGoal.pin.shown)) problems.push(`M02_goal: the marker's world pin is not shown: ${JSON.stringify(fGoal.pin)}`);
if (fGoal.marker && fGoal.marker.behindPlayer) problems.push(`M02_goal: the marker behind the auto: ${JSON.stringify(fGoal.marker)}`);
const goalFrame = { routeInterim, routeM: gpsGoal.lengthM, view: fGoal.view, chevrons: chG.map((c) => ({ onScreen: c.onScreen, behindPlayer: c.behindPlayer, fromPlayerM: c.fromPlayerM, rect: c.rect })), pin: fGoal.pin, marker: fGoal.marker && { inView: fGoal.marker.inView, behindPlayer: fGoal.marker.behindPlayer }, ribbon: fGoal.ribbon, player: fGoal.player && fGoal.player.rect };
await beat(1.5, 'the goal', { ...goal, darkCar: { distM: chaser('dark_car').distM, pos: chaser('dark_car').pos }, hints: ms().routeHints, frame: goalFrame }, 'M02_goal');

// ---- 2 to 4. the chase, the jeep, the hide-out: one drive along the main line.
D.timeScale(FAST);
const line = R[ROUTE].points;
let shotChase = false, shotLost = false, shotJeep = false, shotGone = false;
let jeepCabM = null;
let jeepClose = null;
// P2-1152: the meet (auto and jeep within 15 m, the auto under 15 km/h, the jeep entering, at its stop line or just
// joined), in sim seconds, and where the jeep stood when it came
const meet = { s: 0, frames: 0, minM: null, lastT: null, entry: null, joined: false };
trace = [];
let traceAt = 0;
const onFrame = async (f) => {
  collect();
  const s = f.s;
  if (s > traceAt || (ms().objective >= 1 && (D.clock().t * 2) % 1 < 0.05)) { traceAt = s + 10; trace.push([Math.round(s), Math.round(f.speed * 3.6), ms().objective, (chaser('dark_car') || {}).state, (chaser('dark_car') || {}).distM, (chaser('jeep') || {}).state, (chaser('jeep') || {}).distM]); }
  failCheck();
  const dc = chaser('dark_car');
  if (!shotChase && dc && dc.los && dc.distM < 45 && s > 30) { shotChase = true; await rearShot('M02_chase', dc); await beat(2, 'the dark car behind', { distM: dc.distM, los: dc.los, s: Math.round(s) }); }
  if (!shotLost && dc && dc.state === 'lost') { shotLost = true; await beat(2.5, 'the dark car lost the auto', { s: Math.round(s), distM: dc.distM, objective: ms().objective }, 'M02_lost'); }
  const jp = chaser('jeep');
  if (jp && jp.pos && jp.distM != null && (jeepClose === null || jp.distM < jeepClose)) jeepClose = jp.distM;
  if (jp && jp.entry) meet.entry = jp.entry;
  const now = D.clock().t;
  if (jp && jp.pos && jp.distM != null && jp.distM < 15 && f.speed < 15 / 3.6 && (['enter', 'meet'].includes(jp.state) || (jp.state === 'cameo' && jp.cameoS < 3))) {
    if (meet.lastT !== null) meet.s += Math.min(0.1, now - meet.lastT);
    meet.frames++;
    meet.minM = meet.minM === null ? jp.distM : Math.min(meet.minM, jp.distM);
    meet.lastT = now;
  } else meet.lastT = null;
  if (jp && jp.state === 'cameo') meet.joined = true;
  // the shots at the meet's closest: the jeep at its stop line with the auto crawling by (or just joined)
  if (!shotJeep && jp && jp.pos && ((jp.state === 'meet' && jp.distM < 14) || (jp.state === 'cameo' && jp.cameoS < 3 && jp.distM < 25))) {
    shotJeep = true;
    // one still for both shots: the chase camera's view of the meet, then the windscreen
    await still(async () => { await S.shot('M02_jeep_meet'); jeepCabM = await windscreenShot('M02_jeep', jp); await windscreenShot('M02_jeep_side', jp, 2.2, 1.9, 0.3); await windscreenShot('M02_jeep_car', jp, 5.5, 3.5, 0.9); });
    await beat(3, 'the police jeep noses out of the side road, Meera at the wheel', { state: jp.state, distM: jp.distM, cabCameraM: jeepCabM, s: Math.round(s), entry: jp.entry, riders: jp.riders, lines: evs('dialogue:line').filter((e) => /m02_1[0-3]0/.test(e.data.id)).map((e) => e.data.id) });
  }
  if (shotJeep && !shotGone && jp && ['leave', 'off', 'lost'].includes(jp.state)) { shotGone = true; await rearShot('M02_jeep_gone', jp, 5, 6); await beat(3.5, 'the jeep turns off or is lost', { state: jp.state, turnPiece: jp.turnPiece, distM: jp.distM }); }
};
// one drive; the pace is the driver's: full pace in the chase, easing off once the dark car is lost (he thinks he is
// clear) until the jeep is on him, then full pace again (S.drive speedAt: the throttle follows it)
// P2-1152: after the dark car is lost the driver eases to 36 km/h (he thinks he is clear); a police jeep nosing out of
// a side road ahead: he crawls past it (13 km/h) until it has joined
let easeFrom = null;
const speedAt = () => {
  const dc = chaser('dark_car');
  if (dc && dc.state === 'lost' && easeFrom === null) easeFrom = D.clock().t;
  const jp = chaser('jeep');
  if (jp && ['enter', 'meet'].includes(jp.state)) return 13 / 3.6;
  const easing = easeFrom !== null && !meet.joined && D.clock().t - easeFrom < 120;
  return (easing ? 36 : 46) / 3.6;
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
// P2-1149 (R-201): the rear shot of the chase is required
if (!shotChase) problems.push(`no M02_chase rear shot: the dark car never came within 45 m in sight after 30 m (trace ${JSON.stringify(trace.slice(0, 6))})`);
S.log('frame_scan', fscan);
if (fscan.chevBehindPlayer) problems.push(`a near chevron behind the auto in ${fscan.chevBehindPlayer} of ${fscan.samples} reads: ${JSON.stringify(fscan.examples.slice(0, 2))}`);
if (fscan.markerBehindPlayer) problems.push(`the marker behind the auto in ${fscan.markerBehindPlayer} of ${fscan.samples} reads: ${JSON.stringify(fscan.examples.slice(0, 2))}`);
if (!shotJeep) problems.push(`no jeep shot (closest ${jeepClose} m)`);
if (!(jeepCabM !== null && jeepCabM <= 12)) problems.push(`the jeep windscreen shot from ${jeepCabM} m (want 12 or nearer)`);
// P2-1152 (R-202, R-200): the jeep came from a side arm ahead of the auto, met it for about 2 s, Meera at its wheel
const je = meet.entry || {};
S.log('jeep_entry', { entry: je, meetS: +meet.s.toFixed(2), meetMinM: meet.minM, frames: meet.frames });
if (je.kind !== 'side_arm') problems.push(`the jeep did not come from a side arm: ${JSON.stringify(je)}`);
else if (!(je.fwdM > 0)) problems.push(`the jeep's hold is not ahead of the auto (fwdM ${je.fwdM})`);
if (!(meet.s >= 1.5)) problems.push(`the meet lasted ${meet.s.toFixed(2)} s (want about 2: within 15 m, under 15 km/h)`);
const ridersOf = (id) => ((chaser(id) || {}).riders || []);
const jeepRiders = (beats.find((b) => b.n === 3) || {}).riders || ridersOf('jeep');
if (!jeepRiders.some((r) => r.seat === 'driver' && r.look === 'meera' && r.ok)) problems.push(`Meera is not at the jeep's wheel: ${JSON.stringify(jeepRiders)}`);
// attempt 2: the police read (police_marks.gd): Meera's cap and shoulder marks, the jeep's light bar and POLICE words
const meera = jeepRiders.find((r) => r.look === 'meera') || {};
if (!(meera.dress && meera.dress.ok)) problems.push(`Meera wears no police dress: ${JSON.stringify(meera.dress)}`);
const jm = (beats.find((b) => b.n === 3) || {}).entry?.marks || ((chaser('jeep') || {}).entry || {}).marks;
if (!(jm && jm.roofY > 1)) problems.push(`the jeep has no police marks: ${JSON.stringify(jm)}`);
S.log('jeep_police', { dress: meera.dress, marks: jm });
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
const chaseBeat = beats.find((b) => b.n === 2);
const summary = { beats: beats.map((b) => `${b.n} ${b.name} @${b.t}`), simS: +D.clock().t.toFixed(1), fails: fails.length, lines: lines.length, after, jeepCabM, hour: st().time,
  jeep: { kind: je.kind, junction: je.junction, arm: je.arm, side: je.side, aheadM: je.aheadM, fwdM: je.fwdM, holdM: je.holdM, heldSeen: je.heldSeen, releaseM: je.releaseM, repicks: je.repicks, meetS: +meet.s.toFixed(2), meetMinM: meet.minM },
  chase: chaseBeat ? { distM: chaseBeat.distM, s: chaseBeat.s } : null, goalFrame,
  frame: { samples: fscan.samples, chevBehindPlayer: fscan.chevBehindPlayer, markerBehindPlayer: fscan.markerBehindPlayer, bothOnScreen: fscan.bothOnScreen, pinShown: fscan.pinShown, actorCovers: fscan.actorCovers, coveredBy: fscan.coveredBy } };
S.log('M02', summary);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
