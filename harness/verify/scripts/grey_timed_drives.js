// P2-194 grey test 4: the scripted driver of the timed drives (STAGE4_GREY_TEST.md "Timed drives"). Each drive of the
// group file (harness/data/fixtures/grey_drives/<group>.json, tools/fixtures/gen_grey_drives.mjs: routes on the frame
// lane graph through the play anchors of the map design) is driven in its vehicle with real inputs only (S.drive:
// throttle and steer through debug.input) at the design's average speed of each road kind (runs: [s, km/h], braking
// before a slower kind), slowing for bends and stopping at the end. The game puts the vehicle at the start of the
// drive, as the drives menu does (teleport onto the start lane, then the vehicle of the drive). The time of a drive is
// its sim time from rest at the start to rest at the end.
// Watched on every drive: city('watch') wheel contacts against the drawn surface (fell through, nothing drawn, off the
// road: a wheel on a surface that is not a road, over 0.5 percent of contacts), the wrong way (moving more than 100
// degrees off the route's own direction at 2 m/s or more, the route runs the lanes in their sense), the access watch
// (state().world.access: a piece closed to the vehicle's mode), every lane piece under the vehicle that is not on the
// route (lane pieces only, logged with the heading, judged afterwards against the lane graph by harness/bin/greydrives.mjs), stuck for
// 10 s of sim, 8 m off the route (a wrong turn) or out of time. A drive that fails is recorded and the next one runs.
// Run at the group's time scale (each tick is still 1/60 s of sim and of physics). Results in the summary; the report
// harness/reports/greytest/drives.json is written by node harness/bin/greydrives.mjs from the verify report.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.drives) return S.failed('needs a group file of harness/data/fixtures/grey_drives/ (node tools/fixtures/gen_grey_drives.mjs)');
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 60, label: 'the grey world is booted and its ring attached' });
const w0 = D.state().world;
// (P2-468) a group of the composite city (world 'city', tools/fixtures/gen_city_join_drives.mjs) runs in normal play
if (R.world === 'city') {
  if (!w0.city) return S.failed('the world is not the composite city (state().world.city is null; needs game/world/tiles_city, npm run rimtiles)');
  if (w0.city.compositeHash !== R.compositeHash) return S.failed(`the drives were made for composite ${R.compositeHash}, the city is ${w0.city.compositeHash}: run node tools/fixtures/gen_city_join_drives.mjs`);
} else {
  if (!w0.grey) return S.failed(`the world is not the grey test (state().world.grey is ${w0.grey}; scenario query grey)`);
  if (w0.bakeHash !== R.bakeHash) return S.failed(`the drives were made for frame bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_grey_drives.mjs`);
}
const ROAD = new Set(['road', 'joint', 'gore', 'parking', 'marking']);
const VEHICLE = { car: 'car', auto: 'auto', scooter: 'scooter' };
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const wrapPi = (a) => { let v = a; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
/** The speed cap (m/s) at distance s: the run's speed, or less where a slower run starts within braking distance. */
function capAt(runs, s, brake = 2.5) {
  let v = Infinity;
  for (let k = 0; k < runs.length; k++) {
    const s1 = k + 1 < runs.length ? runs[k + 1][0] : Infinity;
    if (s1 <= s) continue;
    const ahead = Math.max(0, runs[k][0] - s);
    if (ahead > 150) break;
    const u = runs[k][1] / 3.6;
    v = Math.min(v, Math.sqrt(u * u + 2 * brake * ahead));
  }
  return v;
}
const ready = async (label) => {
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label });
};
const only = Array.isArray(R.only) ? new Set(R.only) : null;
const list = R.drives.filter((d) => !only || only.has(d.id));
const scale = R.timeScale || 4;
const RETRY_SCALE = 4;
const results = [];
let vehicle = null;
S.log('start', { group: R.group, drives: list.length, scale });
await S.shot(`grey_drives_${R.group}_start`);
D.timeScale(scale);
try {
  for (let n = 0; n < list.length; n++) {
    const d = list[n];
    const rec = { id: d.id, vehicle: d.vehicle };
    results.push(rec);
    if (d.notFound) { rec.ok = false; rec.reason = `not found: ${d.notFound}`; continue; }
    S.progress(`${R.group} ${n + 1}/${list.length} ${d.id}`);
    // a drive that fails at the group's scale is tried once more at RETRY_SCALE: a pass then is a driver flake at speed
    // (the script steers once a round trip, so a higher scale steers less often), kept in the record as firstTry
    for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt === 1) { rec.firstTry = { scale, reason: rec.reason }; delete rec.reason; D.timeScale(RETRY_SCALE); }
    try {
      if (vehicle !== d.vehicle) { await D.vehicle('use', { id: VEHICLE[d.vehicle] || 'car' }); vehicle = d.vehicle; }
      const p0 = d.points[0];
      await D.teleport([p0[0], p0[1] + 1, p0[2], d.start.heading]);
      await ready(`${d.id}: the start's tiles`);
      await S.waitSim(0.5);
      const a0 = (D.state().world.access || {}).violations || 0;
      const lanes = new Set(d.lanes);
      const offLanes = new Map();
      const path = S.pathOf(d.points);
      let seg = 1;
      let wrong = 0;
      let wrongAt = null;
      let air = 0;
      let airMax = 0;
      // (P2-468) the vertical step: the change, frame to frame, of the vehicle's height over the route's own height
      // under it (a seam the wheels drop or climb), and the frames stopped away from the ends
      let lastOff = null;
      let stepMax = 0;
      let stepAt = null;
      let stopped = 0;
      await D.city('watch', { on: true });
      const kmhMin = Math.min(...d.runs.map((q) => q[1]));
      const res = await S.drive(d.points, {
        speedAt: (s) => capAt(d.runs, s), minKmh: Math.min(14, kmhMin), bendLookM: 3, label: d.id, maxOffM: 8, stuckS: 10,
        sim: 90 + path.length / Math.max(2, (kmhMin / 3.6) * 0.5),
        onFrame: (f) => {
          const p = D.state().player;
          air = p && p.grounded === false ? air + 1 : 0;
          airMax = Math.max(airMax, air);
          const pr = S.project(path, f.pos[0], f.pos[2], seg);
          seg = pr.seg;
          const a = path.points[Math.max(0, pr.seg - 1)];
          const b = path.points[Math.min(path.points.length - 1, pr.seg)];
          if (R.stepLimitM) {
            const L2 = (b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2;
            const t = L2 > 1e-6 ? Math.max(0, Math.min(1, ((f.pos[0] - a[0]) * (b[0] - a[0]) + (f.pos[2] - a[2]) * (b[2] - a[2])) / L2)) : 0;
            const off = f.pos[1] - (a[1] + t * (b[1] - a[1]));
            if (lastOff !== null && Math.abs(off - lastOff) > stepMax) { stepMax = Math.abs(off - lastOff); stepAt = { s: Math.round(f.s), pos: f.pos.map(r2) }; }
            lastOff = off;
            if (f.s > 15 && f.s < path.length - 15 && Math.abs(f.speed) < 1) stopped++;
          }
          if (Math.abs(f.speed) > 2 && Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.5) {
            const off = Math.abs(wrapPi(Math.atan2(b[0] - a[0], -(b[2] - a[2])) - f.heading));
            if (off > (100 * Math.PI) / 180) { wrong++; if (!wrongAt) wrongAt = { s: Math.round(f.s), pos: f.pos.map(r1), offDeg: Math.round((off * 180) / Math.PI) }; }
          }
          const on = (D.state().world.access || {}).on;
          // junction paths (ids j...) cross each other in a junction box: only lane pieces are judged
          if (on && on.id && on.id[0] !== 'j' && !lanes.has(on.id) && !offLanes.has(on.id) && offLanes.size < 400) offLanes.set(on.id, { id: on.id, pos: f.pos.map(r1), heading: Math.round(f.heading * 1000) / 1000, allowed: on.allowed });
        },
      });
      const w = await D.city('watch', { on: false });
      const mats = w.materials || {};
      const onRoad = Object.entries(mats).filter(([m]) => ROAD.has(m)).reduce((k, [, c]) => k + c, 0);
      const offRoad = w.samples - onRoad - w.undrawn;
      const acc = ((D.state().world.access || {}).violations || 0) - a0;
      Object.assign(rec, {
        ok: true, simS: r1(res.simS), min: r2(res.simS / 60), drivenM: Math.round(res.s), lengthM: Math.round(res.length), maxOffM: r1(res.maxOffM),
        samples: w.samples, offRoad, offRoadPct: w.samples ? r2((100 * offRoad) / w.samples) : null, offCells: (w.offCells || []).slice(0, 3), fallTicks: w.fallTicks, undrawn: w.undrawn, undrawnAt: w.undrawnAt && w.undrawnAt.x !== undefined ? [r1(w.undrawnAt.x), r1(w.undrawnAt.y), r1(w.undrawnAt.z)] : null,
        over: w.over, airFramesMax: airMax, wrongFrames: wrong, wrongAt, accessViolations: acc, offLanes: [...offLanes.values()],
      });
      if (R.stepLimitM) Object.assign(rec, { stepMaxM: Math.round(stepMax * 1000) / 1000, stepAt, stoppedFrames: stopped });
      const bad = [];
      if (R.stepLimitM && stepMax > R.stepLimitM) bad.push(`a step of ${rec.stepMaxM} m (over ${R.stepLimitM}) at ${JSON.stringify(stepAt)}`);
      if (R.stepLimitM && stopped > 0) bad.push(`stopped for ${stopped} frames away from the ends`);
      if (w.fallTicks > 0) bad.push(`under the drawn surface for ${w.fallTicks} ticks`);
      if (w.undrawn > 0) bad.push(`${w.undrawn} contacts where nothing is drawn`);
      if (offRoad > 0.005 * w.samples) bad.push(`${offRoad} of ${w.samples} contacts off the road (${JSON.stringify(mats)})`);
      if (wrong > 0) bad.push(`the wrong way for ${wrong} frames (first ${JSON.stringify(wrongAt)})`);
      if (acc > 0) bad.push(`${acc} access violations`);
      rec.violations = bad;
      S.log(d.id, { min: rec.min, roadMap: d.roadMap && d.roadMap.min, offRoad, wrong, acc, attempt });
    } catch (e) {
      try { await D.city('watch', { on: false }); } catch { /* the watch was not on */ }
      rec.ok = false;
      rec.reason = String(e.message || e);
      S.log(d.id, 'failed', rec.reason, { attempt });
    }
    if (attempt === 1) D.timeScale(scale);
    if (rec.ok) break;
    }
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(String(e.message || e), { group: R.group, bakeHash: R.bakeHash, scale, results });
}
D.timeScale(1);
await S.shot(`grey_drives_${R.group}_end`);
const failed = results.filter((r) => !r.ok);
const viol = results.filter((r) => r.ok && r.violations && r.violations.length);
const summary = { group: R.group, bakeHash: R.bakeHash, scale, drives: results.length, driven: results.length - failed.length, failed: failed.length, withViolations: viol.length, results };
if (failed.length || viol.length) return S.failed(`${failed.length} of ${results.length} drives failed (${failed.map((r) => r.id).join(', ')}), ${viol.length} with violations (${viol.map((r) => r.id).join(', ')})`, summary);
return S.ok(summary);
