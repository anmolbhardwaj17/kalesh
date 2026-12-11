// P2-1190: the sun shadow calls of the streamed tiles. At the boot view (the default spawn, as perf_baseline) and at
// the golden corridor views (pd01_market_fp_n, pd01_crossing_chowk): a perf window (3D calls, the shadow part of them,
// HUD canvas calls, frame p95) with the 1 minute load, the casting nodes by group (stream layers casters) and, for each
// group of `ablate`, its shadow calls (the window with that group's casting off, minus the window with it on). Then
// shots from the car seat (1.25 m on the carriageway) and on foot (1.7 m, a kerb, median, wall or plot about 10 m off)
// and of the Vikas Marg deck's shadow (10 m and 3 m),
// HUD off: tc_<view>_<tag>. Last the tile attach steps (stream info stepMs: p50, p95, max of the last 256 per system)
// and the worker prepare time per tile. Run it twice for an A/B: tag before with query style-off=casters (every tile
// mesh casts as it did before P2-1190), tag after without. Measures and shoots only: it fails when the city is not up.
// params: {tag, windowMs, ablate: [names], views: [[name, x, z, heading, h]], shots: [[name, [ex, ez, eh], [tx, tz, th]]]}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const TAG = P.tag || 'after';
const WIN = P.windowMs ?? 1500;
const ABLATE = P.ablate ?? ['ground_roads', 'Plots_static', 'Plots_small', 'Plots_vehicles', 'casters'];
const VIEWS = P.views ?? [
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
];
// eye [x, z, height over the ground], target [x, z, height]: car seat on the carriageway, on foot about 10 m from the kerb, median or wall
const SHOTS = P.shots ?? [
  ['market_car', [1311.0, -4170.0, 1.25], [1316.0, -4215.0, 0.6]],
  ['market_foot10', [1306.5, -4187.8, 1.7], [1313.4, -4227.2, 0.4]],
  ['chowk_car', [1338.0, -4330.0, 1.25], [1333.0, -4295.0, 0.6]],
  ['chowk_foot10', [1333.6, -4303.8, 1.7], [1293.7, -4306.6, 0.4]],
  // a deck's shadow on the ground under it (the flat road kept where it stands over the ground): the Vikas Marg bridge
  // from the east bank at 10 m and at 3 m (river_sheet's vikas_bank_10m and the owner complaint view vikas_bank_3m)
  ['vikas_deck_10m', [3335.0, -1258.0, 10.0], [3306.7, -1229.7, 0.0]],
  ['vikas_deck_3m', [3320.0, -1285.0, 3.0], [3291.9, -1215.5, 0.0]],
];
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
const load = () => (window.__hostLoad ? window.__hostLoad().avg1 : null);
const cores = () => (window.__hostLoad ? window.__hostLoad().cores : null);
await S.until(() => D.state().world && D.state().world.ready, { sim: 40, label: 'the city ring is attached' });
const settled = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
const ground = async (x, z) => {
  const s = ((await D.city('surface', { points: [[x, z]] })) || [])[0] || {};
  return Number.isFinite(s.drawnY) && s.drawn !== false ? s.drawnY : Number.isFinite(s.colliderY) && s.hit ? s.colliderY : D.state().player.pos[1];
};
const measure = async (name) => {
  await D.frames(4);
  const l0 = load();
  const p = await D.perf(WIN);
  const row = { calls3d: p.drawCalls3d, shadow: p.shadowDrawCalls, visible: num(p.drawCalls3d) && num(p.shadowDrawCalls) ? p.drawCalls3d - p.shadowDrawCalls : null, hud: p.canvasDrawCalls, p95FrameMs: r2(p.p95FrameMs), tris: p.triangles, load: [l0, load()], cores: cores(), groups: {} };
  const census = ((await D.stream('layers', { casters: true })) || {}).casters || {};
  for (const g of ABLATE) {
    const c = Object.entries(census).filter(([k]) => k === g || k.startsWith(`${g}_`) || (g === 'casters' && k.includes('casters')));
    if (!c.length) continue;
    const nodes = c.reduce((a, [, v]) => a + v.nodes, 0);
    const surfaces = c.reduce((a, [, v]) => a + v.surfaces, 0);
    const pattern = g === 'casters' ? '*casters*' : g;
    await D.stream('layers', { cast: 'off', of: [pattern] });
    await D.frames(4);
    const q = await D.perf(Math.min(WIN, 800));
    await D.stream('layers', { cast: 'restore', of: [pattern] });
    row.groups[g] = { nodes, surfaces, shadowCalls: num(q.shadowDrawCalls) ? row.shadow - q.shadowDrawCalls : null };
  }
  row.census = Object.fromEntries(Object.entries(census).sort((a, b) => b[1].surfaces - a[1].surfaces).slice(0, 14).map(([k, v]) => [k, `${v.nodes}n/${v.surfaces}s${v.only ? `/${v.only}only` : ''}`]));
  const gs = Object.entries(row.groups).map(([k, v]) => `${k} ${v.shadowCalls} (${v.nodes} nodes, ${v.surfaces} surfaces)`).join(', ');
  S.log(`CASTERS ${name} ${TAG}: 3D ${row.calls3d} (visible ${row.visible}, shadow ${row.shadow}), HUD ${row.hud}, p95 ${row.p95FrameMs} ms, ${Math.round((row.tris || 0) / 1000)}k tris; load ${row.load.join('/')} of ${row.cores} cores; shadow calls by group: ${gs}`);
  return row;
};
const out = { tag: TAG, views: {} };
await settled('boot: tiles attached');
await S.waitSim(2);
const want = ['ground_roads:attach', 'plot_dress:attach', 'ground_roads:dispose', 'plot_dress:dispose'];
const stepLine = (steps) => want.filter((k) => steps[k]).map((k) => `${k} p50 ${steps[k].p50} p95 ${steps[k].p95} max ${steps[k].max} ms (${steps[k].n} steps)`).join('; ');
const bootSteps = ((await D.stream('info')) || {}).stepMs || {};
S.log(`ATTACH boot ${TAG} (the boot burst only): ${stepLine(bootSteps)}`);
out.views.boot = await measure('boot');
for (const [name, x, z, heading, h] of VIEWS) {
  const a = (heading * Math.PI) / 180;
  const dx = Math.sin(a);
  const dz = -Math.cos(a);
  await D.teleport([x - dx * 14, 0, z - dz * 14]);
  await settled(`${name}: tiles attached`);
  const gy = await ground(x, z);
  await D.setCamera({ pos: [x, gy + h, z], target: [x + dx * 40, gy + h - 0.6, z + dz * 40] });
  await S.waitSim(3);
  out.views[name] = await measure(name);
}
await D.hud(false);
for (const [name, [ex, ez, eh], [tx, tz, th]] of SHOTS) {
  const at = D.state().player?.pos || [ex, 0, ez];
  if (Math.hypot(at[0] - ex, at[2] - ez) > 150) {
    await D.setCamera(null);
    await D.teleport([ex, 0, ez]);
    await settled(`${name}: tiles attached`);
  }
  const gy = await ground(ex, ez);
  const ty = await ground(tx, tz);
  await D.setCamera({ pos: [ex, gy + eh, ez], target: [tx, ty + th, tz] });
  await S.waitSim(1.5);
  await S.shot(`tc_${name}_${TAG}`);
}
await D.setCamera(null);
const info = (await D.stream('info')) || {};
const steps = info.stepMs || {};
out.steps = Object.fromEntries(want.filter((k) => steps[k]).map((k) => [k, steps[k]]));
const pu = info.prepareUs || {};
const nRead = info.tilesRead || 0;
out.prepareMsPerTile = Object.fromEntries(['ground_roads', 'plot_dress'].filter((k) => pu[k] != null && nRead > 0).map((k) => [k, r2(pu[k] / 1000 / nRead)]));
S.log(`ATTACH ${TAG} (boot, two teleports and the bridge): ${stepLine(steps)}; prepare per tile (worker) ${JSON.stringify(out.prepareMsPerTile)} over ${nRead} tiles; load ${load()} of ${cores()} cores`);
return S.ok(out);
