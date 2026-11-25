// P2-334: the part builders 2 (game/vehicles/platform/body/parts/: bumper.gd (via panel_loft.gd), trim.gd, interior.gd,
// seat_pose.gd, fit_trim.gd) on the test saloon in the car bay. A player's actions only: the mirrors fold and the doors
// open through car('open'), the car rolls on its own pedals.
//  1. car('body'), car('parts') and car('stats'): body_pack_check passes; each bumper 1,500 triangles or less, a mirror
//     300, the interior (tub and door cards) 3,500, the body without wheels (the pack) 31,000 or less and the whole car
//     with running gear and wheels 40,000 (printed); the bumper gaps to the body 5 to 7 mm (panel_check.gd gaps).
//  2. bay_cabin and bay_chase: the interior through the glass; the traffic level's interior 300 triangles or less, shot
//     through the side glass of the traffic body at 6 m (car('row'), bay_lod_side_6).
//  3. the 1.7 m reference figure at the driver's seat mount (car('figure')): head 6 to 14 cm under the roof, hands
//     within 5 cm of the wheel's rim; shots bay_cabin_figure, bay_side_figure.
//  4. the left mirror folded and open (car('open', {part: 'mirror_l'})): bay_mirror_l_open, bay_mirror_l_folded; the
//     whole car in bay_front34_trim and bay_rear34_trim; the front left door open with its card, handle and strip
//     (bay_front34_trim_door).
//  5. a short roll on the throttle with the chase camera (bay_chase_trim_rolling).
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
await D.vehicle('use', { id: 'test_saloon' });
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
const view = async (name, opts = {}) => { const r = await D.car('view', { name, body: true, ...opts }); await D.frames(3); return r; };

// 1. the numbers
await view('bay_front34');
const b = await D.car('body');
sum.check = { ok: b.check.ok, errors: b.check.errors, parts: b.check.stats.parts, packTris: b.check.stats.tris };
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.join(', ')}`);
const p = await D.car('parts');
const st = p.stats;
const gear = await D.car('stats');
const interior = (st.interior ? st.interior.tris : 0) + (st.door_card ? st.door_card.tris : 0);
sum.tris = {
  bumper_f: p.partTris.bumper_f, bumper_r: p.partTris.bumper_r, mirror: st.mirror && st.mirror.max, interior, interiorTub: st.interior && st.interior.tris,
  doorCards: st.door_card && st.door_card.tris, interiorTraffic: st.interior_traffic && st.interior_traffic.tris, handle: st.handle && st.handle.max,
  wipers: st.wiper && st.wiper.tris, cladArch: st.clad_arch && st.clad_arch.max, cladDoor: st.clad_door && st.clad_door.max,
  cladStep: st.clad_step && st.clad_step.max, roofRails: st.roof_rails && st.roof_rails.tris, pack: p.bodyTris, gear: gear.gearTris,
  wheels: 4 * gear.wheelTris, packPlusGear: p.bodyTris + gear.gearTris, wholeCar: p.bodyTris + gear.gearTris + 4 * gear.wheelTris,
};
sum.bumperGaps = p.bumperGaps;
S.log('tris', sum.tris);
if (p.errors.length) problems.push(`the fitter: ${p.errors.join(', ')}`);
for (const k of ['bumper_f', 'bumper_r']) if (!(sum.tris[k] > 0 && sum.tris[k] <= 1500)) problems.push(`${k} ${sum.tris[k]} triangles (1,500 or less)`);
if (!(sum.tris.mirror <= 300)) problems.push(`a mirror ${sum.tris.mirror} triangles (300 or less)`);
if (!(interior <= 3500)) problems.push(`the interior ${interior} triangles (3,500 or less)`);
if (!(sum.tris.interiorTraffic <= 300)) problems.push(`the traffic interior ${sum.tris.interiorTraffic} triangles (300 or less)`);
// the player's body without wheels is the body pack (body_pack.gd's whole body at level 0, held to 28,300 by
// body_pack_check); the whole car with its running gear and wheels holds FIDELITY_BAR's 40,000
if (!(sum.tris.pack <= 31000)) problems.push(`the body without wheels ${sum.tris.pack} triangles (31,000 or less)`);
if (!(sum.tris.wholeCar <= 40000)) problems.push(`the whole car ${sum.tris.wholeCar} triangles (40,000 or less)`);
if (!(p.bumperGaps.n > 20 && p.bumperGaps.minMm >= 5 && p.bumperGaps.maxMm <= 7)) problems.push(`bumper gaps ${JSON.stringify(p.bumperGaps)} (5 to 7 mm)`);

// 2. the cabin through the glass
await view('bay_cabin');
await S.shot('bay_cabin_trim');
await view('bay_chase');
await S.waitSim(0.5);
await S.shot('bay_chase_trim');
// 3. the reference figure at the driver's seat
const fg = await D.car('figure', { on: true });
sum.figure = fg;
if (!(fg.headUnderRoofCm >= 6 && fg.headUnderRoofCm <= 14)) problems.push(`the figure's head is ${fg.headUnderRoofCm} cm under the roof (6 to 14)`);
for (const h of fg.handsToRimMm) if (!(h !== null && Math.abs(h) <= 50)) problems.push(`a hand is ${h} mm from the wheel's rim (50 or less)`);
await view('bay_cabin');
await S.shot('bay_cabin_figure');
await view('bay_side');
await S.shot('bay_side_figure');
await D.car('figure', { on: false });
// 4. the mirrors, the whole car, a door open
await view('bay_mirror_l');
await S.shot('bay_mirror_l_open');
const mf = await D.car('open', { part: 'mirror_l', amount: 1 });
sum.mirrorFold = { angleDeg: mf.angleDeg, hingeEdgeMm: mf.hingeEdgeMm };
if (!(mf.angleDeg > 60)) problems.push(`the left mirror folds ${mf.angleDeg} degrees`);
await D.frames(3);
await S.shot('bay_mirror_l_folded');
await D.car('open', { part: 'mirror_l', amount: 0 });
await view('bay_front34');
await S.shot('bay_front34_trim');
await view('bay_rear34');
await S.shot('bay_rear34_trim');
await view('bay_front34');
await D.car('open', { part: 'door_fl', amount: 0.8 });
await D.frames(3);
await S.shot('bay_front34_trim_door');
await D.car('open', { part: 'door_fl', amount: 0 });
// 5. a short roll
await view('bay_chase');
D.input('throttle', 0.4);
await S.until(() => D.state().player.speed * 3.6 > 8, { sim: 10, label: 'rolling' });
await S.shot('bay_chase_trim_rolling');
D.input('throttle', 0);
D.input('brake', 0.8);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 10, label: 'stopped' });
D.input('brake', 0);
// the traffic version's interior at 6 m (the row's subject, its mesh LOD 0 is the pack's traffic level)
const row = await D.car('row', { car: 'test_saloon', parked: 0, traffic: 1 });
sum.row = row && row.model ? row.model : row;
const lv = await D.car('view', { name: 'bay_lod_side_6' });
sum.lodSide = lv;
await D.frames(4);
await S.shot('bay_lod_side_6_interior');
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
