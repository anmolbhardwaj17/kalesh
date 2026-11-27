// P2-342 criterion 4: the owner's street drive in the Bichhoo, inputs only (S.drive presses throttle, brake and steer;
// no teleport, no position or flag write). Start: spawn pin chandni_bollards_nsm with --vehicle=suv_bichhoo (Netaji
// Subhash Marg southbound, 120 m short of the Chandni Chowk crossing). The car drives south along the road (the GPS
// plan of the car's own lanes to a point 300 m south), brakes to a stop short of the crossing, goes on through it,
// clips a kerb bollard on its left (the road's east edge) with the left front corner at 25 to 40 km/h and drives on to
// the end of the 300 m. Pass: the clip's speed (the damage log's kmh, the contact's normal speed, and the car's speed
// just before) in 25 to 40 km/h, a dent on the nose (a hit whose contact point lies in the front 0.8 m of the body), a
// loose or cracked part, health 600 to 1,000, the car drove at least 250 m. Perf: a perf window over the drive (p95 the
// larger of cpu p95 and the frame interval p95, load read around it): 10 ms or less in a quiet window; over 10 ms
// prints both cuts' numbers (the player level comes down, decisions.md 2026-11-26). Shots: suv_street_drive_start,
// _stop (at the crossing), _clip (just after the hit), _end (the chase view at the end), _nose (the sim held, the
// camera 2.5 m off the left front corner: the dent and the broken part).
// params: {kmh (34), clipKmh (32), bollards: [[x, z], ...] (kerb bollards to choose from: the dress file of the tiles),
// windowMs (30000), lengthM (300)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
const CAR = 'suv_bichhoo';
const LEN = P.lengthM || 300;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
const problems = [];
const warns = [];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const st0 = D.state();
if (st0.world.spawn?.pin !== 'chandni_bollards_nsm') return S.failed(`started at ${st0.world.spawn?.pin}, not chandni_bollards_nsm`);
if (st0.player.mode !== 'vehicle' || st0.player.vehicle !== CAR) return S.failed(`the start is ${st0.player.mode} in ${st0.player.vehicle}, not ${CAR}`);
await S.waitSim(2);
const info0 = await D.vehicle('info');
const p0 = D.state().player.pos;
const h0 = D.state().player.heading;
await S.shot('suv_street_drive_start');

// the road ahead: the GPS plan of the car's lanes to a point LEN m on along the start heading
const to = [p0[0] + Math.sin(h0) * LEN, p0[2] - Math.cos(h0) * LEN];
const plan = await D.gps('plan', { from: [p0[0], p0[1], p0[2]], to, mode: 'car', heading: h0 });
const route = plan && (plan.route || plan);
if (!route || !route.ok || !Array.isArray(route.points) || route.points.length < 2) return S.failed(`no car route 300 m south (${JSON.stringify(route).slice(0, 300)})`);
const pts = [[p0[0], p0[1], p0[2]], ...route.points.filter((q) => Math.hypot(q[0] - p0[0], q[2] - p0[2]) > 4)];
const path = S.pathOf(pts);
// S.project looks 40 segments on from its start: scan the whole path
const proj = (x, z) => {
  let best = { s: 0, off: Infinity };
  for (let from = 1; from < pts.length; from += 38) {
    const r = S.project(path, x, z, from);
    if (r.off < best.off) best = r;
  }
  return best;
};
S.log('route', { lengthM: r2(path.length), points: pts.length, to, clipped: route.clipped });
// the crossing: the route's nearest point to the Chandni Chowk junction (the chandni_bollards route turns west there)
const CROSS = [1344.25, -4322.12];
const sCross = proj(CROSS[0], CROSS[1]).s;
const sub = (a, b) => {
  const out = [];
  for (let s = a; s < b; s += 4) out.push(S.pointAt(path, s));
  out.push(S.pointAt(path, b));
  return out.map((q) => [q[0], 0, q[1]]);
};

// the perf window runs beside the drive (debug.perf with its own duration)
const quiet = PW ? await PW.waitQuiet() : { load: null };
const loads = [quiet.load];
const tPerf = D.clock().t;
const pp = D.perf(P.windowMs || 30000);
let health = info0.health;
// the car's speed while its nose is within 8 m of the bollard to clip (the speed it meets it at)
let near = null;
let vNear = 0;
const onFrame = (f) => {
  if (near && Math.hypot(f.pos[0] - near[0], f.pos[2] - near[1]) < 8) vNear = Math.max(vNear, Math.abs(f.speed) * 3.6);
};

// 1. south to the crossing, a stop short of it
const sStop = Math.max(20, sCross - 14);
let leg1 = null;
try {
  leg1 = await S.drive(sub(0, sStop), { kmh: P.kmh || 34, minKmh: 10, stuckS: 8, maxOffM: 8, label: 'south to the crossing', onFrame });
} catch (e) {
  problems.push(`leg 1: ${String(e && e.message ? e.message : e).slice(0, 200)}`);
}
D.input('throttle', -1);
await S.until(() => Math.abs(D.state().player.speed) < 0.3, { sim: 8, label: 'stopped at the crossing' });
D.input('throttle', 0);
await S.waitSim(1.5);
await S.shot('suv_street_drive_stop');
const pStop = D.state().player.pos;

