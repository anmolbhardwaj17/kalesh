// P2-1143 (M03 beats 2 and 3, drill COP1): the stolen car flees and the cop tails it, real inputs only. From the spawn
// pin cp_outer_east_patrol (the street east of CP on the Barakhamba side, in the patrol car as Meera) the drill
// COP1 (game/data/missions/COP1.json) starts through mission('start') as a player takes one; its stolen car (a chaser in
// flee mode, game/missions/actors/chaser.gd over chaser_model.gd and flee_model.gd) runs toward ITO on lane router
// routes. The patrol car follows the car's trail (the points the car drove, read from state() the way a player reads the
// car ahead) by steer and throttle through debug.input: pure pursuit on the trail, a speed that holds a gap behind it.
// params.part:
//   cop1  (P2-1159, R-230) the first moment the car is about 110 m ahead (it pulls away in the bends), the chase
//         camera shot gp_flee_110m (when it has not by 50 s, the patrol car hangs back once for it): the stolen car carries the mission marker (the follow marker's diamond over it,
//         the HUD's world pin on it, the minimap blip and the compass objective disc at its place). It keeps up
//         (about 28 m back): shot gp_flee_30m (the chase camera with the car 25 to 35 m ahead), on to the
//         drill's place: chaser:arrived, the tail is done, mission:done (the pass), shots gp_flee_arrived, gp_flee_pass.
//   lost  keeps up for 12 s, then falls back at half the car's speed: shot gp_flee_120m (the chase camera with the car
//         112 to 130 m ahead, in sight when a corner does not hide it), then past 140 m stops: chaser:away and mission:fail fail_cop_away ('He got away') on the fail card (shot gp_flee_away);
//         Enter (the card's retry) returns control at the checkpoint in under 3 s of sim (shot gp_flee_retry), and the
//         patrol car moves under throttle again.
// Both print the stolen car's stuck time (standS: seconds stood while it should move), stops, unsticks, junctions and
// turns away, its route cost (routeMs, routeMsMax) and perf(1000) at the end. No position, flag or save writes.
const S = window.__sim;
const D = S.D;
const part = (window.__scriptParams && window.__scriptParams.part) || 'cop1';
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const st = () => D.state();
if (st().world.spawn && st().world.spawn.pin !== 'cp_outer_east_patrol') return S.failed(`started at ${JSON.stringify(st().world.spawn)}, not cp_outer_east_patrol`);
await S.waitSim(2.0);
const ms = () => st().mission;
const ch = () => (ms() && ms().chasers && ms().chasers[0]) || null;
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = { part, start: st().player.pos.map((v) => +v.toFixed(1)), heading: +st().player.heading.toFixed(3), vehicle: st().player.vehicle, lead: st().player.lead };
if (st().player.vehicle !== 'patrol_car') problems.push(`the player drives ${st().player.vehicle}, not the patrol car`);
const brief = (c) => c && { state: c.state, distM: c.distM, destM: c.destM, speed: c.speed, awayS: c.awayS, standS: c.standS, maxStopS: c.maxStopS, stops: c.stops.length, unsticks: c.unsticks, junctions: c.junctions, fleeTurns: c.fleeTurns, routes: c.routes, routeFails: c.routeFails, routeMs: c.routeMs, routeMsMax: c.routeMsMax, pieces: c.pieces, badPieces: c.badPieces, small: c.small, pos: c.pos && c.pos.map((v) => +v.toFixed(1)) };

const ev0 = D.events().length;
const r = await D.mission('start', 'COP1');
if (!r || r.id !== 'COP1') return S.failed(`mission('start', 'COP1') gave ${JSON.stringify(r)}`);
const t0 = D.clock().t;
await S.until(() => ch() && ch().pos, { sim: 5, label: 'the stolen car is spawned' });
out.spawn = brief(ch());
await S.until(() => ms().state === 'running' && ms().goal !== '', { sim: 5, label: 'the goal is on screen' });
out.goal = ms().goal;

