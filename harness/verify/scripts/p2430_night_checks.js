// P2-430 and P2-441: the night light checks of the golden corridor and the Red Fort. Stages each named view (the fixed
// views of golden_pd01_views.js and the fort's night views of p2441_fort_night.js), shoots it, and logs one NIGHT line
// with what tools/look/night_checks.mjs reads off the shots (display luma, Rec. 709 of the sRGB pixel):
// - lamps: the pole and mast heads in frame; a single-arm pole is a head with no mast foot within 2.2 m; the market
//   side's (its arm reaching east, out.x > 0.5) are listed apart (criterion 1 counts the fort side, median, forecourt);
// - crowns: the zone's heads within 1 m of a tree crown (vegetation.gd near_crowns over the trimmed trees);
// - pools: per mast foot within 45 m, the seen carriageway points ("road" ground) within 5 m of it and the seen
//   carriageway at mid-span to the next lamp along the road (criterion 3);
// - forecourt: a grid of seen points on the Lahori Gate approach (km x 0.740 to 0.850, y 4.770 to 4.802);
// - floods: the fort's washed faces in frame with the distance to their nearest fitting, the fittings in frame (their
//   lens's pixel, for the glare) and per fitting in frame the ground at the face's foot and 10 m out (the spill).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/p2430_night_checks.js
//      --params '{"only":["pd01_stand"]}' > out.txt; node tools/look/night_checks.mjs out.txt
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const W = 1280;
const H = 720;
// [name, x, z, heading, height] (fixed views) or [name, x, z, height, tx, tz, target height] (fort views, 7 numbers)
const VIEWS = {
  pd01_to_lahori: [1349.6, -4307.8, 84, 1.7],
  pd01_fortside_to_market: [1340.6, -4229.8, 275, 1.7],
  pd01_stand: [1335.6, -4189.8, 7, 1.7],
  pd01_south_drive: [1350.6, -4402.8, 183, 1.4],
  fn_gate_plaza: [1430.0, -4318.0, 1.7, 1523.0, -4299.0, 16.0],
  // a gate flood on the forecourt (lens about 1459.0, 214.5, -4302.6, aimed east and up at the barbican): looked into
  // from 9 m in front of it, from 16 m, and from behind it (its back: no glare)
  fn_flood_9m: [1466.0, -4296.0, 1.6, 1459.0, -4302.6, 0.4],
  fn_flood_16m: [1471.0, -4290.0, 1.7, 1459.0, -4302.6, 0.4],
  fn_flood_behind: [1450.0, -4300.0, 1.7, 1459.0, -4302.6, 0.4],
  fn_owner_32: [1667.0, -4328.0, 31.0, 1767.0, -4328.0, 5.0],
  // inside the fort: the Diwan-i-Aam across its lawn, a museum barrack at 40 m (p2364_fort_interior.js poses)
  fn_diwan_45m: [1821.3, -4279.1, 1.7, 1883.3, -4279.1, 6.0],
  fn_barrack_40m: [1791.3, -4408.1, 1.7, 1849.3, -4376.1, 8.0],
};
const only = P.only || Object.keys(VIEWS);
const km = (x, z) => [Math.round(((x - 621.6) / 1000) * 10000) / 10000, Math.round(((467.2 - z) / 1000) * 10000) / 10000];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };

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
  if (px < 4 || px > W - 4 || py < 4 || py > H - 4) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}
