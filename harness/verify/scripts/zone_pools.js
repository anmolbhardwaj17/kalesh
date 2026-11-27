// P2-374: the lamp pool contrast of a zone's walking street at night, for the dressing's own lamps (the Chowk's
// heritage posts, cc_lamp_heritage; their lanterns are lit by game/world/systems/dressing.gd _place_lights), as
// golden_pd01_pools.js does for the street lamp rig's poles and masts. Stages each eye view of the zone
// (harness/data/zone_views.json, as zone_views.js), and per lamp in front of the camera within NEAR_M pairs it with its
// nearest neighbour of the same row (10 to 40 m apart, under 4 m across), then answers the screen points (1280 x 720)
// of the ground under one of its lanterns and of the paving midway between the two posts, both seen from the camera.
// The luminance is read off the shot by tools/look/pool_contrast.mjs: centre over midway, at least 2.
// Params: {zone (required), lamps: [[world x, world z, yaw rad]] (the posts: node tools/look/zone_lamps.mjs <zone>),
// only: [view names], arm: the lantern's offset from the post along its local X (m, default 0.74), wait: sim s}.
// Use: node harness/bin/shoot.mjs --query "time=22&people=on" --hud off --zone PD-02 --script harness/verify/scripts/zone_pools.js
//      --params "$(node tools/look/zone_lamps.mjs PD-02 --params)" > out.txt; node tools/look/pool_contrast.mjs out.txt
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews(P.zone) : { ok: false, reason: 'the driver has no __zoneViews' };
if (!Z.ok) return S.failed(`zone_pools.js: ${Z.reason}`);
const LAMPS = P.lamps || [];
if (!LAMPS.length) return S.failed('zone_pools.js: no lamps given (params.lamps)');
const ARM = P.arm || 0.74;
const W = 1280;
const H = 720;
const NEAR_M = 45;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { zone: Z.id, light, hour, views: {} };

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
  if (z < 0.5) return null;
  const t = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * (W / H));
  const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  const px = (x * 0.5 + 0.5) * W;
  const py = (0.5 - y * 0.5) * H;
  if (px < 8 || px > W - 8 || py < 8 || py > H - 8) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}
// the drawn ground at [x, z] points: [x, y, z] a little over the surface (a seen() ray must reach it)
const grounded = async (pts) => {
  const res = await D.city('surface', { points: pts });
  return pts.map((p, i) => {
    const s = res[i] || {};
    const y = Number.isFinite(s.drawnY) ? s.drawnY : Number.isFinite(s.colliderY) ? s.colliderY : null;
    return y === null ? null : [p[0], y + 0.03, p[1]];
  });
};
const seenOf = async (list) => {
  const r = await D.stream('lamps', { seen: list });
  return ((r && r.result) || r || {}).seen || [];
};

for (const [name, x, z, heading, h] of Z.zone.views) {
  if (heading < 0) continue;
  if (P.only && !P.only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  let y = D.state().player.pos[1];
  const s0 = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  const g0 = Number.isFinite(s0.colliderY) ? s0.colliderY : Number.isFinite(s0.drawnY) ? s0.drawnY : null;
  if (g0 !== null && Math.abs(g0 - y) > 1) y = g0;
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(P.wait || 2);
  const cam = D.state().camera;
  const ahead = (p) => (p[0] - cam.pos[0]) * fx + (p[1] - cam.pos[2]) * fz;
  const near = LAMPS.filter((l) => ahead([l[0], l[1]]) > 2 && Math.hypot(l[0] - cam.pos[0], l[1] - cam.pos[2]) <= NEAR_M);
  const pairs = [];
  const used = new Set();
  for (const a of near) {
    let best = null;
    for (const b of LAMPS) {
      if (b === a) continue;
      const dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (dd < 10 || dd > 40) continue;
      // the same row: the Chowk's rows run east and west a front apart (18 m), so a row's posts differ little in z
      if (Math.abs(b[1] - a[1]) > 4) continue;
      if (!best || dd < best.dd) best = { b, dd };
    }
    if (!best) continue;
    const key = [a, best.b].map((l) => l.join(',')).sort().join('|');
    if (used.has(key)) continue;
    used.add(key);
    const b = best.b;
    // the lanterns of a: ARM m either way along its local X (Godot yaw: X turns to (cos, -sin)); the ground under each,
    // and 1 m further out
    const ax = [Math.cos(a[2]), -Math.sin(a[2])];
    const poolXZ = [];
    for (const m of [ARM, -ARM, ARM + 1, -ARM - 1]) poolXZ.push([a[0] + ax[0] * m, a[1] + ax[1] * m]);
    const u = [(b[0] - a[0]) / best.dd, (b[1] - a[1]) / best.dd];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const midXZ = [mid, [mid[0] + u[0] * 2, mid[1] + u[1] * 2], [mid[0] - u[0] * 2, mid[1] - u[1] * 2], [mid[0] - u[1] * 1.5, mid[1] + u[0] * 1.5], [mid[0] + u[1] * 1.5, mid[1] - u[0] * 1.5]];
    const g = await grounded([...poolXZ, ...midXZ]);
    const vis = await seenOf(g.map((p) => p || [0, -1000, 0]));
    const pick = (from, n) => {
      for (let k = from; k < from + n; k++) {
        if (!g[k] || !vis[k]) continue;
        const pr = project(cam, g[k]);
        if (pr && pr[2] <= NEAR_M + 10) return { w: g[k], px: pr };
      }
      return null;
    };
    const ps = pick(0, poolXZ.length);
    const ms = pick(poolXZ.length, midXZ.length);
    if (!ps || !ms) continue;
    pairs.push({ pool: ps.px, mid: ms.px, fixed: false, lit: true, poolWorld: ps.w.map((q) => Math.round(q * 100) / 100), midWorld: ms.w.map((q) => Math.round(q * 100) / 100), apartM: Math.round(best.dd * 10) / 10 });
  }
  await S.shot(`${name}_pools_${light}`);
  out.views[name] = { shot: `${name}_pools_${light}`, camera: cam, pools: near.length, lit: near.length, pairs };
  S.log(`VIEW ${name}: ${near.length} posts within ${NEAR_M} m ahead, ${pairs.length} pairs in view`);
}
await D.setCamera(null);
S.log('POOLS', out);
return S.ok({ views: Object.keys(out.views) });