// ---- the trail of the stolen car and pure pursuit on it
const wrapPi = (a) => { let v = a; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
const trail = [[st().player.pos[0], st().player.pos[2]]];
const cum = [0];
function crumb(c) {
  if (!c || !c.pos) return;
  const l = trail[trail.length - 1];
  const d = Math.hypot(c.pos[0] - l[0], c.pos[2] - l[1]);
  // only forward driving lays the trail (a reverse out of a stand would fold it back)
  if (d >= 2.5 && c.speed > 0.3) { trail.push([c.pos[0], c.pos[2]]); cum.push(cum[cum.length - 1] + d); }
}
crumb(ch());
let seg = 1;
function project(x, z) {
  if (trail.length < 2) return { s: 0, off: 0, seg: 1 };
  let best = { s: 0, off: Infinity, seg };
  for (let i = Math.max(1, seg - 3); i < Math.min(trail.length, seg + 60); i++) {
    const a = trail[i - 1], b = trail[i];
    const abx = b[0] - a[0], abz = b[1] - a[1];
    const L2 = abx * abx + abz * abz || 1e-9;
    const k = Math.max(0, Math.min(1, ((x - a[0]) * abx + (z - a[1]) * abz) / L2));
    const off = Math.hypot(x - (a[0] + abx * k), z - (a[1] + abz * k));
    if (off < best.off - 1e-6) best = { s: cum[i - 1] + k * Math.sqrt(L2), off, seg: i };
  }
  return best;
}
function pointAt(s) {
  const d = Math.max(0, Math.min(cum[cum.length - 1], s));
  let i = 1;
  while (i < trail.length - 1 && cum[i] < d) i++;
  const a = trail[i - 1], b = trail[Math.min(i, trail.length - 1)];
  const L = (cum[i] - cum[i - 1]) || 1;
  const k = (d - cum[i - 1]) / L;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], -(b[1] - a[1]))];
}
const VMAX = 80 / 3.6;
let maxOff = 0;
let maxGap = 0;
let slowAt = null;
// a patrol car that wants to go and stands (nose on a kerb or a wall) backs out the way a player would: reverse
// (throttle -1 at a standstill) with the wheel the other way for 2 s
let wantT = 0;
let backT = 0;
let backSteer = 0;
let backs = 0;
let lastSteer = 0;
let frameT = null;
// one frame of driving: gapM the gap to keep along the trail (Infinity: stop), vcap a speed cap (m/s)
let lastV = 0;
function steer(gapM, vcap = VMAX) {
  const p = st().player;
  const c = ch();
  crumb(c);
  const now = D.clock().t;
  const dt = frameT === null ? 0 : now - frameT;
  frameT = now;
  if (backT > 0) {
    backT -= dt;
    D.input('steer', backSteer);
    D.input('throttle', -1);
    return { s: project(p.pos[0], p.pos[2]).s, off: 0, gapS: cum[cum.length - 1], speed: p.speed };
  }
  const pr = project(p.pos[0], p.pos[2]);
  seg = pr.seg;
  maxOff = Math.max(maxOff, pr.off);
  const len = cum[cum.length - 1];
  const gapS = len - pr.s;
  // the bend ahead on the trail: a tight one shortens the look-ahead (the car keeps to the line the stolen car took
  // round a junction corner instead of cutting it onto the kerb) and the speed
  const bendNear = Math.abs(wrapPi(pointAt(pr.s + 12)[2] - pointAt(pr.s + 1)[2]));
  const look0 = Math.max(6, 3 + Math.abs(p.speed) * 0.7);
  const look = Math.max(3.5, look0 * (1 - Math.min(1, bendNear / 1.0)));
  const aim = pr.s + look < len ? pointAt(pr.s + look) : (c && c.pos ? [c.pos[0], c.pos[2]] : pointAt(len));
  const want = Math.atan2(aim[0] - p.pos[0], -(aim[1] - p.pos[2]));
  lastSteer = Math.max(-1, Math.min(1, wrapPi(want - p.heading) * 2.2));
  D.input('steer', lastSteer);
  const bend = Math.abs(wrapPi(pointAt(pr.s + 25)[2] - pointAt(pr.s + 2)[2]));
  let v = gapM === Infinity ? 0 : Math.max(0, (c ? Math.max(0, c.speed) : 0) + (gapS - gapM) * 0.5);
  v = Math.min(v, vcap, VMAX, Math.max(4, VMAX * (1 - bend / 1.3)), bendNear > 0.8 ? 3.5 : VMAX);
  // never past the car's last crumb
  v = Math.min(v, Math.sqrt(2 * 3 * Math.max(0, gapS - 8)));
  lastV = v;
  const e = v - p.speed;
  wantT = v > 2 && Math.abs(p.speed) < 0.4 ? wantT + dt : 0;
  if (wantT > 1.6) { wantT = 0; backT = 2.0; backSteer = -lastSteer; backs += 1; }
  if (v < 0.3 && Math.abs(p.speed) < 0.5) D.input('throttle', 0);
  else D.input('throttle', e > 0 ? Math.min(1, e * 0.9 + 0.15) : Math.max(-1, e * 0.8));
  return { s: pr.s, off: pr.off, gapS, speed: p.speed };
}
async function stopInputs() { D.input('throttle', 0); D.input('steer', 0); await S.frames(1); }

