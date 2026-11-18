// P2-121: fixed sites of the zone map shot at player height. params.sites: a building site { id, pos: [x, z] (world,
// its centre), dir: [dx, dz] (unit, from the centre toward the camera), front (m from the centre to its front wall),
// dists: [15, 60], h (m, where the camera looks) } is shot from each distance in front of its wall; a street site
// { id, cam: [x, z], look: [x, z] } once, down the street. Eye 1.7 m over the drawn ground, afternoon light, shots
// <prefix>_<id>_<distance> and <prefix>_<id>_street (prefix: params.prefix, default p2121). The player is staged at
// each site so its ring of tiles is loaded. Checks: the city ring is attached at every site, no tile error. The look
// is read by eye on the sheets of node tools/bake/areas/zonesheet.mjs.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PREFIX = P.prefix || 'p2121';
const SITES = P.sites || [];
const HOUR = P.hour || 15.0;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.timeOfDay({ hour: HOUR, pin: true });
await D.hud(false);
const problems = [];
const out = {};
const settle = async (label) => {
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: `${label}: tiles attached` });
};
const groundAt = async (x, z) => {
  const surf = (await D.city('surface', { points: [[x, z]] }))[0];
  return surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
};
for (const s of SITES) {
  if (s.cam) {
    const ok = await D.teleport([s.cam[0], 0, s.cam[1]]);
    if (ok !== true) problems.push(`${s.id}: teleport answered ${ok}`);
    await settle(s.id);
    const y = await groundAt(s.cam[0], s.cam[1]);
    const ty = await groundAt(s.look[0], s.look[1]);
    // the player is staged a little behind the camera, out of the frame
    const bx = s.cam[0] - (s.look[0] - s.cam[0]) * 0.08;
    const bz = s.cam[1] - (s.look[1] - s.cam[1]) * 0.08;
    await D.teleport([bx, 0, bz]);
    await D.setCamera({ pos: [s.cam[0], y + 1.7, s.cam[1]], target: [s.look[0], ty + 3.0, s.look[1]], fov: s.fov || 62 });
    await S.waitSim(2.0);
    await S.shot(`${PREFIX}_${s.id}_street`);
    out[`${s.id}_street`] = { eye: [Math.round(s.cam[0]), Math.round((y + 1.7) * 10) / 10, Math.round(s.cam[1])] };
    continue;
  }
  for (const d of s.dists || [15, 60]) {
    const x = s.pos[0] + s.dir[0] * (s.front + d);
    const z = s.pos[1] + s.dir[1] * (s.front + d);
    // the player stands behind the camera
    const ok = await D.teleport([x + s.dir[0] * 6, 0, z + s.dir[1] * 6]);
    if (ok !== true) problems.push(`${s.id} ${d}: teleport answered ${ok}`);
    await settle(`${s.id} ${d}`);
    const y = await groundAt(x, z);
    const ty = await groundAt(s.pos[0] + s.dir[0] * s.front, s.pos[1] + s.dir[1] * s.front);
    await D.setCamera({ pos: [x, y + 1.7, z], target: [s.pos[0], ty + (s.h || 6), s.pos[1]], fov: d <= 20 ? 70 : 55 });
    await S.waitSim(2.0);
    await S.shot(`${PREFIX}_${s.id}_${d}`);
    out[`${s.id}_${d}`] = { eye: [Math.round(x), Math.round((y + 1.7) * 10) / 10, Math.round(z)] };
  }
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
