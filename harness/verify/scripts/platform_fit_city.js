// P2-324: --vehicle=suv_mule starts the city in the first platform car, input only. Query: spawn pin chandni_bollards_nsm,
// vehicle suv_mule. Checks the player drives suv_mule (state().player.vehicle) and it stands on 4 wheels at rest
// (car('fit') reads only, no staging). Shot platform_fit_city: the chase view at the pin (a box body on four wheels).
// Then a short drive along the route chandni_bollards with real inputs (S.drive presses throttle and steer), a stop with
// the brake, shot platform_fit_city_drive; then, staging for the eye only (sim held, camera placed), the car from 3 m off
// its left side, platform_fit_city_side.
const S = window.__sim;
const D = S.D;
const data = window.__scriptData || {};
const route = data.routes && data.routes.chandni_bollards;
if (!route) return S.failed('needs city_routes.json with routes.chandni_bollards (node tools/fixtures/gen_city_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 10, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const st = D.state();
if (st.player.mode !== 'vehicle' || st.player.vehicle !== 'suv_mule') problems.push(`the start is ${st.player.mode} in ${st.player.vehicle}, not suv_mule`);
const f = await D.car('fit', { settleS: 3 });
S.log('suv_mule at the pin', { pin: st.world.spawn.pin, wheelsTouching: f.wheelsTouching, sillClearanceM: f.sillClearanceM, pitchDeg: f.pitchDeg, rollDeg: f.rollDeg, massKg: f.massKg });
if (f.wheelsTouching !== 4) problems.push(`${f.wheelsTouching} wheels touch at the pin (want 4)`);
await S.shot('platform_fit_city');
const p0 = D.state().player.pos;
let drive = null;
try {
  drive = await S.drive(route.points.slice(0, 3), { kmh: 20, minKmh: 8, stuckS: 6, label: 'suv_mule down Netaji Subhash Marg' });
} catch (e) {
  problems.push(`the drive failed: ${String(e && e.message ? e.message : e)}`);
}
D.input('throttle', 0);
D.input('steer', 0);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 8, label: 'stopped' });
D.input('brake', 0);
const pl = D.state().player;
const moved = Math.hypot(pl.pos[0] - p0[0], pl.pos[2] - p0[2]);
S.log('suv_mule drive', { movedM: Math.round(moved * 10) / 10, s: drive && drive.s });
if (moved < 20) problems.push(`the car moved only ${moved.toFixed(1)} m`);
await S.waitSim(0.5);
await S.shot('platform_fit_city_drive');
// the eye's close view: 3 m off the left side, 1.4 m up (staging the camera only, the sim held)
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold for the side shot' });
const h = pl.heading;
const fx = Math.sin(h);
const fz = -Math.cos(h);
const lx = -fz;
const lz = fx;
await D.setCamera({ pos: [pl.pos[0] - lx * 3.2 + fx * 1.0, pl.pos[1] + 1.4, pl.pos[2] - lz * 3.2 + fz * 1.0], target: [pl.pos[0], pl.pos[1] + 0.7, pl.pos[2]] });
await D.frames(3);
await S.shot('platform_fit_city_side');
await D.setCamera(null);
await D.hold({ release: true });
return problems.length ? S.failed(problems.join('; '), { f }) : S.ok({ vehicle: st.player.vehicle, wheelsTouching: f.wheelsTouching, movedM: Math.round(moved * 10) / 10 });
