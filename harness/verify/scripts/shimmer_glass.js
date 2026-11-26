// P2-356: the afternoon heat shimmer against vehicle glass. The full-screen shimmer (game/render/shaders/shimmer.gdshader,
// made by stylised_b.gd) repaints the picture from the copy taken before the transparent pass; drawn after the glass it
// erased the windows of every car (seen in the car bay by P2-329). Through city('heat') (game/debug/heat_probe.gd) the
// script draws all vehicle glass as flat magenta and counts it in the same held frame with the shimmer hidden (H) and
// shown (S): the glass survives when S is at least `keep` (0.95; the bay before the fix kept 0) of H. Then the
// shimmer's own mask (where it moves the picture, painted green): at a hot hour the far road must carry it (maskShare
// at least `minMask` in the views that look down a road; before the fix 0 on the city, which stands about 216 m up). Shots per view: <view>_shimmer_<tag> (the beauty frame, shimmer on), <view>_noshimmer_<tag> (off),
// <view>_heatmask_<tag> (the mask), <view>_glassflag_<tag> (the flagged glass under the shimmer).
// params: {bay: true} the car bay (load('carbay'), the shimmer added there by the probe, the bay views of P2-329) else
// the golden street (query vehicle=car) with the zone pd01's traffic (seed 7, settled `settle` s), then the player's car
// 9 m ahead of the camera facing south, north, west and east (car_*: always judged); {tag, views (names to keep),
// minGlassPx (300: a view must see this much glass, else it is not judged; at least one view must be judged), keep,
// minMask, maskViews}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const KEEP = P.keep ?? 0.95;
const MIN_GLASS = P.minGlassPx ?? 300;
const MIN_MASK = P.minMask ?? 0.01;
const problems = [];
const out = { views: {} };
const tag = P.tag || 'day';

// [name, x, z, heading, camera height m] (golden street fixed views, GOLDEN_STREET.md section 7)
const STREET = [
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
  ['pd01_fortside_to_market', 1340.6, -4229.8, 275, 1.7],
];
// [name, camera x, z, heading]: the player's car on the golden street's carriageways (south, north, west, east)
const CARS = [
  ['car_s', 1350.6, -4402.8, 183],
  ['car_n', 1350.6, -4380.8, 3],
  ['car_w', 1333.6, -4303.8, 274],
  ['car_e', 1349.6, -4307.8, 84],
];
const BAY = ['bay_front34', 'bay_front34_r', 'bay_rear34', 'bay_rear34_l'];
const MASK_VIEWS = P.maskViews || ['pd01_south_drive', 'pd01_stand'];

const heat = (o) => D.city('heat', o);
const held = async (fn) => {
  await D.hold({ at: D.clock().t + 1e-4 });
  await S.until(() => D.hold().paused, { sim: 2, label: 'hold' });
  try { return await fn(); } finally { await D.hold({ release: true }); }
};

const measure = async (name) => held(async () => {
  await D.frames(2);
  // the pass as the game has it now (hidden when the light is not hot: golden, dusk); the A/B shows it either way
  // (at strength 0 it still repaints the screen, so the glass check holds at every hour)
  const live = (await heat({})).shimmers.some((s) => s.visible);
  await heat({ flag: true });
  const r = { H: [], S: [] };
  for (let k = 0; k < 2; k++) {
    r.H.push((await heat({ shimmer: false, count: true })).flagPx);
    r.S.push((await heat({ shimmer: true, count: true })).flagPx);
  }
  await S.shot(`${name}_glassflag_${tag}`);
  await heat({ flag: false });
  const info = await heat({ mask: true, count: true });
  await S.shot(`${name}_heatmask_${tag}`);
  await heat({ mask: false });
  await D.frames(2);
  await S.shot(`${name}_shimmer_${tag}`);
  await heat({ shimmer: false });
  await D.frames(2);
  await S.shot(`${name}_noshimmer_${tag}`);
  await heat({ shimmer: live });
  const H = Math.max(...r.H);
  const Sv = Math.min(...r.S);
  const rec = { live, glassHidden: r.H, glassShown: r.S, keptShare: H > 0 ? Math.round((Sv / H) * 1000) / 1000 : null, maskShare: info.maskShare, shimmers: info.shimmers };
  rec.judged = H >= MIN_GLASS && info.shimmers.length > 0;
  if (rec.judged && Sv < KEEP * H) problems.push(`${name}: the shimmer erased vehicle glass: ${Sv} of ${H} glass pixels left (${rec.keptShare}, at least ${KEEP})`);
  out.views[name] = rec;
  S.log(name, { live, H: r.H, S: r.S, kept: rec.keptShare, maskShare: rec.maskShare, judged: rec.judged });
  return rec;
});

