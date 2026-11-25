// P2-164 fault (a): the headlamp pool of a moving vehicle at night (game/vehicles/shaders/headlight_pool.gdshader) must
// not draw a hard bar in the foreground. Runs the pd01 traffic zone at night, then for up to `n` moving vehicles near
// the golden street stops the sim (timeScale 0) and shoots three cameras on each: `near` 2.5 m beside its front bumper
// at 1.5 m looking along its heading (the pool's first metres within 1 to 6 m of the eye), `behind` 4 m behind it at
// 1.6 m (a following driver), `side` 12 m to the side across the road at 1.7 m (the P2-292 verifier's view: the pool
// in the frame's lower half). Shots pd01_headlight_<k>_<cam>_<light>.png; the log lists each vehicle's kind and speed.
// Use: node harness/bin/shoot.mjs --query "time=22&traffic=on" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_headlights.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const n = P.n || 2;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
// stand by the crossing so the zone wakes, and let its flows fill the street
await D.teleport([1340.6 - 14, 0, -4229.8]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 30, label: 'tiles attached' });
await S.waitSim(P.warm || 25);
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const info = async () => {
  const r = await D.traffic('info');
  return (r && r.result) || r || {};
};
const a0 = await info();
await S.waitSim(0.25);
const a1 = await info();
const was = {};
for (const g of a0.agents || []) was[g.id] = g.pos;
// moving four-wheelers and autos within 120 m of the crossing, nearest first
const c = [1340.6, -4229.8];
const cands = (a1.agents || [])
  .filter((g) => was[g.id] && g.speed > 3 && ['car', 'auto', 'bus', 'erick'].includes(g.kind || g.mode) && Math.hypot(g.pos[0] - c[0], g.pos[2] - c[1]) < 120)
  .map((g) => {
    const p0 = was[g.id];
    const dx = g.pos[0] - p0[0];
    const dz = g.pos[2] - p0[2];
    const l = Math.hypot(dx, dz) || 1;
    return { id: g.id, kind: g.kind || g.mode, speed: Math.round(g.speed * 10) / 10, pos: g.pos, f: [dx / l, dz / l], d: Math.hypot(g.pos[0] - c[0], g.pos[2] - c[1]) };
  })
  .sort((x, y) => x.d - y.d)
  .slice(0, n);
const out = { light, vehicles: [] };
await D.timeScale(0);
let k = 0;
for (const v of cands) {
  k++;
  const [fx, fz] = v.f;
  const rx = -fz;
  const rz = fx;
  const y = v.pos[1];
  const cams = {
    near: { pos: [v.pos[0] + fx * 2.5 + rx * 2.0, y + 1.5, v.pos[2] + fz * 2.5 + rz * 2.0], target: [v.pos[0] + fx * 20, y + 0.6, v.pos[2] + fz * 20] },
    behind: { pos: [v.pos[0] - fx * 4, y + 1.6, v.pos[2] - fz * 4], target: [v.pos[0] + fx * 30, y + 1.2, v.pos[2] + fz * 30] },
    side: { pos: [v.pos[0] + fx * 6 + rx * 12, y + 1.7, v.pos[2] + fz * 6 + rz * 12], target: [v.pos[0] + fx * 6, y + 0.2, v.pos[2] + fz * 6] },
  };
  for (const [cn, cam] of Object.entries(cams)) {
    await D.setCamera(cam);
    await D.frames(3);
    await S.shot(`pd01_headlight_${k}_${cn}_${light}`);
  }
  out.vehicles.push({ k, id: v.id, kind: v.kind, speed: v.speed, at: v.pos.map((q) => Math.round(q * 10) / 10) });
}
await D.timeScale(1);
await D.setCamera(null);
S.log('HEADLIGHTS', out);
return cands.length ? S.ok(out) : S.failed('no moving vehicle near the crossing', out);
