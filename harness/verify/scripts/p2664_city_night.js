// P2-663 and P2-664: the city at night from above, the owner's three views of 2026-11-28
// (harness/reports/owner/2026-11-28_city_windows_night.png, _curtains_barakhambha.png, _lamp_pools_from_above.png) and
// close views of the same windows and lamps. Each view: [name, camera x, z, height over the ground, target x, z, target
// height over the ground]. Shots cn_<view>_<light>. Fatehpuri Masjid is about (-8.6, -4310) in world metres (fly place
// fatehpuri, the centre block's offset), the Barakhamba Road station about (187, -1403).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2664_city_night.js
//      [--params '{"only":["cn_fatehpuri_73m"], "perf": true, "regions": "<absolute dir>"}'] (perf: 4 s of frame
//      times at the owner views; regions: after each shot the region view of the same camera, game/debug/material_probe.gd
//      regionsPng: upright red, up-facing green, for the roof against wall luma, tools/look/roof_wall_luma.mjs)
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = -8.6;
const FZ = -4310.0;
const BX = 187.0;
const BZ = -1403.0;
const VIEWS = [
  // owner 1: 73 m up over Fatehpuri looking east along the old city's roofs
  ['cn_fatehpuri_73m', FX, FZ, 73.0, FX + 260, FZ + 40, 0.0],
  // owner 3: lamp pools from 94 m up, looking down at a lit arterial (Barakhamba Road: the owner's site 1 km from
  // Fatehpuri lies outside the streamed ring of this pose set; the fault is the same pool decal on every pole road)
  ['cn_lamps_94m', BX + 60, BZ + 60, 94.0, BX + 20, BZ - 40, 0.0],
  // the Chowk's lamps from 94 m (the old city's street seen from above)
  ['cn_chowk_94m', 700.0, -4250.0, 94.0, 760.0, -4300.0, 0.0],
  // owner 2: an office tower on Barakhambha Road at 34 m
  ['cn_barakhamba_34m', BX + 40, BZ + 30, 34.0, BX - 10, BZ - 5, 30.0],
  // a residential block of the old city at 25 m (homes' curtains)
  ['cn_homes_25m', 690.0, -4235.0, 20.0, 740.0, -4290.0, 10.0, 222.0],
];
const only = P.only || null;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
// (an eighth number: the ground's height there, so the camera does not ride on the roof the teleport lands on)
for (const [name, x, z, h, tx, tz, th, gy] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await D.teleport([x, 0, z]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = gy ?? D.state().player.pos[1];
  const g = await D.stream('probe', { x: tx, z: tz });
  const ty = ((g && (g.result || g).drawnY) ?? y) + th;
  await D.setCamera({ pos: [x, y + h, z], target: [tx, ty, tz] });
  await S.waitSim(4);
  await S.until(() => D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 20, label: `${name}: view tiles attached` });
  await S.waitSim(2);
  out.views[name] = { camera: D.state().camera };
  await S.shot(`${name}_${light}`);
  if (P.regions) {
    await D.city('materials', { regionsPng: `${P.regions}/${name}_${light}.png`, rangeM: 1500 });
  }
  if (P.perf && (name === 'cn_fatehpuri_73m' || name === 'cn_lamps_94m' || name === 'cn_barakhamba_34m')) {
    const pf = await D.perf(4000);
    out.views[name].perf = { p95FrameMs: pf.p95FrameMs, cpuP95: pf.cpuMs && pf.cpuMs.p95, gpuP95: pf.gpuMs && pf.gpuMs.p95, drawCalls: pf.drawCalls };
  }
}
await D.setCamera(null);
S.log('CITYNIGHT', out);
return S.ok({ views: Object.keys(out.views) });
