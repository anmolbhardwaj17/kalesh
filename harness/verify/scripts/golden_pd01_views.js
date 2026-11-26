// P2-146: the fixed views of the golden street, the Red Fort crossing (block PD-01), harness/design/GOLDEN_STREET.md
// section "Fixed views". Every golden street task and its verifier shoot these same frames, in the light the game is
// started with (--query "time=15" day, "time=19" dusk, "time=22" night); each shot is named <view>_<light>.
// World metres = final_network.json game km x 1000 plus the tile index offset of the bake: x = km x * 1000 + 621.6,
// z = -(km y * 1000) + 467.2 (game/world/tiles/index.json "offset"). Heading is a compass bearing (0 north, 90 east);
// -1 is a top view. The player waits 14 m behind the camera, out of frame. The script only checks the ring is attached;
// the shots are judged by eye against GOLDEN_STREET.md and the target board.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_views.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  // [name, x, z, heading, camera height m]
  ['pd01_top', 1341.6, -4232.8, -1, 320],
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_market_fp_s', 1323.8, -4287.8, 190, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
  ['pd01_chowk_mouth_w', 1313.6, -4304.8, 274, 1.7],
  ['pd01_chowk_to_fort', 1281.6, -4306.8, 94, 1.7],
  ['pd01_to_lahori', 1349.6, -4307.8, 84, 1.7],
  ['pd01_fortside_to_market', 1340.6, -4229.8, 275, 1.7],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7],
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4],
];
const only = P.only || null;
// pose: stage the one view of `only` and leave the camera there, no shot (a look proof pose, lookproof.mjs --perf)
const pose = P.pose === true;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour };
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
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10 };
  if (pose) return S.ok(out);
  await S.shot(`${name}_${light}`);
}
await D.setCamera(null);
return S.ok(out);