const probe = async (x, z) => {
  const pr = await D.stream('probe', { x, z });
  return (pr && pr.result) || pr || {};
};
const seenOf = async (list) => {
  if (!list.length) return [];
  const r = await D.stream('lamps', { seen: list });
  return ((r && r.result) || r || {}).seen || [];
};
// the drawn ground stays under the sight line (the physics ray of seen() misses what has no collider)
const clear = async (from, to) => {
  const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
  for (let k = 1; k < 10; k++) {
    const f = (k / 10) * Math.max(0, 1 - 1.2 / d);
    const q = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f];
    const r = await probe(q[0], q[2]);
    if (r.drawnY != null && r.drawnY > q[1] - 0.05) return false;
  }
  return true;
};
// seen ground points in frame of a list of [x, z] (on the drawn ground, `want` its material test): [{w, px}]
const tally = { cands: 0, ground: 0, framed: 0, seen: 0, clear: 0, mats: {} };
const groundPx = async (cam, xz, want, maxD = 60) => {
  const pts = [];
  for (const [x, z] of xz) {
    tally.cands++;
    const g = await probe(x, z);
    tally.mats[g.material] = (tally.mats[g.material] || 0) + 1;
    if (!g.drawn || (want && !want(String(g.material || '')))) continue;
    tally.ground++;
    const w = [x, g.drawnY + 0.02, z];
    const px = project(cam, w);
    if (px && px[2] <= maxD) pts.push({ w, px, mat: g.material });
  }
  tally.framed += pts.length;
  const vis = await seenOf(pts.map((p) => p.w));
  const outp = [];
  for (let i = 0; i < pts.length; i++) {
    if (!vis[i]) continue;
    tally.seen++;
    if (await clear(cam.pos, pts[i].w)) outp.push(pts[i]);
  }
  tally.clear += outp.length;
  return outp;
};
const isRoad = (m) => /road|asphalt|carriage|lane/.test(m) && !/kerb|foot|walk|median/.test(m);

