// P2-648: close views of one traffic body of a kind (VERIFY.md "Severity rule": 1 to 3 m and 10 m). The zone pd01
// runs (seed 7) from the golden street; the first moving agent of params.kind (default 'erick') within radiusM of the
// street is held still (the sim held, so it stands where it drove) and shot from the front, the side, the rear, a
// front three-quarter and 10 m off the side (on whichever side has no other body at the eye), the camera 1.4 m up (1.6 m at 10 m), looking at the body's middle.
// Shots <tag>_<view>. Prints the agent, its model and rider, and where each camera stood.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/traffic_body_close.js
//      --params '{"kind":"erick"}'
// params: {kind ('erick'), seed (7), radiusM (200), pickS (60), tag ('close_<kind>'), dist (2.6)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
const KIND = P.kind || 'erick';
const TAG = P.tag || `close_${KIND}`;
const R = P.radiusM || 200;
const DIST = P.dist || 2.6;

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
D.hud(false);
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
await S.waitSim(15);
let pick = null;
for (let k = 0; k < (P.pickS || 60) * 2 && !pick; k++) {
  const info = await D.traffic('info');
  pick = info.agents.find((a) => a.kind === KIND && a.speed > 1 && Math.hypot(a.pos[0] - HOME[0], a.pos[2] - HOME[2]) < R) || null;
  if (!pick) await S.waitSim(0.5);
}
if (!pick) return S.failed(`no moving ${KIND} within ${R} m of the golden street`);
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
const info = await D.traffic('info');
const a = info.agents.find((x) => x.id === pick.id) || pick;
S.log('agent', { id: a.id, kind: a.kind, model: a.model, rider: a.rider, pos: a.pos, head: a.head });
const [hx, hz] = a.head;
const lx = hz;
const lz = -hx;
const mid = [a.pos[0], a.pos[1] + 0.9, a.pos[2]];
// [name, metres along the heading, metres to the left, eye height, held to that side]
const VIEWS = [
  ['front', DIST + 1.4, 0, 1.4],
  // both sides, held to their side (a parked auto rank beside the lane is not a traffic body the clear check sees)
  ['side_l', 0, DIST + 0.6, 1.4, 1],
  ['side_r', 0, -(DIST + 0.6), 1.4, 1],
  ['rear', -(DIST + 1.4), 0, 1.4],
  ['front34', DIST + 0.6, -(DIST - 0.4), 1.5],
  ['side10_l', 1.5, 10, 1.6, 1],
  ['side10_r', 1.5, -10, 1.6, 1],
];
const where = {};
try {
  for (const [name, f, l, h, held] of VIEWS) {
    // the side with no other body within 2.5 m of the eye (the lane beside often has one)
    const at = (side) => [a.pos[0] + hx * f + lx * l * side, a.pos[1] + h, a.pos[2] + hz * f + lz * l * side];
    const clear = (e) => info.agents.every((o) => o.id === a.id || Math.hypot(o.pos[0] - e[0], o.pos[2] - e[2]) > 2.5);
    const eye = held || clear(at(1)) || !clear(at(-1)) ? at(1) : at(-1);
    await D.setCamera({ pos: eye, target: mid });
    await D.frames(6);
    where[name] = eye.map((v) => +v.toFixed(2));
    await S.shot(`${TAG}_${name}`);
  }
} finally {
  await D.hold({ release: true });
}
// (P2-308) the crowd riders on the seats (people on): how many, their rows, where and at what level
const riders = (await D.traffic('info')).riders || {};
return { ok: true, log: [JSON.stringify({ agent: { id: a.id, model: a.model, rider: a.rider }, where, riders: { n: riders.riders, parked: riders.parked, draws: (riders.crowd || {}).draws, triangles: (riders.crowd || {}).triangles, loadMsMax: riders.loadMsMax, rows: riders.rows, list: (riders.list || []).slice(0, 4), error: riders.error } })] };
