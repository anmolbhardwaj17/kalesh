// P2-348 views of the Chowk goods at walk-up range (the critic's 1 m and 3 m day shots): the cloth shop's rack and its
// saris, the cartons at a shop step and the sandstone kiosk's stock, plus the P2-313 walk front view. Shots
// p48<tag>_<view>. Use: shoot.mjs --query "time=15" --hud off --script <this> --params '{"tag":"d"}' [only: "a,b"]
// Eye heights are read from the ground (the walk's collider), never written down.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'd';
const only = P.only ? String(P.only).split(',') : null;
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  ['rack_1m', 1288.0, -4325.9, 1287.3, -4327.4, 1.55, 1.1],
  ['rack_3m', 1288.6, -4324.4, 1287.5, -4327.4, 1.6, 1.1],
  ['sari_1m', 1288.5, -4325.8, 1288.9, -4327.4, 1.6, 1.65],
  ['rack_top', 1287.2, -4325.7, 1287.3, -4327.4, 1.7, 1.75],
  ['cartons_1m', 1285.6, -4325.9, 1284.6, -4327.4, 1.5, 0.6],
  ['cartons_3m', 1285.4, -4324.4, 1284.7, -4327.4, 1.6, 0.6],
  ['kiosk_1m', 1264.8, -4320.3, 1265.3, -4321.9, 1.6, 1.3],
  ['kiosk_3m', 1265.3, -4319.0, 1265.3, -4322.4, 1.6, 1.2],
  ['walk_front', 1288.0, -4323.0, 1274.0, -4326.6, 1.6, 0.8],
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
  await S.shot(`p48${tag}_${name}`);
  log.push(`${name} ground ${y.toFixed(2)}`);
}
await D.setCamera(null);
return { ok: true, log };
