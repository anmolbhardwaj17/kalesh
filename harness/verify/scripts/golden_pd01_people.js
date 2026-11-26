// P2-162: the people and the ambient sound of the golden street (GOLDEN_STREET.md section 6 rows 6 and 10 to 13), in
// the light the game is started with (--query "time=15&people=on" day, "time=19&people=on" dusk, "time=22&people=on" night: a harness run has people only when it asks). The camera stands in
// each fixed view of section 7 (the poses of golden_pd01_views.js); nothing is moved or started by the script: the zone
// wakes by itself when the camera comes near. Per view, over `samples` seconds: the people the camera sees by the
// counting rule (inside the frustum, within 80 m, a clear ray to the head: people('view')), the median taken, and
// people('check') (nobody in a live lane, inside geometry, off the ground or inside another person). Then the zone's
// own numbers (people('info'): alive in the corridor, the drivers at the stand, clones side by side) and the sound
// (audio('events') over the run: horns and vendor calls a minute, the longest silence).
// Params: shots (true: a shot per view, people_<view>_<light>), only ([views]), samples (5), strict (false: the numbers
// are printed and only the hard rules fail; true: every range of section 6 fails the script).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  // [name, x, z, heading, camera height m, class]
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7, 'market'],
  ['pd01_market_fp_s', 1323.8, -4287.8, 190, 1.7, 'market'],
  ['pd01_fortside_to_market', 1340.6, -4229.8, 275, 1.7, 'market'],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7, 'chowk'],
  ['pd01_chowk_mouth_w', 1313.6, -4304.8, 274, 1.7, 'chowk'],
  ['pd01_chowk_to_fort', 1281.6, -4306.8, 94, 1.7, 'chowk'],
  ['pd01_to_lahori', 1349.6, -4307.8, 84, 1.7, 'forecourt'],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7, 'stand'],
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4, 'other'],
];
// GOLDEN_STREET.md section 6 row 10: [min, max] people in view, and the least walking
const RANGES = {
  // P2-444 (owner 2026-11-26: the Chowk is a dense place): Chowk views 40 to 90 by day, were 30 to 70
  day: { market: [25, 50, 10], chowk: [40, 90, 0], forecourt: [30, 80, 0] },
  dusk: { market: [30, 60, 12], chowk: [48, 108, 0], forecourt: [36, 96, 0] },
  night: { market: [3, 12, 0], forecourt: [0, 10, 0] },
};
const samples = P.samples || 5;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
const problems = [];
const soft = [];
const range = (ok, text) => { if (!ok) (P.strict ? problems : soft).push(text); };
let first = true;
for (const [name, x, z, heading, h, cls] of VIEWS) {
  if (P.only && !P.only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  if (first) {
    let info = null;
    await S.until(async () => { info = await D.people('info'); return info && info.ready; }, { sim: 40, label: 'the people zone is awake' });
    await D.audio('events', { reset: true });
    await S.waitSim(3);
    first = false;
  }
  await S.waitSim(1.5);
  const counts = [];
  const walking = [];
  let last = null;
  for (let i = 0; i < samples; i++) {
    last = await D.people('view', { reach: 80 });
    counts.push(last.count);
    walking.push(last.walking);
    await S.waitSim(1);
  }
  const check = await D.people('check');
  const v = { class: cls, inView: median(counts), walking: median(walking), samples: counts, standing: last.standing, sitting: last.sitting, hidden: last.hidden, beyond80: last.far,
    inLane: check.inLane, inGeometry: check.inGeometry, offGround: check.offGround, overlaps: check.overlaps, closest: check.closest };
  out.views[name] = v;
  S.log(`PEOPLE ${name} (${cls}, ${light}): in view ${v.inView} (walking ${v.walking}, standing ${v.standing}, sitting ${v.sitting}; hidden ${v.hidden}, beyond 80 m ${v.beyond80}); in lanes ${v.inLane}, inside geometry ${v.inGeometry}, off the ground ${v.offGround}, overlaps ${v.overlaps}, closest pair ${v.closest} m`);
  if (check.inLane > 0 || check.inGeometry > 0 || check.offGround > 0 || check.overlaps > 0) problems.push(`${name}: ${check.inLane} people in a live lane, ${check.inGeometry} inside geometry, ${check.offGround} off the ground, ${check.overlaps} inside each other: ${JSON.stringify(check.bad).slice(0, 500)}`);
  const r = (RANGES[light] || {})[cls];
  if (r) {
    range(v.inView >= r[0] && v.inView <= r[1], `${name}: ${v.inView} people in view, want ${r[0]} to ${r[1]} by ${light}`);
    range(v.walking >= r[2], `${name}: ${v.walking} walking, want ${r[2]} or more`);
  }
  if (P.shots) await S.shot(`people_${name.replace('pd01_', '')}_${light}`);
}
// close range (1.5 to 3 m on foot, VERIFY.md "Severity rule"): the camera 2.4 m from a group at the market fronts, one
// at the forecourt, one in the Chowk and the people waiting on the east footpath
if (P.shots) {
  const listed = await D.people('info', { list: true });
  const pick = (f) => listed.people.find(f);
  const targets = [
    ['fronts', pick((p) => p.kind === 'stand' && p.pose === 'talk' && p.pos[0] < 1300 && p.pos[2] > -4270)],
    ['forecourt', pick((p) => p.kind === 'stand' && p.pose === 'talk' && p.pos[0] > 1365)],
    ['chowk', pick((p) => p.kind === 'stand' && p.pos[0] < 1290 && p.pos[2] < -4290)],
    ['kerb', pick((p) => p.kind === 'stand' && p.pos[0] > 1336 && p.pos[0] < 1345 && p.pos[2] > -4250 && p.pos[2] < -4225)],
  ];
  for (const [name, t] of targets) {
    if (!t) continue;
    // from the south-east of the person, a little above eye height, looking at the chest
    const off = name === 'kerb' ? [-2.2, 0.9] : [1.7, 1.7];
    await D.teleport([t.pos[0] + 16, 0, t.pos[2] + 16]);
    await D.setCamera({ pos: [t.pos[0] + off[0], t.pos[1] + 1.55, t.pos[2] + off[1]], target: [t.pos[0], t.pos[1] + 1.15, t.pos[2]], fov: 55 });
    await S.waitSim(1.0);
    await S.shot(`people_close_${name}_${light}`);
  }
  // the animals: the first pigeon of a flock by day, a sleeping dog at night, from 2 m at knee height
  const an = (await D.people('info')).animals;
  for (const [id, at] of Object.entries(an.at || {})) {
    await D.teleport([at[0] + 16, 0, at[2] + 16]);
    await D.setCamera({ pos: [at[0] + 1.5, at[1] + 0.55, at[2] + 1.3], target: [at[0], at[1] + 0.12, at[2]], fov: 50 });
    await S.waitSim(1.0);
    await S.shot(`people_close_${id}_${light}`);
  }
}
const info = await D.people('info');
out.zone = { alive: info.alive, corridor: info.corridor, walking: info.walking, standing: info.standing, sitting: info.sitting, waiting: info.waiting, want: info.want, sex: info.sex, age: info.age,
  looks: info.looks, distinct: info.distinct, clones: info.clones, byStand: info.byStand, byPath: info.byPath, skipped: info.skipped, tickUs: info.tickUs, bodies: info.bodies };
S.log(`PEOPLE zone ${info.zone} (${light}): alive ${info.alive} (corridor ${info.corridor}), walking ${info.walking}, standing ${info.standing}, sitting ${info.sitting}; want ${JSON.stringify(info.want)}; sex ${JSON.stringify(info.sex)}, age ${JSON.stringify(info.age)}; ${info.distinct} distinct looks in colour, clones ${JSON.stringify(info.clones)}; drivers at the stand ${info.byStand.stand_drivers || 0}; tick ${JSON.stringify(info.tickUs)} us; draws ${info.bodies.draws}, triangles ${info.bodies.triangles}`);
out.zone.animals = info.animals;
S.log(`PEOPLE animals ${JSON.stringify(info.animals)}`);
if (light === 'day') range(info.animals.pigeon >= 6, `${info.animals.pigeon} pigeons on the forecourt, want some by day`);
if (light === 'night') range(info.animals.dog >= 1 && info.animals.dog <= 3, `${info.animals.dog} dogs, want 1 to 3 at night`);
S.log(`PEOPLE wake ${JSON.stringify(info.wakeMs)}`);
S.log(`PEOPLE by stand ${JSON.stringify(info.byStand)} by path ${JSON.stringify(info.byPath)} skipped ${JSON.stringify(info.skipped)}`);
if (info.clones.sideBySide > 0) problems.push(`${info.clones.sideBySide} pairs of people alike side by side (within 3 m)`);
if (light === 'day') range(info.corridor >= 80 && info.corridor <= 150, `${info.corridor} people alive in the corridor, want 80 to 150 by day (P2-444)`);
if (light !== 'night') range((info.byStand.stand_drivers || 0) >= 2 && (info.byStand.stand_drivers || 0) <= 4, `${info.byStand.stand_drivers || 0} drivers at the stand, want 2 to 4`);
// the sound
const audio = await D.audio('info');
const ev = audio.events;
out.audio = { zone: audio.zone, active: audio.active, light: audio.light, beds: audio.beds, layers: audio.layers, bus: audio.bus, missing: audio.missing, sounds: audio.sounds, seconds: ev.seconds, kinds: ev.kinds, silence: ev.silence, masterMuted: audio.masterMuted };
const kind = (k) => (ev.kinds[k] ? ev.kinds[k].perMin : 0);
S.log(`AUDIO zone ${audio.zone} (${audio.light}): beds ${JSON.stringify(audio.beds)}; layers ${Object.entries(audio.layers).map(([k, l]) => `${k.replace('sfx_amb_layer_', '')} ${l.db} dB${l.playing ? '' : ' off'}`).join(', ')}; bus peak ${JSON.stringify(audio.bus && audio.bus.peakDb)} dB; over ${ev.seconds} s: horns ${kind('horn')} a minute, vendor calls ${kind('vendor')}, bells ${kind('bell')}, pigeons ${kind('pigeons')}, dog ${kind('dog')}; longest silence ${ev.silence.longestS} s; placeholders ${audio.sounds.placeholders} of ${audio.sounds.ids}, missing ${JSON.stringify(audio.missing)}`);
if (!audio.active) problems.push('the ambient sound is not active in the zone');
if (audio.missing.length) problems.push(`sounds with no file: ${audio.missing.join(', ')}`);
if (ev.seconds >= 55) {
  if (light === 'night') range(kind('horn') <= 3, `${kind('horn')} horns a minute, want 0 to 3 at night`);
  else {
    range(kind('horn') >= 6 && kind('horn') <= 15, `${kind('horn')} horns a minute, want 6 to 15`);
    range(kind('vendor') >= 1 && kind('vendor') <= 4, `${kind('vendor')} vendor calls a minute, want 1 to 4`);
    range(ev.silence.longestS <= 5, `a silence of ${ev.silence.longestS} s, want none over 5 s`);
  }
}
await D.setCamera(null);
for (const s of soft) S.log(`OUT OF RANGE ${s}`);
out.outOfRange = soft;
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
