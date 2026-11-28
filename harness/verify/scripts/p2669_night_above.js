// P2-669: the city at night from above, round 2. The owner's Fatehpuri 73 m view (P2-664,
// harness/reports/owner/2026-11-28_city_windows_night.png), lamp pools straight down (owner
// harness/reports/owner/2026-11-28_lamp_pools_from_above.png) and an old city gali straight down. Each view: [name,
// camera x, z, height over the ground, target x, z, target height over the ground]. Shots n69_<view>_<light>. Logs the
// street lamp rig's stats per view (state().time.live.streetLamps: lamps, wall bulbs, lit, decals) as N69.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2669_night_above.js
//      [--params '{"only":["n69_fatehpuri_73m"], "perf": true, "tag": "before", "trace": true}'] (trace: the rig's stats each second
//      for 8 s after the camera is set, as TRACE lines)
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = -8.6;
const FZ = -4310.0;
const BX = 187.0;
const BZ = -1403.0;
const VIEWS = [
  // (an eighth number: the ground's height there, so the camera does not ride on a roof the teleport lands on)
  ['n69_fatehpuri_73m', FX, FZ, 73.0, FX + 260, FZ + 40, 0.0, 215.99],
  // straight down (the target a hair off the plumb line so the camera has a heading)
  ['n69_lamps_down_45m', BX + 20, BZ - 40, 45.0, BX + 20.3, BZ - 40.6, 0.0],
  ['n69_lamps_down_94m', BX + 20, BZ - 40, 94.0, BX + 20.3, BZ - 40.6, 0.0],
  ['n69_lamps_94m', BX + 60, BZ + 60, 94.0, BX + 20, BZ - 40, 0.0],
  // the old city east of Fatehpuri straight down from 60 m and at 35 m looking into the blocks
  ['n69_gali_down_60m', FX + 140, FZ + 20, 60.0, FX + 140.3, FZ + 19.4, 0.0],
  ['n69_gali_35m', FX + 60, FZ - 10, 35.0, FX + 160, FZ + 30, 0.0],
];
const only = P.only || null;
const tag = P.tag ? `_${P.tag}` : '';
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
for (const [name, x, z, h, tx, tz, th, gy] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await D.teleport([x, 0, z]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = gy ?? D.state().player.pos[1];
  const g = await D.stream('probe', { x: tx, z: tz });
  const ty = ((g && (g.result || g).drawnY) ?? y) + th;
  await D.setCamera({ pos: [x, y + h, z], target: [tx, ty, tz] });
  await S.waitSim(4);
  if (P.trace) {
    for (let k = 0; k < 8; k++) {
      const L = D.state().time.live.streetLamps;
      S.log('TRACE', name, k, JSON.stringify({ lamps: L.lamps, wall: L.wall, high: L.high, lit: L.lit, decals: L.decals, near: L.near, inLane: L.inLane, ground: L.ground, blocked: L.blocked }));
      await S.waitSim(1);
    }
  }
  await S.until(() => D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 20, label: `${name}: view tiles attached` });
  await S.waitSim(2);
  const live = D.state().time && D.state().time.live ? D.state().time.live.streetLamps : null;
  out.views[name] = { camera: D.state().camera, lamps: live ? { lamps: live.lamps, wall: live.wall, lit: live.lit, decals: live.decals, high: live.high, spill: live.spill } : null };
  await S.shot(`${name}${tag}_${light}`);
  if (P.perf && (name === 'n69_fatehpuri_73m' || name === 'n69_lamps_94m')) {
    const pf = await D.perf(4000);
    out.views[name].perf = { p95FrameMs: pf.p95FrameMs, cpuP95: pf.cpuMs && pf.cpuMs.p95, drawCalls: pf.drawCalls };
  }
}
await D.setCamera(null);
S.log('N69', out);
return S.ok({ views: Object.keys(out.views) });
