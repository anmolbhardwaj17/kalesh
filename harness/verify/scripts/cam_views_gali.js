// P2-543: every vehicle camera view in a tight gali. The course gali (course_scene.gd: a lane 3 m wide between 2.5 m
// walls, x 300 to 303, from z -80 north to the corner wall at z -133). For each view of the C cycle (near, far, bonnet,
// cockpit; picked with real C key events, fly('key')) the car is staged at the lane's south end facing north, creeps
// up the lane to 1.5 m short of the end wall with real inputs (throttle, steer to the lane's centre line), stops, then
// reverses 8 m looking back (V held) for the last 3 s. vehicle('camrec') records every drawn frame: the camera is
// never inside geometry (a 0.1 m sphere against the world) and no wall stands between the car and the camera. The
// chase views also stay 0.5 m or more over the vehicle origin. Shots gali_<tag>_<view> at the end wall.
// params: {id, tag}. Lockstep.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const id = P.id || 'suv_bichhoo';
const tag = P.tag || id;
const CX = 301.5;
const problems = [];
const need = (ok, text) => { if (!ok) problems.push(text); };
const view = async () => { const i = await D.vehicle('info'); return i.camera ? i.camera.view : null; };
const st = () => D.state().player;

await D.load('course');
await S.frames(3);
await D.vehicle('use', { id });
const rows = [];
for (const want of ['close', 'wide', 'bonnet', 'cockpit']) {
  for (let k = 0; k < 4 && (await view()) !== want; k++) {
    await D.fly('key', { key: 'C' });
    await S.waitSim(0.1);
  }
  need((await view()) === want, `could not reach the ${want} view with C (at ${await view()})`);
  await D.teleport([CX, 0, -76, 0]);
  await S.waitSim(0.8);
  const keep = (rev) => {
    const p = st();
    const s = Math.max(-1, Math.min(1, -0.25 * (p.pos[0] - CX) - 2.5 * p.heading));
    D.input('steer', rev ? -s : s);
  };
  await D.vehicle('camrec', { on: true });
  const t0 = D.clock().t;
  // creep north at about 12 km/h
  await S.until(() => {
    keep(false);
    D.input('throttle', st().speed * 3.6 < 12 ? 0.6 : 0);
    return st().pos[2] < -129;
  }, { sim: 30, label: `${want}: up the gali` });
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.until(() => Math.abs(st().speed) < 0.2, { sim: 6, label: `${want}: stopped at the end wall` });
  D.input('brake', 0);
  await S.waitSim(0.3);
  await S.shot(`gali_${tag}_${want}`);
  const end = st().pos[2];
  // reverse, looking back for the last part
  await D.fly('key', { key: 'V', down: true });
  await S.until(() => {
    keep(true);
    D.input('throttle', st().speed * 3.6 > -8 ? -0.6 : 0);
    return st().pos[2] > end + 8;
  }, { sim: 15, label: `${want}: reverse 8 m` });
  // the brake pedal reverses: a reversing car stops on the throttle
  await S.until(() => {
    keep(true);
    D.input('throttle', st().speed < -0.2 ? 0.5 : 0);
    return Math.abs(st().speed) < 0.2;
  }, { sim: 6, label: `${want}: stopped after the reverse` });
  D.input('throttle', 0);
  D.input('steer', 0);
  await D.fly('key', { key: 'V', down: false });
  const r = await D.vehicle('camrec', { on: false });
  const row = { view: want, frames: r.frames, insideFrames: r.insideFrames, blockedFrames: r.blockedFrames, minAboveM: +r.minAboveM.toFixed(2), simS: +(D.clock().t - t0).toFixed(1), endZ: +end.toFixed(2), worst: r.worst.slice(0, 2) };
  rows.push(row);
  need(r.frames > 200, `${want}: only ${r.frames} frames recorded`);
  need(r.insideFrames === 0, `${want}: the camera was inside geometry on ${r.insideFrames} frames ${JSON.stringify(r.worst.slice(0, 2))}`);
  need(r.blockedFrames === 0, `${want}: a wall stood between the car and the camera on ${r.blockedFrames} frames ${JSON.stringify(r.worst.slice(0, 2))}`);
  if (want === 'close' || want === 'wide') need(r.minAboveM >= 0.5, `${want}: the camera came ${r.minAboveM.toFixed(2)} m over the car (want 0.5 or more)`);
  need(end < -128.5, `${want}: the car stopped at z ${end.toFixed(2)}, short of the end wall`);
}
S.log('gali views', rows);
need((await D.vehicle('info')).tune.id === id, `the player vehicle is not the ${id}`);
return problems.length ? S.failed(problems.join('; '), rows) : S.ok({ rows });
