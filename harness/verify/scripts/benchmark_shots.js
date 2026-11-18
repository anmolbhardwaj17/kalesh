// P2-084 benchmark board shots: every job of harness/data/benchmark_jobs.json (window.__scriptData, written by
// node harness/bin/benchmark.mjs shoot) at its hour (the day clock pinned, the look relights live), the HUD off, the
// player waiting behind the camera. A job is {key, hour, pos, target, fov, ground, eyeH, player, pair, lead, settle}:
// ground poses stand the eye `eyeH` over the drawn ground (stream probe) and their target height is over that ground;
// a pair job takes a second shot with the camera 1 cm to the side (the flicker check: z-fighting patches flip); ride
// jobs (the player in a chosen vehicle put at a spot, the camera round it or the game's chase camera) run after them,
// lead jobs (on foot, dressed as a lead, staged, an upper body layer, the camera round them) last. Shots: <key>.png and
// <key>__b.png. Works on old builds too (only hooks from before 2026-11-14: teleport with heading, setCamera,
// timeOfDay, hud, stream probe, vehicle use, foot dress/stage/layer/info, hold). Read on the board sheets; fails only
// when the city is not ready.
const S = window.__sim;
const D = S.D;
const J = window.__scriptData || {};
const only = Array.isArray(J.only) && J.only.length ? J.only : null;
const jobs = (J.jobs || []).filter((j) => !only || only.includes(j.key));
if (!jobs.length) return S.failed('no benchmark jobs: run node harness/bin/benchmark.mjs shoot');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const problems = [];
const done = [];
const ground = {};
async function groundY(x, z) {
  try {
    const p = await D.stream('probe', { x, z });
    if (p && p.drawn) return p.drawnY;
    if (p && p.hit) return p.colliderY;
  } catch (e) { /* older probe shapes: fall back to the player height */ }
  return null;
}
async function settle(label) {
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label });
}
let hour = null;
async function atHour(h) {
  if (hour === h) return;
  await D.timeOfDay({ hour: h, pin: true });
  hour = h;
  await S.waitSim(1);
}
async function take(j, pos, target) {
  await D.setCamera({ pos, target, ...(j.fov ? { fov: j.fov } : {}) });
  // street lamps and the near detail are placed round the camera after it moves
  await S.waitSim(j.settle || 2.5);
  if (j.pair) {
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
    await S.shot(j.key);
    const dx = target[0] - pos[0];
    const dz = target[2] - pos[2];
    const l = Math.hypot(dx, dz) || 1;
    await D.setCamera({ pos: [pos[0] - (dz / l) * 0.01, pos[1], pos[2] + (dx / l) * 0.01], target, ...(j.fov ? { fov: j.fov } : {}) });
    await S.frames(4);
    await S.shot(`${j.key}__b`);
    await D.hold({ release: true });
  } else await S.shot(j.key);
}
const plain = jobs.filter((j) => !j.lead && !j.ride).sort((a, b) => a.hour - b.hour);
const rides = jobs.filter((j) => j.ride).sort((a, b) => a.hour - b.hour);
const leads = jobs.filter((j) => j.lead);
// camera sides round a body facing compass heading h (radians): f forward, r its right (tools/benchmark/board.mjs RIDE_DIRS)
function side(dir, h) {
  const f = [Math.sin(h), -Math.cos(h)];
  const r = [Math.cos(h), Math.sin(h)];
  const k = 0.7071;
  return {
    front: f, back: [-f[0], -f[1]], side: r, side_l: [-r[0], -r[1]],
    three: [(f[0] + r[0]) * k, (f[1] + r[1]) * k], three_l: [(f[0] - r[0]) * k, (f[1] - r[1]) * k],
    back3: [(-f[0] + r[0]) * k, (-f[1] + r[1]) * k], back3_l: [(-f[0] - r[0]) * k, (-f[1] - r[1]) * k],
  }[dir || 'back'];
}
for (const j of plain) {
  await atHour(j.hour);
  await D.teleport(j.player);
  await settle(`${j.key}: tiles attached`);
  let pos = j.pos;
  let target = j.target;
  if (j.ground) {
    await S.waitSim(0.5);
    const y = await groundY(j.pos[0], j.pos[2]);
    const gy = y == null ? D.state().player.pos[1] : y;
    if (y == null) problems.push(`${j.key}: no ground under the eye`);
    ground[j.key] = Math.round(gy * 100) / 100;
    pos = [j.pos[0], gy + (j.eyeH || 1.65), j.pos[2]];
    target = [j.target[0], gy + (j.eyeH || 1.65) + j.target[1], j.target[2]];
  }
  await take(j, pos, target);
  done.push(j.key);
  S.progress(`${j.key} (${done.length} of ${jobs.length})`);
}
for (const j of rides) {
  const R = j.ride;
  await atHour(j.hour);
  await D.setCamera(null);
  if (D.state().player.mode === 'foot') {
    D.input('enter_exit', 1);
    await S.until(() => D.state().player.mode === 'vehicle', { sim: 6, label: `${j.key}: into the vehicle` });
    D.input('enter_exit', 0);
  }
  await D.vehicle('use', { id: R.use });
  const hd = ((R.heading || 0) * Math.PI) / 180;
  await D.teleport([R.at[0], D.state().player.pos[1], R.at[1], hd]);
  await settle(`${j.key}: tiles attached`);
  const y = await groundY(R.at[0], R.at[1]);
  if (y == null) problems.push(`${j.key}: no ground under the vehicle`);
  // lamps, the near detail and the chase camera settle round the vehicle
  await S.waitSim(j.settle || 2.5);
  if (R.chase) {
    await S.frames(3);
    await S.shot(j.key);
  } else {
    const p = D.state().player.pos;
    const d = side(R.dir || 'three', hd);
    await D.setCamera({ pos: [p[0] + d[0] * (R.dist || 4), p[1] + (R.y || 1.4), p[2] + d[1] * (R.dist || 4)], target: [p[0], p[1] + (R.ty || 0.7), p[2]], ...(j.fov ? { fov: j.fov } : {}) });
    await S.waitSim(1);
    await S.shot(j.key);
    await D.setCamera(null);
  }
  done.push(j.key);
  S.progress(`${j.key} (${done.length} of ${jobs.length})`);
}
if (leads.length) {
  await D.setCamera(null);
  // a lead with `at`: the vehicle is put there first (compass `h` degrees), the tiles attach, the lead gets out and walks
  // `away` seconds ahead (real inputs), so the vehicle they left is behind them and out of the frame
  const first = (leads.find((j) => j.lead.at) || {}).lead;
  if (first) {
    if (D.state().player.mode === 'foot') {
      D.input('enter_exit', 1);
      await S.until(() => D.state().player.mode === 'vehicle', { sim: 6, label: 'into the vehicle' });
      D.input('enter_exit', 0);
    }
    await D.teleport([first.at[0], 0, first.at[1], ((first.h || 0) * Math.PI) / 180]);
    await settle('lead spot: tiles attached');
    await S.waitSim(1);
  }
  if (D.state().player.mode !== 'foot') {
    D.input('enter_exit', 1);
    await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the vehicle' });
    D.input('enter_exit', 0);
    await S.waitSim(1);
  }
  if (first && first.away) {
    D.input('walk', true);
    D.input('move_y', 1);
    await S.waitSim(first.away);
    D.input('move_y', 0);
    D.input('walk', false);
    await S.waitSim(1);
  }
  for (const j of leads) {
    const L = j.lead;
    await atHour(j.hour);
    await D.foot('dress', { look: L.look });
    await S.waitSim(0.6);
    await D.foot('layer', { upper: L.upper || '', aim: false });
    if (L.walk) {
      D.input('walk', true);
      D.input('move_y', 1);
      await S.waitSim(L.walk);
    } else await S.waitSim(L.wait || 0.8);
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
    const i = await D.foot('info');
    const p = i.pos;
    const d = side(L.dir || 'back', i.heading);
    D.setCamera({ pos: [p[0] + d[0] * (L.dist || 2.2), p[1] + (L.y || 1.6), p[2] + d[1] * (L.dist || 2.2)], target: [p[0], p[1] + (L.ty || 1.2), p[2]] });
    await S.frames(3);
    await S.shot(j.key);
    D.setCamera(null);
    await S.frames(1);
    await D.hold({ release: true });
    D.input('move_y', 0);
    D.input('walk', false);
    await D.foot('layer', { upper: '', aim: false });
    done.push(j.key);
  }
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), { done, ground }) : S.ok({ done, ground });
