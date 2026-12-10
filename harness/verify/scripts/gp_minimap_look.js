// P2-1119 (gameplay lane, owner direction 2026-12-10; the HUD reference doc in harness/design, "Owner direction
// 2026-12-10", image minimap_day_night.png): the frosted minimap panel in the auto with a target, from the M01 auto
// stand (spawn pin pd01_auto_stand), 1920x1080, started at 13:00.
// 1. Day (13:00): the GPS target at the New Delhi station forecourt (places.json ndls_ajmeri_gate) as a mission marker
//    sets it; the panel's mean screen luminance (its body, read from the drawn frame) 0.55 to 0.80; the world shows
//    through: a white card drawn under the HUD behind the panel (hud('minimap', {probe}), display only) lifts the
//    panel's pixels over it; the panel's alpha 0.5 to 0.75. Shot gp_minimap_look_day.
// 2. The auto drives the first 330 m of the route (real inputs); four times a second the north disc's drawn bearing
//    from the arrow is minus the heading within 3 degrees (heading up), at 4 or more headings 30 degrees apart (a slow
//    full-lock turn with real throttle and steer after the drive sweeps the heading round). Shot
//    gp_minimap_look_drive.
// 3. Night (timeOfDay 23:00, checked by state().time and the screen's luminance): the panel 0.15 to 0.30 with blue
//    above red above green, the card shows through. Shot gp_minimap_look_night.
// 4. Dusk with the clock running (17:30 to 19:30 at 0.15 game hours a sim second, eighteen times the game's rate): the
//    glass tint's luminance moves at most 0.02 a frame. Shot gp_minimap_look_dusk at about 18:30.
// 5. The cost: frame times with the minimap on and off (printed with the load; judged in the window).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const mm = async () => (await D.hud('info')).elements.minimap;
const res = (r) => (r && r.result) || r || {};
const deg = (r) => (r * 180) / Math.PI;
const angErr = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const r3 = (v) => +(+v).toFixed(3);
const problems = [];
const out = {};

// the panel's body on screen: the minimap rect less its corners and edge
function body(m) {
  const [x, y, w, h] = m.rect;
  const c = m.value.glass.cornerPx * 0.6;
  return [Math.round(x + c), Math.round(y + c), Math.round(w - 2 * c), Math.round(h - 2 * c)];
}
async function pixels(rects) {
  const px = res(await D.city('pixels', { rects }));
  return px.rects || [];
}
// the white card under the panel: the mean of its middle with the card and without it
async function seeThrough(label) {
  let r = res(await D.hud('minimap', { probe: true }));
  await S.frames(3);
  r = res(await D.hud('minimap', {}));
  const c = r.probe;
  if (!c) { problems.push(`${label}: the probe card did not show`); return null; }
  const box = [Math.round(c[0] + c[2] * 0.25), Math.round(c[1] + c[3] * 0.25), Math.round(c[2] * 0.5), Math.round(c[3] * 0.5)];
  const [on] = await pixels([box]);
  await D.hud('minimap', { probe: false });
  await S.frames(3);
  const [off] = await pixels([box]);
  const o = { box, on: on.luma, off: off.luma, lift: r3(on.luma - off.luma) };
  if (!(o.lift >= 0.06)) problems.push(`${label}: a white card behind the panel lifts it by only ${o.lift} (the world does not show through)`);
  return o;
}
async function look(label, lo, hi) {
  const m = await mm();
  const [p, screen] = await pixels([body(m), [480, 270, 960, 540]]);
  const g = m.value.glass;
  const o = { hour: r3(st().time.hour), clock: st().time.clock, panel: { luma: p.luma, rgb: p.rgb }, screenLuma: screen.luma,
    glass: { rgba: g.rgba, luminance: g.luminance, alpha: g.alpha, day: g.day }, readout: m.text, north: m.value.north, arrow: m.value.arrow, rect: m.rect };
  if (!m.visible) problems.push(`${label}: the minimap is not shown`);
  if (!(p.luma >= lo && p.luma <= hi)) problems.push(`${label}: the panel's mean luminance ${p.luma} (want ${lo} to ${hi})`);
  if (!(g.alpha >= 0.5 && g.alpha <= 0.75)) problems.push(`${label}: the panel alpha ${g.alpha} (want 0.5 to 0.75)`);
  return o;
}

