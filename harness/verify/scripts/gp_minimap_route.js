// P2-1068 (GAMEPLAY_TRACK.md GP-5): the grey minimap's route line and heading in the auto, from the M01 auto stand
// (spawn pin pd01_auto_stand), 1920x1080. The GPS target is set at the New Delhi station forecourt (places.json
// ndls_ajmeri_gate, projected by the game) as a mission marker would set it; the auto then drives the route with real
// inputs and stops at 5 sample points. At each: the next turn of the minimap's route line (map px) and of the road
// chevrons (gps ribbon, world metres) agree (same side, within 15 m; both straight counts too); the distance readout is
// within 2 percent of the route length left (worked out here from the GPS route and the auto's place); the map's up is
// the auto's heading within 5 degrees (also read 4 times a second while driving: 4 or more headings 30 degrees apart); the zoom
// radius follows the speed curve (radiusAt120 from the live model: 300 to 340 m). Shots gp_minimap_route_<n>.
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const mm = async () => (await D.hud('info')).elements.minimap;
const problems = [];
const out = { samples: [], headings: [] };
const deg = (r) => (r * 180) / Math.PI;
const angErr = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// ---- the polyline maths (the same rule as minimap_model.gd next_turn, run here on both lines)
const len = (pts) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
function pointAt(pts, d) {
  let run = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (run + seg >= d && seg > 1e-9) { const t = (d - run) / seg; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; }
    run += seg;
  }
  return pts[pts.length - 1];
}
function dirAt(pts, d, step) {
  const a = pointAt(pts, Math.max(0, d - step / 2));
  const b = pointAt(pts, d + step / 2);
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}
// cuts the first `from` units off a polyline
function trim(pts, from) {
  if (from <= 0) return pts;
  let run = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const seg = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (run + seg >= from) return [pointAt(pts, from), ...pts.slice(i + 1)];
    run += seg;
  }
  return pts.slice(-1);
}
// {dir: -1 left, 1 right, 0 none, at}: the first bend over 40 degrees from the way at the start, within range (units)
function nextTurn(pts, range, step) {
  const total = len(pts);
  if (total < step * 2) return { dir: 0, at: -1 };
  const d0 = dirAt(pts, step / 2, step);
  for (let d = step; d <= Math.min(range, total - step); d += step) {
    const di = dirAt(pts, d, step);
    const cross = d0[0] * di[1] - d0[1] * di[0];
    const ang = Math.abs(Math.atan2(cross, d0[0] * di[0] + d0[1] * di[1]));
    if (deg(ang) > 40) return { dir: cross > 0 ? 1 : -1, at: d };
  }
  return { dir: 0, at: -1 };
}
function leftAlong(pts, x, z) {
  let best = Infinity;
  let bi = 0;
  let bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0]; const az = pts[i][1];
    const bx = pts[i + 1][0]; const bz = pts[i + 1][1];
    const L2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2));
    const d = Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t));
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const p = [pts[bi][0] + (pts[bi + 1][0] - pts[bi][0]) * bt, pts[bi][1] + (pts[bi + 1][1] - pts[bi][1]) * bt];
  return len([p, ...pts.slice(bi + 1)]);
}

// ---- the target at the New Delhi station forecourt
const places = (window.__scriptData && window.__scriptData.places) || [];
const ndls = places.find((p) => p.id === 'ndls_ajmeri_gate');
if (!ndls) return S.failed('places.json lacks ndls_ajmeri_gate');
const [proj] = await D.city('geo', { places: [{ id: ndls.id, lat: ndls.lat, lon: ndls.lon }] });
out.station = [proj.x, proj.z];
let m0 = await mm();
out.before = { visible: m0.visible, why: m0.value.why, radiusM: m0.value.radiusM, upDeg: m0.value.upDeg };
const t0 = D.clock().t;
await D.gps('set', { to: [proj.x, proj.z] });
let g = await D.gps('info');
for (let i = 0; i < 40 && !(g.route && g.route.ok && g.route.points.length > 1); i++) { await S.frames(1); g = await D.gps('info'); }
if (!(g.route && g.route.points.length > 1)) return S.failed(`no GPS route to the station: ${JSON.stringify(g).slice(0, 400)}`);
m0 = await mm();
out.route = { lengthM: g.route.lengthM, interim: g.route.interim, clipped: g.route.clipped, ok: g.route.ok, reason: g.route.reason, points: g.route.points.length,
  endOffM: Math.hypot(g.route.end[0] - proj.x, g.route.end[2] - proj.z), firstReadoutS: +(D.clock().t - t0).toFixed(2), readout: m0.text, rerouteMs: g.rerouteMs, reason: g.route.reason };
