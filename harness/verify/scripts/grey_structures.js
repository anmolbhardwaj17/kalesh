// P2-192 grey test 2 (heights): every flyover, bridge, tunnel and underpass of the frame is driven end to end in its
// direction of travel (a divided road: one drive each way), the at-grade road beside every flyover too, by an auto
// with real inputs only (S.drive: throttle and steer through debug.input), on the routes of
// harness/data/fixtures/grey_structures.json (tools/fixtures/gen_grey_structures.mjs, from the frame lane graph).
// Each drive starts 150 m before the structure, so the auto meets the ramp at speed.
// The underpasses the design keeps under railway bridges (Minto Bridge, Tilak Bridge, SPM Marg: dips of the pilot's
// roads on level 0) are in the list too, one drive per carriageway (records with `designed`).
// Pass: 0 blocked (a drive that leaves its route, sticks for 10 s or runs out of time; the list is printed); the auto
// holds 30 km/h or more on every climb of 2 m or more (the slowest five are printed; the driver asks for 32 km/h or
// more everywhere, so a lower speed is the ramp, not a bend; a drive that fails at that speed is tried once more
// with the bend rule and its climbs are then listed as `bend`, not judged); an off-road car crosses the open ground
// of the Southern Ridge, the floodplain and the landfill and a walker sprints 60 m of each, without getting stuck.
// A structure with status closed in the design, or whose drive runs into a barrier of the edge layer (an exit, a
// closed arm, the map edge), is listed, not driven.
// Shots at player height: grey_structures_<id> on the first flyover and the first underpass, grey_offroad_<area>.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.structures) return S.failed('needs harness/data/fixtures/grey_structures.json (node tools/fixtures/gen_grey_structures.mjs)');
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 60, label: 'the grey world is booted' });
const w0 = D.state().world;
if (!w0.grey) return S.failed(`the world is not the grey test (state().world.grey is ${w0.grey}; scenario query grey)`);
if (w0.bakeHash !== R.bakeHash) return S.failed(`the drives were made for frame bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_grey_structures.mjs`);
const heading = (a, b) => Math.atan2(b[0] - a[0], -(b[2] - a[2]));
const ready = async (label) => {
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label });
};
const r1 = (v) => Math.round(v * 10) / 10;
const MIN_KMH = 30;
/** A climb is judged from this far into its drive: before it the auto is pulling away from rest (scenario auto_hill_speed). */
const START_RUN_M = 40;
const driven = [];
const blocked = [];
const closed = [];
const beside = { driven: 0, blocked: [], none: [] };
const climbs = [];
const shots = { above: false, below: false };
/** One drive: {ok, reason, s, simS, speeds: per climb the least speed (km/h)}. */
async function run(label, points, climbList, minKmh) {
  const p0 = points[0];
  await D.teleport([p0[0], p0[1] + 1, p0[2], heading(p0, points[1])]);
  await ready(`${label}: tiles`);
  await S.waitSim(0.3);
  const least = climbList.map(() => Infinity);
  // per climb: the speed where the judged stretch begins (the entry), where the least speed was read, and the
  // bend the driver saw there (heading change over the next 25 m, rad): a slow entry or a bend is the route or the
  // driver, only an auto that enters at 40 km/h or more and still drops under 30 is the ramp (P2-231)
  const entry = climbList.map(() => null);
  const leastAt = climbList.map(() => null);
  let path = null;
  try { path = S.pathOf(points); } catch (_) { /* a note only */ }
  const bendAt = (s) => (path && S.wrapPi && S.pointAt ? Math.abs(S.wrapPi(S.pointAt(path, s + 25)[2] - S.pointAt(path, s + 2)[2])) : 0);
  try {
    const res = await S.drive(points, {
      kmh: 45, minKmh, bendLookM: 3, label, maxOffM: 8, stuckS: 10, stop: false, sim: 40 + points.length + S.pathOf(points).length / 5,
      onFrame: (f) => {
        for (let i = 0; i < climbList.length; i++) {
          const c = climbList[i];
          // the first 10 m of a climb are the sag at its foot; the first START_RUN_M of a drive are the standing
          // start (P2-231: 17 of 58 climbs begin within 40 m of the drive's start, and the least speed read 10 m
          // into them, 20.8 to 24.4 km/h, was the auto still pulling away: on the plain 6 percent ramp of the
          // course it holds 63.8 km/h, and from rest it passes 30 km/h after 16 m and 37.9 after 30 m)
          if (f.s >= Math.max(c.fromM + 10, START_RUN_M) && f.s <= c.toM) {
            const lower = f.speed * 3.6 < least[i];
            if (lower) least[i] = f.speed * 3.6;
            // the notes never stop a drive
            try {
              if (entry[i] === null) entry[i] = { kmh: r1(f.speed * 3.6), atM: Math.round(f.s) };
              if (lower) leastAt[i] = { atM: Math.round(f.s), bendRad: Math.round(bendAt(f.s) * 100) / 100, pos: f.pos.map((v) => Math.round(v)) };
            } catch (_) { /* a note only */ }
          }
        }
      },
    });
    return { ok: true, s: res.s, simS: res.simS, least, entry, leastAt };
  } catch (e) {
    return { ok: false, reason: String(e.message || e), least, entry, leastAt };
  }
}
// open ground first: an off-road car across the Southern Ridge, the floodplain and the landfill (the walker goes last:
// nothing puts a walker back in a vehicle)
const offroad = [];
try {
  D.timeScale(2);
  await D.vehicle('use', { id: 'car' });
  for (const o of R.offroad || []) {
    if (o.error) { offroad.push({ id: o.id, car: `no line: ${o.error}`, carOk: false, walk: 'not tried', walkOk: false }); continue; }
    const rec = { id: o.id, name: o.name, lengthM: o.lengthM, walk: 'not tried', walkOk: false };
    const p0 = o.car[0];
    await D.teleport([p0[0], 300, p0[2], heading(p0, o.car[1])]);
    await ready(`${o.id}: tiles`);
    await S.waitSim(0.5);
    const at = D.state().player.pos;
    await D.setCamera({ pos: [at[0] - (o.car[1][0] - p0[0]) * 0.6, at[1] + 1.7, at[2] - (o.car[1][2] - p0[2]) * 0.6], target: [o.car[2][0], at[1] + 1, o.car[2][2]], fov: 70 });
    await S.waitSim(0.3);
    await S.shot(`grey_offroad_${o.id}`);
    await D.setCamera(null);
    try {
      const res = await S.drive(o.car, { kmh: 25, minKmh: 12, label: `${o.id} off-road car`, maxOffM: 12, stuckS: 10, sim: 60 + o.lengthM / 2 });
      rec.car = `crossed ${Math.round(res.s)} of ${o.lengthM} m in ${r1(res.simS)} s`;
      rec.carOk = true;
    } catch (e) {
      rec.car = String(e.message || e);
      rec.carOk = false;
    }
    offroad.push(rec);
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(`open ground: ${String(e.message || e)}`, { offroad });
}
D.timeScale(4);
try {
  await D.vehicle('use', { id: 'auto' });
  for (const s of R.structures) {
    if (s.status === 'closed' || s.barrier) { closed.push(`${s.id} ${s.label}: ${s.barrier || 'status closed in the design'}`); continue; }
    let res = await run(s.id, s.points, s.climbs, 32);
    let bend = false;
    if (!res.ok) {
      // once more with the driver's bend rule (down to 14 km/h in a tight bend)
      const again = await run(s.id, s.points, s.climbs, 14);
      if (again.ok) { res = again; bend = true; }
    }
    if (!res.ok) { blocked.push(`${s.id} ${s.label} [${s.kind}]: ${res.reason}`); continue; }
    driven.push({ id: s.id, label: s.label, kind: s.kind, layer: s.layer, lengthM: s.lengthM, simS: r1(res.simS), bend });
    s.climbs.forEach((c, i) => {
      if (Number.isFinite(res.least[i])) climbs.push({ id: s.id, label: s.label, riseM: c.riseM, meanPct: c.meanPct, lengthM: c.toM - c.fromM, footM: Math.round(c.fromM), leastKmh: r1(res.least[i]), entryKmh: res.entry[i]?.kmh ?? null, entryAtM: res.entry[i]?.atM ?? null, leastAtM: res.leastAt[i]?.atM ?? null, leastBendRad: res.leastAt[i]?.bendRad ?? null, leastPos: res.leastAt[i]?.pos ?? null, bend });
    });
    if ((s.layer > 0 && !shots.above) || (s.layer < 0 && !shots.below)) {
      // a look back along the structure from where the drive ended
      shots[s.layer > 0 ? 'above' : 'below'] = true;
      // from 12 m behind the auto where the drive ended (the tiles round it are live; a camera at the middle of a
      // 2.5 km viaduct showed far tiles with no ground), looking back 70 m along the route
      const back = (from, m) => { let i = from; let d = 0; while (i > 0 && d < m) { d += Math.hypot(s.points[i][0] - s.points[i - 1][0], s.points[i][2] - s.points[i - 1][2]); i--; } return i; };
      const near = back(s.points.length - 1, 12);
      const far = back(near, 70);
      await D.setCamera({ pos: [s.points[near][0], s.points[near][1] + 1.7, s.points[near][2]], target: [s.points[far][0], s.points[far][1] + 1.2, s.points[far][2]], fov: 70 });
      await S.waitSim(0.3);
      await S.shot(`grey_structures_${s.layer > 0 ? 'above' : 'below'}_${s.id}`);
      await D.setCamera(null);
    }
    if (s.layer > 0) {
      if (!s.beside) { beside.none.push(`${s.id} ${s.label} [${s.kind}]: ${s.besideWhy}`); continue; }
      let b = await run(`${s.id} beside`, s.beside.points, [], 32);
      if (!b.ok) b = await run(`${s.id} beside`, s.beside.points, [], 14);
      if (b.ok) beside.driven++;
      else beside.blocked.push(`${s.id} ${s.label}: ${b.reason}`);
    }
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(String(e.message || e), { driven: driven.length, blocked });
}
// the walker last: 60 m of each open ground at a sprint
try {
  D.timeScale(2);
  for (const o of R.offroad || []) {
    const rec = offroad.find((x) => x.id === o.id);
    if (!rec || o.error) continue;
    const w = o.walk;
    // the vehicle (or the walker of the last area) is brought to the start, so its tiles are attached
    await D.teleport([w[0][0], 300, w[0][2], heading(w[0], w[1])]);
    await ready(`${o.id}: tiles for the walk`);
    const st = await D.foot('stage', { x: w[0][0], z: w[0][2], h: (heading(w[0], w[1]) * 180) / Math.PI });
    // state() is the newest snapshot the game pushed: it can be older than the answer of the stage call (P2-192: the
    // first walker of a run read as not staged, 1 of 69 sites)
    if (st) await S.until(() => D.state().player.mode === 'foot', { sim: 3, label: 'the walker is staged' }).catch(() => {});
    if (!st || D.state().player.mode !== 'foot') { rec.walk = `the walker could not be staged (${JSON.stringify(st).slice(0, 100)})`; continue; }
    try {
      const res = await S.walk(w, { gait: 'sprint', label: `${o.id} walk`, maxOffM: 5, stuckS: 6 });
      rec.walk = `walked ${Math.round(res.s)} m in ${r1(res.simS)} s`;
      rec.walkOk = true;
    } catch (e) {
      rec.walk = String(e.message || e);
    }
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(`open ground walk: ${String(e.message || e)}`, { driven: driven.length, blocked, offroad });
}
D.timeScale(1);
const judged = climbs.filter((c) => !c.bend);
const slow = judged.filter((c) => c.leastKmh < MIN_KMH).sort((a, b) => a.leastKmh - b.leastKmh);
const slowest = judged.slice().sort((a, b) => a.leastKmh - b.leastKmh).slice(0, 5);
const summary = {
  structures: R.structures.length, driven: driven.length, blocked, closed,
  beside: { driven: beside.driven, blocked: beside.blocked, none: beside.none },
  climbs: { count: climbs.length, judged: judged.length, bend: climbs.filter((c) => c.bend).map((c) => `${c.id} ${c.leastKmh} km/h`), under30: slow, slowestFive: slowest },
  offroad, drives: driven,
};
S.log('structures', { driven: driven.length, of: R.structures.length, blocked: blocked.length, closed: closed.length });
for (const b of blocked) S.log('blocked', b);
for (const b of beside.blocked) S.log('beside blocked', b);
S.log('beside', { driven: beside.driven, none: beside.none.length });
S.log('slowest five climbs', slowest.map((c) => `${c.id} ${c.label}: ${c.leastKmh} km/h on ${c.meanPct} percent over ${c.lengthM} m`));
S.log('open ground', offroad.map((o) => `${o.id}: car ${o.car}; walker ${o.walk}`));
const problems = [];
if (blocked.length) problems.push(`${blocked.length} structures blocked: ${blocked.slice(0, 4).join('; ')}`);
if (beside.blocked.length) problems.push(`${beside.blocked.length} at-grade routes beside a flyover blocked: ${beside.blocked.slice(0, 3).join('; ')}`);
if (slow.length) problems.push(`the auto fell under ${MIN_KMH} km/h on ${slow.length} climbs: ${slow.slice(0, 5).map((c) => `${c.id} ${c.leastKmh} km/h on ${c.meanPct} percent`).join('; ')}`);
for (const o of offroad) if (!o.carOk || !o.walkOk) problems.push(`${o.id}: car ${o.car}; walker ${o.walk}`);
if (problems.length) return S.failed(problems.join(' | '), summary);
return S.ok(summary);