// ---- 1. day, in the auto with a target
if (st().player.mode !== 'vehicle') problems.push(`not in the auto at the start (${st().player.mode})`);
const places = (window.__scriptData && window.__scriptData.places) || [];
const ndls = places.find((p) => p.id === 'ndls_ajmeri_gate');
if (!ndls) return S.failed('places.json lacks ndls_ajmeri_gate');
const [proj] = await D.city('geo', { places: [{ id: ndls.id, lat: ndls.lat, lon: ndls.lon }] });
await D.gps('set', { to: [proj.x, proj.z] });
let g = await D.gps('info');
for (let i = 0; i < 40 && !(g.route && g.route.ok && g.route.points.length > 1); i++) { await S.frames(1); g = await D.gps('info'); }
if (!(g.route && g.route.points.length > 1)) return S.failed(`no GPS route to the station: ${JSON.stringify(g).slice(0, 300)}`);
await S.waitSim(1.0);
if (Math.abs(st().time.hour - 13) > 0.01) problems.push(`the day look is at ${st().time.hour}, not 13:00`);
out.day = await look('day', 0.55, 0.8);
out.day.seeThrough = await seeThrough('day');
if (!out.day.readout || !/ km$| m$/.test(out.day.readout)) problems.push(`no distance readout by day (${out.day.readout})`);
S.log('day', out.day);
await S.frames(2);
await S.shot('gp_minimap_look_day');

// ---- 2. drive the route: the north disc at the north bearing (heading up: minus the heading)
const route = g.route.points;
const pts = [st().player.pos];
let acc = 0;
for (let i = 1; i < route.length; i++) {
  acc += Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]);
  if (Math.hypot(route[i][0] - pts[0][0], route[i][2] - pts[0][2]) > 2) pts.push(route[i]);
  if (acc > 330) break;
}
out.north = [];
let lastRead = -1;
let shotDrive = false;
const onFrame = async () => {
  const now = D.clock().t;
  if (now - lastRead < 0.25) return;
  lastRead = now;
  const m = await mm();
  const p = st().player;
  const want = ((-deg(p.heading) + 540) % 360) - 180;
  out.north.push({ heading: +deg(p.heading).toFixed(1), drawn: m.value.north.bearingDeg, want: +want.toFixed(2), err: +angErr(m.value.north.bearingDeg, want).toFixed(2), inVehicle: m.value.inVehicle });
  if (!shotDrive && Math.abs(p.speed) > 6) { shotDrive = true; await S.shot('gp_minimap_look_drive'); }
};
await S.drive(pts, { kmh: 40, minKmh: 10, maxOffM: 9, stuckS: 10, stop: true, label: 'the first 330 m of the route', onFrame });
// then a slow full-lock turn (real throttle and steer) sweeps the heading round, read the same way
const apartOf = () => {
  const hs = [];
  for (const n of out.north) if (n.inVehicle && hs.every((h) => angErr(h, n.heading) >= 30)) hs.push(n.heading);
  return hs;
};
{
  const c1 = D.clock().t;
  let stuckT = 0;
  let back = 0;
  while (apartOf().length < 5 && D.clock().t - c1 < 16) {
    const p = st().player;
    if (back > 0) {
      D.input('throttle', -0.5);
      D.input('steer', -1);
      back -= 1 / 60;
    } else {
      D.input('throttle', 0.35);
      D.input('steer', 1);
      stuckT = Math.abs(p.speed) < 0.3 ? stuckT + 1 / 60 : 0;
      if (stuckT > 1.5) { back = 1.5; stuckT = 0; }
    }
    await S.frames(1);
    await onFrame();
  }
  D.input('throttle', 0);
  D.input('steer', 0);
  await S.press('brake', 1, 1.0);
}
const worstN = out.north.filter((n) => n.inVehicle).reduce((w, n) => Math.max(w, n.err), 0);
const apart = apartOf();
out.northSummary = { reads: out.north.length, worstDeg: worstN, headings: apart };
S.log('north', out.northSummary);
if (!(worstN <= 3)) problems.push(`the north disc is ${worstN} degrees off true north`);
if (apart.length < 4) problems.push(`only ${apart.length} headings 30 degrees apart while driving (${apart})`);

