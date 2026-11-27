// P2-472: walk-up shots of the frame planting (harness/data/fixtures/frame_planting_spots.json, tools/vegetation/frame_spots.mjs):
// per spot the player is parked 40 m behind the camera, the tiles attach, and the camera stands 8 m down a planted hedge
// row 1.7 m up looking back along it: shot fp_<id>; the frame p95 there (load-dependent) is logged.
const S = window.__sim;
const D = window.__game.debug;
const DATA = window.__scriptData || {};
const log = [];
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
D.hud(false);
for (const s of DATA.spots || []) {
  const h = Math.atan2(s.player[0] - s.cam[0], -(s.player[2] - s.cam[2]));
  await D.teleport([s.player[0], s.player[1], s.player[2], h]);
  await S.frames(30);
  await ready(`${s.id}: tiles attached`);
  await D.setCamera({ pos: s.cam, target: [s.bush[0] - (s.cam[0] - s.bush[0]) * 2, s.bush[1] + 0.3, s.bush[2] - (s.cam[2] - s.bush[2]) * 2] });
  await S.frames(40);
  await window.__shot(`fp_${s.id}`);
  const pf = await D.perf(2000);
  const p = (pf && pf.result) || pf || {};
  const veg = D.state().world.vegetation || {};
  log.push(`${s.id}: ${s.fromViewM} m from ${s.view}; p95 ${p.frameMs ? p.frameMs.p95 : p.p95FrameMs} ms, draw calls ${p.drawCalls}; vegetation ${JSON.stringify(veg)}`);
}
return { ok: true, log };
