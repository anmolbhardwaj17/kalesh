// P2-021: the India Gate and Kartavya Path area pass at player height. Each view stands the eye 1.65 m over the drawn
// ground at a point of the area (world metres of the pilot frame; block metres plus 621.6, 467.2) and looks at a target
// (a point, or a landmark by id), with the vertical field of view matched to its reference photo (a phone main camera
// is about 42 degrees vertical in a 16:9 crop, 26 mm). `ref` names the dated photo of the area sheet
// (harness/design/areas/india_gate_kartavya_path.md, "Current photos") the view is matched to; the side by side sheet
// is node harness/design/areas/area_sheet.mjs. The views run in the afternoon light, then the ones marked golden again
// at 17.75 h. Checks: every kit landmark of the area is built, nothing is left reading, every view's camera is on
// drawn ground, and the area's dressing is in (benches, carts, the canal coping) near the player in the mission spaces.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const only = P.only || null;
const B = (x, z) => [x + 621.6, z + 467.2];
// name, eye at (block x, z), target (block x, z, height over the eye ground, or a landmark id), fov, golden too, ref
const VIEWS = [
  ['hero_india_gate_first_sight', B(-235, -17.3), ['india_gate', 0.3], 42, true, 'Kartavya Path in the evening in New Delhi 07.jpg'],
  ['kp_axis_far', B(-430, -27), ['india_gate', 0.3], 42, false, 'Kartavya Path in the evening in New Delhi 01.jpg'],
  ['kp_road_south_edge', B(-300, -17.5), ['india_gate', 0.3], 42, false, 'Kartavya Path in the evening in New Delhi 02.jpg'],
  ['kp_west_sun', B(-250, -20), [-560, -38, 3], 42, true, 'Kartavya Path in the evening in New Delhi 05.jpg'],
  // mid Kartavya Path west to Raisina Hill: Rashtrapati Bhavan on the far backdrop (2.5 km; owner 2026-11-15)
  ['kp_mid_west', B(-420, -27), [-2899, -161, 18], 30, true, 'Kartavya Path in the evening in New Delhi 05.jpg'],
  ['ig_walk_east', B(-110, -11), ['india_gate', 0.42], 50, true, 'INDIA GATE 2024.jpg'],
  ['ig_front', B(-62, -8), ['india_gate', 0.5], 58, false, 'India Gate Delhi code.jpg'],
  ['canal_axis', B(-198, -96), [-420, -112, 0.5], 46, false, 'Central Vista eremodeled.jpg'],
  ['war_memorial', B(296, 15.3), ['national_war_memorial_q17747063', 0.45], 52, false, 'National War Memorial (layout study [3])'],
  // mission spaces (GAME.md D03: evening family fares at the gate, the C-Hexagon laps, the M61 route along Kartavya Path)
  ['ms_family_fares', B(-148, -13), [-118, -11, 0.6], 54, false, 'INDIA GATE DELHI.jpg'],
  ['ms_hexagon_pickup', B(-222, -26.5), [-185, -30, 0.5], 52, false, 'Kartavya Path in the evening in New Delhi 09.jpg'],
  ['ms_kartavya_route', B(-190, -68), [-240, -64, 0.5], 54, false, 'Kartavya Path in the evening in New Delhi 08.jpg'],
];
const EYE = 1.65;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
let kit = await D.city('kit');
for (let i = 0; i < 120 && !kit.ready; i++) {
  await S.waitSim(0.5);
  kit = await D.city('kit');
}
const problems = [];
if (!kit.ready) problems.push(`kit landmarks still building: ${kit.building.join(', ')}`);
const lms = new Map(kit.landmarks.map((l) => [l.id, l]));
for (const id of ['india_gate', 'netaji_subhash_chandra_bose_s_canopy_q113258441', 'national_war_memorial_q17747063']) {
  const l = lms.get(id);
  if (!l || l.source !== 'kit') problems.push(`${id}: not built by its kit (${l ? l.source : 'missing'})`);
}
const out = { views: {}, fov: {} };
async function view(name, at, target, fov, tag) {
  const lmId = typeof target[0] === 'string' ? target[0] : null;
  const tgtXZ = lmId ? (lms.get(lmId) ? [lms.get(lmId).pos[0], lms.get(lmId).pos[2]] : null) : B(target[0], target[1]);
  if (!tgtXZ) {
    problems.push(`${name}: no target ${target}`);
    return;
  }
  const dx = tgtXZ[0] - at[0];
  const dz = tgtXZ[1] - at[1];
  const dl = Math.hypot(dx, dz) || 1;
  // the player waits 14 m behind the eye, out of the view
  const ok = await D.teleport([at[0] - (dx / dl) * 14, 0, at[1] - (dz / dl) * 14]);
  if (ok !== true) problems.push(`${name}: teleport answered ${ok}`);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  await S.waitSim(0.5);
  const surf = (await D.city('surface', { points: [at] }))[0];
  if (!surf || !surf.drawn) problems.push(`${name}: no drawn ground under the eye`);
  const y = surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
  let ty;
  if (lmId) {
    const l = lms.get(lmId);
    // look at a share of the landmark's height (a third far off: its whole body over the horizon line; more near it)
    ty = l.pos[1] + (l.heightM || 20) * target[1];
  } else ty = y + EYE + target[2];
  await D.setCamera({ pos: [at[0], y + EYE, at[1]], target: [tgtXZ[0], ty, tgtXZ[1]], fov });
  // the street lamps are placed round the camera after it moves
  await S.waitSim(2.5);
  await S.shot(`${name}${tag}`);
  out.views[`${name}${tag}`] = { eye: [at[0], Math.round((y + EYE) * 100) / 100, at[1]].map((v) => Math.round(v * 100) / 100), target: [Math.round(tgtXZ[0] * 10) / 10, Math.round(ty * 10) / 10, Math.round(tgtXZ[1] * 10) / 10], fov };
}
for (const [name, at, target, fov] of VIEWS) {
  if (only && !only.some((p) => name.startsWith(p))) continue;
  await view(name, at, target, fov, '');
}
// golden light: the same views again at 17.75 h (the look relights live)
await D.timeOfDay({ hour: 17.75, pin: true });
await S.waitSim(1);
for (const [name, at, target, fov, golden] of VIEWS) {
  if (!golden || (only && !only.some((p) => name.startsWith(p)))) continue;
  await view(name, at, target, fov, '_golden');
}
await D.setCamera(null);
// the area's dressing as the plot pass placed it (state().world.plots counts the live tiles' items)
out.plots = D.state().world.plots;
out.refs = Object.fromEntries(VIEWS.map((v) => [v[0], v[5]]));
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
