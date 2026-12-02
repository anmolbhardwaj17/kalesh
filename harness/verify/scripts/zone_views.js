// P2-365: the fixed views of a zone (harness/data/zone_views.json `views`; for PD-01 the golden street's ten,
// GOLDEN_STREET.md section 7), shot in the light the game is started with (--query "time=15" day, "time=19" dusk,
// "time=22" night); each shot is named <view>_<light>. The views are [name, world x, z, compass heading (0 north, 90
// east; -1 a top view), camera height m]; world metres from game km: x = km x * 1000 + 621.6, z = -(km y * 1000) + 467.2.
// The player waits 14 m behind the camera, out of frame. The script only checks the ring is attached and prints each
// view's pose as the camera holds it; the shots are judged by eye against the zone's study and target board.
// params: zone (the zone id, required), only ([view names]), pose (true: stage the one view of `only` and leave the
// camera there, no shot: a look proof pose, lookproof.mjs --perf), regions (P2-565: a directory; after each shot the
// material probe draws the same camera flat by world normal to <regions>/<view>_<light>.png, the region view
// tools/look/grade_regions.mjs and tools/look/ground_luma.mjs read).
// traffic (P2-345; GOLDEN_FINISH_PLAN.md faults 54 and 65, "the road is empty": --verify keeps traffic off, a player's
// game runs it): a zone whose life record names a traffic zone starts it (seed 7) and lets it run `settle` s (30) before
// the first view, so the views show the street's moving traffic as a player sees it; {traffic: false} keeps the road
// empty, {traffic: {seed, settle}} sets them.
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
const TZ = (Z.zone.life || {}).traffic_zone || null;
// (a caller that runs the zone's traffic already, p2780_stand.js and the like, keeps its own run)
const running = TZ ? ((await D.traffic('stats')) || {}).zone : null;
if (TZ && P.traffic !== false && !pose && !(running && running.id === TZ)) {
  const TP = typeof P.traffic === 'object' && P.traffic ? P.traffic : {};
  const [vx, vz] = [VIEWS[0][1], VIEWS[0][2]];
  await D.teleport([vx, 0, vz]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: 'tiles attached for the traffic' });
  const st = await D.traffic('start', { zone: TZ, seed: TP.seed ?? 7 });
  if (!st.zone || st.zone.id !== TZ) return S.failed(`zone_views.js: the traffic zone ${TZ} did not start (${JSON.stringify(st.zone)})`);
  await S.waitSim(TP.settle ?? 30);
  out.traffic = { zone: TZ, models: (await D.traffic('info')).models || null };
  S.log(`TRAFFIC ${TZ}: started, settled ${TP.settle ?? 30} s; models ${JSON.stringify(out.traffic.models)}`);
}
// P2-370: the paved street's ground check (zone_views.json `ground`): a 40 x 24 grid of rays through the held frame
// onto the ground plane at the view's ground height, kept within 80 m and within half_m of the street's line, and the
// drawn tile surface there (city('surface'); hidden samples count too, so the check is the stricter one)
const G = Z.zone.ground || null;
const nearLine = (px, pz) => {
  let best = Infinity;
  for (let i = 0; i + 1 < G.line.length; i++) {
    const [ax, az] = G.line[i];
    const [bx, bz] = G.line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return best <= G.half_m;
};
const groundOf = async (groundY) => {
  const c = D.state().camera || {};
  const p = c.pos;
  const f0 = c.dir;
  const fl = Math.hypot(f0[0], f0[1], f0[2]);
  const f = [f0[0] / fl, f0[1] / fl, f0[2] / fl];
  let r = [-f[2], 0, f[0]];
  const rl = Math.hypot(r[0], r[2]) || 1;
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const tv = Math.tan((((c.fov || 70) * Math.PI) / 180) / 2);
  const th = tv * (16 / 9);
  const pts = [];
  for (let j = 0; j < 24; j++) {
    for (let i = 0; i < 40; i++) {
      const sx = ((i + 0.5) / 40) * 2 - 1;
      const sy = 1 - ((j + 0.5) / 24) * 2;
      const d = [f[0] + r[0] * sx * th + u[0] * sy * tv, f[1] + r[1] * sx * th + u[1] * sy * tv, f[2] + r[2] * sx * th + u[2] * sy * tv];
      if (d[1] >= -1e-3) continue;
      const t = (groundY - p[1]) / d[1];
      const gx = p[0] + d[0] * t;
      const gz = p[2] + d[2] * t;
      if (Math.hypot(gx - p[0], gz - p[2]) > 80 || !nearLine(gx, gz)) continue;
      pts.push([Math.round(gx * 100) / 100, Math.round(gz * 100) / 100]);
    }
  }
  const res = [];
  for (let k = 0; k < pts.length; k += 200) res.push(...(await D.city('surface', { points: pts.slice(k, k + 200) })));
  const materials = {};
  const at = [];
  for (const s of res) {
    const m = s && s.material ? String(s.material) : 'none';
    materials[m] = (materials[m] || 0) + 1;
    if (G.asphalt.includes(m) && at.length < 6) at.push([s.x, s.z]);
  }
  const asphalt = G.asphalt.reduce((a, m) => a + (materials[m] || 0), 0);
  return { samples: res.length, asphalt, materials, at };
};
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
  // the ground under the camera: the player's height, unless the player's spot 14 m behind stands on something else
  // (a roof: P2-370, pd02_hcsen_mouth stood the camera 21 m up); then the surface under the view point itself
  let y = D.state().player.pos[1];
  if (heading >= 0) {
    const s = (await D.city('surface', { points: [[x, z]] }))[0] || {};
    const g = Number.isFinite(s.colliderY) ? s.colliderY : Number.isFinite(s.drawnY) ? s.drawnY : null;
    if (g !== null && Math.abs(g - y) > 1) {
      S.log(`VIEW ${name}: the player stands at y ${Math.round(y * 10) / 10}, the ground under the view point at ${Math.round(g * 10) / 10}: the camera takes the ground's`);
      y = g;
    }
  }
  if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.06], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(heading < 0 ? 3 : 2);
  out[name] = { teleport: ok, y: Math.round(y * 10) / 10, held: held() };
  S.log(`VIEW ${name}: data ${x}, ${z}, heading ${heading}, ${h} m; held ${JSON.stringify(out[name].held)}; ground y ${out[name].y}`);
  if (pose) return S.ok(out);
  await S.shot(`${name}_${light}`);
  if (P.regions) {
    const r = await D.city('materials', { regionsPng: `${P.regions}/${name}_${light}.png`, rangeM: 6000 });
    out[name].regions = r && r.ok !== false ? (r.result || r).regionsPng : r;
  }
  if (G && heading >= 0) {
    out[name].ground = await groundOf(y);
    const g = out[name].ground;
    S.log(`GROUND ${name}: ${g.samples} samples on the paved street within 80 m, asphalt ${g.asphalt}${g.asphalt ? ` at ${JSON.stringify(g.at)}` : ''}; materials ${JSON.stringify(g.materials)}`);
  }
}
await D.setCamera(null);
if (G) {
  const eye = Object.values(out).filter((v) => v && v.ground);
  const asphalt = eye.reduce((a, v) => a + v.ground.asphalt, 0);
  const samples = eye.reduce((a, v) => a + v.ground.samples, 0);
  S.log(`GROUND ${Z.id}: ${eye.length} eye views, ${samples} samples on the paved street, asphalt ${asphalt}`);
  out.ground = { views: eye.length, samples, asphalt };
  if (asphalt > 0) return S.failed(`zone_views.js: ${asphalt} asphalt samples on the paved street of ${Z.id}`, out);
}
return S.ok(out);
