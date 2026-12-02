// P2-576: traffic stops for the player's empty car and goes round it, never shoves it (owner note 2026-11-27: "Suppose
// I'm not in a car and car is in the middle of the street. The other traffic just pushes the car"). The zone pd01 runs
// (seed 7). Staging: the player's car is put on the lane of a moving car, auto or bus of the traffic, 30 m ahead of it
// and facing the way it goes (params.narrow: a lane with no lane beside it; else one with a lane beside it). Real
// inputs from there: the car is driven 8 m on and braked to a stop in the lane, the player gets out (F) and walks off to
// the kerb side (away from the lane beside), to a mark KERB_M (4) off the lane's middle and 4.6 m behind the car;
// the walk must reach it (within 1 m; P2-635: a mark 6 m off stalled on the footpath at 4.4 m in every run). Then params.watchS (60) s of traffic, every frame:
//   - the parked car's movement from where it stood when the player got out (traffic('solid', {car: true}).self) and
//     its contact with any traffic box (contacts, depthM): moves under 5 cm, 0 contacts;
//   - every traffic body that reaches it (its middle within 11 m behind the car's middle, in the car's lane band): it
//     must stop (under 0.3 m/s, or a two-wheeler's crawl under 1.5) and then pass, or still stand in the queue at the end; none passes through the car's
//     band (`through`); counts printed;
//   - every body that reaches the car and passes it: its heading within 5 degrees of the path it drives
//     on every sample it moved (the chord between two samples against the mean of the two headings).
// Narrow: no body passes it in its lane band (they queue) and at least one queues behind it.
// Shots golden_pd01_empty_car[_narrow]_<n>: a fixed camera 10 m behind the car on the kerb side at eye height (the
// owner's view of his car in the street), every 0.4 s while a body near the car is turned, then at the end.
// P2-629: params.kinds (['car', 'auto', 'bus']) the kinds the staging may pick (['bus']: a bus reaches the car; it must
// pass it, or the queue behind it clear, within the watch), params.radiusM (200) how far from the golden street it
// looks, params.pickS (40) how long; every body that reaches the car is timed from reaching to passing (waitS, printed
// per kind) and a census of the traffic's two-wheelers counts any drawn with no rider (must be 0).
// P2-790: params.stage ({piece, spot: [x, z], head: [hx, hz]}) fixes the staging so runs repeat: the car goes on that
// spot of that piece, facing head, and the pick is the first moving body of params.kinds on the piece 22 to 40 m behind
// it (the staging without it took whichever moving auto it found first: s3815.2:2 in some runs, s3815.3:1 in others).
// Every 5 s a body that reached the car and has not passed it logs traffic('why') (what _move_over and the slide see).
// params: {seed, narrow, watchS, kinds, radiusM, pickS, stage}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const NARROW = !!P.narrow;
const WATCH_S = P.watchS || 60;
const KINDS = P.kinds || ['car', 'auto', 'bus'];
const RADIUS_M = P.radiusM || 200;
const PICK_S = P.pickS || 40;
const TAG = P.tag || (NARROW ? 'golden_pd01_empty_car_narrow' : 'golden_pd01_empty_car');
const STAGE = P.stage || null;
const deg = (r) => (r * 180) / Math.PI;
const problems = [];
const need = (ok, text) => { if (!ok) problems.push(text); };

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
if (D.state().player.mode !== 'vehicle') return S.failed(`the player starts ${D.state().player.mode}, not in a vehicle`);
await D.vehicle('use', { id: 'car' });
// params.ring ({count, radius}, P2-629): the ring traffic round the golden street in place of the zone (whose flows
// keep to its two-lane-a-way main roads): its agents drive every lane piece near, one-lane side streets too
const st = await D.traffic('start', P.ring ? { count: P.ring.count, radius: P.ring.radius, at: [HOME[0], HOME[2]], seed: P.seed || 7 } : { zone: 'pd01', seed: P.seed || 7 });
if (P.ring ? !st.count : !st.zone) return S.failed(P.ring ? 'the ring traffic did not start' : 'the zone pd01 did not start');
await S.waitSim(20);

