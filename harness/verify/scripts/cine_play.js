// P2-487: the cine core in normal play. Booted at the Red Fort crossing (spawn pd01_auto_stand, the player in the auto
// on the golden corridor), the hook cine_play plays the shot file game/data/cine/pd01_stand_pan.json (4 s, from the
// fixed view pd01_stand) through game/cine/cine_camera.gd with no reel staging, then hands back to the chase camera.
// Real inputs only: no position or flag writes; after the hand-back the throttle drives the auto and the chase camera
// follows. Checks: the shot plays for its length on the sim clock (the camera leaves the chase pose and comes back), the
// event cine:end arrives, the drawn camera moves under 0.05 m on the hand-back frame, after the cut in the camera
// never moves faster than 20 m/s of sim between two frames, and the auto moves under the throttle afterwards. Shots cine_pre, cine_mid, cine_late, cine_after,
// cine_drive.
const S = window.__sim;
const D = S.D;
const FILE = 'res://data/cine/pd01_stand_pan.json';
const MAX_MPS = 20;
const problems = [];
const st = () => D.state();
const v3 = (a) => a.map((x) => Math.round(x * 1000) / 1000);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

await S.until(() => st().world && st().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.until(() => st().world.queue.attach === 0 && st().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
await S.waitSim(1);
const p0 = st().player.pos;
const cam0 = st().camera.pos;
const out = { player: v3(p0), mode: st().player.mode, chaseCam: v3(cam0) };
await S.shot('cine_pre');

// a bad shot is refused with its field named
try {
  await D.cine_play({ shot: { keys: [{ t: 0, pos: [0, 1] }] } });
  problems.push('a shot with a two number pos was accepted');
} catch (e) { out.badShot = String(e.message || e).slice(0, 160); }

const t0 = D.clock().t;
const r = await D.cine_play({ file: FILE });
out.started = r;
const track = [];
let end = null;
const shotsAt = { 1.0: 'cine_mid', 3.2: 'cine_late' };
for (let n = 0; n < 600 && !end; n++) {
  await S.frames(1);
  const t = D.clock().t - t0;
  track.push({ t, pos: st().camera.pos });
  end = D.events().find((e) => e.type === 'cine:end');
  for (const k of Object.keys(shotsAt)) if (t >= Number(k)) { await S.shot(shotsAt[k]); delete shotsAt[k]; }
}
if (!end) return S.failed('no cine:end event after 600 frames', out);
for (let n = 0; n < 3; n++) { await S.frames(1); track.push({ t: D.clock().t - t0, pos: st().camera.pos }); }
const res = end.data;
out.end = res;
out.shotS = Math.round((track.find((x) => dist(x.pos, res.lastPos) < 1e-3)?.t ?? -1) * 1000) / 1000;
// the hand-back frame: the first drawn frame after the one that showed the last cine pose
const iLast = track.findIndex((x) => dist(x.pos, res.lastPos) < 1e-3);
if (iLast < 0 || iLast + 1 >= track.length) problems.push('the last cine pose was never drawn');
else out.handbackFrameM = Math.round(dist(track[iLast].pos, track[iLast + 1].pos) * 10000) / 10000;
// the shot cuts in (its first pose is the view pd01_stand); after the cut no frame may move faster than MAX_MPS of sim
const iIn = track.findIndex((x) => dist(x.pos, cam0) > 0.5);
out.cutInM = iIn >= 0 ? Math.round(dist(track[iIn].pos, cam0) * 100) / 100 : 0;
let maxSpeed = 0;
for (let i = Math.max(iIn + 1, 1); i <= iLast; i++) {
  const dt = Math.max(track[i].t - track[i - 1].t, 1 / 60);
  maxSpeed = Math.max(maxSpeed, dist(track[i - 1].pos, track[i].pos) / dt);
}
out.maxSpeedMps = Math.round(maxSpeed * 100) / 100;
out.farFromChaseM = Math.round(Math.max(...track.map((x) => dist(x.pos, cam0))) * 100) / 100;
out.frames = track.length;
await S.shot('cine_after');
if (!(out.handbackFrameM < 0.05)) problems.push(`the hand-back moved the drawn camera ${out.handbackFrameM} m (want under 0.05)`);
if (!(res.handbackJumpM < 0.05)) problems.push(`cine:end handbackJumpM ${res.handbackJumpM} (want under 0.05)`);
if (maxSpeed > MAX_MPS) problems.push(`the camera moved at ${maxSpeed.toFixed(1)} m/s between two frames of the shot (want under ${MAX_MPS})`);
if (out.farFromChaseM < 3) problems.push(`the shot never left the chase camera (${out.farFromChaseM} m)`);
if (Math.abs(res.lengthS - 4) > 1e-6 || res.ticks < 235 || res.ticks > 245) problems.push(`the shot ran ${res.ticks} ticks for ${res.lengthS} s`);

// control is back: real throttle drives the auto and the chase camera follows
await S.press('throttle', 1, 2.0);
const p1 = st().player.pos;
out.droveM = Math.round(dist(p0, p1) * 10) / 10;
out.camToPlayerM = Math.round(dist(st().camera.pos, p1) * 10) / 10;
await S.shot('cine_drive');
if (out.droveM < 2) problems.push(`the auto moved ${out.droveM} m under 2 s of throttle after the hand-back`);
if (out.camToPlayerM > 15) problems.push(`the camera is ${out.camToPlayerM} m from the player after the drive`);
S.log(JSON.stringify(out));
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
