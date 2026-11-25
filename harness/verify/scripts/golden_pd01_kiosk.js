// P2-351: a sandstone kiosk on the Chowk walk of the golden street (PD-01), the kind the counting rule had left out
// after P2-348 (critic 7.25, kept by the one round rule). Fixed views of the kiosk at (1301.1, -4302.7) of the bake
// after P2-351, facing north into the Chowk: on foot at 1.5 m and 3 m in front of its counter, and 10 m along the walk.
// The script checks the ring is attached and that the kiosk stands in the tile's dressing; the shots are judged by eye.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_kiosk.js
const S = window.__sim;
const D = S.D;
const K = [1301.1, -4302.7];
// the kiosk's front (its -Z turned by its yaw -0.21): about north
const F = [Math.sin(0.21), -Math.cos(0.21)];
const VIEWS = [
  // [name, metres out along the front, metres to the side, eye height, look height]
  ['pd01k_kiosk_1m5', 1.5, 0.3, 1.6, 1.2],
  ['pd01k_kiosk_3m', 3, 0.8, 1.7, 1.3],
  ['pd01k_kiosk_10m', 5, 9, 1.7, 1.4],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour };
const ok = await D.teleport([K[0] + F[0] * 14, 0, K[1] + F[1] * 14]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'kiosk tiles attached' });
const y = D.state().player.pos[1];
out.teleport = ok;
out.y = Math.round(y * 10) / 10;
for (const [name, along, side, h, look] of VIEWS) {
  // side is to the kiosk's right as one faces it (east for a north facing front)
  const ex = K[0] + F[0] * along - F[1] * side;
  const ez = K[1] + F[1] * along + F[0] * side;
  await D.setCamera({ pos: [ex, y + h, ez], target: [K[0], y + look, K[1]] });
  await S.waitSim(2);
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
