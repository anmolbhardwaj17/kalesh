// P2-422: one red sandstone for every part of the Red Fort (owner 2026-11-26, his shots
// harness/design/reference/owner/2026-11-26_red_fort_colour_28..30.png: "the inner walls also have color differences
// ... Some is very bright orange, some is a little dull ... Let's see the color difference side by side."), and the
// Lahori Gate's face in the morning shade (criterion 1). His three views again (28: the gate from 30 m up in front of
// it; 29: a barrack and the Naubat Khana at 10 m up; 30: the Moti Masjid's red walls under its white domes beside the
// marble halls at 11 m up), the gate from the plaza at eye height and from 34 m up (P2-364's views), and the inside's
// red stone at walking range (the Naubat Khana at 3 m, the Diwan-i-Aam at 3 m). World metres; the fort's kit frame is
// world minus (1749.26, -4260.08). Each view: [name, camera x, z, height over the ground, target x, z, target height].
// Shots pc_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=11" --hud off --script harness/verify/scripts/p2422_fort_colour.js
//      [--params '{"only":["pc_gate_plaza"],"tag":"before"}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = 1749.26;
const FZ = -4260.08;
const K = (x, z) => [FX + x, FZ + z];
const V = (name, c, h, t, th) => [name, ...K(c[0], c[1]), h, ...K(t[0], t[1]), th];
const VIEWS = [
  // the Lahori Gate from the plaza at eye height and from 34 m up in front of it (P2-364 fi_gate_plaza, fi_gate_34m)
  ['pc_gate_plaza', 1430.0, -4318.0, 1.7, 1523.0, -4299.0, 16.0],
  ['pc_gate_34m', 1468.0, -4326.0, 34.0, 1523.0, -4299.0, 20.0],
  // owner 28: the gate over its barbican from 30 m up, the wall running off to the right
  ['pc_own28', 1452.0, -4352.0, 30.0, 1540.0, -4290.0, 14.0],
  // owner 29: a barrack on the left, the Naubat Khana's red face ahead, the Diwan-i-Aam's arcade to its right
  V('pc_own29', [-60, 62], 10.0, [1, -27], 6.0),
  // owner 30: the Moti Masjid's red walls under its white domes on the left, the marble halls on the right
  V('pc_own30', [214, -112], 11.0, [246, -232], 4.0),
  // the inside's red stone at walking range
  V('pc_naubat_3m', [-11, -24], 1.7, [-7, -27], 4.0),
  V('pc_diwan_3m', [113, -28], 1.7, [121, -21], 3.5),
];
const only = P.only || null;
const tag = P.tag ? `_${P.tag}` : '';
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? `t${Math.round(hour)}` : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour };
const stage = async (name, x, z, h, tx, tz, th) => {
  const dx = tx - x;
  const dz = tz - z;
  const len = Math.hypot(dx, dz) || 1;
  const ok = await D.teleport([x - (dx / len) * 14, 0, z - (dz / len) * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  let kit = await D.city('kit');
  for (let i = 0; i < 60 && !kit.ready; i++) {
    await S.waitSim(0.5);
    kit = await D.city('kit');
  }
  const surf = (await D.city('surface', { points: [[x, z]] }))[0];
  const y = surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [tx, y + th, tz] });
  await S.waitSim(2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  await S.shot(`${name}_${light}${tag}`);
};
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await stage(name, x, z, h, tx, tz, th);
}
await D.setCamera(null);
const kit = await D.city('kit');
out.levels = kit.landmarks.filter((l) => l.id.startsWith('red_fort')).map((l) => [l.id, l.level]);
return S.ok(out);