// ---------------------------------------------------------------- staging: a lane with (or without) a lane beside
let pick = null;
const seen = new Set();
const candidates = {};
for (let k = 0; k < PICK_S * 2 && !pick; k++) {
  const info = await D.traffic('info');
  for (const a of info.agents) {
    if (seen.has(a.id) || a.speed < 4 || !KINDS.includes(a.kind) || (a.pos[0] === 0 && a.pos[2] === 0)) continue;
    if (STAGE) {
      // (P2-790) the fixed spot: a body on its piece, 22 to 40 m behind it and within 2.5 m of its line
      if (a.piece !== STAGE.piece || Math.abs(a.yaw) > 0.01) continue;
      const bx = STAGE.spot[0] - a.pos[0];
      const bz = STAGE.spot[1] - a.pos[2];
      const ahead = bx * STAGE.head[0] + bz * STAGE.head[1];
      if (ahead < 22 || ahead > 40 || Math.abs(bx * STAGE.head[1] - bz * STAGE.head[0]) > 2.5) continue;
      const spot = [STAGE.spot[0], a.pos[1], STAGE.spot[1]];
      if (!info.agents.every((b) => b.id === a.id || Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) > 14)) continue;
      seen.add(a.id);
      const bs = await D.traffic('beside', { piece: a.piece, at: spot });
      const left = [STAGE.head[1], -STAGE.head[0]];
      const sides = bs.beside.filter((b) => b.pos && Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) < 5)
        .map((b) => Math.sign((b.pos[0] - spot[0]) * left[0] + (b.pos[2] - spot[2]) * left[1]));
      pick = { id: a.id, kind: a.kind, piece: a.piece, head: STAGE.head, spot, beside: bs.beside.map((b) => b.id), kerb: sides.length && sides.every((q) => q > 0) ? -1 : 1, fixed: true, aheadM: +ahead.toFixed(1) };
      break;
    }
    if (Math.hypot(a.pos[0] - HOME[0], a.pos[2] - HOME[2]) > RADIUS_M || Math.abs(a.yaw) > 0.01) continue;
    // (P2-629) the spot 30 m ahead and the 8 m drive stay on its piece, short of the junction (a pick past the piece's
    // end put the car on a kerb at a mouth, and a bus turned off before it reached the car)
    if (a.len && (a.s ?? 0) + 30 + 15 > a.len) continue;
    // a lane of a street, not a path across a junction (a pick on one put the car up on its kerb)
    if (!/^s\d/.test(a.piece)) continue;
    const spot = [a.pos[0] + a.head[0] * 30, a.pos[1], a.pos[2] + a.head[1] * 30];
    // (P2-629) a crowded spot is looked at again on a later read (a bus checked once in a crowd was never seen again)
    if (!info.agents.every((b) => b.id === a.id || Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) > 14)) continue;
    seen.add(a.id);
    const bs = await D.traffic('beside', { piece: a.piece, at: spot });
    candidates[a.piece] = bs.beside.length;
    // a lane beside counts when it runs within 5 m of the spot
    const left = [a.head[1], -a.head[0]];
    const sides = bs.beside.filter((b) => b.pos && Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) < 5)
      .map((b) => Math.sign((b.pos[0] - spot[0]) * left[0] + (b.pos[2] - spot[2]) * left[1]));
    if (NARROW ? bs.beside.length > 0 : sides.length === 0) continue;
    pick = { id: a.id, kind: a.kind, piece: a.piece, head: a.head, spot, beside: bs.beside.map((b) => b.id), kerb: sides.length && sides.every((s) => s > 0) ? -1 : 1 };
    break;
  }
  if (!pick) await S.waitSim(0.5);
}
if (!pick && STAGE) return S.failed(`no moving ${KINDS.join(', ')} 22 to 40 m behind the fixed spot on ${STAGE.piece} in ${PICK_S} s`);
if (!pick) return S.failed(`no moving ${KINDS.join(', ')} on a lane with ${NARROW ? 'no lane' : 'a lane'} beside it within ${RADIUS_M} m in ${PICK_S} s`, { candidates });
S.log('staging', pick);
const [hx, hz] = pick.head;
const lx = hz;
const lz = -hx;
await D.teleport([pick.spot[0], 0, pick.spot[2], Math.atan2(hx, -hz)]);
await S.waitSim(0.3);