// 2. the bollard to clip: the first kerb bollard on the left of the route 25 m or more past the crossing stop
const here = proj(pStop[0], pStop[2]).s;
const bollards = (P.bollards || []).map(([x, z]) => {
  const pr = proj(x, z);
  const q = S.pointAt(path, pr.s);
  const hd = q[2];
  // left of a heading h (clockwise from north, north is -z): (-cos h, -sin h) in x, z
  const left = (x - q[0]) * -Math.cos(hd) + (z - q[1]) * -Math.sin(hd);
  return { x, z, s: pr.s, left };
}).filter((b) => b.s > here + 30 && b.s < path.length - 40 && b.left > 1.2 && b.left < 9).sort((a, b) => a.s - b.s);
const B = bollards[0];
if (!B) return S.failed(`no kerb bollard on the left past the crossing (${(P.bollards || []).length} listed)`);
// the car's centre line passes the bollard with its left side 0.35 m over it (half the body's 1.913 m width)
const HALF = 0.957;
const over = 0.25;
const qB = S.pointAt(path, B.s);
const lx = -Math.cos(qB[2]);
const lz = -Math.sin(qB[2]);
const w = [B.x - lx * (HALF - over), 0, B.z - lz * (HALF - over)];
const shift = B.left - (HALF - over);
const before = S.pointAt(path, B.s - 16);
const clipPath = [[pStop[0], pStop[1], pStop[2]], ...sub(here + 6, B.s - 22),
  [before[0] + lx * shift, 0, before[1] + lz * shift], w, [w[0] - Math.sin(qB[2]) * -8, 0, w[2] + Math.cos(qB[2]) * -8]];
S.log('the bollard', { B, w, shift: r2(shift) });
const log0 = ((await D.car('damage')).log || []).length;
near = [B.x, B.z];
try {
  await S.drive(clipPath, { kmh: P.clipKmh || 32, minKmh: 25, stuckS: 5, maxOffM: 8, stop: false, label: 'clip the bollard', onFrame });
} catch (e) {
  S.log(`the clip leg ended: ${String(e && e.message ? e.message : e).slice(0, 200)}`);
}
await S.waitSim(0.3);
await S.shot('suv_street_drive_clip');
const dm1 = await D.car('damage');
const hits = (dm1.log || []).slice(log0).filter((r) => r.event != null && r.c);
near = null;
const vBefore = vNear;
// off the post: reverse 1.5 s with the wheel straight (the brake held at a standstill is reverse), then a breath
D.input('steer', 0);
D.input('throttle', -1);
await S.waitSim(1.5);
D.input('throttle', 0);
await S.waitSim(0.5);

// 3. drive on to the end of the route
const pOn = D.state().player.pos;
const sOn = proj(pOn[0], pOn[2]).s;
let leg3 = null;
try {
  leg3 = await S.drive([[pOn[0], pOn[1], pOn[2]], ...sub(Math.min(path.length - 2, sOn + 12), path.length)], { kmh: P.kmh || 34, minKmh: 10, stuckS: 8, maxOffM: 8, label: 'drive on', onFrame });
} catch (e) {
  problems.push(`drive on: ${String(e && e.message ? e.message : e).slice(0, 200)}`);
}
D.input('throttle', 0);
D.input('steer', 0);
if (PW) loads.push(PW.load());
const wnd = await pp;
if (PW) loads.push(PW.load());
const pEnd = D.state().player.pos;
const drove = Math.hypot(pEnd[0] - p0[0], pEnd[2] - p0[2]);
await S.waitSim(1.0);
await S.shot('suv_street_drive_end');

// the result: the hits, the parts, health
const dm = await D.car('damage');
const br = await D.car('breaks');
health = dm.health;
const nose = hits.filter((r) => r.c[2] < -1.55);
const hitKmh = hits.length ? Math.max(...hits.map((r) => r.kmh)) : null;
const changed = Object.entries(br.parts || {}).map(([k, v]) => ({ part: k, hold: v.hold, state: v.state })).filter((x) => (x.hold != null && x.hold < 1) || (x.state && x.state !== 'fine'));
const brokeLog = hits.flatMap((r) => r.parts || []);
const sum = {
  drovem: r2(drove), stopAtCrossingM: r2(sCross - here), bollard: [B.x, B.z], hits: hits.map((r) => ({ kmh: r.kmh, slideKmh: r.slideKmh, c: r.c, depthMm: r.depthMm, loss: r.loss, parts: r.parts })),
  speedBeforeHitKmh: r2(vBefore), noseHits: nose.length, health, parts: changed, brokeLog, debris: (br.debris || []).length,
  leg1M: leg1 && r2(leg1.length), leg3M: leg3 && r2(leg3.length),
};
if (!hits.length) problems.push('no contact with the bollard');
else if (!(vBefore >= 25 && vBefore <= 40)) problems.push(`the car met the bollard at ${r2(vBefore)} km/h (want 25 to 40; the contact's normal speed ${hitKmh})`);
if (!nose.length) problems.push(`no dent on the nose (hit points ${JSON.stringify(hits.map((r) => r.c))})`);
if (!changed.length && !brokeLog.length) problems.push('no loose or cracked part after the clip');
if (!(health >= 600 && health <= 1000)) problems.push(`health ${health} (want 600 to 1,000)`);
if (!(health < info0.health)) problems.push(`health did not drop (${info0.health} to ${health})`);
if (!(drove >= 250)) problems.push(`the car drove ${r2(drove)} m from the pin (want 250 or more)`);

