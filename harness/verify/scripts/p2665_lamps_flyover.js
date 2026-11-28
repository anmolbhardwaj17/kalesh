// P2-665: street lamp poles through a flyover deck and a pylon leg on the footpath (owner 2026-11-28, the Yamuna bank at
// the ITO bridge at night, 6 m up, heading east: harness/reports/owner/2026-11-28_lamps_through_flyover.png). Teleports
// to the owner's place on the bank (west of the fly place yamuna_ito, game/data/fly_places.json: the ramp of the bridge
// with the deck on its north side, where two poles of the ramp below stood through the deck at about 2712 to 2718,
// -1208 and a 220 kV pylon at 2720, -1199 had a leg on the footpath), sets the owner's camera and takes the shot
// p2665_<view>, then counts the rig's poles within 120 m whose column, arm or head meets a collider or a drawn
// surface over them (stream('probe') from 3 m over the head: anything between 0.4 m over the foot and 0.5 m over the
// head). Logs LAMPCLEAR {views: {name: {poles, pierced, stats}}}; fails when a pole is pierced.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2665_lamps_flyover.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const POLE_H = 8.5;
const ARM = 1.8;
// [name, camera x, z, height over the ground, target x, z, target height over the ground]
const VIEWS = P.views || [
  ['ito_bank_6m', 2686.0, -1214.0, 6.0, 2786.0, -1216.0, -6.0],
  ['ito_bank_2m', 2700.0, -1206.0, 2.0, 2740.0, -1206.0, 3.0],
  ['ito_bank_40m', 2650.0, -1150.0, 40.0, 2730.0, -1205.0, 0.0],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const out = { views: {} };
let pierced = 0;
for (const [name, x, z, h, tx, tz, th] of VIEWS) {
  await D.teleport([x, 0, z]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 120, label: `${name}: tiles attached` });
  const g0 = await D.stream('probe', { x, z });
  const y = (g0 && (g0.result || g0).drawnY) ?? D.state().player.pos[1];
  const g = await D.stream('probe', { x: tx, z: tz });
  const ty = ((g && (g.result || g).drawnY) ?? y) + th;
  await D.setCamera({ pos: [x, y + h, z], target: [tx, ty, tz] });
  await S.waitSim(4);
  await S.until(() => D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 60, label: `${name}: view tiles attached` });
  await S.waitSim(2);
  await S.shot(`p2665_${name}`);
  const ab = await D.stream('lamps', {});
  const r = (ab && (ab.result || ab)) || {};
  const view = { poles: 0, pierced: [], stats: r.stats };
  for (const [head, , fixed] of r.pools || []) {
    if (fixed) continue;
    view.poles++;
    const footY = head[1] - (POLE_H - 0.15);
    // the head and the column (the pole stands ARM back from the head, away from the pool)
    const pool = (r.pools.find((p) => p[0] === head) || [])[1];
    const ox = pool ? pool[0] - head[0] : 0;
    const oz = pool ? pool[2] - head[2] : 0;
    const ol = Math.hypot(ox, oz) || 1;
    for (const [px, pz, from] of [[head[0], head[2], footY + POLE_H - 1.5], [head[0] - (ox / ol) * ARM, head[2] - (oz / ol) * ARM, footY + 0.4]]) {
      const p = await D.stream('probe', { x: px, z: pz, y: head[1] + 3 });
      const q = (p && (p.result || p)) || {};
      const hit = [q.colliderY, q.drawnY].filter((v) => typeof v === 'number' && v > from && v < head[1] + 0.5);
      if (hit.length) { view.pierced.push({ head, at: [px, pz], y: hit, material: q.material }); break; }
    }
  }
  pierced += view.pierced.length;
  out.views[name] = view;
}
await D.setCamera(null);
S.log('LAMPCLEAR', out);
return pierced ? S.failed(`${pierced} poles meet a surface over them`) : S.ok({ views: Object.keys(out.views) });
