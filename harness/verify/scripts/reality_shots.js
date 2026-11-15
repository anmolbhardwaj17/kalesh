// P2-069 reality match shots: every job of harness/data/reality_jobs.json (window.__scriptData, written by
// node harness/bin/reality.mjs jobs) shot alone (front, three quarter, close: tight framing where it stands) and in
// context at player height (2, 15 and 60 m). Day: all six views, <id>__<view>.png; night (params.night): q3, d2, d15
// and d60, <id>__<view>_night.png. A view whose camera stands in a building or under a deck, or whose line to the object
// is cut, turns round the object until it is clear (stream probe of the colliders; `moved` in the result lists the
// turns). The player waits behind the 60 m camera, out of every frame. Read by eye on the
// sheets (tools/reality/sheet.mjs); fails only when the city is not ready or a tile reports errors.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const J = window.__scriptData || {};
const night = !!P.night;
const views = night ? (J.nightViews || ['q3', 'd2', 'd15', 'd60']) : (J.dayViews || ['front', 'q3', 'close', 'd2', 'd15', 'd60']);
const only = Array.isArray(J.only) && J.only.length ? J.only : null;
const jobs = (J.jobs || []).filter((j) => !only || only.includes(j.id));
if (!jobs.length) return S.failed('no reality jobs: run node harness/bin/reality.mjs jobs');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const problems = [];
const done = [];
const moved = {};
// A camera spot is clear when nothing the colliders hold stands over it (a building, a deck) and the line to the
// target passes over every surface under it (stream probe: the highest collider under a point).
async function clear(pos, target) {
  const dist = Math.hypot(target[0] - pos[0], target[2] - pos[2]);
  // samples every 2.5 m over the first 15 m from the camera (a wall there fills the frame), every 8 m beyond;
  // stop 3 m short of the object: its own colliders are not in the way
  const at = [0];
  for (let d = 2.5; d < Math.min(15, dist - 3); d += 2.5) at.push(d);
  for (let d = 15; d < dist - 3; d += 8) at.push(d);
  for (const d of at) {
    const f = dist > 0 ? d / dist : 0;
    const x = pos[0] + (target[0] - pos[0]) * f;
    const y = pos[1] + (target[1] - pos[1]) * f;
    const z = pos[2] + (target[2] - pos[2]) * f;
    const p = await D.stream('probe', { x, z, y: y + 60 });
    if (p && p.hit && p.colliderY > y - (d === 0 ? 0.3 : 0.2)) return false;
  }
  return true;
}
// The pose itself when clear, else the first clear spot turned round the target at the same distance and height.
async function placed(pose) {
  if (await clear(pose.pos, pose.target)) return { pose, turn: 0 };
  const [tx, , tz] = pose.target;
  const dx = pose.pos[0] - tx, dz = pose.pos[2] - tz;
  for (const deg of [30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) {
    const a = (deg * Math.PI) / 180;
    const pos = [tx + dx * Math.cos(a) - dz * Math.sin(a), pose.pos[1], tz + dx * Math.sin(a) + dz * Math.cos(a)];
    if (await clear(pos, pose.target)) return { pose: { pos, target: pose.target }, turn: deg };
  }
  return { pose, turn: null };
}
for (const j of jobs) {
  await D.teleport(j.player);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 25, label: `${j.id}: tiles attached` });
  for (const v of views) {
    if (!j.views[v]) continue;
    // the close view stands inside the object's own reach on purpose; every other view looks for a clear spot
    const pick = v === 'close' ? { pose: j.views[v], turn: 0 } : await placed(j.views[v]);
    if (pick.turn) moved[`${j.id}__${v}`] = pick.turn;
    if (pick.turn === null) moved[`${j.id}__${v}`] = 'blocked';
    const pose = pick.pose;
    await D.setCamera({ pos: pose.pos, target: pose.target });
    await S.waitSim(v === views[0] ? 1.6 : 0.7);
    await S.shot(`${j.id}__${v}${night ? '_night' : ''}`);
  }
  done.push(j.id);
  S.progress(`${j.id} done (${done.length} of ${jobs.length})`);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), { done, moved }) : S.ok({ done, views, moved });
