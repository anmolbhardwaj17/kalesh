// P2-037: the vegetation views. Five places (India Gate lawns, a Lutyens avenue, a CP radial, an old city lane, a
// residential street), each at 2, 15 and 60 m up (eye height, a first floor view, a wide view), plus the wide canopy
// views of Kartavya Path and Kasturba Gandhi Marg. World metres of the pilot frame; heading is a compass bearing (0 north,
// 90 east). The player waits 14 m behind the camera, out of frame. Params: {only: [prefix...], heights: [2, 15, 60]}.
// Judged by eye against the dated photos of the area boards (harness/design/areas/*_board.jpg); the script checks
// the ring is attached and reports the vegetation counts of the live tiles.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const only = P.only || null;
const HEIGHTS = P.heights || [2, 15, 60];
const PLACES = [
  ['india_gate_lawn', 382.6, 444.8, 93, 'Kartavya Path walk east to India Gate, lawns both sides'],
  ['lutyens_kg_marg', 268.9, -542.1, 333, 'Kasturba Gandhi Marg north-west, Lutyens avenue'],
  ['cp_radial', 50.5, -1482.4, 303, 'Barakhamba Road north-west into Connaught Place'],
  ['old_city_lane', 953.0, -4171.2, 207, 'Dariba Kalan south'],
  ['residential', -146.7, -528.8, 62, 'Harish Chandra Mathur Lane east'],
];
// wide canopy views: [name, x, z, heading, height, distance ahead]
const WIDE = [
  ['wide_kartavya', 180.0, 520.0, 93, 45, 260, 'Kartavya Path from the north-west, India Gate ahead'],
  ['wide_kg_marg', 420.0, -250.0, 333, 40, 260, 'Kasturba Gandhi Marg from above, the avenue canopy'],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const problems = [];
const out = {};
const want = (name) => !only || only.some((p) => name.startsWith(p));
const view = async (name, x, z, heading, h, ahead) => {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const ok = await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  // the player stands on the ground a few frames after the teleport: read its height once it has settled
  await S.waitSim(0.5);
  const y = D.state().player.pos[1];
  const ty = h < 5 ? y + h * 0.9 : y;
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * ahead, ty, z + fz * ahead] });
  await S.waitSim(2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  await S.shot(name);
};
for (const [name, x, z, heading] of PLACES) {
  for (const h of HEIGHTS) {
    const n = `${name}_${h}m`;
    if (!want(n)) continue;
    await view(n, x, z, heading, h, h < 5 ? 40 : h < 30 ? 55 : 110);
  }
}
for (const [name, x, z, heading, h, ahead] of WIDE) {
  if (!want(name)) continue;
  await view(name, x, z, heading, h, ahead);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
out.vegetation = (D.state().world || {}).vegetation || null;
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
