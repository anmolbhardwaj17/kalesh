// P2-1070 (GAMEPLAY_TRACK.md GP-7): a waypoint set on the map screen, at the M01 auto stand (spawn pin
// pd01_auto_stand), 1920x1080, real inputs only (M through fly('key'), the mouse through hud('map', {wheel | click}):
// real events on the viewport's GUI path).
// 1. M opens the map within 0.3 s (the screen's own key-to-drawn-frame time) with the sim held (no sim time passes).
// 2. The target: a point on the auto's road about 300 m ahead (gps('plan') from the auto; the script never moves
//    anything). Two wheel steps zoom 4x there, a click sets the waypoint: the GPS target is a waypoint within 6 m of the
//    point (shot gp_map_waypoint_set). A second click on it clears it; a third sets it again.
// 3. M closes the map; the sim runs. The minimap draws a white line to a waypoint, the road chevrons follow the route
//    (each within 3 m of the route line), the route ends at the waypoint, and its length matches a fresh router plan
//    from the player to the waypoint within 1 percent (shot gp_map_waypoint_drive).
// 4. Route to next mission: the map's button sets the target to the next giver of the lead (M01 from the elder at the stand, P2-1076).
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const map = async (o) => (o ? D.hud('map', o) : D.hud('map'));
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
async function untilMap(pred, n, label) {
  for (let i = 0; i < n; i++) {
    const m = await map();
    if (pred(m)) return m;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames`);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// distance from a plan point to a polyline of [x, y, z] points
function toLine(p, pts) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = [pts[i - 1][0], pts[i - 1][2]], b = [pts[i][0], pts[i][2]];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = dx * dx + dz * dz;
    const t = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)) : 0;
    best = Math.min(best, dist(p, [a[0] + t * dx, a[1] + t * dz]));
  }
  return best;
}

// ---- the target: about 300 m along the auto's road
const car = st().player;
const mode = 'auto';
const ahead = [car.pos[0] + Math.sin(car.heading) * 420, car.pos[1], car.pos[2] - Math.cos(car.heading) * 420];
const probe = await D.gps('plan', { from: car.pos, to: ahead, mode, heading: car.heading });
if (!probe.ok || probe.points.length < 2) return S.failed(`no road ahead of the auto: ${JSON.stringify(probe).slice(0, 300)}`);
let run = 0;
let W = probe.points[probe.points.length - 1];
for (let i = 1; i < probe.points.length; i++) {
  run += dist([probe.points[i - 1][0], probe.points[i - 1][2]], [probe.points[i][0], probe.points[i][2]]);
  if (run >= 300) { W = probe.points[i]; break; }
}
out.target = { world: [+W[0].toFixed(1), +W[2].toFixed(1)], alongM: +run.toFixed(1) };

// ---- 1. open within 0.3 s, the sim held
await key('M');
let m = await untilMap((x) => x.open && x.openMs >= 0, 30, 'the map opens on M and draws');
const load = window.__hostLoad ? window.__hostLoad() : null;
out.open = { openMs: m.openMs, openFrames: m.openFrames, openWorkMs: m.openWorkMs, held: m.held, load };
// openMs: the open key's frame to the end of the first frame drawn with the map (one city frame on this machine);
// openWorkMs: the open's own work. Over 300 ms on a loaded machine with the map in that first frame is a cost line
// for the window run, printed with the load (FOUNDATION FIRST: cost is judged in the window).
if (!(m.openMs < 300)) {
  if (m.openFrames <= 1 && m.openWorkMs < 300 && load && load.loaded) out.open.unjudged = `open ${m.openMs} ms at load ${load.avg1} on ${load.cores} cores: not judged`;
  else problems.push(`the map took ${m.openMs} ms to open (want under 300; ${m.openFrames} frames, work ${m.openWorkMs} ms)`);
}
const tHeld = D.clock().t;
await S.frames(8);
m = await map();
out.open.simMovedS = +(D.clock().t - tHeld).toFixed(4);
if (!m.held || out.open.simMovedS !== 0) problems.push(`the sim is not held under the map (held ${m.held}, moved ${out.open.simMovedS} s)`);

// ---- 2. zoom on the target, click, click again, click again
// world (x, z) to screen through the projection the map reports (game/data/grey_map.json) and its shown image
const screenOf = async (w) => {
  const i = await map();
  const c = i.cal;
  const xk = (w[0] - c.pivot[0]) / 1000;
  const yk = -(w[2] - c.pivot[1]) / 1000;
  const u = c.padL + (xk - c.view[0]) * c.pxPerKmX;
  const v = c.padT + (c.view[3] - yk) * c.pxPerKmY;
  const k = i.imageRect[2] / i.image[0];
  return [i.imageRect[0] + u * k, i.imageRect[1] + v * k];
};
let ws = (await screenOf(W)).map((v) => Math.round(v));
await map({ wheel: [ws[0], ws[1], 2] });
m = await untilMap((x) => x.zoomStep === 2, 20, 'zoom step 2');
ws = (await screenOf(W)).map((v) => Math.round(v));
await map({ click: ws });
m = await untilMap((x) => x.target && x.target.on && x.target.kind === 'waypoint', 20, 'the click sets a waypoint');
const g1 = await D.gps('info');
out.set = { click: ws, lastClick: m.lastClick, target: g1.target, offM: +dist([g1.target[0], g1.target[2]], [W[0], W[2]]).toFixed(2) };
if (!(out.set.offM <= 6)) problems.push(`the waypoint is ${out.set.offM} m from the clicked road point`);
await S.frames(3);
await S.shot('gp_map_waypoint_set');
m = await map();
const wps = m.markers.waypoint.screen.map((v) => Math.round(v));
await map({ click: wps });
m = await untilMap((x) => x.target && !x.target.on, 20, 'a click on the waypoint clears it');
out.cleared = { click: wps, lastClick: m.lastClick, counts: m.counts };
await map({ click: ws });
m = await untilMap((x) => x.target && x.target.on && x.target.kind === 'waypoint', 20, 'a third click sets it again');

// ---- 3. close: the minimap line and the chevrons lead to it
await key('M');
m = await untilMap((x) => !x.open, 20, 'M closes the map');
await S.waitSim(0.6);
const mm = (await D.hud('info')).elements.minimap;
const g = await D.gps('info');
const me = st().player;
const plan = await D.gps('plan', { from: me.pos, to: g.target, mode: g.mode, heading: me.heading });
out.after = {
  minimap: { visible: mm.visible, target: mm.value.target, colour: mm.value.routeColour, leftM: mm.value.leftM, routePx: mm.value.route.length },
  gps: { kind: g.kind, mode: g.mode, ok: g.route && g.route.ok, interim: g.route && g.route.interim, lengthM: g.route && g.route.lengthM, endToTargetM: g.route && g.route.endToTargetM, ribbon: g.ribbon.length },
  plan: { ok: plan.ok, lengthM: plan.lengthM },
};
if (!mm.visible || mm.value.target !== 'waypoint' || mm.value.routeColour !== 'f7f7f2') problems.push(`the minimap does not draw a white line to the waypoint (${JSON.stringify(out.after.minimap)})`);
if (!(mm.value.route.length > 1)) problems.push('the minimap route line is empty');
if (!(g.route && g.route.ok) || g.route.interim) problems.push(`the GPS route to the waypoint is not a full route (${JSON.stringify(out.after.gps)})`);
if (!(g.ribbon.length >= 5)) problems.push(`${g.ribbon.length} road chevrons (want 5 or more)`);
const offRibbon = g.ribbon.map((r) => toLine(r, g.route.points));
out.after.ribbonMaxOffM = +Math.max(...offRibbon).toFixed(2);
if (!(out.after.ribbonMaxOffM <= 3)) problems.push(`a chevron is ${out.after.ribbonMaxOffM} m off the route`);
if (!(g.route.endToTargetM <= 10)) problems.push(`the route ends ${g.route.endToTargetM} m from the waypoint`);
const diff = Math.abs(g.route.lengthM - plan.lengthM) / plan.lengthM;
out.after.lengthDiffPct = +(diff * 100).toFixed(3);
if (!(plan.ok && diff <= 0.01)) problems.push(`the route is ${g.route.lengthM} m, the router plans ${plan.lengthM} m (${out.after.lengthDiffPct} percent)`);
await S.shot('gp_map_waypoint_drive');

// ---- 4. route to next mission
await key('M');
m = await untilMap((x) => x.open, 20, 'the map opens again');
const nb = m.nextRect;
await map({ click: [nb[0] + nb[2] / 2, nb[1] + nb[3] / 2] });
m = await untilMap((x) => x.target && x.target.kind === 'objective', 20, 'Route to next mission sets the target');
const giver = m.markers.missions[0];
const g2 = await D.gps('info');
out.next = { giver: giver && giver.ids, giverWorld: giver && giver.world, target: g2.target, offM: giver ? +dist([g2.target[0], g2.target[2]], giver.world).toFixed(2) : null };
if (!giver || !(out.next.offM <= 1)) problems.push(`Route to next mission did not target the giver (${JSON.stringify(out.next)})`);
await key('M');
await untilMap((x) => !x.open, 20, 'closed');
await D.gps('clear');
S.log('map_waypoint', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
