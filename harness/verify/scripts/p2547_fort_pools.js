// P2-547 (owner 2026-11-27: "lights inside Redford look very fake ... ground just beneath it or next to it doesn't glow
// smoothly. Plus, these lights are expanding all where"): the Red Fort's ground floods at night, from the owner's fly
// view 16 m over the inner lawn by the Naubat Khana, and straight down over single pools (for the pool's ring profile,
// tools/look/pool_rings.mjs). Each view: [name, x, z, height over the ground, target x, z, target height]. A "down"
// view: [name, x, z, height] looks straight down (the shot's middle at x, z). Shots p2547_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2547_fort_pools.js
//      [--params '{"only":["owner_16"],"fittings":[x, z, r]}']; "fittings" logs the flood fittings within r m of x, z.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || [
  // the owner's screenshot (2026-11-27): 16 m over the lawn east of the Naubat Khana, looking north-west at its east face
  ['owner_16', 1792.0, -4318.0, 16.0, 1752.0, -4283.0, 0.0],
];
const DOWN = P.down || [];
const only = P.only || null;
const fov = P.fov || 50;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
const settle = async (name, x, z) => {
  await D.teleport([x, 0, z + 12]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 90, label: `${name}: tiles attached` });
};
const ground = async (x, z, fall) => {
  const g = await D.stream('probe', { x, z });
  return (g && (g.result || g).drawnY) ?? fall;
};
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await settle(name, x, z);
  const y = await ground(x, z, D.state().player.pos[1]);
  const ty = (await ground(tx, tz, y)) + th;
  await D.setCamera({ pos: [x, y + h, z], target: [tx, ty, tz] });
  await S.waitSim(2);
  out.views[name] = { camera: D.state().camera };
  await S.shot(`p2547_${name}_${light}`);
}
for (const [name, x, z, h] of DOWN) {
  if (only && !only.includes(name)) continue;
  await settle(name, x, z);
  const y = await ground(x, z, D.state().player.pos[1]);
  // straight down, the image's up toward -Z (north); fov vertical in degrees
  await D.setCamera({ pos: [x, y + h, z], target: [x, y, z - 0.001], fov });
  await S.waitSim(2);
  out.views[name] = { camera: D.state().camera, ground: y, h, fov };
  await S.shot(`p2547_${name}_${light}`);
}
if (P.fittings) {
  const [fx, fz, fr] = P.fittings;
  const r = await D.stream('lamps', { floods: true });
  const fl = (r && (r.result || r).floods) || {};
  const near = [];
  for (const id of Object.keys(fl)) {
    for (const f of fl[id].fittings) if (Math.hypot(f[0] - fx, f[2] - fz) <= fr) near.push([id, ...f]);
  }
  out.fittings = near;
}
await D.setCamera(null);
S.log('P2547', out);
return S.ok({ views: Object.keys(out.views), fittings: out.fittings ? out.fittings.length : 0 });
