// P2-164: the lamp pool contrast of the golden street at night (criterion 1b): stages the fixed views of
// golden_pd01_views.js (pd01_south_drive and pd01_market_fp_n by default), shoots each and answers, per view, the
// screen points (1280 x 720 pixels) of the pools of the pole and mast lamps within 120 m (street_lamps.gd `pools`) and
// of the asphalt midway between two neighbouring pools on the same carriageway, both in view and in front of the camera.
// The luminance is read off the shot by tools/look/pool_contrast.mjs: centre over midway, at least 2.
// Params: {only: [view names], tune: {...} (street_lamps.gd set_ab tune), variants: [{tag, tune}] (a same-session A/B:
// each view is shot once per variant, named <view>_pools_<tag>_<light>), wait: sim seconds}.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_pools.js
//      ... > out.txt; node tools/look/pool_contrast.mjs out.txt (reads the POOLS log line and the shots)
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = {
  pd01_south_drive: [1350.6, -4402.8, 183, 1.4],
  pd01_market_fp_n: [1306.5, -4187.8, 10, 1.7],
  pd01_stand: [1323.5, -4168.8, 22, 1.7],
  pd01_crossing_chowk: [1333.6, -4303.8, 274, 1.7],
  pd01_fortside_to_market: [1340.6, -4229.8, 275, 1.7],
};
const W = 1280;
const H = 720;
const only = P.only || ['pd01_south_drive', 'pd01_market_fp_n'];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (P.tune) await D.stream('lamps', { tune: P.tune });
const variants = P.variants || [{ tag: '', tune: undefined }];
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };

// world point -> pixel (Godot camera: vertical fov, no roll); null behind the camera or off screen
function project(cam, p) {
  const f = cam.dir;
  const fl = Math.hypot(f[0], f[1], f[2]);
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl];
  // right = forward x up, up' = right x forward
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

for (const vr of variants) {
if (vr.tune !== undefined) await D.stream('lamps', { tune: vr.tune });
const tag = vr.tag ? `_${vr.tag}` : '';
for (const name of only) {
  const v = VIEWS[name];
  if (!v) continue;
  const [x, z, heading, h] = v;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(P.wait || 2);
  const cam = D.state().camera;
  const lamps = await D.stream('lamps', {});
  const pools = ((lamps && (lamps.result || lamps).pools) || []).map((q) => ({ head: q[0], at: q[1], fixed: q[2] === 1, lit: q[3] === 1, seen: q[4] === 1 }));
  // pairs: each pool with its nearest neighbour on the same carriageway, 10 to 50 m apart. Each sample is the first point the
  // camera sees (the game's seen(), a ray from the camera; leaves have no collider) of the pool point and the points 2
  // and 4 m either side of it along the pair (the lit core is about 10 m long), and of the midway point, 3 m along and
  // 2 m across either side of it; both
  // within NEAR_M of the camera (past it a 9 pixel patch at the horizon mixes the road with what stands on it).
  const NEAR_M = 45;
  const pts = [];
  const clear = async (from, to) => {
    const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
    for (let k = 1; k < 12; k++) {
      const f = (k / 12) * Math.max(0, 1 - 1.2 / d);
      const q = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f];
      const pr = await D.stream('probe', { x: q[0], z: q[2] });
      const r = (pr && pr.result) || pr || {};
      if (r.drawnY != null && r.drawnY > q[1] - 0.05) return false;
    }
    return true;
  };
  const seenOf = async (list) => {
    const r = await D.stream('lamps', { seen: list });
    return ((r && r.result) || r || {}).seen || [];
  };
  for (let i = 0; i < pools.length; i++) {
    const a = pools[i];
    let best = null;
    for (let j = 0; j < pools.length; j++) {
      if (j === i) continue;
      const b = pools[j];
      const dd = Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
      if (dd < 10 || dd > 50) continue;
      // one carriageway: a head throws its pool across the road, so the pools' offset along a's throw (the across
      // direction) is under 2.5 m; any two lamps of the carriageway pair (a median mast's arm with a kerb pole)
      const sa = [a.at[0] - a.head[0], a.at[2] - a.head[2]];
      const sl = Math.hypot(sa[0], sa[1]);
      if (sl < 0.3) continue;
      const lateral = ((b.at[0] - a.at[0]) * sa[0] + (b.at[2] - a.at[2]) * sa[1]) / sl;
      if (Math.abs(lateral) > 2.5) continue;
      if (!best || dd < best.dd) best = { j, dd };
    }
    if (!best) continue;
    const b = pools[best.j];
    const u = [(b.at[0] - a.at[0]) / best.dd, (b.at[1] - a.at[1]) / best.dd, (b.at[2] - a.at[2]) / best.dd];
    const along = (p, m) => [p[0] + u[0] * m, p[1] + u[1] * m, p[2] + u[2] * m];
    const mid = along(a.at, best.dd / 2);
    const poolC = [a.at, along(a.at, 2), along(a.at, -2), along(a.at, 4), along(a.at, -4)];
    // across the carriageway (a's throw, level): the midway asphalt may be sampled up to 2 m to either side of the
    // line through the two pools (a 6.6 m carriageway), where a kerb prop hides the line itself
    const ax = [a.at[0] - a.head[0], 0, a.at[2] - a.head[2]];
    const al = Math.hypot(ax[0], ax[2]) || 1;
    const side = (p, m) => [p[0] + (ax[0] / al) * m, p[1], p[2] + (ax[2] / al) * m];
    const midC = [mid, along(mid, -3), along(mid, 3), side(mid, 2), side(mid, -2), side(along(mid, -3), 2), side(along(mid, 3), 2)];
    const vis = await seenOf([...poolC, ...midC]);
    const pick = async (cands, flags) => {
      for (let k = 0; k < cands.length; k++) {
        const pr = project(cam, cands[k]);
        if (flags[k] && pr && pr[2] <= NEAR_M) return { w: cands[k], px: pr, off: k };
      }
      return null;
    };
    const ps = await pick(poolC, vis.slice(0, poolC.length));
    const ms = await pick(midC, vis.slice(poolC.length));
    if (!ps || !ms) continue;
    // and the drawn ground (a median planter, a kerb, a raised bed: the tiles' surface, stream probe) stays under the
    // sight line to both (the physics ray of seen() misses what has no collider)
    if (!(await clear(cam.pos, ps.w)) || !(await clear(cam.pos, ms.w))) continue;
    pts.push({ pool: ps.px, mid: ms.px, fixed: a.fixed, lit: a.lit, poolWorld: ps.w.map((q) => Math.round(q * 100) / 100), midWorld: ms.w.map((q) => Math.round(q * 100) / 100), apartM: Math.round(best.dd * 10) / 10 });
  }
  await S.shot(`${name}_pools${tag}_${light}`);
  out.views[name + tag] = { shot: `${name}_pools${tag}_${light}`, camera: cam, pools: pools.length, fixedPools: pools.filter((q) => q.fixed).map((q) => [q.head, q.at]), lit: pools.filter((q) => q.lit).length, stats: (lamps.result || lamps).stats, pairs: pts };
}
}
await D.setCamera(null);
// one log line the reader parses (shoot.mjs prints a script's log)
S.log('POOLS', out);
return S.ok({ views: Object.keys(out.views) });
