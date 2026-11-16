// P2-200 grey test 10: no holes while driving and flying over the whole grey frame (--grey, the frame tile set).
// One script, three steps (scenario grey_no_holes), told apart by their data:
//   1. grey_routes.json: the end to end drive (Kashmere Gate to Cyber City, route `there` of tools/fixtures/gen_grey_routes.mjs)
//   2. grey_loops.json: the far loop and the river loop (tools/fixtures/gen_grey_loops.mjs)
//   3. edge.json: a fly pass along the whole map edge (harness/design/map/roads/edge.json polygon) at 250 m/s (W and
//      Shift held, steered with cursor movement toward the next edge point, Q and E keep it 150 to 300 m up)
// The drives are the scripted car (stream('path'), carried along the lane line at SPEED_KMH, the signed budget's
// framesOver33msAt200kmh speed). Through every drive and the pass: the hole watch (stream('holes'): every drawn frame a
// ray down from the vehicle, or the fly focus and the camera, must meet a collider on a live tile) and the frame record
// (stream('record')). Pass: 0 holes, 0 frames over 33 ms in a quiet window (perfWindow: verify waits for a quiet
// machine before boot; a drive whose load went over the quiet limit is printed as not judged for frame time), memory
// growth under 10 percent (static memory, the same place reached from far away before and after).
const S = window.__sim;
const D = window.__game.debug;
const PW = window.__perfWindow || null;
const R = window.__scriptData || {};
const SPEED_KMH = 200;
const FLY_MS = 250;
const st = () => D.state();
const key = (k, o = {}) => D.fly('key', { key: k, ...o });
const G = (window.__greyHoles ||= { parts: [], problems: [], notJudged: [] });

await S.frames(3);
if (!st().world) return S.failed('no streamed city');
await S.until(() => st().world.booted && st().world.ready, { sim: 90, label: 'grey world booted' });
if (!st().world.grey) return S.failed(`the world is not the grey test (query grey)`);

/** Static memory in the same state: from a far place to Kashmere Gate's start, settled. */
async function memAtStart(start) {
  await D.teleport([-6098.4, 0, 6607.2]);
  await S.frames(30);
  await D.teleport(start);
  await S.frames(120);
  const m = await D.stream('mem');
  return { staticMB: Math.round(m.staticMB * 10) / 10, rssMB: m.rssMB != null ? Math.round(m.rssMB) : null, objects: m.objects, resources: m.resources, held: m.held };
}

/** P2-228: static memory where a part ends (no teleport), after the recording has freed its buffers, to see where it grows. */
async function memNow() {
  const m = await D.stream('mem');
  return { staticMB: Math.round(m.staticMB * 10) / 10, objects: m.objects, nodes: m.nodes, resources: m.resources, held: m.held, colliderChunks: m.colliderChunks, lanePieces: m.lanePieces };
}

async function drive(name, pts) {
  const a = pts[0];
  const b = pts[Math.min(3, pts.length - 1)];
  await D.teleport([a[0], a[1], a[2], Math.atan2(b[0] - a[0], -(b[2] - a[2]))]);
  await S.frames(30);
  const load0 = PW ? PW.load() : null;
  await D.stream('holes', { on: true });
  await D.stream('record', { on: true, skipS: 3 });
  const p = await D.stream('path', { points: pts, speedKmh: SPEED_KMH });
  const simS = p.lengthM / (SPEED_KMH / 3.6);
  S.log(`${name}: ${Math.round(p.lengthM)} m at ${SPEED_KMH} km/h, about ${Math.round(simS)} s`);
  const w0 = Date.now();
  for (;;) {
    const info = await D.stream('info');
    if (!info.path.running) break;
    if (Date.now() - w0 > (simS + 300) * 1000 * 3) { G.problems.push(`${name}: the drive did not end (${Math.round(info.path.s)} of ${Math.round(p.lengthM)} m)`); await D.stream('path', { stop: true }); break; }
    await S.frames(30);
  }
  const rec = await D.stream('record', { on: false });
  const holes = await D.stream('holes', { on: false });
  return judge(name, rec, holes, load0, { lengthM: Math.round(p.lengthM), mem: await memNow() });
}

