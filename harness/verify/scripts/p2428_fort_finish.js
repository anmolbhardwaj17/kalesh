// P2-428: the Red Fort finish (follow-up of P2-422). The views the task's criteria name: the Chhatta Chowk's street and
// a shop at 2 m (goods, lettered boards, the vault lit only by its bay lamps at night), the Naubat Khana at 35 m and
// 3 m (its face lit by a visible source at night), the Diwan-i-Aam at 3 m (near stone saturation), the Lahori Gate from
// the plaza (11:00 hue against the 2025-02-15 09:37 morning photo), the Moti Masjid's red walls (owner shot 30, night
// flood saturation) and the fort in the city from 80 m up. World metres; the fort's kit frame is world minus
// (1749.26, -4260.08). Each view: [name, camera x, z, height over the ground, target x, z, target height]. The player
// waits 14 m behind the camera, out of frame. Shots fa_<view>_<light><tag>.
// Use: node harness/bin/shoot.mjs --query "time=11" --hud off --script harness/verify/scripts/p2428_fort_finish.js
//      [--params '{"only":["fa_chhatta_street"],"tag":"_before"}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = 1749.26;
const FZ = -4260.08;
const K = (x, z) => [FX + x, FZ + z];
const V = (name, c, h, t, th) => [name, ...K(c[0], c[1]), h, ...K(t[0], t[1]), th];
const VIEWS = [
  V('fa_chhatta_street', [-206, -38], 1.7, [-170, -38], 4.0),
  V('fa_chhatta_shop_2m', [-188, -39.5], 1.6, [-188, -42.5], 1.6),
  V('fa_naubat_35m', [-34, -27], 1.7, [1, -27], 9.0),
  V('fa_naubat_3m', [-11, -24], 1.7, [-7, -27], 4.0),
  V('fa_diwan_3m', [113, -28], 1.7, [121, -21], 3.5),
  ['fa_gate_plaza', 1430.0, -4318.0, 1.7, 1523.0, -4299.0, 16.0],
  V('fa_own30', [214, -112], 11.0, [246, -232], 4.0),
  V('fa_wide', [-370, 150], 80.0, [60, -110], 0.0),
];
const only = P.only || null;
const tag = P.tag || '';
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
