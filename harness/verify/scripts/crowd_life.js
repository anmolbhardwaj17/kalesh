// P2-730: the playback life of the crowd on the golden street, by day with traffic: stroll speeds and walk rates,
// idle cycles, the per-transition blends and the head and gaze layer (people('life'), game/ai/people_life.gd).
// 1. The camera stands in the view `view` (default pd01_market_fp_n, the market footpath north) at eye height; the
//    zone wakes by itself. Frames life_<tag>_<nnn> every 1/fps sim seconds for `secs` seconds (harness/bin/lifevideo.mjs
//    makes the street video from them; run once with tag before on the old code and once with tag after).
// 2. The player gets out of the car (enter_exit), is set down 2.6 m from a standing group near the view (a teleport,
//    as a player who walked there) and walks past it with the walk input (move_y); the shots life_<tag>_gaze_a and
//    _gaze_b look over the player's shoulder at the group: the heads turn toward the player.
// Prints LIFE (walkers' speed and rate spread, idles per stander, blends) and GAZE lines. Fails (with the life numbers
// present: the old code has none) when a cruising walker is outside 1.0 to 1.4 m/s or its rate outside 0.9 to 1.15,
// a stander that stood the whole run kept one idle, no head turned toward the player at the gaze beat, or the people
// tick p95 is over tickP95Us.
// P2-735: the close head turn: shots life_<tag>_gaze_close_a and _b at closeM metres from the person's head (default
// 2.2, the 1.5 to 3 m on-foot range) on the line to the player, with the player front right, then after the walk past; INVIEW
// counts the people in the camera's cone (70 degrees, 40 m) at this view and at each of `compare` (default
// pd01_market_fp_n), so a busier view is shown busier with a number.
// Params: tag ('after'), view ([x, z, heading, h]), secs (8), fps (10), tickP95Us (1000), closeM (2.2), compare.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.tag || 'after';
const [VX, VZ, VH, EYE] = P.view || [1306.5, -4187.8, 10, 1.7];
const secs = P.secs ?? 8;
const fps = P.fps ?? 10;
const problems = [];
const out = { tag };
// the old code has no people('life'): its error is an answer, not a failure
const lifeOf = async (o) => { try { return await D.people('life', o || {}); } catch (e) { return { error: String(e) }; } };
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
D.hud(false);
const rad = (VH * Math.PI) / 180;
const fx = Math.sin(rad);
const fz = -Math.cos(rad);
// to the view in the car (a teleport on foot onto ground still loading falls through it), then on foot
if (D.state().player.mode === 'foot') {
  D.input('enter_exit', 1);
  await S.until(() => D.state().player.mode === 'vehicle', { sim: 6, label: 'into the vehicle' });
  D.input('enter_exit', 0);
}
await D.teleport([VX - fx * 14, 0, VZ - fz * 14, rad]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 60, label: 'tiles attached' });
await S.waitSim(1);
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the vehicle' });
D.input('enter_exit', 0);
await S.waitSim(0.5);
const g = await D.stream('probe', { x: VX, z: VZ });
const y = g && g.hit ? g.colliderY : D.state().player.pos[1];
await D.setCamera({ pos: [VX, y + EYE, VZ], target: [VX + fx * 40, y + EYE + 0.5, VZ + fz * 40] });
let info = null;
await S.until(async () => { info = await D.people('info'); return info && info.ready; }, { sim: 40, label: 'the people zone is awake' });
await S.waitSim(4);
// P2-735: the people in a view's cone (70 degrees wide, 40 m deep) from the people list
const inView = (people, x, z, hdg) => {
  const r = (hdg * Math.PI) / 180;
  const f = [Math.sin(r), -Math.cos(r)];
  return people.filter((p) => {
    const dx = p.pos[0] - x;
    const dz = p.pos[2] - z;
    const d = Math.hypot(dx, dz);
    return d > 0.5 && d < 40 && (dx * f[0] + dz * f[1]) / d > Math.cos((35 * Math.PI) / 180);
  }).length;
};
{
  const all = (await D.people('info', { list: true })).people || [];
  const views = [['this view', VX, VZ, VH], ...(P.compare || [['pd01_market_fp_n', 1306.5, -4187.8, 10]])];
  out.inView = Object.fromEntries(views.map(([n, x, z, h]) => [n, inView(all, x, z, h)]));
  S.log(`INVIEW people in the camera cone (70 deg, 40 m) of ${all.length} alive: ${JSON.stringify(out.inView)}`);
}
const life0 = await lifeOf();
const hasLife = life0 && !life0.error && life0.walk;
const n = Math.round(secs * fps);
for (let k = 0; k < n; k++) {
  await S.shot(`life_${tag}_${String(k).padStart(3, '0')}`);
  await S.waitSim(1 / fps);
}
// a longer stretch for the idle cycles (an idle dwells 6 to 16 s), the camera still in the view
await S.waitSim(Math.max(0, 24 - secs));
const life = await lifeOf();
if (hasLife) {
  const w = life.walk;
  out.walk = w;
  out.idle = life.idle;
  out.blends = life.blends;
  S.log(`LIFE walk: ${w.cruising} cruising walkers, speed ${w.speed.min} to ${w.speed.max} m/s (median ${w.speed.median}), rate ${w.rate.min} to ${w.rate.max} of the clip; clips ${JSON.stringify(w.clips)}; outside 1.0 to 1.4 m/s ${w.outSpeed}, rate outside 0.9 to 1.15 ${w.outRate}`);
  S.log(`LIFE idle: ${life.idle.standers} standers, ${life.idle.switches} idle switches since the wake, standers with 2 or more idles played ${life.idle.cycled} of ${life.idle.eligible} that can cycle (longest without a switch ${life.idle.longestS} s); walkers' stand idles ${JSON.stringify(life.idle.walkerIdles)}`);
  S.log(`LIFE blends (s, smoothstep: the xfade_ease curve): ${JSON.stringify(life.blends)}; transitions ${JSON.stringify(life.transitions)}`);
  if (w.cruising < 5) problems.push(`only ${w.cruising} cruising walkers`);
  if (w.outSpeed > 0) problems.push(`${w.outSpeed} cruising walkers outside 1.0 to 1.4 m/s`);
  if (w.outRate > 0) problems.push(`${w.outRate} cruising walkers with a rate outside 0.9 to 1.15`);
  if (life.idle.eligible > 0 && life.idle.cycled < Math.ceil(life.idle.eligible * 0.5)) problems.push(`only ${life.idle.cycled} of ${life.idle.eligible} standers cycled their idles in 24 s`);
} else {
  S.log(`LIFE: no people('life') on this build (${JSON.stringify(life).slice(0, 120)})`);
}
// the gaze beat: the player set down in front of and to the right of a standing person in the open near the view (a
// teleport, as a player who walked there), then walking past in front of them with the walk input, right to left
const listed = await D.people('info', { list: true });
const open = (listed.people || []).filter((p) => p.kind === 'stand' && ['idle', 'wait', 'phone', 'listen', 'talk'].includes(p.pose)
  && Math.hypot(p.pos[0] - VX, p.pos[2] - VZ) < 30 && typeof p.heading === 'number');
