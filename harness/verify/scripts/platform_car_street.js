// P2-345: a platform car in the golden street's traffic, seen from the zone's fixed views. Starts the zone's traffic
// (zone_views.json life.traffic_zone, seed), holds each view's camera (as zone_views.js poses it) and waits, sim time
// running, until a traffic body drawn by `model` is in front of the camera between minM and maxM metres and within
// the frame's middle (|bearing| under maxDeg), then shoots <view>_<model>_<light>. Prints each catch: the agent, its
// distance and bearing, its body's height over the drawn ground under its four corners (the wheels on the road), and
// the models in view. A view that sees no such body within waitS s is a log line and no shot (not a failure: the
// traffic is not staged). Also counts the parked vehicles of the plot pass drawn by the model (stream node names
// Plots_parked_<model>_*). params: {zone ('PD-01'), views ([names]), model ('suv_bichhoo'), seed (7), settle (20),
// minM (7), maxM (45), maxDeg (22), waitS (150)}.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/platform_car_street.js --params '{"views":["pd01_south_drive"]}'
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const zoneId = P.zone || 'PD-01';
const Z = window.__zoneViews ? window.__zoneViews(zoneId) : { ok: false, reason: 'no __zoneViews' };
if (!Z.ok) return S.failed(`platform_car_street.js: ${Z.reason}`);
const MODEL = P.model || 'suv_bichhoo';
const want = P.views || ['pd01_south_drive', 'pd01_fortside_to_market'];
const minM = P.minM ?? 7;
const maxM = P.maxM ?? 45;
const maxDeg = P.maxDeg ?? 22;
const waitS = P.waitS ?? 150;
const TZ = (Z.zone.life || {}).traffic_zone;
if (!TZ) return S.failed(`platform_car_street.js: zone ${zoneId} names no traffic zone`);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const views = Z.zone.views.filter((v) => want.includes(v[0]));
const attached = () => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0;
await D.teleport([views[0][1], 0, views[0][2]]);
await S.until(attached, { sim: 40, label: 'tiles attached' });
const st = await D.traffic('start', { zone: TZ, seed: P.seed ?? 7 });
if (!st.zone || st.zone.id !== TZ) return S.failed(`the traffic zone ${TZ} did not start`);
await S.waitSim(P.settle ?? 20);
const out = { model: MODEL, light, views: {} };
for (const [name, x, z, heading, h] of views) {
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(attached, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  let caught = null;
  let inView = {};
  for (let t = 0; t < waitS && !caught; t += 0.5) {
    await S.waitSim(0.5);
    const info = await D.traffic('info');
    inView = {};
    for (const a of info.agents || []) {
      const dx = a.pos[0] - x;
      const dz = a.pos[2] - z;
      const d = Math.hypot(dx, dz);
      const along = dx * fx + dz * fz;
      const bear = (Math.atan2(dx * -fz + dz * fx, along) * 180) / Math.PI;
      if (along <= 0 || d > 120 || Math.abs(bear) > 37) continue;
      inView[a.model || a.mode] = (inView[a.model || a.mode] || 0) + 1;
      if (a.model === MODEL && d >= minM && d <= maxM && Math.abs(bear) <= maxDeg && !caught) caught = { id: a.id, d, bear, pos: a.pos, head: a.head, speed: a.speed, t };
    }
  }
  if (!caught) {
    S.log(`VIEW ${name}: no ${MODEL} between ${minM} and ${maxM} m in the frame within ${waitS} s; in view ${JSON.stringify(inView)}`);
    out.views[name] = { caught: null, inView };
    continue;
  }
  // the shot first, while the body is where it was caught
  await S.shot(`${name}_${MODEL}_${light}`);
  // the body's corners over the drawn ground (the wheels on the road): its footprint from meta dims via the pick is not
  // in the hook, so the four points 1.3 m ahead and behind and 0.8 m to each side of its middle
  const hd = caught.head || [fx, fz];
  const hl = Math.hypot(hd[0], hd[1]) || 1;
  const f = [hd[0] / hl, hd[1] / hl];
  const l = [-f[1], f[0]];
  const pts = [];
  for (const a of [1.3, -1.3]) for (const b of [0.8, -0.8]) pts.push([caught.pos[0] + f[0] * a + l[0] * b, caught.pos[2] + f[1] * a + l[1] * b]);
  const surf = await D.city('surface', { points: pts });
  const gaps = surf.map((s) => (Number.isFinite(s.drawnY) ? Math.round((caught.pos[1] - s.drawnY) * 100) / 100 : null));
  S.log(`VIEW ${name}: ${MODEL} agent ${caught.id} at ${caught.d.toFixed(1)} m, bearing ${caught.bear.toFixed(1)} deg, ${caught.speed.toFixed(1)} m/s after ${caught.t} s; its base over the drawn ground at the four wheel points ${JSON.stringify(gaps)} m; in view ${JSON.stringify(inView)}`);
  out.views[name] = { caught: { ...caught, gaps }, inView };
}
await D.setCamera(null);
// the parked ones of the plot pass drawn by the model: the MultiMesh nodes named Plots_parked_<model>_<band>_<tile>
// (7 bands a tile group), counted through stream('layers') with `unflat` (clears an override no one set: a no-op)
const pat = `Plots_parked_${MODEL}_*`;
const lr = await D.stream('layers', { unflat: [pat] });
const nodes = lr && lr[pat] ? lr[pat].meshes : null;
out.parkedNodes = nodes;
S.log(`PARKED ${MODEL}: ${nodes} band nodes (${nodes === null ? '?' : nodes / 7} tile groups)`);
return S.ok(out);
