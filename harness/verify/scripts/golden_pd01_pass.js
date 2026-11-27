// P2-546: traffic passes the stopped player on a steered path, not a sideways slide. The zone pd01 runs (seed 7). The
// player's car is put on a lane of the golden street 25 m ahead of a moving car or auto of the traffic, facing the way
// it goes, and stands still (no input). Every frame for up to 30 s of sim the script reads every traffic body within
// 35 m of the player (traffic('info'): pos, head = the body's flat heading, yaw = its turn off the lane, steer = its
// front wheels' angle) and compares the body's heading with the path it drove since the last sample (the chord between
// the two samples against the mean of the two headings). A passer is a body that turns off its lane (|yaw| over 1
// degree) within 35 m of the player and ends ahead of it. Needs: at least one passer; every passer's heading within
// 5 degrees of its path on every sample it moved; its front wheels steer (|steer| over 2 degrees at some sample);
// no body near the player moves sideways while it stands (a sample under 2 mm ahead and over 3 mm sideways); no
// traffic box goes over 5 cm into the player's car (traffic('solid') depthM); every body that turned off its lane
// near the player faces within 5 degrees of its path. Up to 4 staging tries. Shots: golden_pd01_pass_chase_<n> (the
// chase camera, the owner's view of 2026-11-27, a sequence through the pass), golden_pd01_pass_close (a debug camera
// 3 m off the passer's front corner at its largest turn) and golden_pd01_pass_top (from above: the body's angle
// against the lane lines). P2-634: each passer's signal (its side and how long before it turned off its lane it came on)
// is printed per pass; one seen for over 2 s before the pull-out must have signalled 0.9 to 2.2 s before. params: {seed}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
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

