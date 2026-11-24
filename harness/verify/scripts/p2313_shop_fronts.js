// P2-313 views of the Chandni Chowk shop fronts on the raised walk: open by day with their goods at the step, shut at
// night but for the late trades. Shots p13<tag>_<view>, tag from the params ({"tag": "d"} by day, "n" at night).
// Use: shoot.mjs --query "time=15" --hud off --script <this> --params '{"tag":"d"}'   (time=22 with tag "n")
// The views: along the south walk (x 1259 to 1289, fronts at z -4327.5), a cloth shop and its rail from 2 and 3 m, the
// fronts round the Lal Mandir court (the owner's P2-310 view p10_walk_front: they stood shut), and the street from
// over the Red Fort crossing with its neighbours; round 2 adds the rack and cartons at 1 to 1.5 m and a kiosk. Eye heights are read from the ground (the walk's collider), never
// written down.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'd';
const only = P.only ? String(P.only).split(',') : null;
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  ['walk_front', 1288.0, -4323.0, 1274.0, -4326.6, 1.6, 0.8],
  ['walk_along', 1286.0, -4326.0, 1270.0, -4325.8, 1.75, 1.0],
  ['shop_2m', 1282.0, -4324.6, 1282.0, -4327.0, 1.6, 1.0],
  ['shop_3m', 1290.2, -4324.4, 1288.0, -4327.0, 1.65, 1.0],
  ['court_front', 1305.6, -4323.3, 1298.8, -4342.1, 1.6, 1.6],
  ['court_close', 1303.4, -4331.0, 1300.4, -4331.5, 1.6, 1.0],
  ['street_west', 1296.0, -4318.0, 1200.0, -4322.0, 1.7, 1.6],
  ['wide_city', 1360.0, -4290.0, 1150.0, -4330.0, 38.0, 0.0],
  // (round 2) the goods at walk-up range, and a sandstone kiosk on the walk's edge (open by day)
  ['rack_1m', 1288.0, -4325.9, 1287.3, -4327.4, 1.55, 1.1],
  ['cartons_1m', 1285.6, -4325.9, 1284.6, -4327.4, 1.5, 0.6],
  ['sari_1m', 1288.5, -4325.8, 1288.9, -4327.4, 1.6, 1.65],
  ['rack_top', 1287.2, -4325.7, 1287.3, -4327.4, 1.7, 1.75],
  ['kiosk_3m', 1265.3, -4319.0, 1265.3, -4322.4, 1.6, 1.2],
  ['kiosk_1m', 1264.8, -4320.3, 1265.3, -4321.9, 1.6, 1.3],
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
  const ty = await groundAt(tx, tz, base);
  await D.setCamera({ pos: [x, y + eh, z], target: [tx, (name === 'wide_city' ? ty : y) + th, tz] });
  await S.waitSim(2);
  await S.shot(`p13${tag}_${name}`);
  log.push(`${name} ground ${y.toFixed(2)}`);
}
await D.setCamera(null);
return { ok: true, log };
