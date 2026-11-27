// P2-343 criteria 2, 4 and 5: the three build sheet presets of the Bichhoo in the car bay (load('carbay'); the car
// swapped with vehicle('use') as a garage would; nothing writes a position or a flag). Per preset: the physics sill
// (car('fit')) and the drawn body's sill (car('sheet', {state})) against the pack's stock 0.302 m, plus 50 mm and
// minus 50 mm, each within 5 mm; the paints, rims and the bull bar as set; the fit report's `changed` rows and
// body_pack_check of the assembled pack; shots p2343_<preset>_bay_front34 and _bay_side. Then the bull bar hit:
// car('hit') at the bar's front at 45 km/h, the bar dents and hangs (its own part), a second hit and it falls
// (p2343_bullbar_hit_bay_front34, p2343_bullbar_fallen_bay_front34). params: {only (['presets', 'hit'])}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const want = P.only || ['presets', 'hit'];
const problems = [];
const STOCK_SILL = 0.302;
const presets = { stock: 0, lifted: 0.05, lowered: -0.05 };
const sum = { presets: {} };
const stage = async (car) => {
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: 15.5, pin: true });
  const use = await D.vehicle('use', { id: car });
  if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${car}`);
  await D.car('block', { at: 'none' });
  await S.waitSim(2.0);
};
const shot = async (name, view) => {
  await D.car('view', { name: view, body: true });
  await D.frames(4);
  await S.shot(name);
};
if (want.includes('presets')) {
  for (const p of Object.keys(presets)) {
    const car = `suv_bichhoo_${p}`;
    await stage(car);
    const fit = await D.car('fit', { settleS: 4 });
    const st = await D.car('sheet', { state: true });
    const rep = await D.car('sheet', { car });
    const want = STOCK_SILL + presets[p];
    const row = { physicsSillM: fit.sillClearanceM, drawnSillM: st.drawnSillM, fitSillM: rep.sillClearanceM, wantM: +want.toFixed(3),
      bodyLiftM: st.bodyLiftM, massKg: rep.massKg, paint: st.paint, paint2: st.paint2, finish: st.finish, glassAlpha: st.glassAlpha,
      rim: st.rig, rimTint: st.rimTint, wheelMesh: st.wheelMesh, variantParts: st.variantParts, bodyPackCheck: st.bodyPackCheck,
      changed: rep.build && rep.build.changed };
    sum.presets[p] = row;
    S.log(car, row);
    for (const k of ['physicsSillM', 'drawnSillM']) {
      if (!(row[k] != null && Math.abs(row[k] - want) <= 0.005)) problems.push(`${car} ${k} ${row[k]} m (want ${want.toFixed(3)} within 5 mm)`);
    }
    if (!(st.bodyPackCheck && st.bodyPackCheck.ok)) problems.push(`${car} body_pack_check: ${JSON.stringify(st.bodyPackCheck && st.bodyPackCheck.errors)}`);
    if (p !== 'stock' && !(row.changed && row.changed.massKg !== undefined || row.changed && row.changed.sillClearanceM)) problems.push(`${car} fit report lists no change`);
    if (p === 'lifted') {
      if (!(st.variantParts || []).includes('bull_bar')) problems.push('the lifted car has no bull bar part');
      if (!(st.rig && st.rig.rim === 'steel_8' && st.rig.ownWheels === false && /^rig_wheel/.test(st.wheelMesh))) problems.push(`the lifted car's rims are ${JSON.stringify(st.rig)} ${st.wheelMesh} (want the steel code wheel)`);
      if (!/^#151617/.test(st.paint2)) problems.push(`the lifted car's second paint is ${st.paint2}`);
    }
    if (p === 'lowered') {
      if (!/^#1b1c1e/.test(st.paint) || st.finish !== 2) problems.push(`the lowered car's paint ${st.paint} finish ${st.finish} (want matt black)`);
      if (!/^#43464b/.test(st.rimTint) || !/^imp_wheel/.test(st.wheelMesh)) problems.push(`the lowered car's rims ${st.rimTint} ${st.wheelMesh} (want gun metal on the file's alloys)`);
      const a0 = sum.presets.stock && sum.presets.stock.glassAlpha;
      if (!(st.glassAlpha >= (a0 || 0.42) + 0.2)) problems.push(`the lowered car's glass alpha ${st.glassAlpha} against stock ${a0} (want the 0.6 tint, 0.2 or more darker)`);
    }
    await shot(`p2343_${p}_bay_front34`, 'bay_front34');
    await shot(`p2343_${p}_bay_side`, 'bay_side');
  }
}
if (want.includes('hit')) {
  await stage('suv_bichhoo_lifted');
  const B = (await D.car('breaks', { boxes: true })).boxes;
  const bb = B.bull_bar;
  if (!bb) problems.push('car(breaks) has no bull_bar box');
  else {
    const at = [bb.c[0] + 0.3, bb.c[1] + bb.size[1] * 0.2, bb.c[2] - bb.size[2] * 0.5];
    // hits at 45 km/h until it falls (at most 4): it dents and hangs from one bracket first, then falls
    const hits = [];
    let br;
    for (let k = 0; k < 4; k++) {
      await D.car('hit', { at, dir: [0, 0, 1], kmh: 45, spread: 0.3 });
      await S.waitSim(2.5);
      br = await D.car('breaks');
      hits.push({ state: br.parts.bull_bar && br.parts.bull_bar.state, hold: br.parts.bull_bar && br.parts.bull_bar.hold,
        hanging: !!(br.parts.bull_bar && br.parts.bull_bar.hanging), fallen: !!(br.parts.bull_bar && br.parts.bull_bar.fallen), bumper: br.parts.bumper_f && br.parts.bumper_f.state });
      if (hits[k].hanging && !hits.some((h, j) => j < k && h.hanging)) await shot('p2343_bullbar_hit_bay_front34', 'bay_front34');
      if (hits[k].fallen) break;
    }
    const dn = await D.car('dents');
    await shot('p2343_bullbar_fallen_bay_front34', 'bay_front34');
    const first = hits[0];
    const second = hits[hits.length - 1];
    first.dents = dn;
    sum.hit = { first, second };
    S.log('bull bar hit', sum.hit);
    sum.hit.hits = hits;
    if (!hits.some((h) => h.hanging)) problems.push(`the bull bar never hung (${JSON.stringify(hits)})`);
    if (!second.fallen) problems.push(`the bull bar did not fall in 4 hits (${JSON.stringify(hits)})`);
  }
}
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
