// P2-343 criterion 3 and 5: the build sheet's engine stage on the course, real inputs only (vehicle('run') presses the
// InputMap actions and measures in sim ticks; vehicle('use') swaps the car as a garage would). Per car: 0 to 100 km/h
// and 100 to 0 on the straight, then the engine note at idle on the Engine bus (car('audio') windowS: the bus mean,
// the Master bus is muted under the harness). Stage 2 (suv_bichhoo_stage2) against stock (suv_bichhoo): 0 to 100
// quicker by 12 to 22 percent, the note 2 to 5 dB louder; stage 0 (the preset suv_bichhoo_stock) repeats the stock
// car's numbers within 1 percent. Shot p2343_stage2_course (the stage 2 car's chase view after its run).
const S = window.__sim;
const D = S.D;
const problems = [];
const cars = ['suv_bichhoo', 'suv_bichhoo_stock', 'suv_bichhoo_stage2'];
const out = {};
for (const car of cars) {
  await D.load('course');
  D.hud(false);
  const used = await D.vehicle('use', { id: car });
  if (!used || !used.tune || used.tune.id !== car) problems.push(`vehicle('use') drives ${used && used.tune && used.tune.id}, not ${car}`);
  D.timeScale(4);
  await S.frames(2);
  const r = await D.vehicle('run', { test: 'straight', until: '100' });
  D.timeScale(1);
  await S.waitSim(3.0);
  const au = await D.car('audio', { reset: true, windowS: 2.0 });
  const st = await D.car('sheet', { state: true });
  out[car] = { zeroTo100S: r.zeroTo100S, brakeFrom100M: r.brakeFrom100M, latencyTicks: r.latencyTicks, idleBusMeanDb: au.window && au.window.busMeanDb,
    levelDb: au.levelDb, louderDb: au.louderDb, torqueX: st.build && st.build.torqueX };
  S.log(car, out[car]);
  if (car === 'suv_bichhoo_stage2') {
    await S.frames(6);
    await S.shot('p2343_stage2_course');
  }
}
const a = out.suv_bichhoo;
const z = out.suv_bichhoo_stock;
const b = out.suv_bichhoo_stage2;
const quicker = +((1 - b.zeroTo100S / a.zeroTo100S) * 100).toFixed(2);
const louder = +(b.idleBusMeanDb - a.idleBusMeanDb).toFixed(2);
const stockOff = +(Math.abs(z.zeroTo100S / a.zeroTo100S - 1) * 100).toFixed(2);
const brakeOff = +(Math.abs(z.brakeFrom100M / a.brakeFrom100M - 1) * 100).toFixed(2);
const sum = { stock: a, stage0: z, stage2: b, quickerPct: quicker, louderDb: louder, stage0OffPct: stockOff, stage0BrakeOffPct: brakeOff };
if (!(quicker >= 12 && quicker <= 22)) problems.push(`stage 2 is ${quicker} percent quicker to 100 km/h (want 12 to 22)`);
if (!(louder >= 2 && louder <= 5)) problems.push(`stage 2's note is ${louder} dB over stock at idle (want 2 to 5)`);
if (!(stockOff <= 1)) problems.push(`stage 0 takes ${z.zeroTo100S} s to 100 against ${a.zeroTo100S} s (${stockOff} percent, want 1 or less)`);
if (!(brakeOff <= 1)) problems.push(`stage 0 stops from 100 in ${z.brakeFrom100M} m against ${a.brakeFrom100M} m (${brakeOff} percent)`);
if (!(a.zeroTo100S >= 11 && a.zeroTo100S <= 13)) problems.push(`the stock car takes ${a.zeroTo100S} s to 100 (the drive feel band is 11 to 13)`);
S.log('build sheet drive', sum);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
