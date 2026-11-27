// P2-640 road studs: night (and one day) shots of the studs at a few places, with the placement counts per area grade.
// For each spot (lat, lon, compass heading of the drive) the player's vehicle stands there facing along the road, and:
//   chase   the camera 6.5 m behind and 3 m over the car looking 40 m ahead (the studs ahead in its beam)
//   back    the camera over the car looking back (the studs behind it, no beam: dark)
//   on/off  (spots with solar studs) the chase view with every solar stud forced on, then off (the blink pair)
//   traffic (traffic on) a moving vehicle near the spot, the camera 9 m to its side, 10 m behind, looking ahead of it
//   close   the camera 1.6 m from the nearest stud at eye height looking at it (the walk-up view)
// Shots p2640_<spot>_<view>_<light>.png; the log STUDS lists per spot the studs within 60 m by colour, state and kind
// and the counts of the live tiles per grade (city('studs')).
// Use: node harness/bin/shoot.mjs --query "time=22&traffic=on" --hud off --script harness/verify/scripts/p2640_studs.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const SPOTS = P.spots || [
  // the spawn pins (game/data/spawn_pins.json): cp_auto_stand, ito_flyover_south, rajpath_india_gate, chandni_chowk_east,
  // gali_car_entry
  { id: 'janpath', lat: 28.628839, lon: 77.219428, heading: 0 },
  { id: 'ring_ito', lat: 28.62559, lon: 77.246876, heading: 0 },
  { id: 'india_gate', lat: 28.610641, lon: 77.226026, heading: 63 },
  { id: 'nsm_poor', lat: 28.654237, lon: 77.236429, heading: 2 },
  { id: 'gali', lat: 28.657608, lon: 77.229239, heading: 171 },
];
const views = P.views || ['chase', 'back', 'on', 'off', 'traffic', 'close'];
const r = async (p) => {
  const x = await p;
  return x && x.result !== undefined ? x.result : x;
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 40, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const geo = await r(D.city('geo', { places: SPOTS.map((s) => ({ id: s.id, lat: s.lat, lon: s.lon })) }));
const out = { light, spots: [] };
for (const sp of SPOTS) {
  const g = geo.find((q) => q.id === sp.id);
  const hd = (sp.heading * Math.PI) / 180;
  const f = [Math.sin(hd), -Math.cos(hd)];
  await D.teleport([g.x, 0, g.z, hd]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 90, label: 'tiles attached' });
  // the stretch with the most studs 5 to 35 m ahead, from the pin forward up to 160 m (a pin often stands at a junction)
  let best = { o: 0, n: -1 };
  for (const o of [0, 30, 60, 90, 120, 160]) {
    const q = await r(D.city('studs', { at: [g.x + f[0] * (o + 20), g.z + f[1] * (o + 20)], r: 15 }));
    const n = (q.near || []).length;
    if (n > best.n) best = { o, n };
  }
  if (best.o > 0) {
    await D.teleport([g.x + f[0] * best.o, 0, g.z + f[1] * best.o, hd]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 90, label: 'tiles attached' });
  }
  await S.waitSim(P.warm || 3);
  const st = D.state().player || {};
  const pos = st.pos || [g.x, 0, g.z];
  const info = await r(D.city('studs', { at: [pos[0], pos[2]], r: 60 }));
  const near = info.near || [];
  const tally = { white: 0, yellow: 0, red: 0, cracked: 0, sunk: 0, dead: 0, solar: 0 };
  for (const s of near) {
    tally[['white', 'yellow', 'red'][s[3]]]++;
    if (s[4] === 1) tally.cracked++;
    if (s[4] === 2) tally.sunk++;
    if (s[4] === 3) tally.dead++;
    if (s[5] === 1) tally.solar++;
  }
  const rec = { id: sp.id, ahead: best.o, at: [Math.round(pos[0]), Math.round(pos[1] * 10) / 10, Math.round(pos[2])], near: near.length, tally, grades: info.grades, skipped: info.skipped, drawn: info.drawn, lamps: info.lamps, shots: [] };
  // the studs in the car's frame: metres ahead and to the right, the colour and kind (the log only)
  rec.frame = near
    .map((s) => [Math.round(((s[0] - pos[0]) * f[0] + (s[2] - pos[2]) * f[1]) * 10) / 10, Math.round(((s[0] - pos[0]) * -f[1] + (s[2] - pos[2]) * f[0]) * 10) / 10, s[3], s[5]])
    .filter((q) => q[0] > -10 && q[0] < 60)
    .sort((a, b) => a[0] - b[0])
    .slice(0, P.frameN || 0);
  const y = pos[1];
  // the game's chase camera sits about 6 m back and 2.5 m up; a little higher here so the vehicle hides less of its lane
  const chase = { pos: [pos[0] - f[0] * 6.5, y + 3.0, pos[2] - f[1] * 6.5], target: [pos[0] + f[0] * 40, y + 0.2, pos[2] + f[1] * 40] };
  const shoot = async (name, cam) => {
    await D.setCamera(cam);
    await D.frames(4);
    const n = `p2640_${sp.id}_${name}_${light}`;
    await S.shot(n);
    rec.shots.push(n);
  };
  await D.timeScale(0);
  if (views.includes('chase')) await shoot('chase', chase);
  if (views.includes('top')) await shoot('top', { pos: [pos[0] + f[0] * 4, y + 9, pos[2] + f[1] * 4], target: [pos[0] + f[0] * 12, y, pos[2] + f[1] * 12] });
  if (views.includes('back')) await shoot('back', { pos: [pos[0] + f[0] * 1, y + 1.6, pos[2] + f[1] * 1], target: [pos[0] - f[0] * 30, y + 0.2, pos[2] - f[1] * 30] });
  if (tally.solar > 0 && views.includes('on')) {
    await D.city('studs', { blink: 1 });
    await shoot('on', chase);
    await D.city('studs', { blink: 0 });
    await shoot('off', chase);
    await D.city('studs', { blink: -1 });
  }
  if (views.includes('traffic')) {
    const tr = await r(D.traffic('info'));
    // a moving vehicle 25 to 120 m off, so the player's own beam is not on the studs ahead of it
    const cands = ((tr && tr.agents) || []).filter((a) => a.speed > 2 && Math.hypot(a.pos[0] - pos[0], a.pos[2] - pos[2]) > 25 && Math.hypot(a.pos[0] - pos[0], a.pos[2] - pos[2]) < 120);
    if (cands.length) {
      const a = cands[0];
      const t2 = await r(D.traffic('info'));
      const b = ((t2 && t2.agents) || []).find((q) => q.id === a.id) || a;
      let dx = b.pos[0] - a.pos[0];
      let dz = b.pos[2] - a.pos[2];
      const l = Math.hypot(dx, dz);
      if (l < 1e-3) {
        dx = f[0];
        dz = f[1];
      } else {
        dx /= l;
        dz /= l;
      }
      const rx = -dz;
      const rz = dx;
      // a following driver's view (10 m behind it, 3 m to the side) and a view from across the road (9 m off)
      await shoot('traffic', { pos: [a.pos[0] - dx * 10 + rx * 3, a.pos[1] + 1.8, a.pos[2] - dz * 10 + rz * 3], target: [a.pos[0] + dx * 25, a.pos[1] + 0.1, a.pos[2] + dz * 25] });
      await shoot('traffic_side', { pos: [a.pos[0] - dx * 6 + rx * 9, a.pos[1] + 2.0, a.pos[2] - dz * 6 + rz * 9], target: [a.pos[0] + dx * 16, a.pos[1] + 0.1, a.pos[2] + dz * 16] });
      rec.traffic = { id: a.id, kind: a.kind, speed: a.speed };
    }
  }
  if (views.includes('close') && near.length) {
    // the nearest whole yellow (median edge) stud, else the nearest one: the owner's reference is an amber prism
    const pool = near.filter((s) => s[3] === 1 && s[4] === 0 && s[5] === 0);
    const list = pool.length ? pool : near;
    let best = list[0];
    for (const s of list) if (Math.hypot(s[0] - pos[0], s[2] - pos[2]) < Math.hypot(best[0] - pos[0], best[2] - pos[2])) best = s;
    await shoot('close', { pos: [best[0] - f[0] * 1.2 + 0.6, best[1] + 1.0, best[2] - f[1] * 1.2], target: [best[0], best[1] + 0.01, best[2]] });
  }
  await D.timeScale(1);
  out.spots.push(rec);
}
await D.setCamera(null);
const all = await r(D.city('studs'));
out.live = { placed: all.placed, grades: all.grades, skipped: all.skipped, tiles: all.tiles };
S.log('STUDS', out);
return S.ok(out);
