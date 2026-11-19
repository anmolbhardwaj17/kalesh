// P2-289: the owner's Play start, input only. Query: spawn pin chandni_bollards_nsm and --lead=meera (the args
// playcopy.mjs PLAY_START passes on the Play button), the clock pinned at 15:00. Checks the start: the pin, Meera as the
// player, seated in a car (state().player.lead, vehicle). Shot play_start_car from the chase camera at the pin. Then a
// short drive along the route chandni_bollards (real inputs), a stop, F to get out: Meera on foot on her own model
// (foot('info')). Shot play_start_out from the on-foot play camera. Then the 2 m close shots of the three leads beside
// the car at 15:00 and 22:00 (staging for the eye: foot('dress') and timeOfDay, sim held), lead_<id>_2m_<day|night>,
// laid out beside the portraits by `node harness/bin/leadsheet.mjs --play` (harness/reports/leads/play_start.png).
const S = window.__sim;
const D = S.D;
const data = window.__scriptData || {};
const r = data.routes && data.routes.chandni_bollards;
if (!r) return S.failed('needs city_routes.json with routes.chandni_bollards (node tools/fixtures/gen_city_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 10, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = {};
const st = D.state();
out.start = { pin: st.world.spawn.pin, lead: st.player.lead, mode: st.player.mode, vehicle: st.player.vehicle, model: st.player.model };
if (st.world.spawn.pin !== 'chandni_bollards_nsm') problems.push(`started at ${st.world.spawn.pin}, not chandni_bollards_nsm`);
if (st.player.lead !== 'meera') problems.push(`the player is ${st.player.lead}, not meera`);
if (st.player.mode !== 'vehicle' || st.player.vehicle !== 'car') problems.push(`the start is ${st.player.mode} in ${st.player.vehicle}, not driving a car`);
await S.shot('play_start_car');

// a short drive down Netaji Subhash Marg, then a stop
let drive = null;
try {
  drive = await S.drive(r.points.slice(0, 3), { kmh: 20, minKmh: 8, stuckS: 6, label: 'down Netaji Subhash Marg' });
} catch (e) {
  problems.push(`the drive failed: ${String(e && e.message ? e.message : e)}`);
}
D.input('throttle', 0);
D.input('steer', 0);
D.input('brake', 1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 8, label: 'stopped' });
D.input('brake', 0);
const moved = Math.hypot(D.state().player.pos[0] - st.player.pos[0], D.state().player.pos[2] - st.player.pos[2]);
out.drive = { m: Math.round(moved * 10) / 10, res: drive && { s: drive.s } };
if (moved < 20) problems.push(`the car moved only ${moved.toFixed(1)} m`);

// out of the car with F
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the car' });
D.input('enter_exit', 0);
await S.waitSim(1.0);
D.input('walk', true);
D.input('move_y', 1);
await S.waitSim(1.2);
D.input('move_y', 0);
D.input('walk', false);
await S.waitSim(1.0);
const fi = await D.foot('info');
out.out = { lead: D.state().player.lead, look: fi.anim.look, model: fi.anim.model, state: fi.anim.state, overlap: fi.overlap };
if (D.state().player.lead !== 'meera' || fi.anim.look !== 'meera') problems.push(`on foot the player is ${fi.anim.look}, not meera`);
if (fi.anim.model !== 'lead') problems.push(`Meera is drawn on the ${fi.anim.model}, not her model`);
await S.shot('play_start_out');

// 2 m close shots of the three leads, day and night (staging for the eye)
out.close = {};
for (const id of ['meera', 'bittu', 'danny']) {
  await D.foot('dress', { look: id });
  await S.waitSim(0.8);
  for (const [when, hour] of [['day', 15], ['night', 22]]) {
    await D.timeOfDay({ hour, pin: true });
    await S.waitSim(0.3);
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: 'hold' });
    const i = await D.foot('info');
    const p = i.pos;
    const h = i.heading;
    const f = [Math.sin(h), -Math.cos(h)];
    D.setCamera({ pos: [p[0] + f[0] * 2.0, p[1] + 1.5, p[2] + f[1] * 2.0], target: [p[0], p[1] + 1.0, p[2]] });
    await S.frames(4);
    await S.shot(`lead_${id}_2m_${when}`);
    out.close[`${id}_${when}`] = { model: i.anim.model, look: i.anim.look, scale: i.anim.scale };
    if (i.anim.model !== 'lead' || i.anim.look !== id) problems.push(`${id} ${when}: drawn as ${i.anim.look} on the ${i.anim.model}`);
    D.setCamera(null);
    await S.frames(1);
    await D.hold({ release: true });
    await S.until(() => !D.hold().paused, { sim: 2, label: 'release' });
  }
}
await D.foot('dress', { look: 'meera' });
await D.timeOfDay({ hour: 15, pin: true });
S.log('play_start', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
