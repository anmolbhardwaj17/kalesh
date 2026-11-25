// P2-364: the buildings inside the Red Fort (owner 2026-11-25, his night view from 36 m up: "you have just made red
// blocks"). The owner's view again (the fly list's Red Fort place, 36 m over the ground, looking east), then each kind
// at the distances OWNER_EYE.md names (landmarks at 1 to 3 m and 10 m, the kind's photo distance), the fort in the
// city, and the Lahori Gate's flag from the Chowk (its face to the street). World metres; the fort stands at
// (1749.26, -4260.08), its kit frame is world minus that. Each view: [name, camera x, z, height over the ground,
// target x, z, target height]. The player waits 14 m behind the camera, out of frame. Shots fi_<view>_<light>.
// Use: node harness/bin/shoot.mjs --query "time=11" --hud off --script harness/verify/scripts/p2364_fort_interior.js
//      [--params '{"only":["fi_owner"]}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const FX = 1749.26;
const FZ = -4260.08;
const K = (x, z) => [FX + x, FZ + z];
const V = (name, c, h, t, th) => [name, ...K(c[0], c[1]), h, ...K(t[0], t[1]), th];
const VIEWS = [
  // the Naubat Khana from the Chhatta Chowk side, 35 m and at 3 m under its iwan
  V('fi_naubat_35m', [-34, -27], 1.7, [1, -27], 9.0),
  V('fi_naubat_3m', [-11, -24], 1.7, [-7, -27], 4.0),
  // the Diwan-i-Aam across its lawn, and at 3 m in its arcade
  V('fi_diwan_45m', [72, -19], 1.7, [134, -19], 6.0),
  V('fi_diwan_3m', [113, -28], 1.7, [121, -21], 3.5),
  // a museum barrack (three storeys) at 40, 10 and 2 m
  V('fi_barrack_40m', [42, -148], 1.7, [100, -116], 8.0),
  V('fi_barrack_10m', [72, -128], 1.7, [84, -118], 5.0),
  V('fi_barrack_2m', [80, -112], 1.6, [84, -110], 2.4),
  // the two storey lime barracks (the ASI office) at 25 m
  V('fi_office_25m', [-60, -150], 1.7, [-97, -172], 5.0),
  // the marble palaces on the river side: Rang Mahal at 30 m, the Diwan-i-Khas and Khas Mahal at 30 m, a niche at 2 m
  V('fi_rang_30m', [205, -10], 1.7, [249, -15], 5.0),
  V('fi_khas_17m', [226, -102], 1.7, [254, -102], 5.0),
  V('fi_marble_2m', [233, -16], 1.6, [236, -15], 2.2),
  // the Moti Masjid's domes over its wall
  V('fi_masjid_25m', [185, -120], 1.7, [211, -144], 9.0),
  // Chhatta Chowk: down its street from the gate end, and a shop at 2 m
  V('fi_chhatta_street', [-206, -38], 1.7, [-170, -38], 4.0),
  V('fi_chhatta_shop_2m', [-188, -39.5], 1.6, [-188, -42.5], 1.6),
  // the conservation workshop under scaffold at 6 m, the canteen at 8 m
  V('fi_yard_6m', [-38, 118], 1.7, [-50, 123], 2.5),
  V('fi_canteen_8m', [40, 70], 1.7, [37, 85], 1.8),
  // the fort in the city: high in the south-west over Chandni Chowk's roofs, looking north-east over the walls
  V('fi_wide', [-370, 150], 80.0, [60, -110], 0.0),
  // the Lahori Gate's flag from the Chowk's mouth on the crossing (its face to the street)
  ['fi_flag_chowk', 1352.6, -4304.6, 1.7, 1523.0, -4299.0, 41.5],
  ['fi_flag_100m', 1420.0, -4300.0, 1.7, 1523.0, -4299.0, 42.0],
  // (owner 2026-11-25: "too dark in daytime ... almost dark purple") the Lahori Gate from the plaza at eye height and
  // from 34 m up in front of it, as his two screenshots
  ['fi_gate_plaza', 1430.0, -4318.0, 1.7, 1523.0, -4299.0, 16.0],
  ['fi_gate_34m', 1468.0, -4326.0, 34.0, 1523.0, -4299.0, 20.0],
  // the owner's own view (his screenshot): 36 m over the west wall just north of the Lahori Gate, looking east inside
  V('fi_owner_gate', [-246, -95], 36.0, [-146, -80], 16.6),
];
const only = P.only || null;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour };
const stage = async (name, x, z, h, tx, tz, th) => {
  const dx = tx - x;
  const dz = tz - z;
  const len = Math.hypot(dx, dz) || 1;
  const ok = await D.teleport([x - (dx / len) * 14, 0, z - (dz / len) * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  let kit = await D.city('kit');
  for (let i = 0; i < 60 && !kit.ready; i++) {
    await S.waitSim(0.5);
    kit = await D.city('kit');
  }
  const surf = (await D.city('surface', { points: [[x, z]] }))[0];
  const y = surf && surf.drawn ? surf.drawnY : D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [tx, y + th, tz] });
  await S.waitSim(2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  await S.shot(`${name}_${light}`);
};
// the owner's view: the fly list's Red Fort (game/data/fly_places.json), 36 m over the ground, heading east, the
// horizon a third down the frame as in his screenshot
if (!only || only.includes('fi_owner')) {
  const [pl] = await D.city('geo', { places: [{ id: 'red_fort', lat: 28.65616, lon: 77.24014 }] });
  const pitch = (-11 * Math.PI) / 180;
  await stage('fi_owner', pl.x, pl.z, 36.0, pl.x + 100 * Math.cos(pitch), pl.z, 36.0 + 100 * Math.sin(pitch));
  out.fi_owner.at = [Math.round(pl.x), Math.round(pl.z)];
}
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await stage(name, x, z, h, tx, tz, th);
}
const kit = await D.city('kit');
await D.setCamera(null);
const inner = kit.landmarks.find((l) => l.id === 'red_fort_interior');
out.interior = inner ? { triangles: inner.triangles, maxPartTriangles: inner.maxPartTriangles, parts: inner.parts, buildMs: inner.buildMs } : null;
// (round 2) the level each of the fort's landmarks draws at the last view (the inside is three landmarks)
out.levels = kit.landmarks.filter((l) => l.id.startsWith('red_fort')).map((l) => [l.id, l.level]);
if (!inner) return S.failed('no red_fort_interior landmark in city(kit)', out);
return S.ok(out);
