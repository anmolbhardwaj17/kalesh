// P2-331: the body loft in the car bay (load('carbay')). car('loft', {body: 'test_saloon'}) shows the lofted skin of the
// test saloon (game/data/vehicles/platform/bodies/test_saloon.json, built by game/vehicles/platform/body/loft.gd) where
// the car stands, on four axle stands, the car hidden; the views are the bay's fixed views (car('view')). Nothing is
// moved: the bay camera poses from the car where it stands.
//  1. the build: four levels, the triangles in range (player 14,000 to 18,000, traffic 4,000 to 5,000, level 1 1,400
//     to 2,000, level 2 400 to 600), all levels built in under 150 ms, the second load cached.
//  2. the stripe views at the player level: bay_zebra_side, bay_zebra_front34 (and bay_zebra_rear34: the tail), then
//     the paint views bay_side_loft, bay_front34_loft and a close one of the nose corner (bay_lamp_fl_loft).
//  3. the lower levels in the stripe test (bay_zebra_front34_traffic, _l1, _l2) and in paint at bay_side.
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
const problems = [];
const sum = {};
await D.car('block', { at: 'none' });
await S.waitSim(2.5);
const view = async (name, opts = {}) => { await D.car('view', { name, ...opts }); await D.frames(3); };

const b = await D.car('loft', { body: 'test_saloon', level: 0 });
sum.build = b;
S.log('loft build', b);
const want = [[14000, 18000], [4000, 5000], [1400, 2000], [400, 600]];
(b.levels || []).forEach((t, i) => { if (!(t >= want[i][0] && t <= want[i][1])) problems.push(`level ${i} has ${t} triangles (${want[i][0]} to ${want[i][1]})`); });
if (!b.levels || b.levels.length !== 4) problems.push(`the loft built ${b.levels ? b.levels.length : 0} levels (4)`);
if (!(b.buildMs < 150)) problems.push(`all levels built in ${b.buildMs} ms (under 150)`);
const again = await D.car('loft', { body: 'test_saloon', level: 0 });
sum.cached = { cached: again.cached, buildMs: again.buildMs };
if (!again.cached || again.buildMs !== b.buildMs) problems.push(`the second load is not the cached build (${JSON.stringify(sum.cached)})`);

for (const name of ['bay_zebra_side', 'bay_zebra_front34']) {
  await view(name);
  await S.shot(name);
}
await view('bay_rear34', { zebra: true });
await S.shot('bay_zebra_rear34');
await view('bay_side');
await S.shot('bay_side_loft');
await view('bay_front34');
await S.shot('bay_front34_loft');
await view('bay_lamp_fl');
await S.shot('bay_lamp_fl_loft');

sum.levels = [];
for (const [lv, tag] of [[1, 'traffic'], [2, 'l1'], [3, 'l2']]) {
  const r = await D.car('loft', { body: 'test_saloon', level: lv });
  sum.levels.push({ level: r.level, tris: r.tris, stations: r.stations, points: r.points });
  await view('bay_zebra_front34');
  await S.shot(`bay_zebra_front34_${tag}`);
  await view('bay_side');
  await S.shot(`bay_side_loft_${tag}`);
}
await D.car('loft', { body: '' });
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
