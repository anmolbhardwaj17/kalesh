// P2-527: the visible running gear of the small platform cars (mono_fwd under hatch_mule, van_rwd under van_mule; the
// rig is picked by the chassis file, game/vehicles/platform/rig/rig.gd) in the car bay. For each car of params.cars
// (default hatch_mule, van_mule, suv_bichhoo): the rig's kinds (car('stats').kinds), the drawn hubs and springs against
// the physics at ride, with a 0.10 m block under the front left wheel and at full right lock (car('rig'): hub 3 mm,
// spring 5 mm, loaded tyres 5 mm), the budgets (one wheel 1,800 triangles, the gear without wheels 4,500, the bare
// chassis's draw calls 20 or less for a strut rig, 18 for the ladder rig), and the shots: the bare chassis from the pit
// (bay_under), the front and rear arches close (1.5 m, bare and with the body), the front at full lock, and the body's
// front, side and rear at 2 to 3 m. A front drive car has no prop shaft; the van keeps a short one.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const cars = P.cars || ['hatch_mule', 'van_mule', 'suv_bichhoo'];
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
// the car's frame (right +X, up +Y, back +Z, origin on the ground under it) from the bay_front view's eye and target
const frameOf = async () => {
  const v = await D.car('view', { name: 'bay_front' });
  const e = v.eye;
  const t = v.target;
  const fx = e[0] - t[0];
  const fz = e[2] - t[2];
  const n = Math.hypot(fx, fz);
  const fwd = [fx / n, fz / n]; // world xz of the car's -Z
  const foot = [t[0], t[1] - 0.5, t[2]];
  return {
    toCar: (p) => {
      const dx = p[0] - foot[0];
      const dz = p[2] - foot[2];
      // car +Z is back (-fwd); car +X is right: fwd rotated a quarter turn clockwise seen from above
      return [dx * -fwd[1] + dz * fwd[0], p[1] - foot[1], -(dx * fwd[0] + dz * fwd[1])];
    },
  };
};
const rigCheck = (tag, r) => {
  if (!(r.worst.hubMm <= 3)) problems.push(`${tag}: a drawn hub ${r.worst.hubMm} mm from the physics wheel (3 or less)`);
  if (!(r.worst.coilMm <= 5)) problems.push(`${tag}: a drawn spring ${r.worst.coilMm} mm off the physics length (5 or less)`);
  if (!(r.worst.tyreMm < 5)) problems.push(`${tag}: a loaded tyre ${r.worst.tyreMm} mm off the ground (under 5)`);
  return { hubMm: r.worst.hubMm, coilMm: r.worst.coilMm, tyreMm: r.worst.tyreMm, touching: r.wheelsTouching };
};
const shot = async (name, opts) => {
  await D.car('view', opts);
  await S.shot(name);
};
for (const id of cars) {
  const row = {};
  await D.vehicle('use', { id });
  let b = await D.car('block', { at: 'none' });
  row.ride = rigCheck(`${id} ride`, b.rig);
  const fr = await frameOf();
  const hub = (i) => fr.toCar(b.rig.wheels[i].drawnHub);
  const fl = hub(0);
  const rl = hub(2);
  row.hubsCarFrame = { fl: fl.map((x) => +x.toFixed(3)), rl: rl.map((x) => +x.toFixed(3)) };
  // the budgets and the kinds (bare chassis)
  await D.car('view', { name: 'bay_front34', body: false });
  const st = await D.car('stats');
  row.kinds = st.kinds;
  row.stats = { wheelTris: st.wheelTris, gearTris: st.gearTris, drawCalls: st.drawCalls, frameGearDrawCalls: st.frameGearDrawCalls, parts: st.parts };
  // the strut rigs carry the steering linkage (P2-530: rack ends, two tie rods): 23 draw calls, 5,100 gear triangles
  const strut = st.kinds && st.kinds.front === 'strut';
  const callCap = strut ? 23 : 18;
  const gearCap = strut ? 5100 : 4500;
  // an imported body's own wheels and calipers (the Bichhoo, P2-335) carry their own budget: its numbers are printed,
  // the code rig's budgets apply to the code wheels
  const budget = !(P.noBudget || ['suv_bichhoo']).includes(id);
  if (budget && !(st.wheelTris <= 1800)) problems.push(`${id}: one wheel ${st.wheelTris} triangles (1,800 or less)`);
  if (budget && !(st.gearTris <= gearCap)) problems.push(`${id}: the gear without wheels ${st.gearTris} triangles (${gearCap} or less)`);
  if (budget && !(st.drawCalls <= callCap)) problems.push(`${id}: the bare chassis ${st.drawCalls} draw calls (${callCap} or less)`);
  if (P.expect && P.expect[id]) {
    for (const [k, want] of Object.entries(P.expect[id])) {
      if (!st.kinds || st.kinds[k] !== want) problems.push(`${id}: rig ${k} is ${st.kinds && st.kinds[k]} (want ${want})`);
    }
  }
  S.log(`${id} rig`, { kinds: row.kinds, stats: row.stats, ride: row.ride });
  await S.shot(`p2527_${id}_bare_front34`);
  await shot(`p2527_${id}_bare_rear34`, { name: 'bay_rear34', body: false });
  await shot(`p2527_${id}_bare_under`, { name: 'bay_under', body: false });
  // the arches close: 1.5 m out and a little ahead of each left wheel, low, looking in at the hub
  const archF = { name: 'bay_wheel_fl', eye: [fl[0] - 1.25, 0.42, fl[2] - 0.75], target: [fl[0] + 0.35, fl[1] + 0.02, fl[2]], fov: 55 };
  const archR = { name: 'bay_wheel_fl', eye: [rl[0] - 1.25, 0.42, rl[2] + 0.75], target: [rl[0] + 0.35, rl[1] + 0.02, rl[2]], fov: 55 };
  // under the front and the rear axle from the pit, close (about 1 m)
  const underF = { name: 'bay_under', eye: [0.15, -0.3, fl[2] + 0.95], target: [-0.05, 0.3, fl[2] - 0.05], fov: 70 };
  const underR = { name: 'bay_under', eye: [0.15, -0.3, rl[2] - 0.95], target: [-0.05, 0.3, rl[2] + 0.05], fov: 70 };
  await shot(`p2527_${id}_bare_arch_f`, { ...archF, body: false });
  await shot(`p2527_${id}_bare_arch_r`, { ...archR, body: false });
  await shot(`p2527_${id}_bare_under_f`, { ...underF, body: false });
  await shot(`p2527_${id}_bare_under_r`, { ...underR, body: false });
  await shot(`p2527_${id}_arch_f`, { ...archF, body: true });
  await shot(`p2527_${id}_arch_r`, { ...archR, body: true });
  await shot(`p2527_${id}_under`, { name: 'bay_under', body: true });
  // the body close (criterion 4): front, side and rear at 2 to 3 m
  await shot(`p2527_${id}_close_front`, { name: 'bay_front', eye: [-0.6, 1.1, fl[2] - 2.6], target: [0, 0.6, fl[2]], fov: 55, body: true });
  await shot(`p2527_${id}_close_side`, { name: 'bay_side', eye: [-2.9, 1.1, 0.0], target: [0, 0.6, 0.0], fov: 60, body: true });
  await shot(`p2527_${id}_close_rear`, { name: 'bay_rear', eye: [0.6, 1.1, rl[2] + 2.6], target: [0, 0.6, rl[2]], fov: 55, body: true });
  // a 0.10 m block under the front left wheel (bump on that corner)
  b = await D.car('block', { at: 'fl', h: 0.1 });
  row.blockFl = rigCheck(`${id} block_fl`, b.rig);
  await shot(`p2527_${id}_bare_arch_f_block`, { ...archF, body: false });
  await D.car('block', { at: 'none' });
  // full right lock at rest (real input): the parts steer with the knuckle, nothing through the tyre
  D.input('steer', 1);
  await S.waitSim(1.5);
  const lock = await D.car('rig');
  row.lock = { ...rigCheck(`${id} lock`, lock), steerDeg: lock.wheels.slice(0, 2).map((w) => w.steerDeg) };
  await shot(`p2527_${id}_bare_lock`, { name: 'bay_front', body: false });
  await shot(`p2527_${id}_bare_under_f_lock`, { ...underF, body: false });
  D.input('steer', 0);
  await S.waitSim(1.0);
  sum[id] = row;
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
