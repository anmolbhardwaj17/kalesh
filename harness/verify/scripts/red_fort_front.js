// P2-311: the Red Fort's front from the forecourt, close and wide (harness/design/OWNER_EYE.md "Close range counts
// for landmarks too": 1 to 3 m and 10 m; the task's wide shot of the fort in the city). World metres, the frame of
// golden_pd01_views.js. Each view: [name, camera x, z, height over the ground, target x, z, target height]. The player
// waits 14 m behind the camera, out of frame. Shots rf_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=15&people=on" --hud off --zone PD-01 --script harness/verify/scripts/red_fort_front.js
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
  // the flag on the gate's roof from 15 m (a camera no player reaches: a check of the cloth and its folds)
  ['rf_flag_15m', 1506.0, -4312.0, 41.0, 1523.0, -4299.0, 41.5],
  // the fort in the city: high over the Chowk, the crossing, the forecourt and the fort with its wall
  ['rf_wide', 1235.6, -4352.0, 95.0, 1500.0, -4296.0, 10.0],
  // round 2: the gate over the barbican from 45 m out on the forecourt, at eye level (the verifier's 30 to 60 m view)
  ['rf_gate_mid', 1421.0, -4299.0, 1.7, 1518.0, -4299.0, 16.0],
  // the dry moat north of the barbican: from its lawn edge down into it and along the wall to the barbican's bastion,
  // and its parapet at 2 m
  ['rf_moat_edge', 1491.3, -4410.1, 1.7, 1511.3, -4355.1, -6.0],
  ['rf_moat_parapet_2m', 1493.3, -4390.1, 1.6, 1496.3, -4388.1, 0.5],
  // the moat from 35 m over its lawn, down onto the bed, the wall and the barbican's north end (a check of the cut)
  ['rf_moat_over', 1470.0, -4420.0, 35.0, 1512.0, -4370.0, -8.0],
  // down into the moat from its parapet: the bed, the wall's foot and the retaining wall's face
  ['rf_moat_down', 1501.0, -4400.0, 3.5, 1512.0, -4396.0, -11.0],
  // standing on the moat's bed (12 m under the lawn): the wall's foot and the retaining wall's face
  ['rf_moat_bed_wall', 1507.0, -4404.0, -10.3, 1519.5, -4398.0, -8.5],
  ['rf_moat_bed_retain', 1510.0, -4404.0, -10.3, 1497.0, -4398.0, -6.0],
  // the barbican's floodlights on the forecourt at 2 m (lit at night)
  ['rf_flood_2m', 1455.0, -4283.0, 1.6, 1459.0, -4279.0, 0.4],
  // a lodge on the open ground south of the forecourt at 3 m
  ['rf_lodge_3m', 1439.3, -4235.1, 1.7, 1439.3, -4228.1, 1.8],
  // P2-316: a lodge window at 3 m on a sunlit face (sill, casements, glass, bars), and the barbican at 30 m on the
  // forecourt (the stone's colour and wear at the critic's 2, 10 and 30 m)
  ['rf_lodge_win_3m', 1440.7, -4225.6, 1.7, 1440.9, -4228.6, 1.9],
  // (round 2: 30 m to the face along the view; it stood 34 m off)
  ['rf_barbican_30m', 1442.1, -4293.0, 1.7, 1472.0, -4300.0, 7.0],
  // the barricade line's opening at 10 m, with the crowd (shoot with people=on)
  ['rf_opening_10m', 1345.0, -4296.0, 1.7, 1356.0, -4308.0, 1.0],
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
  // (the people of a zone wake when the camera comes near: give them time to walk in)
  await S.waitSim(name.startsWith('rf_opening') || name === 'rf_barricade_2m' ? 8 : 2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  S.log(`${name}: player y ${y.toFixed(2)}`);
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
