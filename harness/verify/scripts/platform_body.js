// P2-329: the body pack on the platform car in the car bay (load('carbay'), suv_mule: the ladder_suv chassis under the
// mule_suv fixture pack of chamfered boxes, game/vehicles/platform/packs/mule_suv.gd, put together by assembler.gd).
// Staging is car('block') as in platform_rig; the doors, bonnet and tailgate open through car('open') (what a player
// does with a door); the lamps follow the real pedals (D.input) and the night of the day clock.
//  1. day (15:30; the bay has no full-screen heat shimmer, which hides car glass), the body on: car('body'): body_pack_check passes, every arch centre over its wheel centre within
//     5 mm (along, across, and its height over the wheel at the fit's design), the whole car 24 draw calls or fewer,
//     the hulls within 4 cm of the body skin (max printed), the box collider gone. Shots bay_front34, bay_side,
//     bay_rear34, then the stripe views bay_zebra_side and bay_zebra_front34.
//  2. the four doors, the bonnet and the tailgate at 0, 0.5 and 1 (left doors and bonnet in bay_front34, right doors
//     and the tailgate in bay_rear34): each hinge edge moves under 5 mm, the part is out of the merged mesh while open,
//     shut again the car is back to its merged draw calls. Shots bay_front34_open_{0,50,100}, bay_rear34_open_*.
//  3. lamps: by day nothing glows (bay_front34_day, bay_rear34_day); at night (22:00) the low beam is on from the
//     night global (bay_front34_night), the brake lamps with the brake pedal while rolling (bay_rear34_night_brake),
//     the reverse lamp when the brake pedal at a standstill backs the car (bay_rear34_night_reverse).
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
const held = async (fn) => {
  await D.hold({ at: D.clock().t });
  await S.until(() => D.hold().paused, { sim: 1, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};
const view = async (name, body = true) => { await D.car('view', { name, body }); await D.frames(3); };

// 1. the assembled body at ride
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
await view('bay_front34');
const b = await D.car('body');
S.log('body', { check: b.check, body: b.body, car: b.car, arches: b.arches, collider: b.collider, hulls: { maxGapM: b.hulls.maxGapM, worstAt: b.hulls.worstAt, sampled: b.hulls.sampled, innerFaces: b.hulls.innerFaces, buried: b.hulls.buried, missed: b.hulls.missed } });
sum.check = { ok: b.check.ok, errors: b.check.errors, parts: b.check.stats.parts, tris: b.check.stats.tris };
sum.drawCalls = b.car.drawCalls;
sum.drawCallsBy = b.car.byNode;
sum.archWorstMm = b.arches.worstMm;
sum.hullMaxGapM = b.hulls.maxGapM;
sum.hullSampled = b.hulls.sampled;
sum.hullSkipped = { innerFaces: b.hulls.innerFaces, buried: b.hulls.buried };
sum.hullWorstAt = b.hulls.worstAt;
sum.collider = b.collider;
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.join(', ')}`);
if (!(b.arches.worstMm < 5)) problems.push(`an arch centre ${b.arches.worstMm} mm off its wheel centre (under 5)`);
if (!(b.car.drawCalls <= 24)) problems.push(`the car draws ${b.car.drawCalls} surfaces with every part on (24 or fewer)`);
if (!(b.hulls.maxGapM <= 0.04)) problems.push(`a hull ${b.hulls.maxGapM} m from the body skin at ${JSON.stringify(b.hulls.worstAt)} (4 cm or less)`);
if (!(b.hulls.sampled > 1000)) problems.push(`only ${b.hulls.sampled} skin vertices sampled for the hull fit`);
if (!b.collider.boxGone) problems.push('the box collider is still on the car');
if (b.collider.shapes.length !== 2) problems.push(`the car has ${b.collider.shapes.length} collision shapes (the two hulls)`);
const base = b.body.bodyDrawCalls;
await S.shot('bay_front34');
await view('bay_side');
await S.shot('bay_side');
await view('bay_rear34');
await S.shot('bay_rear34');
await view('bay_zebra_side');
await S.shot('bay_zebra_side');
await view('bay_zebra_front34');
await S.shot('bay_zebra_front34');

// 2. the hinged parts at 0, 0.5 and 1
const groups = [['bay_front34', ['door_fl', 'door_rl', 'bonnet']], ['bay_rear34', ['door_fr', 'door_rr', 'tailgate']]];
sum.open = {};
for (const [vname, partsIn] of groups) {
  await view(vname);
  for (const amount of [0, 0.5, 1]) {
    for (const part of partsIn) {
      const r = await D.car('open', { part, amount });
      const row = { amount, angleDeg: r.angleDeg, hingeEdgeMm: r.hingeEdgeMm, hingeEdgeVerts: r.hingeEdgeVerts, hingeEndsMm: r.hingeEndsMm, masked: r.maskedInMerged, bodyDrawCalls: r.body.bodyDrawCalls, carDrawCalls: r.car.drawCalls };
      (sum.open[part] = sum.open[part] || []).push(row);
      if (amount > 0) {
        if (!(r.hingeEdgeMm < 5)) problems.push(`${part} at ${amount}: the hinge edge moved ${r.hingeEdgeMm} mm (under 5)`);
        if (!(r.hingeEdgeVerts >= 4)) problems.push(`${part}: only ${r.hingeEdgeVerts} vertices on its hinge line`);
      }
      if (!r.maskedInMerged) problems.push(`${part} at ${amount}: the merged mesh still draws it while apart (or hides it shut)`);
    }
    await D.frames(3);
    const tag = `${vname}_open_${Math.round(amount * 100)}`;
    await S.shot(tag);
  }
  for (const part of partsIn) await D.car('open', { part, amount: 0 });
  const shut = await D.car('body');
  sum[`shut_${vname}`] = { bodyDrawCalls: shut.body.bodyDrawCalls, hidden: shut.body.hidden, carDrawCalls: shut.car.drawCalls };
  if (shut.body.bodyDrawCalls !== base || shut.body.hidden.length !== 0) problems.push(`shut again after ${vname}: ${shut.body.bodyDrawCalls} body draw calls (merged: ${base}), hidden ${shut.body.hidden}`);
}

// 3. the lamps: day, then night with the real pedals (the low beam follows the night share of the look)
const night = () => { const t = D.state().time; return t && t.live ? +t.live.night : 0; };
const lowOn = (l) => (l.lowAuto ? night() > 0.5 : l.lamp_low > 0);
let lp = await D.car('lamps');
lp.night = night();
lp.lowOn = lowOn(lp);
sum.lampsDay = lp;
if (lp.lowOn || lp.lamp_brake || lp.lamp_reverse || lp.lamp_high || lp.lamp_hazard) problems.push(`by day a lamp is on: ${JSON.stringify(lp)}`);
await view('bay_front34');
await S.shot('bay_front34_day');
await view('bay_rear34');
await S.shot('bay_rear34_day');
await D.timeOfDay({ hour: 22.0, pin: true });
await S.waitSim(1.0);
await view('bay_front34');
lp = await D.car('lamps');
lp.night = night();
lp.lowOn = lowOn(lp);
sum.lampsNight = lp;
if (!lp.lowOn) problems.push(`at night the low beam is off: ${JSON.stringify(lp)}`);
await S.shot('bay_front34_night');
// roll forward (clear of the bay's reference figure, so it never stands between the camera and the car), then the
// brake pedal while rolling
D.input('throttle', 0.7);
await S.until(() => D.state().player.speed * 3.6 > 24, { sim: 15, label: 'up to 24 km/h' });
D.input('throttle', 0);
D.input('brake', 0.6);
await S.waitSim(0.15);
await held(async () => {
  await view('bay_rear34');
  const l = await D.car('lamps');
  sum.brake = { kmh: +(D.state().player.speed * 3.6).toFixed(2), lamp_brake: l.lamp_brake, lamp_reverse: l.lamp_reverse };
  if (l.lamp_brake !== 1) problems.push(`braking at ${sum.brake.kmh} km/h: the brake lamps are off`);
  await S.shot('bay_rear34_night_brake');
});
// keep the brake pedal down: stopped, it backs the car (reverse)
await S.until(() => D.state().player.speed * 3.6 < -2, { sim: 15, label: 'backing in reverse' });
await held(async () => {
  await view('bay_rear34');
  const l = await D.car('lamps');
  sum.reverse = { kmh: +(D.state().player.speed * 3.6).toFixed(2), lamp_brake: l.lamp_brake, lamp_reverse: l.lamp_reverse };
  if (l.lamp_reverse !== 1) problems.push(`backing at ${sum.reverse.kmh} km/h: the reverse lamp is off`);
  await S.shot('bay_rear34_night_reverse');
});
D.input('brake', 0);
D.input('throttle', 0.5);
await S.until(() => D.state().player.speed * 3.6 > -0.5, { sim: 6, label: 'stopped from reverse' });
D.input('throttle', 0);
await S.waitSim(0.5);
lp = await D.car('lamps');
if (lp.lamp_brake || lp.lamp_reverse) problems.push(`foot off: lamps still on ${JSON.stringify(lp)}`);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
