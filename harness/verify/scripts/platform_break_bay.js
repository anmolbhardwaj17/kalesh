// P2-337 and P2-338: the breaking parts and the wheel damage's unit shots in the car bay (load('carbay'), the car
// staged as platform_dents stages it; nothing moves the car). car('hit') takes the path a contact takes (car_damage.gd
// hit) with a hit in the car's Lean frame, aimed at a part's box from car('breaks', {boxes}).
// A. Glass (P2-337 #3): the right front door pane hit at 25 km/h cracks, its crack starting at the hit point (shot
//    p2337_glass_cracked_bay_cabin); hit again it is gone with one burst of 24 shards or fewer
//    (p2337_glass_gone_bay_cabin); the windscreen hit twice cracks and stays, two cracks each at its own point
//    (p2337_screen_bay_front, p2337_screen_close).
// B. Limits (P2-337 #4): 13 loose pieces keep 12 (the oldest removed), each fades and is gone after 30 s; after
//    repair() no part is apart and the car is back to its merged draw calls; the hanging step's cost (printed).
// C. Saved (P2-337 #5): two 50 km/h nose hits (the bumper hangs, a head lamp dead), bay_front34 kept, damage_state(),
//    the bay reloaded with a fresh car, apply_damage_state(): bay_front34 differs in under 0.5 percent of its pixels.
// D. A bent wheel (P2-338 #4, #2): a 70 km/h hit at the front left wheel bends its camber 6 degrees and punctures it:
//    the drawn wheel leans 5 to 7 degrees (car('wheels') leanDeg) in bay_front, no rig part crosses the tyre (the arms'
//    and coil's vertices inside it no more than the stock car's), the corner 30 to 40 mm lower, the tyre drawn flat
//    (p2338_wheel_bay_front, p2338_wheel_bay_side, p2338_wheel_close).
// params: {car (suv_bichhoo), only (['glass', 'limits', 'saved', 'wheel'])}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const want = P.only || ['glass', 'limits', 'saved', 'wheel'];
const problems = [];
const sum = { car: CAR };
const stage = async () => {
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: 15.5, pin: true });
  const use = await D.vehicle('use', { id: CAR });
  if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}`);
  await D.car('block', { at: 'none' });
  await S.waitSim(2.0);
};
const shot = async (name, view, eye, target, fov) => {
  if (eye) await D.car('view', { name: view || 'bay_front', body: true, eye, target, fov });
  else await D.car('view', { name: view, body: true });
  await D.frames(4);
  await S.shot(name);
};
const add = (a, b) => a.map((x, i) => x + b[i]);
await stage();
const calls0 = (await D.car('breaks')).stats.bodyDrawCalls;
const B = (await D.car('breaks', { boxes: true })).boxes;

if (want.includes('glass')) {
  const pane = B.glass_door_fr;
  const at = add(pane.c, [0, -0.06, 0.12]);
  await D.car('hit', { at, dir: [-1, 0, 0], kmh: 25 });
  let br = await D.car('breaks');
  const cr = br.cracks.find((k) => k.part === 'glass_door_fr');
  const st1 = br.parts.glass_door_fr && br.parts.glass_door_fr.state;
  const crackOffMm = cr ? +(Math.hypot(cr.p[0] - at[0], cr.p[1] - at[1], cr.p[2] - at[2]) * 1000).toFixed(1) : null;
  await shot('p2337_glass_cracked_bay_cabin', 'bay_cabin');
  await shot('p2337_glass_cracked_close', 'bay_front', [2.2, 1.35, at[2] + 0.4], [at[0], at[1], at[2]], 45);
  await D.car('hit', { at, dir: [-1, 0, 0], kmh: 25 });
  await S.waitSim(0.25);
  const burst = (await D.car('breaks')).shards;
  await shot('p2337_glass_burst_bay_cabin', 'bay_cabin');
  await S.waitSim(1.5);
  br = await D.car('breaks');
  const st2 = br.parts.glass_door_fr && br.parts.glass_door_fr.state;
  await shot('p2337_glass_gone_bay_cabin', 'bay_cabin');
  const sc = B.glass_screen;
  const s1 = add(sc.c, [-0.3, 0.02, 0]);
  const s2 = add(sc.c, [0.25, -0.08, 0]);
  await D.car('hit', { at: s1, dir: [0, -0.4, 1], kmh: 16 });
  await D.car('hit', { at: s2, dir: [0, -0.4, 1], kmh: 16 });
  br = await D.car('breaks');
  const scr = br.cracks.filter((k) => k.part === 'glass_screen');
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.002;
  sum.glass = { door: [st1, st2], crackOffMm, screen: br.parts.glass_screen, screenCracks: scr.length, screenAtHits: [s1, s2].map((q) => scr.some((k) => near(k.p, q))),
    shards: burst };
  S.log('glass', sum.glass);
  if (st1 !== 'cracked') problems.push(`the door pane hit is ${st1}, not cracked`);
  if (!(crackOffMm != null && crackOffMm < 2)) problems.push(`the pane's crack starts ${crackOffMm} mm from the hit point`);
  if (st2 !== 'gone') problems.push(`the door pane hit again is ${st2}, not gone`);
  if (!(burst && burst.length === 1 && burst[0] > 0 && burst[0] <= 24)) problems.push(`the pane's burst is ${JSON.stringify(burst)} (want one burst of 1 to 24 shards)`);
  if (!(br.parts.glass_screen && br.parts.glass_screen.state === 'cracked')) problems.push('the windscreen is not cracked and in place');
  if (!sum.glass.screenAtHits.every(Boolean)) problems.push(`the windscreen's cracks do not start at the hit points (${JSON.stringify(scr)})`);
  await shot('p2337_screen_bay_front', 'bay_front');
  await shot('p2337_screen_close', 'bay_front', [-0.2, 1.6, -3.4], [s1[0] * 0.5, s1[1], s1[2]], 40);
  await D.car('repair');
  await S.waitSim(0.5);
}

