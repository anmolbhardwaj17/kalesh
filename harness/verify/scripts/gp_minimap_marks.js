// P2-1120 (gameplay lane, owner direction 2026-12-10; the HUD reference doc in harness/design, "Owner direction
// 2026-12-10", image minimap_day_night.png): the minimap's route line and marks like GTA VI at the M01 auto stand (spawn
// pin pd01_auto_stand, givers on), 1920x1080, real inputs only (keys through fly('key'), the map's mouse and typing
// through hud('map', {rclick | type}), S.drive pressing the InputMap actions) plus mission('start') as the giver
// stand-in and timeOfDay for the night look.
// 1. A named marker through the map screen (M, a right click, "Chai", Enter, M): on the minimap it is the kit's flag
//    disc (custom_flag); Chacha's giver mark (giver_talk) next to the auto sits off the arrow disc (shot
//    gp_minimap_marks_giver).
// 2. M01 starts; the auto drives the GPS route to the family's hail and the family boards; the station objective's
//    route (marigold) runs off the map with its two route stops (waypoint_dot, white). By day (15:00): the route's core
//    8 to 10 px wide on screen (a pixel profile across it half way along its run on the panel), its alpha under 0.2
//    within 30 px of the arrow and over 0.8 mid route (the drawn line read back and the pixels), the destination dot on
//    the panel's rounded edge within 2 px when the goal is off the map and its pixels the route colour, every mark 0 px
//    over the distance text, the north disc and the arrow disc (shot gp_minimap_marks_day).
// 3. The same by night (22:00, checked by state().time and the screen's luminance; shot gp_minimap_marks_night).
// 4. M01 to the station objective (an interim route: the loaded lanes do not reach the station): its two white stop dots
//    and dashes from the route's end to the edge dot, by night and by day (shots gp_minimap_marks_stops_night, _day).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const mm = async () => (await D.hud('info')).elements.minimap;
const map = async (o) => (o ? D.hud('map', o) : D.hud('map'));
const key = (k) => D.fly('key', { key: k });
const res = (r) => (r && r.result) || r || {};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r3 = (v) => +(+v).toFixed(3);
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
async function pixels(rects) {
  const px = res(await D.city('pixels', { rects }));
  return px.rects || [];
}

// ---- 1. a named marker through the map screen, and the giver mark by the auto
await key('M');
let m = await untilMap((x) => x.open, 30, 'M opens the map');
const pins = [...(m.markers.marks || []).map((x) => [x.screen[0], x.screen[1] - 12]), ...m.markers.missions.map((x) => [x.screen[0], x.screen[1] - 30]),
  ...m.markers.landmarks.map((x) => x.screen), ...m.markers.districts.map((x) => [x.screen[0], x.screen[1] - 6])];
const ir = m.imageRect;
let free = null;
for (let dy = -40; dy < 300 && !free; dy += 20) {
  for (const dx of [60, -60, 90, -90, 140, -140]) {
    const s = [Math.round(m.markers.player.screen[0] + dx), Math.round(m.markers.player.screen[1] + dy)];
    if (s[0] > ir[0] + 30 && s[0] < ir[0] + ir[2] - 30 && pins.every((q) => dist(q, s) > 30)) { free = s; break; }
  }
}
if (!free) return S.failed('no free map point for a marker');
await map({ rclick: free });
m = await untilMap((x) => x.explore.typing, 20, 'a right click opens the name field');
await map({ type: 'Chai' });
await S.frames(2);
await key('Enter');
m = await untilMap((x) => x.explore.marks.length === 1, 20, 'Enter places the marker');
await key('M');
await untilMap((x) => !x.open, 20, 'M closes the map');
await S.waitSim(0.5);
let v = (await mm()).value;
for (let i = 0; i < 60 && !(v.givers || []).length; i++) { await S.frames(1); v = (await mm()).value; }
out.giver = { marks: v.marks, markOverlap: v.markOverlap };
const giverMark = (v.marks || []).find((x) => x.kind === 'giver');
const customMark = (v.marks || []).find((x) => x.kind === 'custom');
if (!giverMark || giverMark.icon !== 'giver_talk' || !giverMark.loaded) problems.push(`no giver mark drawn from the kit by the auto (${JSON.stringify(v.marks)})`);
if (!customMark || customMark.icon !== 'custom_flag' || !customMark.loaded) problems.push(`no custom marker drawn from the kit (${JSON.stringify(v.marks)})`);
if (!Object.values(v.markOverlap || {}).every((o) => o === 0)) problems.push(`a mark overlaps the text or a disc at the stand (${JSON.stringify(v.markOverlap)})`);
S.log('giver', out.giver);
await S.frames(2);
await S.shot('gp_minimap_marks_giver');

