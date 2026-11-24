// P2-311: the Red Fort's front from the forecourt, close and wide (harness/design/OWNER_EYE.md "Close range counts
// for landmarks too": 1 to 3 m and 10 m; the task's wide shot of the fort in the city). World metres, the frame of
// golden_pd01_views.js. Each view: [name, camera x, z, height over the ground, target x, z, target height]. The player
// waits 14 m behind the camera, out of frame. Shots rf_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/red_fort_front.js
//      [--params '{"only":["rf_barbican_2m"]}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  // the barricade line's one opening at 2 m, looking east through it to the gate
  ['rf_barricade_2m', 1352.6, -4304.6, 1.6, 1356.0, -4308.6, 0.6],
  // the barbican's front wall at 2 m and 10 m, its south corner bastion at 10 m
  ['rf_barbican_2m', 1469.3, -4300.0, 1.7, 1472.4, -4301.0, 2.4],
  ['rf_barbican_10m', 1460.6, -4296.0, 1.7, 1472.4, -4302.0, 9.0],
  ['rf_bastion_10m', 1458.6, -4262.0, 1.7, 1470.1, -4268.4, 8.0],
  // the gate over the barbican from 60 m out, at a camera height a player on the bank of the moat cannot reach (a
  // check of the gate's parts: towers, iwan, gallery, minarets, flag)
  ['rf_gate_over', 1420.6, -4299.0, 30.0, 1518.3, -4299.0, 32.0],
  // the fort in the city: high over the Chowk, the crossing, the forecourt and the fort with its wall
  ['rf_wide', 1235.6, -4352.0, 95.0, 1500.0, -4296.0, 10.0],
];
const only = P.only || null;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour };
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const dx = tx - x;
  const dz = tz - z;
  const len = Math.hypot(dx, dz) || 1;
  const ok = await D.teleport([x - (dx / len) * 14, 0, z - (dz / len) * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [tx, y + th, tz] });
  await S.waitSim(2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
