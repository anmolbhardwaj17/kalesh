// P2-353 views of the electric poles and their cables on the golden street (market kerb and the lines across to the
// fort side): along the market footpath at eye level, across the road from the fort footpath, a pole's head from its
// foot (2.5 m), the driver's view up the northbound carriageway (the lines over the road) and a long view down the
// market kerb. Shots p53<tag>_<view>. Use: shoot.mjs --query "time=15" --hud off --script <this> --params '{"tag":"d"}'
// [only: "a,b"]. Eye heights are read from the ground (the walk's collider), never written down.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'd';
const only = P.only ? String(P.only).split(',') : null;
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  ['market_walk_n', 1311.6, -4201.5, 1319.6, -4246.0, 1.65, 4.6],
  ['market_walk_s', 1320.2, -4262.0, 1310.0, -4204.0, 1.65, 4.4],
  ['fort_across', 1335.8, -4203.0, 1324.0, -4224.0, 1.5, 6.0],
  ['cross_road', 1319.4, -4190.0, 1322.4, -4236.0, 1.5, 5.0],
  ['pole_head', 1313.6, -4223.2, 1315.7, -4225.2, 1.6, 7.4],
  ['road_north', 1326.6, -4176.0, 1330.0, -4246.0, 1.5, 4.2],
  ['pole_foot', 1317.4, -4226.4, 1315.7, -4225.2, 1.6, 0.9],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const groundAt = async (x, z, base) => {
  const r = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  const ys = [];
  if (r.drawn) ys.push(r.drawnY);
  if (r.hit) ys.push(r.colliderY);
  const y = ys.length ? Math.max(...ys) : base;
  return Math.abs(y - base) < 6 ? y : base;
};
const log = [];
for (const [name, x, z, tx, tz, eh, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  // the player waits on the fort footpath south of the views, out of frame
  await D.teleport([1350, 0, -4150]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  await S.waitSim(0.5);
  const base = D.state().player.pos[1];
  const y = await groundAt(x, z, base);
  const ty = await groundAt(tx, tz, base);
  await D.setCamera({ pos: [x, y + eh, z], target: [tx, ty + th, tz] });
  await S.waitSim(2);
  await S.shot(`p53${tag}_${name}`);
  log.push(`${name} ground ${y.toFixed(2)}`);
}
await D.setCamera(null);
return { ok: true, log };