function judge(name, rec, holes, load0, extra) {
  const load = PW ? Math.max(load0 ?? 0, PW.load()) : null;
  const busy = PW && load > PW.config.quietLoad;
  const part = { name, ...extra, frames: rec.frames, frameMs: rec.frameMs, over33: rec.over33, over33List: rec.over33List.slice(0, 5), worstList: (rec.worstList || []).slice(0, 3), pipelineCompiles: rec.pipelineCompiles, heldMax: rec.heldMax, liveMax: rec.liveMax,
    tilesRead: rec.tilesRead, worstStepMs: rec.worstStepMs, load, holes: { samples: holes.samples, undrawn: holes.undrawn, noCollider: holes.noCollider, outside: holes.outside, outsideEdge: holes.outsideEdge, ringGapFrames: holes.ringGapFrames, misses: holes.misses.slice(0, 5) } };
  G.parts.push(part);
  if (holes.samples < 100) G.problems.push(`${name}: only ${holes.samples} hole samples`);
  if (holes.undrawn + holes.noCollider > 0) G.problems.push(`${name}: ${holes.undrawn} samples on a tile not drawn and ${holes.noCollider} with no collider under them (first ${JSON.stringify(holes.misses[0])})`);
  if (rec.over33 > 0 && busy) G.notJudged.push(`${name}: ${rec.over33} frames over 33 ms at load ${load}`);
  else if (rec.over33 > 0) G.problems.push(`${name}: ${rec.over33} frames over 33 ms at load ${load} (worst ${rec.frameMs.max.toFixed(1)} ms, ${JSON.stringify(rec.over33List[0])})`);
  S.log(`${name}: ${rec.frames} frames, p95 ${rec.frameMs.p95.toFixed(1)} ms, max ${rec.frameMs.max.toFixed(1)} ms, ${rec.over33} over 33 ms; holes: ${holes.samples} samples, ${holes.undrawn} undrawn, ${holes.noCollider} no collider, ${holes.outside} outside the tile set, ${holes.outsideEdge || 0} past the map edge, ${holes.ringGapFrames} frames with a ring gap; ${rec.heldMax} tiles held at most; load ${load}`);
  return part;
}

if (R.routes && R.routes.there) {
  // ---- step 1: the end to end drive
  if (st().world.bakeHash !== R.bakeHash) return S.failed(`the routes were made for frame bake ${R.bakeHash}, the tiles are ${st().world.bakeHash}: run node tools/fixtures/gen_grey_routes.mjs`);
  G.window = PW ? await PW.waitQuiet() : null;
  G.start = R.routes.there.points[0];
  G.mem0 = await memAtStart(G.start);
  S.log('memory at the start', G.mem0);
  await drive('end to end, Kashmere Gate to Cyber City', R.routes.there.points);
  await S.shot('grey_holes_end_to_end');
  return S.ok({ parts: G.parts.length });
}
if (R.routes && R.routes.farLoop) {
  // ---- step 2: the far loop and the river loop
  if (st().world.bakeHash !== R.bakeHash) return S.failed(`the loops were made for frame bake ${R.bakeHash}, the tiles are ${st().world.bakeHash}: run node tools/fixtures/gen_grey_loops.mjs`);
  for (const k of ['farLoop', 'riverLoop']) {
    await drive(R.routes[k].name, R.routes[k].points);
    await S.shot(`grey_holes_${k}`);
  }
  return S.ok({ parts: G.parts.length });
}
if (!Array.isArray(R.polygon)) return S.failed('grey_no_holes: unknown step data (grey_routes.json, grey_loops.json or edge.json)');

