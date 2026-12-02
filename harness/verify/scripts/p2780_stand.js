// P2-780: the auto stand in the fixed view pd01_stand (harness/data/zone_views.json, GOLDEN_STREET.md section 7) in
// the light the game is started with. The zone pd01 runs (seed 7) and settles; the view is staged through zone_views.js
// and held; it counts the rank's autos the camera sees (traffic('seen'), a clear ray to each box) and lists the street
// props' pool lights lit now (stream('dressing', {lights})). Per seen rank auto it answers three screen points (1280 x
// 720) for the luma read of tools/look/rank_luma.mjs: the roof (1.7 m up), the rank's ground on the camera side (1.1 m
// toward the road from the auto's middle, between it and the pipe rail) and the road beside it (4.5 m toward the road,
// the kerb lane). Shot: pd01_stand_p2780_<light>. Then, unless close is false, close views of the stand lamp nearest
// the camera: its foot from 1.6 m (eye 1.5 m) and the lamp from 3 m and 10 m (pd01_standlamp_<tag>_<light>).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/p2780_stand.js > out.txt
//      node tools/look/rank_luma.mjs out.txt
// params: {seed (7), settleS (30), close (true)}. Read only: nothing moves but the camera and the player.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const W = 1280;
const H = 720;
// world x = km x * 1000 + 621.6, z = -(km y * 1000) + 467.2 (zone_views.js); the stand lamps of dressing.json
const LAMPS = { tail: [0.71655 * 1000 + 621.6, -(4.6785 * 1000) + 467.2], mid: [0.71575 * 1000 + 621.6, -(4.6572 * 1000) + 467.2], head: [0.71408 * 1000 + 621.6, -(4.6445 * 1000) + 467.2] };

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
D.hud(false);
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
await S.waitSim(P.settleS || 30);
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';

function project(cam, p) {
  const f = cam.dir;
  const fl = Math.hypot(f[0], f[1], f[2]);
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl];
  let r = [-fw[2], 0, fw[0]];
  const rl = Math.hypot(r[0], r[2]);
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2], r[0] * fw[1] - r[1] * fw[0]];
  const d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
  const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2];
  if (z < 0.5) return null;
  const t = Math.tan((((cam.fov || 70) * Math.PI) / 180) * 0.5);
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * (W / H));
  const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  const px = (x * 0.5 + 0.5) * W;
  const py = (0.5 - y * 0.5) * H;
  if (px < 6 || px > W - 6 || py < 6 || py > H - 6) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}

const staged = await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: ['pd01_stand'], pose: true });
if (!staged || staged.ok === false) return S.failed('pd01_stand: the view did not stage', staged);
await D.hold({ at: D.clock().t });
const out = { light, hour };
try {
  await D.frames(12);
  const cam = D.state().camera;
  const seen = await D.traffic('seen', { reach: 120, kinds: ['auto'], dressing: false });
  const parked = (seen.list || []).filter((p) => p.kind === 'auto');
  const life = await D.traffic('life', { zone: 'pd01', kind: 'auto' });
  const rank = ((life && life.list) || []).filter((p) => Math.hypot(p[0] - 1335.3, p[1] + 4189.7) < 24);
  const lights = await D.stream('dressing', { lights: true });
  const lit = ((lights && (lights.result || lights).lit) || []);
  // the rank's line runs from its head (south) to its tail; the road lies to its west (camera side)
  const surf = await D.city('surface', { points: rank.map((p) => [p[0], p[1]]) });
  const samples = [];
  rank.forEach((p, i) => {
    const s = surf[i] || {};
    const gy = Number.isFinite(s.drawnY) ? s.drawnY : Number.isFinite(s.colliderY) ? s.colliderY : 0;
    const roof = project(cam, [p[0], gy + 1.7, p[1]]);
    const ground = project(cam, [p[0] - 1.1, gy + 0.02, p[1]]);
    const road = project(cam, [p[0] - 4.5, gy - 0.1, p[1]]);
    samples.push({ at: [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], roof, ground, road });
  });
  const near = lit.filter((h) => Object.values(LAMPS).some((l) => Math.hypot(h[0] - l[0], h[2] - l[1]) < 2));
  out.view = { shot: `pd01_stand_p2780_${light}`, cam: { pos: cam.pos, dir: cam.dir, fov: cam.fov }, autosSeen: parked.length, rankAutos: rank.length, seenHidden: seen.hidden, lit: lit.length, standHeadsLit: near.length, litAt: lit, samples };
  S.log(`RANK ${light}: autos seen ${parked.length} (rank autos of the zone near the stand ${rank.length}); pool lights lit ${lit.length}, stand lamp heads lit ${near.length}`);
  await S.shot(`pd01_stand_p2780_${light}`);
  S.log(`RANKLUMA ${JSON.stringify(out)}`);
  if (P.close !== false) {
    // the lamp nearest the view: its foot from 1.6 m, the lamp from 3 m and 10 m, from the road side (west)
    const [lx, lz] = LAMPS.mid;
    const s = (await D.city('surface', { points: [[lx, lz]] }))[0] || {};
    const gy = Number.isFinite(s.drawnY) ? s.drawnY : Number.isFinite(s.colliderY) ? s.colliderY : 0;
    await D.hold({ release: true });
    await D.teleport([lx - 12, 0, lz + 8]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 20, label: 'tiles at the stand lamp' });
    await D.hold({ at: D.clock().t });
    for (const [tag, pos, target] of [
      ['foot', [lx - 1.2, gy + 1.5, lz - 1.1], [lx, gy + 0.7, lz]],
      ['3m', [lx - 1.0, gy + 1.6, lz + 2.9], [lx, gy + 2.4, lz]],
      ['10m', [lx - 8.5, gy + 1.7, lz + 5.5], [lx, gy + 2.2, lz - 1.0]],
    ]) {
      await D.setCamera({ pos, target });
      await D.frames(10);
      await S.shot(`pd01_standlamp_${tag}_${light}`);
    }
  }
} finally {
  await D.hold({ release: true });
  await D.setCamera(null);
}
if (out.view.autosSeen < 5) return S.failed(`pd01_stand: ${out.view.autosSeen} rank autos seen, want 5 or more`, out);
return S.ok(out);
