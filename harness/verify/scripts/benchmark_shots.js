// P2-084 benchmark board shots: every job of harness/data/benchmark_jobs.json (window.__scriptData, written by
// node harness/bin/benchmark.mjs shoot) at its hour (the day clock pinned, the look relights live), the HUD off, the
// player waiting behind the camera. A job is {key, hour, pos, target, fov, ground, eyeH, player, pair, lead, settle}:
// ground poses stand the eye `eyeH` over the drawn ground (stream probe) and their target height is over that ground;
// a pair job takes a second shot with the camera 1 cm to the side (the flicker check: z-fighting patches flip); lead
// jobs (on foot, dressed as a lead, an upper body layer, the camera round them) run last. Shots: <key>.png and
// <key>__b.png. Works on old builds too (only hooks from before 2026-11-14: teleport, setCamera, timeOfDay, hud,
// stream probe, foot dress/stage/layer/info, hold). Read on the board sheets; fails only when the city is not ready.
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
const plain = jobs.filter((j) => !j.lead).sort((a, b) => a.hour - b.hour);
const leads = jobs.filter((j) => j.lead);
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
if (leads.length) {
  await D.setCamera(null);
  if (D.state().player.mode !== 'foot') {
    D.input('enter_exit', 1);
    await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the vehicle' });
    D.input('enter_exit', 0);
    await S.waitSim(1);
  }
  for (const j of leads) {
    const L = j.lead;
    await atHour(j.hour);
    await D.foot('dress', { look: L.look });
    if (L.at) await D.foot('stage', { x: L.at[0], z: L.at[1], h: L.h || 0 });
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
    const h = i.heading;
    const f = [Math.sin(h), -Math.cos(h)];
    const r = [Math.cos(h), Math.sin(h)];
    const d = { front: f, back: [-f[0], -f[1]], side: r, three: [(f[0] + r[0]) * 0.7071, (f[1] + r[1]) * 0.7071], back3: [(-f[0] + r[0]) * 0.7071, (-f[1] + r[1]) * 0.7071] }[L.dir || 'back'];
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
