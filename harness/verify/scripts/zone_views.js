// P2-365: the fixed views of a zone (harness/data/zone_views.json `views`; for PD-01 the golden street's ten,
// GOLDEN_STREET.md section 7), shot in the light the game is started with (--query "time=15" day, "time=19" dusk,
// "time=22" night); each shot is named <view>_<light>. The views are [name, world x, z, compass heading (0 north, 90
// east; -1 a top view), camera height m]; world metres from game km: x = km x * 1000 + 621.6, z = -(km y * 1000) + 467.2.
// The player waits 14 m behind the camera, out of frame. The script only checks the ring is attached and prints each
// view's pose as the camera holds it; the shots are judged by eye against the zone's study and target board.
// params: zone (the zone id, required), only ([view names]), pose (true: stage the one view of `only` and leave the
// camera there, no shot: a look proof pose, lookproof.mjs --perf).
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/zone_views.js --params '{"zone":"PD-01"}'
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews(P.zone) : { ok: false, reason: 'the driver has no __zoneViews (harness/bin/godotdriver.mjs)' };
if (!Z.ok) return S.failed(`zone_views.js: ${Z.reason}`);
const VIEWS = Z.zone.views;
const only = P.only || null;
const pose = P.pose === true;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { zone: Z.id, light, hour };
// the pose the camera holds: its place and its compass heading (from its direction; -1 looking straight down)
const held = () => {
  const c = D.state().camera || {};
  const p = c.pos || [0, 0, 0];
  const d = c.dir || [0, 0, -1];
  const flat = Math.hypot(d[0], d[2]);
  const hd = flat < 0.2 ? -1 : Math.round((((Math.atan2(d[0], -d[2]) * 180) / Math.PI + 360) % 360) * 10) / 10;
  return { x: Math.round(p[0] * 10) / 10, z: Math.round(p[2] * 10) / 10, heading: hd, camY: Math.round(p[1] * 10) / 10 };
};
for (const [name, x, z, heading, h] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = heading < 0 ? 0 : Math.sin(rad);
  const fz = heading < 0 ? 0 : -Math.cos(rad);
  const ok = await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.06], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(heading < 0 ? 3 : 2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10, held: held() };
  S.log(`VIEW ${name}: data ${x}, ${z}, heading ${heading}, ${h} m; held ${JSON.stringify(out[name].held)}; ground y ${out[name].y}`);
  if (pose) return S.ok(out);
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
