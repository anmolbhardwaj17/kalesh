// P2-200 grey test 10: the map key, the building key and the precision probe on the grey frame tiles (--grey).
// 1. Buildings: hidden at the start (owner 2026-11-16: the grey test is roads and terrain), and the key help says so.
//    At ITO, B shows the pilot's own buildings and makes them solid (a ray down at a roof meets it), B again hides them
//    and the ray meets the ground (no invisible wall). Shots grey_buildings_shown, grey_buildings_hidden.
// 2. Map key: at 6 places over the whole frame the player stands there (teleport, staging), N opens the design map and
//    the marker's map pixel, turned back into world metres with game/data/grey_map.json (the calibration written with
//    the image by tools/fixtures/gen_grey_fly.mjs, read here on its own), lies within 20 m of the player's true position;
//    its heading is the player's. Then F8: the fly camera's marker is within 20 m of the camera. Shots grey_map_<place>.
// 3. Precision (for P7-002, floating origin): stream('precision') at Cyber City and Terminal 3, the places farthest from
//    the world origin, and at India Gate; the numbers are printed.
const S = window.__sim;
const D = window.__game.debug;
const CAL = window.__scriptData || {};
const LIMIT_M = 20;
const problems = [];
const st = () => D.state();
const key = (k, o = {}) => D.fly('key', { key: k, ...o });
if (!CAL.pxPerKmX) return S.failed('needs game/data/grey_map.json as the scenario data (node tools/fixtures/gen_grey_fly.mjs)');
const toWorld = (u, v) => {
  const xk = (u - CAL.padL) / CAL.pxPerKmX + CAL.view[0];
  const yk = CAL.view[3] - (v - CAL.padT) / CAL.pxPerKmY;
  return [xk * 1000 + CAL.pivot[0], -yk * 1000 + CAL.pivot[1]];
};
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

await S.frames(3);
if (!st().world) return S.failed('no streamed city');
await S.until(() => st().world.booted, { sim: 90, label: 'grey world booted' });
if (!st().world.grey || !st().grey) return S.failed(`the world is not the grey test (state().world.grey ${st().world.grey}; query grey)`);
const out = { buildings: {}, map: [], precision: {} };

// ---- 1. the building key
let g = st().grey;
if (g.buildings.shown || g.buildingColliders.on) problems.push(`buildings are not hidden at the start (${JSON.stringify(g.buildings)}, colliders on ${g.buildingColliders.on})`);
if (!/B buildings: hidden/.test(g.hud.keys) || !/N map/.test(g.hud.keys)) problems.push(`the key help does not list B and N: "${g.hud.keys}"`);
out.buildings.keysAtStart = g.hud.keys;
const ito = [1871.6, -1282.8]; // block IT-01, the ITO crossing (design 1250, -1750 plus the pivot)
await D.teleport([1761.6, 0, -1232.8]); // the drive anchor ito (design 1140, -1700), on the road
await S.frames(10);
g = st().grey;
const sample = (g.buildingColliders.samples || [])[0];
if (!sample) problems.push(`no pilot building near ITO has split collider faces (${JSON.stringify(g.buildingColliders)})`);
else {
  const hidden0 = await D.stream('probe', { x: sample[0], z: sample[2] });
  await key('B');
  await S.frames(3);
  g = st().grey;
  const shown = await D.stream('probe', { x: sample[0], z: sample[2] });
  out.buildings.shown = { meshes: g.buildings.meshes, triangles: g.buildings.triangles, colliderBodies: g.buildingColliders.bodies, rayY: shown.colliderY, roofY: sample[1] };
  if (!g.buildings.shown || g.buildings.meshes < 1) problems.push(`B did not show the buildings (${JSON.stringify(g.buildings)})`);
  if (!/B buildings: shown/.test(g.hud.keys)) problems.push(`the key help does not say shown: "${g.hud.keys}"`);
  if (!shown.hit || Math.abs(shown.colliderY - sample[1]) > 0.3) problems.push(`with buildings shown a ray at a roof meets ${shown.colliderY} (roof ${sample[1].toFixed(2)})`);
  await S.shot('grey_buildings_shown');
  await key('B');
  await S.frames(3);
  g = st().grey;
  const hidden = await D.stream('probe', { x: sample[0], z: sample[2] });
  out.buildings.hidden = { rayY: hidden.colliderY, before: hidden0.colliderY, drawn: hidden.drawnY };
  if (g.buildings.shown || g.buildingColliders.on) problems.push('B again did not hide the buildings');
  if (!hidden.hit || hidden.colliderY > sample[1] - 2) problems.push(`with buildings hidden a ray at the roof spot meets ${hidden.colliderY}, not the ground under it (an invisible wall)`);
  await S.shot('grey_buildings_hidden');
}

