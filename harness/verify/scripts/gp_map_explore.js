// P2-1102 (gameplay lane, HUD rework RP-191; HUD_GTA6_REFERENCE.md section 5): the map screen for exploring, at the
// M01 auto stand (spawn pin pd01_auto_stand), 1920x1080, real inputs only (keys through fly('key'), the mouse and the
// typed name through hud('map', {click | rclick | type}): real events on the viewport's input path).
// 1. From the pause menu a waypoint in 3 inputs: Escape (the menu), a click on its Map entry, a click on a road point
//    on the map. The hint stack on the map shows 4 lines or fewer. M closes the map: the minimap draws the white route
//    within 1 s of sim time (shot gp_map_explore_set before the close).
// 2. The Red Fort pin: a click shows its card with both names, its what line and a distance within 2 percent of the
//    straight distance from the player; Set route on the card sets the target there (shot gp_map_card).
// 3. A named marker: a right click, the name typed ("Lal chowk", whose L is also the time of day key: the time must not
//    change), Enter places it: on the map, then on the minimap and the compass after the close (shot gp_map_marker).
//    Then it is removed from its card.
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
let inputs = 0;
async function untilMap(pred, n, label) {
  for (let i = 0; i < n; i++) {
    const m = await map();
    if (pred(m)) return m;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames`);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mid = (r) => [Math.round(r[0] + r[2] / 2), Math.round(r[1] + r[3] / 2)];
const screenOf = (i, w) => {
  const c = i.cal;
  const xk = (w[0] - c.pivot[0]) / 1000;
  const yk = -(w[1] - c.pivot[1]) / 1000;
  const u = c.padL + (xk - c.view[0]) * c.pxPerKmX;
  const v = c.padT + (c.view[3] - yk) * c.pxPerKmY;
  const k = i.imageRect[2] / i.image[0];
  return [i.imageRect[0] + u * k, i.imageRect[1] + v * k];
};
// every pin a click could select, in screen px (as map_explore.gd lists them)
const pinsOf = (i) => {
  const m = i.markers;
  return [...(m.marks || []).map((x) => [x.screen[0], x.screen[1] - 12]), ...m.missions.map((x) => [x.screen[0], x.screen[1] - 30]),
    ...m.landmarks.map((x) => x.screen), ...m.districts.map((x) => [x.screen[0], x.screen[1] - 6])];
};

// ---- candidate road points along the auto's road (no input: the script only reads)
const car = st().player;
let probe = null;
for (const far of [1400, 1000, 700, 420]) {
  const ahead = [car.pos[0] + Math.sin(car.heading) * far, car.pos[1], car.pos[2] - Math.cos(car.heading) * far];
  probe = await D.gps('plan', { from: car.pos, to: ahead, mode: 'auto', heading: car.heading });
  if (probe.ok && probe.points.length > 1) break;
}
if (!probe.ok || probe.points.length < 2) return S.failed(`no road ahead of the auto: ${JSON.stringify(probe).slice(0, 300)}`);
const along = [];
let run = 0;
for (let i = 1; i < probe.points.length; i++) {
  run += dist([probe.points[i - 1][0], probe.points[i - 1][2]], [probe.points[i][0], probe.points[i][2]]);
  along.push({ m: run, p: probe.points[i] });
}

// ---- 1. three inputs from the pause menu
const tod0 = st().pause.preset;
await key('Escape'); inputs++;
await S.frames(3);
const pz = st().pause;
if (!pz.open || !pz.mapRect) return S.failed(`Escape did not open the pause menu with a Map entry (${JSON.stringify(pz).slice(0, 300)})`);
await map({ click: mid(pz.mapRect) }); inputs++;
let m = await untilMap((x) => x.open && x.openMs >= 0, 30, 'the Map entry opens the map');
out.open = { openedFrom: m.openedFrom, pauseOpen: st().pause.open, openMs: m.openMs, load: window.__hostLoad ? window.__hostLoad() : null };
if (m.openedFrom !== 'pause' || st().pause.open) problems.push(`the map did not open from the pause menu (${JSON.stringify(out.open)})`);
// a road point 250 m or more along with no pin within 24 px (a click there is the map's, not a pin's)
const pins = pinsOf(m);
let pick = null;
for (const a of along) {
  if (a.m < 250) continue;
  const s = screenOf(m, [a.p[0], a.p[2]]);
  if (pins.every((q) => dist(q, s) > 24)) { pick = { a, s: s.map((v) => Math.round(v)) }; break; }
}
if (!pick) return S.failed(`no road point 250 m or more along (of ${run.toFixed(0)} m) with no pin near it on the map`);
await map({ click: pick.s }); inputs++;
m = await untilMap((x) => x.target && x.target.on && x.target.kind === 'waypoint', 20, 'the third input sets a waypoint');
const g1 = await D.gps('info');
out.waypoint = { inputs, alongM: +pick.a.m.toFixed(0), click: pick.s, target: g1.target, offM: +dist([g1.target[0], g1.target[2]], [pick.a.p[0], pick.a.p[2]]).toFixed(1) };
if (inputs > 3) problems.push(`${inputs} inputs to a waypoint (want 3 or fewer)`);
await S.frames(4);
const hints = await D.hud('hints');
out.hints = { mode: hints.value.mode, lines: hints.value.lines, text: hints.text, peak: hints.value.peak };
if (hints.value.mode !== 'map' || !(hints.value.lines <= 4)) problems.push(`the map's hint stack: ${JSON.stringify(out.hints)}`);
await S.shot('gp_map_explore_set');
await key('M');
await untilMap((x) => !x.open, 20, 'M closes the map');
const t0 = D.clock().t;
let mm = null;
for (let i = 0; i < 240; i++) {
  mm = (await D.hud('info')).elements.minimap;
  if (mm.visible && mm.value.target === 'waypoint' && mm.value.route.length > 1) break;
  await S.frames(1);
}
out.route = { simS: +(D.clock().t - t0).toFixed(3), visible: mm.visible, target: mm.value.target, colour: mm.value.routeColour, routePx: mm.value.route.length, leftM: mm.value.leftM };
if (!(mm.visible && mm.value.route.length > 1 && out.route.simS <= 1.0)) problems.push(`the minimap route did not show within 1 s of the close (${JSON.stringify(out.route)})`);

// ---- 2. the Red Fort card
await key('M');
m = await untilMap((x) => x.open, 20, 'M opens the map');
const rf = m.markers.landmarks.find((l) => l.id === 'lm_red_fort');
if (!rf) return S.failed('no Red Fort pin on the map');
await map({ click: rf.screen.map((v) => Math.round(v)) });
m = await untilMap((x) => x.explore.card && x.explore.card.id, 20, 'a card shows');
const card = m.explore.card;
const me = st().player.pos;
const straight = dist([me[0], me[2]], rf.world);
out.card = { id: card.id, en: card.name_en, hi: card.name_hi, what: card.what, distM: card.distM, distText: card.distText, straightM: +straight.toFixed(1),
  offPct: +(Math.abs(card.distM - straight) / straight * 100).toFixed(3), rect: m.explore.cardRect };
if (card.id !== 'lm_red_fort' || card.name_en !== 'Red Fort' || !/[ऀ-ॿ]/.test(card.name_hi || '') || !(card.what && card.what.length > 10)) problems.push(`the Red Fort card is not right (${JSON.stringify(out.card)})`);
if (!(out.card.offPct <= 2)) problems.push(`the card says ${card.distM} m, the straight distance is ${out.card.straightM} m`);
await S.frames(2);
await S.shot('gp_map_card');
await map({ click: mid(m.explore.routeRect) });
m = await untilMap((x) => x.explore.routes >= 1, 20, 'Set route on the card');
const g2 = await D.gps('info');
out.cardRoute = { kind: g2.kind, target: g2.target, offM: +dist([g2.target[0], g2.target[2]], rf.world).toFixed(2) };
if (g2.kind !== 'waypoint' || !(out.cardRoute.offM <= 1)) problems.push(`Set route did not target the Red Fort (${JSON.stringify(out.cardRoute)})`);

// ---- 3. a named marker
const free = (() => {
  const ir = m.imageRect;
  const ps = pinsOf(m);
  for (let dy = 0; dy < 300; dy += 20) {
    for (const dx of [200, -200, 260, -260]) {
      const s = [Math.round(m.markers.player.screen[0] + dx), Math.round(m.markers.player.screen[1] + dy)];
      if (s[0] > ir[0] + 30 && s[0] < ir[0] + ir[2] - 30 && ps.every((q) => dist(q, s) > 30)) return s;
    }
  }
  return null;
})();
if (!free) return S.failed('no free map point for a marker');
await map({ rclick: free });
m = await untilMap((x) => x.explore.typing, 20, 'a right click opens the name field');
await map({ type: 'Lal chowk' });
await S.frames(3);
m = await map();
out.typed = { text: m.explore.entryText, open: m.open, preset: st().pause.preset, preset0: tod0 };
if (m.explore.entryText !== 'Lal chowk' || !m.open || st().pause.preset !== tod0) problems.push(`typing the name leaked to the game (${JSON.stringify(out.typed)})`);
await key('Enter');
m = await untilMap((x) => x.explore.marks.length === 1, 20, 'Enter places the marker');
out.marker = { marks: m.explore.marks, counts: m.counts, card: m.explore.card && m.explore.card.name_en };
if (m.counts.marks !== 1 || m.explore.marks[0].name !== 'Lal chowk') problems.push(`the marker is not on the map (${JSON.stringify(out.marker)})`);
await S.frames(2);
await S.shot('gp_map_marker');
await key('M');
await untilMap((x) => !x.open, 20, 'M closes the map');
await S.waitSim(0.3);
const cp = await D.hud('compass');
const mn = await D.hud('minimap');
out.marker.compass = cp.value.markers.filter((x) => x.kind === 'custom');
out.marker.minimap = mn.value.custom;
if (out.marker.compass.length !== 1) problems.push(`the compass shows ${out.marker.compass.length} custom markers`);
if (!(out.marker.minimap && out.marker.minimap.length === 1)) problems.push(`the minimap shows ${JSON.stringify(out.marker.minimap)}`);
// remove it again from its card
await key('M');
m = await untilMap((x) => x.open && x.counts.marks === 1, 20, 'the map opens with the marker');
const mk = m.markers.marks[0];
await map({ click: [Math.round(mk.screen[0]), Math.round(mk.screen[1] - 12)] });
m = await untilMap((x) => x.explore.card && x.explore.card.kind === 'custom', 20, 'the marker card');
await map({ click: mid(m.explore.removeRect) });
m = await untilMap((x) => x.explore.marks.length === 0, 20, 'Remove takes it off');
await key('M');
await untilMap((x) => !x.open, 20, 'closed');
await D.gps('clear');
S.log('map_explore', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
