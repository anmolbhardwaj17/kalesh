// P2-012: the far rings at speed. The stream_140 drive (the scripted path of the streaming scenarios) from Connaught
// Place to the ITO crossing (route cp_ito of stream_routes.json) at 140 km/h on the full tiles with the far rings on.
// Every second of sim it reads city('lod'): the triangles drawn against the no-LOD estimate (the tiles within 900 m at
// full detail: baked meshes plus facade modules, game/debug/far_probe.gd), so `cut` is the share LOD takes away (a
// floor: trees, people, cars and props are drawn but not in the estimate). Then it leaves the drive running for the
// scenario's perf window (frame p95). params: {route, frames: n} with frames, the play camera is shot every `everyS`
// (default 0.25 s of sim) for n shots (the pop check sequence; that run is not a perf run), {minCut} (default 0.85).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const load0 = PW ? PW.load() : null;
const SPEED = P.speedKmh ?? 140;
await S.frames(3);
const w0 = D.state().world;
if (!w0) return S.failed('no streamed city: this scenario needs the full pilot tiles (--tiles=full)');
if (!w0.farRing) return S.failed('no far ring in this world: bake it with node tools/bake/lod/build.ts');
const problems = [];
if (w0.bakeHash !== R.bakeHash) problems.push(`the routes were made for bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_stream_routes.mjs`);
const route = R.routes[P.route || 'cp_ito'];
if (!route) return S.failed(`no route ${P.route || 'cp_ito'} in the data file`);
await D.hud(false);
await D.teleport(route.points[0]);
await S.until(() => { const f = D.state().world.farRing; return D.state().world.ready && f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 30, label: 'the ring and the far ring at the start' });
await D.stream('path', { points: route.points, speedKmh: SPEED });
if (P.frames) {
  // the pop check: the play camera every everyS of sim while the city streams past
  await S.waitSim(P.leadS ?? 6);
  const every = P.everyS ?? 0.25;
  const shots = [];
  for (let i = 0; i < P.frames; i++) {
    const name = `${P.prefix || 'city_lod_140_frame'}_${String(i).padStart(2, '0')}`;
    await S.shot(name);
    const f = D.state().world.farRing;
    shots.push({ name, t: S.clock().t, shellsShown: f.shells.shown, held: f.shells.held });
    await S.waitSim(every);
  }
  await D.stream('path', { stop: true });
  S.log('frames', shots);
  return S.ok({ frames: shots.length, everyS: every, speedKmh: SPEED, shots });
}
await D.stream('record', { on: true, skipS: 2 });
const samples = [];
for (let i = 0; i < (P.samples ?? 12); i++) {
  await S.waitSim(1);
  const l = await D.city('lod');
  samples.push({ t: Math.round(S.clock().t * 10) / 10, drawn: l.drawnTris, noLod: l.noLod.tris, cut: Math.round(l.cut * 10000) / 10000, tiles: l.noLod.tiles, shells: l.far.shells.shown, focus: l.focus });
}
const r = await D.stream('record', { on: false });
const cuts = samples.map((s) => s.cut);
const minCut = Math.min(...cuts);
const meanCut = cuts.reduce((a, b) => a + b, 0) / cuts.length;
if (r.over33 > 0) problems.push(`${r.over33} frame(s) over 33 ms after the first 2 s: ${JSON.stringify(r.over33List.slice(0, 6))}`);
if (!(minCut >= (P.minCut ?? 0.85))) problems.push(`triangle cut ${minCut.toFixed(3)} at its lowest, under ${P.minCut ?? 0.85}`);
const info = await D.stream('info');
if (!info.path.running) problems.push('the drive stopped before the perf window');
if (info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
const far = D.state().world.farRing;
const load1 = PW ? PW.load() : null;
const summary = {
  route: P.route || 'cp_ito', speedKmh: SPEED, cut: { min: minCut, mean: Math.round(meanCut * 10000) / 10000 }, samples,
  frameMs: r.frameMs, over33: r.over33, drawCalls: r.drawCalls, heldMax: r.heldMax, far: { shells: far.shells, sky: far.sky, edgeM: far.edgeM },
  load: load0 != null && load1 != null ? Math.max(load0, load1) : load1 ?? load0,
};
S.log(`cut min ${(minCut * 100).toFixed(1)}% mean ${(meanCut * 100).toFixed(1)}%; ${r.over33} frames over 33 ms; far ring ${far.shells.tris} shell + ${far.sky.tris} sky triangles, ${((far.shells.bytes + far.sky.bytes) / 1048576).toFixed(1)} MB; load ${summary.load}`);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
