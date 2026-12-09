// P2-1068 (GAMEPLAY_TRACK.md GP-5): the grey minimap's Dynamic setting at the M01 auto stand (spawn pin
// pd01_auto_stand), 1920x1080, real inputs only.
// 1. In the auto the minimap shows (heading up); a player waypoint 300 m down Netaji Subhash Marg draws a white route
//    and a readout: shot gp_minimap_close_golden on the golden street. The waypoint is cleared.
// 2. F gets out: north up and an 80 m radius on foot, at two facings (a few steps away and back).
// 3. On foot, calm, no target: hidden after 8 s of calm; a target set shows it within 0.5 s; cleared, hidden again
//    after 8 s; the minimap_peek key shows it for 5 s; F back into the auto shows it within 0.5 s.
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const mm = async () => (await D.hud('info')).elements.minimap;
const deg = (r) => (r * 180) / Math.PI;
const angErr = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const problems = [];
const out = {};
// waits (one frame at a time, sim seconds) until pred(minimap) holds; answers {m, s}
async function waitMap(pred, sim, label) {
  const c0 = D.clock().t;
  for (;;) {
    const m = await mm();
    if (pred(m)) return { m, s: +(D.clock().t - c0).toFixed(3) };
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(m.value).slice(0, 300)})`);
    await S.frames(1);
  }
}

// ---- 1. in the auto, a waypoint down the golden street
const car = st().player;
let m = await mm();
out.auto = { visible: m.visible, why: m.value.why, upDeg: m.value.upDeg, headingDeg: +deg(car.heading).toFixed(2), radiusM: m.value.radiusM, roads: m.value.roads };
if (!m.visible || m.value.why !== 'vehicle') problems.push(`the minimap is not shown in the auto (${m.value.why})`);
if (!(angErr(m.value.upDeg, deg(car.heading)) <= 5)) problems.push(`in the auto the map's up is ${m.value.upDeg}, the heading ${deg(car.heading).toFixed(1)}`);
const wp = [car.pos[0] + Math.sin(car.heading) * 300, car.pos[2] - Math.cos(car.heading) * 300];
await D.gps('set', { to: wp, kind: 'waypoint' });
const wr = await waitMap((x) => x.text !== '' && x.value.routeColour, 1.0, 'the waypoint route and readout');
m = wr.m;
out.waypoint = { readout: m.text, colour: m.value.routeColour, target: m.value.target, blip: m.value.blip, leftM: m.value.leftM, readoutPx: m.value.readoutPx, rect: m.rect };
if (m.value.routeColour !== 'f7f7f2' || m.value.target !== 'waypoint') problems.push(`a waypoint route is ${m.value.routeColour} (${m.value.target}), want white`);
await S.frames(2);
await S.shot('gp_minimap_close_golden');
await D.gps('clear');

// ---- 2. on foot: north up, 80 m, at two facings
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
const tOut = D.clock().t;
await S.waitSim(0.8);
const me = st().player.pos;
const away = [me[0] - Math.sin(car.heading) * 3.5, me[1], me[2] + Math.cos(car.heading) * 3.5];
out.foot = [];
for (const [label, pts] of [['away', [me, away]], ['back', [away, me]]]) {
  await S.walk(pts, { gait: 'walk', label: `walk ${label}`, maxOffM: 2.5 });
  m = await mm();
  const p = st().player;
  out.foot.push({ facing: +deg(p.heading).toFixed(1), upDeg: m.value.upDeg, radiusM: m.value.radiusM, visible: m.visible, inVehicle: m.value.inVehicle });
}
if (angErr(out.foot[0].facing, out.foot[1].facing) < 90) problems.push(`the two facings on foot are ${out.foot[0].facing} and ${out.foot[1].facing} (want about opposite)`);
for (const f of out.foot) {
  if (!(Math.abs(f.upDeg) <= 0.5)) problems.push(`on foot facing ${f.facing} the map's up is ${f.upDeg} (want north, 0)`);
  if (!(Math.abs(f.radiusM - 80) <= 2)) problems.push(`on foot the radius is ${f.radiusM} m (want 80)`);
}

// ---- 3. Dynamic: hidden after 8 s calm, shown on a target, the peek key, getting in
let lastShownCalm = null;
const hid = await waitMap((x) => { if (x.visible) lastShownCalm = x.value.calmS; return !x.visible; }, 12, 'hidden after 8 s calm');
out.hideAfterExitS = +(D.clock().t - tOut).toFixed(2);
out.hidden = { why: hid.m.value.why, calmS: hid.m.value.calmS, lastShownCalmS: lastShownCalm };
if (!(hid.m.value.calmS >= 7.95 && hid.m.value.calmS <= 8.3 && lastShownCalm >= 7.8)) problems.push(`hid at ${hid.m.value.calmS} s calm (last shown at ${lastShownCalm}); want 8`);
await S.shot('gp_minimap_hidden');
// a target set shows it
const p0 = st().player.pos;
await D.gps('set', { to: [p0[0] + 120, p0[2] - 160] });
const shownT = await waitMap((x) => x.visible, 0.5, 'shown within 0.5 s of a target set');
out.targetShowS = shownT.s;
out.targetWhy = shownT.m.value.why;
await D.gps('clear');
const hid2 = await waitMap((x) => !x.visible, 9, 'hidden again 8 s after the target was cleared');
out.hideAfterClearS = hid2.s;
if (!(hid2.s >= 7.9 && hid2.s <= 8.4)) problems.push(`hid ${hid2.s} s after the target was cleared (want 8)`);
// the peek key
await S.press('minimap_peek', 1, 0.1);
const pk = await waitMap((x) => x.visible, 0.5, 'shown by the peek key');
out.peekShowS = pk.s;
out.peekWhy = pk.m.value.why;
if (pk.m.value.why !== 'peek') problems.push(`the peek shows it as ${pk.m.value.why}`);
const pkHide = await waitMap((x) => !x.visible, 6, 'hidden 5 s after the peek');
out.peekHideS = +(pk.s + pkHide.s + 0.1).toFixed(2);
if (!(pkHide.s >= 4.5 && pkHide.s <= 5.2)) problems.push(`the peek lasted about ${out.peekHideS} s (want 5)`);
// F gets back in: shown within 0.5 s of being in the auto
D.input('enter_exit', 1);
await S.waitSim(0.1);
D.input('enter_exit', 0);
await S.until(() => st().player.mode === 'vehicle', { sim: 6, label: 'back in the auto after F' });
const inT = await waitMap((x) => x.visible, 0.5, 'shown within 0.5 s of getting in');
out.getInShowS = inT.s;
out.getInWhy = inT.m.value.why;
S.log('minimap_dynamic', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
