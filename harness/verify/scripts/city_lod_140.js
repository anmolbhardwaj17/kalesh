// P2-012: the far rings at speed. The stream_140 drive (the scripted path of the streaming scenarios) from Connaught
// Place to the ITO crossing (route cp_ito of stream_routes.json) at 140 km/h on the city the player plays (the composite since P2-692) with the far rings on.
// Every second of sim it reads city('lod'): the triangles drawn against the no-LOD estimate (the tiles within 900 m at
// full detail: baked meshes, facade modules and, since P2-524, the tiles' trees, props and plot items at the full
// detail of one such item on the live tiles; game/debug/far_probe.gd), so `cut` is the share LOD takes away (a floor:
// landmarks, people, cars and parked models are drawn but not in the estimate; `cutBase` is the P2-012 estimate). Then it leaves the drive running for the
// scenario's perf window (frame p95). params: {route, frames: n} with frames, the play camera is shot every `everyS`
// (default 0.25 s of sim) for n shots (the pop check sequence; that run is not a perf run), {minCut} (default 0.85),
// {split: true} (P2-531) logs the CPU split of the recording (bench('split'): its six longest frames by logic, by bucket).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const load0 = PW ? PW.load() : null;
const SPEED = P.speedKmh ?? 140;
await S.frames(3);
const w0 = D.state().world;
if (!w0) return S.failed('no streamed city: this scenario needs the composite city or the pilot tiles (npm run rimtiles, npm run bake -- pilot)');
if (!w0.farRing) return S.failed("no far ring in this world: verify checks the inputs first (needs farRing, tileset.mjs farRingInputs); the game log line 'far ring:' says why");
const problems = [];
if (w0.bakeHash !== R.bakeHash) problems.push(`the routes were made for bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_stream_routes.mjs`);
const route = R.routes[P.route || 'cp_ito'];
if (!route) return S.failed(`no route ${P.route || 'cp_ito'} in the data file`);
await D.hud(false);
await D.teleport(route.points[0]);
await S.until(() => { const f = D.state().world.farRing; return D.state().world.ready && f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 30, label: 'the ring and the far ring at the start' });
// P2-524: the probe measures its per-item triangles once (a scene walk of about 10 ms), here before the drive and
// the recording, so every later call is a cheap loop over index rows
const cal = await D.city('lod', { calibrate: true });
S.log('lod calibration', { per: cal.noLod.per, probeMs: cal.probeMs });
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
// P2-531 {split: true}: the CPU split by system for the recording (bench('split'), its six longest frames by logic)
if (P.split) await D.bench('split', { on: true });
// (P2-524) the probe samples itself every second of sim from the game's frame (city('lod', {watch})): no hook round
// trip a second inside the recording
await D.city('lod', { watch: true, everyS: 1 });
await S.waitSim((P.samples ?? 12) + 0.5);
const samples = (await D.city('lod', { watch: false })).samples;
const r = await D.stream('record', { on: false });
if (P.split) {
  const sp = (await D.bench('split', { on: false })) || {};
  S.log('split', { buckets: sp.buckets, bySystem: sp.bySystem, worst: sp.worst, processNodes: sp.processNodes });
}
if (!samples.length) return S.failed('the lod watch took no sample');
const cuts = samples.map((s) => s.cut);
const minCut = Math.min(...cuts);
const meanCut = cuts.reduce((a, b) => a + b, 0) / cuts.length;
const minCutBase = Math.min(...samples.map((s) => s.cutBase));
const probeMsMax = Math.max(...samples.map((s) => s.probeMs ?? 0));
if (r.over33 > 0) problems.push(`${r.over33} frame(s) over 33 ms after the first 2 s: ${JSON.stringify(r.over33List.slice(0, 6))}`);
if (!(minCut >= (P.minCut ?? 0.85))) problems.push(`triangle cut ${minCut.toFixed(3)} at its lowest, under ${P.minCut ?? 0.85}`);
const info = await D.stream('info');
if (!info.path.running) problems.push('the drive stopped before the perf window');
if (info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
const far = D.state().world.farRing;
const load1 = PW ? PW.load() : null;
const summary = {
  route: P.route || 'cp_ito', speedKmh: SPEED, cut: { min: minCut, mean: Math.round(meanCut * 10000) / 10000, minBase: minCutBase }, per: cal.noLod.per, probeMsMax, samples,
  frameMs: r.frameMs, over33: r.over33, drawCalls: r.drawCalls, heldMax: r.heldMax, far: { shells: far.shells, sky: far.sky, edgeM: far.edgeM },
  load: load0 != null && load1 != null ? Math.max(load0, load1) : load1 ?? load0,
};
S.log(`cut min ${(minCut * 100).toFixed(1)}% mean ${(meanCut * 100).toFixed(1)}% (meshes and modules only: min ${(minCutBase * 100).toFixed(1)}%); probe ${probeMsMax} ms at most; ${r.over33} frames over 33 ms; far ring ${far.shells.tris} shell + ${far.sky.tris} sky triangles, ${((far.shells.bytes + far.sky.bytes) / 1048576).toFixed(1)} MB; load ${summary.load}`);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
