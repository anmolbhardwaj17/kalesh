// P1-019: the streaming gate. A scripted drive across the pilot centre (India Gate to the Red Fort by ITO, on the lanes of
// harness/data/fixtures/stream_routes.json) at 200 km/h for 60 s of sim on the full baked tiles (--tiles=full). The game
// records every drawn frame (debug stream('record')):
//   no frame over 33 ms after the first 2 s; the streaming work of a frame at most 1 ms at p99; at most 3 collider chunks
//   attached in any frame and never with a mesh step; no burst while driving; the loaded tiles stay under the cap.
// The drive goes on after the script, so the scenario's perf window (scene kind city) measures the city while it streams.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData;
// P2-508 params: {route} a route of the data file (default across; stream_*_pd01 drive routes pd01_200 and pd01_140
// of stream_routes_pd01.json through the golden street with life on), {measureOnly} hitches are findings, not failures
// (the drive is a measurement of the rich street, judged only in a quiet window); the load is printed either way.
// P2-517 {split: true}: the CPU split by system of the recording (bench('split'): its six longest frames by logic, by
// bucket and sim file), logged and kept as summary.split.
// P2-553 {seconds: n | 'route'} the sim seconds of the drive ('route': the whole route at the speed, less 250 m);
// {coreP99} the streaming step's p99 line (default 1 ms); {composite: true} the composite city (stream_far_200 on
// stream_routes_far.json): the data's compositeHash must be the city's, the tile bytes held stay under the cap, and
// {noInfraBuilds: true} no infra entry is built in script during the drive (the baked store's hits and builds printed).
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const load0 = PW ? PW.load() : null;
const SPEED = 200;
await S.frames(3);
const w0 = D.state().world;
if (!w0) return S.failed('no streamed city: this scenario needs the full pilot tiles (--tiles=full; bake them with `npm run bake -- pilot`)');
const problems = [];
if (!P.composite && w0.bakeHash !== R.bakeHash) problems.push(`the routes were made for bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_stream_routes.mjs`);
const route = R.routes[P.route || 'across'];
if (!route) return S.failed(`no route ${P.route} in the data file`);
const SECONDS = P.seconds === 'route' ? Math.floor((route.lengthM - 250) / (SPEED / 3.6)) : Number(P.seconds) || 60;
const CORE_P99 = Number(P.coreP99) || 1.0;
if (P.composite) {
  const c = w0.city;
  if (!c) return S.failed('the city did not stream the composite (state().world.city is null): npm run rimtiles');
  if (c.compositeHash !== R.compositeHash) problems.push(`the route was made for composite ${R.compositeHash}, the city is ${c.compositeHash}: run node tools/fixtures/gen_far_routes.mjs`);
}
if (route.lengthM < (SPEED / 3.6) * SECONDS + 200) return S.failed(`the route is ${route.lengthM} m, too short for ${SECONDS} s at ${SPEED} km/h`);
await D.teleport(route.points[0]);
const start = await D.stream('info');
S.log('start', { tiles: start.tiles, queue: start.queue, loadMs: start.loadMs });
await D.stream('path', { points: route.points, speedKmh: SPEED });
const infraLibs = (b) => Object.fromEntries(Object.entries(b || {}).filter(([k]) => k.startsWith('infra')));
const baked0 = infraLibs(start.baked);
await D.stream('record', { on: true, skipS: 2 });
if (P.split) await D.bench('split', { on: true });
await S.waitSim(SECONDS);
const r = await D.stream('record', { on: false });
let split = null;
if (P.split) {
  const sp = (await D.bench('split', { on: false })) || {};
  split = { buckets: sp.buckets, bySystem: sp.bySystem, worst: sp.worst };
  S.log('split', { ...split, processNodes: sp.processNodes });
}
S.log('record', r);
await S.shot(P.shot || 'stream_200');
const end = await D.stream('info');
const moved = r.path.s;
// the infra entries of the drive: read from the baked store (hit) or built in script (built), per library
const bakedDrive = {};
for (const [lib, v] of Object.entries(infraLibs(end.baked))) {
  const was = baked0[lib] || {};
  bakedDrive[lib] = { hit: (v.hit || 0) - (was.hit || 0), built: (v.built || 0) - (was.built || 0), miss: (v.miss || 0) - (was.miss || 0), stale: (v.stale || 0) - (was.stale || 0) };
}
const builtInScript = Object.values(bakedDrive).reduce((a, v) => a + v.built, 0);
S.log('baked infra over the drive', bakedDrive);
if (!(r.simS >= SECONDS - 0.5)) problems.push(`recorded only ${r.simS.toFixed(1)} s of sim`);
if (!(moved >= (SPEED / 3.6) * (SECONDS - 1))) problems.push(`the drive covered ${moved.toFixed(0)} m in ${SECONDS} s, not 200 km/h`);
if (r.over33 > 0) problems.push(`${r.over33} frame(s) over 33 ms after the first 2 s: ${JSON.stringify(r.over33List.slice(0, 6))}`);
if (!(r.attachMs.p99 <= 1.0)) problems.push(`attach work p99 ${r.attachMs.p99.toFixed(2)} ms a frame, over 1 ms`);
if (!(r.coreMs.p99 <= CORE_P99)) problems.push(`the whole streaming step p99 ${r.coreMs.p99.toFixed(2)} ms a frame, over ${CORE_P99} ms`);
if (P.composite && r.heldMBMax !== undefined && !(r.heldMBMax * 1048576 <= start.cap.bytes)) problems.push(`${r.heldMBMax} MB of tile files held, over the cap ${Math.round(start.cap.bytes / 1048576)} MB`);
if (P.noInfraBuilds && builtInScript > 0) problems.push(`${builtInScript} infra entries built in script during the drive (${JSON.stringify(bakedDrive)}): run npm run build (tools/libs/bake.mjs)`);
if (P.noInfraBuilds && !Object.values(bakedDrive).some((v) => v.hit > 0)) problems.push('no infra entry was read from the baked store: the drive met no infra');
if (r.chunksMax > 3) problems.push(`${r.chunksMax} collider chunks attached in one frame (cap 3)`);
if (r.mixedFrames > 0) problems.push(`${r.mixedFrames} frame(s) attached a mesh and a collider chunk`);
if (r.burstFrames > 0) problems.push(`${r.burstFrames} burst frame(s) while driving`);
if (!(r.tilesRead >= 20)) problems.push(`only ${r.tilesRead} tiles were read: the drive did not stream`);
if (!(r.chunkFrames > 100)) problems.push(`only ${r.chunkFrames} frames attached collider chunks`);
if (r.heldMax > r.capTiles) problems.push(`${r.heldMax} tiles held, over the cap ${r.capTiles}`);
if (end.errors.length) problems.push(`tile errors: ${end.errors.join('; ')}`);
// (P2-554) {farMB}: the far ring's file bytes held at once (shells, skyline and skirt; its running peak) stay under farMB
const farEnd = D.state().world.farRing;
const farPeakMB = farEnd ? Math.round((farEnd.bytesPeak / 1048576) * 10) / 10 : null;
if (P.farMB != null) {
  if (!farEnd) problems.push('no far ring in this world: npm run farlod:city');
  else if (!(farPeakMB <= P.farMB)) problems.push(`the far ring held ${farPeakMB} MB at its peak, over ${P.farMB} MB`);
  else if (!farEnd.composite) problems.push(`the far ring is the pilot's (${farEnd.folder}), not the composite's: npm run farlod:city`);
}
const summary = {
  frames: r.frames, frameMs: r.frameMs, over33: r.over33, attachMs: r.attachMs, coreMs: r.coreMs, chunksMax: r.chunksMax, chunkFrames: r.chunkFrames,
  meshFrames: r.meshFrames, tilesRead: r.tilesRead, tilesGone: r.tilesGone, readMsMax: r.readMsMax, readMsAvg: r.readMsAvg, heldMax: r.heldMax,
  heldMBMax: r.heldMBMax, capMB: start.cap ? Math.round(start.cap.bytes / 1048576) : null, seconds: SECONDS, bakedInfra: bakedDrive, infraBuiltInScript: builtInScript,
  liveMax: r.liveMax, drawCalls: r.drawCalls, farPeakMB, farEnd: farEnd ? { bytesMB: Math.round((farEnd.bytes / 1048576) * 10) / 10, sky: farEnd.sky, skirt: farEnd.skirt, shells: { held: farEnd.shells.held, bytes: farEnd.shells.bytes }, folder: farEnd.folder, composite: farEnd.composite } : null, worstStepMs: r.worstStepMs, overBudget: r.overBudget, movedM: Math.round(moved),
};
summary.over33 = r.over33;
summary.worst = Array.isArray(r.worstList) ? r.worstList[0] || null : null;
summary.over33List = (r.over33List || []).slice(0, 8);
summary.route = P.route || 'across';
if (split) summary.split = { worst: (split.worst || []).slice(0, 3), bySystem: split.bySystem };
const load1 = PW ? PW.load() : null;
summary.load = load0 != null && load1 != null ? Math.max(load0, load1) : load1 ?? load0;
summary.loads = [load0, load1];
summary.judged = PW ? summary.load <= PW.config.quietLoad : null;
const w = summary.worst;
S.log(`far ring: peak ${farPeakMB} MB held${P.farMB != null ? ` (line ${P.farMB} MB)` : ''}, at the end ${JSON.stringify(summary.farEnd)}`);
S.log(`${summary.route}: ${r.over33} frame(s) over 33 ms; worst ${w ? `${w.ms} ms at ${w.t} s of sim (logic ${w.logicMs}, draw ${w.drawMs}, streaming ${w.coreMs}, render cpu ${w.renderCpuMs}, compiles ${w.pipelineCompiles})` : '-'}; load ${summary.load} (quiet limit ${PW ? PW.config.quietLoad : '-'}): ${summary.judged ? 'quiet' : 'NOT JUDGED, needs the daily quiet session'}`);
if (P.measureOnly) {
  summary.findings = problems;
  return S.ok(summary);
}
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