const samples = [];
let lastS = -1;
let shot30 = null;
let shot120 = null;
let shot110 = null;
let tries110 = 0;
// the mission marker on the stolen car (P2-1159, R-230): the world marker, the pin, the minimap and the compass
async function markerRead(c) {
  const h = await D.hud('info');
  const f = await D.mission('frame', 2);
  const mm = h.elements.minimap.value;
  const objs = (h.elements.compass.value.markers || []).filter((m) => m.kind === 'objective');
  const mk = ms().marker;
  const look = ms().markerLook;
  const r = {
    distM: c.distM, los: c.los,
    marker: mk, offCarM: mk && c.pos ? +Math.hypot(mk[0] - c.pos[0], mk[1] - c.pos[2]).toFixed(2) : null,
    look: look && { follow: look.follow, attached: look.attached, body: look.body },
    world: f.marker && { inView: f.marker.inView, onScreen: f.marker.onScreen, rect: f.marker.rect },
    pin: f.pin && { shown: f.pin.shown, mode: f.pin.mode, at: f.pin.at, text: f.pin.text },
    minimap: { visible: h.elements.minimap.visible, target: mm.target, blip: mm.blip, leftM: mm.leftM },
    compass: { visible: h.elements.compass.visible, objective: objs.map((m) => ({ relDeg: m.relDeg, distText: m.distText, target: m.target })) },
  };
  const why = [];
  if (!(r.look && r.look.follow && r.look.attached)) why.push(`no follow marker on the car (${JSON.stringify(r.look)})`);
  if (!(r.offCarM != null && r.offCarM < 3)) why.push(`the marker is ${r.offCarM} m off the car`);
  if (!(r.world && r.world.inView)) why.push(`the world marker's diamond is not in view (${JSON.stringify(r.world)})`);
  if (!(r.pin && r.pin.shown)) why.push(`no world pin (${JSON.stringify(r.pin)})`);
  if (!(r.minimap.visible && r.minimap.target === 'objective' && r.minimap.blip)) why.push(`no objective blip on the minimap (${JSON.stringify(r.minimap)})`);
  if (!(r.compass.visible && objs.length === 1)) why.push(`no objective disc on the compass (${JSON.stringify(r.compass)})`);
  r.problems = why;
  return r;
}
let last = null;
let stuckT = 0;
let lastT = null;
let stuckInfo = null;
const budget = part === 'lost' ? 120 : 330;
const isEnd = () => ms().state === 'failed' || ms().done || (last && ['arrived', 'away'].includes(last.state));
for (;;) {
  const t = D.clock().t - t0;
  const c = ch();
  if (c) last = c;
  if (isEnd()) break;
  if (t > budget) { problems.push(`${part}: ${budget} s of sim and the chase did not end (${JSON.stringify(brief(last))})`); break; }
  let gapM = 28;
  let vcap = VMAX;
  // cop1: when the car has not pulled 105 m ahead by itself in 50 s, the patrol car hangs back once for the 110 m shot
  if (part === 'cop1' && !shot110 && t > 50 && t < 110) gapM = 118;
  if (part === 'lost' && t > 12) {
    if (slowAt === null) slowAt = t;
    // fall back: on behind it at half its speed, and past 140 m the patrol car stops
    vcap = Math.max(3, 0.5 * (c ? c.speed : 0));
    if (c && c.distM > 140) gapM = Infinity;
  }
  const d = steer(gapM, vcap);
  if (c) maxGap = Math.max(maxGap, c.distM);
  if (c && t - lastS >= 3) { lastS = t; samples.push([+t.toFixed(1), c.state, c.distM, +c.speed.toFixed(1), +d.speed.toFixed(1), Math.round(d.gapS), +d.off.toFixed(1), c.small ? 1 : 0, c.standS]); }
  // a patrol car that wants to go and stands: one shot and its vehicle read, for the report
  stuckT = d.speed < 0.5 && lastV > 2 ? stuckT + (D.clock().t - (lastT ?? D.clock().t)) : 0;
  lastT = D.clock().t;
  if (stuckT > 4 && !stuckInfo) {
    stuckInfo = { t: +t.toFixed(1), pos: st().player.pos.map((v) => +v.toFixed(1)), vehicle: await D.vehicle('info') };
    S.log('stuck', stuckInfo);
    await S.shot('gp_flee_stuck');
  }
  if (d.off > 14) { problems.push(`the patrol car is ${d.off.toFixed(1)} m off the stolen car's trail at ${t.toFixed(1)} s`); break; }
  // the chase camera (the player's own) with the car about 30 m ahead, moving, and about 120 m ahead
  if (!shot30 && t > 6 && c && c.distM >= 25 && c.distM <= 35 && c.speed > 4 && c.los) {
    shot30 = { t: +t.toFixed(1), distM: c.distM, speed: c.speed, carSpeed: d.speed };
    await S.shot('gp_flee_30m');
  }
  // the 110 m shot waits for a moment the car is in the chase camera's view (in a bend it is off the screen's edge)
  if (part === 'cop1' && !shot110 && c && c.distM >= 100 && c.distM <= 125 && c.los && (tries110++ % 10) === 0) {
    const r = await markerRead(c);
    if (r.world && r.world.inView) {
      shot110 = r;
      shot110.t = +t.toFixed(1);
      shot110.tries = Math.ceil(tries110 / 10);
      await S.shot('gp_flee_110m');
      S.log('marker on the stolen car at about 110 m', shot110);
      for (const w of shot110.problems) problems.push(`110 m: ${w}`);
    }
  }
  // (in sight when it can be: a corner hides it often in these streets)
  if (part === 'lost' && !shot120 && c && ((c.distM >= 112 && c.distM <= 130 && c.los) || c.distM > 130)) {
    shot120 = { t: +t.toFixed(1), distM: c.distM, speed: c.speed, los: c.los };
    await S.shot('gp_flee_120m');
  }
  await S.frames(1);
}
await stopInputs();
out.samples = samples;
out.maxOffM = +maxOff.toFixed(2);
out.maxGapM = +maxGap.toFixed(1);
out.shot30 = shot30;
out.shot120 = shot120;
out.shot110 = shot110;
if (part === 'cop1' && !shot110) problems.push('no moment with the stolen car 100 to 125 m ahead in view for the 110 m marker shot');
out.stuck = stuckInfo;
out.backs = backs;
out.chaseS = +(D.clock().t - t0).toFixed(2);
S.log('flee', { part, samples });
if (!shot30) problems.push('no moment with the stolen car 25 to 35 m ahead in sight for the 30 m shot');
const evs = () => D.events().slice(ev0).filter((e) => String(e.type).startsWith('chaser:') || String(e.type).startsWith('mission:'));
function routeLog(c) {
  if (!c) { problems.push('no stolen car to read'); return null; }
  if (c.badPieces !== 0) problems.push(`the stolen car's routes have ${c.badPieces} pieces a car may not use (${c.bad})`);
  if (c.error) problems.push(`chaser error ${c.error}`);
  return brief(c);
}