if (want.includes('limits')) {
  const r = await D.car('debris', { spawn: 13 });
  sum.limits = { spawned: r.spawned, count: r.count, max: r.max, capped: r.capped };
  if (!(r.count === 12)) problems.push(`13 loose pieces keep ${r.count} (want 12)`);
  await S.waitSim(29.5);
  const r1 = await D.car('debris');
  await S.waitSim(1.0);
  const r2 = await D.car('debris');
  sum.limits.at29s = r1.count;
  sum.limits.at31s = r2.count;
  if (!(r1.count === 12 && r2.count === 0)) problems.push(`the pieces are not gone after 30 s (${r1.count} at 29.5 s, ${r2.count} at 30.5 s)`);
  S.log('limits', sum.limits);
}

if (want.includes('saved')) {
  await D.car('repair');
  const bf = B.bumper_f;
  const nose = [bf.c[0] - 0.05, bf.c[1] - bf.size[1] * 0.2, bf.c[2] - bf.size[2] * 0.5];
  await D.car('hit', { at: nose, dir: [0, 0, 1], kmh: 50, spread: 0.35 });
  await D.car('hit', { at: nose, dir: [0, 0, 1], kmh: 50, spread: 0.35 });
  await S.waitSim(4.0);
  const br = await D.car('breaks');
  sum.saved = { bumper: br.parts.bumper_f, hanging: br.hanging.bumper_f, lamps: [br.parts.lamp_head_l, br.parts.lamp_head_r].map((p) => p && p.state), cost: br.cost };
  if (!(br.hanging.bumper_f)) problems.push('the saved car has no hanging bumper');
  if (!sum.saved.lamps.includes('dead')) problems.push(`the saved car has no dead lamp (${sum.saved.lamps})`);
  if (!(br.cost.mathUsPerTick < 10)) problems.push(`the hanging part maths costs ${br.cost.mathUsPerTick} us a tick (want under 10)`);
  // the smoke (P2-338: two nose hits at 50 leave the engine smoking grey) is particles in motion: off for the still
  // comparison, in both frames
  await D.car('smoke', { fx: 0 });
  await S.waitSim(3.0);
  await shot('p2337_saved_bay_front34', 'bay_front34');
  await D.frames(4);
  await D.car('frame', { keep: 'saved' });
  const stt = await D.car('dstate');
  await stage();
  const ap = await D.car('dapply', { state: stt.state });
  await D.car('smoke', { fx: 0 });
  await S.waitSim(3.0);
  await D.car('view', { name: 'bay_front34', body: true });
  await D.frames(6);
  const diff = await D.car('frame', { diff: 'saved' });
  await S.shot('p2337_saved_bay_front34_loaded');
  const br2 = await D.car('breaks');
  sum.saved.packedBytes = stt.packedBytes;
  sum.saved.diff = diff;
  sum.saved.loaded = { hanging: br2.hanging.bumper_f, lamps: [br2.parts.lamp_head_l, br2.parts.lamp_head_r].map((p) => p && p.state) };
  S.log('saved', sum.saved);
  if (!(stt.packedBytes < 400)) problems.push(`the packed state is ${stt.packedBytes} bytes (want under 400)`);
  if (!(diff && diff.pct8 < 0.5)) problems.push(`bay_front34 after the load differs in ${diff && diff.pct8} percent of its pixels (want under 0.5)`);
  if (ap && ap.error) problems.push(`dapply: ${ap.error}`);
  // the night: the dead lamp dark, its spot off
  await D.car('smoke', { fx: -1 });
  await D.timeOfDay({ hour: 21.0, pin: true });
  await shot('p2337_saved_night_bay_front', 'bay_front');
  sum.saved.pool = (await D.car('breaks')).pool;
  await D.timeOfDay({ hour: 15.5, pin: true });
  await D.car('repair');
  await S.waitSim(0.5);
  const after = await D.car('breaks');
  sum.repaired = { apart: after.apart, gone: after.gone, bodyDrawCalls: after.stats.bodyDrawCalls, stock: calls0 };
  if (after.apart.length || after.stats.bodyDrawCalls !== calls0) problems.push(`after repair ${after.apart.length} parts apart, ${after.stats.bodyDrawCalls} body draw calls (stock ${calls0})`);
}

