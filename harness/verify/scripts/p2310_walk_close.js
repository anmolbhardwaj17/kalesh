// P2-310 round 2 spot views of the Chowk's raised shop-front walk (south row, x 1259 to 1289, step at z -4324.9, the
// fronts at -4327.5): along it on the walk at eye height, down at its step and sett band at 2 m, and from the paving
// across its step. Shots p10r2_<view>. Use: shoot.mjs --query "time=15" --hud off --script <this>
const S = window.__sim;
const D = S.D;
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  ['walk_along', 1286.0, -4326.0, 1270.0, -4325.8, 1.75, 1.0],
  ['walk_close', 1284.0, -4326.4, 1282.0, -4325.2, 1.75, 0.0],
  ['walk_step', 1281.0, -4322.6, 1279.0, -4325.4, 1.6, 0.1],
  ['walk_front', 1288.0, -4323.0, 1274.0, -4326.6, 1.6, 0.8],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
for (const [name, x, z, tx, tz, eh, th] of VIEWS) {
  // the player waits on the open Chowk east of the views, out of frame (a teleport into the row lands on a roof)
  await D.teleport([1300, 0, -4318]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  // the walk's ground here (the plot pass's step points, game/world/tiles/plots/5_-18.json)
  const y = 217.72;
  await D.setCamera({ pos: [x, y + eh, z], target: [tx, y + th, tz] });
  await S.waitSim(2);
  await S.shot(`p10r2_${name}`);
}
await D.setCamera(null);
return { ok: true };