// ---- 2. the map key at 6 places
const SIX = [
  ['cp', -328.4, -1742.8], ['ito', ito[0], ito[1]], ['kashmere_gate', 571.6, -5462.8],
  ['cyber_city', -6098.4, 6607.2], ['terminal_3', -6808.4, 3827.2], ['akshardham', 4791.6, 557.2],
];
for (const [id, x, z] of SIX) {
  const ok = await D.teleport([x, 0, z]);
  if (!ok) { problems.push(`${id}: teleport refused`); continue; }
  await S.frames(5);
  await key('N');
  await S.until(() => st().grey.hud.mapOpen, { sim: 3, label: `N opens the map at ${id}` });
  await S.frames(3);
  g = st().grey;
  const p = st().player;
  const m = g.hud.marker;
  const [wx, wz] = toWorld(m.u, m.v);
  const err = Math.hypot(wx - p.pos[0], wz - p.pos[2]);
  const headErr = p.heading != null ? Math.abs(angle(m.heading - p.heading)) : 0;
  const rect = g.hud.mapRect;
  const onScreen = m.screen[0] >= rect[0] && m.screen[0] <= rect[0] + rect[2] && m.screen[1] >= rect[1] && m.screen[1] <= rect[1] + rect[3];
  out.map.push({ id, errM: Math.round(err * 10) / 10, headingErrDeg: Math.round((headErr * 180) / Math.PI * 10) / 10, u: Math.round(m.u), v: Math.round(m.v), onScreen });
  S.log(`map ${id}: marker at pixel ${m.u.toFixed(1)}, ${m.v.toFixed(1)} -> ${wx.toFixed(1)}, ${wz.toFixed(1)}; player ${p.pos[0].toFixed(1)}, ${p.pos[2].toFixed(1)}: ${err.toFixed(1)} m off`);
  if (!(err <= LIMIT_M)) problems.push(`${id}: the map marker is ${err.toFixed(1)} m from the player (limit ${LIMIT_M})`);
  if (headErr > 0.05) problems.push(`${id}: the marker's heading is ${((headErr * 180) / Math.PI).toFixed(1)} degrees off the player's`);
  if (!onScreen) problems.push(`${id}: the marker is outside the map on screen`);
  if (id === 'ito' || id === 'cyber_city') await S.shot(`grey_map_${id}`);
  await key('N');
  await S.until(() => !st().grey.hud.mapOpen, { sim: 3, label: 'N closes the map' });
}
// the fly camera's marker
await key('F8');
await S.until(() => st().fly?.on && st().fly.current, { sim: 3, label: 'F8 turns fly mode on' });
await key('W', { down: true });
await S.frames(30);
await key('W', { down: false });
await key('N');
await S.until(() => st().grey.hud.mapOpen, { sim: 3, label: 'N opens the map while flying' });
await S.frames(3);
g = st().grey;
const f = st().fly;
if (!g.hud.flyMarker || g.hud.flyMarker.u == null) problems.push('no fly camera marker on the map while flying');
else {
  const [fx, fz] = toWorld(g.hud.flyMarker.u, g.hud.flyMarker.v);
  const err = Math.hypot(fx - f.pos[0], fz - f.pos[2]);
  out.map.push({ id: 'fly_camera', errM: Math.round(err * 10) / 10 });
  if (!(err <= LIMIT_M)) problems.push(`the fly camera's marker is ${err.toFixed(1)} m from the camera`);
}
if (!/F8 drive/.test(g.hud.keys)) problems.push(`the key help while flying does not say F8 drive: "${g.hud.keys}"`);
await S.shot('grey_map_fly');
await key('N');
await key('F8');
await S.until(() => !st().fly.on, { sim: 30, label: 'F8 leaves fly mode' });

// ---- 3. precision far from the origin
for (const [id, x, z] of [['india_gate', 621.6, 467.2], ['cyber_city', -6098.4, 6607.2], ['terminal_3', -6808.4, 3827.2]]) {
  await D.teleport([x, 0, z]);
  const r = await D.stream('precision', { x, z, distM: 6, upM: 1.6, heightPx: 1080, fovDeg: 70 });
  out.precision[id] = { magnitudeM: r.magnitudeM, ulpMm: +r.ulpMm.toFixed(3), worldErrMm: +r.worldErrMm.toFixed(3), viewErrMm: +r.viewErrMm.toFixed(3), jitterMm: +r.jitterMm.toFixed(3), jitterPx: +r.jitterPx.toFixed(3) };
  S.log(`precision ${id}: ${r.magnitudeM} m from the origin, 32 bit step ${r.ulpMm.toFixed(3)} mm, world point off by ${r.worldErrMm.toFixed(3)} mm, view space off by ${r.viewErrMm.toFixed(3)} mm, vertex jitter ${r.jitterMm.toFixed(3)} mm = ${r.jitterPx.toFixed(3)} px at 6 m on a 1080 px view`);
}
S.log(JSON.stringify(out));
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
