// P2-1101 (harness/design/HUD_GTA6_REFERENCE.md sections 2, 4 and 6 rule 7): the compass strip top centre, the one-key
// minimise and the minimap readout at the M01 auto stand (spawn pin pd01_auto_stand) on the golden street, 1920x1080.
// Real inputs (F, the look keys, H through hud_minimise); DRV0 through mission('start') as its giver would give it, a
// player waypoint through gps('set') as the map screen sets it, hud('demo') for a hit (display only).
// 1. In the auto: DRV0's objective and a waypoint 250 m east; while the goal banner shows, the strip, the banner and
//    the area reveal slot are apart by rect (shot gp_compass_banner).
// 2. F out; the camera turned to 4 headings (N, E, S, W) with look_x: each marker (objective, waypoint, givers) sits
//    within 2 degrees of its true bearing (from the player and the camera's own direction), or clamped to the right
//    end when past the range; the N, E, S and W words likewise; the target carries its distance. Facing between the
//    two: shot gp_compass_golden.
// 3. H cycles: minimal (only the minimap and the compass), all (every group with something to show), vital (nothing
//    until a hit, then the vitals alone), back; 0 pops across the cycle in both motion modules.
// 4. DRV0 quit; a waypoint 300 m north-north-east: on foot north up its blip clamps to the minimap's top edge and the
//    readout pill covers 0 px of it (R-063, shot gp_compass_readout); 60 s with no input: the minimap still shows.
// P2-1121 (owner direction 2026-12-10, the top of caption_and_prompt.png): the GTA VI look. At every heading the
//    compass reports 0 background panels, its letters 50 to 65 percent white and every marker disc's kit icon loaded.
// 5. After DRV0 quits, givers on: a giver within 150 m; facing two ways its disc sits within 2 degrees of its true
//    bearing (R-104, shot gp_compass_giver).
// 6. The real L key twice: 22:00, really night (state().time and the screen's luminance); facing the waypoint the
//    letters and the disc with its distance (shot gp_compass_night).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const hud = () => D.hud('info');
const deg = (r) => (r * 180) / Math.PI;
const wrap = (d) => ((d + 540) % 360) - 180;
const problems = [];
const out = {};
async function waitHud(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await hud();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.groups).slice(0, 500)})`);
    await S.frames(1);
  }
}
// P2-1121: the look: 0 panels, faint letters, every disc's kit icon loaded
const looks = [];
let dayLuma = null;
function lookCheck(label, v) {
  const lk = v.look || {};
  looks.push({ label, panels: v.panels, letterAlpha: lk.letterAlpha, discs: (lk.discs || []).length, labels: lk.labels });
  if (v.panels !== 0) problems.push(`${label}: the compass reports ${v.panels} background panels`);
  if (!(lk.letterAlpha >= 0.5 && lk.letterAlpha <= 0.8)) problems.push(`${label}: letters at ${lk.letterAlpha} white (want 0.5 to 0.8; P2-1142 R-194)`);
  for (const d of lk.discs || []) if (!d.loaded) problems.push(`${label}: the ${d.kind} disc's icon ${d.icon} did not load`);
  if ((lk.discs || []).length !== v.markers.length) problems.push(`${label}: ${v.markers.length} markers but ${(lk.discs || []).length} discs drawn`);
}
const rectOf = (a) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });
const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
let h = await hud();
if (h.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${h.mode})`);

// ---- 1. in the auto: the objective, a waypoint, the banner under the strip
const r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
await S.until(() => st().mission && Array.isArray(st().mission.marker), { sim: 2, label: 'the DRV0 objective marker' });
const objW = st().mission.marker;
const car = st().player;
const wp = [car.pos[0] + 250, car.pos[2] + 10];
await D.gps('set', { to: wp, kind: 'waypoint' });
h = await waitHud((i) => i.groups.banner.alpha >= 0.99 && i.groups.compass.alpha >= 0.99, { sim: 3, label: 'the goal banner and the strip' });
const cR = rectOf(h.elements.compass.rect);
const bR = rectOf(h.elements.banner.rect);
const vR = rectOf(h.slots.reveal);
out.banner = { compass: h.elements.compass.rect, banner: h.elements.banner.rect, reveal: h.slots.reveal, screen: h.screen };
if (meets(cR, bR) || meets(cR, vR) || meets(bR, vR)) problems.push(`the strip, the banner and the reveal slot overlap: ${JSON.stringify(out.banner)}`);
if (Math.abs(cR.w - 0.4 * h.screen[0]) > 1 || Math.abs(cR.x + cR.w / 2 - h.screen[0] / 2) > 1) problems.push(`the strip is not 40 percent wide top centre: ${JSON.stringify(h.elements.compass.rect)}`);
if (h.elements.compass.value.headingFrom !== 'vehicle') problems.push(`in the auto the strip turns with ${h.elements.compass.value.headingFrom}, not the vehicle`);
const vAuto = h.elements.compass.value;
out.autoHeading = { compass: vAuto.headingDeg, vehicle: +deg(st().player.heading).toFixed(2) };
if (Math.abs(wrap(vAuto.headingDeg - deg(st().player.heading))) > 1) problems.push(`in the auto the strip's heading ${vAuto.headingDeg} is not the auto's ${out.autoHeading.vehicle}`);
await S.shot('gp_compass_banner');

// ---- 2. on foot: 4 headings
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(1.0);
const giversW = {};
try { for (const g of (await D.hud('givers')).markers || []) giversW[g.id] = g.world; } catch (e) { /* no givers */ }
const camHeading = () => { const d = st().camera.dir; return deg(Math.atan2(d[0], -d[2])); };
async function face(target) {
  const c0 = D.clock().t;
  for (;;) {
    const err = wrap(target - camHeading());
    if (Math.abs(err) < 2) break;
    if (D.clock().t - c0 > 8) { problems.push(`the camera did not turn to ${target} (${err.toFixed(1)} deg left)`); break; }
    D.input('look_x', Math.max(-1, Math.min(1, (err / 57.3) * 1.5)));
    await S.frames(1);
  }
  D.input('look_x', 0);
  await S.waitSim(0.4);
}
out.headings = [];
let worst = 0;
let checked = 0;
let clampedOk = 0;
for (const want of [0, 90, 180, 270]) {
  await face(want);
  const i = await hud();
  const c = i.elements.compass;
  const v = c.value;
  const p = st().player.pos;
  const ch = camHeading();
  const row = { want, cam: +ch.toFixed(2), strip: v.headingDeg, from: v.headingFrom, visible: c.visible, markers: [], cardinals: [] };
  if (!c.visible) problems.push(`heading ${want}: the strip is hidden (${v.why})`);
  lookCheck(`heading ${want}`, v);
  if (v.headingFrom !== 'camera') problems.push(`on foot the strip turns with ${v.headingFrom}`);
  const truth = (m) => (m.kind === 'objective' ? objW : m.kind === 'waypoint' ? wp : m.kind === 'giver' ? giversW[m.id] : null);
  for (const m of v.markers) {
    const w = truth(m);
    if (!w) { problems.push(`heading ${want}: no truth for marker ${m.kind} ${m.id}`); continue; }
    const rel = wrap(deg(Math.atan2(w[0] - p[0], -(w[1] - p[2]))) - ch);
    const drawn = (m.x - v.centreX) / v.pxPerDeg;
    const e = { kind: m.kind, rel: +rel.toFixed(2), drawn: +drawn.toFixed(2), clamped: m.clamped, dist: m.distText };
    if (Math.abs(rel) <= v.rangeDeg - 0.5) {
      const err = Math.abs(rel - drawn);
      worst = Math.max(worst, err);
      checked++;
      e.errDeg = +err.toFixed(2);
      if (err > 2 || m.clamped) problems.push(`heading ${want}: ${m.kind} drawn at ${drawn.toFixed(2)} deg, true ${rel.toFixed(2)}${m.clamped ? ' (clamped)' : ''}`);
    } else if (Math.abs(rel) >= v.rangeDeg + 0.5) {
      if (!m.clamped || Math.sign(drawn) !== Math.sign(rel) || Math.abs(Math.abs(drawn) - v.rangeDeg) > 0.5) problems.push(`heading ${want}: ${m.kind} at ${rel.toFixed(1)} deg is not clamped to its end (${drawn.toFixed(1)})`);
      else clampedOk++;
    }
    if (m.target && !m.distText) problems.push(`heading ${want}: the target ${m.kind} carries no distance`);
    row.markers.push(e);
  }
  for (const k of v.cardinals) {
    const rel = wrap(k.deg - ch);
    const drawn = (k.x - v.centreX) / v.pxPerDeg;
    if (Math.abs(rel) <= v.rangeDeg - 0.5) {
      worst = Math.max(worst, Math.abs(rel - drawn));
      checked++;
      if (Math.abs(rel - drawn) > 2) problems.push(`heading ${want}: ${k.word} at ${drawn.toFixed(2)} deg, true ${rel.toFixed(2)}`);
    }
    row.cardinals.push({ word: k.word, rel: +rel.toFixed(2), drawn: +drawn.toFixed(2) });
  }
  if (!v.markers.some((m) => m.kind === 'objective') || !v.markers.some((m) => m.kind === 'waypoint')) problems.push(`heading ${want}: the objective or the waypoint marker is missing (${v.markers.map((m) => m.kind)})`);
  out.headings.push(row);
}
out.bearings = { checked, worstDeg: +worst.toFixed(3), clampedOk };
// facing between the objective and the waypoint for the shot
{
  const p = st().player.pos;
  const bo = deg(Math.atan2(objW[0] - p[0], -(objW[1] - p[2])));
  const bw = deg(Math.atan2(wp[0] - p[0], -(wp[1] - p[2])));
  await face(bo + wrap(bw - bo) / 2);
  await S.frames(2);
  out.golden = (await hud()).elements.compass;
  try { const px = await D.city('pixels', { rects: [[0, 0, 1920, 1080], [576, 60, 768, 40]] }); const rr = (px.result || px).rects || []; dayLuma = { screen: +rr[0].luma.toFixed(3), compassRow: +rr[1].luma.toFixed(3) }; } catch (e) { dayLuma = null; }
  await S.shot('gp_compass_golden');
}

// ---- 3. H: minimal, all, vital, back
await D.hud('demo', { resetPops: true });
const vis = (i) => i.visibleGroups.filter((n) => n !== 'subtitles').sort();
out.minimise = [];
await S.press('hud_minimise', 1, 0.1);
h = await waitHud((i) => i.layout.name === 'minimal', { sim: 1, label: 'the first H' });
await S.waitSim(0.8);
h = await hud();
out.minimise.push({ layout: h.layout.name, visible: vis(h) });
if (vis(h).join() !== 'compass,minimap') problems.push(`the first H leaves ${vis(h).join(', ')} (want the minimap and the compass only)`);
await S.shot('gp_compass_minimal');
await S.press('hud_minimise', 1, 0.1);
h = await waitHud((i) => i.layout.name === 'all', { sim: 1, label: 'the second H' });
await S.waitSim(0.8);
h = await hud();
out.minimise.push({ layout: h.layout.name, visible: vis(h), moneyKnown: h.elements.money.value.shown });
const needAll = ['compass', 'minimap', 'objective', 'vitals'];
for (const n of needAll) if (!h.visibleGroups.includes(n)) problems.push(`the second H does not show ${n} (${vis(h).join(', ')})`);
const hiddenAll = Object.entries(h.groups).filter(([n, g]) => !g.visible).map(([n]) => n);
out.minimise[1].hidden = hiddenAll;
await S.shot('gp_compass_all');
await S.press('hud_minimise', 1, 0.1);
h = await waitHud((i) => i.layout.name === 'vital', { sim: 1, label: 'the third H' });
await S.waitSim(0.8);
h = await hud();
out.minimise.push({ layout: h.layout.name, visible: vis(h) });
if (vis(h).length) problems.push(`the third H leaves ${vis(h).join(', ')} with no alert`);
await D.hud('demo', { health: 0.55, healthS: 2 });
h = await waitHud((i) => i.groups.vitals.alpha >= 0.99, { sim: 1, label: 'the vitals on a hit' });
out.minimise.push({ layout: h.layout.name, afterHit: vis(h) });
if (vis(h).join() !== 'vitals') problems.push(`a hit in vital shows ${vis(h).join(', ')} (want the vitals alone)`);
await S.waitSim(2.5);
await S.press('hud_minimise', 1, 0.1);
h = await waitHud((i) => i.layout.name === 'dynamic', { sim: 1, label: 'the fourth H' });
await S.waitSim(0.8);
h = await hud();
out.minimise.push({ layout: h.layout.name, visible: vis(h), changes: h.layout.changes });
out.pops = { hud: h.motion.pops, maxStep: h.motion.maxStep, hints: h.layout.hintsPops };
if (h.motion.pops !== 0 || h.layout.hintsPops !== 0) problems.push(`pops across the H cycle: ${JSON.stringify(out.pops)}`);

// ---- 4. the readout off a clamped blip, then 60 s of calm with a target
await D.mission('quit');
await S.waitSim(0.5);

// ---- 5. a giver within 150 m on the compass (R-104)
{
  const c0 = D.clock().t;
  let near = [];
  for (;;) {
    const p = st().player.pos;
    let gm = [];
    try { gm = (await D.hud('givers')).markers || []; } catch (e) { gm = []; }
    near = gm.map((g) => ({ ...g, d: Math.hypot(g.world[0] - p[0], g.world[1] - p[2]) })).filter((g) => g.d <= 150).sort((a, b) => a.d - b.d);
    const v = (await hud()).elements.compass.value;
    if (near.length && v.markers.some((m) => m.kind === 'giver' && m.id === near[0].id)) break;
    if (D.clock().t - c0 > 4) break;
    await S.frames(1);
  }
  out.giver = { near: near.map((g) => ({ id: g.id, who: g.who, world: g.world, distM: +g.d.toFixed(1) })), checks: [] };
  if (!near.length) problems.push('no giver within 150 m after DRV0 quit (givers=on)');
  else {
    const g = near[0];
    const p0 = st().player.pos;
    const gb = deg(Math.atan2(g.world[0] - p0[0], -(g.world[1] - p0[2])));
    for (const off of [-25, 40]) {
      await face(gb + off);
      const i = await hud();
      const v = i.elements.compass.value;
      const p = st().player.pos;
      const ch = camHeading();
      const m = v.markers.find((x) => x.kind === 'giver' && x.id === g.id);
      const rel = wrap(deg(Math.atan2(g.world[0] - p[0], -(g.world[1] - p[2]))) - ch);
      if (!i.elements.compass.visible) problems.push(`giver facing ${off}: the compass is hidden (${v.why})`);
      lookCheck(`giver facing ${off}`, v);
      if (!m) { problems.push(`giver facing ${off}: no giver marker for ${g.id} (${v.markers.map((x) => x.kind + ':' + x.id)})`); continue; }
      const drawn = (m.x - v.centreX) / v.pxPerDeg;
      const err = Math.abs(rel - drawn);
      out.giver.checks.push({ off, rel: +rel.toFixed(2), drawn: +drawn.toFixed(2), errDeg: +err.toFixed(3), clamped: m.clamped });
      if (err > 2 || m.clamped) problems.push(`giver facing ${off}: drawn at ${drawn.toFixed(2)} deg, true ${rel.toFixed(2)}`);
      if (off === -25) await S.shot('gp_compass_giver');
    }
  }
}
const p4 = st().player.pos;
const wp2 = [p4[0] + Math.sin(0.61) * 300, p4[2] - Math.cos(0.61) * 300];
await D.gps('set', { to: wp2, kind: 'waypoint' });
const mm = async () => (await hud()).elements.minimap;
let m;
{
  const c0 = D.clock().t;
  for (;;) {
    m = await mm();
    if (m.visible && m.value.blip && m.value.readoutRect) break;
    if (D.clock().t - c0 > 3) { problems.push(`no blip and readout after the waypoint: ${JSON.stringify(m.value).slice(0, 300)}`); break; }
    await S.frames(1);
  }
}
await S.waitSim(0.5);
m = await mm();
const blipAbs = m.value.blip ? [m.rect[0] + m.value.blip.pos[0], m.rect[1] + m.value.blip.pos[1]] : null;
out.readout = { blip: m.value.blip, blipScreen: blipAbs, readout: m.value.readoutRect, overlap: m.value.readoutOverlap, upDeg: m.value.upDeg, text: m.text };
if (!m.value.blip || !m.value.blip.clamped || !(m.value.blip.pos[1] < 20)) problems.push(`the waypoint blip is not clamped to the top edge (${JSON.stringify(m.value.blip)})`);
if (m.value.readoutOverlap !== 0) problems.push(`the readout pill covers the blip by ${m.value.readoutOverlap} px`);
await S.shot('gp_compass_readout');
const c4 = D.clock().t;
let hiddenAt = null;
let samples = 0;
while (D.clock().t - c4 < 60) {
  await S.waitSim(1.0);
  m = await mm();
  samples++;
  if (!m.visible && hiddenAt === null) hiddenAt = +(D.clock().t - c4).toFixed(1);
}
h = await hud();
out.calm60 = { samples, hiddenAt, visible: h.elements.minimap.visible, why: h.elements.minimap.value.why, mode: h.mode,
  calmS: h.elements.minimap.value.calmS, compass: h.elements.compass.visible, compassWhy: h.elements.compass.value.why };
if (h.mode !== 'foot' || hiddenAt !== null || !h.elements.minimap.visible) problems.push(`with a target on foot the minimap hid at ${hiddenAt} s of 60 (${JSON.stringify(out.calm60)})`);

// ---- 6. night by the real L key; facing the waypoint, its disc and distance with the letters
await D.fly('key', { key: 'L' });
await S.until(() => Math.abs(D.state().time.hour - 18.5) < 0.01, { sim: 3, label: 'L steps to the evening' });
await D.fly('key', { key: 'L' });
await S.until(() => Math.abs(D.state().time.hour - 22.0) < 0.01, { sim: 3, label: 'L steps to the night' });
await S.waitSim(3.0); // the time note fades after 2.5 s
{
  const p = st().player.pos;
  await face(deg(Math.atan2(wp2[0] - p[0], -(wp2[1] - p[2]))) - 20);
  await S.frames(2);
  const i = await hud();
  const v = i.elements.compass.value;
  lookCheck('night', v);
  let luma = null;
  try { const px = await D.city('pixels', { rects: [[0, 0, 1920, 1080], [576, 60, 768, 40]] }); const rr = (px.result || px).rects || []; luma = { screen: rr[0] && +rr[0].luma.toFixed(3), compassRow: rr[1] && +rr[1].luma.toFixed(3) }; } catch (e) { luma = { error: String(e) }; }
  out.night = { hour: D.state().time.hour, clock: D.state().time.clock, luma, visible: i.elements.compass.visible, markers: v.markers.map((m) => ({ kind: m.kind, x: m.x, dist: m.distText })), letters: v.look && v.look.letters };
  if (Math.abs(D.state().time.hour - 22) > 0.01) problems.push(`night: the hour is ${D.state().time.hour}`);
  out.night.dayLuma = dayLuma;
  if (!(luma && luma.compassRow >= 0 && luma.compassRow < 0.2 && luma.screen < 0.35 && dayLuma && luma.screen < dayLuma.screen * 0.75)) problems.push(`night: the luminance ${JSON.stringify(luma)} is not night (want the compass row under 0.2, the screen under 0.35 and under 0.75 of the day's ${JSON.stringify(dayLuma)})`);
  if (!v.markers.some((m) => m.kind === 'waypoint' && m.distText)) problems.push('night: no waypoint disc with its distance');
  await S.shot('gp_compass_night');
}
out.looks = looks;
await D.gps('clear');
S.log('compass', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
