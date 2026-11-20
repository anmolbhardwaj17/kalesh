// P2-292: the golden street's traffic is solid. The zone pd01 runs (seed 7); real inputs only after the staging
// teleports.
//   1. The car: when the crossing's red holds a queue with at least 8 s left, the player's car is put 14 m behind the
//      last car or auto of a queue, on its lane and facing it (a clear spot: no traffic body within 7 m), and driven at
//      it with throttle and steer (S.drive, 22 km/h). It must stop against the queued vehicle: the drive gets stuck
//      behind it, the player's collision box touches the vehicle's box (contacts) and is never more than 0.15 m inside
//      it (traffic('solid') depthM, every frame), and the car's middle never passes the vehicle's rear.
//   2. On foot: out of the car (F), the player is put 2 m off a parked auto of the stand rank and walks at its middle
//      (S.walk, jog). The walk must get stuck at the auto with the capsule never more than 0.1 m inside its box.
// Shots golden_pd01_solid_car (at the contact, the chase camera) and golden_pd01_solid_foot (at the auto, the on-foot
// camera). params: {seed}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const HOME = [1261.6, 0, -4161.3];
// the auto stand on the fort side of the street (GOLDEN_STREET.md section 7 view pd01_stand looks along it)
const STAND = [1338.5, -4196.0];
const problems = [];
const out = {};
const need = (ok, text) => { if (!ok) problems.push(text); };
const yawVec = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
// a point in a box's own frame: [along its front, to its right]
const local = (box, x, z) => {
  const [fx, fz] = yawVec(box.yaw);
  const dx = x - box.pos[0];
  const dz = z - box.pos[2];
  return [dx * fx + dz * fz, dx * -fz + dz * fx];
};

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 40, label: 'tiles attached at the golden street' });
if (D.state().player.mode !== 'vehicle') return S.failed(`the player starts ${D.state().player.mode}, not in a vehicle`);
await D.vehicle('use', { id: 'car' });
const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone) return S.failed('the zone pd01 did not start');
await S.waitSim(20);

// ---------------------------------------------------------------- 1. the car into a queue
let target = null;
for (let k = 0; k < 120 && !target; k++) {
  await S.waitSim(0.5);
  const sg = await D.traffic('signals');
  const groups = sg.signals.flatMap((s) => Object.values(s.groups));
  const info = await D.traffic('info');
  for (const a of info.agents) {
    if (!a.held || a.speed > 0.05 || !['car', 'auto'].includes(a.kind)) continue;
    // the red must hold it a while yet (every red group with 8 s or more left)
    if (!groups.some((g) => g.aspect === 'red' && g.left >= 9)) continue;
    const sol = await D.traffic('solid', { at: [a.pos[0], a.pos[2]], r: 2.5 });
    const box = sol.boxes.filter((b) => b.moving).sort((p, q) => Math.hypot(p.pos[0] - a.pos[0], p.pos[2] - a.pos[2]) - Math.hypot(q.pos[0] - a.pos[0], q.pos[2] - a.pos[2]))[0];
    if (!box) continue;
    const [fx, fz] = yawVec(box.yaw);
    const spot = [box.pos[0] - fx * 14, box.pos[2] - fz * 14];
    // nobody stands on the spot or between it and the queued vehicle
    const clear = info.agents.every((b) => b.id === a.id || (Math.hypot(b.pos[0] - spot[0], b.pos[2] - spot[1]) > 7 && !(local(box, b.pos[0], b.pos[2])[0] < -1 && local(box, b.pos[0], b.pos[2])[0] > -14 && Math.abs(local(box, b.pos[0], b.pos[2])[1]) < 1.8)));
    if (!clear) continue;
    target = { id: a.id, kind: a.kind, box, spot };
    break;
  }
}
if (!target) return S.failed('no car or auto stood in a red queue with a clear spot behind it in 60 s');
S.log('queued target', target);
await D.teleport([target.spot[0], 0, target.spot[1], (target.box.yaw * Math.PI) / 180]);
await S.waitSim(0.5);
const [fx, fz] = yawVec(target.box.yaw);
const goal = [target.box.pos[0] + fx * 8, target.box.pos[1], target.box.pos[2] + fz * 8];
let carDeep = 0;
let carContacts = 0;
let carPast = -99;
let carShot = false;
let carErr = '';
try {
  await S.drive([D.state().player.pos, goal], {
    kmh: 22, stuckS: 2.5, maxOffM: 4, label: 'into the queue', stop: false,
    onFrame: async (f) => {
      const sol = await D.traffic('solid', { r: 8 });
      carDeep = Math.max(carDeep, sol.depthM);
      carContacts += sol.contacts > 0 ? 1 : 0;
      // the car's middle along the queued vehicle's length (its rear is at -half length)
      carPast = Math.max(carPast, local(target.box, f.pos[0], f.pos[2])[0]);
      if (!carShot && sol.contacts > 0) { carShot = true; await S.shot('golden_pd01_solid_car'); }
    },
  });
} catch (e) { carErr = String(e.message || e); }
const after = (await D.traffic('info')).agents.find((a) => a.id === target.id);
out.car = { stuckAt: carErr, deepestM: carDeep, contactFrames: carContacts, middleAlongM: Math.round(carPast * 100) / 100, rearM: -target.box.half[2], target: after ? after.pos : null };
S.log('car', out.car);
need(/stuck/.test(carErr), `the car was not stopped by the queued ${target.kind} (${carErr || 'it drove through'})`);
need(carContacts > 0, 'the car never touched the queued vehicle');
need(carDeep <= 0.15, `the car went ${carDeep} m inside the queued vehicle (0.15 at most)`);
need(carPast < -target.box.half[2], `the car's middle reached ${out.car.middleAlongM} m along the queued vehicle (its rear is at ${-target.box.half[2]})`);
if (!carShot) await S.shot('golden_pd01_solid_car');
D.input('throttle', 0);

