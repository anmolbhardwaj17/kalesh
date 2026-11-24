// P2-313 round 2: the Chowk shop fronts at the five time of day presets of the picker (P2-319, game/core/time_presets.gd:
// dawn, morning, afternoon, evening, night), picked with the L key as a player would; one view along the south walk
// (the p2313_shop_fronts.js walk_front pose). Shots p13t_<preset>.
// Use: shoot.mjs --hud off --script harness/verify/scripts/p2313_presets.js
const S = window.__sim;
const D = S.D;
const key = (k) => D.fly('key', { key: k });
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport([1318, 0, -4316]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
await S.waitSim(0.5);
const r = (await D.city('surface', { points: [[1288.0, -4323.0]] }))[0] || {};
const base = D.state().player.pos[1];
const y = r.drawn ? r.drawnY : base;
await D.setCamera({ pos: [1288.0, y + 1.6, -4323.0], target: [1274.0, y + 0.8, -4326.6] });
const log = [];
const seen = new Set();
for (let i = 0; i < 7 && seen.size < 5; i++) {
  await key('L');
  await S.waitSim(2.5);
  const st = D.state();
  const p = (st.pause && st.pause.preset) || '';
  if (!p || seen.has(p)) continue;
  seen.add(p);
  await S.shot(`p13t_${p}`);
  log.push(`${p} ${st.time.clock}`);
}
await D.setCamera(null);
return { ok: seen.size === 5, reason: seen.size === 5 ? '' : `presets seen: ${[...seen].join(',')}`, log };
