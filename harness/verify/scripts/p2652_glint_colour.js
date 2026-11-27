// P2-652 the road stud glints' colour at night (owner 2026-11-28: the studs read white, most should read red or amber).
// For each spot (lat, lon, compass heading) the player's vehicle stands on the road (the stretch with the most studs
// ahead, as p2640_studs.js), the chase camera 6.5 m behind and 3 m up looks 40 m ahead, one shot, then the glints drawn
// in that frame with their screen pixels and the quad colour (city('studs', {glints: true}) `glintList`). The colour
// of each glint is read off the shot by tools/look/glint_colour.mjs from the GLINTS log line.
// Use: node harness/bin/shoot.mjs --query "time=22&traffic=on" --hud off --script harness/verify/scripts/p2652_glint_colour.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const SPOTS = P.spots || [
  { id: 'janpath', lat: 28.628839, lon: 77.219428, heading: 0 },
  { id: 'nsm', lat: 28.654237, lon: 77.236429, heading: 2 },
  { id: 'ring_ito', lat: 28.62559, lon: 77.246876, heading: 0 },
];
const r = async (p) => {
  const x = await p;
  return x && x.result !== undefined ? x.result : x;
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 40, label: 'the city ring is attached' });
const geo = await r(D.city('geo', { places: SPOTS.map((s) => ({ id: s.id, lat: s.lat, lon: s.lon })) }));
const out = { spots: [] };
for (const sp of SPOTS) {
  const g = geo.find((q) => q.id === sp.id);
  const hd = (sp.heading * Math.PI) / 180;
  const f = [Math.sin(hd), -Math.cos(hd)];
  await D.setCamera(null);
  await D.teleport([g.x, 0, g.z, hd]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 90, label: 'tiles attached' });
  let best = { o: 0, n: -1 };
  for (const o of P.ahead !== undefined ? [P.ahead] : [0, 30, 60, 90, 120, 160]) {
    const q = await r(D.city('studs', { at: [g.x + f[0] * (o + 20), g.z + f[1] * (o + 20)], r: 15 }));
    const n = (q.near || []).length;
    if (n > best.n) best = { o, n };
  }
  if (best.o > 0) {
    await D.teleport([g.x + f[0] * best.o, 0, g.z + f[1] * best.o, hd]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 90, label: 'tiles attached' });
  }
  await S.waitSim(P.warm || 3);
  const pos = (D.state().player || {}).pos || [g.x, 0, g.z];
  const y = pos[1];
  await D.timeScale(0);
  await D.setCamera({ pos: [pos[0] - f[0] * 6.5, y + 3.0, pos[2] - f[1] * 6.5], target: [pos[0] + f[0] * 40, y + 0.2, pos[2] + f[1] * 40] });
  await D.frames(6);
  const name = `p2652_${sp.id}_glints`;
  await S.shot(name);
  const info = await r(D.city('studs', { glints: true, at: [pos[0], pos[2]], r: 80 }));
  const tally = { white: 0, yellow: 0, red: 0 };
  for (const s of info.near || []) tally[['white', 'yellow', 'red'][s[3]]]++;
  out.spots.push({ id: sp.id, shot: name, ahead: best.o, at: pos.map((v) => Math.round(v)), studs: tally, glints: info.glintList || [] });
  await D.timeScale(1);
}
await D.setCamera(null);
S.log('GLINTS', out);
return S.ok({ spots: out.spots.map((s) => ({ id: s.id, glints: s.glints.length, studs: s.studs })) });
