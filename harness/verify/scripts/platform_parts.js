// P2-333: the part builders 1 (game/vehicles/platform/body/parts/: lamp.gd, grille.gd, plate.gd, plate_sheet.gd, the
// panel cutter's glass) on the test saloon in the car bay (load('carbay'), vehicle('use', {id: 'test_saloon'})).
// Nothing moves the car but its own pedals; the lights are worked with the light switch hook car('lamps') as a player
// works the stalk.
//  1. car('body') and car('parts'): body_pack_check passes; 8 glass panes, all glass 1,200 triangles or less; a head
//     lamp unit 600 or less, a tail unit 400, the grille 800 (printed); every lamp unit 40 mm deep or more; the roof's
//     rubber edge round the glass about 15 mm; the plate sheet carries no real car maker's name (car('sheet') writes it
//     to harness/reports/vehicles/plate_sheet.png for the eye).
//  2. close shots, day and night: bay_lamp_fl and bay_lamp_rl (1 to 3 m off), and at night the head lamps' real lights
//     within 2 cm of their lamp mounts, lit, and the pad ahead brighter with the low beam on than off (bay_pool).
//  3. glass: bay_side and bay_cabin shots; a 20 pass flicker scan of bay_front34 (city('shimmer'), shimmer_probe.gd):
//     8 flipping pixels or fewer on the body pack's meshes (pack_*: body, glass, lamps; the older wheel mesh is P2-326's).
//  4. plates: bay_front and bay_rear (the plates about 3 m off).
//  5. the brake lamps with the brake pedal at night (a real input), shot bay_rear34_parts_brake.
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
const dist = (r) => Math.hypot(r.eye[0] - r.target[0], r.eye[1] - r.target[1], r.eye[2] - r.target[2]);