const clear = async (p) => {
  const h = p.heading;
  const F = [Math.sin(h), -Math.cos(h)];
  const R = [Math.cos(h), Math.sin(h)];
  for (const [f, r] of [[2.2, 1.8], [4.2, 2.6]]) {
    const pr = await D.stream('probe', { x: p.pos[0] + F[0] * f + R[0] * r, z: p.pos[2] + F[1] * f + R[1] * r });
    if (!pr || !pr.hit || Math.abs(pr.colliderY - p.pos[1]) > 0.4) return false;
  }
  return true;
};
let t = null;
for (const p of open.sort((a, b) => Math.hypot(a.pos[0] - VX, a.pos[2] - VZ) - Math.hypot(b.pos[0] - VX, b.pos[2] - VZ))) {
  if (await clear(p)) { t = p; break; }
}
if (!t) problems.push('no standing person in the open within 30 m of the view for the gaze beat');
else {
  D.setCamera(null);
  const h = t.heading;
  const F = [Math.sin(h), -Math.cos(h)];
  const R = [Math.cos(h), Math.sin(h)];
  const head = [t.pos[0], t.pos[1] + 1.5, t.pos[2]];
  // the player front right of the person (about 40 degrees off its face), facing to the person's left to walk past
  await D.teleport([t.pos[0] + F[0] * 2.2 + R[0] * 1.8, 0, t.pos[2] + F[1] * 2.2 + R[1] * 1.8, h - Math.PI / 2]);
  await S.waitSim(3.0);
  await D.setCamera({ pos: [t.pos[0] + F[0] * 4.2 + R[0] * 2.6, t.pos[1] + 1.7, t.pos[2] + F[1] * 4.2 + R[1] * 2.6], target: head, fov: 50 });
  await S.frames(2);
  const ga = await lifeOf({ gaze: true });
  const ta = ((await D.people('info', { list: true })).people || []).find((p) => p.id === t.id) || {};
  await S.shot(`life_${tag}_gaze_a`);
  // P2-735: the same beat close, from in front of the face at closeM (1.5 to 3 m)
  const CM = P.closeM ?? 2.2;
  // on the line from the person to the player, CM from the head (the player stands behind the camera): what the
  // player sees of a head turned toward them, without a talk partner in front of the face
  const closeCam = async () => {
    const pp = D.state().player.pos;
    const d = Math.hypot(pp[0] - t.pos[0], pp[2] - t.pos[2]) || 1;
    const c = [t.pos[0] + ((pp[0] - t.pos[0]) / d) * CM, t.pos[2] + ((pp[2] - t.pos[2]) / d) * CM];
    await D.setCamera({ pos: [c[0], head[1] + 0.1, c[1]], target: [head[0], head[1] + 0.05, head[2]], fov: 40 });
    await S.frames(2);
    return Math.round(Math.hypot(c[0] - head[0], 0.1, c[1] - head[2]) * 100) / 100;
  };
  const dA = await closeCam();
  await S.shot(`life_${tag}_gaze_close_a`);
  D.setCamera(null);
  D.input('walk', true);
  D.input('move_y', 1);
  await S.waitSim(2.2);
  D.input('move_y', 0);
  D.input('walk', false);
  await S.waitSim(1.0);
  await D.setCamera({ pos: [t.pos[0] + F[0] * 4.2 - R[0] * 2.4, t.pos[1] + 1.7, t.pos[2] + F[1] * 4.2 - R[1] * 2.4], target: head, fov: 50 });
  await S.frames(2);
  const gb = await lifeOf({ gaze: true });
  const tb = ((await D.people('info', { list: true })).people || []).find((p) => p.id === t.id) || {};
  await S.shot(`life_${tag}_gaze_b`);
  const tb2 = ((await D.people('info', { list: true })).people || []).find((p) => p.id === t.id) || {};
  const dB = await closeCam();
  await S.shot(`life_${tag}_gaze_close_b`);
  S.log(`GAZE close shots at ${dA} m and ${dB} m from the head (1.5 to 3 m); head ${Math.round(((tb2.headYaw || 0) * 180) / Math.PI)} deg at ${tb2.gazeAt || 'ahead'} at the second`);
  D.setCamera(null);
  if (hasLife) {
    out.gaze = { a: ga.gaze, b: gb.gaze, person: { id: t.id, pose: t.pose, a: [ta.headYaw, ta.gazeAt], b: [tb.headYaw, tb.gazeAt] } };
    const deg = (v) => Math.round(((v || 0) * 180) / Math.PI);
    S.log(`GAZE the person ${t.id} (${t.pose}): head ${deg(ta.headYaw)} deg at ${ta.gazeAt || 'ahead'} with the player front right, ${deg(tb.headYaw)} deg at ${tb.gazeAt || 'ahead'} after the player walked past to its left`);
    S.log(`GAZE near the camera (24 m): ${ga.gaze.turned} heads turned of ${ga.gaze.near}, aimed at the player ${ga.gaze.byTarget.player || 0}, traffic ${ga.gaze.byTarget.traffic || 0}, a talker ${ga.gaze.byTarget.talker || 0} (moving vehicles read ${ga.gaze.traffic}); after the walk ${gb.gaze.turned} turned, player ${gb.gaze.byTarget.player || 0}, traffic ${gb.gaze.byTarget.traffic || 0}, talker ${gb.gaze.byTarget.talker || 0}; largest turn ${Math.max(ga.gaze.maxDeg, gb.gaze.maxDeg)} deg; life tick ${ga.gaze.us} us avg`);
    if ((ga.gaze.byTarget.player || 0) + (gb.gaze.byTarget.player || 0) < 1) problems.push('no head turned toward the player at the gaze beat');
  }
}
const pi = await D.people('info');
out.tickUs = pi.tickUs;
S.log(`LIFE people tick: avg ${pi.tickUs.avg} us, p95 ${pi.tickUs.p95} us, max ${pi.tickUs.max} us (budget p95 ${P.tickP95Us || 1000} us); alive ${pi.alive}`);
if (hasLife && pi.tickUs.p95 > (P.tickP95Us || 1000)) problems.push(`people tick p95 ${pi.tickUs.p95} us over ${P.tickP95Us || 1000}`);
if (problems.length) return S.failed(problems.join('; '));
return S.ok(out);