const tries = [];
const used = new Set();
let best = null;
for (let attempt = 0; attempt < 4 && !best; attempt++) {
  // a moving car or auto on a lane, 25 m behind a spot where no body stands
  let pick = null;
  for (let k = 0; k < 40 && !pick; k++) {
    const info = await D.traffic('info');
    for (const a of info.agents) {
      if (used.has(a.id) || a.speed < 4 || !['car', 'auto'].includes(a.kind) || (a.pos[0] === 0 && a.pos[2] === 0)) continue;
      if (Math.hypot(a.pos[0] - HOME[0], a.pos[2] - HOME[2]) > 160) continue;
      const spot = [a.pos[0] + a.head[0] * 25, a.pos[2] + a.head[1] * 25];
      if (!info.agents.every((b) => b.id === a.id || Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[1]) > 9)) continue;
      pick = { id: a.id, kind: a.kind, spot, head: a.head, piece: a.piece };
      break;
    }
    if (!pick) await S.waitSim(0.5);
  }
  if (!pick) { tries.push({ attempt, none: true }); continue; }
  used.add(pick.id);
  await D.teleport([pick.spot[0], 0, pick.spot[1], Math.atan2(pick.head[0], -pick.head[1])]);
  await S.waitSim(0.3);
  const track = new Map();
  let standSlide = 0;
  let deepest = 0;
  let pushed = 0;
  const home0 = D.state().player.pos;
  const t0 = D.clock().t;
  let shots = 0;
  let lastShotT = -9;
  while (D.clock().t - t0 < 30) {
    const me = D.state().player.pos;
    const pf = pick.head;
    const info = await D.traffic('info');
    // the player's car is never pushed: the traffic's boxes stay out of it
    const sol = await D.traffic('solid', { r: 8 });
    deepest = Math.max(deepest, sol.depthM || 0);
    pushed = Math.max(pushed, Math.hypot(me[0] - home0[0], me[2] - home0[2]));
    for (const a of info.agents) {
      if (a.pos[0] === 0 && a.pos[2] === 0) { const gone = track.get(a.id); if (gone) gone.prev = null; continue; }
      const near = Math.hypot(a.pos[0] - me[0], a.pos[2] - me[2]) < 35;
      const tr = track.get(a.id);
      if (!near) { if (tr) tr.prev = null; continue; }
      const row = tr || { id: a.id, kind: a.kind, model: a.model, seenT: D.clock().t - t0, indT: null, indSide: 0, yawT: null, worst: 0, worstAt: null, maxYaw: 0, maxSteer: 0, samples: 0, prev: null, passedFrom: null, ahead: 0, pieces: new Set() };
      row.pieces.add(a.piece);
      if (row.prev) {
        const dx = a.pos[0] - row.prev.pos[0];
        const dz = a.pos[2] - row.prev.pos[2];
        const moved = Math.hypot(dx, dz);
        const hx = row.prev.head[0] + a.head[0];
        const hz = row.prev.head[1] + a.head[1];
        // a sideways step with no step ahead is a slide (the owner's fault)
        const fwd = Math.abs(dx * a.head[0] + dz * a.head[1]);
        const side = Math.abs(dx * -a.head[1] + dz * a.head[0]);
        if (fwd < 0.002) standSlide = Math.max(standSlide, side);
        // a sample over 3 m is a far step or a hitch between reads, not a path
        if (moved > 0.03 && moved < 3) {
          const off = Math.abs(deg(Math.atan2(dx * hz - dz * hx, dx * hx + dz * hz)));
          row.samples += 1;
          if (off > row.worst) { row.worst = off; row.worstAt = { t: +(D.clock().t - t0).toFixed(2), moved: +moved.toFixed(3), yaw: +deg(a.yaw).toFixed(2), piece: a.piece, was: row.prev.piece, at: a.pos.map((v) => +v.toFixed(1)) }; }
        }
      }
      // P2-634: when its indicator came on and when it first turned off its lane (the signal leads the pull-out)
      // (the last unbroken signal: a driver whose first try found the lane beside taken stops signalling and asks again)
      if (row.yawT === null) {
        if (a.ind && row.indT === null) { row.indT = D.clock().t - t0; row.indSide = a.ind; row.tries = (row.tries || 0) + 1; }
        else if (!a.ind && row.indT !== null) row.indT = null;
      }
      if (Math.abs(deg(a.yaw)) > 1 && row.yawT === null) row.yawT = D.clock().t - t0;
      row.maxYaw = Math.max(row.maxYaw, Math.abs(deg(a.yaw)));
      row.maxSteer = Math.max(row.maxSteer, Math.abs(deg(a.steer)));
      const along = (a.pos[0] - me[0]) * pf[0] + (a.pos[2] - me[2]) * pf[1];
      if (row.passedFrom === null) row.passedFrom = along;
      row.ahead = along;
      row.held = a.held;
      row.speedEnd = a.speed;
      row.prev = { pos: a.pos, head: a.head, piece: a.piece };
      track.set(a.id, row);
      // the chase camera through the pass: a turned body near the player, every 0.4 s, 6 shots at most
      if (Math.abs(a.yaw) > 0.03 && Math.abs(along) < 18 && shots < 6 && D.clock().t - lastShotT >= 0.4) {
        shots += 1;
        lastShotT = D.clock().t;
        await S.shot(`golden_pd01_pass_chase_${shots}`);
        S.log('chase shot', { n: shots, id: a.id, kind: a.kind, yawDeg: +deg(a.yaw).toFixed(1), steerDeg: +deg(a.steer).toFixed(1), along: +along.toFixed(1) });
        if (!best || Math.abs(a.yaw) > best.yaw) best = { id: a.id, yaw: Math.abs(a.yaw), pos: a.pos, head: a.head, kind: a.kind, model: a.model, steer: a.steer, t: D.clock().t };
        if (shots === 3) {
          // close and top views at this instant (lockstep: the sim waits for the script)
          const [hx, hz] = a.head;
          const lx = hz;
          const lz = -hx;
          const side = a.yaw > 0 ? 1 : -1;
          const cpos = [a.pos[0] + hx * 3.2 + lx * side * 2.2, a.pos[1] + 1.3, a.pos[2] + hz * 3.2 + lz * side * 2.2];
          await D.setCamera({ pos: cpos, target: [a.pos[0] + hx * 1.2, a.pos[1] + 0.4, a.pos[2] + hz * 1.2] });
          await S.frames(1);
          await S.shot('golden_pd01_pass_close');
          await D.setCamera({ pos: [a.pos[0] + 0.01, a.pos[1] + 16, a.pos[2] + 0.01], target: [a.pos[0], a.pos[1], a.pos[2]] });
          await S.frames(1);
          await S.shot('golden_pd01_pass_top');
          await D.setCamera(null);
        }
      }
    }
    await S.frames(1);
  }
  const rows = [...track.values()].map((r) => ({ id: r.id, kind: r.kind, model: r.model, samples: r.samples, worstDeg: +r.worst.toFixed(2), worstAt: r.worstAt, maxYawDeg: +r.maxYaw.toFixed(1), maxSteerDeg: +r.maxSteer.toFixed(1), from: +r.passedFrom.toFixed(1), to: +r.ahead.toFixed(1), heldEnd: r.held, signal: r.yawT === null ? null : { side: r.indSide === -1 ? 'left' : r.indSide === 1 ? 'right' : 'none', leadS: r.indT === null ? null : +(r.yawT - r.indT).toFixed(2), seenFromS: +(r.yawT - r.seenT).toFixed(2), tries: r.tries || 0 }, speedEnd: +(r.speedEnd || 0).toFixed(2), pieces: [...r.pieces] }));
  const passers = rows.filter((r) => r.maxYawDeg > 1 && r.to > 0 && r.from < r.to);
  const turned = rows.filter((r) => r.maxYawDeg > 1);
  const worstAll = rows.reduce((m, r) => Math.max(m, r.worstDeg), 0);
  const odd = rows.filter((r) => (r.maxYawDeg > 1 || r.worstDeg > 5) && !passers.includes(r));
  for (const p of passers) S.log('pass signal', { id: p.id, kind: p.kind, ...p.signal });
  tries.push({ attempt, pick: pick.id, near: rows.length, passers, odd, turnedWorstDeg: turned.reduce((m, r) => Math.max(m, r.worstDeg), 0), worstAllDeg: worstAll, standSlideM: +standSlide.toFixed(3), playerDepthM: +deepest.toFixed(3), playerMovedM: +pushed.toFixed(3), shots });
  S.log('try', tries[tries.length - 1]);
  if (!passers.length) best = null;
}
const last = tries[tries.length - 1] || {};
const passers = last.passers || [];
const out = { tries, best, indOff: !!((await D.traffic('info')).indicators || {}).off };
need(passers.length > 0, `no traffic body turned off its lane to pass the stopped player in ${tries.length} tries`);
for (const p of passers) {
  need(p.worstDeg < 5, `${p.kind} ${p.id} faced ${p.worstDeg} degrees off its path (5 at most) at ${JSON.stringify(p.worstAt)}`);
  // P2-634: a passer seen for over 2 s before it pulled out signalled 1 to 2 s before it (the signal itself starts 1.3 s
  // before; a passer that came into view already signalling is printed, not judged)
  if (p.signal && p.signal.seenFromS > 2 && !out.indOff) need(p.signal.leadS !== null && p.signal.leadS >= 0.9 && p.signal.leadS <= 2.2, `${p.kind} ${p.id} signalled ${p.signal.leadS} s before its pass (1 to 2 s)`);
  need(p.maxSteerDeg > 2 || p.kind === 'two_wheeler', `${p.kind} ${p.id} turned ${p.maxYawDeg} degrees with its front wheels at ${p.maxSteerDeg} degrees at most`);
}
need((last.turnedWorstDeg ?? 0) < 5, `a body that turned off its lane near the player faced ${last.turnedWorstDeg} degrees off its path (5 at most)`);
need((last.playerDepthM ?? 0) <= 0.05, `a traffic body went ${last.playerDepthM} m into the player's car`);
need((last.standSlideM ?? 0) <= 0.003, `a standing body near the player moved ${last.standSlideM} m sideways`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
