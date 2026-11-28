// P2-657 old city heights: wide views over Daryaganj and the walled city by day (13:00) and by night (21:30), to read
// the roofs as low-rise after the zone floor cap (harness/data/districts.json bible max_floors, zone_map.json maxFloors).
// The player stands 25 m behind the camera's foot; the camera is set `up` metres over the ground under it.
// Use: node harness/bin/shoot.mjs --hud off --script harness/verify/scripts/p2657_old_city.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const r = async (p) => {
  const x = await p;
  return x && x.result !== undefined ? x.result : x;
};
const VIEWS = P.views || [
  // from over Delhi Gate looking north over the Daryaganj grid to the lanes and Jama Masjid
  { id: 'darya_wide', cam: [1750, -2450], up: 110, look: [1450, 0, -3550] },
  // from south of the wall line looking north over the lanes south of Kagazi Bazaar
  { id: 'lanes_wide', cam: [700, -2400], up: 140, look: [800, 0, -3900] },
  // the Daryaganj grid from a roof height of 30 m, 300 m off
  { id: 'darya_low', cam: [1900, -2700], up: 30, look: [1600, 10, -3150] },
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
D.hud(false);
const out = { views: [] };
async function stage(v) {
  const dx = v.look[0] - v.cam[0];
  const dz = v.look[2] - v.cam[1];
  const L = Math.hypot(dx, dz) || 1;
  await D.teleport([v.cam[0] - (dx / L) * 25, 0, v.cam[1] - (dz / L) * 25]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 60, label: `${v.id}: ring` });
  const pr = await r(D.stream('probe', { x: v.cam[0], z: v.cam[1] }));
  const y = Number((pr && (pr.drawnY ?? pr.colliderY)) ?? D.state().player.pos[1]) || 0;
  await D.setCamera({ pos: [v.cam[0], y + v.up, v.cam[1]], target: [v.look[0], y + v.look[1], v.look[2]] });
  await D.frames(30);
  return y;
}
for (const hour of [13, 21.5]) {
  await D.timeOfDay({ hour, pin: true });
  for (const v of VIEWS) {
    const y = await stage(v);
    await window.__shot(`p2657_${v.id}_${hour === 13 ? 'day' : 'night'}`);
    out.views.push({ id: v.id, hour, groundY: Math.round(y * 100) / 100 });
  }
}
return { ok: out.views.length === VIEWS.length * 2, reason: '', log: [JSON.stringify(out)] };