S.log('route', out.route);
if (!m0.visible || !m0.text) problems.push(`no minimap readout after the target was set (${JSON.stringify(m0.value).slice(0, 200)})`);
if (m0.value.routeColour !== 'ffb224') problems.push(`the route line is ${m0.value.routeColour} (want marigold ffb224 to an objective)`);
const route0 = g.route.points;
const total = len(route0.map((p) => [p[0], p[2]]));
// sample distances along the first route (5 stops), short of its end
const want = [60, 140, 230, 330, 430].filter((d) => d < total - 60);
while (want.length < 5) want.push(Math.max(30, (total - 60) * (want.length + 1) / 6));
want.sort((a, b) => a - b);

// ---- driving: the heading and the zoom read four times a second of sim (the turns give the in-between headings)
let lastRead = -1;
let maxKmh = 0;
// (info.t counts from each leg's start: the read times use the sim clock)
const onFrame = async () => {
  const now = D.clock().t;
  if (now - lastRead < 0.25) return;
  lastRead = now;
  const m = await mm();
  const p = st().player;
  const kmh = Math.abs(p.speed) * 3.6;
  maxKmh = Math.max(maxKmh, kmh);
  out.headings.push({ heading: +deg(p.heading).toFixed(1), upDeg: m.value.upDeg, err: +angErr(m.value.upDeg, deg(p.heading)).toFixed(2), kmh: +kmh.toFixed(1),
    radiusM: m.value.radiusM, radiusGoalM: m.value.radiusGoalM, visible: m.visible });
};
let done = 0;
for (let k = 0; k < want.length; k++) {
  const leg = [];
  let acc = 0;
  for (let i = 0; i < route0.length; i++) {
    if (i) acc += Math.hypot(route0[i][0] - route0[i - 1][0], route0[i][2] - route0[i - 1][2]);
    if (acc >= done - 1 && acc <= want[k]) leg.push(route0[i]);
  }
  const end = (() => { const q = pointAt(route0.map((p) => [p[0], p[2]]), want[k]); return [q[0], route0[0][1], q[1]]; })();
  const pos = st().player.pos;
  const pts = [pos, ...leg.filter((p) => Math.hypot(p[0] - pos[0], p[2] - pos[2]) > 2), end];
  S.log(`leg ${k + 1}`, { simT: +D.clock().t.toFixed(1), wall: Date.now() % 1e7, rerouteMs: (await D.gps('info')).rerouteMs, pts: pts.length });
  await S.drive(pts, { kmh: 45, minKmh: 12, maxOffM: 9, stuckS: 10, stop: true, label: `leg ${k + 1} to ${want[k].toFixed(0)} m`, onFrame });
  done = want[k];
  await S.waitSim(0.6);
  const m = await mm();
  g = await D.gps('info');
  const p = st().player;
  const v = m.value;
  // the minimap line (map px) from 8 m ahead, as the ribbon starts 8 m ahead; the ribbon's chevron centres (m)
  const mapLine = trim(v.route, 8 * v.pxPerM);
  const tm = nextTurn(mapLine, 142 * v.pxPerM, 5 * v.pxPerM);
  const tr = nextTurn(g.ribbon, 142, 5);
  const mapAt = tm.at >= 0 ? tm.at / v.pxPerM : -1;
  const agree = tm.dir === tr.dir && (tm.dir === 0 || Math.abs(mapAt - tr.at) <= 15);
  // information only: the same comparison out to 170 m (the ribbon reaches 200 m ahead)
  const tmFar = nextTurn(mapLine, 170 * v.pxPerM, 5 * v.pxPerM);
  const trFar = nextTurn(g.ribbon, 170, 5);
  const far = { map: { dir: tmFar.dir, atM: tmFar.at >= 0 ? +(tmFar.at / v.pxPerM).toFixed(1) : -1 }, chevrons: { dir: trFar.dir, atM: trFar.at } };
  // the route left; while the target is past the loaded city (an interim route) plus the straight line from its end
  const left = leftAlong(g.route.points.map((q) => [q[0], q[2]]), p.pos[0], p.pos[2]) + (g.route.interim ? Math.hypot(g.target[0] - g.route.end[0], g.target[2] - g.route.end[2]) : 0);
  const txt = m.text || '';
  const shown = parseFloat(txt) * (/km/.test(txt) ? 1000 : 1);
  const s = { n: k + 1, at: want[k], pos: p.pos.map((x) => +x.toFixed(1)), headingDeg: +deg(p.heading).toFixed(1), upDeg: v.upDeg,
    upErr: +angErr(v.upDeg, deg(p.heading)).toFixed(2), mapTurn: { dir: tm.dir, atM: +mapAt.toFixed(1) }, chevronTurn: { dir: tr.dir, atM: tr.at },
    chevrons: g.ribbon.length, agree, far170: far, readout: txt, readoutM: v.leftM, routeLeftM: +left.toFixed(1),
    readoutErrPct: +((Math.abs(v.leftM - left) / left) * 100).toFixed(3), textErrPct: +((Math.abs(shown - left) / left) * 100).toFixed(3),
    interim: g.route.interim, rerouteMs: g.rerouteMs, routeLenM: g.route.lengthM, radiusM: v.radiusM, blip: v.blip, roads: v.roads };
  out.samples.push(s);
  S.log(`sample ${k + 1}`, s);
  await S.shot(`gp_minimap_route_${k + 1}`);
  if (!agree) problems.push(`sample ${k + 1}: the minimap line turns ${tm.dir} at ${mapAt.toFixed(0)} m, the chevrons ${tr.dir} at ${tr.at} m`);
  if (!(g.ribbon.length > 3)) problems.push(`sample ${k + 1}: ${g.ribbon.length} chevrons drawn`);
  if (!(s.readoutErrPct <= 2 && s.textErrPct <= 2)) problems.push(`sample ${k + 1}: readout ${txt} (${v.leftM} m) against ${left.toFixed(0)} m left`);
  if (!(s.upErr <= 5)) problems.push(`sample ${k + 1}: the map's up is ${v.upDeg} deg, the heading ${s.headingDeg}`);
  if (!(v.roads > 20)) problems.push(`sample ${k + 1}: only ${v.roads} road pieces drawn`);
}
// ---- the heading rule over the drive, at 4 or more headings
const moving = out.headings.filter((h) => h.visible && h.kmh > 3);
// the largest set of read headings 30 degrees apart (greedy round the circle from each read, the best start kept)
const all = [...moving.map((h) => h.heading), ...out.samples.map((s) => s.headingDeg)].map((a) => ((a % 360) + 360) % 360).sort((a, b) => a - b);
let buckets = [];
for (let i = 0; i < all.length; i++) {
  const pick = [all[i]];
  for (let j = 1; j < all.length; j++) {
    const a = all[(i + j) % all.length];
    if (pick.every((b) => angErr(a, b) >= 30)) pick.push(a);
  }
  if (pick.length > buckets.length) buckets = pick;
}
buckets = buckets.map((b) => (b > 180 ? b - 360 : b));
const worst = Math.max(0, ...moving.map((h) => h.err), ...out.samples.map((s) => s.upErr));
out.headingSummary = { reads: moving.length, distinct: buckets.map((b) => +b.toFixed(0)), worstErrDeg: worst, maxKmh: +maxKmh.toFixed(1) };
if (buckets.length < 4) problems.push(`the drive met ${buckets.length} headings 30 degrees apart (want 4): ${buckets.join(', ')}`);
if (!(worst <= 5)) problems.push(`the map's up was ${worst} degrees off the heading`);
// ---- the zoom: the goal follows the speed curve, and the live model gives 300 to 340 m at 120 km/h
const m1 = await mm();
const fast = moving.reduce((a, h) => (h.kmh > (a ? a.kmh : -1) ? h : a), null);
const curve = (kmh) => 80 + 240 * Math.min(1, kmh / 120);
out.zoom = { radiusAt120: m1.value.radiusAt120, fastest: fast, curveAtFastest: fast ? +curve(fast.kmh).toFixed(1) : null };
if (!(m1.value.radiusAt120 >= 300 && m1.value.radiusAt120 <= 340)) problems.push(`the zoom at 120 km/h is ${m1.value.radiusAt120} m`);
if (fast && !(fast.radiusM > 85)) problems.push(`the zoom did not open with speed (${JSON.stringify(fast)})`);
if (fast && !(Math.abs(fast.radiusGoalM - curve(fast.kmh)) < curve(fast.kmh) * 0.06)) problems.push(`the zoom goal ${fast.radiusGoalM} m at ${fast.kmh} km/h (want ${curve(fast.kmh).toFixed(0)})`);
await D.gps('clear');
S.log('minimap_route', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ route: out.route, samples: out.samples.map((s) => ({ n: s.n, agree: s.agree, mapTurn: s.mapTurn, chevronTurn: s.chevronTurn, far170: s.far170, readout: s.readout, routeLeftM: s.routeLeftM, readoutErrPct: s.readoutErrPct, upErr: s.upErr })), heading: out.headingSummary, zoom: out.zoom });
