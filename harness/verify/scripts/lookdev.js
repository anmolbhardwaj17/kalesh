// P2-825: the look-dev stage's shots (game/scenes/lookdev/, started with --scene=lookdev --asset=<id>[,<old id>]),
// run by tools/look/lookdev.mjs through shoot.mjs. params: {assets: [{id, poses: [{id, pos, target, fov}]}], lights:
// [{id, hour, shade}]} (the tool reads game/data/lookdev.json and frames the poses). Per light: the day clock pinned to
// its hour through timeOfDay (the look relights in place), the shadow-only roof shown for the open shade light (the
// stream layers hook), then every pose of every asset: shot lookdev_<asset>_<light>_<view>. Staging only: the
// camera is a debug camera, nothing in the scene is moved.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const assets = P.assets || [];
const lights = P.lights || [];
if (!assets.length || !lights.length) return S.failed('lookdev: no assets or lights in the params (run node tools/look/lookdev.mjs)');
await S.until(() => D.state().scene === 'lookdev', { sim: 20, label: 'the look-dev stage is loaded' });
await D.hud(false);
const out = { shots: [], lights: [] };
for (const l of lights) {
  await D.timeOfDay({ hour: l.hour, pin: true });
  await D.stream('layers', l.shade ? { show: ['lookdevshade'] } : { hide: ['lookdevshade'] });
  // the relight is at once for a pinned jump; a second for shadows and the grade to settle
  await S.waitSim(1.0);
  out.lights.push({ id: l.id, time: D.state().time });
  for (const a of assets) {
    for (const p of a.poses) {
      await D.setCamera({ pos: p.pos, target: p.target, fov: p.fov });
      await S.waitSim(0.25);
      const name = `lookdev_${a.id}_${l.id}_${p.id}`;
      await S.shot(name);
      out.shots.push(name);
    }
  }
}
await D.setCamera(null);
return S.ok(out);
