// P1-019: frame time while the city streams. The same drive as stream_200 (India Gate to the Red Fort by ITO) at 140 km/h on
// the full baked tiles. The script starts the drive, checks 10 s of it for hitches and leaves it running: the scenario's
// perf window then measures the frame while tiles load and unload (scene kind city; the scenario's budget makes the signed
// warn line of 10 ms p95 the fail line, because the acceptance is "inside warn").
const S = window.__sim;
const D = S.D;
const R = window.__scriptData;
// P2-508 params: {route} a route of the data file (default across; stream_*_pd01 drive routes pd01_200 and pd01_140
// of stream_routes_pd01.json through the golden street with life on), {measureOnly} hitches are findings, not failures
// (the drive is a measurement of the rich street, judged only in a quiet window); the load is printed either way.
// P2-517 {split: true}: the CPU split by system of the recording (bench('split'): its six longest frames by logic, by
// bucket and sim file), logged and kept as summary.split.
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const load0 = PW ? PW.load() : null;
const SPEED = 140;
await S.frames(3);
const w0 = D.state().world;
if (!w0) return S.failed('no streamed city: this scenario needs the full pilot tiles (--tiles=full; bake them with `npm run bake -- pilot`)');
const problems = [];
if (w0.bakeHash !== R.bakeHash) problems.push(`the routes were made for bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_stream_routes.mjs`);
const route = R.routes[P.route || 'across'];
if (!route) return S.failed(`no route ${P.route} in the data file`);
await D.teleport(route.points[0]);
await D.stream('path', { points: route.points, speedKmh: SPEED });
await D.stream('record', { on: true, skipS: 2 });
if (P.split) await D.bench('split', { on: true });
await S.waitSim(10);
const r = await D.stream('record', { on: false });
let split = null;
if (P.split) {
  const sp = (await D.bench('split', { on: false })) || {};
  split = { buckets: sp.buckets, bySystem: sp.bySystem, worst: sp.worst };
  S.log('split', { ...split, processNodes: sp.processNodes });
}
S.log('record', r);
if (r.over33 > 0) problems.push(`${r.over33} frame(s) over 33 ms after the first 2 s: ${JSON.stringify(r.over33List.slice(0, 6))}`);
if (!(r.attachMs.p99 <= 1.0)) problems.push(`attach work p99 ${r.attachMs.p99.toFixed(2)} ms a frame, over 1 ms`);
if (r.chunksMax > 3 || r.mixedFrames > 0) problems.push(`${r.chunksMax} collider chunks in one frame, ${r.mixedFrames} frames with a mesh and a chunk`);
const info = await D.stream('info');
if (!info.path.running) problems.push('the drive stopped before the perf window');
if (info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
const summary = { frames: r.frames, frameMs: r.frameMs, attachMs: r.attachMs, coreMs: r.coreMs, chunksMax: r.chunksMax, tilesRead: r.tilesRead, drawCalls: r.drawCalls, heldMax: r.heldMax };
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
S.log(`${summary.route}: ${r.over33} frame(s) over 33 ms; worst ${w ? `${w.ms} ms at ${w.t} s of sim (logic ${w.logicMs}, draw ${w.drawMs}, streaming ${w.coreMs}, render cpu ${w.renderCpuMs}, compiles ${w.pipelineCompiles})` : '-'}; load ${summary.load} (quiet limit ${PW ? PW.config.quietLoad : '-'}): ${summary.judged ? 'quiet' : 'NOT JUDGED, needs the daily quiet session'}`);
if (P.measureOnly) {
  summary.findings = problems;
  return S.ok(summary);
}
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
