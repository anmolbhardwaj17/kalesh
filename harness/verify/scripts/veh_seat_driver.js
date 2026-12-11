// P2-1150 (refine row R-200): bodies in the seats of physics cars, game/ai/car_riders.gd through the debug hook car
// (game/debug/car_seat_probe.gd). The course scene, the player in the patrol car as Meera (query lead=meera,
// vehicle=patrol_car); the probe parks a dark car (car.tres, the chaser's car) 6 m to its left, the staging a mission
// does for an actor.
//  1. CarRiders.seat: Meera's look at the wheel of the patrol car and a crowd man beside her; two crowd men in the
//     dark car (driver and front). Shots at about 10 m through each windscreen (veh_seat_patrol_10m,
//     veh_seat_dark_10m, the eye 2.6 m up), through the side windows (veh_seat_patrol_side_10m,
//     veh_seat_dark_side_10m) and close over the bonnet (veh_seat_patrol_3m, veh_seat_dark_3m).
//  2. A drive with real inputs only (S.drive: throttle and steer): up to speed on the course straight, then a weave
//     and a left turn at about 50 km/h. The drawn-against-seat check (car('seats', {measure})) runs from 40 km/h to
//     the end: the largest offset of any seated body from its seat transform under 2 cm, over at least 30 s.
//     Shot veh_seat_drive (the chase view in the weave).
//  3. The cost per seated body, before the drive with all four in view (shot veh_seat_cost_view): draw calls
//     (car('seats', {calls}): an A/B of the frame with the bodies shown and hidden, the lead and the crowd apart) and
//     frame ms (D.perf with them shown and hidden), with the riders' script us a frame and a tick.
//  4. 0 console errors (the harness).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const problems = [];
const out = {};
const r2 = (v) => Math.round(v * 100) / 100;

await S.waitSim(1.5);
await D.timeOfDay({ hour: 15, pin: true });
D.hud(false);
const st = D.state();
S.log('start', { scene: st.scene, mode: st.player.mode, vehicle: st.player.vehicle, lead: st.player.lead, pos: st.player.pos });
if (st.player.mode !== 'vehicle' || st.player.vehicle !== 'patrol_car') problems.push(`the start is ${st.player.mode} in ${st.player.vehicle}, not the patrol car`);

const park = await D.car('seatcar', { tune: 'car', side: -6 });
S.log('dark car', park);
await S.waitSim(2.0);

const seatList = [
  { car: 'player', seat: 'driver', look: 'meera' },
  { car: 'player', seat: 'front', look: P.constable || 'mh_male_thin_o3m' },
  { car: 'parked', seat: 'driver', look: P.manA || 'mh_male_middle_o5m' },
  { car: 'parked', seat: 'front', look: P.manB || 'mh_male_thin_o8m' },
];
out.seated = [];
for (const s of seatList) {
  const r = await D.car('seat', s);
  out.seated.push({ ...s, kind: r && r.kind, clip: r && r.clip, ok: !!(r && r.ok) });
  if (!r || r.ok === false) problems.push(`seat ${JSON.stringify(s)}: ${r && r.error}`);
}
await S.waitSim(0.5);
let info = await D.car('seats');
S.log('seats', { count: info.count, riders: info.riders });
if (info.count !== 4) problems.push(`${info.count} bodies seated (want 4)`);

// shots: a camera at about 10 m ahead and to the driver's side of each car, looking at the driver's head
const p0 = D.state().player;
const carShot = async (name, c, h, fwd, right, up, target) => {
  const fx = Math.sin(h), fz = -Math.cos(h); // forward
  const rx = Math.cos(h), rz = Math.sin(h); // right
  const pos = [c[0] + fx * fwd + rx * right, up, c[2] + fz * fwd + rz * right];
  const tg = [c[0] + fx * target[2] + rx * target[0], target[1], c[2] + fz * target[2] + rz * target[0]];
  await D.setCamera({ pos, target: tg, fov: P.fov || 40 });
  await D.frames(4);
  await S.shot(name);
  return r2(Math.hypot(pos[0] - tg[0], pos[1] - tg[1], pos[2] - tg[2]));
};
const head = [0.38, 1.35, 0.05]; // the driver's head: right of the middle, over the seat (target: [right, y, ahead])
const darkAt = [park.pos[0], 0, park.pos[1]];
out.shots = {
  // about 10 m ahead and to the left, at a chase camera's height (lower, the raked windscreen is a mirror; from the
  // right it holds the afternoon sun)
  veh_seat_patrol_10m: await carShot('veh_seat_patrol_10m', p0.pos, p0.heading, 9.0, -3.6, 2.6, head),
  veh_seat_patrol_side_10m: await carShot('veh_seat_patrol_side_10m', p0.pos, p0.heading, 0.3, 9.8, 1.7, head),
  veh_seat_patrol_3m: await carShot('veh_seat_patrol_3m', p0.pos, p0.heading, 3.2, 0.3, 2.1, [0.1, 1.15, -0.2]),
  veh_seat_dark_10m: await carShot('veh_seat_dark_10m', darkAt, park.heading, 9.0, -3.6, 2.6, head),
  // the dark car's left side (the patrol car stands on its right)
  veh_seat_dark_side_10m: await carShot('veh_seat_dark_side_10m', darkAt, park.heading, 0.3, -9.8, 1.7, [-0.1, 1.3, 0.05]),
  veh_seat_dark_3m: await carShot('veh_seat_dark_3m', darkAt, park.heading, 3.2, 0.3, 2.1, [0.1, 1.15, -0.2]),
};
S.log('bones', (await D.car('seats')).riders.filter((r) => r.kind === 'lead'));

