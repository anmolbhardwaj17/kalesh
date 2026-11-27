// P2-372: the M04 getaway line, inputs only. Start: spawn pin pd02_dariba_scooter (--spawn), on the scooter, in the
// lane at the east wall of Gurdwara Sis Ganj Sahib (the lane into PD-05). The scooter rides the line of
// harness/data/fixtures/route_m04_main_road.json (S.drive presses the InputMap actions, as a player's keys do): north
// out of the lane mouth, right onto the south walking piece of Chandni Chowk, east along its median-side lane through
// the PD-02 dressing (beds, bollards, lamps, kiosks, the gurudwara's forecourt), the Chowk east of x 0.513 and the golden
// Chowk to the Red Fort end. Every drawn frame the player's shape is checked against the world layer
// (traffic('solid', {world: true}): side contacts with walls, kerbs and street props, not the ground under it).
// Pass: the ride ends at the Red Fort end (never stuck, never over 3 m off the line), no contact lasts longer than 1 s
// of sim, the scooter at rest and upright. Shots route_m04_mouth (the turn out of the lane), route_m04_gurudwara
// (the ride past the forecourt) and route_m04_end (the Red Fort end), at the chase camera.
const S = window.__sim;
const D = S.D;
const r = window.__scriptData || {};
if (!Array.isArray(r.points) || r.points.length < 2) return S.failed('needs harness/data/fixtures/route_m04_main_road.json (node tools/fixtures/gen_m04_route.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 10, label: 'the city ring is attached' });
if (D.state().world.spawn.pin !== 'pd02_dariba_scooter') return S.failed(`started at ${D.state().world.spawn.pin}, not pd02_dariba_scooter`);
await S.waitSim(1);
const END = r.points[r.points.length - 1];
const LIMIT_S = 1.0;
let run = 0;
let inRun = false;
let runFrom = 0;
let longest = { s: 0, at: null, what: [] };
let touches = 0;
let frames = 0;
let lastSim = null;
const shots = { mouth: false, gurudwara: false, end: false };
const res = await S.drive(r.points, {
  kmh: 18, minKmh: 7, lookM: 4, maxOffM: 3, stuckS: 6, label: 'the M04 getaway along the Chowk',
  onFrame: async (f) => {
    frames++;
    const sol = await D.traffic('solid', { r: 2, world: true });
    if (!sol || !sol.world) throw new Error(`traffic('solid', {world: true}) gave no world contacts: ${JSON.stringify(sol).slice(0, 160)}`);
    const w = sol.world;
    const now = f.t;
    if (w.contacts > 0) {
      touches++;
      if (!inRun) { inRun = true; runFrom = lastSim === null ? now : lastSim; }
      run = now - runFrom;
      if (run > longest.s) longest = { s: Math.round(run * 100) / 100, at: [Math.round(f.pos[0] * 10) / 10, Math.round(f.pos[2] * 10) / 10], what: w.what };
    } else { run = 0; inRun = false; }
    lastSim = now;
    if (!shots.mouth && f.pos[0] > 962) { shots.mouth = true; await S.shot('route_m04_mouth'); }
    if (!shots.gurudwara && f.pos[0] > 1040) { shots.gurudwara = true; await S.shot('route_m04_gurudwara'); }
    if (!shots.end && f.left < 25) { shots.end = true; await S.shot('route_m04_end'); }
  },
});
await S.waitSim(1);
const p = D.state().player;
const info = await D.vehicle('info');
const left = Math.hypot(END[0] - p.pos[0], END[2] - p.pos[2]);
const tuneId = info.tune && typeof info.tune === 'object' ? info.tune.id : info.tune;
S.log('end', { ride: { s: res.s, length: res.length, maxOffM: res.maxOffM, simS: res.simS }, frames, touchFrames: touches, longestTouch: longest, pos: p.pos, tune: tuneId, kmh: info.kmh });
const problems = [];
if (left > 5) problems.push(`the scooter stopped ${left.toFixed(1)} m from the Red Fort end`);
if (longest.s > LIMIT_S) problems.push(`it touched ${longest.what.join(', ') || 'the world'} for ${longest.s} s at ${longest.at}`);
if (tuneId !== 'scooter') problems.push(`the player rides ${tuneId}, not the scooter`);
if (Math.abs(p.speed) > 0.3) problems.push(`the scooter still moves (${p.speed.toFixed(2)} m/s)`);
if (!p.grounded) problems.push('the scooter is not on its wheels at the end');
if (problems.length) return S.failed(problems.join('; '));
return S.ok({ rodeM: Math.round(res.length), maxOffM: res.maxOffM, simS: res.simS, touchFrames: touches, longestTouchS: longest.s });
