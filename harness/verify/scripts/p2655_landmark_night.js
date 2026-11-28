// P2-655: the landmarks at night, the owner's three views of 2026-11-28 (harness/reports/owner/2026-11-28_*.png) and
// the close views of the same lights. Each view: [name, camera x, z, height over the ground, target x, z, target height
// over the ground]. Shots ln_<view>_<light>. The far view also logs the skyline haze against the city's fog
// (city('kit', {hazeAt})) at 0.5 to 3 km.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2655_landmark_night.js
//      [--params '{"only":["ln_lal_mandir_23m"], "perf": true}'] (perf: 4 s of frame times at the two owner views)
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
// the Red Fort's frame (its landmark origin) and the Lal Mandir's (sri_digambar_lal_jain_temple_way_265824666)
const FX = 1749.26;
const FZ = -4260.08;
const TX = 1274.1;
const TZ = -4280.77;
const VIEWS = [
  // owner 1: the Lal Mandir from 23 m up over the street east of it
  ['ln_lal_mandir_23m', TX + 56, TZ + 52, 23.0, TX, TZ, 12.0],
  // the spires at about 12 m, from over the terrace's front
  ['ln_spire_12m', TX + 22, TZ + 6, 15.0, TX, TZ, 18.0],
  // owner 2: the Diwan-i-Aam from 20 m up, off its front's north end
  ['ln_diwan_20m', FX + 92, FZ - 52, 20.0, FX + 134, FZ - 19, 3.0],
  // the Diwan-i-Aam across its lawn at eye level, and its arcade at 3 m
  ['ln_diwan_45m', FX + 72, FZ - 19, 1.7, FX + 134, FZ - 19, 6.0],
  ['ln_diwan_3m', FX + 113, FZ - 28, 1.7, FX + 121, FZ - 21, 3.5],
  // owner 3: from 77 m over the fort's inside looking west, the Lal Mandir and Jama Masjid far off
  ['ln_far_77m', FX + 70, FZ - 40, 77.0, 1220.0, -4140.0, 10.0],
];
const only = P.only || null;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const dx = tx - x;
  const dz = tz - z;
  const l = Math.hypot(dx, dz) || 1;
  await D.teleport([x - (dx / l) * 14, 0, z - (dz / l) * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  const g = await D.stream('probe', { x: tx, z: tz });
  const ty = ((g && (g.result || g).drawnY) ?? y) + th;
  await D.setCamera({ pos: [x, y + h, z], target: [tx, ty, tz] });
  await S.waitSim(3);
  out.views[name] = { camera: D.state().camera };
  if (name === 'ln_far_77m') {
    const k = await D.city('kit', { hazeAt: [[500, 77], [1000, 77], [2000, 77], [3000, 77]] });
    out.views[name].haze = (k.result || k).haze;
  }
  await S.shot(`${name}_${light}`);
  if (P.perf && (name === 'ln_diwan_20m' || name === 'ln_lal_mandir_23m')) {
    const pf = await D.perf(4000);
    out.views[name].perf = { p95FrameMs: pf.p95FrameMs, cpuP95: pf.cpuMs && pf.cpuMs.p95, gpuP95: pf.gpuMs && pf.gpuMs.p95, drawCalls: pf.drawCalls };
  }
}
await D.setCamera(null);
S.log('LANDMARKNIGHT', out);
return S.ok({ views: Object.keys(out.views) });
