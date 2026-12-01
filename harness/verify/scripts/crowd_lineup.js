// P2-700: the crowd lineup. The owner's MakeHuman bodies stand in a row in the course scene (people('lineup'),
// game/debug/mh_lineup.gd: the raw FBX read with Godot's own FBX import, plain grey, A-pose rest), each beside a 2 m pole
// with 10 cm bands and a red bar at the manifest height (game/data/people/mh_bodies.json). Input only: nothing moves the
// player; the sim is held for every shot; day light (scenario query light=afternoon).
// Shots: lineup_row (the whole row from the front), per body lineup_<body>_front and lineup_<body>_side at the close
// distance (3 m). Checks per body: the height Godot draws within 2 cm of the manifest, the feet within 2 cm of the
// ground, 53 bones, the toes toward +Z (the front camera's side).
// Params: bodies [ids] (default all 17), close (camera distance, m, 3), count (bodies in the row, repeated in more rows:
// a cost probe; with count over the body list the per-body shots are skipped and perf is read with and without the row).
// `node tools/characters/mh_intake.mjs --sheet` draws harness/reports/characters/mh_lineup.jpg from the shots.
// P2-701 (plan P2-697 step 2): then each built crowd body of the MakeHuman rows (param crowd, default ['mh_male'];
// rig/crowd/<id>.res, weight 0 so only the sheet shows it) stands in a row through people('sheet', {body}) on the
// six poses walk (walk_b), jog, stand (idle_a), sit (sit_a, on a stool), squat and wave, held at one phase. Shots
// crowd_<body>_poses_front and _poses_side (the row), crowd_<body>_stand_front and _stand_side and crowd_<body>_walk_side
// at 3 m. Checks per body: the walk's slide at the planted ball of the foot under 5 percent (the bake's measure), its
// own speed printed, both soles within 2 cm of the ground in the stand, levels within 26,756 / 3,500 / 1,000 triangles.
// The crowd body is drawn plain mid grey like the raw row (param plain false: painted from looks.json).
// Params: crowdOnly (skip the raw row), crowd [] (no crowd rows), phase (0.3), plain (true).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const AT = [-150, 0, 60];
const SPACING = 1.8;
const close = P.close || 3;
await D.load('course');
await S.frames(3);
D.hud(false);
await S.waitSim(0.4);
await D.hold({ at: D.clock().t + 1e-4 });
await S.until(() => D.hold().paused, { sim: 2, label: 'hold' });
const problems = [];
const out = {};
const opts = { at: AT, spacing: SPACING };
if (P.bodies) opts.bodies = P.bodies;
if (P.count) opts.count = P.count;
// P2-702: `bodyset` (true, or [ids]) shows the crowd body set instead of the raw row: see below
const crowdOnly = P.crowdOnly || !!P.bodyset;
const r = crowdOnly ? { bodies: [], count: 0 } : await D.people('lineup', opts);
if (!crowdOnly && (!r || r.error || !r.bodies)) {
  await D.hold({ release: true });
  return S.failed(`people('lineup') answered ${JSON.stringify(r)}`);
}
out.count = r.count;
out.triangles = r.triangles;
out.loadMs = r.loadMs;
out.boneNames = r.bodies[0]?.boneNames;
const row = r.bodies.filter((b, i) => i < (P.bodies || []).length || (!P.bodies && i < 17));
out.bodies = row.map((b) => ({ id: b.id, heightM: b.heightM, manifestHeightM: b.manifestHeightM, offCm: Math.round((b.heightM - b.manifestHeightM) * 1000) / 10, feetY: b.feetY, bones: b.bones, shapeKeys: b.shapeKeys, triangles: b.triangles, surfaces: b.surfaces, frontZ: b.frontZ }));
for (const b of out.bodies) {
  if (!(Math.abs(b.heightM - b.manifestHeightM) <= 0.02)) problems.push(`${b.id}: drawn ${b.heightM} m tall, manifest ${b.manifestHeightM} m (within 2 cm)`);
  if (!(Math.abs(b.feetY) <= 0.02)) problems.push(`${b.id}: feet at ${b.feetY} m (within 2 cm of the ground)`);
  if (b.bones !== 53) problems.push(`${b.id}: ${b.bones} bones in Godot's skeleton (53)`);
  if (!(b.frontZ > 0)) problems.push(`${b.id}: toes toward ${b.frontZ > 0 ? '+Z' : '-Z'} (want +Z)`);
}
S.log('lineup', out.bodies.map((b) => `${b.id} ${b.heightM} m (manifest ${b.manifestHeightM}, ${b.offCm} cm)`).join(', '));
const shoot = async (name, pos, target, fov) => {
  await D.setCamera({ pos, target, fov });
  await S.frames(4);
  await S.shot(name);
};
const span = (row.length - 1) * SPACING;
const cx = AT[0] + span / 2;
if (!crowdOnly) await shoot('lineup_row', [cx, 1.1, AT[2] + Math.max(8, span * 0.95)], [cx, 0.85, AT[2]], 36);
if (crowdOnly) {
  // only the crowd rows below
} else if (!P.count || P.count <= row.length) {
  for (const b of r.bodies.slice(0, row.length)) {
    const [x, y, z] = b.pos;
    // only this body and the pole of the view are shown (a view switch, nothing moves). Front: south of the body (it
    // faces +Z), level with 1 m so the whole 2 m pole fits; side: west of it
    await D.people('lineup', { solo: b.id, view: 'front' });
    await shoot(`lineup_${b.id}_front`, [x + 0.35, y + 1.0, z + close], [x + 0.35, y + 1.0, z], 45);
    await D.people('lineup', { solo: b.id, view: 'side' });
    await shoot(`lineup_${b.id}_side`, [x - close, y + 1.0, z - 0.2], [x, y + 1.0, z - 0.2], 45);
  }
  await D.people('lineup', { solo: '' });
} else {
  // cost probe: the row in view, then cleared
  await D.setCamera({ pos: [cx, 1.6, AT[2] + 14], target: [cx, 0.9, AT[2] - 10], fov: 50 });
  await S.frames(10);
  const on = await D.perf(1500);
  await D.people('lineup', { clear: true });
  await S.frames(10);
  const off = await D.perf(1500);
  out.cost = { people: r.count, on: { drawCalls: on.drawCalls, triangles: on.triangles, frameP50: on.frameMs?.p50, cpuMs: on.cpuMs }, off: { drawCalls: off.drawCalls, triangles: off.triangles, frameP50: off.frameMs?.p50, cpuMs: off.cpuMs } };
  S.log(`LINEUP COST ${r.count} raw bodies: draw calls ${on.drawCalls} (without ${off.drawCalls}), triangles ${on.triangles} (without ${off.triangles}), frame p50 ${on.frameMs?.p50} ms (without ${off.frameMs?.p50})`);
}
if (!P.keep && !crowdOnly) await D.people('lineup', { clear: true });
// P2-701: the built crowd bodies on the six poses. The sheet is made after the camera is set (the sim is held, so
// the detail level is chosen as the sheet is made)
// P2-702, P2-735: every row plays Mixamo clips only (owner 2026-11-29): the walk is walk_b
const posesOf = () => ['walk_b', 'jog', 'idle_a', 'sit_a', 'squat', 'wave'];
const CAT = [AT[0], AT[1], AT[2] - 10];
const CSP = 1.3;
const phase = P.phase ?? 0.3;
out.crowd = {};
for (const body of P.crowd || (P.bodyset ? [] : ['mh_male'])) {
  const POSES = posesOf(body);
  const WALK = POSES[0];
  const sheet = async (name, o, cam) => {
    await D.setCamera({ pos: cam[0], target: cam[1], fov: cam[2] || 40 });
    await S.frames(2);
    const s = await D.people('sheet', { at: CAT, body, phase, seed: 7, looks: P.looks, plain: P.plain ?? true, ...o });
    if (!s || s.error || !s.people) throw new Error(`sheet ${name}: ${JSON.stringify(s)}`);
    await S.frames(4);
    await S.shot(name);
    return s;
  };
  const cx = CAT[0] + CSP * 2.5;
  const front = await sheet(`crowd_${body}_poses_front`, { n: 6, cols: 6, spacing: CSP, clips: POSES, heading: 180, stools: true },
    [[cx, 1.2, CAT[2] + 6.4], [cx, 0.85, CAT[2]], 50]);
  await sheet(`crowd_${body}_poses_side`, { n: 6, cols: 6, spacing: CSP, clips: POSES, heading: 90, stools: true },
    [[cx, 1.2, CAT[2] + 6.4], [cx, 0.85, CAT[2]], 50]);
  const stand = await sheet(`crowd_${body}_stand_front`, { n: 1, clips: ['idle_a'], heading: 180 }, [[CAT[0], 1.0, CAT[2] + close], [CAT[0], 0.9, CAT[2]], 45]);
  await sheet(`crowd_${body}_stand_side`, { n: 1, clips: ['idle_a'], heading: 90 }, [[CAT[0], 1.0, CAT[2] + close], [CAT[0], 0.9, CAT[2]], 45]);
  await sheet(`crowd_${body}_walk_side`, { n: 1, clips: [WALK], heading: 90 }, [[CAT[0], 0.9, CAT[2] + close], [CAT[0], 0.8, CAT[2]], 45]);
  const info = front.info?.bodies?.[body] || {};
  const by = Object.fromEntries(front.people.map((p) => [p.clip, p]));
  const st = stand.people[0];
  const scale = st.height / (front.info?.bodies?.[body]?.restHeight || 1.729);
  const c = {
    lodTris: info.lodTris, lodTo: info.lodTo, clips: info.clips,
    walk: { clip: WALK, speed: by[WALK]?.speed, slidePct: Math.round((by[WALK]?.slide ?? 1) * 1000) / 10 },
    jog: { speed: by.jog?.speed, slidePct: Math.round((by.jog?.slide ?? 1) * 1000) / 10 },
    standFeetCm: (st.feet || []).map((f) => Math.round(f * scale * 1000) / 10), standHeight: st.height,
    sitSeat: by.sit_a?.seat, squatSeat: by.squat?.seat,
  };
  out.crowd[body] = c;
  S.log(`CROWD ${body}: levels ${JSON.stringify(c.lodTris)} triangles to ${JSON.stringify(c.lodTo)} m; ${WALK} own speed ${c.walk.speed} m/s, slide ${c.walk.slidePct}% at the planted ball; jog ${c.jog.speed} m/s, slide ${c.jog.slidePct}%; stand soles ${JSON.stringify(c.standFeetCm)} cm off the ground`);
  const lt = c.lodTris || [];
  if (!(lt[0] <= 26756 && lt[1] <= 3500 && lt[2] <= 1000)) problems.push(`${body}: levels ${JSON.stringify(lt)} triangles (26,756 / 3,500 / 1,000 or less)`);
  if (!(c.walk.slidePct < 5)) problems.push(`${body}: ${WALK} slides ${c.walk.slidePct}% at the planted ball (under 5)`);
  if (!(c.walk.speed > 0.5)) problems.push(`${body}: ${WALK} own speed ${c.walk.speed} m/s`);
  if (!(c.standFeetCm.length === 2 && c.standFeetCm.every((f) => Math.abs(f) <= 2))) problems.push(`${body}: stand soles ${JSON.stringify(c.standFeetCm)} cm off the ground (within 2)`);
}
// P2-702: the crowd body set. Every MakeHuman row (or the ids of `bodyset`) at its own rest height, plain grey, held at
// one phase: one sheet of every body on walk_b and idle_a gives the numbers (a walk's slide at the planted ball and own
// speed, both soles over the ground in the stand, the rest height against the row's Delhi range: bodies.json group and
// heights), then rows for the eye: crowd_bodyset_adults (the 12 delivered adults), crowd_bodyset_young (the kids and
// teens, the teens and kid_girl scaled to Delhi heights, with male and female for scale), crowd_bodyset_blends (each
// blend between its two sources) and crowd_bodyset_walk (the blends walking, side on).
// `node tools/characters/crowd_build.mjs --sheet` draws harness/reports/characters/mh_bodyset.jpg from these shots.
if (P.bodyset) {
  const BAT = [AT[0], AT[1], AT[2] - 24];
  const probe = await D.people('sheet', { at: BAT, body: 'mh_male', n: 1, clips: ['idle_a'], plain: true, rest: true });
  if (!probe || probe.error) throw new Error(`bodyset: ${JSON.stringify(probe)}`);
  // the plain rows (P2-703's dressed outfit rows, <row>_<outfit>, are checked by test_mh_dress.gd and dress_close)
  const all = Object.keys(probe.info?.bodies || {}).filter((id) => id.startsWith('mh_') && !/_o\d+[mf]$/.test(id));
  const ids = Array.isArray(P.bodyset) ? P.bodyset : all;
  const groups = probe.groups || {};
  const heights = probe.heights || {};
  const nums = await D.people('sheet', { at: BAT, bodies: ids, n: ids.length * 2, cols: ids.length * 2, spacing: 0.9, clips: [...ids.map(() => 'walk_b'), ...ids.map(() => 'idle_a')], phase, plain: true, rest: true, heading: 180 });
  if (!nums || nums.error) throw new Error(`bodyset numbers: ${JSON.stringify(nums)}`);
  const table = [];
  for (const id of ids) {
    const walk = nums.people.find((p) => p.body === id && p.clip === 'walk_b');
    const stand = nums.people.find((p) => p.body === id && p.clip === 'idle_a');
    const info = nums.info?.bodies?.[id] || {};
    const g = groups[id];
    const range = heights[g] || [];
    const row = {
      id, group: g, heightM: Math.round((info.restHeight || 0) * 1000) / 1000, range,
      lodTris: info.lodTris, walkSpeed: walk?.speed, slidePct: Math.round((walk?.slide ?? 1) * 1000) / 10,
      standFeetCm: (stand?.feet || []).map((f) => Math.round(f * 1000) / 10),
    };
    table.push(row);
    if (!(row.slidePct < 5)) problems.push(`${id}: walk_b slides ${row.slidePct}% at the planted ball (under 5)`);
    if (!(row.standFeetCm.length === 2 && row.standFeetCm.every((f) => Math.abs(f) <= 2))) problems.push(`${id}: stand soles ${JSON.stringify(row.standFeetCm)} cm off the ground (within 2)`);
    if (!(range.length === 2 && row.heightM >= range[0] && row.heightM <= range[1])) problems.push(`${id}: ${row.heightM} m tall, out of its ${g} range ${JSON.stringify(range)}`);
    const lt = row.lodTris || [];
    if (!(lt[0] <= 26756 && lt[1] <= 3500 && lt[2] <= 1000)) problems.push(`${id}: levels ${JSON.stringify(lt)} triangles (26,756 / 3,500 / 1,000 or less)`);
  }
  S.log('BODYSET body | group | height m | Delhi range | near/mid/far triangles | walk_b m/s | slide % | stand soles cm');
  for (const t of table) S.log(`BODYSET ${t.id} | ${t.group} | ${t.heightM} | ${t.range.join(' to ')} | ${(t.lodTris || []).join('/')} | ${t.walkSpeed} | ${t.slidePct} | ${t.standFeetCm.join(', ')}`);
  out.bodyset = table;
  const adults = ['male', 'female', 'male_middle', 'female_middle', 'male_old', 'female_old', 'male_heavy', 'female_heavy', 'male_thin', 'female_thin', 'male_muscle', 'female_muscle'].map((x) => `mh_${x}`).filter((x) => all.includes(x));
  const young = ['male', 'teen_boy', 'kid_boy', 'kid', 'kid_girl', 'teen_girl', 'female'].map((x) => `mh_${x}`).filter((x) => all.includes(x));
  const blends = [['male', 'mix_mf25', 'mix_mf75', 'female'], ['male', 'mix_male_heavy50', 'male_heavy'], ['male_middle', 'mix_middle_heavy', 'male_heavy'], ['female_old', 'mix_old_thin_f', 'female_thin'], ['male_old', 'mix_old_thin_m', 'male_thin']]
    .flat().map((x) => `mh_${x}`).filter((x) => all.includes(x));
  const row = async (name, list, clip, heading, gap) => {
    const sp = gap || 0.8;
    const span = (list.length - 1) * sp;
    const cx = BAT[0] + span / 2;
    const dist = Math.max(5, (span / 2 + 0.6) / Math.tan((18 * Math.PI) / 180));
    await D.setCamera({ pos: [cx, 1.0, BAT[2] + dist], target: [cx, 0.85, BAT[2]], fov: 36 });
    await S.frames(2);
    const s = await D.people('sheet', { at: BAT, bodies: list, n: list.length, cols: list.length, spacing: sp, clips: [clip], phase, plain: true, rest: true, heading });
    if (!s || s.error) throw new Error(`${name}: ${JSON.stringify(s)}`);
    await S.frames(4);
    await S.shot(name);
  };
  await row('crowd_bodyset_adults', adults, 'idle_a', 180);
  await row('crowd_bodyset_young', young, 'idle_a', 180);
  await row('crowd_bodyset_blends', blends, 'idle_a', 180, 0.85);
  await row('crowd_bodyset_walk', ids.filter((x) => x.startsWith('mh_mix_')), 'walk_b', 90, 1.0);
  // close, 3 m: a blend and a scaled teen, front, at the eye line
  for (const id of ['mh_mix_middle_heavy', 'mh_teen_girl'].filter((x) => all.includes(x))) {
    await D.setCamera({ pos: [BAT[0], 1.1, BAT[2] + close], target: [BAT[0], 0.95, BAT[2]], fov: 45 });
    await S.frames(2);
    await D.people('sheet', { at: BAT, bodies: [id], n: 1, clips: ['idle_a'], phase, plain: true, rest: true, heading: 180 });
    await S.frames(4);
    await S.shot(`crowd_bodyset_${id}_close`);
  }
}
// P2-703: `dress` [outfit row ids] (bodies dressed by tools/characters/mh_dress.mjs): each alone, painted from a look
// (seed 7), standing (idle_a), at its rest height; shots dress_close_<id>_front and _back at 1.5 m (fov 62, the whole
// body: the hems at the waist and ankle and the collar in one frame), the camera at hip height.
if (Array.isArray(P.dress)) {
  const DAT = [AT[0], AT[1], AT[2] - 40];
  const DIST = P.dressDist || 1.5;
  out.dress = [];
  for (const id of P.dress) {
    for (const [side, heading] of [['front', 180], ['back', 0]]) {
      await D.setCamera({ pos: [DAT[0], 0.9, DAT[2] + DIST], target: [DAT[0], 0.86, DAT[2]], fov: 62 });
      await S.frames(2);
      const s = await D.people('sheet', { at: DAT, bodies: [id], n: 1, clips: ['idle_a'], phase: P.phase ?? 0.3, rest: true, heading, seed: 7 });
      if (!s || s.error) { problems.push(`dress ${id}: ${JSON.stringify(s)}`); break; }
      await S.frames(4);
      await S.shot(`dress_close_${id}_${side}`);
      if (side === 'front') out.dress.push({ id, look: s.people?.[0]?.look, height: s.people?.[0]?.height });
    }
  }
  S.log('DRESS', out.dress.map((d) => `${d.id} look ${d.look} ${d.height} m`).join(', '));
}
if (!P.keep) await D.people('sheet', { clear: true });
await D.setCamera(null);
await D.hold({ release: true });
S.log('crowd_lineup', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
