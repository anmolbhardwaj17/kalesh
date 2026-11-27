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
// params: {seed, narrow, watchS}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const NARROW = !!P.narrow;
const WATCH_S = P.watchS || 60;
const TAG = NARROW ? 'golden_pd01_empty_car_narrow' : 'golden_pd01_empty_car';
const deg = (r) => (r * 180) / Math.PI;
const problems = [];
const need = (ok, text) => { if (!ok) problems.push(text); };

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
if (D.state().player.mode !== 'vehicle') return S.failed(`the player starts ${D.state().player.mode}, not in a vehicle`);
await D.vehicle('use', { id: 'car' });
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
await S.waitSim(20);

// ---------------------------------------------------------------- staging: a lane with (or without) a lane beside
let pick = null;
const seen = new Set();
for (let k = 0; k < 80 && !pick; k++) {
  const info = await D.traffic('info');
  for (const a of info.agents) {
    if (seen.has(a.id) || a.speed < 4 || !['car', 'auto', 'bus'].includes(a.kind) || (a.pos[0] === 0 && a.pos[2] === 0)) continue;
    if (Math.hypot(a.pos[0] - HOME[0], a.pos[2] - HOME[2]) > 200 || Math.abs(a.yaw) > 0.01) continue;
    seen.add(a.id);
    const spot = [a.pos[0] + a.head[0] * 30, a.pos[1], a.pos[2] + a.head[1] * 30];
    if (!info.agents.every((b) => b.id === a.id || Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[2]) > 14)) continue;
    const bs = await D.traffic('beside', { piece: a.piece, at: spot });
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
if (!pick) return S.failed(NARROW ? 'no moving car, auto or bus on a lane with no lane beside it within 200 m in 40 s' : 'no moving car, auto or bus on a lane with a lane beside it within 200 m in 40 s');
S.log('staging', pick);
const [hx, hz] = pick.head;
const lx = hz;
const lz = -hx;
await D.teleport([pick.spot[0], 0, pick.spot[2], Math.atan2(hx, -hz)]);
await S.waitSim(0.3);

// ---------------------------------------------------------------- real inputs: stop in the lane, get out, walk off
const p0 = D.state().player.pos;
await S.drive([p0, [p0[0] + hx * 8, p0[1], p0[2] + hz * 8]], { kmh: 14, stuckS: 4, maxOffM: 3, label: 'into the lane' });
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
while (D.clock().t - t0 < WATCH_S) {
  const sol = await D.traffic('solid', { car: true, r: 10 });
  const at = sol.self;
  moved = Math.max(moved, Math.hypot(at[0] - car0[0], at[1] - car0[1], at[2] - car0[2]));
  if (sol.contacts > 0) contactFrames += 1;
  deepest = Math.max(deepest, sol.depthM || 0);
  const info = await D.traffic('info');
  for (const a of info.agents) {
    if (a.pos[0] === 0 && a.pos[2] === 0) { const gone = track.get(a.id); if (gone) gone.prev = null; continue; }
    const dx = a.pos[0] - car0[0];
    const dz = a.pos[2] - car0[2];
    if (Math.hypot(dx, dz) > 40) { const tr = track.get(a.id); if (tr) tr.prev = null; continue; }
    const along = dx * hx + dz * hz;
    const side = dx * lx + dz * lz;
    const same = a.head[0] * hx + a.head[1] * hz > 0.5;
    const row = track.get(a.id) || { id: a.id, kind: a.kind, reached: false, stoppedBehind: false, crawled: false, minSpeed: 99, passed: false, worst: 0, worstAt: null, maxYaw: 0, prev: null, minAlong: along, lastAlong: along, lastSide: side, speedEnd: 0 };
    const inBand = Math.abs(side) < 1.6;
    if (same && inBand && along < 0 && along > -REACH_M) row.reached = true;
    if (row.reached && !row.passed && along < 0 && a.speed < 0.3) row.stoppedBehind = true;
    // a crawl (walking pace) behind it counts as stopping for a two-wheeler squeezing round (habit: moves over past a body that stands)
    if (row.reached && !row.passed && along < 0) { row.minSpeed = Math.min(row.minSpeed, a.speed); if (a.speed < 1.5) row.crawled = true; }
    // through: its middle crosses the car's length while inside the car's band
    if (same && row.prev && Math.abs(side) < 1.2 && row.lastAlong < HL && along > -HL && Math.abs(row.lastSide) < 1.2 && Math.sign(row.lastAlong) !== Math.sign(along)) through += 1;
    if (row.reached && along > HL + 1) row.passed = true;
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
    if (row.reached && !row.passed && (!row.logT || D.clock().t - row.logT > 5)) { row.logT = D.clock().t; S.log('reached', { id: a.id, kind: a.kind, piece: a.piece, s: +(a.s ?? 0).toFixed(1), len: +(a.len ?? 0).toFixed(1), wait: +(a.wait ?? 0).toFixed(1), from: a.from, held: a.held, speed: +a.speed.toFixed(2), along: +along.toFixed(1), side: +side.toFixed(1) }); }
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
const passedNoStop = reached.filter((r) => r.passed && !r.crawled);
const queued = reached.filter((r) => !r.passed && r.endAlong < 0 && Math.abs(r.endSide) < 1.6 && r.speedEnd < 0.3);
const lost = reached.filter((r) => !r.passed && !queued.includes(r));
const turned = rows.filter((r) => r.maxYaw > 1);
// the pass: every body that reached the car and went round it
const worstTurned = reached.filter((r) => r.passed).reduce((m, r) => Math.max(m, r.worst), 0);
const worstOther = turned.reduce((m, r) => Math.max(m, r.worst), 0);
const passers = rows.filter((r) => r.passed);
const out = {
  narrow: NARROW, pick, walkErr, awayM: +away.toFixed(2), markOffM: +markOffM.toFixed(2), watchS: WATCH_S,
  carMovedM: +moved.toFixed(4), contactFrames, depthM: +deepest.toFixed(3), through,
  counts: { near: rows.length, reached: reached.length, stoppedThenPassed: stoppedPassed.length, crawledThenPassed: crawledPassed.length, passedWithoutStop: passedNoStop.length, queued: queued.length, leftOther: lost.length, turned: turned.length },
  worstTurnedDeg: +worstTurned.toFixed(2),
  worstAnyTurnedDeg: +worstOther.toFixed(2),
  worstAnyTurnedAt: (turned.find((r) => r.worst === worstOther) || {}).worstAt || null,
  worstAnyDeg: +rows.reduce((m, r) => Math.max(m, r.worstAll || 0), 0).toFixed(2),
  reached: reached.map((r) => ({ id: r.id, kind: r.kind, stopped: r.stoppedBehind, minSpeed: +r.minSpeed.toFixed(2), passed: r.passed, maxYawDeg: +r.maxYaw.toFixed(1), worstDeg: +r.worst.toFixed(2), worstAt: r.worstAt, endAlong: +(r.endAlong ?? 0).toFixed(1), endSide: +(r.endSide ?? 0).toFixed(1), speedEnd: +r.speedEnd.toFixed(2) })),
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
if (NARROW) {
  need(passers.filter((r) => r.reached).length === 0, `${passers.length} bodies passed the car on a road with no lane beside it`);
  need(queued.length > 0, 'no body queued behind the car on the narrow road');
} else {
  need(stoppedPassed.length > 0, 'no body stopped behind the car and then passed it');
}
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