if (P.bay) {
  await D.load('carbay');
  await S.frames(3);
  D.hud(false);
  await D.timeOfDay({ hour: P.hour ?? 15.5, pin: true });
  await D.car('block', { at: 'none' });
  await S.waitSim(2.5);
  const a = await heat({ add: true });
  out.added = a.shimmers;
  for (const v of BAY) {
    if (P.views && !P.views.includes(v)) continue;
    await D.car('view', { name: v, body: true });
    await D.frames(3);
    await measure(v);
  }
} else {
  await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
  D.hud(false);
  const HOME = [1261.6, 0, -4161.3];
  await D.teleport(HOME);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: 'tiles attached at the golden street' });
  const st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
  if (!st.zone || st.zone.id !== 'pd01') return S.failed(`the zone pd01 did not start (${JSON.stringify(st.zone)})`);
  await S.waitSim(P.settle ?? 30);
  // the fixed views with the zone's traffic, then the player's car (vehicle=car) 9 m ahead of the camera on the road,
  // facing the four ways (the order the shimmer and the glass draw in turned with the view: P2-329 saw it facing south)
  const views = STREET.map(([name, x, z, heading, h]) => ({ name, x, z, heading, h }));
  for (const [name, x, z, heading] of CARS) views.push({ name, x, z, heading, h: 1.7, car: true });
  let traffic = true;
  for (const v of views) {
    if (P.views && !P.views.includes(v.name)) continue;
    if (v.car && traffic) {
      await D.traffic('stop');
      traffic = false;
    }
    const rad = (v.heading * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    // the car: 9 m ahead and 1.6 m to the left of the camera's line, nose along the view (a rear three-quarter)
    if (v.car) await D.teleport([v.x + fx * 9 + fz * 1.6, 0, v.z + fz * 9 - fx * 1.6, rad]);
    else await D.teleport([v.x - fx * 14, 0, v.z - fz * 14]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${v.name}: tiles attached` });
    await S.waitSim(1);
    const y = D.state().player.pos[1];
    await D.setCamera({ pos: [v.x, y + v.h, v.z], target: [v.x + fx * 40, y + v.h - (v.car ? 1.2 : -0.5), v.z + fz * 40] });
    await S.waitSim(1);
    const rec = await measure(v.name);
    if (v.car) {
      rec.car = D.state().player.model;
      if (!rec.judged && rec.shimmers.length) problems.push(`${v.name}: the player's car shows ${Math.max(...rec.glassHidden)} glass pixels, at least ${MIN_GLASS} (not staged)`);
    }
    if (P.minMask !== 0 && MASK_VIEWS.includes(v.name) && rec.live && !(rec.maskShare >= MIN_MASK)) {
      problems.push(`${v.name}: the heat shimmer moves ${(rec.maskShare * 100).toFixed(2)} % of the frame, at least ${(MIN_MASK * 100).toFixed(1)} % (the far road) at a hot hour`);
    }
  }
  if (traffic) await D.traffic('stop');
  await D.setCamera(null);
}
const judged = Object.values(out.views).filter((v) => v.judged).length;
out.judged = judged;
out.hour = D.state().time ? D.state().time.hour : null;
const anyShimmer = Object.values(out.views).some((v) => v.shimmers.length > 0);
if (anyShimmer && judged === 0) problems.push(`no view saw ${MIN_GLASS} or more glass pixels with the shimmer on: nothing judged`);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