// ---- step 3: the fly pass along the edge, then memory and the verdict
const pivot = st().grey.pivot;
const edge = [];
for (const q of R.polygon) {
  const w = [q[0] * 1000 + pivot[0], -q[1] * 1000 + pivot[1]];
  const last = edge[edge.length - 1];
  if (!last || Math.hypot(w[0] - last[0], w[1] - last[1]) >= 400) edge.push(w);
}
edge.push(edge[0]);
let lengthM = 0;
for (let i = 1; i < edge.length; i++) lengthM += Math.hypot(edge[i][0] - edge[i - 1][0], edge[i][1] - edge[i - 1][1]);
// start over the first edge point: a jump would be a load, so fly there from a teleport next to it
await D.teleport([edge[0][0], 0, edge[0][1]]);
await key('F8');
await S.until(() => st().fly?.on && st().fly.current, { sim: 3, label: 'F8 turns fly mode on' });
const turnTo = async (yaw, pitch) => {
  const f = st().fly;
  const dy = Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw));
  const dp = pitch == null ? 0 : pitch - f.pitch;
  const px = Math.max(-500, Math.min(500, dy / 0.0025));
  const py = Math.max(-300, Math.min(300, -dp / 0.0025));
  if (Math.abs(px) > 0.5 || Math.abs(py) > 0.5) await D.fly('mouse', { dx: px, dy: py });
};
// climb to about 200 m, look 22 degrees down
await key('E', { down: true });
await S.until(() => st().fly.height > 190, { sim: 20, label: 'climb to 200 m' });
await key('E', { down: false });
await turnTo(Math.atan2(edge[1][0] - edge[0][0], -(edge[1][1] - edge[0][1])), -0.38);
const load0 = PW ? PW.load() : null;
// the focus runs up to 400 m ahead of the camera, so on the edge's bends it sits past the edge, where the ground ends:
// those samples are counted apart (outsideEdge), the ground inside the edge must have no hole
const inside = R.polygon.map((q) => [q[0] * 1000 + pivot[0], -q[1] * 1000 + pivot[1]]);
await D.stream('holes', { on: true, inside });
await D.stream('record', { on: true, skipS: 3 });
await key('Shift', { down: true });
await key('W', { down: true });
let next = 1;
let climbing = '';
const t0 = Date.now();
const maxMs = (lengthM / FLY_MS) * 1000 * 2 + 60000;
let topSpeed = 0;
while (next < edge.length && Date.now() - t0 < maxMs) {
  await S.frames(3);
  const f = st().fly;
  topSpeed = Math.max(topSpeed, f.speed);
  const [tx, tz] = edge[next];
  if (Math.hypot(tx - f.pos[0], tz - f.pos[2]) < 180) { next++; continue; }
  await turnTo(Math.atan2(tx - f.pos[0], -(tz - f.pos[2])), -0.38);
  const want = f.height > 300 ? 'Q' : f.height < 150 ? 'E' : '';
  if (want !== climbing) {
    if (climbing) await key(climbing, { down: false });
    if (want) await key(want, { down: true });
    climbing = want;
  }
}
if (climbing) await key(climbing, { down: false });
await key('W', { down: false });
await key('Shift', { down: false });
const flyMs = Date.now() - t0;
const rec = await D.stream('record', { on: false });
const holes = await D.stream('holes', { on: false });
judge('fly pass along the edge', rec, holes, load0, { mem: await memNow(), lengthM: Math.round(lengthM), wallS: Math.round(flyMs / 1000), topSpeedMs: Math.round(topSpeed), reached: `${next} of ${edge.length}` });
if (next < edge.length) G.problems.push(`the fly pass reached edge point ${next} of ${edge.length} in ${Math.round(flyMs / 1000)} s`);
if (topSpeed < FLY_MS * 0.9) G.problems.push(`the fly pass never reached ${FLY_MS} m/s (top ${topSpeed.toFixed(0)})`);
await S.shot('grey_holes_fly_edge');
await key('F8');
await S.until(() => !st().fly.on, { sim: 30, label: 'F8 leaves fly mode' });
// memory in the same state as at the start
G.mem1 = await memAtStart(G.start);
const growth = (G.mem1.staticMB - G.mem0.staticMB) / G.mem0.staticMB;
G.memGrowthPct = Math.round(growth * 1000) / 10;
S.log('memory at the end', G.mem1, `growth ${G.memGrowthPct} %`);
if (!(growth < 0.1)) G.problems.push(`static memory grew ${G.memGrowthPct} % over the run (${G.mem0.staticMB} to ${G.mem1.staticMB} MB)`);
const out = { window: G.window, mem0: G.mem0, mem1: G.mem1, memGrowthPct: G.memGrowthPct, parts: G.parts, notJudged: G.notJudged };
S.log(JSON.stringify(out));
return G.problems.length ? S.failed(G.problems.slice(0, 10).join('; '), out) : S.ok(out);
