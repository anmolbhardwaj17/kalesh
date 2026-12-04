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
// rig/crowd_bench/<id>.res since P2-943, weight 0 so only the sheet shows it) stands in a row through people('sheet', {body}) on the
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
// P2-707: `dressPose` <row id> stages that dressed row's 1.5 m front view (the dress shots' camera, its family's look
// from `dressLooks`, seed `dressSeed`, black hair in the sex's first style) and shoots nothing: the wear board views of
// harness/look_proof/poses.json
if (P.dressPose) {
  const DAT = [AT[0], AT[1], AT[2] - 40];
  const id = P.dressPose;
  const looks = P.dressLooks && P.dressLooks[id] ? { looks: [P.dressLooks[id]] } : {};
  const pin = { hair: [/female|girl/.test(id) ? 4 : 0], hairCol: [0] };
  await D.setCamera({ pos: [DAT[0], 0.9, DAT[2] + (P.dressDist || 1.5)], target: [DAT[0], 0.86, DAT[2]], fov: 62 });
  await S.frames(2);
  const s = await D.people('sheet', { at: DAT, bodies: [id], n: 1, clips: ['idle_a'], phase: P.phase ?? 0.3, rest: true, heading: 180, seed: P.dressSeed ?? 7, ...looks, ...pin });
  if (!s || s.error) problems.push(`dressPose ${id}: ${JSON.stringify(s)}`);
  await S.frames(4);
}
if (Array.isArray(P.dress)) {
  const DAT = [AT[0], AT[1], AT[2] - 40];
  // P2-707 round 2b: `dressDists` [m] shoots each row at every distance: 1.5 m as dress_close_<id>_<side>, any other
  // as dress_<d>m_<id>_<side> (the owner's view and its 3 m view)
  const DISTS = Array.isArray(P.dressDists) ? P.dressDists : [P.dressDist || 1.5];
  out.dress = [];
  for (const id of P.dress) for (const DIST of DISTS) {
    const tag = DIST === 1.5 ? 'dress_close' : `dress_${DIST}m`;
    // P2-712: `dressSides` [[name, heading]] (default front and back), `dressClip` and `phase` a pose other than the
    // idle (walk_c at 0.3 is mid stride: a kurta's slits open)
    for (const [side, heading] of (P.dressSides || [['front', 180], ['back', 0]])) {
      await D.setCamera({ pos: [DAT[0], 0.9 + Math.max(0, DIST - 1.5) * 0.2, DAT[2] + DIST], target: [DAT[0], 0.86, DAT[2]], fov: 62 });
      await S.frames(2);
      // P2-707: `dressLooks` {row id: look id} paints a family row in its family's look (wardrobe.json outfit `look`)
      const looks = P.dressLooks && P.dressLooks[id] ? { looks: [P.dressLooks[id]] } : {};
      // P2-715: `dressSway` true asks the sheet for the dupatta's sway at its hanging ends (people_probe.gd _sway)
      const s = await D.people('sheet', { at: DAT, bodies: [id], n: 1, clips: [P.dressClip || 'idle_a'], phase: P.phase ?? 0.3, rest: true, heading, seed: P.dressSeed ?? 7, ...looks, ...(P.dressSway ? { sway: true } : {}) });
      if (!s || s.error) { problems.push(`dress ${id}: ${JSON.stringify(s)}`); break; }
      await S.frames(4);
      await S.shot(`${tag}_${id}_${side}`);
      if (side === 'front' && DIST === DISTS[0]) {
        const sw = s.people?.[0]?.sway;
        out.dress.push({ id, look: s.people?.[0]?.look, height: s.people?.[0]?.height, ...(sw ? { sway: sw } : {}) });
        if (P.dressSway) {
          if (!sw || !sw.ends) problems.push(`dress ${id}: no dupatta sway read (${JSON.stringify(sw)})`);
          else if (sw.minCm < 2 || sw.maxCm > 6) problems.push(`dress ${id}: dupatta sway at its ends ${sw.minCm} to ${sw.maxCm} cm (2 to 6)`);
        }
      }
    }
  }
  S.log('DRESS', out.dress.map((d) => `${d.id} look ${d.look} ${d.height} m${d.sway ? ` dupatta sway at ${d.sway.ends} end points ${d.sway.minCm} to ${d.sway.maxCm} cm (rate ${d.sway.rate})` : ''}`).join(', '));
}
// P2-704: the skin (game/characters/skin.gdshaderinc). `skinSheet` true: for each of the eight tones of the dial
// (game/data/people/looks.json skinTones, measured in harness/design/reference/skin/tones.json) mh_male_o1m and
// mh_female_o1f side by side at 1.5 m, standing at one phase, no tan or blush, age 0.15: shots skin_tone_<i>; the cheek's
// screen point of each (projected from the camera) is answered for tools/characters/skin_tones.mjs, which reads the
// day shot's cheek luma against the swatch. Then the layers at 1.5 m: skin_age (mh_male_old_o1m at age 0 and 1),
// skin_tan (mh_male_o1m at tan 0 and 1: the forearm past the line darker, the band under the sleeve not), skin_blush
// (mh_female_o1f at blush 0 and 1, at 1 m on the faces). `skinCost` n (60): n dressed people in rows, the people GPU
// with the layers on and off (P2-738: the layers switched on one unchanged sheet, 12 pairs, the median of the
// differences, so three runs give the same pass or fail).
// P2-738: `skinHeading` (deg, default 180: the faces toward +Z, the camera south of them) turns the pair and the camera
// together: skin_tones_dusk uses 270 (the faces west, toward the golden hour's low west north west sun, the camera
// west of them), so the dusk read is a lit face, not a backlit one. `skinOnly` [tone indices] shoots only those tones;
// `pose` true leaves the sheet and the camera up and shoots nothing (a look proof view stages itself with it).
if (P.skinSheet) {
  const SAT = [AT[0], AT[1], AT[2] - 56];
  const VW = 1600, VH = 900;
  const project = (cam, w, fovDeg) => {
    const f = [cam[1][0] - cam[0][0], cam[1][1] - cam[0][1], cam[1][2] - cam[0][2]];
    const n = Math.hypot(...f); f[0] /= n; f[1] /= n; f[2] /= n;
    let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];
    const rn = Math.hypot(...r); r = r.map((v) => v / rn);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const d = [w[0] - cam[0][0], w[1] - cam[0][1], w[2] - cam[0][2]];
    const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    const t = Math.tan((fovDeg * Math.PI) / 360);
    const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t);
    const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
    return [Math.round(VW / 2 + (x * VH) / 2), Math.round(VH / 2 - (y * VH) / 2)];
  };
  const pair = ['mh_male_o1m', 'mh_female_o1f'];
  const GAP = 0.62;
  // the dusk run (skin_tones_dusk, P.skinTag 'dusk') writes its own shot names: skin_dusk_tone_<i>, skin_dusk_age, ...
  const tag = P.skinTag ? `skin_${P.skinTag}_` : 'skin_';
  // the standing clip (idle_a: no root drift, so the projected cheek points land on the face) turns mh_male_o1m's
  // head to his right: his body is turned back so both faces meet the camera and the sun alike (round 1 read his
  // cheek on the nose's side)
  // P2-762 round 3: both faces wear black hair in their sex's first style (a drawn grey on the young man read as an
  // elder beside the tone swatch)
  const CLIP = P.skinClip || 'idle_a';
  const TURNS = P.skinTurns || [-20, 0];
  out.skin = { tones: [], viewport: [VW, VH] };
  const probe = await D.people('sheet', { at: SAT, bodies: pair, n: 2, clips: [CLIP], phase: 0, rest: true });
  const hs = pair.map((b) => probe.info?.bodies?.[b]?.restHeight || 1.7);
  const face = (hs[0] * 0.935 + hs[1] * 0.935) / 2 - 0.06;
  const cx = SAT[0] + GAP / 2;
  // the pair side by side across the camera's view: along +X facing south (heading 180), or one north of the other
  // facing west (heading 270: the sheet's next row is 1.6 spacings north)
  const HEAD = P.skinHeading ?? 180;
  const west = HEAD === 270;
  const cz = SAT[2] - GAP / 2;
  const cam = west ? [[SAT[0] - 1.5, face, cz], [SAT[0], face - 0.05, cz]] : [[cx, face, SAT[2] + 1.5], [cx, face - 0.05, SAT[2]]];
  const sheetAt = { at: SAT, cols: west ? 1 : 2, spacing: west ? GAP / 1.6 : GAP, heading: HEAD };
  const FOV = 38;
  const only = P.skinOnly || [0, 1, 2, 3, 4, 5, 6, 7];
  for (const i of only) {
    const tone = i / 7;
    await D.setCamera({ pos: cam[0], target: cam[1], fov: FOV });
    await S.frames(2);
    // P2-762: the two cheek points in each body's rest, answered where the pose draws them (people_skin_probe.gd), so
    // the read follows the head in a walk (walk_c bobs and leans it; the rest point read the cheek off the face)
    const restPoints = hs.map((h) => [-1, 1].map((sd) => [sd * 0.045, h * 0.92 - 0.045, 0.08]));
    const s = await D.people('sheet', { ...sheetAt, bodies: pair, n: 2, clips: [CLIP], phase: P.skinPhase ?? 0, rest: true, turns: TURNS, skin: [[tone, 0.15, 0, 0]], restPoints, hair: [0, 4], hairCol: [0] });
    if (!s || s.error) { problems.push(`skin sheet: ${JSON.stringify(s)}`); break; }
    await S.frames(4);
    if (P.pose) break;
    await S.shot(`${tag}tone_${i}`);
    // both cheeks of each face and the face's middle at cheek height (skin_tones.mjs reads the lit cheek along the
    // band between them: the idle clip turns a head a little, so a projected point alone can land on the nose's side)
    // (each turned with its body: crowd_bodies.gd basis_of turns the model by PI - heading about up)
    const cheeks = s.people.map((pp, k) => {
      if (Array.isArray(pp.points) && pp.points.length === 2) return pp.points.map((w) => project(cam, w, FOV));
      const a = (-((HEAD - 180) + (TURNS[k % TURNS.length] || 0)) * Math.PI) / 180;
      return [-1, 1].map((sd) => {
        const lx = sd * 0.045, lz = 0.08;
        return project(cam, [pp.pos[0] + lx * Math.cos(a) + lz * Math.sin(a), pp.pos[1] + hs[k] * 0.92 - 0.045, pp.pos[2] - lx * Math.sin(a) + lz * Math.cos(a)], FOV);
      });
    });
    out.skin.tones.push({ i, tone, cheeks });
  }
  // the dusk run logs its own line (skin_tones.mjs reads both from one report)
  S.log(P.skinTag ? `SKIN ${P.skinTag.toUpperCase()} TONES` : 'SKIN TONES', JSON.stringify(out.skin.tones));
  const two = async (name, body, skins, camPos, camAt, fov) => {
    await D.setCamera({ pos: camPos, target: camAt, fov });
    await S.frames(2);
    const s = await D.people('sheet', { at: SAT, bodies: [body], n: 2, cols: 2, spacing: GAP, clips: [CLIP], phase: 0, rest: true, heading: 180, skin: skins });
    if (!s || s.error) problems.push(`${name}: ${JSON.stringify(s)}`);
    await S.frames(4);
    await S.shot(name);
  };
  const hm = probe.info?.bodies?.mh_male_old_o1m?.restHeight || 1.7;
  if (!P.pose) await two(`${tag}age`, 'mh_male_old_o1m', [[0.35, 0, 0, 0.2], [0.35, 1, 0, 0.2]], [cx, 1.45, SAT[2] + 1.5], [cx, 1.3, SAT[2]], 45);
  if (!P.pose) await two(`${tag}tan`, 'mh_male_o1m', [[0.3, 0.15, 0, 0.2], [0.3, 0.15, 1, 0.2]], [cx, 1.2, SAT[2] + 1.5], [cx, 1.15, SAT[2]], 50);
  if (!P.pose) await two(`${tag}blush`, 'mh_female_o1f', [[0.3, 0.15, 0.3, 0], [0.3, 0.15, 0.3, 1]], [cx, face, SAT[2] + 1.0], [cx, face - 0.03, SAT[2]], 55);
  out.skin.ageBodyHeight = hm;
}
// P2-705: the face parts (eyes, lashes, teeth, painted brows and lash line; tools/characters/mh_face.mjs). `faceSheet`
// true: each body of `faceBodies` (default the six of the acceptance) alone at 0.8 m, its face square to the camera,
// standing at one phase, mid tone: shots face_<body>. `faceEyes` true: the eye colour sheet, mh_female_o1f at 0.8 m in
// each of the five colours of looks.json eyeColours (people('sheet', {eyes})): shots face_eye_<i>. Then the levels:
// face_<body>_mid at 10 m and face_<body>_far at 45 m (the first body), where the painted brows and lash line carry the
// face and no part mesh is drawn.
if (P.faceSheet || P.faceEyes || P.facePose) {
  const FAT = [AT[0], AT[1], AT[2] - 84];
  const bodies = P.faceBodies || ['mh_male_o1m', 'mh_female_o1f', 'mh_kid_girl_o1f', 'mh_male_old_o1m', 'mh_female_middle_o1f', 'mh_teen_boy_o1m'];
  const CLIP = 'idle_a';
  const D08 = P.faceDist || 0.8;
  out.faces = [];
  // P2-762: the face views wear a pinned hair (black, the side parting or the braid by sex), so a hair colour or style
  // draw never moves the face board's compare
  const pinHair = (body) => ({ hair: [/female|girl/.test(body) ? 4 : 0], hairCol: [0] });
  const sheet = (body, extra) => D.people('sheet', { at: FAT, bodies: [body], n: 1, clips: [CLIP], phase: 0, rest: true, heading: 180, turns: [body.includes('_male') || body.includes('_boy') ? -20 : 0], skin: [[0.45, -1, 0.2, 0.3]], ...pinHair(body), ...extra });
  const shootFace = async (name, body, extra, dist, fov) => {
    // the camera goes up before the sheet that is shot: a held sim picks each person's level from the camera then
    const probe = await sheet(body, extra);
    if (!probe || probe.error) { problems.push(`${name}: ${JSON.stringify(probe)}`); return; }
    const h = probe.info?.bodies?.[body]?.restHeight || 1.7;
    const eye = h * 0.935 - 0.035;
    await D.setCamera({ pos: [FAT[0], eye + 0.01, FAT[2] + dist], target: [FAT[0], eye - 0.02, FAT[2]], fov });
    await S.frames(2);
    const s = await sheet(body, extra);
    if (!s || s.error) { problems.push(`${name}: ${JSON.stringify(s)}`); return; }
    await S.frames(6);
    await S.shot(name);
    out.faces.push({ name, body, restHeight: h, dist });
  };
  // `facePose` <body>: stage that body's 0.8 m face view and shoot nothing (the face board views of poses.json)
  if (P.facePose) {
    const probe = await sheet(P.facePose, {});
    const h = probe?.info?.bodies?.[P.facePose]?.restHeight || 1.7;
    const eye = h * 0.935 - 0.035;
    await D.setCamera({ pos: [FAT[0], eye + 0.01, FAT[2] + D08], target: [FAT[0], eye - 0.02, FAT[2]], fov: 30 });
    await S.frames(2);
    await sheet(P.facePose, {});
    await S.frames(4);
  }
  if (P.faceSheet && !P.facePose) {
    for (const b of bodies) await shootFace(`face_${b}`, b, {}, D08, 30);
    await shootFace(`face_${bodies[0]}_mid`, bodies[0], {}, 10, 30);
    await shootFace(`face_${bodies[0]}_far`, bodies[0], {}, 45, 30);
  }
  if (P.faceEyes && !P.facePose) {
    for (let i = 0; i < 5; i++) await shootFace(`face_eye_${i}`, 'mh_female_o1f', { eyes: [i] }, D08, 24);
  }
  if (!P.facePose) S.log('FACES', JSON.stringify(out.faces));
}
// P2-706: the hair (game/data/people/hair.json, crowd_hair.gdshader). `hairSheet` true: each body of `hairBodies`
// alone at 1.5 m (head and shoulders, fov 34), in each of its styles (`hairStyles` {body: [index...]}), seen front
// three quarters and from the back, walking (walk_c at phase 0.25) or standing (`hairClip`): shots
// hair_<tag>_<body>_<style>_<front|back>. `hairCols` true: mh_male_o1m in the side parting in each colour of
// looks.json hairColours: hair_<tag>_col_<i>. `hairGroup` true: 8 people of mixed bodies and drawn styles at 8 m and
// 1.5 m: hair_<tag>_group_8m and _group_1m5. `hairTag` names the light (day); `hairHeading` (180) turns the people and
// puts the camera before them (270: facing the golden hour sun).
if (P.hairSheet || P.hairCols || P.hairGroup) {
  const HAT = [AT[0], AT[1], AT[2] - 96];
  const tag = P.hairTag || 'day';
  const hd = P.hairHeading ?? 180;
  const rad = (hd * Math.PI) / 180;
  const face = [Math.sin(rad), -Math.cos(rad)];
  const side = [face[1], -face[0]];
  const clip = P.hairClip || 'walk_c';
  const phase = P.hairPhase ?? 0.25;
  const cam = (dist, eye, lookY, turn, fov) => {
    const a = (turn * Math.PI) / 180;
    const dx = face[0] * Math.cos(a) + side[0] * Math.sin(a);
    const dz = face[1] * Math.cos(a) + side[1] * Math.sin(a);
    return D.setCamera({ pos: [HAT[0] + dx * dist, eye, HAT[2] + dz * dist], target: [HAT[0], lookY, HAT[2]], fov });
  };
  out.hair = [];
  const one = async (name, body, extra, dist, turn, fov, yFrac) => {
    const probe = await D.people('sheet', { at: HAT, bodies: [body], n: 1, clips: [clip], phase, rest: true, heading: hd, seed: 7, ...extra });
    if (!probe || probe.error) { problems.push(`${name}: ${JSON.stringify(probe)}`); return; }
    const h = probe.info?.bodies?.[body]?.restHeight || 1.7;
    const y = h * (yFrac ?? 0.9);
    await cam(dist, y + 0.05, y, turn, fov);
    await S.frames(2);
    const s = await D.people('sheet', { at: HAT, bodies: [body], n: 1, clips: [clip], phase, rest: true, heading: hd, seed: 7, ...extra });
    if (!s || s.error) { problems.push(`${name}: ${JSON.stringify(s)}`); return; }
    await S.frames(6);
    await S.shot(name);
    out.hair.push({ name, body, look: s.people?.[0]?.look });
  };
  if (P.hairSheet) {
    const bodies = P.hairBodies || ['mh_male_o1m', 'mh_male_old_o1m', 'mh_female_o1f', 'mh_teen_girl_o1f', 'mh_kid_boy_o1m', 'mh_kid_girl_o1f'];
    const styles = P.hairStyles || { mh_male_o1m: [0, 1, 2], mh_male_old_o1m: [0], mh_female_o1f: [4, 5, 6, 7], mh_teen_girl_o1f: [4, 5, 6, 7], mh_kid_boy_o1m: [-1], mh_kid_girl_o1f: [-1] };
    for (const b of bodies) {
      for (const st of styles[b] || [-1]) {
        for (const [view, turn] of [['front', 35], ['back', 160]]) {
          await one(`hair_${tag}_${b}_${st < 0 ? 'kid' : st}_${view}`, b, { hair: [st], hairCol: [b.includes('_old') ? 3 : 0] }, P.hairDist || 1.5, turn, 34, 0.86);
        }
      }
    }
  }
  if (P.hairCols) {
    for (let i = 0; i < 6; i++) await one(`hair_${tag}_col_${i}`, 'mh_male_o1m', { hair: [0], hairCol: [i] }, 1.5, 35, 30, 0.9);
  }
  if (P.hairGroup) {
    const gb = ['mh_male_o1m', 'mh_female_o1f', 'mh_male_old_o1m', 'mh_female_old_o1f', 'mh_teen_girl_o1f', 'mh_teen_boy_o1m', 'mh_female_middle_o1f', 'mh_male_heavy_o1m'];
    // round 2: group_45m (fov 12) is the far level (no hair cards: the painted scalp), and group_8m_b the 8 m shot again
    // with the camera turned 0.02 degrees (3 mm): the alpha scissor's shimmer check compares the pair
    for (const [name, dist, fov] of [['group_8m', 8, 40], ['group_1m5', 1.5, 60], ['group_45m', 45, 12]]) {
      const extra = { bodies: gb, n: gb.length, clips: ['idle_a', 'walk_c', 'idle_b', 'walk_d'], cols: 4, spacing: 0.9 };
      await D.people('sheet', { at: [HAT[0] - 1.35, HAT[1], HAT[2] + 0.72], phase: 0.3, rest: true, heading: hd, seed: 11, ...extra });
      await cam(dist, 1.6, 1.3, 15, fov);
      await S.frames(2);
      const s = await D.people('sheet', { at: [HAT[0] - 1.35, HAT[1], HAT[2] + 0.72], phase: 0.3, rest: true, heading: hd, seed: 11, ...extra });
      if (!s || s.error) { problems.push(`${name}: ${JSON.stringify(s)}`); continue; }
      await S.frames(6);
      await S.shot(`hair_${tag}_${name}`);
      if (name === 'group_8m') {
        await cam(dist, 1.6, 1.3, 15.02, fov);
        await S.frames(6);
        await S.shot(`hair_${tag}_${name}_b`);
      }
      out.hair.push({ name, people: (s.people || []).map((p) => `${p.body} ${p.look} ${p.age}`) });
    }
  }
  S.log('HAIR', JSON.stringify(out.hair));
}
// P2-782: the face read (owner note mmx5o5jp1: "why people are do dark in game, plus so blurry"). `faceRead` true:
// mh_male_o1m and mh_female_o1f side by side (idle_a, sim held, no tan or blush), for each anti-aliasing mode of
// `faceAA` (game/render/anti_alias.gd modes through bench('worst', {aa}); [null] keeps the look's own), each light
// (`sun`: the faces toward +Z and the afternoon sun; `shade`: the faces north, the sun behind them, sky light only),
// each camera distance of `faceDists` (m, default [2, 5]) and each tone of `faceTones` (dial index 0 to 7): one shot
// face_<aa>_<light>_<d>m_tone_<i>, with the projected cheeks, face middle and chest point of each body logged as
// FACE READ. tools/characters/face_read.mjs reads the lit cheek's sRGB luma and the sharpness of a face and a cloth crop.
if (P.faceRead) {
  const VW = 1600, VH = 900;
  const FAT = [AT[0], AT[1], AT[2] - 56];
  const pair = ['mh_male_o1m', 'mh_female_o1f'];
  const GAP = 0.62;
  const FOV = P.faceFov || 38;
  const TURNS = [-20, 0];
  const probe = await D.people('sheet', { at: FAT, bodies: pair, n: 2, clips: ['idle_a'], phase: 0, rest: true });
  const hs = pair.map((b) => probe.info?.bodies?.[b]?.restHeight || 1.7);
  const proj = (cam, w) => {
    const f = [cam[1][0] - cam[0][0], cam[1][1] - cam[0][1], cam[1][2] - cam[0][2]];
    const n = Math.hypot(...f); f[0] /= n; f[1] /= n; f[2] /= n;
    let r = [-f[2], 0, f[0]];
    const rn = Math.hypot(...r); r = r.map((v) => v / rn);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const d = [w[0] - cam[0][0], w[1] - cam[0][1], w[2] - cam[0][2]];
    const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    const t = Math.tan((FOV * Math.PI) / 360);
    return [Math.round(VW / 2 + ((d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t) * VH) / 2), Math.round(VH / 2 - ((d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t) * VH) / 2)];
  };
  const reads = [];
  const modes = P.faceAA || [null];
  for (const aa of modes) {
    const aaTag = aa ? aa.replace(/[@.]/g, '') : 'look';
    if (aa) {
      const b = await D.bench('worst', { on: true, at: [FAT[0], FAT[2]], aa });
      S.log(`FACE AA ${aa}: ${JSON.stringify(b && b.aa)}`);
    }
    for (const [light, head] of [['sun', 180], ['shade', 0]]) {
      if (P.faceLights && !P.faceLights.includes(light)) continue;
      const fx = Math.sin((head * Math.PI) / 180), fz = -Math.cos((head * Math.PI) / 180);
      for (const dist of P.faceDists || [2, 5]) {
        for (const i of P.faceTones || [0, 1, 2, 3, 4, 5, 6, 7]) {
          const restPoints = hs.map((h) => [-1, 1].map((sd) => [sd * 0.045, h * 0.92 - 0.045, 0.08]));
          const ask = { at: FAT, cols: 2, spacing: GAP, heading: head, bodies: pair, n: 2, clips: ['idle_a'], phase: 0, rest: true, turns: TURNS, skin: [[i / 7, 0.15, 0, 0]], restPoints };
          const s = await D.people('sheet', ask);
          if (!s || s.error || !Array.isArray(s.people)) { problems.push(`face read sheet: ${JSON.stringify(s)}`); break; }
          const c = [0, 1, 2].map((k) => (s.people[0].pos[k] + s.people[1].pos[k]) / 2);
          const fy = c[1] + (hs[0] + hs[1]) / 2 * 0.935 - 0.06;
          const cam = [[c[0] + fx * dist, fy, c[2] + fz * dist], [c[0], fy - 0.05, c[2]]];
          await D.setCamera({ pos: cam[0], target: cam[1], fov: FOV });
          // temporal modes gather their history over still frames (the sim is held)
          await S.frames(aa || P.faceFrames ? (P.faceFrames || 24) : 8);
          const name = `face_${aaTag}_${light}_${dist}m_tone_${i}`;
          await S.shot(name);
          const people = s.people.map((pp, k) => {
            const cheeks = Array.isArray(pp.points) && pp.points.length === 2 ? pp.points.map((w) => proj(cam, w)) : [];
            const chest = proj(cam, [pp.pos[0] + fx * 0.11, pp.pos[1] + hs[k] * 0.74, pp.pos[2] + fz * 0.11]);
            const px = (0.16 / dist) / (2 * Math.tan((FOV * Math.PI) / 360)) * VH;
            return { body: pp.body, cheeks, chest, facePx: Math.round(px) };
          });
          reads.push({ name, aa: aa || 'look', light, dist, i, people });
        }
      }
    }
  }
  if (modes.some(Boolean)) await D.bench('worst', { on: false });
  S.log('FACE READ', JSON.stringify({ viewport: [VW, VH], fov: FOV, reads }));
  out.faceRead = { shots: reads.length };
}
if (P.skinCost) {
  const n = P.skinCost === true ? 60 : P.skinCost;
  const CAT2 = [AT[0], AT[1], AT[2] - 70];
  const cols = 10;
  await D.setCamera({ pos: [CAT2[0] + 4.5, 1.6, CAT2[2] + 6], target: [CAT2[0] + 4.5, 1.0, CAT2[2] - 6], fov: 60 });
  await S.frames(2);
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  // Metal gives no GPU time: a GPU ballast (bench('ballast'), calibrated to a 12 to 20 ms frame with the 3D off) keeps
  // the GPU the bottleneck, so the frame time difference is the people GPU difference (golden_pd01_people_cost.js)
  const next = (k, f) => {
    if (!(f > 0)) return Math.round(k * 1.5);
    if (f < 12) return Math.round(k * Math.min(3, Math.max(1.5, 15 / f)));
    if (f > 20) return Math.max(1, Math.round(k * (15 / f)));
    return null;
  };
  let bn = 1200;
  await D.bench('blank', { on: true });
  for (let i = 0; i < 6; i++) {
    await D.bench('ballast', { n: bn });
    await D.perf(300);
    const nn = next(bn, (await D.perf(700)).frameMs?.p50);
    if (nn == null) break;
    bn = nn;
  }
  await D.bench('blank', { on: false });
  const ga = [], gb = [], fa = [], fb = [];
  // the shared perf window (perfwindow.mjs): wait for a quiet machine, read the load through the pairs; a number from a
  // loaded or noisy window (the pairs' spread over the budget) is printed as not judged, neither pass nor fail (P2-738:
  // under verify --quick's parallel load the pairs spread 0.145 ms and read 0.082)
  const PW = window.__perfWindow || null;
  if (PW) await PW.waitQuiet();
  const loads = [];
  // one sheet for the whole probe (P2-738): the layers are switched on it (people('sheet', {keep, layers})), so every
  // window draws the same scene and only the skin's shader path differs; ABBA order cancels a slow drift of the clock
  await D.people('sheet', { at: CAT2, bodies: ['mh_male_o1m', 'mh_female_o1f'], n, cols, spacing: 1.0, clips: ['idle_a', 'walk_b'], seed: 7, rest: true, heading: 180, layers: 1 });
  await S.frames(10);
  await D.perf(600);
  const PAIRS = P.skinCostPairs || 12;
  for (let r = 0; r < PAIRS; r++) {
    for (const on of r % 2 ? [false, true] : [true, false]) {
      await D.people('sheet', { keep: true, layers: on ? 1 : 0 });
      await S.frames(4);
      await D.perf(250);
      const w = await D.perf(900);
      if (PW) loads.push(PW.load());
      (on ? fa : fb).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (on ? ga : gb).push(w.gpuMs.p50);
    }
  }
  await D.bench('ballast', { n: 0 });
  const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
  // Metal has no GPU timer (debug_perf.gd gpuNote): then the people GPU is the frame time difference under the ballast,
  // which keeps the GPU the bottleneck (as golden_pd01_people_cost.js reads it)
  const timer = ga.length === PAIRS && gb.length === PAIRS ? r3(median(ga.map((v, i) => v - gb[i]))) : null;
  const frame = r3(median(fa.map((v, i) => v - fb[i])));
  out.skinCost = { people: n, gpuMs: timer ?? frame, gpuFrom: timer != null ? 'gpu timer' : 'frame p50 under the ballast (no GPU timer on Metal)', gpuOn: ga.map(r3), gpuOff: gb.map(r3), frameMs: frame, frameOn: fa.map(r3), frameOff: fb.map(r3), ballastN: bn, pairs: PAIRS, diffs: fa.map((v, i) => r3(v - fb[i])), mad: r3(median(fa.map((v, i) => Math.abs(v - fb[i] - frame)))) };
  S.log(`SKIN COST ${n} people: people GPU with the layers on minus off ${out.skinCost.gpuMs} ms (${out.skinCost.gpuFrom}; ballast ${bn}; ${PAIRS} pairs, spread ${out.skinCost.mad}); frames on ${JSON.stringify(out.skinCost.frameOn)} off ${JSON.stringify(out.skinCost.frameOff)}`);
  const minMs = Math.min(...fa.map((v, i) => v - fb[i]));
  const win = PW ? PW.verdict({ loads, spread: out.skinCost.mad, minMs, budget: 0.05 }) : { clean: true, reasons: [] };
  const j = PW ? PW.judge({ ms: out.skinCost.gpuMs, budget: 0.05, clean: win.clean, label: `skin layers on ${n} people` }) : { level: out.skinCost.gpuMs <= 0.05 ? 'ok' : 'fail', message: `skin layers ${out.skinCost.gpuMs} ms` };
  out.skinCost.verdict = j.level;
  out.skinCost.window = { clean: win.clean, loadMax: win.loadMax, reasons: win.reasons };
  S.log(`SKIN COST verdict ${j.level}: ${j.message}${win.clean ? '' : ` (${win.reasons.join('; ')})`}`);
  if (j.level === 'fail') problems.push(`skin layers cost ${out.skinCost.gpuMs} ms people GPU on ${n} people (0.05 or less)`);
}
if (!P.keep && !P.pose && !P.facePose && !P.dressPose) await D.people('sheet', { clear: true });
if (!P.pose && !P.facePose && !P.dressPose) await D.setCamera(null);
await D.hold({ release: true });
S.log('crowd_lineup', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
