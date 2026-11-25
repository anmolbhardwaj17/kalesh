// P2-275: the fort side and the Lal Mandir of the golden street (PD-01) at close range (VERIFY.md "Severity rule": 1.5
// to 3 m on foot, landmarks at 1 to 3 m and 10 m) and from the walk: the brown iron fence on its red plinth along the
// Lal Qila ground (blueprint golden F3, Street View 06), the forecourt kerb where the Lahori Gate flags meet the
// southbound road (F4), the open ground and the metro lodge north of the forecourt (the south drive), the Jain Lal
// Mandir's front on the Chowk and its red railing on the road (M6, Street View 02). Same frame as golden_pd01_views.js
// (world metres, compass heading, eye `h` m over the ground, looking `ahead` m forward and `down` m below the eye).
// P2-307: the eye height is read at the camera's own spot (stream('probe'): the drawn surface under the eye), not at the
// player 14 m behind it, so a view on the moat edge, the plinth or the raised walk keeps `h` m over its own ground.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_fortedge.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  // [name, x, z, heading, eye m, ahead m, down m]
  // the fence of the Lal Qila ground from the east walk: along it at 10 m, and its plinth and bars at 2 m
  ['fe_fence_walk', 1338.6, -4232.0, 175, 1.6, 30, 0.6],
  ['fe_fence_close', 1338.4, -4215.0, 95, 1.6, 2.2, 0.9],
  // the forecourt kerb: from the flags across to the road at 3 m, and along the edge
  // (the kerb face looks at the road: seen from the kerb lane, 2.5 m off)
  ['fe_kerb_close', 1346.0, -4309.0, 85, 1.6, 2.5, 1.4],
  ['fe_kerb_along', 1351.0, -4325.0, 355, 1.6, 12.0, 1.2],
  // north of the forecourt: the open ground and the lodge from the east walk at 10 m and 2 m
  ['fe_north_walk', 1356.5, -4360.0, 0, 1.6, 30, 0.6],
  ['fe_lodge_close', 1356.0, -4398.0, 80, 1.6, 2.5, 0.5],
  // the Lal Mandir: its front on the Chowk at 10 m and 2.5 m, and its railing on the road from the market walk
  ['fe_mandir_chowk', 1278.0, -4312.0, 160, 1.6, 12, -4],
  ['fe_mandir_close', 1276.0, -4304.5, 175, 1.6, 2.5, 0.2],
  ['fe_mandir_road', 1325.0, -4276.0, 265, 1.6, 20, -3],
];
const only = P.only || null;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light };
// the drawn ground under (x, z), else its collider, else null (the probe sees the ring once it is attached)
async function groundY(x, z) {
  const p = await D.stream('probe', { x, z });
  if (p && p.drawn) return p.drawnY;
  if (p && p.hit) return p.colliderY;
  return null;
}
for (const [name, x, z, heading, h, ahead, down] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const gy = await groundY(x, z);
  if (gy === null) return S.failed(`${name}: no ground under the camera at ${x}, ${z}`, out);
  await D.setCamera({ pos: [x, gy + h, z], target: [x + fx * ahead, gy + h - down, z + fz * ahead] });
  await S.waitSim(2);
  out[name] = { ground: Math.round(gy * 100) / 100, player: Math.round(D.state().player.pos[1] * 100) / 100, eye: Math.round((gy + h) * 100) / 100 };
  S.log(`EYE ${name}: ground ${out[name].ground} m under the camera, eye ${h} m over it (the player 14 m behind stands at ${out[name].player})`);
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
