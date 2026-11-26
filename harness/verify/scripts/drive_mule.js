// P2-420 (owner 2026-11-25): the owner drives the platform test SUV in the play build. Query: the owner's Play start
// (spawn chandni_bollards_nsm, lead meera, as playcopy.mjs passes it) plus vehicle=suv_mule, the same game args as
// `npm run play -- --vehicle=suv_mule`. Checks the player starts in suv_mule (state().player.vehicle), then drives it
// 200 m or more on car lanes with real inputs only (a car route planned by gps('plan') from the pin, followed by S.drive
// pressing throttle and steer), brakes to a stop, gets out with F (enter_exit) and back in. Shots: drive_mule_start (the
// chase view at the pin), drive_mule_drive (after the drive), drive_mule_foot (on foot beside it), drive_mule_back (back
// in). Params {course: true}: the same in the course scene (--scene=course --vehicle=suv_mule), a straight run north.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const course = !!params.course;
// params.vehicle and params.tag (2026-11-26): the same drive for another platform car (drive_scorpio_raw)
const VEH = params.vehicle || 'suv_mule';
const tag = params.tag ? (course ? `${params.tag}_course` : params.tag) : course ? 'drive_mule_course' : 'drive_mule';
const problems = [];
if (!course) await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
await S.waitSim(1.5);
const st = D.state();
S.log('start', { scene: st.scene, mode: st.player.mode, vehicle: st.player.vehicle, pin: st.world && st.world.spawn ? st.world.spawn.pin : null, pos: st.player.pos });
if (st.player.mode !== 'vehicle' || st.player.vehicle !== VEH) problems.push(`the start is ${st.player.mode} in ${st.player.vehicle}, not ${VEH}`);
await S.shot(`${tag}_start`);
const p0 = st.player.pos;
let points;
if (course) {
  // the course's car faces north on the flat straight: 260 m straight ahead along its heading
  const h = st.player.heading;
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  points = [0, 20, 60, 120, 180, 260].map((d) => [p0[0] + fx * d, p0[1], p0[2] + fz * d]);
} else {
  // a car route from the pin down Netaji Subhash Marg: aim 330 m along the pin's heading, gps('plan') follows car lanes
  const h = st.player.heading;
  const to = [p0[0] + Math.sin(h) * 330, p0[2] - Math.cos(h) * 330];
  const plan = await D.gps('plan', { from: p0, to, mode: 'car', heading: h });
  S.log('car plan', { ok: plan.ok, lengthM: plan.lengthM, clipped: plan.clipped, allUsable: plan.allUsable, closedToCars: plan.closedToCars, points: plan.points && plan.points.length, reason: plan.reason });
  if (!plan.ok || !plan.points || plan.points.length < 2) return S.failed(`no car route from the pin (${plan.reason})`, { plan });
  if (!plan.allUsable || plan.closedToCars > 0) problems.push(`the planned route uses ${plan.closedToCars} car-free pieces`);
  points = plan.points;
}
let drive = null;
try {
  drive = await S.drive(points, { kmh: course ? 45 : 30, minKmh: 10, stuckS: 8, bendLookM: 8, label: 'suv_mule drive' });
} catch (e) {
  problems.push(`the drive failed: ${String(e && e.message ? e.message : e)}`);
}
D.input('throttle', 0);
D.input('steer', 0);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 10, label: 'stopped' });
D.input('brake', 0);
const pl = D.state().player;
const moved = Math.hypot(pl.pos[0] - p0[0], pl.pos[2] - p0[2]);
S.log('drive', { straightLineM: Math.round(moved), alongRouteM: drive ? Math.round(drive.s) : null, routeM: drive ? Math.round(drive.length) : null, simS: drive ? Math.round(drive.simS) : null, maxOffM: drive ? Math.round(drive.maxOffM * 10) / 10 : null });
const along = drive ? drive.s : moved;
if (!(along >= 200)) problems.push(`the mule drove ${Math.round(along)} m (want 200 m or more)`);
await S.waitSim(0.5);
await S.shot(`${tag}_drive`);
// F: out of the car and back in
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the mule' });
D.input('enter_exit', 0);
await S.waitSim(1.5);
await S.shot(`${tag}_foot`);
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'vehicle', { sim: 8, label: 'back in the mule' });
D.input('enter_exit', 0);
await S.waitSim(1.5);
const back = D.state().player;
if (back.vehicle !== VEH) problems.push(`back in ${back.vehicle}, not ${VEH}`);
await S.shot(`${tag}_back`);
// a short pull away after getting back in: the mule still drives (a chase shot and the frame times while it moves)
D.input('throttle', 1);
await S.waitSim(1.0);
// params.perfMs (P2-344 round 2): a longer window for a frame p95 the report prints
const pf = await D.perf(params.perfMs || 1000);
await S.shot(`${tag}_moving`);
D.input('throttle', 0);
await S.waitSim(0.3);
const after = D.state().player;
const pulled = Math.hypot(after.pos[0] - back.pos[0], after.pos[2] - back.pos[2]);
S.log('pull away', { m: Math.round(pulled * 10) / 10 });
if (!(pulled > 1.5)) problems.push(`after getting back in the mule moved only ${pulled.toFixed(1)} m on 2 s of throttle`);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 8, label: 'stopped again' });
D.input('brake', 0);
const out = { vehicle: back.vehicle, droveM: Math.round(along), straightLineM: Math.round(moved), pulledM: Math.round(pulled * 10) / 10, frameMs: pf && pf.frameMs, p95FrameMs: pf && pf.p95FrameMs, cpuMs: pf && pf.cpuMs, drawCalls: pf && pf.drawCalls, triangles: pf && pf.triangles };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
