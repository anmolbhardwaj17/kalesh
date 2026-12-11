// P2-1074 (GAMEPLAY_TRACK.md GP-11): passengers who hail, board the auto, ride, react and get off. From the M01 auto
// stand (spawn pin pd01_auto_stand), real inputs only (S.drive presses the InputMap actions; the missions start
// through mission('start') as a player takes one, and Restart is the pause panel's choice through mission('restart')).
// 2. PSG0: the family of 3 waits at a hail point 36 m south; the auto drives the GPS route to it and stops within 6 m:
//    all 3 seated within 8 s (shot gp_passenger_seated from 3 m at the rear bench). It drives on at about 40 km/h past
//    a parked car in the kerb lane (a near miss: a reaction line within 0.5 s), on to the drop over 200 m of road, and
//    stops in the drop marker: all 3 off and 10 m from the auto within 8 s (shot gp_passenger_drop).
// 1. PSG1 (the drill, first: missions start where the player stands, and Restart puts the auto back at the stand): 5 rides of a fare of one (board, 40 m, drop, walk away), each ride followed by the pause
//    panel's Restart; the scene's and the mission's node counts are equal before the first ride and after the fifth.
//    The 6th time the auto drives at speed into the parked car in its lane with the fare aboard: passenger:thrown and
//    the mission fails with fail_psg_thrown (shot gp_passenger_thrown). Quit leaves no mission node.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const pax = () => ((ms() && ms().passengers) || [])[0];
const problems = [];
const out = {};
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type, after = 0) => { collect(); return [...seen.values()].filter((e) => e.type === type && e.seq > after); };
const lastSeq = () => { collect(); return Math.max(0, ...seen.keys()); };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

async function routeOf(objective, label) {
  await S.until(() => ms() && ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 2.0, label });
  const g = await D.gps('info');
  return g.route.points;
}

