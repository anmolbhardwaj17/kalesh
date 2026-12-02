// P2-775: a driver in every auto. The zone pd01 runs (seed 7) and settles, then two fixed views of PD-01
// (pd01_fortside_to_market and pd01_stand, harness/data/zone_views.json) are staged through zone_views.js and shot in
// the light the game is started with (<view>_autos_<light>). In each view it counts the moving traffic autos inside the
// camera's frustum within 120 m and how many draw a driver (traffic('info') rider), and the parked autos the camera
// sees (traffic('seen'), a clear ray to each box) with a driver in the seat; then the whole stand rank (every parked
// auto of the zone, traffic('life') list) with its driver share. Fails when a moving auto in view has no driver, or
// when the rank's driver share is outside 60 to 90 percent. Read only: nothing is moved but the camera and the player.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/auto_drivers_pd01.js
// params: {seed (7), settleS (40), views ([the two]), reach (120), close (true: two shots of the rank, close and 10 m)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const VIEWS = P.views || ['pd01_fortside_to_market', 'pd01_stand'];
const REACH = P.reach || 120;

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
D.hud(false);
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
await S.waitSim(P.settleS || 40);
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
// inside the camera's frustum (70 degree vertical fov, 16:9) and within reach
const inView = (cam, p) => {
  const f0 = cam.dir;
  const fl = Math.hypot(...f0);
  const f = f0.map((v) => v / fl);
  const d = [p[0] - cam.pos[0], p[1] + 0.9 - cam.pos[1], p[2] - cam.pos[2]];
  const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z <= 0.5 || Math.hypot(...d) > REACH) return false;
  let r = [-f[2], 0, f[0]];
  const rl = Math.hypot(r[0], r[2]) || 1;
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const tv = Math.tan((((cam.fov || 70) * Math.PI) / 180) / 2);
  const x = d[0] * r[0] + d[2] * r[2];
  const y = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  return Math.abs(x / z) <= tv * (16 / 9) && Math.abs(y / z) <= tv;
};
const out = { light, views: {} };
let empty = 0;
for (const name of VIEWS) {
  const staged = await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: [name], pose: true });
  if (!staged || staged.ok === false) return S.failed(`${name}: the view did not stage`, staged);
  await S.waitSim(1);
  const cam = D.state().camera;
  const info = await D.traffic('info');
  const autos = info.agents.filter((a) => a.kind === 'auto' && inView(cam, a.pos));
  const moving = autos.filter((a) => a.speed > 0.5);
  const driven = autos.filter((a) => a.rider);
  const all = info.agents.filter((a) => a.kind === 'auto');
  const seen = await D.traffic('seen', { reach: REACH, kinds: ['auto'], dressing: false });
  const parked = (seen.list || []).filter((p) => p.kind === 'auto');
  const parkedDriven = parked.filter((p) => p.driver === true).length;
  const v = { autosInView: autos.length, movingInView: moving.length, withDriver: driven.length, zoneAutos: all.length, zoneWithDriver: all.filter((a) => a.rider).length,
    parkedSeen: parked.length, parkedSeenDriver: parkedDriven, parkedHidden: seen.hidden };
  out.views[name] = v;
  empty += autos.length - driven.length;
  S.log(`AUTOS ${name} ${light}: traffic autos in view ${v.autosInView} (moving ${v.movingInView}), with a driver ${v.withDriver}; zone autos ${v.zoneAutos}, with a driver ${v.zoneWithDriver}; parked autos seen ${v.parkedSeen}, with a driver ${v.parkedSeenDriver}`);
  await S.shot(`${name}_autos_${light}`);
}
await D.setCamera(null);
const life = await D.traffic('life', { zone: 'pd01', kind: 'auto' });
const rank = (life && life.list) || [];
const withDriver = rank.filter((p) => p[2] === 1).length;
const share = rank.length ? withDriver / rank.length : 0;
out.rank = { autos: rank.length, withDriver, share: Math.round(share * 100) };
S.log(`RANK parked autos of the zone ${rank.length}, with a driver ${withDriver} (${out.rank.share} percent); ${JSON.stringify(rank)}`);
// a close look at the rank (P2-775): 3.4 m off the road side (west) of the nearest auto with a driver to the stand
// view's camera, and 10 m off along the rank, the sim held
const near = rank.filter((p) => p[2] === 1).sort((a, b) => Math.hypot(a[0] - 1323.5, a[1] + 4168.8) - Math.hypot(b[0] - 1323.5, b[1] + 4168.8))[0];
if (near && P.close !== false) {
  const s = (await D.city('surface', { points: [[near[0], near[1]]] }))[0] || {};
  const gy = Number.isFinite(s.colliderY) ? s.colliderY : Number.isFinite(s.drawnY) ? s.drawnY : D.state().player.pos[1];
  await D.teleport([near[0] - 14, 0, near[1] + 6]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 20, label: 'tiles at the rank' });
  await D.hold({ at: D.clock().t });
  try {
    for (const [tag, pos] of [['rank_close', [near[0] - 3.4, gy + 1.5, near[1]]], ['rank_10m', [near[0] - 6, gy + 1.6, near[1] + 9]]]) {
      await D.setCamera({ pos, target: [near[0], gy + 0.9, near[1]] });
      await D.frames(8);
      await S.shot(`pd01_${tag}_autos_${light}`);
    }
  } finally {
    await D.hold({ release: true });
    await D.setCamera(null);
  }
}
if (empty > 0) return S.failed(`${empty} traffic autos in view draw no driver`, out);
if (rank.length && (share < 0.6 || share > 0.9)) return S.failed(`the stand rank's driver share is ${out.rank.share} percent, not 60 to 90`, out);
return S.ok(out);
