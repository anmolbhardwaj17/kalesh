// P2-543: the vehicle camera views on Netaji Subhash Marg by day (query spawn=chandni_bollards_nsm&vehicle=<id>&time=15).
// Input only, real keys: fly('key', {key: 'C'}) sends the C key event (the same path as the keyboard). Checks:
// - the start view is the tune's (far chase, "wide"); four C presses go bonnet, cockpit, near ("close"), far, and each
//   view is shot at rest (cam_<tag>_<view>);
// - the lowered chase (STYLE_BIBLE "Vehicle camera"): the camera height over the vehicle origin and the pitch of each
//   chase view are logged (state().camera), the pitch 3 to 6.5 degrees down;
// - a short drive down the road in the near chase with vehicle('camrec'): never inside geometry, no wall between;
// - the choice survives getting out and back in: pick the cockpit, F out, C on foot (a crouch, never a camera change),
//   F in: still the cockpit; another kind (the auto) starts in its own view, and the first kind comes back in the
//   cockpit;
// - close shots of the car at 2.5 m from the front, the side and the rear (sim held, camera staged for the eye only):
//   cam_<tag>_close_front, _close_side, _close_rear.
// params: {id, tag}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const id = P.id || 'suv_bichhoo';
const tag = P.tag || id;
const data = window.__scriptData || {};
const route = data.routes && data.routes.chandni_bollards;
if (!route) return S.failed('needs city_routes.json with routes.chandni_bollards (node tools/fixtures/gen_city_routes.mjs)');
const problems = [];
const need = (ok, text) => { if (!ok) problems.push(text); };
const view = async () => { const i = await D.vehicle('info'); return i.camera ? i.camera.view : null; };
const pressC = async () => { await D.fly('key', { key: 'C' }); await S.waitSim(0.2); return view(); };
const deg = (r) => (r * 180) / Math.PI;

await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
await S.waitSim(1.5);
const st = D.state();
need(st.player.mode === 'vehicle' && st.player.vehicle === id, `the start is ${st.player.mode} in ${st.player.vehicle}, not ${id}`);
need((await view()) === 'wide', `the start view is ${await view()}, not the far chase`);

// the lowered chase: height over the vehicle origin and pitch of each chase view
const pose = (name) => {
  const s = D.state();
  const c = s.camera;
  const p = s.player.pos;
  const back = Math.hypot(c.pos[0] - p[0], c.pos[2] - p[2]);
  return { view: name, upM: +(c.pos[1] - p[1]).toFixed(2), backM: +back.toFixed(2), pitchDeg: +deg(Math.asin(c.dir[1])).toFixed(2), fov: +c.fov.toFixed(1) };
};
const poses = [pose('wide')];
await S.shot(`cam_${tag}_wide`);
const order = [];
for (const want of ['bonnet', 'cockpit', 'close', 'wide']) {
  const v = await pressC();
  order.push(v);
  await S.waitSim(want === 'close' || want === 'wide' ? 1.0 : 0.3);
  if (want === 'close') poses.push(pose('close'));
  if (want !== 'wide') await S.shot(`cam_${tag}_${want}`);
}
S.log('C cycle from the far chase', order, 'chase poses', poses);
need(order.join(',') === 'bonnet,cockpit,close,wide', `C cycled ${order.join(',')} (want bonnet,cockpit,close,wide)`);
for (const p of poses) need(p.pitchDeg <= -3 && p.pitchDeg >= -6.5, `the ${p.view} chase looks ${p.pitchDeg} degrees down (want 3 to 6.5)`);

// a short drive in the near chase, every frame recorded
await pressC(); // wide -> bonnet
await pressC(); // -> cockpit
await pressC(); // -> close
need((await view()) === 'close', 'not in the near chase for the drive');
await D.vehicle('camrec', { on: true });
let drive = null;
try {
  drive = await S.drive(route.points.slice(0, 3), { kmh: 25, minKmh: 8, stuckS: 6, label: `${id} down Netaji Subhash Marg` });
} catch (e) {
  problems.push(`the drive failed: ${String(e && e.message ? e.message : e)}`);
}
await S.shot(`cam_${tag}_close_drive`);
D.input('throttle', 0);
D.input('steer', 0);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 8, label: 'stopped' });
D.input('brake', 0);
const rec = await D.vehicle('camrec', { on: false });
S.log('near chase drive', { frames: rec.frames, minAboveM: rec.minAboveM, insideFrames: rec.insideFrames, blockedFrames: rec.blockedFrames, s: drive && drive.s });
need(rec.frames > 100, `only ${rec.frames} frames recorded on the drive`);
need(rec.insideFrames === 0, `the camera was inside geometry on ${rec.insideFrames} frames`);
need(rec.blockedFrames === 0, `a wall stood between the car and the camera on ${rec.blockedFrames} frames`);

// close shots at 2.5 m (front, side, rear), sim held, camera staged for the eye only of the driven car standing after the drive
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold for the close shots' });
const pl = D.state().player;
const fx = Math.sin(pl.heading);
const fz = -Math.cos(pl.heading);
const rx = -fz;
const rz = fx;
const y = pl.pos[1];
const at = (f, r, up) => [pl.pos[0] + fx * f + rx * r, y + up, pl.pos[2] + fz * f + rz * r];
for (const [name, eye, look] of [
  ['front', at(3.6, 1.4, 0.7), at(0.9, 0, 0.1)],
  ['side', at(0.3, -2.6, 0.6), at(0.0, 0, 0.1)],
  ['rear', at(-3.6, -1.2, 0.8), at(-1.2, 0, 0.1)],
]) {
  await D.setCamera({ pos: eye, target: look });
  await D.frames(3);
  await S.shot(`cam_${tag}_close_${name}`);
}
await D.setCamera(null);
await D.hold({ release: true });
// the choice survives getting out and back in
await pressC(); // close -> wide
await pressC(); // -> bonnet
await pressC(); // -> cockpit
need((await view()) === 'cockpit', `not in the cockpit before getting out (${await view()})`);
await D.fly('key', { key: 'F' });
await S.until(() => D.state().player.mode === 'foot', { sim: 8, label: 'out on foot' });
await D.fly('key', { key: 'C' });
await S.waitSim(0.6);
await D.fly('key', { key: 'C' });
await S.waitSim(0.6);
await D.fly('key', { key: 'F' });
await S.until(() => D.state().player.mode === 'vehicle', { sim: 10, label: 'back in the car' });
await S.waitSim(0.5);
const back = await view();
S.log('after out and in', back);
need(back === 'cockpit', `back in the car the view is ${back}, not the cockpit it was left in`);
await S.shot(`cam_${tag}_cockpit_again`);

// per kind: the auto starts in its own view, the first kind comes back in the cockpit
await D.vehicle('use', { id: 'auto' });
await S.waitSim(0.5);
const autoView = await view();
await D.vehicle('use', { id });
await S.waitSim(0.5);
const again = await view();
S.log('kinds', { auto: autoView, [id]: again });
need(autoView === 'close', `the auto starts in ${autoView}, not its own near chase`);
const fit = await D.car('fit', { settleS: 2 });
S.log('after the swap back', { wheelsTouching: fit.wheelsTouching, sillClearanceM: fit.sillClearanceM });
need(again === 'cockpit', `back in the ${id} the view is ${again}, not the cockpit kept for its kind`);

return problems.length ? S.failed(problems.join('; '), { poses, order }) : S.ok({ poses, order, drive: { frames: rec.frames, minAboveM: rec.minAboveM } });