// 3. the cost per seated body, every body in view: a camera 14 m ahead of the two cars
const mid = [(p0.pos[0] + darkAt[0]) / 2, 0, (p0.pos[2] + darkAt[2]) / 2];
await carShot('veh_seat_cost_view', mid, p0.heading, 14, 0, 2.0, [0, 1.0, 0]);
const calls = await D.car('seats', { calls: true });
await D.car('seats', { show: false });
await S.waitSim(0.3);
const pfOff = await D.perf(P.perfMs || 2000);
await D.car('seats', { show: true });
await S.waitSim(0.3);
const pfOn = await D.perf(P.perfMs || 2000);
const after = await D.car('seats');
const p50 = (x) => (x && typeof x === 'object' ? x.p50 : x);
out.cost = {
  bodies: after.count, drawCalls: calls.calls, frameMsShown: pfOn && pfOn.frameMs, frameMsHidden: pfOff && pfOff.frameMs,
  cpuMsShown: pfOn && pfOn.cpuMs, cpuMsHidden: pfOff && pfOff.cpuMs,
  msPerBodyP50: pfOn && pfOff ? r2((p50(pfOn.frameMs) - p50(pfOff.frameMs)) / Math.max(1, after.count)) : null,
  cpuMsPerBodyP50: pfOn && pfOff ? r2((p50(pfOn.cpuMs) - p50(pfOff.cpuMs)) / Math.max(1, after.count)) : null,
  scriptUsFrame: after.frameUs, scriptUsTick: after.tickUs,
  crowdDraws: Object.fromEntries(Object.entries(after.crowds || {}).map(([k, v]) => [k, v.draws])),
};
S.log('cost', out.cost);
await D.setCamera(null);
await D.frames(3);

// 2. the drive: north on the straight, a weave (amplitude 7 m, 160 m a wave), a left turn of 40 m radius, west
const pts = [];
const x0 = p0.pos[0], z0 = p0.pos[2], y0 = p0.pos[1];
for (let s = 0; s <= 60; s += 10) pts.push([x0, y0, z0 - s]);
for (let s = 10; s <= 480; s += 8) pts.push([x0 + 7 * Math.sin((2 * Math.PI * s) / 160), y0, z0 - 60 - s]);
const cz = z0 - 540, cx = x0 - 40;
for (let a = 0; a <= 90; a += 6) pts.push([cx + 40 * Math.cos((a * Math.PI) / 180), y0, cz - 40 * Math.sin((a * Math.PI) / 180)]);
for (let s = 10; s <= 90; s += 10) pts.push([cx - s, y0, cz - 40]);
const kmh = P.kmh || 50;
let measuring = false;
let mStart = null;
const speeds = [];
let shotDone = false;
let drive = null;
try {
  drive = await S.drive(pts, {
    kmh, minKmh: 20, maxOffM: 8, stuckS: 8, label: 'seat drive',
    // a little over the cap in the weave, so its bends hold about 50 km/h
    speedAt: (s) => (s > 60 && s < 540 ? (kmh * 1.25) / 3.6 : kmh / 3.6),
    onFrame: async (f) => {
      const k = f.speed * 3.6;
      if (!measuring && k >= 40) {
        measuring = true;
        mStart = f.t;
        await D.car('seats', { measure: true });
      }
      // the speed while it drives (not the brake to the stop at the end)
      if (measuring && f.left > 45) speeds.push(k);
      if (!shotDone && f.s > 250) {
        shotDone = true;
        await S.shot('veh_seat_drive');
      }
    },
  });
} catch (e) {
  problems.push(`the drive failed: ${String(e && e.message ? e.message : e)}`);
}
info = await D.car('seats', { measure: false });
const mS = drive && mStart != null ? drive.simS - mStart : 0;
const avg = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
out.drive = {
  routeM: drive ? Math.round(drive.length) : null, drivenM: drive ? Math.round(drive.s) : null, maxOffRouteM: drive ? r2(drive.maxOffM) : null,
  measuredS: r2(mS), meanKmh: r2(avg), minKmh: speeds.length ? r2(Math.min(...speeds)) : null, maxKmh: speeds.length ? r2(Math.max(...speeds)) : null,
  frames: info.measure.frames, maxOffsetM: info.measure.maxOffsetM, maxOffsetAt: info.measure.at, leadHipsSwayM: info.measure.leadHipsSwayM,
};
S.log('drive', out.drive);
if (!(mS >= 30)) problems.push(`the measured drive was ${r2(mS)} s (want 30 s or more)`);
if (!(avg >= 42 && avg <= 58)) problems.push(`the mean speed was ${r2(avg)} km/h (want about 50)`);
if (!(info.measure.maxOffsetM < 0.02)) problems.push(`a seated body moved ${info.measure.maxOffsetM} m off its seat (${info.measure.at}; want under 0.02)`);
if (info.count !== 4) problems.push(`${info.count} bodies seated after the drive (want 4)`);
await S.waitSim(1.0);
await S.shot('veh_seat_after_drive');

return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
