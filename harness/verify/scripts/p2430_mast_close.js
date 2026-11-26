// P2-430: the twin-arm road mast (library kind lamp_street_pole) for its critic: on the props test street alone (front,
// three quarter, the foot at 2.5 m and the head at about 2 m, the poses of harness/data/props_street_jobs.json), and in
// the golden corridor at 2 m on the fort side footpath, looking south along Netaji Subhash Marg as owner Street View 01
// (2025-10) does, and up at the heads from the foot. Shots mast_<view>_<light>, in the light the game is started with.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/p2430_mast_close.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const STREET = [
  ['street_front', [84.2, 1.75, 12.71], [84.2, 1.75, 1]],
  ['street_q3', [76.3, 3.25, 10.42], [84.2, 1.75, 1]],
  ['street_foot_2m', [84.75, 1.65, 2.5], [84.2, 0.7, 1]],
  ['street_head_2m', [85.26, 8.8, 3.27], [84.2, 9.15, 1]],
  ['street_head_side', [86.6, 9.6, 1.4], [84.2, 9.2, 1]],
];
// the corridor: the fort side kerb mast at km [0.7208, 4.705] (world about 1342.4, -4237.8; the game snaps it: its foot
// is read from the lamp probe). [name, metres south of the foot (less than 0: north of it, the mast ahead), metres out toward the road, eye height, look: 'south'
// along the road 40 m, or 'head' up at the mast's head]
const NEAR = [1342.4, -4237.8];
const CITY = [
  ['corridor_2m_south', -2.0, 0.6, 1.7, 'south'],
  ['corridor_2m_up', 1.6, 0.3, 1.6, 'head'],
  ['corridor_10m', 10.0, 0.6, 1.7, 'head'],
];
const out = { light, shots: [] };
if (P.street !== false) {
  await D.load('props');
  await S.until(() => D.state().scene === 'props', { sim: 20, label: 'the props street is loaded' });
  await D.hud(false);
  await D.stream('layers', { hide: ['figure_*'] });
  await S.waitSim(1.0);
  for (const [name, pos, target] of STREET) {
    await D.setCamera({ pos, target });
    await S.waitSim(0.5);
    await S.shot(`mast_${name}_${light}`);
    out.shots.push(`mast_${name}_${light}`);
  }
}
if (P.city !== false) {
  await D.load('city');
  await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
  await D.hud(false);
  for (const [name, south, toRoad, h, look] of CITY) {
    await D.teleport([NEAR[0] - 8, 0, NEAR[1] + 20]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
    await D.setCamera({ pos: [NEAR[0], D.state().player.pos[1] + 30, NEAR[1] + 20], target: [NEAR[0], D.state().player.pos[1], NEAR[1]] });
    await S.waitSim(1);
    const lr = await D.stream('lamps', {});
    const masts = ((lr && (lr.result || lr)) || {}).masts || [];
    let m = null;
    for (const q of masts) if (!m || Math.hypot(q[0][0] - NEAR[0], q[0][2] - NEAR[1]) < Math.hypot(m[0][0] - NEAR[0], m[0][2] - NEAR[1])) m = q;
    if (!m) return S.failed('no mast near the corridor point');
    const f = m[0];
    const x = f[0] + m[1][0] * toRoad;
    const z = f[2] + m[1][1] * toRoad + south;
    const g = await D.stream('probe', { x, z });
    const y = ((g && (g.result || g).drawnY) ?? f[1]);
    const target = look === 'south' ? [x - 2, y + 5.0, z + 40] : [f[0], f[1] + 9.0, f[2]];
    await D.setCamera({ pos: [x, y + h, z], target });
    await S.waitSim(2);
    await S.shot(`mast_${name}_${light}`);
    out.shots.push(`mast_${name}_${light}`);
  }
}
await D.setCamera(null);
return S.ok(out);