if (part === 'cop1') {
  // ---- the car at its place, the patrol car up with it: the tail is done and the drill passes
  if (!(last && last.state === 'arrived')) problems.push(`the stolen car did not reach its place (${JSON.stringify(brief(last))})`);
  else {
    out.arrivedAtS = out.chaseS;
    await S.frames(2);
    await S.shot('gp_flee_arrived');
    try {
      await S.until(() => { steer(14); return ms().done; }, { sim: 30, label: 'the patrol car pulls up and the tail is done' });
    } catch (e) { problems.push(String(e.message || e)); }
    await stopInputs();
  }
  out.car = routeLog(ch() || last);
  out.events = evs().map((e) => `${e.type}${e.data && e.data.distM != null ? '@' + e.data.distM : ''}${e.data && e.data.reason ? ':' + e.data.reason : ''}`).filter((x) => !x.startsWith('chaser:junction'));
  out.junctionEvents = evs().filter((e) => e.type === 'chaser:junction').length;
  if (!evs().some((e) => e.type === 'chaser:arrived')) problems.push('no chaser:arrived');
  if (!evs().some((e) => e.type === 'mission:done')) problems.push('no mission:done (the drill did not pass)');
  out.done = { state: ms().state, elapsedS: ms().elapsedS, medal: ms().medal };
  if (ms().card && ms().card.visible) { await S.frames(40); await S.shot('gp_flee_pass'); out.card = { kind: ms().card.kind, title: ms().card.title }; }
} else {
  // ---- he got away: the fail card, then the retry
  try {
    await S.until(() => ms().state === 'failed', { sim: 40, label: "the drill fails: 'He got away'" });
  } catch (e) { problems.push(String(e.message || e)); }
  out.car = routeLog(ch() || last);
  out.reason = ms().reason;
  if (ms().reason !== 'fail_cop_away') problems.push(`the fail reason is ${ms().reason}, not fail_cop_away`);
  if (!evs().some((e) => e.type === 'chaser:away')) problems.push('no chaser:away');
  out.failAtS = +(D.clock().t - t0).toFixed(2);
  try {
    await S.until(() => ms().card && ms().card.visible && ms().card.kind === 'fail', { sim: 3, label: 'the fail card shows' });
    out.failCard = { title: ms().card.title, sub: ms().card.sub, lines: ms().card.lines };
    if (!JSON.stringify(out.failCard).includes('He got away')) problems.push(`the fail card does not say He got away (${JSON.stringify(out.failCard)})`);
  } catch (e) { problems.push(String(e.message || e)); }
  await S.frames(30);
  await S.shot('gp_flee_away');
  const snap = ms().snapshot;
  out.checkpoint = { id: ms().checkpoint, snapshot: snap };
  // Enter: the card's retry (the default choice)
  const tr = D.clock().t;
  await key('Enter');
  try {
    await S.until(() => ms().state === 'running' && ms().goal !== '' && !(ms().card && ms().card.visible && ms().card.kind === 'fail') && ch() && ch().state === 'flee', { sim: 5, wallMs: 60000, label: 'control is back after the retry' });
  } catch (e) { problems.push(String(e.message || e)); }
  const backS = +(D.clock().t - tr).toFixed(2);
  const p = st().player;
  out.retry = { backS, checkpoint: ms().checkpoint, pos: p.pos.map((v) => +v.toFixed(1)), car: brief(ch()) };
  if (snap && snap.vehicle) out.retry.offM = +Math.hypot(p.pos[0] - snap.vehicle.x, p.pos[2] - snap.vehicle.z).toFixed(2);
  S.log(`retry: control back ${backS} s of sim after Enter; ${out.retry.offM} m from the checkpoint pose; checkpoint ${ms().checkpoint}`);
  if (!(backS < 3)) problems.push(`control came back ${backS} s of sim after the retry (want under 3)`);
  if (out.retry.offM == null || out.retry.offM > 2.0) problems.push(`the patrol car is ${out.retry.offM} m from the checkpoint pose`);
  if (ch() && ch().distM > 60) problems.push(`after the retry the stolen car is ${ch().distM} m off (want it back ahead)`);
  await S.frames(30);
  await S.shot('gp_flee_retry');
  // control: the patrol car moves under throttle
  const a = st().player.pos;
  D.input('throttle', 1);
  await S.waitSim(1.5);
  D.input('throttle', 0);
  const b = st().player.pos;
  out.retry.movedM = +Math.hypot(b[0] - a[0], b[2] - a[2]).toFixed(2);
  if (out.retry.movedM < 2) problems.push(`the patrol car moved ${out.retry.movedM} m under throttle after the retry`);
  out.events = evs().map((e) => `${e.type}${e.data && e.data.distM != null ? '@' + e.data.distM : ''}${e.data && e.data.reason ? ':' + e.data.reason : ''}`).filter((x) => !x.startsWith('chaser:junction'));
  if (!shot120) problems.push('no moment with the stolen car 115 to 128 m ahead for the 120 m shot');
}
// the cost of the chase: a frame time read (1 s) with the car in the scene, and the car's route cost
await stopInputs();
const perf = await D.perf(1000);
out.perf = perf && { cpuMs: perf.cpuMs, p95FrameMs: perf.p95FrameMs, avgFps: perf.avgFps, drawCalls: perf.drawCalls };
S.log('flee result', out);
const sum = { part, shot110: out.shot110, chaseS: out.chaseS, backs, maxGapM: out.maxGapM, maxOffM: out.maxOffM, shot30: out.shot30, shot120: out.shot120, car: out.car, perf: out.perf, done: out.done, failCard: out.failCard, retry: out.retry };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(sum);
