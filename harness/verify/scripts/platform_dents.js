// P2-336: the dents' unit shots and the save's round trip in the car bay (load('carbay')), the car staged as
// platform_import stages it (car('block'); nothing moves the car). car('hit') takes the path a contact takes
// (car_damage.gd hit) with a hit in the car's Lean frame: a head-on hit on the nose at 60 km/h and a side scrape along
// the left doors (a row of sliding hits, as a scrape along a wall lays them). Shots p2336_hit_<view> (bay_front34,
// bay_side and close views at 1 to 3 m). Checks: glass and lamps move 0 mm and no vertex passes its part's cap
// (car('damage', {measure})). The round trip: bay_front34 kept (car('frame', {keep})), damage_state() (car('dstate'),
// under 400 bytes packed), the bay reloaded with a fresh car, apply_damage_state() (car('dapply')), bay_front34 again:
// under 0.5 percent of the pixels apart (car('frame', {diff}): a channel over 8 of 255; over 2 printed too).
// params: {car (default suv_bichhoo), only (a list of hit names: nose, scrape)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const CAR = P.car || 'suv_bichhoo';
const problems = [];
const stage = async () => {
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: 15.5, pin: true });
  const use = await D.vehicle('use', { id: CAR });
  if (!use || use.ok === false) problems.push(`vehicle('use') did not take ${CAR}`);
  await D.car('block', { at: 'none' });
  await S.waitSim(2.5);
};
await stage();
const m0 = await D.car('damage', { measure: true });
const FZ = m0.measure.frontZ;
const want = P.only || ['nose', 'scrape'];
const hits = [];
if (want.includes('nose')) {
  hits.push(await D.car('hit', { at: [-0.05, 0.62, FZ + 0.05], dir: [0, 0, 1], kmh: 60, spread: 0.35 }));
}
if (want.includes('scrape')) {
  // a sideswipe along the left side at 10 km/h of speed change (platform_scrape reads about 6): the contact slides back
  // along the doors, as platform_scrape lays it
  for (const z of [-1.3, -0.85, -0.4, 0.05, 0.5]) {
    hits.push(await D.car('hit', { at: [-0.95, 0.78, z], dir: [1, 0, 0.05], kmh: 10, slideKmh: 30, slideDir: [0, 0, 1], spread: 0.1 }));
  }
}
const dm = await D.car('damage', { measure: true });
S.log('dents', { count: dm.count, health: dm.health, dents: dm.dents, parts: dm.measure.parts, overCap: dm.measure.overCap, glassMm: dm.measure.glassMm, lampMm: dm.measure.lampMm, measureMs: dm.measure.ms });
if (dm.measure.overCap > 0) problems.push(`${dm.measure.overCap} vertices past their part's cap`);
if (dm.measure.glassMm > 0 || dm.measure.lampMm > 0) problems.push(`glass moved ${dm.measure.glassMm} mm, lamps ${dm.measure.lampMm} mm`);
// the bake (round 2, dent_bake.gd): the drawn moves read back from the car's dent texture against the field's CPU sum,
// and every moved vertex's grid cell lists a dent (the pixels shade it)
await D.frames(3);
const bk = await D.car('dents', { check: true, step: 3 });
S.log('bake', bk);
if (!bk.check || !(bk.check.maxErrMm <= 0.5)) problems.push(`the baked moves differ from the field by ${bk.check && bk.check.maxErrMm} mm (want 0.5 at most)`);
if (bk.check && bk.check.covered < bk.check.moved) problems.push(`${bk.check.moved - bk.check.covered} moved vertices sit in grid cells with no dent`);
if (bk.check && bk.check.unbaked > 0) problems.push(`${bk.check.unbaked} vertex texels never baked`);
const CLOSE = {
  close_front34: [[-2.3, 1.5, -3.6], [-0.4, 0.8, -1.4], 40],
  close_bumper: [[-1.5, 0.95, -3.35], [-0.55, 0.62, -2.35], 45],
  close_nose: [[-0.6, 1.0, -4.3], [0.0, 0.6, -2.3], 45],
  close_side: [[-2.9, 1.25, 0.9], [-0.9, 1.0, 1.0], 40],
  close_doors: [[-2.6, 1.1, -1.9], [-0.9, 0.8, -0.4], 45],
};
const shots = async (tag) => {
  for (const v of ['bay_front34', 'bay_side']) {
    await D.car('view', { name: v, body: true });
    await D.frames(4);
    await S.shot(`${tag}_${v}`);
  }
  for (const [k, [eye, at, fov]] of Object.entries(CLOSE)) {
    await D.car('view', { name: 'bay_front', body: true, eye, target: at, fov });
    await D.frames(4);
    await S.shot(`${tag}_${k}`);
  }
};
await shots('p2336_hit');
// the save's round trip
await D.car('view', { name: 'bay_front34', body: true });
await D.frames(6);
await D.car('frame', { keep: 'before' });
const st = await D.car('dstate');
await stage();
const ap = await D.car('dapply', { state: st.state });
await D.car('view', { name: 'bay_front34', body: true });
await D.frames(6);
const diff = await D.car('frame', { diff: 'before' });
await S.shot('p2336_hit_bay_front34_loaded');
const sum = { car: CAR, bake: bk.check, round: { packedBytes: st.packedBytes, dents: ap.count, health: ap.health, diff }, count: dm.count, parts: dm.measure.parts,
  glassMm: dm.measure.glassMm, lampMm: dm.measure.lampMm, overCap: dm.measure.overCap };
S.log('round trip', sum.round);
if (!(st.packedBytes < 400)) problems.push(`the packed state is ${st.packedBytes} bytes (want under 400)`);
if (ap.count !== dm.count) problems.push(`the loaded car has ${ap.count} dents of ${dm.count}`);
if (!(diff && diff.pct8 < 0.5)) problems.push(`bay_front34 after the load differs in ${diff && diff.pct8} percent of its pixels (want under 0.5)`);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