if (want.includes('wheel')) {
  await D.car('repair');
  await S.waitSim(1.0);
  const w0 = await D.car('wheels');
  const hub = w0.wheels[0].hub;
  await D.car('hit', { at: [hub[0] - 0.12, hub[1] + 0.05, hub[2] + 0.05], dir: [1, 0, 0], kmh: 70, spread: 0.1 });
  await S.waitSim(3.0);
  const w1 = await D.car('wheels');
  const r = w1.wheels[0];
  sum.wheel = { camberDeg: r.camberDeg, toeDeg: r.toeDeg, flat: r.flat, leanDeg: r.leanDeg, crossVerts: [w0.wheels[0].crossVerts, r.crossVerts],
    bodyCrossVerts: [w0.wheels[0].bodyCrossVerts, r.bodyCrossVerts], cornerDropMm: +((w0.wheels[0].cornerM - r.cornerM) * 1000).toFixed(1) };
  S.log('wheel', sum.wheel);
  if (!(Math.abs(r.camberDeg - 6) < 0.05)) problems.push(`the 70 km/h hit bent the camber ${r.camberDeg} degrees (want 6)`);
  if (!(Math.abs(r.leanDeg) >= 5 && Math.abs(r.leanDeg) <= 7)) problems.push(`the wheel leans ${r.leanDeg} degrees (want 5 to 7)`);
  if (r.crossVerts > w0.wheels[0].crossVerts) problems.push(`${r.crossVerts} rig vertices inside the leaning tyre (stock ${w0.wheels[0].crossVerts})`);
  if (!r.flat) problems.push('the tyre is not flat');
  if (!(sum.wheel.cornerDropMm >= 30 && sum.wheel.cornerDropMm <= 40)) problems.push(`the flat corner sits ${sum.wheel.cornerDropMm} mm lower (want 30 to 40)`);
  await shot('p2338_wheel_bay_front', 'bay_front');
  await shot('p2338_wheel_bay_side', 'bay_side');
  await shot('p2338_wheel_close', 'bay_wheel_fl');
  await D.car('repair');
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
