// P2-709: a walk among the golden street's people on their MakeHuman bodies, real inputs only (S.walk steers with
// debug.input; no teleport, no position write). Start: spawn pin pd01_auto_stand (in the auto at the M01 rank on the
// east kerb of Netaji Subhash Marg). F gets the player out; the player walks north along the east (fort side)
// footpath to the Red Fort crossing and west over it to the Chowk mouth (pd01_chowk_mouth_w). A shot every `everyM`
// (20 m) of the walk at the on-foot camera (p709_walk_<n>), with the people in view by body kind at each (people('view')
// byKind: standIn, grey, dressed; gap the ones in v1 wear v2 cannot dress yet). Fails on a stand-in or a grey body in
// view, on a walk that gets stuck, or with fewer than 5 shots. params: {everyM (20), gait ('walk')}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const EVERY = P.everyM ?? 20;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn?.pin !== 'pd01_auto_stand') return S.failed(`started at ${D.state().world.spawn?.pin}, not pd01_auto_stand`);
await D.hud(false);
await S.waitSim(3);
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the auto' });
D.input('enter_exit', 0);
await S.waitSim(1.0);
const me = D.state().player.pos;
// out past the front of the parked auto (it faces south), onto the east footpath between the rank and the Lal Qila
// ground fence (the people path kerb_e of zones.json pd01, world x = km x 1000 + about 624, z = -km y 1000 + 467), north
// along it to the crossing's north-east corner, then west over the Red Fort crossing into the Chowk mouth, stopping
// short of the bollard line (x 1316)
const pts = [me, [me[0] - 0.3, me[1], -4186.4], [1338.6, me[1], -4186.4], [1338.8, me[1], -4195], [1339.2, me[1], -4205], [1339.9, me[1], -4215],
  [1341.0, me[1], -4233], [1343.0, me[1], -4253], [1345.6, me[1], -4266], [1346.4, me[1], -4276], [1346.5, me[1], -4290], [1343.0, me[1], -4301], [1333.6, me[1], -4304], [1321.0, me[1], -4305]];
const problems = [];
const shots = [];
let next = EVERY;
let walked = { s: 0, length: 0, maxOffM: 0, simS: 0 };
try {
  walked = await S.walk(pts, {
  gait: P.gait || 'walk',
  stuckS: 25,
  maxOffM: 6,
  label: 'the east footpath to the Chowk mouth',
  onFrame: async (f) => {
    if (f.s < next) return;
    next += EVERY;
    const v = await D.people('view', { reach: 80 });
    const near = await D.people('view', { reach: 20 });
    const name = `p709_walk_${String(shots.length + 1).padStart(2, '0')}`;
    await S.shot(name);
    const row = { name, s: Math.round(f.s), pos: f.pos.map((x) => Math.round(x * 10) / 10), inView: v.count, near20: near.count, bodies: v.byKind || {}, gap: v.gap || 0 };
    shots.push(row);
    S.log(`WALK ${name} at ${row.s} m ${JSON.stringify(row.pos)}: ${v.count} people in view (${near.count} within 20 m), bodies ${JSON.stringify(row.bodies)}, in v1 wear ${row.gap}`);
    if ((row.bodies.standIn || 0) + (row.bodies.grey || 0) > 0) problems.push(`${name}: ${row.bodies.standIn || 0} stand-ins, ${row.bodies.grey || 0} grey bodies in view`);
  },
  });
} catch (e) {
  problems.push(String(e.message || e));
  // what stopped the walk: a shot and the people within 4 m
  const at = D.state().player.pos;
  const all = await D.people('info', { list: true });
  S.log('stuck near', (all.people || []).filter((q) => Math.hypot(q.pos[0] - at[0], q.pos[2] - at[2]) < 4).map((q) => `${q.where} ${q.pose} ${JSON.stringify(q.pos)}`));
  await S.shot('p709_walk_stuck');
}
S.log('walk', { s: walked.s, length: walked.length, maxOffM: walked.maxOffM, simS: walked.simS });
if (shots.length < 5) problems.push(`only ${shots.length} shots on the walk`);
if (D.state().player.mode !== 'foot') problems.push(`the player is not on foot at the end (${D.state().player.mode})`);
if (problems.length) return S.failed(problems.join('; '), { shots });
return S.ok({ walkM: Math.round(walked.length), shots });
