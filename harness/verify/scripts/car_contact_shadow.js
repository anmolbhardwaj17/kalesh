// P2-639: the contact shadow under the traffic and parked vehicles (game/vehicles/platform/contact_shadow.gd,
// car_contact.gdshader), seen close. Starts the zone's traffic like platform_car_street.js, holds the camera at the view
// `view` (pd01_south_drive), waits for a moving platform car (`models`) within 60 m, stops the sim (timeScale 0) and
// shoots it from its side at `nearM` (2 m from the body, 1.2 m eye) and at `farM` (10 m, 1.6 m eye): contact_traffic_2m,
// contact_traffic_10m (+ _<light>). Then a parked platform car the view's camera sees (traffic('seen')): contact_parked_2m
// and contact_parked_10m from the side that faces the view `parkedView`. Each close shot also as <name>_off (the
// contact shadows hidden, the A/B; params ab false skips it). Then the shadow's frame cost: stream('record') at the held
// view with the shadows shown and hidden (stream('layers') hide/show CarShadow*), each `recS` s, printed with the draw
// calls (not a gate). params: {zone ('PD-01'), view ('pd01_south_drive'), models, seed (7), settle (20), nearM (2),
// farM (10), recS (4), cost (true), ab (true), parkedView ('pd01_fortside_to_market')}.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/car_contact_shadow.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const zoneId = P.zone || 'PD-01';
const Z = window.__zoneViews ? window.__zoneViews(zoneId) : { ok: false, reason: 'no __zoneViews' };
if (!Z.ok) return S.failed(`car_contact_shadow.js: ${Z.reason}`);
const MODELS = P.models || ['suv_bichhoo', 'hatch_aalu', 'hatch_balloono', 'sedan_desire', 'mpv_yatriga', 'van_ekko', 'mpv_tribe'];
const nearM = P.nearM ?? 2;
const farM = P.farM ?? 10;
const TZ = (Z.zone.life || {}).traffic_zone;
const view = Z.zone.views.find((v) => v[0] === (P.view || 'pd01_south_drive'));
if (!TZ || !view) return S.failed('car_contact_shadow.js: no traffic zone or no such view');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const attached = () => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0;
const [vname, vx, vz, heading, vh] = view;
const rad = (heading * Math.PI) / 180;
const fx = Math.sin(rad);
const fz = -Math.cos(rad);
await D.teleport([vx - fx * 14, 0, vz - fz * 14]);
await S.until(attached, { sim: 40, label: 'tiles attached' });
const st = await D.traffic('start', { zone: TZ, seed: P.seed ?? 7 });
if (!st.zone || st.zone.id !== TZ) return S.failed(`the traffic zone ${TZ} did not start`);
await S.waitSim(P.settle ?? 20);
const y0 = D.state().player.pos[1];
const hold = async () => D.setCamera({ pos: [vx, y0 + vh, vz], target: [vx + fx * 40, y0 + vh + 0.5, vz + fz * 40] });
await hold();
const out = { light, shots: [] };
// a pose `d` m off the body's side (half width hw) toward `side` (+1 left of its heading, -1 right), back along it by `back`
const side = async (pos, head, hw, d, eye, sgn, back, name) => {
  const hl = Math.hypot(head[0], head[1]) || 1;
  const f = [head[0] / hl, head[1] / hl];
  const l = [-f[1], f[0]];
  const off = hw + d;
  const cam = [pos[0] + l[0] * off * sgn - f[0] * back, pos[1] + eye, pos[2] + l[1] * off * sgn - f[1] * back];
  await D.setCamera({ pos: cam, target: [pos[0], pos[1] + 0.35, pos[2]] });
  await S.frames(6);
  await S.shot(`${name}_${light}`);
  out.shots.push(name);
  if (P.ab !== false) {
    // the same frame with the contact shadows hidden (the A/B that shows what they add)
    await D.stream('layers', { hide: ['CarShadow*'] });
    await S.frames(4);
    await S.shot(`${name}_off_${light}`);
    await D.stream('layers', { show: ['CarShadow*'] });
  }
};
// 1. a moving platform car near the view
let car = null;
for (let t = 0; t < 120 && !car; t += 0.5) {
  await S.waitSim(0.5);
  const info = await D.traffic('info');
  for (const a of info.agents || []) {
    if (!MODELS.includes(a.model)) continue;
    const d = Math.hypot(a.pos[0] - vx, a.pos[2] - vz);
    if (d < 60 && a.speed > 0.5) car = a;
  }
}
if (car) {
  await D.timeScale(0);
  const info = await D.traffic('info');
  const a = (info.agents || []).find((b) => b.id === car.id) || car;
  const head = a.head || [fx, fz];
  S.log(`TRAFFIC ${a.model} agent ${a.id} at ${a.pos.map((v) => v.toFixed(1)).join(', ')} heading ${JSON.stringify(head)}`);
  await side(a.pos, head, 0.9, nearM, 1.2, -1, 1.2, 'contact_traffic_2m');
  await side(a.pos, head, 0.9, farM * 0.8, 1.6, -1, farM * 0.6, 'contact_traffic_10m');
  await D.timeScale(1);
} else {
  S.log('TRAFFIC: no moving platform car within 60 m of the view in 120 s');
}
// 2. a parked platform car the view `parkedView` (pd01_fortside_to_market) sees
const pv = Z.zone.views.find((v) => v[0] === (P.parkedView || 'pd01_fortside_to_market')) || view;
const pr = (pv[3] * Math.PI) / 180;
const [px, pz] = [pv[1], pv[2]];
await D.teleport([px - Math.sin(pr) * 14, 0, pz + Math.cos(pr) * 14]);
await S.until(attached, { sim: 30, label: 'parked view: tiles attached' });
const py = D.state().player.pos[1];
await D.setCamera({ pos: [px, py + pv[4], pz], target: [px + Math.sin(pr) * 40, py + pv[4] + 0.5, pz - Math.cos(pr) * 40] });
await S.frames(6);
const seen = await D.traffic('seen', { reach: 120, dressing: false });
const parked = ((seen && seen.list) || []).filter((it) => MODELS.includes(it.model)).sort((p, q) => p.m - q.m);
if (parked.length) {
  const pk = parked[0];
  const g = pk.pos;
  const pos = [g[0], g[1] - 0.75, g[2]];
  // the parked car's heading is not in the hook: look from the view's side of it, square to the line between
  const to = [px - g[0], pz - g[2]];
  const tl = Math.hypot(to[0], to[1]) || 1;
  const head = [to[1] / tl, -to[0] / tl];
  S.log(`PARKED ${pk.model} at ${g.join(', ')} (${pk.m} m from the view)`);
  await side(pos, head, 0.9, nearM, 1.2, 1, 0.8, 'contact_parked_2m');
  await side(pos, head, 0.9, farM, 1.6, 1, 3, 'contact_parked_10m');
} else {
  S.log(`PARKED: none of the platform cars in the view's sight (${(seen.list || []).length} seen)`);
}
// 3. the frame cost, shown against hidden, at the held view with the traffic running
if (P.cost !== false) {
  await hold();
  await S.frames(10);
  const rec = async () => {
    await D.stream('record', { on: true, skipS: 0.5 });
    await S.waitSim(P.recS ?? 4);
    return D.stream('record', { on: false });
  };
  const on1 = await rec();
  const hid = await D.stream('layers', { hide: ['CarShadow*'] });
  const off1 = await rec();
  await D.stream('layers', { show: ['CarShadow*'] });
  const on2 = await rec();
  const fm = (r) => (r && r.frameMs ? `p50 ${r.frameMs.p50} p95 ${r.frameMs.p95} draw calls avg ${r.drawCalls ? r.drawCalls.avg : '?'}` : JSON.stringify(r).slice(0, 200));
  S.log(`COST shadows on: ${fm(on1)}; hidden (${hid && hid['CarShadow*'] ? hid['CarShadow*'].meshes : '?'} nodes): ${fm(off1)}; on again: ${fm(on2)}`);
  out.cost = { on: on1 && on1.frameMs, off: off1 && off1.frameMs, on2: on2 && on2.frameMs, nodes: hid && hid['CarShadow*'] };
}
await D.setCamera(null);
return S.ok(out);
