// P2-335 and P2-344: an imported body pack (node tools/vehicles/build.mjs --body <id>; game/vehicles/platform/
// pack_import.gd) on the ladder_suv chassis in the car bay (load('carbay')), with the file's own wheels drawn on the
// platform's wheel nodes (owner 2026-11-25). Staging is car('block') as in platform_body; the doors, bonnet and
// tailgate open through car('open'); the drive is real inputs. Nothing moves the car.
// params: {car (build sheet id, default suv_n_import), tag (shot suffix, default import), fused (a fused fixture car id
// whose shut line is shot too), drive (true: the rolling shot)}.
//  1. car('body'): body_pack_check passes, the arches over the wheels (the file's wheel centres against the drawn hubs,
//     under 10 mm), 24 draw calls or fewer shut. car('stats'): one drawn wheel 3,000 triangles or less (params
//     wheelMax), the whole car with its wheels and running gear 80,000 or less (carMax; 2026-11-26). Shots bay_front34,
//     bay_side, bay_rear34, bay_front, bay_rear (each _<tag>).
//  2. close views 1 to 3 m off: the pack's camera hints bay_wheel_fl (the front wheel, about 1.5 m) and bay_gap_door;
//     the front, the side and the rear close (bay_close_{front,side,rear}_<tag>, 1.6 to 2.6 m) for brand marks.
//  3. each door, the bonnet and the tailgate at 1.0: the hinge edge stays put (under 5 mm), the part leaves the merged
//     mesh; a sliding door (P2-451, mount kind slide) runs its whole track (params slideM) and stands 2 to 12 cm out
//     from the body instead. Shots bay_front34_<tag>_open, bay_rear34_<tag>_open, bay_boot_<tag>_open (the load space from behind,
//     P2-535); shut again, nothing apart.
//  4. the rolling shot: up the strip to about 15 km/h (real throttle), the drawn wheels turn with the road (within 3
//     percent), shot bay_roll_<tag> from beside the front wheel.
//  5. fused: the fused fixture on the same chassis, body_pack_check, its shut line from the pack's hint (bay_gap_door_fused).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_n_import';
const TAG = P.tag || 'import';
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = { car: CAR };
const use = await D.vehicle('use', { id: CAR });
sum.use = use && use.id;
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
const view = async (name, opts = {}) => { const r = await D.car('view', { name, body: true, ...opts }); await D.frames(3); return r; };

// 1. the assembled pack
await view('bay_front34');
const b = await D.car('body');
sum.check = { ok: b.check.ok, errors: b.check.errors.slice(0, 10), parts: b.check.stats.parts, tris: b.check.stats.tris };
sum.drawCalls = b.car.drawCalls;
sum.drawCallsByNode = b.car.byNode;
sum.archWorstMm = b.arches.worstMm;
sum.arches = b.arches.rows.map((r) => ({ arch: r.arch, errMm: r.errMm, alongMm: r.alongMm, acrossMm: r.acrossMm, heightErrMm: r.heightErrMm }));
S.log('body', sum.check, sum.arches);
if (!b.check.ok) problems.push(`body_pack_check fails: ${b.check.errors.slice(0, 6).join(', ')}`);
if (!(b.arches.worstMm < 10)) problems.push(`a wheel centre ${b.arches.worstMm} mm off its arch (under 10)`);
// params.drawMax (default 24): since P2-535 the running gear's hidden parts draw as one skinned mesh (rig_merge.gd), so a
// mono_fwd car's rig is five surfaces (four wheels and the gear) and no scenario needs more than the default
if (!(b.car.drawCalls <= (P.drawMax ?? 24))) problems.push(`the car draws ${b.car.drawCalls} surfaces (${P.drawMax ?? 24} or fewer): ${JSON.stringify(b.car.byNode)}`);
const st = await D.car('stats');
sum.wheel = { wheelTris: st.wheelTris, gearTris: st.gearTris, drawCalls: st.drawCalls, wheelMesh: Object.keys(st.parts).filter((k) => /wheel|caliper/.test(k)) };
const WHEEL_MAX = P.wheelMax ?? 3000;
if (!(st.wheelTris <= WHEEL_MAX)) problems.push(`one drawn wheel ${st.wheelTris} triangles (${WHEEL_MAX} or less)`);
sum.wholeCar = b.check.stats.tris + st.gearTris + 4 * st.wheelTris;
if (!(sum.wholeCar <= (P.carMax ?? 80000))) problems.push(`the whole car ${sum.wholeCar} triangles (${P.carMax ?? 80000} or less)`);
if (!sum.wheel.wheelMesh.some((k) => k.startsWith('imp_wheel'))) problems.push(`the rig does not draw the file's wheel (${sum.wheel.wheelMesh})`);
for (const v of ['bay_front34', 'bay_front34_r', 'bay_side', 'bay_rear34', 'bay_rear34_l', 'bay_front', 'bay_rear']) {
  await view(v);
  await S.shot(`${v}_${TAG}`);
}