// ---- 3. night
await D.timeOfDay({ hour: 23, pin: true });
await S.waitSim(2.0);
if (Math.abs(st().time.hour - 23) > 0.01) problems.push(`the night look is at ${st().time.hour}, not 23:00`);
out.night = await look('night', 0.15, 0.3);
out.night.seeThrough = await seeThrough('night');
const nr = out.night.panel.rgb;
if (!(nr[2] > nr[0] && nr[0] > nr[1])) problems.push(`the night panel is not navy violet (rgb ${nr})`);
if (!(out.night.screenLuma < out.day.screenLuma * 0.6)) problems.push(`the night screen (${out.night.screenLuma}) is not darker than the day (${out.day.screenLuma})`);
S.log('night', out.night);
await S.frames(2);
await S.shot('gp_minimap_look_night');

// ---- 4. dusk with the clock running
await D.timeOfDay({ hour: 17.5, rate: 0.15, pin: false });
await S.frames(1);
let prev = null;
let prevT = 0;
let worst = 0;
let frames = 0;
let worstAt = null;
let shotDusk = false;
let lastPx = -10;
out.dusk = [];
const c0 = D.clock().t;
for (;;) {
  const m = await mm();
  const h = m.value.glass.hour;
  const l = m.value.glass.luminance;
  // per drawn frame (state().frame): a read after a pixel sample or a shot spans more than one frame
  const t = st().frame;
  if (prev !== null) {
    const n = Math.max(1, t - prevT);
    const d = Math.abs(l - prev) / n;
    if (d > worst) { worst = d; worstAt = h; }
  }
  prev = l;
  prevT = t;
  frames++;
  if (D.clock().t - lastPx >= 2.0) {
    lastPx = D.clock().t;
    const [p] = await pixels([body(m)]);
    out.dusk.push({ hour: r3(h), glassLum: l, panelLuma: p.luma });
  }
  if (!shotDusk && h >= 18.5) { shotDusk = true; await S.shot('gp_minimap_look_dusk'); }
  if (h >= 19.5 || D.clock().t - c0 > 60) break;
  await S.frames(1);
}
await D.timeOfDay({ pin: true, rate: 1 / 120 });
out.duskSummary = { frames, worstPerFrame: +worst.toFixed(5), worstAt: worstAt !== null ? r3(worstAt) : null, from: out.dusk[0], to: out.dusk[out.dusk.length - 1] };
S.log('dusk', { ...out.duskSummary, samples: out.dusk });
if (frames < 100) problems.push(`the dusk sweep read only ${frames} frames`);
if (!(worst <= 0.02)) problems.push(`the tint moved ${worst.toFixed(4)} luminance in one frame at ${worstAt}`);
if (!(st().time.hour >= 19.4)) problems.push(`the clock did not run through dusk (at ${st().time.hour})`);

// ---- 5. the cost: frame times with the minimap on, then off (judged in the window)
await D.hud('minimap', { visibility: 'on' });
await S.frames(30);
const on = await D.perf(1500);
await D.hud('minimap', { visibility: 'off' });
await S.frames(30);
const off = await D.perf(1500);
await D.hud('minimap', { visibility: 'dynamic' });
const pick = (p) => ({ cpuMs: p.cpuMs, gpuMs: p.gpuMs, frameMs: p.frameMs, drawCalls: p.drawCalls });
out.cost = { on: pick(on), off: pick(off) };
S.log('cost', out.cost);

S.log('minimap_look', { day: out.day, night: out.night, north: out.northSummary, dusk: out.duskSummary, cost: out.cost });
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ day: { panel: out.day.panel, see: out.day.seeThrough }, night: { panel: out.night.panel, see: out.night.seeThrough },
  north: out.northSummary, dusk: out.duskSummary, cost: out.cost });
