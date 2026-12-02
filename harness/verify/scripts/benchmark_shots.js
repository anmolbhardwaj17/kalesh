// P2-084 benchmark board shots: every job of harness/data/benchmark_jobs.json (window.__scriptData, written by
// node harness/bin/benchmark.mjs shoot) at its hour (the day clock pinned, the look relights live), the HUD off, the
// player waiting behind the camera. A job is {key, hour, pos, target, fov, ground, eyeH, fromY, player, pair, lead, settle}:
// ground poses stand the eye `eyeH` over the drawn ground (stream probe, from `fromY` down when set) and their target height is over that ground;
// a pair job takes a second shot with the camera 1 cm to the side (the flicker check: z-fighting patches flip); ride
// jobs (the player in a chosen vehicle put at a spot, the camera round it or the game's chase camera) run after them,
// lead jobs (on foot, dressed as a lead, staged, an upper body layer, the camera round them) last. Shots: <key>.png and
// <key>__b.png. Works on old builds too (only hooks from before 2026-11-14: teleport with heading, setCamera,
// timeOfDay, hud, stream probe, vehicle use, foot dress/stage/layer/info, hold). Read on the board sheets; fails only
// when the city is not ready.
// Life (P2-429, params.life {wakeS, fillS, settleS, placeM}; scenarios benchmark_shots_life and walk_shots_life, the
// game started with traffic=on and people=on): after the camera is put at a new place (placeM away from the last) the
// script waits up to wakeS for the traffic zone and the people zone there to wake, lets every zone that woke fill for
// fillS once per hour, waits settleS more per shot, and counts what is in view just before the shot: moving vehicles
// (traffic('view'), reach 120 m) and people (people('view'), reach 80 m). A LIFE line per shot and summary.life. On
// an old build without those hooks the counts are null and nothing waits.
const S = window.__sim;
const D = S.D;
const J = window.__scriptData || {};
const LIFE = (window.__scriptParams || {}).life || null;
const life = {};
let lifePlace = null;
const lifeFilled = new Set();
async function safe(fn) {
  try {
    const v = await fn();
    return v && !v.error ? v : null;
  } catch (e) { return null; }
}
async function lifeNow() {
  const st = await safe(() => D.traffic('stats'));
  const pi = await safe(() => D.people('info'));
  return { traffic: st && st.zone ? st.zone.id : null, people: pi && pi.ready && pi.state === 'awake' ? (pi.zone || 'people') : null, hooks: !!(st || pi) };
}
async function wakeLife(pos) {
  let s = await lifeNow();
  if (!s.hooks) return;
  const moved = !lifePlace || Math.hypot(pos[0] - lifePlace[0], pos[2] - lifePlace[2]) > (LIFE.placeM || 150);
  if (moved) {
    lifePlace = pos;
    const t0 = D.clock().t;
    while (!(s.traffic && s.people) && D.clock().t - t0 < (LIFE.wakeS || 20)) {
      await S.waitSim(0.5);
      s = await lifeNow();
    }
  }
  const fresh = [s.traffic && `traffic ${s.traffic}`, s.people && `people ${s.people}`].filter((k) => k && !lifeFilled.has(k));
  if (fresh.length) {
    for (const k of fresh) lifeFilled.add(k);
    S.log(`LIFE woke ${fresh.join(', ')} at hour ${hour}: filling ${LIFE.fillS || 25} s`);
    await S.waitSim(LIFE.fillS || 25);
  }
}
async function lifeCount(key) {
  const tv = await safe(() => D.traffic('view', { reach: 120 }));
  const pv = await safe(() => D.people('view', { reach: 80 }));
  const x = { vehicles: tv ? (tv.inView ?? null) : null, rolling: tv ? (tv.rolling ?? null) : null, people: pv ? (pv.count ?? null) : null, walking: pv ? (pv.walking ?? null) : null };
  life[key] = x;
  S.log(`LIFE ${key}: ${x.vehicles} moving vehicles (${x.rolling} rolling), ${x.people} people (${x.walking} walking)`);
}
const only = Array.isArray(J.only) && J.only.length ? J.only : null;
const jobs = (J.jobs || []).filter((j) => !only || only.includes(j.key));
if (!jobs.length) return S.failed('no benchmark jobs: run node harness/bin/benchmark.mjs shoot');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const problems = [];
const done = [];
const ground = {};
async function groundY(x, z, fromY) {
  try {
    // fromY: look down from there (a judge pose's planned ground plus a margin), not from above everything, so a deck
    // over the road is passed over (P2-308 t01_f41)
    const p = await D.stream('probe', typeof fromY === 'number' ? { x, z, y: fromY } : { x, z });
    if (p && p.drawn) return p.drawnY;
    if (p && p.hit) return p.colliderY;
  } catch (e) { /* older probe shapes: fall back to the player height */ }
  return null;
}
async function settle(label) {
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label });
}
let hour = null;
async function atHour(h) {
  if (hour === h) return;
  await D.timeOfDay({ hour: h, pin: true });
  hour = h;
  // a new hour asks for another mix: every zone fills again once
  lifeFilled.clear();
  await S.waitSim(1);
}
async function take(j, pos, target) {
  await D.setCamera({ pos, target, ...(j.fov ? { fov: j.fov } : {}) });
  if (LIFE) await wakeLife(pos);
  // street lamps and the near detail are placed round the camera after it moves
  await S.waitSim(j.settle || 2.5);
  if (LIFE) {
    await S.waitSim(LIFE.settleS || 0);
    await lifeCount(j.key);
  }
  if (j.pair) {
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
    await S.shot(j.key);
    const dx = target[0] - pos[0];
    const dz = target[2] - pos[2];
    const l = Math.hypot(dx, dz) || 1;
    await D.setCamera({ pos: [pos[0] - (dz / l) * 0.01, pos[1], pos[2] + (dx / l) * 0.01], target, ...(j.fov ? { fov: j.fov } : {}) });
    await S.frames(4);
    await S.shot(`${j.key}__b`);
    await D.hold({ release: true });
  } else await S.shot(j.key);
}
const plain = jobs.filter((j) => !j.lead && !j.ride && !j.sheet).sort((a, b) => a.hour - b.hour);
const sheets = jobs.filter((j) => j.sheet);
const rides = jobs.filter((j) => j.ride).sort((a, b) => a.hour - b.hour);
const leads = jobs.filter((j) => j.lead);
// camera sides round a body facing compass heading h (radians): f forward, r its right (tools/benchmark/board.mjs RIDE_DIRS)
function side(dir, h) {
  const f = [Math.sin(h), -Math.cos(h)];
  const r = [Math.cos(h), Math.sin(h)];
  const k = 0.7071;
  return {
    front: f, back: [-f[0], -f[1]], side: r, side_l: [-r[0], -r[1]],
    three: [(f[0] + r[0]) * k, (f[1] + r[1]) * k], three_l: [(f[0] - r[0]) * k, (f[1] - r[1]) * k],
    back3: [(-f[0] + r[0]) * k, (-f[1] + r[1]) * k], back3_l: [(-f[0] - r[0]) * k, (-f[1] - r[1]) * k],
  }[dir || 'back'];
}
for (const j of plain) {
  await atHour(j.hour);
  await D.teleport(j.player);
  await settle(`${j.key}: tiles attached`);
  let pos = j.pos;
  let target = j.target;
  if (j.ground) {
    await S.waitSim(0.5);
    const y = await groundY(j.pos[0], j.pos[2], j.fromY);
    const gy = y == null ? D.state().player.pos[1] : y;
    if (y == null) problems.push(`${j.key}: no ground under the eye`);
    ground[j.key] = Math.round(gy * 100) / 100;
    pos = [j.pos[0], gy + (j.eyeH || 1.65), j.pos[2]];
    target = [j.target[0], gy + (j.eyeH || 1.65) + j.target[1], j.target[2]];
  }
  await take(j, pos, target);
  done.push(j.key);
  S.progress(`${j.key} (${done.length} of ${jobs.length})`);
}
for (const j of rides) {
  const R = j.ride;
  await atHour(j.hour);
  await D.setCamera(null);
  if (D.state().player.mode === 'foot') {
    D.input('enter_exit', 1);
    await S.until(() => D.state().player.mode === 'vehicle', { sim: 6, label: `${j.key}: into the vehicle` });
    D.input('enter_exit', 0);
  }
  await D.vehicle('use', { id: R.use });
  const hd = ((R.heading || 0) * Math.PI) / 180;
  await D.teleport([R.at[0], D.state().player.pos[1], R.at[1], hd]);
  await settle(`${j.key}: tiles attached`);
  const y = await groundY(R.at[0], R.at[1]);
  if (y == null) problems.push(`${j.key}: no ground under the vehicle`);
  // lamps, the near detail and the chase camera settle round the vehicle
  await S.waitSim(j.settle || 2.5);
  if (R.chase) {
    await S.frames(3);
    await S.shot(j.key);
  } else {
    const p = D.state().player.pos;
    const d = side(R.dir || 'three', hd);
    await D.setCamera({ pos: [p[0] + d[0] * (R.dist || 4), p[1] + (R.y || 1.4), p[2] + d[1] * (R.dist || 4)], target: [p[0], p[1] + (R.ty || 0.7), p[2]], ...(j.fov ? { fov: j.fov } : {}) });
    await S.waitSim(1);
    await S.shot(j.key);
    await D.setCamera(null);
  }
  done.push(j.key);
  S.progress(`${j.key} (${done.length} of ${jobs.length})`);
}
if (leads.length) {
  await D.setCamera(null);
  // a lead with `at`: the vehicle is put there first (compass `h` degrees), the tiles attach, the lead gets out and walks
  // `away` seconds ahead (real inputs), so the vehicle they left is behind them and out of the frame
  const first = (leads.find((j) => j.lead.at) || {}).lead;
  if (first) {
    if (D.state().player.mode === 'foot') {
      D.input('enter_exit', 1);
      await S.until(() => D.state().player.mode === 'vehicle', { sim: 6, label: 'into the vehicle' });
      D.input('enter_exit', 0);
    }
    await D.teleport([first.at[0], 0, first.at[1], ((first.h || 0) * Math.PI) / 180]);
    await settle('lead spot: tiles attached');
    await S.waitSim(1);
  }
  if (D.state().player.mode !== 'foot') {
    D.input('enter_exit', 1);
    await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the vehicle' });
    D.input('enter_exit', 0);
    await S.waitSim(1);
  }
  if (first && first.away) {
    D.input('walk', true);
    D.input('move_y', 1);
    await S.waitSim(first.away);
    D.input('move_y', 0);
    D.input('walk', false);
    await S.waitSim(1);
  }
  for (const j of leads) {
    const L = j.lead;
    await atHour(j.hour);
    await D.foot('dress', { look: L.look });
    await S.waitSim(0.6);
    await D.foot('layer', { upper: L.upper || '', aim: false });
    if (L.walk) {
      D.input('walk', true);
      D.input('move_y', 1);
      await S.waitSim(L.walk);
    } else await S.waitSim(L.wait || 0.8);
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
    const i = await D.foot('info');
    const p = i.pos;
    const d = side(L.dir || 'back', i.heading);
    D.setCamera({ pos: [p[0] + d[0] * (L.dist || 2.2), p[1] + (L.y || 1.6), p[2] + d[1] * (L.dist || 2.2)], target: [p[0], p[1] + (L.ty || 1.2), p[2]] });
    await S.frames(3);
    await S.shot(j.key);
    D.setCamera(null);
    await S.frames(1);
    await D.hold({ release: true });
    D.input('move_y', 0);
    D.input('walk', false);
    await D.foot('layer', { upper: '', aim: false });
    done.push(j.key);
  }
}
// P2-738: people sheets in the course scene (the skin lineup): last, since they leave the city
if (sheets.length) {
  await D.setCamera(null);
  await D.load('course');
  await S.frames(3);
  D.hud(false);
  hour = null;
  for (const j of sheets) {
    const Q = j.sheet;
    await atHour(j.hour);
    await D.setCamera({ pos: Q.pos, target: Q.target, ...(j.fov ? { fov: j.fov } : {}) });
    await D.hold({ at: D.clock().t + 1e-4 });
    await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
    const r = await D.people('sheet', { at: Q.at || [-150, 0, 4], bodies: Q.bodies, n: Q.bodies.length, cols: Q.cols || Q.bodies.length, spacing: Q.spacing || 0.62, clips: [Q.clip || 'idle_a'], phase: Q.phase || 0, rest: true, heading: Q.heading ?? 180, turns: Q.turns || [], skin: Q.skin || [] });
    if (!r || r.error) problems.push(`${j.key}: people sheet ${JSON.stringify(r)}`);
    await S.frames(4);
    await S.shot(j.key);
    await D.people('sheet', { clear: true });
    await D.hold({ release: true });
    done.push(j.key);
  }
}
await D.setCamera(null);
// (a sheet job left the city for the course scene: its tiles were read before that)
const info = sheets.length ? {} : await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), { done, ground, ...(LIFE ? { life } : {}) }) : S.ok({ done, ground, ...(LIFE ? { life } : {}) });