// perf: p95 of the window, load printed
const cpu = r2(wnd.cpuMs?.p95);
const inter = r2(wnd.frameMs?.p95);
const p95 = num(inter) && inter > (cpu ?? 0) ? inter : cpu;
const win = PW ? PW.verdict({ loads }) : { clean: false, reasons: ['no perf window'], loadMax: null };
sum.perf = { p95Ms: p95, cpuP95Ms: cpu, frameIntervalP95Ms: inter, avgFps: r2(wnd.avgFps), drawCalls: wnd.drawCalls ?? null, triangles: wnd.triangles ?? null, simS: r2(D.clock().t - tPerf), loadMax: win.loadMax, clean: win.clean, reasons: win.reasons };
const ptext = `street drive p95 ${p95} ms (cpu ${cpu}, interval ${inter}), ${sum.perf.avgFps} fps, ${sum.perf.drawCalls} calls; ${PW ? PW.text(win) : 'no perf window'}`;
S.log(ptext);
if (num(p95) && p95 > 10) {
  if (win.clean) problems.push(`${ptext}: over 10 ms in a quiet window (the player level comes down)`);
  else warns.push(`${ptext}: not judged (${(win.reasons || []).join('; ')})`);
}

// the nose: the sim held, the camera 2.5 m off the left front corner, then the chase view back
await D.hold({ at: D.clock().t });
await S.until(() => D.hold().paused, { sim: 1, label: 'hold for the nose shot' });
const pl = D.state().player;
const fx = Math.sin(pl.heading);
const fz = -Math.cos(pl.heading);
const Lx = -Math.cos(pl.heading);
const Lz = -Math.sin(pl.heading);
await D.setCamera({ pos: [pl.pos[0] + fx * 3.6 + Lx * 2.2, pl.pos[1] + 1.25, pl.pos[2] + fz * 3.6 + Lz * 2.2], target: [pl.pos[0] + fx * 2.0 + Lx * 0.6, pl.pos[1] + 0.6, pl.pos[2] + fz * 2.0 + Lz * 0.6], fov: 50 });
await D.frames(3);
await S.shot('suv_street_drive_nose');
await D.setCamera(null);
await D.hold({ release: true });
// (P2-528) the far rings' share of the frame: the stopped chase view with them shown, then hidden (city('lod', {far}),
// game/debug/far_probe.gd); draw calls, triangles and the cpu and frame interval p95 of each 3 s window, load printed
if (D.state().world && D.state().world.farRing) {
  const ab = async (on) => { await D.city('lod', { far: on }); await S.frames(10); await D.perf(400); return D.perf(3000); };
  const fOn = await ab(true);
  const fOff = await ab(false);
  const l = await D.city('lod', { far: true });
  const d = (a, b) => (num(a) && num(b) ? r2(a - b) : null);
  sum.farRing = {
    drawCalls: d(fOn.drawCalls, fOff.drawCalls), triangles: d(fOn.triangles, fOff.triangles), cpuP95Ms: d(fOn.cpuMs?.p95, fOff.cpuMs?.p95),
    frameP95Ms: d(fOn.frameMs?.p95, fOff.frameMs?.p95), on: { drawCalls: fOn.drawCalls, triangles: fOn.triangles, cpuP95Ms: r2(fOn.cpuMs?.p95), frameP95Ms: r2(fOn.frameMs?.p95) },
    shellsShown: l.far.shells.shown, skyCells: l.far.sky.loaded, load: PW ? PW.load() : null,
  };
  S.log(`far ring share at the stop: ${sum.farRing.drawCalls} of ${fOn.drawCalls} draw calls, ${sum.farRing.triangles} of ${fOn.triangles} triangles, cpu p95 ${sum.farRing.cpuP95Ms} ms, frame p95 ${sum.farRing.frameP95Ms} ms (${l.far.shells.shown} shells, ${l.far.sky.loaded} sky cells); load ${sum.farRing.load}`);
}
S.log('street drive', sum);
if (warns.length) S.log('warn', warns);
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
