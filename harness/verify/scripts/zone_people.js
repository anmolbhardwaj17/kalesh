// P2-365: the people and the ambient sound of a zone (from the golden street's P2-162 script; GOLDEN_STREET.md section
// 6 rows 6 and 10 to 13), in the light the game is started with (--query "time=15&people=on" day, "time=19&people=on"
// dusk, "time=22&people=on" night: a harness run has people only when it asks). The zone's record in
// harness/data/zone_views.json gives the views with their class (rows.row10.views, poses from `views`), the ranges of
// each row and the close range targets (people.close). The camera stands in each view; nothing is moved or started by
// the script: the zone wakes by itself when the camera comes near. Per view, over `samples` seconds: the people the
// camera sees by the counting rule (inside the frustum, within 80 m, a clear ray to the head: people('view')), the
// median taken, and people('check') (nobody in a live lane, inside geometry, off the ground or inside another person).
// Then the zone's own numbers (people('info'): alive in the corridor, the drivers at the stand, clones side by side)
// and the sound (audio('events') over the run: horns and vendor calls a minute, the longest silence). A row the zone
// does not list is not checked.
// Params: zone (required), shots (true: a shot per view, people_<view without the zone prefix>_<light>), only ([views]),
// samples (5), strict (false: the numbers are printed and only the hard rules fail; true: every range fails the script),
// nearM (20) and nearMin ({view: least people within nearM in every sample}, P2-649), eyeRoom (0.5 m: a head is about 0.2 m round, so the eye stays outside every body),
// groundMax (P2-659: m; people('check') every groundEvery s (0.25) through the samples, and the most anyone who walks
// or stands is off the ground under it fails the view above groundMax; printed as GROUND).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews(P.zone) : { ok: false, reason: 'the driver has no __zoneViews (harness/bin/godotdriver.mjs)' };
if (!Z.ok) return S.failed(`zone_people.js: ${Z.reason}`);
const R = Z.zone.rows || {};
const R10 = R.row10 || {};
const PREFIX = `${Z.id.toLowerCase().replace(/[^a-z0-9]/g, '')}_`;
// [name, x, z, heading, camera height m, class]: the views of row 10 in its order (the first one wakes the zone)
const poseOf = new Map(Z.zone.views.map((v) => [v[0], v]));
const VIEWS = Object.entries(R10.views || {}).map(([n, cls]) => [...poseOf.get(n), cls]);
// row 10: [min, max] people in view by light and class, and the least walking
const RANGES = R10.ranges || {};
const within = (v, r) => v >= (r[0] === null ? -Infinity : r[0]) && v <= (r[1] === null ? Infinity : r[1]);
const want = (r) => (r[1] === null ? `${r[0]} or more` : r[0] === null ? `${r[1]} or less` : `${r[0]} to ${r[1]}`);
const samples = P.samples || 5;
// P2-649: the near band of each view (the side by side with the dated photo reads the first 20 m), nearMin ({view: n})
// fails a view whose thinnest sample has fewer, and in those views nobody may come within EYE_ROOM of the eye (on the ground plane)
const NEAR_M = P.nearM || 20;
const EYE_ROOM = P.eyeRoom || 0.5;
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
  // the eye stands on the ground at the camera's own spot (P2-373: the player 14 m behind pd02_dome_from_east lands
  // lower than the Chowk and put the camera under the paving), the player's height only when the probe misses
  const g = await D.stream('probe', { x, z });
  const y = g && g.hit ? g.colliderY : D.state().player.pos[1];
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
  // P2-792: the stall sellers in view (one per open stall, people_checks.gd is_seller) are counted apart: the ranges are
  // the street's crowd (inView, the counting rule less the sellers); the sellers have their own line
  const sellers = [];
  const walking = [];
  const nears = [];
  let nearLast = null;
  let closestCam = Infinity;
  let last = null;
  const ground = { max: 0, checks: 0, at: null };
  for (let i = 0; i < samples; i++) {
    last = await D.people('view', { reach: 80 });
    counts.push(last.count - (last.sellers || 0));
    sellers.push(last.sellers || 0);
    walking.push(last.walking);
    // P2-649: the near band (NEAR_M, 20 m): the people the camera sees by the same rule within it, and every person's
    // distance to the eye, walkers that came close after the view was chosen too (none may stand in the lens)
    nearLast = await D.people('view', { reach: NEAR_M });
    nears.push(nearLast.count);
    const all = await D.people('info', { list: true });
    for (const p of all.people || []) closestCam = Math.min(closestCam, Math.hypot(p.pos[0] - x, p.pos[2] - z));
    if (P.groundMax === undefined) {
      await S.waitSim(1);
      continue;
    }
    const every = P.groundEvery || 0.25;
    for (let t = 0; t < 1 - 1e-6; t += every) {
      await S.waitSim(every);
      const c = await D.people('check');
      ground.checks += 1;
      if (c.offMax > ground.max) {
        ground.max = c.offMax;
        ground.at = c.offMaxAt;
      }
    }
  }
  const check = await D.people('check');
  const v = { class: cls, inView: median(counts), sellers: median(sellers), walking: median(walking), samples: counts, standing: last.standing, sitting: last.sitting, hidden: last.hidden, beyond80: last.far,
    inLane: check.inLane, inGeometry: check.inGeometry, offGround: check.offGround, overlaps: check.overlaps, closest: check.closest,
    near: median(nears), nearMin: Math.min(...nears), nearSamples: nears, nearByStand: nearLast.byStand, nearByPath: nearLast.byPath, closestToEye: Math.round(closestCam * 100) / 100 };
  // P2-709: what the people in view are drawn on: dressed MakeHuman rows only, no stand-in mannequin and no plain grey row
  v.bodies = last.byKind || {};
  v.gap = last.gap || 0;
  // P2-712 run 3: the outfits in view (o8m the kurta-pyjama)
  v.outfits = last.byOutfit || {};
  out.views[name] = v;
  S.log(`PEOPLE ${name} bodies in view: ${JSON.stringify(v.bodies)}, of them in v1 wear v2 cannot dress yet ${v.gap}; outfits ${JSON.stringify(v.outfits)}`);
  if ((v.bodies.standIn || 0) + (v.bodies.grey || 0) > 0) problems.push(`${name}: ${v.bodies.standIn || 0} stand-in mannequins and ${v.bodies.grey || 0} grey bodies in view`);
  S.log(`PEOPLE ${name} (${cls}, ${light}): in view ${v.inView} and ${v.sellers} stall sellers (walking ${v.walking}, standing ${v.standing}, sitting ${v.sitting}; hidden ${v.hidden}, beyond 80 m ${v.beyond80}); in lanes ${v.inLane}, inside geometry ${v.inGeometry}, off the ground ${v.offGround}, overlaps ${v.overlaps}, closest pair ${v.closest} m`);
  // P2-792: where the people of the 80 m count stand and walk (a count off its range names the stands and paths that moved it)
  S.log(`PEOPLE ${name} 80 m by stand ${JSON.stringify(last.byStand || {})}, by path ${JSON.stringify(last.byPath || {})}, hidden by ${JSON.stringify(last.hiddenBy || {})}; samples ${counts.join(' ')}`);
  S.log(`PEOPLE ${name} near ${NEAR_M} m: median ${v.near}, least ${v.nearMin} (${nears.join(' ')}); by stand ${JSON.stringify(v.nearByStand)}, by path ${JSON.stringify(v.nearByPath)}; closest person to the eye ${v.closestToEye} m`);
  if (P.groundMax !== undefined) {
    v.offMax = ground.max;
    S.log(`GROUND ${name}: the most anyone is off the ground under it ${ground.max} m over ${ground.checks} checks every ${P.groundEvery || 0.25} s (${JSON.stringify(ground.at)}), want ${P.groundMax} m or less`);
    if (ground.max > P.groundMax) problems.push(`${name}: a person ${ground.max} m off the ground, want ${P.groundMax} m or less: ${JSON.stringify(ground.at)}`);
  }
  const nearWant = (P.nearMin || {})[name];
  if (nearWant !== undefined && v.nearMin < nearWant) problems.push(`${name}: ${v.nearMin} people within ${NEAR_M} m at the thinnest, want ${nearWant} or more`);
  if (nearWant !== undefined && v.closestToEye < EYE_ROOM) problems.push(`${name}: a person ${v.closestToEye} m from the eye, want ${EYE_ROOM} m or more (a body in the lens)`);
  if (check.inLane > 0 || check.inGeometry > 0 || check.offGround > 0 || check.overlaps > 0) problems.push(`${name}: ${check.inLane} people in a live lane, ${check.inGeometry} inside geometry, ${check.offGround} off the ground, ${check.overlaps} inside each other: ${JSON.stringify(check.bad).slice(0, 500)}`);
  const r = (RANGES[light] || {})[cls];
  if (r) {
    range(v.inView >= r[0] && v.inView <= r[1], `${name}: ${v.inView} people in view, want ${r[0]} to ${r[1]} by ${light}`);
    range(v.walking >= r[2], `${name}: ${v.walking} walking, want ${r[2]} or more`);
  }
  if (P.shots) await S.shot(`people_${name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name}_${light}`);
}
// close range (1.5 to 3 m on foot, VERIFY.md "Severity rule"): the camera about 2.4 m from the first person each target
// of people.close picks (for PD-01 a group at the market fronts, one at the forecourt, one in the Chowk and the people
// waiting on the east footpath)
if (P.shots) {
  const listed = await D.people('info', { list: true });
  // an open bound: [lo, hi] with null for none, both ends left out
  const open = (v, b) => !b || ((b[0] === null || v > b[0]) && (b[1] === null || v < b[1]));
  const match = (p, f) => (!f.kind || p.kind === f.kind) && (!f.pose || p.pose === f.pose) && open(p.pos[0], f.x) && open(p.pos[2], f.z);
  const targets = ((Z.zone.people || {}).close || []).map(([name, f, off]) => [name, listed.people.find((p) => match(p, f)), off]);
  out.close = {};
  for (const [name, t, off] of targets) {
    if (!t) continue;
    // P2-787: who each close shot shows (row, look, clip, hair.json style index), so a look fault names its row
    const who = (p) => ({ body: p.body, look: p.look, clip: p.clip, sex: p.sex, age: p.age, hair: p.hair, hairReads: p.hairReads });
    // and the people within 3 m of it (the forecourt man of P2-785 stands beside the target, nearer the lens)
    const near = listed.people.filter((p) => p !== t && Math.hypot(p.pos[0] - t.pos[0], p.pos[2] - t.pos[2]) < 3).map(who);
    out.close[name] = { ...who(t), near };
    // P2-787: nobody in a close shot wears a cut that reads as the other sex's (hair.json `reads`)
    for (const p of [who(t), ...near]) if (p.hairReads && p.hairReads !== p.sex) problems.push(`close ${name}: ${p.body} (${p.sex}) wears hair style ${p.hair}, a cut that reads as ${p.hairReads}`);
    // from the offset of the target (south-east for most), a little above eye height, looking at the chest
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
const R6 = (R.row6 || {}).drivers || null;
const R11 = (R.row11 || {}).corridor || {};
const R12 = R.row12 || {};
const R13 = R.row13 || null;
out.zone = { alive: info.alive, corridor: info.corridor, walking: info.walking, standing: info.standing, sitting: info.sitting, waiting: info.waiting, want: info.want, sex: info.sex, age: info.age,
  looks: info.looks, distinct: info.distinct, clones: info.clones, byStand: info.byStand, byPath: info.byPath, skipped: info.skipped, tickUs: info.tickUs, bodies: info.bodies };
S.log(`PEOPLE zone ${info.zone} (${light}): alive ${info.alive} (corridor ${info.corridor}), walking ${info.walking}, standing ${info.standing}, sitting ${info.sitting}; want ${JSON.stringify(info.want)}; sex ${JSON.stringify(info.sex)}, age ${JSON.stringify(info.age)}; ${info.distinct} distinct looks in colour, clones ${JSON.stringify(info.clones)}; drivers at the stand ${info.byStand.stand_drivers || 0}; tick ${JSON.stringify(info.tickUs)} us; draws ${info.bodies.draws}, triangles ${info.bodies.triangles}`);
out.zone.animals = info.animals;
S.log(`PEOPLE animals ${JSON.stringify(info.animals)}`);
for (const [animal, r] of Object.entries(R12[light] || {})) {
  const n = info.animals[animal] || 0;
  range(within(n, r), animal === 'pigeon' ? `${n} pigeons on the forecourt, want some by ${light}` : `${n} ${animal}s, want ${want(r)} at ${light === 'night' ? 'night' : light}`);
}
S.log(`PEOPLE wake ${JSON.stringify(info.wakeMs)}`);
S.log(`PEOPLE by stand ${JSON.stringify(info.byStand)} by path ${JSON.stringify(info.byPath)} skipped ${JSON.stringify(info.skipped)}`);
if (info.clones.sideBySide > 0) problems.push(`${info.clones.sideBySide} pairs of people alike side by side (within 3 m)`);
// P2-792: the corridor's crowd, less its stall sellers (one per open stall), against the row 11 range; the sellers are printed
const crowd = info.corridor - (info.corridorSellers || 0);
S.log(`PEOPLE corridor ${light}: ${crowd} people and ${info.corridorSellers || 0} stall sellers (${info.sellers || 0} sellers in the zone)`);
if (R11[light]) range(within(crowd, R11[light]), `${crowd} people alive in the corridor (and ${info.corridorSellers || 0} stall sellers), want ${want(R11[light])} by ${light}`);
if (R6 && R6.lights.includes(light)) range(within(info.byStand[R6.stand] || 0, R6.range), `${info.byStand[R6.stand] || 0} drivers at the stand, want ${want(R6.range)}`);
// the sound
const audio = await D.audio('info');
const ev = audio.events;
out.audio = { zone: audio.zone, active: audio.active, light: audio.light, beds: audio.beds, layers: audio.layers, bus: audio.bus, missing: audio.missing, sounds: audio.sounds, seconds: ev.seconds, kinds: ev.kinds, silence: ev.silence, masterMuted: audio.masterMuted };
const kind = (k) => (ev.kinds[k] ? ev.kinds[k].perMin : 0);
S.log(`AUDIO zone ${audio.zone} (${audio.light}): beds ${JSON.stringify(audio.beds)}; layers ${Object.entries(audio.layers).map(([k, l]) => `${k.replace('sfx_amb_layer_', '')} ${l.db} dB${l.playing ? '' : ' off'}`).join(', ')}; bus peak ${JSON.stringify(audio.bus && audio.bus.peakDb)} dB; over ${ev.seconds} s: horns ${kind('horn')} a minute, vendor calls ${kind('vendor')}, bells ${kind('bell')}, pigeons ${kind('pigeons')}, dog ${kind('dog')}; longest silence ${ev.silence.longestS} s; placeholders ${audio.sounds.placeholders} of ${audio.sounds.ids}, missing ${JSON.stringify(audio.missing)}`);
if (!audio.active) problems.push('the ambient sound is not active in the zone');
if (audio.missing.length) problems.push(`sounds with no file: ${audio.missing.join(', ')}`);
const SOUND = R13 ? R13[light] || null : null;
if (SOUND && ev.seconds >= R13.min_s) {
  if (SOUND.horn) range(within(kind('horn'), SOUND.horn), `${kind('horn')} horns a minute, want ${want(SOUND.horn)}${light === 'night' ? ' at night' : ''}`);
  if (SOUND.vendor) range(within(kind('vendor'), SOUND.vendor), `${kind('vendor')} vendor calls a minute, want ${want(SOUND.vendor)}`);
  if (SOUND.silence_s !== undefined) range(ev.silence.longestS <= SOUND.silence_s, `a silence of ${ev.silence.longestS} s, want none over ${SOUND.silence_s} s`);
}
await D.setCamera(null);
for (const s of soft) S.log(`OUT OF RANGE ${s}`);
out.outOfRange = soft;
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