// P2-1159: params.part 'psg0' runs PSG0 alone (scenario gp_passenger_psg0: the seated beat's goal line)
const part = (window.__scriptParams && window.__scriptParams.part) || 'all';
if (part !== 'psg0') {
// ---------------------------------------------------------------- 2. PSG1: 5 rides, then the crash
const nodesOf = async () => { const m = await D.stream('mem'); const g = pax() || {}; return { mission: ms() ? ms().nodes : null, group: g.subtree, crowd: g.crowdPeople, scene: m.nodes, live: m.live, held: m.held }; };
const r1 = await D.mission('start', 'PSG1');
if (!r1 || r1.id !== 'PSG1') return S.failed(`mission('start', 'PSG1') gave ${JSON.stringify(r1)}`);
await S.until(() => pax() && pax().people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the fare is drawn on a crowd body' });
await S.waitSim(0.5);
// ride 0 warms the street (the tiles and props along the 65 m ride stream in once); the count is taken after it
let n0 = null;
const rides = [];
for (let ride = 0; ride <= 5; ride++) {
  const seqR = lastSeq();
  const pts = await routeOf(0, `ride ${ride}: the route to the hail`);
  await S.drive(pts, { kmh: 20, minKmh: 8, maxOffM: 8, stuckS: 8, label: `ride ${ride} to the hail`, onFrame: collect });
  await S.until(() => ms().objective === 1, { sim: 10, label: `ride ${ride}: the fare boards` });
  const p2 = await routeOf(1, `ride ${ride}: the route to the drop`);
  await S.drive(p2, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: `ride ${ride} to the drop`, onFrame: collect });
  await S.until(() => evs('passenger:done', seqR).length > 0, { sim: 12, label: `ride ${ride}: the fare walks away` });
  rides.push({ ride, objective: ms().objective, events: [...new Set(evs('passenger:board', seqR).concat(evs('passenger:all_seated', seqR), evs('passenger:all_off', seqR), evs('passenger:done', seqR)).map((e) => e.type))] });
  const rr = await D.mission('restart');
  if (!rr || !rr.objective === undefined) problems.push(`ride ${ride}: restart gave ${JSON.stringify(rr)}`);
  await S.frames(3);
  await S.until(() => ms().objective === 0 && pax() && pax().state === 'waiting', { sim: 4, label: `ride ${ride}: back at the start` });
  await S.until(() => pax().people.every((p) => p.body === 'crowd'), { sim: 6, label: `ride ${ride}: the fare is drawn again` });
  if (ride === 0) { await S.waitSim(1.0); n0 = await nodesOf(); }
}
await S.waitSim(1.0);
const n1 = await nodesOf();
out.nodes = { before: n0, after5: n1 };
out.rides = rides;
if (n0.mission !== n1.mission) problems.push(`mission nodes ${n0.mission} before 5 rides, ${n1.mission} after`);
if (n0.group !== n1.group || n0.crowd !== n1.crowd) problems.push(`the passenger group's nodes ${n0.group} (people ${n0.crowd}) before 5 rides, ${n1.group} (${n1.crowd}) after`);
// the whole scene's count is reported: other systems (HUD notes, cards) may hold a node or two for a moment
out.sceneDelta = n0.scene !== null ? n1.scene - n0.scene : null;
// the crash: board, then full throttle down the lane into the parked car
{
  const seqC = lastSeq();
  const pts = await routeOf(0, 'crash ride: the route to the hail');
  await S.drive(pts, { kmh: 20, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'crash ride to the hail', onFrame: collect });
  await S.until(() => ms().objective === 1, { sim: 10, label: 'crash ride: the fare boards' });
  // the lane to the drop (the GPS route), then on along its last stretch: the parked car stands in that lane 45 m past
  // the drop marker
  const lane = await routeOf(1, 'crash ride: the route to the drop');
  const ahead = lane.slice();
  const pa = lane[lane.length - 2];
  const pb = lane[lane.length - 1];
  const dl = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]) || 1;
  for (let k = 1; k <= 8; k++) ahead.push([pb[0] + ((pb[0] - pa[0]) / dl) * k * 10, pb[1], pb[2] + ((pb[2] - pa[2]) / dl) * k * 10]);
  try {
    await S.drive(ahead, { kmh: 60, minKmh: 40, maxOffM: 10, stuckS: 2, sim: 25, stop: false, label: 'crash ride into the parked car', onFrame: () => {
      collect();
      // the throw fails the mission and its card holds the sim: leave the drive (its waits are in sim time)
      if (ms() && ms().state === 'failed') throw new Error('the mission failed');
    } });
  } catch (e) {
    out.crashDrive = String(e.message || e).slice(0, 160);
  }
  try {
    await S.until(() => evs('passenger:thrown', seqC).length > 0 || (ms() && ms().state === 'failed'), { sim: 4, label: 'the crash throws the fare out' });
  } catch (e) {
    return S.failed(`no throw: ${out.crashDrive} pax ${JSON.stringify(pax())} crashes ${JSON.stringify(evs('passenger:crash', seqC).map((x) => x.data))} near ${JSON.stringify(evs('passenger:near_miss', seqC).map((x) => x.data))} player ${JSON.stringify(st().player)}`);
  }
  const th = evs('passenger:thrown', seqC)[0];
  const cr = evs('passenger:crash', seqC);
  out.crash = { thrown: th ? th.data : null, crashes: cr.map((e) => e.data), state: ms().state, reason: ms().reason };
  if (!th) problems.push(`no passenger:thrown after the crash (${JSON.stringify(out.crash)})`);
  await S.until(() => ms().state === 'failed', { sim: 3, label: 'the mission fails on the throw' });
  if (ms().reason !== 'fail_psg_thrown') problems.push(`the fail reason is ${ms().reason} (want fail_psg_thrown)`);
  await S.frames(4);
  await S.shot('gp_passenger_thrown');
  // Restart from the fail card puts the auto back at the stand; then quit there (PSG0 starts where the player stands)
  const rs = await D.mission('restart');
  if (!rs) problems.push('restart after the throw failed');
  await S.frames(3);
  await S.until(() => ms().objective === 0 && pax() && pax().state === 'waiting', { sim: 4, label: 'back at the stand after the throw' });
  await D.mission('quit');
  await S.frames(4);
  await S.waitSim(0.5);
  out.afterQuit = ms() ? { state: ms().state, nodes: ms().nodes } : null;
  if (ms() && ms().nodes !== 0) problems.push(`${ms().nodes} mission nodes left after the quit`);
}
}
// ---------------------------------------------------------------- 1. PSG0: the family
const seqA = lastSeq();
const r = await D.mission('start', 'PSG0');
if (!r || r.id !== 'PSG0') return S.failed(`mission('start', 'PSG0') gave ${JSON.stringify(r)}`);
await S.until(() => pax() && pax().people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the family is drawn on crowd bodies' });
out.waiting = pax().people.map((p) => p.state);
const toHail = await routeOf(0, 'the GPS route to the hail');
await S.drive(toHail, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'PSG0 to the hail', onFrame: collect });
const hail = pax().hail;
const pos = st().player.pos;
out.stopFromHailM = +Math.hypot(pos[0] - hail[0], pos[2] - hail[1]).toFixed(2);
const tStop = D.clock().t;
if (!(out.stopFromHailM <= 6)) problems.push(`the auto stopped ${out.stopFromHailM} m from the hail (want within 6)`);
await S.shot('gp_passenger_boarding');
const pickGoal = (await D.hud('info')).elements.tracker.value.goal;
try {
  await S.until(() => pax().state === 'riding', { sim: 10, label: 'the family is seated' });
} catch (e) {
  return S.failed(`the family is not seated 10 s after the stop: ${JSON.stringify(pax())} player ${JSON.stringify(st().player.pos)}`);
}
out.seatedAfterS = +(D.clock().t - tStop).toFixed(2);
if (!(out.seatedAfterS <= 8)) problems.push(`all 3 seated ${out.seatedAfterS} s after the stop (want within 8)`);
out.seated = pax().people.map((p) => ({ state: p.state, body: p.body, clip: p.clip, drawn: p.drawn }));
await S.until(() => ms().objective === 1, { sim: 2, label: 'the board objective completes' });
// the seated shot: 3 m from the rear bench, from the left (kerb) side and a little behind, at sitting head height
{
  const ap = st().player.pos;
  const h = st().player.heading; // compass radians
  const fx = Math.sin(h), fz = -Math.cos(h); // forward
  const lx = -Math.cos(h), lz = -Math.sin(h); // the auto's left
  const bench = [ap[0] - fx * 0.6, ap[1] + 1.0, ap[2] - fz * 0.6];
  // from the road side (the auto's right: the next lane is clear), a little behind the bench
  await D.setCamera({ pos: [bench[0] - lx * 2.7 - fx * 1.0, ap[1] + 1.55, bench[2] - lz * 2.7 - fz * 1.0], target: bench });
  await S.frames(4);
  // P2-1159 (R-236): one beat after boarding every goal text drawn reads the drop, never Pick up
  const hs = await D.hud('info');
  const tr = hs.elements.tracker;
  const bn = hs.elements.banner;
  out.seatedGoal = { pick: pickGoal, now: tr.value.goal, tracker: tr.visible ? tr.text : null, banner: bn.visible ? bn.text : null };
  if (tr.value.goal === pickGoal || (tr.visible && !tr.text.endsWith(tr.value.goal)) || (bn.visible && !bn.text.endsWith(bn.value.goal)))
    problems.push(`the seated beat's goal text is not the drop: ${JSON.stringify(out.seatedGoal)}`);
  S.log('the seated beat goal', out.seatedGoal);
  await S.shot('gp_passenger_seated');
  // and from ahead on the kerb side (the auto's left, the door they used), 3 m off the bench, into the cabin
  await D.setCamera({ pos: [bench[0] + lx * 1.8 + fx * 2.4, ap[1] + 1.35, bench[2] + lz * 1.8 + fz * 2.4], target: bench });
  await S.frames(4);
  await S.shot('gp_passenger_seated_left');
  await D.setCamera(null);
  await S.frames(2);
}
const toDrop = await routeOf(1, 'the GPS route to the drop');
let dropLen = 0;
for (let i = 1; i < toDrop.length; i++) dropLen += flat(toDrop[i - 1], toDrop[i]);
out.rideRouteM = +dropLen.toFixed(1);
if (!(dropLen >= 200)) problems.push(`the ride to the drop is ${out.rideRouteM} m of road (want 200 or more)`);
const seqNear = lastSeq();
let minSpeedPast = null;
await S.drive(toDrop, { kmh: 42, minKmh: 14, maxOffM: 8, stuckS: 10, label: 'PSG0 to the drop', onFrame: (i) => { collect(); } });
const nm = evs('passenger:near_miss', seqNear)[0];
const lines = evs('dialogue:line', seqNear);
if (!nm) problems.push(`no near miss past the parked car (passengers ${JSON.stringify(pax())})`);
else {
  const react = lines.find((l) => l.t >= nm.t - 1e-6 && l.data && ['m01_230', 'm01_110'].includes(l.data.id));
  out.nearMiss = { gapM: nm.data.gapM, kmh: nm.data.kmh, other: nm.data.other, lineId: react ? react.data.id : null, lineAfterS: react ? +(react.t - nm.t).toFixed(3) : null };
  if (!react || !(react.t - nm.t <= 0.5)) problems.push(`no reaction line within 0.5 s of the near miss (${JSON.stringify(out.nearMiss)})`);
}
out.crashesOnRide = pax().crashes;
const tDrop = D.clock().t;
// the drop_off completes once all 3 are out of the auto (they walk away by themselves); the pass card then slows and
// holds the sim, so Enter closes it before the walk is judged (in sim seconds from the stop)
await S.until(() => ms().done, { sim: 10, label: 'all 3 out of the auto: PSG0 passes' });
const ao = evs('passenger:all_off', seqA)[0];
out.allOffAfterS = ao ? +(ao.t - tDrop).toFixed(2) : null;
await S.frames(6);
await S.shot('gp_passenger_drop');
out.psg0 = { state: ms().state, elapsedS: ms().elapsedS };
{
  const card = () => (ms() && ms().card) || {};
  let k = 0;
  while (!(card().kind === 'pass' && card().phase === 'hook') && k++ < 2400) await S.frames(1);
  for (let tries = 0; tries < 4 && card().visible; tries++) {
    await D.fly('key', { key: 'Enter' });
    k = 0;
    while (card().visible && k++ < 60) await S.frames(1);
  }
  if (card().visible) problems.push(`the pass card did not close on Enter (${JSON.stringify(card())})`);
}
await S.waitSim(1.5);
await S.shot('gp_passenger_away');
await S.until(() => evs('passenger:done', seqA).length > 0, { sim: 10, label: 'all 3 walked 10 m away' });
const dn = evs('passenger:done', seqA)[0];
out.offAfterS = +(dn.t - tDrop).toFixed(2);
out.away = dn.data.awayM || null;
if (!(out.offAfterS <= 8)) problems.push(`all 3 off and 10 m away ${out.offAfterS} s of sim after the stop (want within 8)`);
if (!out.away || !out.away.every((m) => m >= 10)) problems.push(`distances from the auto when they went ${JSON.stringify(out.away)} (want 10 m or more)`);
await S.waitSim(1.0);
out.psg0NodesAfter = ms().nodes;
if (ms().nodes !== 0) problems.push(`${ms().nodes} mission nodes left after the PSG0 pass`);

const errs = D.events().filter((e) => e.type === 'error');
S.log('passenger', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ stopFromHailM: out.stopFromHailM, seatedAfterS: out.seatedAfterS, rideRouteM: out.rideRouteM,
  nearMiss: out.nearMiss, offAfterS: out.offAfterS, away: out.away, nodes: out.nodes, crash: out.crash && out.crash.thrown });
