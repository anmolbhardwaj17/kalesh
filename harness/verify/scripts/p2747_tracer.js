// P2-747 the tracer shop-house front on the market front (blueprint chandni_chowk_main golden, the first market front
// pd01_market_fp_n sees on its left): its 3 m and 10 m views and a close look at its signs of use, plus the finish view
// pd01_market_fp_n itself. Shots p2747<tag>_<view>, tag from the params (e.g. "on_d", "off_n"); take them once with
// --args "--surfaces=sets" and once without at the same poses (the A/B).
// Use: shoot.mjs --query "time=15" --hud off --zone PD-01 --script <this> --params '{"tag":"on_d"}' [--args "--surfaces=sets"]
// params.probe: also print the ground and roof heights across the front (to fix the front's line and its ground y).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'x';
const only = P.only ? String(P.only).split(',') : null;
// the front's line (world metres): the shop fronts face east (+X) onto the market footpath; FX is the wall face
const FX = P.fx || 1296.0;
const FZ = P.fz || -4206.0;
const VIEWS = [
  // [name, eye x, z, look x, z, eye height, look height]: clear of the tarp stall and the tree in front of the shop
  ['m1_3m', FX + 3.0, FZ + 4.2, FX, FZ + 1.0, 1.65, 2.6],
  ['m1_10s', FX + 10.5, FZ + 7.5, FX, FZ - 0.5, 1.7, 6.0],
  // straight on from the service lane, 10 m out: the upper floors and parapet over the tarp stall
  ['m1_10w', FX + 10.0, FZ - 0.8, FX, FZ - 0.8, 1.7, 5.2],
  ['m1_use', FX + 1.9, FZ + 3.4, FX, FZ + 2.4, 1.6, 1.5],
  ['m1_up', FX + 3.2, FZ - 6.5, FX, FZ - 2.0, 1.7, 5.0],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const log = [];
const surf = async (pts) => (await D.city('surface', { points: pts })) || [];
// the player (and the auto the run starts in) waits out of every view, south on the service lane
await D.teleport([FX + 6, 0, FZ + 22]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
await S.waitSim(1.0);
const base = D.state().player.pos[1];
if (P.probe) {
  // the face: per z, the first x (from the street side, west) whose top is 2 m or more over the footpath
  const zs = P.probeZ || [FZ + 8, FZ + 4, FZ, FZ - 4, FZ - 8];
  for (const z of zs) {
    const pts = [];
    for (let x = FX + 4; x >= FX - 4; x -= 0.05) pts.push([x, z]);
    const r = await surf(pts);
    const g = r[0] && r[0].hit ? r[0].colliderY : base;
    const k = r.findIndex((q) => q.hit && q.colliderY > g + 2);
    log.push(`z ${z}: ground ${g.toFixed(2)} face ${k < 0 ? '-' : (FX + 4 - k * 0.05).toFixed(2)} top ${k < 0 ? '-' : r[k].colliderY.toFixed(2)}`);
  }
}
const groundAt = async (x, z) => {
  const r = (await surf([[x, z]]))[0] || {};
  const ys = [];
  if (r.drawn) ys.push(r.drawnY);
  if (r.hit) ys.push(r.colliderY);
  const y = ys.length ? Math.max(...ys) : base;
  return Math.abs(y - base) < 3 ? y : base;
};
for (const [name, x, z, tx, tz, eh, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const y = await groundAt(x, z);
  await D.setCamera({ pos: [x, y + eh, z], target: [tx, y + th, tz] });
  await S.waitSim(0.6);
  await window.__shot(`p2747${tag}_${name}`);
  log.push(`${name}: eye ${x.toFixed(1)}, ${(y + eh).toFixed(2)}, ${z.toFixed(1)} ground ${y.toFixed(2)}`);
}
if (!only || only.includes('fp_n')) {
  // the finish view pd01_market_fp_n (harness/data/zone_views.json): 1306.5, -4187.8, heading 10, eye 1.7 m
  const [x, z, hd] = [1306.5, -4187.8, 10];
  const rad = (hd * Math.PI) / 180;
  const y = await groundAt(x, z);
  await D.setCamera({ pos: [x, y + 1.7, z], target: [x + Math.sin(rad) * 30, y + 1.7, z - Math.cos(rad) * 30] });
  await S.waitSim(0.8);
  await window.__shot(`p2747${tag}_fp_n`);
}
const tr = D.state().world && D.state().world.buildings && D.state().world.buildings.tracer;
log.push(`tracer: ${JSON.stringify(tr || null)}`);
return { ok: true, log };
