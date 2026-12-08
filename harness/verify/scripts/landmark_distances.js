// P2-106: every landmark level against the scene haze. For each landmark (params.marks, default the pilot heroes and
// Rashtrapati Bhavan on the backdrop) the camera stands at 300 m, 1 km and 2.5 km on a bearing into the city (the
// player is staged there so its ring of tiles is loaded), looks at the landmark, and a shot is taken in the afternoon,
// golden and night light. Shots p2106_<id>_<distance>_<light>; the sheets are node harness/bin/distancesheet.mjs.
// Checks: the landmark is in front of the camera, the city ring is attached, no tile error. The look is judged by eye:
// a far level is never darker than the near one in the same light, and it fades toward the sky colour.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
// id, position (world x, y, z of the foot; null: read from city('kit')), height (m), unit direction from it to the
// camera (into the loaded city), distances, eye heights by distance, vertical fov by distance
const MARKS = P.marks || [
  { id: 'india_gate', dir: [0, -1], dists: [300, 1000, 2500] },
  { id: 'red_fort', dir: [0, 1], dists: [300, 1000, 2500] },
  { id: 'jama_masjid', dir: [0, 1], dists: [300, 1000, 2500] },
  // the far backdrop: Rashtrapati Bhavan seen down the axis from the pilot's west edge, mid Kartavya Path and India Gate
  // (P2-688, as P2-677 in landmark_street_haze.js: on Kartavya Path's own axis, about 3 degrees off east-west; the old
  // axis z 445 east-west stood 14 to 30 m north of the road in the lawn's tree rows)
  { id: 'rashtrapati_bhavan', pos: [-2277.3, 234, 306.4], height: 55, dir: [0.99855, 0.0538], dists: [2300, 2600, 2900], eye: [1.7, 1.7, 1.7], fov: [24, 24, 24] },
];
const LIGHTS = P.lights || [['afternoon', 15.0], ['golden', 17.75], ['night', 22.0]];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
let kit = await D.city('kit');
for (let i = 0; i < 120 && !kit.ready; i++) {
  await S.waitSim(0.5);
  kit = await D.city('kit');
}
const lms = new Map(kit.landmarks.map((l) => [l.id, l]));
const problems = [];
const out = {};
for (const m of MARKS) {
  const l = lms.get(m.id);
  const pos = m.pos || (l ? l.pos : null);
  const h = m.height || (l ? l.heightM : 30) || 30;
  if (!pos) {
    problems.push(`${m.id}: not found`);
    continue;
  }
  for (let k = 0; k < m.dists.length; k++) {
    const d = m.dists[k];
    // eye over the trees and the blocks in between (the city is dense; a street eye sees a wall at 1 km)
    const eye = m.eye ? m.eye[k] : [10, 60, 120][k];
    const fov = m.fov ? m.fov[k] : [40, 22, 12][k];
    const x = pos[0] + m.dir[0] * d;
    const z = m.axisZ !== undefined ? m.axisZ : pos[2] + m.dir[1] * d;
    const ok = await D.teleport([x + m.dir[0] * 12, 0, z + m.dir[1] * 12]);
    if (ok !== true) problems.push(`${m.id} ${d}: teleport answered ${ok}`);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${m.id} ${d}: tiles attached` });
    const surf = (await D.city('surface', { points: [[x, z]] }))[0];
    const y = surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
    for (const [name, hour] of LIGHTS) {
      await D.timeOfDay({ hour, pin: true });
      await D.setCamera({ pos: [x, y + eye, z], target: [pos[0], pos[1] + h * 0.4, pos[2]], fov });
      await S.waitSim(1.5);
      await S.shot(`p2106_${m.id}_${d}_${name}`);
      out[`${m.id}_${d}_${name}`] = { eye: [Math.round(x), Math.round((y + eye) * 10) / 10, Math.round(z)], fov };
    }
  }
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
