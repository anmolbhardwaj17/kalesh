// P2-732: the tunnel's strip lights on the player's car (owner note mmx19g0q1, 2026-11-29: "bro when im in tunnel we
// ahve lights but i dont their effect on car, day or night anytime"). The car stands deep in the Pragati Maidan tunnel
// (route tun-t1_1649_-95 of tunnel_routes.json, about 110 m past its west mouth, under the full roof), seen by the
// chase camera from behind, at a day hour and a night hour (pinned). At each hour: the shot p2732_tunnel_<day|night>,
// the Light3Ds that reach the car (city('lights'): in range of the car's roof, not the car's own lamps) and the car's
// boot and roof points projected on the 1280 x 720 shot (CARLUMA, read by tools/look/car_luma.mjs --tunnel).
// Fails when under 2 strip lights (tunnel_lights.gd) reach the car, or when a light over the roof reaches it through
// the roof (the fault: the strips light the walls and the road in their own shader and nothing lit the car, so it took
// the open sky's ambient by day and the street lamps over the roof by night).
// Use: node harness/bin/shoot.mjs --hud off --script harness/verify/scripts/p2732_tunnel_car_light.js > out.txt &&
//        node tools/look/car_luma.mjs out.txt --tunnel
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const W = 1280;
const H = 720;
// a point under the full roof and the next route point (the heading along the lane)
const AT = P.at || [1689.91, 199.966, 53.24];
const NEXT = P.next || [1697.82, 199.965, 53.68];
const HOURS = P.hours || [['day', 13], ['night', 22]];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (P.vehicle) await D.vehicle('use', { id: P.vehicle });
const heading = Math.atan2(NEXT[0] - AT[0], -(NEXT[2] - AT[2]));
if (!(await D.teleport([AT[0], AT[1] + 0.5, AT[2], heading]))) return S.failed('the staging teleport into the tunnel failed');
const quiet = () => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0;
await S.until(quiet, { sim: 60, label: 'tiles attached' });
function project(cam, p) {
  const f = cam.dir;
  const fl = Math.hypot(f[0], f[1], f[2]);
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl];
  let r = [-fw[2], 0, fw[0]];
  const rl = Math.hypot(r[0], r[2]);
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2], r[0] * fw[1] - r[1] * fw[0]];
  const d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
  const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2];
  if (z < 0.3) return null;
  const t = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * (W / H));
  const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  const px = (x * 0.5 + 0.5) * W;
  const py = (0.5 - y * 0.5) * H;
  if (px < 8 || px > W - 8 || py < 8 || py > H - 8) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}
const out = { views: {} };
const summary = {};
const problems = [];
for (const [name, hour] of HOURS) {
  await D.timeOfDay({ hour, pin: true });
  // the chase camera settles behind the standing car; the look relights for the hour
  await S.waitSim(2.5);
  const st = D.state();
  const cam = st.camera;
  const pos = st.player.pos;
  const h = st.player.heading;
  const fwd = [Math.sin(h), 0, -Math.cos(h)];
  const boot = [pos[0] - fwd[0] * 2.1, pos[1] + 0.95, pos[2] - fwd[2] * 2.1];
  const roof = [pos[0] - fwd[0] * 0.6, pos[1] + 1.38, pos[2] - fwd[2] * 0.6];
  const lr = await D.car('lights');
  const all = (lr && (lr.result || lr).lights) || (lr && lr.result) || lr || [];
  const list = Array.isArray(all) ? all : [];
  // the lights that reach the car's roof: in range, visible, energy over 0, not under the player's own vehicle
  const reach = list.filter((l) => {
    if (!l.visible || !(l.energy > 0) || !l.pos) return false;
    if (/Player|player|Lean|lamp_|Head|Tail/.test(String(l.path || ''))) return false;
    if (l.kind === 'DirectionalLight3D') return false;
    const d = Math.hypot(l.pos[0] - roof[0], l.pos[1] - roof[1], l.pos[2] - roof[2]);
    return d < (l.range || 0);
  });
  const sun = list.filter((l) => l.kind === 'DirectionalLight3D' && l.visible).map((l) => ({ name: l.name, energy: l.energy }));
  await S.shot(`p2732_tunnel_${name}`);
  out.views[name] = { shot: `p2732_tunnel_${name}`, tunnel: true, pos: pos.map((v) => Math.round(v * 100) / 100), boot: project(cam, boot), roof: project(cam, roof), camera: cam };
  // the strips' lights (tunnel_lights.gd TunnelStrip_*) and the lights over the roof that reach the car through it
  const strips = reach.filter((l) => /^TunnelStrip_/.test(l.name));
  const leaks = reach.filter((l) => !/^TunnelStrip_/.test(l.name) && l.pos[1] > roof[1] + 3.5);
  summary[name] = { hour, vehicle: st.player.vehicle, reach: reach.length, strips: strips.length, leaks: leaks.length, reachNames: reach.slice(0, 8).map((l) => `${l.name} e${l.energy} r${l.range} y${l.pos[1]}`), sun, lights: list.length };
  S.log(`STOP ${name}`, summary[name]);
  if (strips.length < 2) problems.push(`${name}: ${strips.length} tunnel strip lights reach the car (want 2 or more; lights in the scene ${list.length})`);
  if (leaks.length) problems.push(`${name}: ${leaks.length} lights over the roof reach the car through it`);
  if (!out.views[name].roof) problems.push(`${name}: the car's roof is off the shot`);
}
S.log('CARLUMA', out);
S.log('TUNNELCAR', summary);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
