// P2-441 and P2-430: the Red Fort's night views (its floods, their glare, the light they spill at the walls' feet). Each
// view: [name, camera x, z, height over the ground, target x, z, target height over the ground]. Shots fn_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2441_fort_night.js
//      [--params '{"only":["fn_gate_plaza"]}']; with "pose": true it stages the first view of `only` and leaves the camera
//      there (a look proof pose, harness/look_proof/poses.json, P2-441 round 2)
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = 1749.26;
const FZ = -4260.08;
const K = (x, z) => [FX + x, FZ + z];
const V = (name, c, h, t, th) => [name, ...K(c[0], c[1]), h, ...K(t[0], t[1]), th];
const VIEWS = [
  // the fort front from the forecourt: the Lahori Gate and the wall north of it, and a gate flood looked into from 9 and 16 m
  ['fn_gate_plaza', 1430.0, -4318.0, 1.7, 1523.0, -4299.0, 16.0],
  ['fn_wall_north', 1440.0, -4360.0, 1.7, 1505.0, -4420.0, 8.0],
  ['fn_flood_9m', 1466.0, -4296.0, 1.6, 1459.0, -4302.6, 0.4],
  ['fn_flood_16m', 1471.0, -4290.0, 1.7, 1459.0, -4302.6, 0.4],
  // the owner's view (2026-11-26 screenshot 32): 31 m over the west wall, looking east inside
  ['fn_owner_32', 1667.0, -4328.0, 31.0, 1767.0, -4328.0, 5.0],
  // inside: the Diwan-i-Aam across its lawn, a museum barrack at 40 m
  V('fn_diwan_45m', [72, -19], 1.7, [134, -19], 6.0),
  V('fn_barrack_40m', [42, -148], 1.7, [100, -116], 8.0),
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
  await S.waitSim(2);
  out.views[name] = { camera: D.state().camera };
  if (P.pose) return S.ok({ pose: name });
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
S.log('FORTNIGHT', out);
return S.ok({ views: Object.keys(out.views) });
