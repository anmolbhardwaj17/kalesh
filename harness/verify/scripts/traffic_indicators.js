// P2-634: a traffic body's lit indicator, held on a lit frame. The zone pd01 runs (seed 7) with the player's car at the
// golden street; up to 60 s of sim the script waits for a visible car or auto within 200 m of the player that signals
// (traffic('info') ind != 0) with its lamps lit (indLit), holds the sim there, puts a debug camera 5 m off the
// signalling side, 3 m ahead of the body (its front) and then 3 m behind it (its rear), and shoots each
// (traffic_ind_front, traffic_ind_rear), then the same views on a dark frame (traffic_ind_front_off, _rear_off).
// Needs: a signalling body found; traffic('info').indicators.cards > 0 on the lit frame (the glow's MultiMesh has
// cards) and 0 lit cards counted for it on the dark one.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const problems = [];
const out = {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
await D.vehicle('use', { id: 'car' });
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
D.hud(false);
await S.waitSim(8);
const held = async (fn) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};
const pick = (info, lit) => info.agents.find((a) => a.ind && a.indLit === lit && ['car', 'auto'].includes(a.kind) && !(a.pos[0] === 0 && a.pos[2] === 0)
  && Math.hypot(a.pos[0] - D.state().player.pos[0], a.pos[2] - D.state().player.pos[2]) < 200 && (!out.id || a.id === out.id));
const views = async (a, sfx) => {
  const [hx, hz] = a.head;
  const lx = hz; const lz = -hx; // the body's left (world x east, z south)
  const s = a.ind < 0 ? 1 : -1;
  for (const [end, k] of [['front', 3], ['rear', -3]]) {
    const pos = [a.pos[0] + hx * k * 1.6 + lx * s * 5, a.pos[1] + 1.5, a.pos[2] + hz * k * 1.6 + lz * s * 5];
    await D.setCamera({ pos, target: [a.pos[0] + hx * k * 0.6, a.pos[1] + 0.8, a.pos[2] + hz * k * 0.6] });
    await S.frames(3);
    await S.shot(`traffic_ind_${end}${sfx}`);
  }
};
for (let k = 0; k < 600; k++) {
  const info = await D.traffic('info');
  const g = info.indicators || {};
  out.maxSignalling = Math.max(out.maxSignalling || 0, g.signalling || 0);
  out.maxCards = Math.max(out.maxCards || 0, g.cards || 0);
  const a = pick(info, true);
  if (a) {
    out.id = a.id;
    await held(async () => {
      const i2 = await D.traffic('info');
      const b = i2.agents.find((x) => x.id === a.id);
      out.lit = { id: b.id, kind: b.kind, model: b.model, ind: b.ind, indLit: b.indLit, from: b.from, glow: i2.indicators };
      await views(b, '');
      out.litAfterViews = (await D.traffic('info')).indicators;
    });
    break;
  }
  await S.waitSim(0.1);
}
if (!out.id) return S.failed('no traffic car or auto signalled near the player in 60 s', out);
if (!(out.litAfterViews && out.litAfterViews.cards > 0)) problems.push(`the lit frame drew ${out.litAfterViews && out.litAfterViews.cards} glow cards`);
// the dark frame of the same body
for (let k = 0; k < 40; k++) {
  const info = await D.traffic('info');
  const a = info.agents.find((x) => x.id === out.id);
  if (!a || !a.ind) break;
  if (!a.indLit) {
    await held(async () => {
      await views(a, '_off');
      out.dark = (await D.traffic('info')).indicators;
    });
    break;
  }
  await S.waitSim(0.05);
}
await D.setCamera(null);
S.log('traffic indicators', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
