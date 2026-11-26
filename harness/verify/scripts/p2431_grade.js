// P2-431: the golden corridor's ten fixed views (golden_pd01_views.js, GOLDEN_STREET.md section 7) shot with their
// region views for the grade checks: after each shot <view>_<tag> the material probe draws the same camera flat by
// world normal (city('materials', {regionsPng}), game/debug/material_probe.gd: sky black, upright red, up-facing green,
// down-facing blue, trees white) to <dir>/<view>_<tag>.png. The top view has no sky in frame, so `topSky` adds
// pd01_top_sky_<tag>: the same place and height looking north at the horizon, for the sky's hue over the top view.
// tools/look/grade_regions.mjs reads the pairs. Params: {dir (absolute, or relative to the repository; default harness/reports/look/regions), only: [views], tag (default day, dusk or
// night from the hour), topSky}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  ['pd01_top', 1341.6, -4232.8, -1, 320],
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_market_fp_s', 1323.8, -4287.8, 190, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
  ['pd01_chowk_mouth_w', 1313.6, -4304.8, 274, 1.7],
  ['pd01_chowk_to_fort', 1281.6, -4306.8, 94, 1.7],
  ['pd01_to_lahori', 1349.6, -4307.8, 84, 1.7],
  ['pd01_fortside_to_market', 1340.6, -4229.8, 275, 1.7],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7],
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4],
];
if (P.topSky) VIEWS.push(['pd01_top_sky', 1341.6, -4232.8, 0, 320]);
const DIR = P.dir || 'harness/reports/look/regions';
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const tagOf = (hour) => (hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night');
// `hours` [{hour, tag}] relights the look in place between passes (timeOfDay pinned): one boot for several lights
const passes = P.hours || [{ hour: null, tag: P.tag }];
const out = { passes: [] };
for (const pass of passes) {
if (pass.hour != null) {
  await D.timeOfDay({ hour: pass.hour, pin: true });
  await S.waitSim(1);
}
const hour = D.state().time ? D.state().time.hour : 15;
const tag = pass.tag || tagOf(hour);
const rec = { tag, hour, views: {} };
out.passes.push(rec);
for (const [name, x, z, heading, h] of VIEWS) {
  const only = pass.only || P.only;
  if (only && !only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = heading < 0 ? 0 : Math.sin(rad);
  const fz = heading < 0 ? 0 : -Math.cos(rad);
  const ok = await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.06], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(heading < 0 || h > 100 ? 3 : 2);
  await S.shot(`${name}_${tag}`);
  const r = await D.city('materials', { regionsPng: `${DIR}/${name}_${tag}.png`, rangeM: 6000 });
  rec.views[name] = { teleport: ok, y: Math.round(y * 10) / 10, regions: r && r.ok !== false ? (r.result || r).regionsPng : r };
}
}
await D.setCamera(null);
return S.ok(out);