// ---------------------------------------------------------------- 2. on foot into a parked auto
await S.press('enter_exit', 1, 0.1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the car' });
await S.waitSim(0.5);
const rank = await D.traffic('solid', { at: STAND, r: 14 });
const autos = rank.boxes.filter((b) => !b.moving && b.half[2] > 1.0 && b.half[2] < 1.6 && b.half[0] < 0.8);
if (!autos.length) return S.failed(`no parked auto box at the stand (${rank.boxes.length} boxes there)`);
let from = null;
let auto = null;
for (const b of autos) {
  for (let k = 0; k < 8 && !from; k++) {
    const yaw = b.yaw + k * 45;
    const [dx, dz] = yawVec(yaw);
    const reach = Math.abs(Math.cos((k * Math.PI) / 4)) * b.half[2] + Math.abs(Math.sin((k * Math.PI) / 4)) * b.half[0] + 2.0;
    const p = [b.pos[0] + dx * reach, b.pos[2] + dz * reach];
    const free = await D.traffic('solid', { at: p, r: 0.9 });
    const g = await D.stream('probe', { x: p[0], z: p[1] });
    if (free.boxes.length === 0 && g && g.hit && Math.abs(g.colliderY - (b.pos[1] - b.half[1] - 0.12)) < 0.4) { from = [p[0], g.colliderY, p[1]]; auto = b; }
  }
  if (from) break;
}
if (!from) return S.failed('no free footpath spot 2 m from any parked auto of the stand');
S.log('auto', { auto, from });
await D.teleport([from[0], from[1], from[2]]);
await S.waitSim(0.6);
let footDeep = 0;
let footErr = '';
let footShot = false;
let minInside = 99;
try {
  await S.walk([D.state().player.pos, [auto.pos[0], auto.pos[1], auto.pos[2]]], {
    gait: 'jog', stuckS: 2, maxOffM: 2.5, label: 'into the parked auto',
    onFrame: async (f) => {
      const sol = await D.traffic('solid', { r: 4 });
      footDeep = Math.max(footDeep, sol.depthM);
      const [u, v] = local(auto, f.pos[0], f.pos[2]);
      // how far the walker's middle is outside the box (negative: inside)
      minInside = Math.min(minInside, Math.max(Math.abs(u) - auto.half[2], Math.abs(v) - auto.half[0]));
      if (!footShot && sol.contacts > 0) { footShot = true; await S.waitSim(0.3); await S.shot('golden_pd01_solid_foot'); }
    },
  });
} catch (e) { footErr = String(e.message || e); }
out.foot = { stuckAt: footErr, deepestM: footDeep, middleOutsideM: Math.round(minInside * 100) / 100, auto: { pos: auto.pos, yaw: auto.yaw, half: auto.half } };
S.log('foot', out.foot);
need(/stuck/.test(footErr), `the walker was not stopped by the parked auto (${footErr || 'walked through'})`);
need(footDeep <= 0.1, `the walker went ${footDeep} m inside the parked auto (0.1 at most)`);
need(minInside >= 0.15, `the walker's middle came ${out.foot.middleOutsideM} m from the auto's box (want the capsule's radius, 0.15 or more)`);
if (!footShot) await S.shot('golden_pd01_solid_foot');
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
