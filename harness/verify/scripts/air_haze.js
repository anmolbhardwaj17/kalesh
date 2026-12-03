// P2-833: the height haze under the light calibration, driven like a player. The game starts at the Janpath auto stand
// south of Connaught Place at 15:00 with --light-cal=on (the switch is the launch arg: no flag write). F8 turns fly
// mode on (a real key event, debug.fly key); at street height the haze factor (state().time.lightCal.haze, the drawing
// camera's height over the ground) must be the street's own (0.97 or more), shot ah_street; then E held climbs to
// about 70 m and the factor must fall to the air's (under 0.7 and within 0.03 of light_cal.gd haze_factor for that
// height with the data's gains), shot ah_air. F8 off at the end. Shots read by eye: the far city keeps its blocks.
const S = window.__sim;
const D = window.__game.debug;
const st = () => D.state();
const key = (k, down) => D.fly('key', down === undefined ? { key: k } : { key: k, down });
const r3 = (v) => Math.round(v * 1000) / 1000;
const problems = [];
const out = {};
await S.until(() => st().world && st().world.booted, { sim: 60, label: 'city booted' });
await S.until(() => st().world.ready && st().world.queue.attach === 0, { sim: 40, label: 'ring attached' });
await D.hud(false);
const cal = () => (st().time || {}).lightCal || {};
if (!cal().on) return S.failed('state().time.lightCal.on is not true: run with light-cal=on');
const air = cal().air || {};
if (!(air.haze_scale_m > 0)) return S.failed(`no air gains in state().time.lightCal.air (${JSON.stringify(air)})`);
// light_cal.gd haze_factor, the same maths
const expected = (h) => {
  const x = Math.max(h - 2, 0) / air.haze_scale_m;
  const f = x < 1e-4 ? 1 : (1 - Math.exp(-x)) / x;
  return Math.min(1, Math.max(air.haze_floor || 0, f));
};
await key('F8');
await S.until(() => st().fly && st().fly.on, { sim: 3, label: 'F8 turns fly mode on' });
await S.waitSim(1.5);
const h0 = cal().haze || {};
out.street = { flyHeight: r3(st().fly.height), haze: h0 };
S.log(`STREET fly height ${r3(st().fly.height)} m: haze ${JSON.stringify(h0)}`);
if (!(h0.factor >= 0.97)) problems.push(`street haze factor ${h0.factor} under 0.97 (height ${h0.height})`);
await S.shot('ah_street');
await key('E', true);
await S.until(() => st().fly.height > 68, { sim: 20, label: 'climb to 70 m' });
await key('E', false);
await S.until(() => st().world.ready && st().world.queue.attach === 0 && st().world.queue.reading === 0, { sim: 40, label: 'ring attached up high' });
await S.waitSim(1.5);
const h1 = cal().haze || {};
const e1 = expected(h1.height);
out.air = { flyHeight: r3(st().fly.height), haze: h1, expected: r3(e1) };
S.log(`AIR fly height ${r3(st().fly.height)} m: haze ${JSON.stringify(h1)}, expected factor ${r3(e1)}`);
if (!(h1.factor < 0.7)) problems.push(`air haze factor ${h1.factor} not under 0.7 at ${h1.height} m`);
if (!(Math.abs(h1.factor - e1) <= 0.03)) problems.push(`air haze factor ${h1.factor} is not haze_factor(${h1.height}) = ${r3(e1)}`);
if (!(h1.density < h0.density)) problems.push(`the haze did not thin: ${h0.density} at the street, ${h1.density} up high`);
await S.shot('ah_air');
await key('F8');
await S.until(() => st().fly && !st().fly.on, { sim: 10, label: 'F8 turns fly mode off' });
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