// the route colour as sRGB (the read pixels are sRGB)
const hex = (h) => [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
// alpha of the route colour over a background from the red less blue (marigold) or the luma (white)
function alphaOf(px, bg, col) {
  const marigold = col[0] - col[2] > 0.3;
  const f = (c) => (marigold ? c[0] - c[2] : 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  const d = f(col) - f(bg);
  return Math.abs(d) < 1e-3 ? 0 : (f(px) - f(bg)) / d;
}
// stops: the M01 station leg (its route is interim and short: the stops, the edge dot, the near fade and the marks);
// else the long route (its width and mid route alpha too)
async function check(label, stops) {
  const e = await mm();
  const val = e.value;
  const L = val.routeLook;
  const o = { hour: r3(st().time.hour), target: val.target, colour: val.routeColour, routeLook: L, blip: val.blip, marks: val.marks, markOverlap: val.markOverlap,
    readout: e.text, readoutRect: val.readoutRect, north: val.north, rect: e.rect };
  if (!e.visible || !L || !L.mid) { problems.push(`${label}: no route on the minimap (${JSON.stringify(o).slice(0, 300)})`); return o; }
  const col = hex(val.routeColour);
  const [ox, oy] = e.rect;
  const at = (p, n, t) => [Math.round(ox + p[0] + n[0] * t), Math.round(oy + p[1] + n[1] * t), 1, 1];
  // a profile across the line half way along its run, in half px steps; the background 22 to 26 px either side
  const ts = [];
  for (let t = -16; t <= 16; t += 0.5) ts.push(t);
  const bgT = [-26, -24, -22, 22, 24, 26];
  const rects = [...ts.map((t) => at(L.mid.pos, L.mid.normal, t)), ...bgT.map((t) => at(L.mid.pos, L.mid.normal, t))];
  // the near read: a sample 18 to 30 px from the arrow clear of every mark (a mark may sit on the route there)
  const inMark = (p) => (val.marks || []).some((x) => p[0] > x.rect[0] - 3 && p[0] < x.rect[0] + x.rect[2] + 3 && p[1] > x.rect[1] - 3 && p[1] < x.rect[1] + x.rect[3] + 3);
  const nearS = (L.nears || []).filter((q) => !inMark(q.pos)).sort((a, b) => b.dPx - a.dPx)[0] || null;
  o.nearRead = nearS;
  if (nearS) rects.push(at(nearS.pos, nearS.normal, 0), at(nearS.pos, nearS.normal, 20), at(nearS.pos, nearS.normal, -20));
  if (val.blip) rects.push([Math.round(ox + val.blip.pos[0]), Math.round(oy + val.blip.pos[1]), 1, 1]);
  const px = await pixels(rects);
  const prof = px.slice(0, ts.length).map((p) => p.rgb);
  const bgs = px.slice(ts.length, ts.length + bgT.length).map((p) => p.rgb);
  // the background: the side whose samples are the least like the route (a road or a mark may sit on one side)
  const side = (a) => a.reduce((s, c) => [s[0] + c[0] / a.length, s[1] + c[1] / a.length, s[2] + c[2] / a.length], [0, 0, 0]);
  const bgL = side(bgs.slice(0, 3));
  const bgR = side(bgs.slice(3));
  const bg = alphaOf(bgL, [0, 0, 0], col) < alphaOf(bgR, [0, 0, 0], col) ? bgL : bgR;
  const alphas = prof.map((c) => alphaOf(c, bg, col));
  const widthPx = alphas.filter((a) => a >= 0.5).length * 0.5;
  const midAlpha = Math.max(...alphas.slice(ts.indexOf(-1), ts.indexOf(1) + 1));
  let nearAlpha = null;
  let k = ts.length + bgT.length;
  if (nearS) {
    const nb = side([px[k + 1].rgb, px[k + 2].rgb]);
    nearAlpha = alphaOf(px[k].rgb, nb, col);
    k += 3;
  }
  const dotRgb = val.blip ? px[k].rgb : null;
  o.pixels = { widthPx, midAlpha: r3(midAlpha), nearAlpha: nearAlpha === null ? null : r3(nearAlpha), bg: bg.map(r3), profile: alphas.map((a) => +a.toFixed(2)), dotRgb, routeRgb: col.map(r3) };
  if (!stops && !(L.corePx >= 8 && L.corePx <= 10)) problems.push(`${label}: the route core is ${L.corePx} px (want 8 to 10)`);
  if (!stops && !(widthPx >= 8 && widthPx <= 10)) problems.push(`${label}: the route reads ${widthPx} px wide on screen (want 8 to 10)`);
  if (!(L.nearMaxAlpha < 0.2)) problems.push(`${label}: the route's alpha within 30 px of the arrow reaches ${L.nearMaxAlpha}`);
  if (!stops && !(L.mid.alpha > 0.8 && midAlpha > 0.8)) problems.push(`${label}: mid route alpha ${L.mid.alpha} drawn, ${r3(midAlpha)} on screen (want over 0.8)`);
  if (nearS && !(nearAlpha < 0.2)) problems.push(`${label}: the route ${nearS.dPx} px from the arrow reads alpha ${r3(nearAlpha)} on screen`);
  if (!nearS) problems.push(`${label}: no route sample 18 to 30 px from the arrow clear of the marks`);
  if (!val.blip) problems.push(`${label}: no destination dot`);
  else if (val.blip.clamped) {
    if (!(Math.abs(val.blip.edgePx) <= 2)) problems.push(`${label}: the destination dot is ${val.blip.edgePx} px off the edge`);
    if (!(dotRgb && dotRgb.every((c, i) => Math.abs(c - col[i]) < 0.08))) problems.push(`${label}: the destination dot's pixel ${dotRgb} is not the route colour ${col.map(r3)}`);
  } else problems.push(`${label}: the goal is on the map, not off it (${JSON.stringify(val.blip)})`);
  // a route that ends short of its goal goes on as dashes to the dot (the interim M01 station leg)
  if (stops && !(L.cont && val.blip && dist(L.cont.to, val.blip.pos) <= 2)) problems.push(`${label}: no dashes from the route's end to the dot (${JSON.stringify(L.cont)})`);
  const stopMarks = (val.marks || []).filter((x) => x.kind === 'stop');
  if (stops && (stopMarks.length !== 2 || !stopMarks.every((x) => x.icon === 'waypoint_dot' && x.loaded))) problems.push(`${label}: the route stops are not two white kit dots (${JSON.stringify(stopMarks)})`);
  if (!(val.marks || []).some((x) => x.kind === 'custom')) problems.push(`${label}: the custom marker is gone`);
  if (!Object.values(val.markOverlap || {}).every((x) => x === 0)) problems.push(`${label}: a mark overlaps the text or a disc (${JSON.stringify(val.markOverlap)})`);
  return o;
}
// ---- 2. an objective about 350 m along the auto's road (gps set, as a mission marker sets it): the long route
{
  const car = st().player;
  let probe = null;
  for (const far of [700, 500, 350]) {
    const ahead = [car.pos[0] + Math.sin(car.heading) * far, car.pos[1], car.pos[2] - Math.cos(car.heading) * far];
    probe = await D.gps('plan', { from: car.pos, to: ahead, mode: 'auto', heading: car.heading });
    if (probe.ok && probe.points.length > 1 && probe.lengthM > 250) break;
  }
  if (!probe || !probe.ok || probe.points.length < 2) return S.failed(`no road ahead of the auto: ${JSON.stringify(probe).slice(0, 300)}`);
  const end = probe.points[probe.points.length - 1];
  await D.gps('set', { to: [end[0], end[2]] });
  for (let i = 0; i < 120; i++) {
    v = (await mm()).value;
    if (v.routeLook && v.routeLook.visiblePx >= 120 && v.blip) break;
    await S.frames(1);
  }
  const g = await D.gps('info');
  out.gps = { kind: g.kind, interim: g.route.interim, lengthM: g.route.lengthM, points: g.route.points.length, visiblePx: v.routeLook && v.routeLook.visiblePx };
  S.log('gps', out.gps);
}
await S.waitSim(1.0);
out.day = await check('day', false);
if (Math.abs(st().time.hour - 15) > 0.01) problems.push(`the day look is at ${st().time.hour}, not 15:00`);
out.day.screenLuma = (await pixels([[480, 270, 960, 540]]))[0].luma;
S.log('day', out.day);
await S.frames(2);
await S.shot('gp_minimap_marks_day');

// ---- 3. night
await D.timeOfDay({ hour: 22, pin: true });
await S.waitSim(2.0);
out.night = await check('night', false);
out.night.screenLuma = (await pixels([[480, 270, 960, 540]]))[0].luma;
if (Math.abs(st().time.hour - 22) > 0.01) problems.push(`the night look is at ${st().time.hour}, not 22:00`);
out.night.liveNight = st().time.live ? st().time.live.night : null;
if (!(out.night.screenLuma < out.day.screenLuma * 0.7) || out.night.liveNight === false) problems.push(`the night screen (${out.night.screenLuma}, live night ${out.night.liveNight}) is not darker than the day (${out.day.screenLuma})`);
S.log('night', out.night);
await S.frames(2);
await S.shot('gp_minimap_marks_night');
await D.gps('clear');

// ---- 4. M01 to the station objective: the route off the map with its stops
const r = await D.mission('start', 'M01');
if (!r || r.id !== 'M01') return S.failed(`mission('start', 'M01') gave ${JSON.stringify(r)}`);
await S.until(() => ms() && ms().passengers && ms().passengers.length === 2 && ms().passengers[0].people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the family is drawn' });
await D.timeOfDay({ hour: 22, pin: true });
await S.until(() => ms() && ms().objective === 0 && ms().route && ms().route.on && ms().route.points > 1, { sim: 3.0, label: 'the GPS route to the hail' });
await S.drive((await D.gps('info')).route.points, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'to the hail' });
await S.until(() => ms().objective === 1, { sim: 12, label: 'the family boards' });
await S.until(() => ms().route && ms().route.on && ms().route.points > 1, { sim: 3.0, label: 'the GPS route to the station' });
for (let i = 0; i < 120; i++) {
  v = (await mm()).value;
  if ((v.hints || []).length === 2 && v.routeLook && v.blip) break;
  await S.frames(1);
}
await S.waitSim(1.0);
// the route to the station is interim (to the reached point nearest it) until the lanes stream in: wait for the full one
{
  const c0 = D.clock().t;
  for (;;) {
    const g0 = await D.gps('info');
    v = (await mm()).value;
    if ((g0.route && !g0.route.interim && v.routeLook && v.routeLook.visiblePx >= 140) || D.clock().t - c0 > 30) break;
    await S.waitSim(0.5);
  }
  out.waitS = +(D.clock().t - c0).toFixed(1);
  await S.waitSim(0.5);
}
{
  const g = await D.gps('info');
  out.gps = { kind: g.kind, interim: g.route.interim, clipped: g.route.clipped, lengthM: g.route.lengthM, points: g.route.points.length, reason: g.route.reason,
    head: g.route.points.slice(0, 12).map((q) => [+q[0].toFixed(1), +q[2].toFixed(1)]), player: st().player.pos, visiblePx: v.routeLook && v.routeLook.visiblePx };
  S.log('gps', out.gps);
}

// the station route is interim here (the loaded lanes do not reach it): the stops, the edge dot and the marks
out.stopsNight = await check('stops night', true);
S.log('stops night', out.stopsNight);
await S.frames(2);
await S.shot('gp_minimap_marks_stops_night');
await D.timeOfDay({ hour: 15, pin: true });
await S.waitSim(1.0);
out.stopsDay = await check('stops day', true);
S.log('stops day', out.stopsDay);
await S.frames(2);
await S.shot('gp_minimap_marks_stops_day');

const brief = (o) => ({ hour: o.hour, corePx: o.routeLook && o.routeLook.corePx, nearMax: o.routeLook && o.routeLook.nearMaxAlpha, mid: o.routeLook && o.routeLook.mid && o.routeLook.mid.alpha,
  pixels: o.pixels && { widthPx: o.pixels.widthPx, midAlpha: o.pixels.midAlpha, nearAlpha: o.pixels.nearAlpha, dotRgb: o.pixels.dotRgb }, blip: o.blip, markOverlap: o.markOverlap, screenLuma: o.screenLuma });
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ giver: out.giver.markOverlap, day: brief(out.day), night: brief(out.night), stopsNight: brief(out.stopsNight), stopsDay: brief(out.stopsDay) });
