// 2026-11-26 (orchestrator: the frame cost of the 80,000 triangle player car against a 40,000 one): in the car bay,
// each car of params.cars in turn on the ladder_suv chassis, the view bay_front34, D.perf over params.ms (3,000 ms):
// frame p50 and p95, triangles and draw calls drawn. A same-session comparison only (the machine load is printed by
// the caller); GPU time is not read on Metal (docs/GAME_HOOKS.md perf).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const cars = P.cars || ['suv_mule', 'suv_bichhoo'];
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const rows = [];
for (const id of cars) {
  await D.vehicle('use', { id });
  await D.car('block', { at: 'none' });
  await S.waitSim(2.0);
  await D.car('view', { name: 'bay_front34', body: true });
  await D.frames(30);
  const b = await D.car('body');
  const pf = await D.perf(P.ms || 3000);
  rows.push({ car: id, packTris: b && b.check ? b.check.stats.tris : null, frameMs: pf.frameMs, triangles: pf.triangles, drawCalls: pf.drawCalls, cpuMs: pf.cpuMs });
  S.log('cost', rows[rows.length - 1]);
}
return S.ok({ rows });
