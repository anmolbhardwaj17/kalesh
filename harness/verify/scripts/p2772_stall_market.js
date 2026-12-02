// P2-772: the blue-tarp stall market on the sand strip of the market side (owner photo 04). For each view of `views`
// (default pd01_market_fp_n and pd01_market_fp_s; zone_views.js stages and shoots it in the light the game started
// with), it answers with numbers:
//   stalls   the stalls of the street dressing in the frame within 70 m (stream('dressing', {stalls})), by kind drawn
//   clones   neighbouring stalls (centres within 4.6 m) that share tarp colour and goods (the same day kind): want 0
//   bare     a 64 x 36 grid of rays through the frame onto the ground: of those that land on the sand strip (the ring
//            pd01_market_strip of plot_edges.json, given as `ring` in world metres) within 70 m, the share that meets
//            no stall's box on the way (bare sand seen): want under 25 percent by day
//   sellers  (with --people=on) the crowd's stall spots standing in that view's stalls by the hour (people('info')
//            byStand, stand ids stall_<n>)
//   shut     at night: the stalls drawn shut, and the lit ones (kinds with a bulb: stall_tarp, which stays open)
// params: views ([names]), ring ([[x, z], ...] world metres), shots (false: no shot).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || ['pd01_market_fp_n', 'pd01_market_fp_s'];
const RING = P.ring || [];
const out = {};
// the colour and goods of each day kind (stall_tarp.gd variants); a shut kind is its day kind's
const LOOK = { stall_tarp: 'blue/produce', stall_tarp_cloth: 'blue/cloth', stall_tarp_faded: 'faded/cartons', stall_tarp_orange: 'orange/steel', stall_tarp_green: 'green/rack', stall_tarp_blue: 'blue/rack' };
// (round 2) the stall drawn open and lit at night: only the kind whose script keeps its bulb (stall_tarp.gd LIGHTS)
const dayOf = (k) => String(k).replace(/_shut$/, '');
const inRing = (x, z) => {
  let c = false;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) {
    const [xi, zi] = RING[i];
    const [xj, zj] = RING[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
};
// a ray (origin o, direction d) against a stall's box: its frame turned by `heading` (0 north), 3.1 by 2.1 m, 2.6 m high
const hitsStall = (o, d, s, gy, tMax) => {
  const h = s.heading;
  // the stall's own axes: front (-Z local) is the heading's direction
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = -fz;
  const rz = fx;
  const lo = [s.x - o[0], s.z - o[2]];
  // into the stall's frame: u along its width (right), v along its depth (front), y up
  const ou = -(lo[0] * rx + lo[1] * rz);
  const ov = -(lo[0] * fx + lo[1] * fz);
  const du = d[0] * rx + d[2] * rz;
  const dv = d[0] * fx + d[2] * fz;
  const slab = (oo, dd, a, b) => {
    if (Math.abs(dd) < 1e-9) return oo >= a && oo <= b ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const t1 = (a - oo) / dd;
    const t2 = (b - oo) / dd;
    return [Math.min(t1, t2), Math.max(t1, t2)];
  };
  const a = slab(ou, du, -1.55, 1.55);
  const b = slab(ov, dv, -1.05, 1.05);
  const c = slab(o[1] - gy, d[1], 0, 2.6);
  const t0 = Math.max(a[0], b[0], c[0], 0);
  const t1 = Math.min(a[1], b[1], c[1], tMax);
  return t0 <= t1;
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
for (const v of VIEWS) {
  if (P.shots !== false) {
    // stage the pose first and let the street's people wake and stand (with --people=on) before the shot
    await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: [v], pose: true });
    try {
      await S.until(async () => { const q = await D.people('info'); return !q || q.state === 'off' || q.state === 'awake'; }, { sim: 20, label: `${v}: people awake` });
    } catch (e) { S.log(`${v}: people not awake in 20 s`); }
    await S.waitSim(3);
  }
  await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: [v], pose: P.shots === false });
  if (P.shots !== false) {
    // zone_views.js frees the camera after its shot: stage the pose again for the counts (no second shot)
    await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: [v], pose: true });
  }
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
  const res = await D.stream('dressing', { stalls: { at: [p[0], p[2]], r: 70 } });
  const all = (res && res.stalls) || [];
  const stalls = all.map((s) => ({ kind: s[0], x: s[1], z: s[2], heading: s[3], y: s[4] }));
  // in the frame: the stall's middle 1.2 m up inside the frustum
  const gy = p[1] - 1.7;
  const inFrame = stalls.filter((s) => {
    const q = [s.x - p[0], gy + 1.2 - p[1], s.z - p[2]];
    const zf = q[0] * f[0] + q[1] * f[1] + q[2] * f[2];
    if (zf < 0.5) return false;
    const xs = (q[0] * r[0] + q[2] * r[2]) / (zf * th);
    const ys = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (zf * tv);
    return Math.abs(xs) <= 1.02 && Math.abs(ys) <= 1.02;
  });
  const byKind = {};
  for (const s of inFrame) byKind[s.kind] = (byKind[s.kind] || 0) + 1;
  // clones: neighbours (within 4.6 m) of the same day kind
  let clones = 0;
  const pairs = [];
  for (let i = 0; i < stalls.length; i++) {
    for (let j = i + 1; j < stalls.length; j++) {
      const a = stalls[i];
      const b = stalls[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) > 4.6) continue;
      pairs.push(1);
      if (LOOK[dayOf(a.kind)] && LOOK[dayOf(a.kind)] === LOOK[dayOf(b.kind)]) clones += 1;
    }
  }
  // bare sand: rays onto the ground plane under the camera, on the strip, within 70 m
  let onStrip = 0;
  let bare = 0;
  for (let j = 0; j < 36; j++) {
    for (let i = 0; i < 64; i++) {
      const sx = ((i + 0.5) / 64) * 2 - 1;
      const sy = 1 - ((j + 0.5) / 36) * 2;
      const d = [f[0] + r[0] * sx * th + u[0] * sy * tv, f[1] + r[1] * sx * th + u[1] * sy * tv, f[2] + r[2] * sx * th + u[2] * sy * tv];
      if (d[1] >= -1e-3) continue;
      const t = (gy - p[1]) / d[1];
      const gx = p[0] + d[0] * t;
      const gz = p[2] + d[2] * t;
      if (Math.hypot(gx - p[0], gz - p[2]) > 70 || !inRing(gx, gz)) continue;
      onStrip += 1;
      if (!stalls.some((s) => hitsStall(p, d, s, gy, t))) bare += 1;
    }
  }
  // the support check (round 2): each in-frame stall's four pole feet (local x +-1.45, z +-0.95) against the ground a ray
  // straight down meets there (people('probe') column, the first hit that is not a dressing body). The poles and legs
  // reach 1.8 cm under the stall's base (stall_tarp.gd FOOT): a foot floats where the ground is more than 3 cm under the
  // base (a gap under the leg's end); one where the ground is more than 10 cm over the base is sunk past its bed;
  // `camber` counts the feet whose ground is more than 3 cm off the base (met by the buried leg)
  let feet = 0;
  let floating = 0;
  let sunk = 0;
  let camber = 0;
  let worst = 0;
  if (P.support !== false) {
    for (const s of inFrame) {
      if (typeof s.y !== 'number') continue;
      const h = s.heading;
      const bx = [Math.cos(h), Math.sin(h)];
      const bz = [-Math.sin(h), Math.cos(h)];
      for (const [lx, lz] of [[-1.45, -0.95], [1.45, -0.95], [-1.45, 0.95], [1.45, 0.95]]) {
        const fx = s.x + bx[0] * lx + bz[0] * lz;
        const fz = s.z + bx[1] * lx + bz[1] * lz;
        let q = null;
        try { q = await D.people('probe', { at: [fx, fz], y: s.y }); } catch (e) { q = null; }
        const col = (q && q.column) || [];
        const g = col.find((c) => !String(c[1]).startsWith('dress:'));
        if (!g) continue;
        feet += 1;
        const d = s.y - g[0];
        if (Math.abs(d) > Math.abs(worst)) worst = d;
        if (d > 0.03) camber += 1;
        if (d > 0.03) floating += 1;
        if (d < -0.1) sunk += 1;
      }
    }
  }
  const shut = inFrame.filter((s) => /_shut$/.test(s.kind)).length;
  const lit = inFrame.filter((s) => s.kind === 'stall_tarp').length;
  const row = { feet, floating, sunk, camber, worstFootM: Math.round(worst * 1000) / 1000, inFrame: inFrame.length, byKind, neighbours: pairs.length, clones, strip: onStrip, bare, barePct: onStrip ? Math.round((1000 * bare) / onStrip) / 10 : null, shut, open: inFrame.length - shut, lit, drawnShut: !!(res && res.shut) };
  let people = null;
  try { people = await D.people('info'); } catch (e) { people = null; }
  if (people && people.byStand) {
    // the stall spots by their stand ids and the spots of the stalls in this frame (each seller stands 1.3 m behind)
    const sellers = Object.entries(people.byStand).filter(([k]) => /^stall_/.test(k));
    row.sellers = sellers.reduce((a, [, n]) => a + Number(n || 0), 0);
    row.sellerStands = sellers.length;
    row.peopleState = people.state;
  }
  out[v] = row;
  S.log(`STALLS ${v}: ${row.inFrame} in frame ${JSON.stringify(byKind)}; neighbour pairs ${row.neighbours}, clones ${clones}; strip rays ${onStrip}, bare ${bare} (${row.barePct} percent); shut ${shut}, open ${row.open}, lit (bulb kind) ${lit}; support: ${feet} feet probed, ${floating} floating, ${sunk} sunk, ${camber} on a camber (met by the buried foot), worst ${row.worstFootM} m${row.sellers !== undefined ? `; stall sellers standing ${row.sellers} of ${row.sellerStands} stall stands (people ${row.peopleState})` : ''}`);
}
await D.setCamera(null);
return S.ok(out);