// 1. the pack and the builders' numbers
await view('bay_front34');
const b = await D.car('body');
sum.check = { ok: b.check.ok, errors: b.check.errors, parts: b.check.stats.parts, tris: b.check.stats.tris };
sum.drawCalls = b.car.drawCalls;
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.join(', ')}`);
if (!(b.car.drawCalls <= 24)) problems.push(`the car draws ${b.car.drawCalls} surfaces (24 or fewer)`);
const p = await D.car('parts');
const st = p.stats;
sum.parts = {
  glass: p.glass, lensTris: p.lensTris, headUnitTris: st.lamp_head && st.lamp_head.max, tailUnitTris: st.lamp_tail && st.lamp_tail.max,
  indTris: st.ind_f && st.ind_f.max, fogTris: st.lamp_fog && st.lamp_fog.max, grilleTris: st.grille && st.grille.max,
  plateTris: st.plate && st.plate.max, rubberMm: p.rubberMm, lamps: p.lamps, fitErrors: p.errors, sheetWords: p.sheet.words,
};
S.log('parts', sum.parts);
if (p.errors.length) problems.push(`the fitter: ${p.errors.join(', ')}`);
if (p.glass.count !== 8) problems.push(`${p.glass.count} glass panes (8)`);
if (!(p.glass.tris <= 1200)) problems.push(`all glass ${p.glass.tris} triangles (1,200 or less)`);
if (!(sum.parts.headUnitTris <= 600)) problems.push(`a head lamp unit ${sum.parts.headUnitTris} triangles (600 or less)`);
if (!(sum.parts.tailUnitTris <= 400)) problems.push(`a tail lamp unit ${sum.parts.tailUnitTris} triangles (400 or less)`);
if (!(sum.parts.grilleTris <= 800)) problems.push(`the grille ${sum.parts.grilleTris} triangles (800 or less)`);
for (const k of ['lamp_head_l', 'lamp_head_r', 'lamp_tail_l', 'lamp_tail_r', 'lamp_fog_l', 'lamp_fog_r', 'ind_fl', 'ind_fr']) {
  const l = p.lamps[k];
  if (!l) { problems.push(`no lamp unit ${k}`); continue; }
  if (!(l.depthMm >= 40)) problems.push(`${k} is ${l.depthMm} mm deep (40 or more)`);
}
if (!(p.rubberMm.n > 50 && p.rubberMm.median >= 13 && p.rubberMm.median <= 17)) problems.push(`the rubber edge ${JSON.stringify(p.rubberMm)} (about 15 mm)`);
if (p.sheet.banned.length) problems.push(`the plate sheet carries a real maker: ${p.sheet.banned}`);
const sh = await D.car('sheet', {});
sum.sheet = sh;

// 2. the lamps close, by day
const close = {};
for (const name of ['bay_lamp_fl', 'bay_lamp_rl']) {
  const r = await view(name);
  close[name] = +dist(r).toFixed(3);
  await S.shot(`${name}_day`);
}
sum.closeM = close;
// 3. the glass
await view('bay_side');
await S.shot('bay_side_glass');
await view('bay_cabin');
await S.shot('bay_cabin_glass');
// 4. the plates about 3 m off
await view('bay_front');
await S.shot('bay_front_plates');
await view('bay_rear');
await S.shot('bay_rear_plates');
// the flicker scan of bay_front34: 20 passes, the sim held
await view('bay_front34');
await D.hold({ at: D.clock().t + 1e-4 });
await S.until(() => D.hold().paused, { sim: 2, label: 'hold' });
const SH = window.__shimmer;
const dir = await SH('dir');
const fr = await D.city('shimmer', { key: 'bay_front34_parts', dir, passes: 20 });
const fv = await SH('view', fr);
// the body pack's own pixels (its merged body and glass, parts apart) against the whole view's (the running gear's
// wheels are P2-326's and printed beside)
const pairs = fv.pairs || [];
const body = pairs.filter((q) => /^pack_/.test(q.a.mesh) || /^pack_/.test(q.b.mesh)).reduce((n, q) => n + q.pixels, 0);
sum.shimmer = { pixels: fv.pixels, bodyPixels: body, blocks: fv.blocks, pairs: pairs.slice(0, 6).map((q) => `${q.a.mesh} vs ${q.b.mesh} (${q.pixels})`) };
if (!(body <= 8)) problems.push(`the flicker scan of bay_front34 finds ${body} flipping pixels on the body and glass (8 or fewer; ${fv.pixels} in the view): ${sum.shimmer.pairs.join('; ')}`);
await D.hold({ release: true });

// 5. night: the low beam with the dusk, the real lights at the lamp mounts, the pool on the pad, the brake lamps
await D.timeOfDay({ hour: 21.5, pin: true });
await S.waitSim(1.0);
let lp = await D.car('lamps', { low: -1 });
const pn = await D.car('parts');
sum.pool = pn.pool;
for (const q of pn.pool) {
  if (!(q.toMountMm <= 20)) problems.push(`${q.light} sits ${q.toMountMm} mm from its lamp mount (20 or less)`);
  if (!(q.visible && q.energy > 0)) problems.push(`${q.light} is dark at night`);
}
if (pn.pool.length !== 2) problems.push(`${pn.pool.length} head lamp lights (2)`);
for (const name of ['bay_lamp_fl', 'bay_lamp_rl']) {
  await view(name);
  await S.shot(`${name}_night`);
}
await view('bay_pool');
const rect = [[620, 560, 360, 200]];
const on = await D.city('pixels', { rects: rect });
await S.shot('bay_pool_night_low');
await D.car('lamps', { low: 0 });
await D.frames(3);
const off = await D.city('pixels', { rects: rect });
await S.shot('bay_pool_night_off');
await D.car('lamps', { low: -1 });
sum.poolLuma = { on: on.rects[0].luma, off: off.rects[0].luma };
if (!(on.rects[0].luma > off.rects[0].luma * 1.3 + 0.01)) problems.push(`the pad ahead is not lit by the low beam (${JSON.stringify(sum.poolLuma)})`);
// the brake lamps with the brake pedal, rolling
D.input('throttle', 0.6);
await S.until(() => D.state().player.speed * 3.6 > 15, { sim: 15, label: 'up to 15 km/h' });
D.input('throttle', 0);
D.input('brake', 0.6);
await S.waitSim(0.15);
await D.hold({ at: D.clock().t + 1e-4 });
await S.until(() => D.hold().paused, { sim: 2, label: 'hold braking' });
await view('bay_rear34');
lp = await D.car('lamps');
sum.brake = lp.lamp_brake;
if (lp.lamp_brake !== 1) problems.push('the brake lamps are off with the brake pedal down');
await S.shot('bay_rear34_parts_brake');
await D.hold({ release: true });
D.input('brake', 0);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