// 2. close views
sum.close = {};
for (const name of ['bay_wheel_fl', 'bay_gap_door']) {
  const r = await view(name);
  const d = Math.hypot(r.eye[0] - r.target[0], r.eye[1] - r.target[1], r.eye[2] - r.target[2]);
  sum.close[name] = { hint: !!r.hint, distanceM: +d.toFixed(3) };
  if (!(d >= 1 && d <= 3)) problems.push(`${name} is ${d.toFixed(2)} m from its target (1 to 3)`);
  await S.shot(`${name}_${TAG}`);
}
// the brand mark close views: the grille, the left side's badge band, the tailgate (eye, target in the car's frame)
const CLOSE = {
  front: [[0.35, 1.1, -4.6], [0.0, 0.85, -2.1]],
  front34: [[-2.3, 1.5, -3.6], [-0.4, 0.8, -1.4]],
  side: [[-2.9, 1.25, 0.9], [-0.9, 1.1, 1.0]],
  rear: [[-0.35, 1.25, 4.8], [0.0, 1.05, 2.3]],
};
for (const [k, [eye, at]] of Object.entries(CLOSE)) {
  const r = await view('bay_front', { eye, target: at, fov: 40 });
  const d = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]);
  sum.close[k] = { distanceM: +d.toFixed(2), custom: !!(r && r.custom) };
  await S.shot(`bay_close_${k}_${TAG}`);
}

// 3. the hinged parts at their limits (a sliding door along its whole track)
sum.open = {};
// params.rear: the part that closes the back ('tailgate' by default; a saloon's 'boot', P2-448)
const groups = [['bay_front34', ['door_fl', 'door_rl', 'bonnet']], ['bay_rear34', ['door_fr', 'door_rr', P.rear || 'tailgate']]];
for (const [vname, partsIn] of groups) {
  await view(vname);
  for (const part of partsIn) {
    const r = await D.car('open', { part, amount: 1.0 });
    if (r.kind === 'slide') {
      // P2-451: a sliding door runs its track (params.slideM, the map's travel) and stands out from the body
      sum.open[part] = { slideM: r.slideM, outM: r.outM, apart: r.apart };
      if (!r.apart) problems.push(`${part} is not its own node when open`);
      if (!(Math.abs(r.slideM - (P.slideM || r.slideM)) < 0.002 && r.slideM > 0.3)) problems.push(`${part}: it slid ${r.slideM} m (${P.slideM} wanted)`);
      if (!(r.outM > 0.02 && r.outM < 0.12)) problems.push(`${part}: it stands ${r.outM} m out (0.02 to 0.12)`);
      continue;
    }
    sum.open[part] = { deg: r.angleDeg, hingeEdgeMm: r.hingeEdgeMm, apart: r.apart };
    if (!r.apart) problems.push(`${part} is not its own node when open`);
    if (!(r.hingeEdgeMm < 5)) problems.push(`${part}: its hinge edge moves ${r.hingeEdgeMm} mm (under 5)`);
  }
  await D.frames(3);
  await S.shot(`${vname}_${TAG}_open`);
  // P2-535: the open boot or tailgate seen from behind at about 2 m, looking down into the load space (a black square
  // inside the Desire's boot hid there)
  if (vname === 'bay_rear34') {
    await view('bay_rear', { eye: [-0.25, 1.75, 3.7], target: [0.0, 0.75, 1.4], fov: 45 });
    await S.shot(`bay_boot_${TAG}_open`);
  }
  for (const part of partsIn) await D.car('open', { part, amount: 0 });
}
const shut = await D.car('body');
if (shut.body.hidden.length !== 0) problems.push(`shut again, parts still apart: ${shut.body.hidden}`);

// 4. the rolling shot
if (P.drive !== false) {
  await view('bay_chase');
  D.input('throttle', 0.5);
  await S.until(() => D.state().player.speed * 3.6 > 14, { sim: 15, label: 'up to 15 km/h' });
  for (let k = 0; k < 10; k++) {
    const kmh = D.state().player.speed * 3.6;
    D.input('throttle', Math.max(0, Math.min(1, 0.2 + (15 - kmh) * 0.1)));
    await S.waitSim(0.1);
  }
  const ratios = [];
  for (let k = 0; k < 5; k++) {
    const r = await D.car('rig');
    const road = (r.kmh / 3.6) / r.tyreRadiusM;
    for (const w of r.wheels) ratios.push(w.drawnSpinRadS / road);
    await S.waitSim(0.1);
  }
  const worst = ratios.reduce((m, x) => Math.max(m, Math.abs(x - 1)), 0);
  sum.roll = { kmh: +(D.state().player.speed * 3.6).toFixed(1), worstSpinPercent: +(worst * 100).toFixed(2) };
  if (!(worst <= 0.03)) problems.push(`rolling, a drawn wheel turns ${(worst * 100).toFixed(1)} percent off the road speed (3 or less)`);
  await view('bay_wheel_fl', { follow: true });
  await S.shot(`bay_roll_${TAG}`);
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.waitSim(2.0);
  D.input('brake', 0);
}

// 5. the fused fixture's shut line
if (P.fused) {
  const u2 = await D.vehicle('use', { id: P.fused });
  sum.fused = { car: u2 && u2.id };
  await D.car('block', { at: 'none' });
  await S.waitSim(2.5);
  const bf = await D.car('body');
  sum.fused.check = { ok: bf.check.ok, errors: bf.check.errors.slice(0, 6), parts: bf.check.stats.parts };
  if (!bf.check.ok) problems.push(`the fused fixture fails body_pack_check: ${bf.check.errors.slice(0, 6).join(', ')}`);
  await view('bay_side');
  await S.shot('bay_side_fused');
  const r = await view('bay_gap_door');
  sum.fused.gapHint = !!r.hint;
  await S.shot('bay_gap_door_fused');
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