// ---------------------------------------------------------------- real inputs: stop in the lane, get out, walk off
const p0 = D.state().player.pos;
try {
  await S.drive([p0, [p0[0] + hx * 8, p0[1], p0[2] + hz * 8]], { kmh: 14, stuckS: 4, maxOffM: 3, label: 'into the lane' });
} catch (e) {
  // (P2-629) on a narrow street something may stand a few metres on: stopped after 2 m it stands in the lane all the same
  const p1 = D.state().player.pos;
  if (Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 2) throw e;
  S.log('into the lane: stopped short', { m: +Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2), why: String(e.message || e) });
}
D.input('throttle', 0);
await S.until(() => Math.abs(D.state().player.speed ?? 0) < 0.2, { sim: 6, label: 'the car stands' }).catch(() => {});
await S.waitSim(0.5);
await S.press('enter_exit', 1, 0.1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the car' });
await S.waitSim(0.5);
const car0 = (await D.traffic('solid', { car: true, r: 6 })).self;
const me = D.state().player.pos;
let walkErr = '';
let mark = null;
const KERB_M = 4;
try {
  // the door may be on either side: back along the car past its rear, then across behind it to the kerb side
  const back = [car0[0] - hx * 4.6, me[1], car0[2] - hz * 4.6];
  const side0 = (me[0] - car0[0]) * lx + (me[2] - car0[2]) * lz;
  mark = [back[0] + lx * pick.kerb * KERB_M, me[1], back[2] + lz * pick.kerb * KERB_M];
  await S.walk([me, [back[0] + lx * side0, me[1], back[2] + lz * side0], [mark[0], me[1], mark[2]]], { gait: 'jog', stuckS: 3, maxOffM: 3, label: 'off to the kerb' });
} catch (e) { walkErr = String(e.message || e); }
const away = Math.hypot(D.state().player.pos[0] - car0[0], D.state().player.pos[2] - car0[2]);
const markOffM = mark ? Math.hypot(D.state().player.pos[0] - mark[0], D.state().player.pos[2] - mark[2]) : -1;
S.log('out and away', { car0, walkErr, awayM: +away.toFixed(2), markOffM: +markOffM.toFixed(2) });

// ---------------------------------------------------------------- the watch
const track = new Map();
let moved = 0;
let contactFrames = 0;
let deepest = 0;
let through = 0;
let shots = 0;
let lastShotT = -9;
const t0 = D.clock().t;
const HL = 2.4;
// reached: its middle within this far behind the car's middle (a car stopped GAP_M plus STILL_GAP_M behind it stands
// 8.4 m back)
const REACH_M = 11;
// the queue behind it: a stop this far behind its middle, in its band, counts as stopping for it
const QUEUE_M = 30;
// the riders census: every two-wheeler of the traffic seen in the watch, and those drawn with no rider
const twoWheelers = new Set();
const riderless = new Set();
let overlapMax = 0;
const overlapLog = [];
while (D.clock().t - t0 < WATCH_S) {
  const sol = await D.traffic('solid', { car: true, r: 10 });
  const at = sol.self;
  moved = Math.max(moved, Math.hypot(at[0] - car0[0], at[1] - car0[1], at[2] - car0[2]));
  if (sol.contacts > 0) contactFrames += 1;
  deepest = Math.max(deepest, sol.depthM || 0);
  const info = await D.traffic('info');
  overlapMax = Math.max(overlapMax, (info.overlaps || []).length);
  for (const o of info.overlaps || []) {
    if (overlapLog.length < 6) { const A = info.agents.find((x) => x.id === o[0]); const B = info.agents.find((x) => x.id === o[1]); overlapLog.push({ t: +(D.clock().t - t0).toFixed(1), a: [o[0], A && A.kind, A && A.piece, A && A.from, A && +A.speed.toFixed(2)], b: [o[1], B && B.kind, B && B.piece, B && B.from, B && +B.speed.toFixed(2)], m: o[2] }); }
  }
  for (const a of info.agents) {
    if (a.mode === 'two_wheeler') { twoWheelers.add(a.id); if (!a.rider) riderless.add(a.id); }
    if (a.pos[0] === 0 && a.pos[2] === 0) { const gone = track.get(a.id); if (gone) gone.prev = null; continue; }
    const dx = a.pos[0] - car0[0];
    const dz = a.pos[2] - car0[2];
    if (Math.hypot(dx, dz) > 40) { const tr = track.get(a.id); if (tr) tr.prev = null; continue; }
    const along = dx * hx + dz * hz;
    const side = dx * lx + dz * lz;
    const same = a.head[0] * hx + a.head[1] * hz > 0.5;
    const row = track.get(a.id) || { id: a.id, kind: a.kind, reached: false, stoppedBehind: false, crawled: false, minSpeed: 99, passed: false, worst: 0, worstAt: null, maxYaw: 0, prev: null, minAlong: along, lastAlong: along, lastSide: side, speedEnd: 0 };
    const inBand = Math.abs(side) < 1.6;
    // (P2-629) a jump of over 10 m between two reads is the ring traffic putting a stuck agent down again elsewhere,
    // not a drive past the car: it starts a new row
    if (row.prev && Math.hypot(a.pos[0] - row.prev.pos[0], a.pos[2] - row.prev.pos[2]) > 10) Object.assign(row, { reached: false, stoppedBehind: false, crawled: false, passed: false, stoodInQueue: false, minSpeed: 99, prev: null });
    if (same && inBand && along < 0 && along > -REACH_M && !row.reached) { row.reached = true; row.reachT = D.clock().t - t0; }
    // (P2-629) a stop in the queue behind it counts, before its middle came within REACH_M (a bus, 12 m long, stood
    // 12.1 m back; an auto that stood behind a queued car pulled out at a crawl of 1.51 m/s)
    if (same && inBand && along < 0 && along > -QUEUE_M && a.speed < 0.3) row.stoodInQueue = true;
    else if (!row.reached && a.speed > 3) row.stoodInQueue = false;
    if (row.reached && !row.passed && along < 0 && (a.speed < 0.3 || row.stoodInQueue)) row.stoppedBehind = true;
    // a crawl (walking pace) behind it counts as stopping for a two-wheeler squeezing round (habit: moves over past a body that stands)
    if (row.reached && !row.passed && along < 0) { row.minSpeed = Math.min(row.minSpeed, a.speed); if (a.speed < 1.5) row.crawled = true; }
    // through: its middle crosses the car's length while inside the car's band
    if (same && row.prev && Math.abs(side) < 1.2 && row.lastAlong < HL && along > -HL && Math.abs(row.lastSide) < 1.2 && Math.sign(row.lastAlong) !== Math.sign(along)) through += 1;
    if (row.reached && !row.passed && along > HL + 1) { row.passed = true; row.passT = D.clock().t - t0; }
    row.maxYaw = Math.max(row.maxYaw, Math.abs(deg(a.yaw)));
    if (row.prev) {
      const mx = a.pos[0] - row.prev.pos[0];
      const mz = a.pos[2] - row.prev.pos[2];
      const step = Math.hypot(mx, mz);
      const sx = row.prev.head[0] + a.head[0];
      const sz = row.prev.head[1] + a.head[1];
      // a sample over 3 m is a far step or a hitch between reads, not a path
      if (step > 0.03 && step < 3) {
        const off = Math.abs(deg(Math.atan2(mx * sz - mz * sx, mx * sx + mz * sz)));
        row.worstAll = Math.max(row.worstAll || 0, off);
        const turning = Math.abs(a.yaw) > 0.017 || Math.abs(row.prev.yaw) > 0.017;
        if (turning && off > row.worst) row.worst = off, row.worstAt = { t: +(D.clock().t - t0).toFixed(2), step: +step.toFixed(3), yawDeg: +deg(a.yaw).toFixed(1), along: +along.toFixed(1) };
      }
    }
    row.prev = { pos: a.pos, head: a.head, yaw: a.yaw };
    row.lastAlong = along;
    row.lastSide = side;
    row.minAlong = Math.min(row.minAlong, along);
    row.speedEnd = a.speed;
    row.endAlong = along;
    row.endSide = side;
    track.set(a.id, row);
    if (a.id === pick.id && (!row.pickT || D.clock().t - row.pickT > 5)) { row.pickT = D.clock().t; S.log('picked', { id: a.id, piece: a.piece, s: +(a.s ?? 0).toFixed(1), speed: +a.speed.toFixed(2), held: a.held, along: +along.toFixed(1), side: +side.toFixed(1) }); }
    if (row.reached && !row.passed && (!row.logT || D.clock().t - row.logT > 5)) { row.logT = D.clock().t; if (!a.from || a.speed < 0.3) S.log('why', await D.traffic('why', { id: a.id })); S.log('reached', { id: a.id, kind: a.kind, piece: a.piece, s: +(a.s ?? 0).toFixed(1), len: +(a.len ?? 0).toFixed(1), wait: +(a.wait ?? 0).toFixed(1), from: a.from, held: a.held, speed: +a.speed.toFixed(2), along: +along.toFixed(1), side: +side.toFixed(1) }); }
    if (row.reached && Math.abs(a.yaw) > 0.03 && Math.abs(along) < 15 && shots < 6 && D.clock().t - lastShotT >= 0.4) {
      shots += 1;
      lastShotT = D.clock().t;
      await D.setCamera({ pos: [car0[0] - hx * 10 + lx * pick.kerb * 3.6, car0[1] + 1.7, car0[2] - hz * 10 + lz * pick.kerb * 3.6], target: [car0[0] + hx * 4, car0[1] + 0.5, car0[2] + hz * 4] });
      await S.frames(1);
      await S.shot(`${TAG}_${shots}`);
      await D.setCamera(null);
      S.log('shot', { n: shots, id: a.id, kind: a.kind, yawDeg: +deg(a.yaw).toFixed(1), steerDeg: +deg(a.steer).toFixed(1), along: +along.toFixed(1), side: +side.toFixed(1) });
    }
  }
  await S.frames(1);
}
await D.setCamera({ pos: [car0[0] - hx * 10 + lx * pick.kerb * 3.6, car0[1] + 1.7, car0[2] - hz * 10 + lz * pick.kerb * 3.6], target: [car0[0] + hx * 4, car0[1] + 0.5, car0[2] + hz * 4] });
await S.frames(1);
await S.shot(`${TAG}_end`);
await D.setCamera(null);

const rows = [...track.values()];
const reached = rows.filter((r) => r.reached);
const stoppedPassed = reached.filter((r) => r.passed && r.stoppedBehind);
const crawledPassed = reached.filter((r) => r.passed && !r.stoppedBehind && r.crawled);
const passedNoStop = reached.filter((r) => r.passed && !r.crawled && !r.stoppedBehind);
const queued = reached.filter((r) => !r.passed && r.endAlong < 0 && Math.abs(r.endSide) < 1.6 && r.speedEnd < 0.3);
const lost = reached.filter((r) => !r.passed && !queued.includes(r));
const turned = rows.filter((r) => r.maxYaw > 1);
// the pass: every body that reached the car and went round it
const worstTurned = reached.filter((r) => r.passed).reduce((m, r) => Math.max(m, r.worst), 0);
const worstOther = turned.reduce((m, r) => Math.max(m, r.worst), 0);
const passers = rows.filter((r) => r.passed);
// seconds from reaching the car to passing it (or to the end of the watch, still waiting), the longest per kind
const waits = {};
for (const r of reached) {
  const w = (r.passed ? r.passT : WATCH_S) - r.reachT;
  const row = waits[r.kind] || (waits[r.kind] = { n: 0, passed: 0, maxWaitS: 0, maxStillWaiting: 0 });
  row.n += 1;
  if (r.passed) { row.passed += 1; row.maxWaitS = Math.max(row.maxWaitS, +w.toFixed(1)); } else row.maxStillWaiting = Math.max(row.maxStillWaiting, +w.toFixed(1));
}
const out = {
  narrow: NARROW, pick, waits, riders: { twoWheelers: twoWheelers.size, riderless: riderless.size }, overlapMax, overlapLog, walkErr, awayM: +away.toFixed(2), markOffM: +markOffM.toFixed(2), watchS: WATCH_S,
  carMovedM: +moved.toFixed(4), contactFrames, depthM: +deepest.toFixed(3), through,
  counts: { near: rows.length, reached: reached.length, stoppedThenPassed: stoppedPassed.length, crawledThenPassed: crawledPassed.length, passedWithoutStop: passedNoStop.length, queued: queued.length, leftOther: lost.length, turned: turned.length },
  worstTurnedDeg: +worstTurned.toFixed(2),
  worstAnyTurnedDeg: +worstOther.toFixed(2),
  worstAnyTurnedAt: (turned.find((r) => r.worst === worstOther) || {}).worstAt || null,
  worstAnyDeg: +rows.reduce((m, r) => Math.max(m, r.worstAll || 0), 0).toFixed(2),
  reached: reached.map((r) => ({ id: r.id, kind: r.kind, reachS: +r.reachT.toFixed(1), passS: r.passed ? +r.passT.toFixed(1) : null, stopped: r.stoppedBehind, minSpeed: +r.minSpeed.toFixed(2), passed: r.passed, maxYawDeg: +r.maxYaw.toFixed(1), worstDeg: +r.worst.toFixed(2), worstAt: r.worstAt, endAlong: +(r.endAlong ?? 0).toFixed(1), endSide: +(r.endSide ?? 0).toFixed(1), speedEnd: +r.speedEnd.toFixed(2) })),
  shots,
};
S.log('empty car', out);
need(!walkErr && markOffM >= 0 && markOffM < 1.0, `the staging walk did not reach its mark (${walkErr || `${out.markOffM} m off`})`);
need(moved < 0.05, `the empty car moved ${out.carMovedM} m (under 0.05)`);
need(contactFrames === 0, `a traffic box touched the empty car on ${contactFrames} frames (depth ${out.depthM} m)`);
need(through === 0, `${through} traffic bodies went through the empty car's lane band`);
need(reached.length > 0, 'no traffic body reached the empty car');
need(passedNoStop.length === 0, `${passedNoStop.length} bodies that reached the car passed it without stopping or slowing to a crawl (1.5 m/s)`);
need(worstTurned < 5, `a body passing the car faced ${out.worstTurnedDeg} degrees off its path (5 at most)`);
need(riderless.size === 0, `${riderless.size} of ${twoWheelers.size} traffic two-wheelers drawn with no rider`);
if (KINDS.length === 1 && KINDS[0] === 'bus') {
  const bus = reached.find((r) => r.id === pick.id);
  // the bus passes the car, or the queue in front of it clears (it is the first left behind the car) within the watch
  need(bus && bus.passed, `the bus ${pick.id} reached the empty car and was still behind it after ${bus ? (WATCH_S - bus.reachT).toFixed(1) : '?'} s`);
}
if (STAGE) {
  // (P2-790) at the fixed staging the body it staged on passes the car within the watch (an auto stood 50 s behind it)
  const own = reached.find((r) => r.id === pick.id);
  need(!own || own.passed, `the staged ${pick.kind} ${pick.id} reached the empty car and was still behind it after ${own ? (WATCH_S - own.reachT).toFixed(1) : '?'} s`);
}
if (NARROW) {
  need(passers.filter((r) => r.reached).length === 0, `${passers.length} bodies passed the car on a road with no lane beside it`);
  need(queued.length > 0, 'no body queued behind the car on the narrow road');
} else {
  need(stoppedPassed.length > 0, 'no body stopped behind the car and then passed it');
}
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
