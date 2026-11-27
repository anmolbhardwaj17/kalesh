// P2-510: the kit residency set while driving. The car starts on the golden street (pin chandni_bollards_nsm) and drives
// route golden_cp of harness/data/fixtures/district_routes.json (tools/fixtures/gen_district_routes.mjs) to Connaught
// Place at params.kmh (80) with real inputs only (S.drive: steer and throttle). Every drawn frame is recorded
// (stream('record'), the first 2 s skipped). Fails when the set's own tick runs over params.tickMs (4 ms: a district
// load inside a frame), a kit is bound at a tile's attach instead of ahead (syncLoads), no kit is loaded or freed on the
// way (no district swap), or video memory is over params.maxMB. Every frame over 33 ms is printed with its split; with
// --style-off=residency (scenario kit_residency_drive_off, the A/B) every kit is loaded from boot and the same drive
// shows which long frames are not the set's. The machine load is printed. Shots kit_residency_drive_start and _cp (none
// inside the recording: a shot is a long frame).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const load0 = PW ? PW.load() : null;
const MAX = P.maxMB || 1200;
const route = R.routes && R.routes[P.route || 'golden_cp'];
if (!route) return S.failed(`needs route ${P.route || 'golden_cp'} of district_routes.json`);
await S.until(() => D.state().world && D.state().world.ready && D.state().world.booted, { sim: 30, label: 'the city booted' });
const w0 = D.state().world;
if (w0.bakeHash !== R.bakeHash) return S.failed(`the route was made for bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_district_routes.mjs`);
const problems = [];
await S.waitSim(2.0);
const res0 = w0.buildings.residency;
S.log('start', { resident: res0.resident, near: res0.near, loads: res0.loads, frees: res0.frees, syncLoads: res0.syncLoads, load: load0 });
await S.shot('kit_residency_drive_start');
await D.city('vram', { top: 0, reset: true });
await D.stream('record', { on: true, skipS: 2 });
let peakMB = 0;
// the drive ends where the route enters Connaught Place's inner ring (params.endM short of the end: the scripted drive
// stalls on the ring's last tight turns, P2-510 run 1 at 5,695 of 5,945 m)
const endM = P.endM ?? 300;
const path = route.points;
let cut = path.length;
for (let acc = 0, i = path.length - 1; i > 0; i--) {
  acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]);
  if (acc >= endM) { cut = i; break; }
}
let res;
try {
  res = await S.drive(path.slice(0, cut + 1), { kmh: P.kmh || 80, minKmh: 20, stop: false, label: 'golden street to Connaught Place', maxOffM: 8, stuckS: 12 });
} catch (e) {
  await D.stream('record', { on: false });
  return S.failed(String(e.message || e));
}
const rec = await D.stream('record', { on: false });
const v = await D.city('vram', { top: 0 });
const vr = v.result || v;
peakMB = vr.videoMB;
const res1 = D.state().world.buildings.residency;
const load1 = PW ? PW.load() : null;
const out = {
  drive: { m: Math.round(res.s), simS: Math.round(res.simS * 10) / 10, kmhAvg: Math.round((res.s / res.simS) * 3.6), maxOffM: Math.round(res.maxOffM * 10) / 10 },
  frames: rec.frames, frameMs: rec.frameMs, over33: rec.over33, over33List: (rec.over33List || []).slice(0, 6), worstList: (rec.worstList || []).slice(0, 5),
  residency: { start: res0.resident, end: res1.resident, loads: res1.loads - res0.loads, frees: res1.frees - res0.frees, syncLoads: res1.syncLoads - res0.syncLoads, worstBindMs: res1.worstBindMs, worstTickBindMs: res1.worstTickBindMs, worstTickMs: res1.worstTickMs, worstSyncMs: res1.worstSyncMs },
  videoMB: vr.videoMB, textureMB: vr.textureMB, load: { start: load0, end: load1 },
};
S.log('drive', out);
await S.shot('kit_residency_drive_cp');
// A frame over 33 ms is a fault of this set only when the set's own work was long: the set's tick (loads started, kits
// bound and freed) over params.tickMs (4) at worst, or a kit bound at a tile's attach. Every long frame is printed;
// the drive's other long frames (the same drive with every kit loaded, kit_residency_drive_off, shows them too) are
// reported in `over33` for the frame budget work.
const resOn0 = res0.on !== false;
if (resOn0 && !(out.residency.worstTickMs <= (P.tickMs || 4))) problems.push(`the residency set's tick took ${out.residency.worstTickMs} ms at worst (limit ${P.tickMs || 4})`);
if (!resOn0 && P.strictFrames && rec.over33 > 0) problems.push(`${rec.over33} frame(s) over 33 ms: ${JSON.stringify(out.over33List)}`);
const resOn = res0.on !== false;
if (resOn && out.residency.syncLoads > 0) problems.push(`${out.residency.syncLoads} kit(s) bound at a tile's attach while driving (not loaded ahead)`);
if (resOn && !(out.residency.loads > 0 || out.residency.frees > 0)) problems.push('no kit loaded or freed on the drive: no district swap');
if (!(peakMB < MAX)) problems.push(`video memory ${peakMB} MB at Connaught Place, limit ${MAX}`);
if (!(res.s >= route.lengthM - endM - 30)) problems.push(`the drive covered ${Math.round(res.s)} of ${route.lengthM - endM} m`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
