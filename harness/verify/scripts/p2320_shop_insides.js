// P2-320 views of the Chandni Chowk shop insides and awnings, at the owner's spots of 2026-11-24
// (harness/design/reference/owner/2026-11-24_shops: interior_slopes_a, b, c and awning_tops_weird), plus the P2-313
// round 2 views where the room smeared at a slant (cartons_1m, sari_1m, oblique_1m5) and close looks at the awning from
// the side and below. Shots p20<tag>_<view>, tag from the params ({"tag": "d"} by day).
// Use: shoot.mjs --query "time=15" --hud off --script <this> --params '{"tag":"d"}'  (add "only":"a,b" for some views)
// The south walk's fronts stand at z -4327.5 facing south (+Z), from x 1259 to 1300. Eye heights are read from the
// ground (the walk's collider), never written down.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'd';
const only = P.only ? String(P.only).split(',') : null;
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  // owner a: a third person camera 2.5 m off the fronts, looking east along them into a cloth shop at a slant
  ['own_a', 1276.0, -4323.6, 1283.0, -4327.6, 2.1, 1.1],
  // owner b: closer and steeper, over the shoulder, the room at about 40 degrees
  ['own_b', 1281.5, -4324.4, 1286.0, -4327.8, 2.2, 0.9],
  // owner c: square on from the kerb side of the walk, 4.5 m out
  ['own_c', 1283.0, -4322.6, 1283.0, -4327.6, 2.0, 1.4],
  // owner awning: low, from the walk 6 m along, the awning tops and their brackets against the wall
  ['own_awning', 1270.0, -4322.4, 1282.0, -4327.0, 1.7, 2.7],
  // the awning from the side (its end) and from below at the step
  ['awning_side', 1279.0, -4325.6, 1283.0, -4326.9, 1.9, 2.6],
  ['awning_below', 1284.0, -4324.6, 1284.6, -4326.8, 1.6, 2.75],
  // the P2-313 round 2 slant views at 1 to 1.5 m
  ['cartons_1m', 1285.6, -4325.9, 1284.6, -4327.4, 1.5, 0.6],
  ['sari_1m', 1288.5, -4325.8, 1288.9, -4327.4, 1.6, 1.65],
  ['oblique_1m5', 1280.0, -4326.0, 1283.5, -4327.6, 1.6, 1.2],
  // straight in at 1.5 and 6 m (floor level, verticals)
  ['front_1m5', 1283.0, -4326.0, 1283.0, -4330.0, 1.6, 1.0],
  ['front_6m', 1283.0, -4321.5, 1283.0, -4327.5, 1.65, 1.2],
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
  // the player waits on the open Chowk east of the views, out of frame (a teleport into the row lands on a roof)
  await D.teleport([1318, 0, -4316]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  await S.waitSim(0.5);
  const base = D.state().player.pos[1];
  const y = await groundAt(x, z, base);
  await D.setCamera({ pos: [x, y + eh, z], target: [tx, y + th, tz] });
  await S.waitSim(2);
  await S.shot(`p20${tag}_${name}`);
  log.push(`${name} ground ${y.toFixed(2)}`);
}
await D.setCamera(null);
return { ok: true, log };
