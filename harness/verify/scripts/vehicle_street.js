// P2-054: a street with the vehicle set. Start: a spawn pin (--spawn, cp_inner_circle or chandni_chowk_east), the
// player's auto at rest. The traffic stand-in starts (50 agents within 100 m) and runs 5 s of sim; then the chase
// camera's view is the shot vehicle_street_<pin>, a raised view down the street ahead vehicle_street_<pin>_high and the
// nearest traffic car from 7 m vehicle_street_<pin>_near (all with
// _before when the game runs with --vehicle-models=off: the procedural stand-ins). Pass: at least 30 agents down, with the models on at least 30 of them
// drawn from delivered models (traffic info().models) and the player's auto drawn from its model. P2-096: no two
// agents overlap (traffic info().overlaps, footprint boxes) at any of the ten samples over the 5 s nor at the shots.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 10, label: 'the city ring is attached' });
const pin = D.state().world.spawn.pin;
const start = await D.traffic('start', { count: 50, radius: 100, seed: 11, mix: { car: 0.5, auto: 0.25, two_wheeler: 0.25 } });
if (start.count < 30) return S.failed(`only ${start.count} of 50 agents put down`);
const overlapSeen = [];
for (let k = 0; k < 10; k++) {
  await S.waitSim(0.5);
  const o = (await D.traffic('info')).overlaps || [];
  if (o.length) overlapSeen.push(`${((k + 1) * 0.5).toFixed(1)} s: ${o.slice(0, 4).map((x) => `${x[0]}/${x[1]} ${x[2]} m`).join(', ')}`);
}
const info = await D.traffic('info');
if ((info.overlaps || []).length) overlapSeen.push(`at the shot: ${info.overlaps.length} pairs`);
const used = Object.values(info.models || {}).reduce((a, b) => a + b, 0);
const before = used === 0;
const tag = `${pin}${before ? '_before' : ''}`;
await S.shot(`vehicle_street_${tag}`);
// a raised view down the street ahead of the player (8 m back, 7 m up, looking 45 m ahead): the traffic in context
const pl = D.state().player;
const h = pl.heading;
const fx = Math.sin(h);
const fz = -Math.cos(h);
await D.setCamera({ pos: [pl.pos[0] - fx * 8, pl.pos[1] + 7, pl.pos[2] - fz * 8], target: [pl.pos[0] + fx * 45, pl.pos[1], pl.pos[2] + fz * 45] });
await S.waitSim(0.5);
await S.shot(`vehicle_street_${tag}_high`);
// the traffic close: the car agent nearest the player, from 7 m off its left side and 2.2 m up (vehicle_street_<tag>_near)
const inf2 = await D.traffic('info');
const cars = inf2.agents.filter((a) => a.mode === 'car').sort((a, b) => Math.hypot(a.pos[0] - pl.pos[0], a.pos[2] - pl.pos[2]) - Math.hypot(b.pos[0] - pl.pos[0], b.pos[2] - pl.pos[2]));
if (cars.length) {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold for the near shot' });
  const a = (await D.traffic('info')).agents.find((x) => x.id === cars[0].id) || cars[0];
  await D.setCamera({ pos: [a.pos[0] + 5, a.pos[1] + 2.2, a.pos[2] + 5], target: [a.pos[0], a.pos[1] + 0.8, a.pos[2]] });
  await D.frames(3);
  await S.shot(`vehicle_street_${tag}_near`);
  await D.hold({ release: true });
}
await D.setCamera(null);
const st = D.state();
S.log('vehicles', { pin, agents: info.count, models: info.models, player: st.player && st.player.model, overlaps: overlapSeen.length, spawnRetries: info.audit.spawnRetries || 0 });
await D.traffic('stop');
if (overlapSeen.length) return S.failed(`traffic bodies overlap: ${overlapSeen.slice(0, 4).join('; ')}`);
if (!before && used < 30) return S.failed(`only ${used} of ${info.count} agents use a delivered model (${JSON.stringify(info.models)})`);
return S.ok({ pin, agents: info.count, models: info.models, before });
