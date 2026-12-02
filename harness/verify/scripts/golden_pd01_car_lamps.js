// P2-769: the lamps of the golden street's moving cars by night (GOLDEN_FINISH_PLAN.md S7). Starts the pd01 traffic
// zone (seed 7, as zone_views.js), lets it run `settle` s (30), then for the `n` (4) nearest moving four-wheelers
// (car and bus kinds, faster than 2 m/s, within 120 m of the crossing) stops the sim (timeScale 0) and shoots two
// cameras on each: `front` 7 m ahead of its nose and 1.5 m to the side at 1.4 m, looking back at it (head lamps), and
// `rear` 7 m behind its tail the same way (tail lamps). Shots pd01_carlamp_<k>_<front|rear>_<light>.png; the log lists
// each car's kind, model and speed. params: n, dist (7 m), model (only that model id), seed, settle. Judged by eye: every moving car shows lit head and tail lamps at night.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_car_lamps.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const n = P.n || 4;
const R = P.dist || 7;
const only = P.model || null;
const C = [1340.6, -4229.8];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
await D.teleport([C[0] - 14, 0, C[1]]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: 'tiles attached for the traffic' });
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed ?? 7 });
if (!st.zone || st.zone.id !== 'pd01') return S.failed(`the traffic zone pd01 did not start (${JSON.stringify(st.zone)})`);
await S.waitSim(P.settle ?? 30);
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const info = async () => { const r = await D.traffic('info'); return (r && r.result) || r || {}; };
const a = await info();
const cands = (a.agents || [])
  .filter((g) => g.speed > 2 && ['car', 'bus'].includes(g.kind) && (!only || g.model === only) && Math.hypot(g.pos[0] - C[0], g.pos[2] - C[1]) < (P.reach || 120))
  .map((g) => ({ id: g.id, kind: g.kind, model: g.model, speed: Math.round(g.speed * 10) / 10, pos: g.pos, f: [g.head[0], g.head[1]], d: Math.hypot(g.pos[0] - C[0], g.pos[2] - C[1]) }))
  .sort((x, y) => x.d - y.d)
  .slice(0, n);
const out = { light, moving: (a.agents || []).filter((g) => g.speed > 2).length, cars: [] };
await D.timeScale(0);
let k = 0;
for (const v of cands) {
  k++;
  const [fx, fz] = v.f;
  const rx = -fz;
  const rz = fx;
  const y = v.pos[1];
  const cams = {
    front: { pos: [v.pos[0] + fx * R + rx * 1.5, y + 1.4, v.pos[2] + fz * R + rz * 1.5], target: [v.pos[0], y + 0.8, v.pos[2]] },
    rear: { pos: [v.pos[0] - fx * R + rx * 1.5, y + 1.4, v.pos[2] - fz * R + rz * 1.5], target: [v.pos[0], y + 0.8, v.pos[2]] },
  };
  for (const [cn, cam] of Object.entries(cams)) {
    await D.setCamera(cam);
    await D.frames(3);
    await S.shot(`pd01_carlamp_${k}_${cn}_${light}${R !== 7 ? `_${R}m` : ''}`);
  }
  out.cars.push({ k, id: v.id, kind: v.kind, model: v.model, speed: v.speed, at: v.pos.map((q) => Math.round(q * 10) / 10) });
}
await D.timeScale(1);
await D.setCamera(null);
S.log('CARLAMPS', out);
return cands.length ? S.ok(out) : S.failed('no moving car near the crossing', out);
