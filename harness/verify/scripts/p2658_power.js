// P2-658 high-voltage lines and telecom towers (game/world/infra/power_lines.gd, game/data/power_telecom.json): at
// each view the player is put on the ground under the camera, the camera set at eye level (or the given height) looking
// at the target, and a shot taken by day (13:00) and by night (21:30, the pylon and mast lamps on). At the first view
// (an HV line on the Yamuna bank, the line in frame) debug.perf reads the frame p95 and draw calls by day.
// Use: node harness/bin/shoot.mjs --hud off --script harness/verify/scripts/p2658_power.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const r = async (p) => {
  const x = await p;
  return x && x.result !== undefined ? x.result : x;
};
const VIEWS = P.views || [
  // the 220 kV line on the Yamuna bank (towers at 2836,-702 and 2854,-535): from the bank 80 m west, eye level
  { id: 'hv_yamuna', cam: [2768, -600], up: 1.7, look: [2848, 22, -610], perf: true },
  // under a tower: 22 m off its foot, looking up at the arms, the insulator strings and the wires leaving them
  { id: 'hv_tower_close', cam: [2832, -548], up: 1.7, look: [2853.7, 26, -535.2] },
  // a leg foot at 2.5 m (feet on the ground)
  { id: 'hv_foot', cam: [2850.5, -531.5], up: 1.6, look: [2857.9, 0.4, -531.0] },
  // the line from 700 m off along it (the far cards: the towers must read as soft silhouettes, no shimmer)
  { id: 'hv_far', cam: [2560, -60], up: 40, look: [2846, 20, -700] },
  // a 54 m telecom tower (red and white bands, dishes, panels) 70 m off
  { id: 'tel_tower', cam: [-1080, 4295], up: 1.7, look: [-1091.4, 30, 4223.7] },
  // rooftop poles over the pilot's roofs: from a terrace 30 m up
  { id: 'roof_poles', cam: [1310, -2880], up: 32, look: [1388, 28, -2931] },
  // one rooftop pole from 25 m off at its roof's height plus 4 m (absolute y: the pole's roof is at 237.07)
  { id: 'roof_close', cam: [1362, -2925], y: 241, look: [1387.7, 240, -2931.1] },
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
D.hud(false);
const out = { views: [], power: null, perf: null };
async function stage(v) {
  // the player stands 25 m behind the camera (its vehicle out of the frame)
  const dx = v.look[0] - v.cam[0];
  const dz = v.look[2] - v.cam[1];
  const L = Math.hypot(dx, dz) || 1;
  await D.teleport([v.cam[0] - (dx / L) * 25, 0, v.cam[1] - (dz / L) * 25]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 60, label: `${v.id}: ring` });
  const pr = await r(D.stream('probe', { x: v.cam[0], z: v.cam[1] }));
  const y = v.y !== undefined ? 0 : Number((pr && (pr.drawnY ?? pr.colliderY)) ?? D.state().player.pos[1]) || 0;
  const ey = v.y !== undefined ? v.y : y + v.up;
  await D.setCamera({ pos: [v.cam[0], ey, v.cam[1]], target: [v.look[0], y + v.look[1], v.look[2]] });
  await D.frames(20);
  return y;
}
for (const hour of [13, 21.5]) {
  await D.timeOfDay({ hour, pin: true });
  for (const v of VIEWS) {
    const y = await stage(v);
    await window.__shot(`p2658_${v.id}_${hour === 13 ? 'day' : 'night'}`);
    const row = { id: v.id, hour, groundY: Math.round(y * 100) / 100 };
    if (v.perf && hour === 13) {
      const pf = await r(D.perf(2500));
      out.perf = { view: v.id, p95: pf.frameMs ? pf.frameMs.p95 : pf.p95FrameMs, p50: pf.frameMs ? pf.frameMs.p50 : null, drawCalls: pf.drawCalls, triangles: pf.triangles };
    }
    const pw = D.state().world.power;
    row.near = pw ? pw.near : null;
    row.far = pw ? pw.far : null;
    row.roofNear = pw ? pw.roofNear : null;
    if (hour !== 13) row.beaconsLit = (D.state().world.beacons || {}).lit;
    out.views.push(row);
  }
}
out.power = D.state().world.power;
out.beacons = (D.state().world.beacons || {}).kinds;
const ok = !!out.power && out.power.towers > 0 && out.power.wirePoints > 0;
return { ok, reason: ok ? '' : 'no power lines in state().world.power', log: [JSON.stringify(out)] };