// a same-session A/B of the lamp rig's numbers (street_lamps.gd set_ab tune): [{tag, tune}], each view shot per variant
const variants = P.variants || [{ tag: '', tune: undefined }];
for (const vr of variants) {
if (vr.tune !== undefined) await D.stream('lamps', { tune: vr.tune });
for (const name of only) {
  const v = VIEWS[name];
  if (!v) continue;
  let pos;
  let target;
  if (v.length === 4) {
    const [x, z, heading, h] = v;
    const rad = (heading * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    await D.teleport([x - fx * 14, 0, z - fz * 14]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
    const y = D.state().player.pos[1];
    pos = [x, y + h, z];
    target = [x + fx * 40, y + h + 0.5, z + fz * 40];
  } else {
    const [x, z, h, tx, tz, th] = v;
    const dx = tx - x;
    const dz = tz - z;
    const l = Math.hypot(dx, dz) || 1;
    await D.teleport([x - (dx / l) * 14, 0, z - (dz / l) * 14]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
    const y = D.state().player.pos[1];
    const g = await probe(tx, tz);
    pos = [x, y + h, z];
    target = [tx, (g.drawnY ?? y) + th, tz];
  }
  await D.setCamera({ pos, target });
  await S.waitSim(2.5);
  const cam = D.state().camera;
  const lr = await D.stream('lamps', { crowns: true, floods: true });
  const L = (lr && lr.result) || lr || {};
  const masts = L.masts || [];
  const row = { shot: `${name}_nc${vr.tag ? '_' + vr.tag : ''}_${light}`, camera: cam };
  // lamps in frame: single-arm poles by side
  const singles = [];
  for (const q of L.pools || []) {
    const head = q[0];
    const nearMast = masts.some((m) => Math.hypot(m[0][0] - head[0], m[0][2] - head[2]) < 2.2);
    if (nearMast) continue;
    const dx = q[1][0] - head[0];
    const dz = q[1][2] - head[2];
    const dl = Math.hypot(dx, dz) || 1;
    const foot = [head[0] - (dx / dl) * 1.8, head[1] - 8.35, head[2] - (dz / dl) * 1.8];
    const ph = project(cam, head);
    const pf = project(cam, foot);
    if (!ph && !pf) continue;
    singles.push({ km: km(foot[0], foot[2]), market: dx / dl > 0.5, px: ph || pf });
  }
  row.singles = singles;
  row.mastsInFrame = masts.filter((m) => project(cam, [m[0][0], m[0][1] + 9.3, m[0][2]]) || project(cam, m[0])).map((m) => km(m[0][0], m[0][2]));
  row.crowns = { heads: (L.crowns || []).length, within1m: (L.crowns || []).filter((c) => c[3] === 1).map((c) => km(c[0], c[2])) };
  // pools: per mast foot within 45 m, the road within 5 m of the foot, and the road at mid-span to the next lamp
  if (P.pools !== false && name.startsWith('pd01_') && name !== 'pd01_to_lahori') {
    const lampsAt = [...masts.map((m) => m[0]), ...singles.map((s) => null).filter(Boolean)];
    for (const q of L.pools || []) {
      const head = q[0];
      if (!masts.some((m) => Math.hypot(m[0][0] - head[0], m[0][2] - head[2]) < 2.2)) {
        const dx = q[1][0] - head[0];
        const dz = q[1][2] - head[2];
        const dl = Math.hypot(dx, dz) || 1;
        lampsAt.push([head[0] - (dx / dl) * 1.8, head[1] - 8.35, head[2] - (dz / dl) * 1.8]);
      }
    }
    row.pools = [];
    for (const m of masts) {
      const f = m[0];
      if (Math.hypot(f[0] - cam.pos[0], f[2] - cam.pos[2]) > 45) continue;
      const sides = Math.abs(m[2][0] + m[1][0]) < 0.1 && Math.abs(m[2][1] + m[1][1]) < 0.1 ? [m[1], m[2]] : [m[1]];
      const near = [];
      for (const o of sides) {
        const al = [-o[1], o[0]];
        for (let d = 1; d <= 5.01; d += 0.5) for (const s of [-2, 0, 2]) {
          if (Math.hypot(d, s) > 5) continue;
          near.push([f[0] + o[0] * d + al[0] * s, f[2] + o[1] * d + al[1] * s]);
        }
      }
      const pool = await groundPx(cam, near, isRoad, 45);
      if (pool.length < 3) continue;
      // the next lamp along the road each way (15 to 50 m), and the road at mid-span, at the pool samples' offset across;
      // the way whose mid-span the camera sees (the one ahead of it first)
      const along = [-m[1][1], m[1][0]];
      const ways = [];
      for (const sgn of [1, -1]) {
        let best = null;
        for (const p of lampsAt) {
          if (p === f) continue;
          const dd = Math.hypot(p[0] - f[0], p[2] - f[2]);
          if (dd < 15 || dd > 50) continue;
          // along the road: within 35 degrees of it (the arm runs across the road), on this side
          if (Math.abs(((p[0] - f[0]) * m[1][0] + (p[2] - f[2]) * m[1][1]) / dd) > Math.sin((35 * Math.PI) / 180)) continue;
          if (((p[0] - f[0]) * along[0] + (p[2] - f[2]) * along[1]) * sgn <= 0) continue;
          if (!best || dd < best.dd) best = { p, dd };
        }
        if (best) ways.push(best);
      }
      const fwd = [cam.dir[0], cam.dir[2]];
      ways.sort((a, b) => ((b.p[0] - f[0]) * fwd[0] + (b.p[2] - f[2]) * fwd[1]) - ((a.p[0] - f[0]) * fwd[0] + (a.p[2] - f[2]) * fwd[1]));
      let mid = [];
      let best = null;
      for (const w of ways) {
        const u = [(w.p[0] - f[0]) / w.dd, (w.p[2] - f[2]) / w.dd];
        const mc = [f[0] + u[0] * w.dd * 0.5, f[2] + u[1] * w.dd * 0.5];
        const cand = [];
        for (const o of sides) for (let d = 1.5; d <= 7.51; d += 1.5) for (const s of [-3, -1.5, 0, 1.5, 3]) cand.push([mc[0] + o[0] * d + u[0] * s, mc[1] + o[1] * d + u[1] * s]);
        for (const k of Object.keys(tally)) tally[k] = k === 'mats' ? {} : 0;
        mid = await groundPx(cam, cand, isRoad, 60);
        row.midTally = (row.midTally || []).concat([JSON.parse(JSON.stringify(tally))]);
        best = w;
        if (mid.length) break;
      }
      row.pools.push({ km: km(f[0], f[2]), pool: pool.map((p) => p.px), mid: mid.map((p) => p.px), nextM: best ? Math.round(best.dd * 10) / 10 : null, nextKm: best ? km(best.p[0], best.p[2]) : null, mats: [...new Set(pool.map((p) => p.mat))] });
    }
  }
  if (name === 'pd01_to_lahori') {
    const grid = [];
    for (let x = 0.742; x <= 0.85; x += 0.006) for (let y = 4.771; y <= 4.802; y += 0.004) grid.push([x * 1000 + 621.6, 467.2 - y * 1000]);
    row.forecourt = (await groundPx(cam, grid, null, 140)).map((p) => p.px);
  }
  // the fort's floods: washed faces in frame, fittings in frame, the spill at each fitting's foot and 10 m out
  const fl = L.floods || {};
  row.faces = [];
  row.fittings = [];
  row.spill = [];
  for (const [id, f] of Object.entries(fl)) {
    for (const fc of f.faces) {
      const a = fc[0];
      const b = fc[1];
      const inFrame = [0.1, 0.5, 0.9].some((t) => project(cam, [a[0] + (b[0] - a[0]) * t, a[1] + 6 + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]));
      if (inFrame && Math.hypot((a[0] + b[0]) / 2 - cam.pos[0], (a[2] + b[2]) / 2 - cam.pos[2]) < 260) row.faces.push({ id, a, b, nearestFittingM: fc[2] });
    }
    for (const ft of f.fittings) {
      const px = project(cam, ft);
      if (!px) continue;
      const seen = (await seenOf([[ft[0], ft[1] - 0.15, ft[2]]]))[0];
      row.fittings.push({ id, at: ft, px, seen, kind: ft[3] });
    }
  }
  if (P.spill !== false) {
    // the spill: the ground between each fitting in frame and its face (1.5 m behind the fitting toward the face) and
    // 10 m further out on the fitting's side; the face is the nearest washed face
    for (const ft of row.fittings.filter((q) => q.px[2] < 70).slice(0, 12)) {
      let fc = null;
      let bd = Infinity;
      for (const f of row.faces) {
        const a = f.a;
        const b = f.b;
        const ab = [b[0] - a[0], b[2] - a[2]];
        const t = Math.max(0, Math.min(1, ((ft.at[0] - a[0]) * ab[0] + (ft.at[2] - a[2]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1)));
        const c = [a[0] + ab[0] * t, a[2] + ab[1] * t];
        const d = Math.hypot(ft.at[0] - c[0], ft.at[2] - c[1]);
        if (d < bd) { bd = d; fc = c; }
      }
      if (!fc || bd > 10) continue;
      const to = [(fc[0] - ft.at[0]) / (bd || 1), (fc[1] - ft.at[2]) / (bd || 1)];
      const nearPts = [];
      for (const s of [-1.5, 0, 1.5]) nearPts.push([ft.at[0] + to[0] * Math.min(1.5, bd * 0.5) + to[1] * s, ft.at[2] + to[1] * Math.min(1.5, bd * 0.5) - to[0] * s]);
      const farPts = [];
      for (const s of [-1.5, 0, 1.5]) farPts.push([ft.at[0] - to[0] * 10 + to[1] * s, ft.at[2] - to[1] * 10 - to[0] * s]);
      // (P2-441 round 2) 10 m out must be away from the lit walls: in a building's inner corner it lands at the foot of
      // the next washed face, in that face's own spill (barrack site 1837, -4391: 1.05); such a site is listed, not judged
      const footOf = (q) => {
        let d = Infinity;
        for (const f of row.faces) {
          const a = f.a;
          const ab = [f.b[0] - a[0], f.b[2] - a[2]];
          const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[2]) * ab[1]) / (ab[0] * ab[0] + ab[1] * ab[1] || 1)));
          d = Math.min(d, Math.hypot(q[0] - a[0] - ab[0] * t, q[1] - a[2] - ab[1] * t));
        }
        return d;
      };
      const cornered = footOf(farPts[1]) < 6;
      const a = await groundPx(cam, nearPts, null, 90);
      const b = await groundPx(cam, farPts, null, 100);
      if (a.length && b.length) row.spill.push({ id: ft.id, at: ft.at.slice(0, 3), foot: a.map((p) => p.px), out10: b.map((p) => p.px), cornered });
    }
  }
  await S.shot(row.shot);
  out.views[name + (vr.tag ? '_' + vr.tag : '')] = row;
}
}
await D.setCamera(null);
S.log('NIGHT', out);
return S.ok({ views: Object.keys(out.views) });
