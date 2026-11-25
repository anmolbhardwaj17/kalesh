// P2-350 views and cost of the Chandni Chowk shops as real folded rooms (a recess in the shell and a box room of five
// panels per shop, game/world/kits/folded_rooms.gd): the four owner views of P2-320 (harness/design/reference/owner/
// 2026-11-24_shops), two sharp side views along the south row at 1.5 m (eye 1.2 m off the fronts, looking east and
// west), close views straight in at 1.5 m and at 6 m, and (params.cost) the frame's draw calls, triangles and frame
// times at the square-on and side views. Shots p50<tag>_<view>, tag from the params ({"tag": "d"} by day).
// P2-355: the nets load after ready; a view reached before they arrive is also shot as <view>_early (the photo stand-in).
// Use: shoot.mjs --query "time=15" --hud off --script <this> --params '{"tag":"d","cost":true}'
// The south walk's fronts stand at z -4327.5 facing south (+Z), from x 1259 to 1300. Eye heights are read from the
// ground (the walk's collider), never written down.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'd';
const only = P.only ? String(P.only).split(',') : null;
const COST = new Set(['own_c', 'side_e']);
const VIEWS = [
  // [name, eye x, z, look x, z, eye over the ground, look height over the ground]
  ['own_a', 1276.0, -4323.6, 1283.0, -4327.6, 2.1, 1.1],
  ['own_b', 1281.5, -4324.4, 1286.0, -4327.8, 2.2, 0.9],
  ['own_c', 1283.0, -4322.6, 1283.0, -4327.6, 2.0, 1.4],
  ['own_awning', 1270.0, -4322.4, 1282.0, -4327.0, 1.7, 2.7],
  // along the row at 1.5 m: 1.2 m off the fronts, looking east, then west
  ['side_e', 1266.0, -4326.3, 1290.0, -4327.6, 1.5, 1.2],
  ['side_w', 1290.0, -4326.3, 1268.0, -4327.6, 1.5, 1.2],
  // straight in at 1.5 m (floor level, verticals) and at 6 m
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
const cost = {};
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
  // (P2-355) the nets load after the city is ready: a view shot while they still load shows the old photo stand-in
  // (kept as <view>_early), then the view waits for them
  const nets = () => (((D.state().world || {}).buildings || {}).folded || {}).nets || {};
  if (!nets().loaded) {
    log.push(`${name}: nets still loading ${JSON.stringify(nets())}`);
    await S.shot(`p50${tag}_${name}_early`);
    await S.until(() => nets().loaded || !nets().started, { sim: 30, label: 'the room nets load after ready' });
    await S.waitSim(0.5);
  }
  await S.shot(`p50${tag}_${name}`);
  log.push(`${name} ground ${y.toFixed(2)}`);
  if (P.cost && COST.has(name)) {
    await D.perf(500);
    const p = await D.perf(2500);
    cost[name] = { drawCalls: p.drawCalls, triangles: p.triangles, p95FrameMs: p.frameMs?.p95 ?? p.p95FrameMs, cpuMs: p.cpuMs, forcedDraws: p.forcedDraws };
    log.push(`${name} cost ${JSON.stringify(cost[name])}`);
  }
}
const b = (D.state().world || {}).buildings || {};
log.push(`rooms ${JSON.stringify(b.rooms || null)} folded ${JSON.stringify(b.folded || null)}`);
await D.setCamera(null);
return { ok: true, log, cost };
