// P2-332: the panel cutter (game/vehicles/platform/body/panels.gd) on the test saloon, in the car bay (load('carbay')).
// vehicle('use', {id: 'test_saloon'}) puts the saloon's build sheet on the ladder_suv chassis; its body pack
// (game/vehicles/platform/packs/test_saloon.gd) is the lofted skin cut into panels with 4 mm gaps (6 mm at the
// bumpers), rolled borders, arch lips and liners, glass set in with a rubber edge. Staging is car('block') as in
// platform_body; the doors, bonnet and boot open through car('open') (what a player does with a door). Nothing moves
// the car.
//  1. car('body'): body_pack_check passes, the arches over the wheels, the draw calls. Shots bay_front34_panels,
//     bay_side_panels, bay_rear34_panels, the stripe test bay_zebra_side_panels and bay_zebra_front34_panels.
//  2. the close views from the pack's camera hints, 1 to 3 m off: bay_gap_door (the left doors' shut line) and
//     bay_wheel_fl (the front left arch).
//  3. car('liner'): a magenta backdrop (a colour nothing in the bay has) beside the car's right side, no backdrop pixel inside the front left arch from
//     bay_wheel_fl, none with every part masked away but the arch's own panels and the left liners (only the liners
//     between), and the A/B with the liners masked too (the backdrop shows); the arch lip 12 to 25 mm proud. Shots
//     bay_wheel_fl_liner_backdrop and bay_wheel_fl_noliner_backdrop.
//  4. each door, the bonnet and the boot at 0.2 to 1.0 of its limits: the part's edge 6 mm thick or more, its sweep
//     from shut crosses the body by 3 mm or less. Shots bay_front34_panels_open and bay_rear34_panels_open.
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
const use = await D.vehicle('use', { id: 'test_saloon' });
sum.car = use && use.id;
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
const view = async (name, opts = {}) => { const r = await D.car('view', { name, body: true, ...opts }); await D.frames(3); return r; };

// 1. the assembled pack
await view('bay_front34');
const b = await D.car('body');
sum.check = { ok: b.check.ok, errors: b.check.errors, parts: b.check.stats.parts, tris: b.check.stats.tris };
sum.drawCalls = b.car.drawCalls;
sum.archWorstMm = b.arches.worstMm;
S.log('body', sum.check);
if (b.pack !== 'test_saloon') problems.push(`the car's pack is ${b.pack} (test_saloon)`);
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.join(', ')}`);
if (!(b.arches.worstMm < 5)) problems.push(`an arch centre ${b.arches.worstMm} mm off its wheel (under 5)`);
if (!(b.car.drawCalls <= 24)) problems.push(`the car draws ${b.car.drawCalls} surfaces (24 or fewer)`);
await S.shot('bay_front34_panels');
await view('bay_side');
await S.shot('bay_side_panels');
await view('bay_rear34');
await S.shot('bay_rear34_panels');
await view('bay_zebra_side');
await S.shot('bay_zebra_side_panels');
await view('bay_zebra_front34');
await S.shot('bay_zebra_front34_panels');

// 2. the close views (the pack's camera hints)
sum.close = {};
for (const name of ['bay_gap_door', 'bay_wheel_fl']) {
  const r = await view(name);
  const d = Math.hypot(r.eye[0] - r.target[0], r.eye[1] - r.target[1], r.eye[2] - r.target[2]);
  sum.close[name] = { hint: !!r.hint, distanceM: +d.toFixed(3) };
  if (!r.hint) problems.push(`${name} is not the pack's camera hint`);
  if (!(d >= 1 && d <= 3)) problems.push(`${name} is ${d.toFixed(2)} m from its target (1 to 3)`);
  await S.shot(name);
}

// 3. the liner: no backdrop light through the front left arch
const l = await D.car('liner');
sum.liner = l;
S.log('liner', l);
if (!(l.backdropColour && l.backdropColour[0] > 0.7 && l.backdropColour[1] < 0.25)) problems.push(`the backdrop's reference pixel is not the backdrop (${JSON.stringify(l.backdropColour)})`);
if (!(l.regionPx > 1000)) problems.push(`the arch region covers ${l.regionPx} sampled pixels (over 1000)`);
if (l.whitePx !== 0) problems.push(`${l.whitePx} backdrop pixels show through the front left arch (0)`);
if (l.whitePxArchOnly !== 0) problems.push(`with only the arch's panels and liners on, ${l.whitePxArchOnly} backdrop pixels pass the liners (0)`);
if (!(l.whitePxNoLiner > 100)) problems.push(`the A/B shows no light through the arch without its liners (${l.whitePxNoLiner}): the check proves nothing`);
if (!(l.lipProudMinMm >= 12 && l.lipProudMaxMm <= 25)) problems.push(`the arch lip stands ${l.lipProudMinMm} to ${l.lipProudMaxMm} mm proud (12 to 25)`);
// the check's states for the eye: only the arch's panels and liners on, then the liners away too
await D.car('liner', { show: 'far' });
await D.frames(3);
await S.shot('bay_wheel_fl_liner_backdrop');
await D.car('liner', { show: 'noliner' });
await D.frames(3);
await S.shot('bay_wheel_fl_noliner_backdrop');
await D.car('liner', { show: 'off' });
await view('bay_wheel_fl');

// 4. the hinged parts through their swing
sum.open = {};
const groups = [['bay_front34', ['door_fl', 'door_rl', 'bonnet']], ['bay_rear34', ['door_fr', 'door_rr', 'boot']]];
for (const [vname, partsIn] of groups) {
  await view(vname);
  for (const part of partsIn) {
    const rows = [];
    for (const amount of [0.2, 0.4, 0.6, 0.8, 1.0]) {
      const r = await D.car('open', { part, amount });
      rows.push({ amount, deg: r.angleDeg, edgeMm: r.edgeMm, crossMm: r.swing.maxCrossMm, crossings: r.swing.crossings });
      if (!(r.edgeMm >= 6)) problems.push(`${part} at ${amount}: its edge is ${r.edgeMm} mm thick (6 or more)`);
      if (!(r.swing.maxCrossMm <= 3)) problems.push(`${part} at ${amount}: it crosses the body by ${r.swing.maxCrossMm} mm (3 or less) at ${JSON.stringify(r.swing.at)}`);
    }
    sum.open[part] = rows;
  }
  await D.frames(3);
  await S.shot(`${vname}_panels_open`);
  for (const part of partsIn) await D.car('open', { part, amount: 0 });
}
const shut = await D.car('body');
sum.shut = { bodyDrawCalls: shut.body.bodyDrawCalls, hidden: shut.body.hidden };
if (shut.body.hidden.length !== 0) problems.push(`shut again, parts still apart: ${shut.body.hidden}`);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
