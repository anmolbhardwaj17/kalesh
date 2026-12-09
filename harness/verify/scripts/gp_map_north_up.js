// P2-1070 (GAMEPLAY_TRACK.md GP-7): the map screen is north up and lines up with the projection, at the M01 auto stand
// (spawn pin pd01_auto_stand), 1920x1080, real inputs only (the M and Escape keys through fly('key'), the mouse through
// hud('map', {wheel | click}): real events on the viewport's GUI path).
// 1. M opens the map with the sim held and the HUD hidden. At base zoom the Red Fort, India Gate and Connaught Place
//    markers sit within 4 px of their projected place (game/data/grey_map.json and the landmark's world point in
//    game/data/grey_fly_places.json, computed here), the Red Fort north of India Gate and east of Connaught Place; the
//    player arrow sits within 4 px of the player's own projected place. Shot gp_map_whole.
// 2. Two wheel steps over Chandni Chowk zoom 4x about the cursor (the point stays under it); the Red Fort marker is
//    still within 4 px of its projection. Shot gp_map_chandni_chowk.
// 3. The Missions row's Only leaves only mission markers (counts from hud('map')); the 12 districts are listed with
//    their states from the save (state().progress.districts). Shot gp_map_missions_only. Only again shows all.
// 4. Escape closes it: the HUD is back and the sim runs again.
const S = window.__sim;
const D = S.D;
const cal = window.__scriptData && window.__scriptData.cal;
const places = (window.__scriptData && window.__scriptData.places && window.__scriptData.places.places) || [];
if (!cal || !places.length) return S.failed('script data: grey_map.json and grey_fly_places.json are needed');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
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
// the projection, independent of the game's code: world (x, z) -> image px -> screen px of the shown image
const px = (x, z) => {
  const xk = (x - cal.pivot[0]) / 1000;
  const yk = -(z - cal.pivot[1]) / 1000;
  return [cal.padL + (xk - cal.view[0]) * cal.pxPerKmX, cal.padT + (cal.view[3] - yk) * cal.pxPerKmY];
};
const toScreen = (m, x, z) => {
  const [u, v] = px(x, z);
  const k = m.imageRect[2] / m.image[0];
  return [m.imageRect[0] + u * k, m.imageRect[1] + v * k];
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const place = (id) => places.find((p) => p.id === id);
const IDS = { red_fort: 'lm_red_fort', india_gate: 'lm_india_gate', cp: 'lm_cp_central_park_flag' };
function landmarkCheck(m, label) {
  const res = {};
  for (const [name, id] of Object.entries(IDS)) {
    const p = place(id);
    const mk = m.markers.landmarks.find((l) => l.id === id);
    if (!p || !mk) { problems.push(`${label}: no ${name} marker`); continue; }
    const want = toScreen(m, p.x, p.z);
    res[name] = { marker: mk.screen.map((v) => +v.toFixed(1)), projected: want.map((v) => +v.toFixed(1)), offPx: +dist(mk.screen, want).toFixed(2) };
    if (!(res[name].offPx <= 4)) problems.push(`${label}: the ${name} marker is ${res[name].offPx} px from its projection`);
  }
  return res;
}

// ---- 1. open, base zoom
const t0 = D.clock().t;
await key('M');
let m = await untilMap((x) => x.open, 30, 'the map opens on M');
await S.frames(2);
m = await map();
const hud = await D.hud('info');
out.open = { openMs: m.openMs, openFrames: m.openFrames, openWorkMs: m.openWorkMs, held: m.held, hudHidden: hud.hidden, hudVisible: hud.visible, zoomStep: m.zoomStep };
if (!m.held) problems.push('the sim is not held while the map is open');
if (hud.visible || hud.hidden !== 'cover') problems.push(`the HUD is not hidden under the map (${hud.hidden}, visible ${hud.visible})`);
if (m.zoomStep !== 0) problems.push(`opens at zoom step ${m.zoomStep}`);
out.base = landmarkCheck(m, 'base zoom');
const rf = out.base.red_fort, ig = out.base.india_gate, cp = out.base.cp;
if (rf && ig && !(rf.marker[1] < ig.marker[1])) problems.push('the Red Fort is not north of (above) India Gate');
if (rf && cp && !(rf.marker[0] > cp.marker[0])) problems.push('the Red Fort is not east of (right of) Connaught Place');
const me = st().player;
const pw = toScreen(m, me.pos[0], me.pos[2]);
out.player = { marker: m.markers.player && m.markers.player.screen, projected: pw, offPx: m.markers.player ? +dist(m.markers.player.screen, pw).toFixed(2) : null };
if (!(out.player.offPx <= 4)) problems.push(`the player arrow is ${out.player.offPx} px from the player's projected place`);
const simHeld = D.clock().t;
await S.frames(10);
out.simStill = +(D.clock().t - simHeld).toFixed(4);
if (out.simStill !== 0) problems.push(`the sim moved ${out.simStill} s while the map was open`);
await S.shot('gp_map_whole');

// ---- 2. zoom on Chandni Chowk (between Fatehpuri Masjid and the Red Fort)
const fm = place('lm_fatehpuri_masjid');
const rfp = place('lm_red_fort');
const cc = [(fm.x + rfp.x) / 2, (fm.z + rfp.z) / 2];
const ccScreen = toScreen(m, cc[0], cc[1]).map((v) => Math.round(v));
await map({ wheel: [ccScreen[0], ccScreen[1], 2] });
m = await untilMap((x) => x.zoomStep === 2, 20, 'two wheel steps zoom to step 2');
const ccAfter = toScreen(m, cc[0], cc[1]);
out.zoom = { cursor: ccScreen, after: ccAfter.map((v) => +v.toFixed(1)), driftPx: +dist(ccAfter, ccScreen).toFixed(2), scale: m.scale };
if (!(out.zoom.driftPx <= 2)) problems.push(`Chandni Chowk drifted ${out.zoom.driftPx} px from the cursor on zoom`);
out.zoomed = landmarkCheck(m, 'zoom 4x');
await S.frames(2);
await S.shot('gp_map_chandni_chowk');
await map({ wheel: [ccScreen[0], ccScreen[1], -2] });
m = await untilMap((x) => x.zoomStep === 0, 20, 'back to step 0');

// ---- 3. Missions only, the district list
const row = m.legend.find((r) => r.row === 'missions');
await map({ click: [row.onlyRect[0] + row.onlyRect[2] / 2, row.onlyRect[1] + row.onlyRect[3] / 2] });
m = await untilMap((x) => x.legend.find((r) => r.row === 'missions').only, 20, 'Missions only');
out.missionsOnly = { counts: m.counts, filters: m.filters };
if (!(m.counts.missions >= 1)) problems.push(`Missions only shows ${m.counts.missions} mission markers (want 1 or more)`);
for (const k of ['landmarks', 'districts', 'waypoint']) if (m.counts[k] !== 0) problems.push(`Missions only still shows ${m.counts[k]} ${k}`);
const openSave = (st().progress && st().progress.districts) || [];
out.districts = m.districts.map((d) => `${d.code}:${d.open ? 'open' : 'shut'}`);
if (m.districts.length !== 12) problems.push(`${m.districts.length} districts listed (want 12)`);
for (const d of m.districts) {
  if (d.open !== openSave.includes(d.code)) problems.push(`${d.code} is ${d.open ? 'open' : 'shut'} on the map, the save says ${openSave.includes(d.code)}`);
  if (!d.open && !d.reason) problems.push(`${d.code} is not open and has no reason line`);
}
out.saveDistricts = openSave;
await S.frames(2);
await S.shot('gp_map_missions_only');
await map({ click: [row.onlyRect[0] + row.onlyRect[2] / 2, row.onlyRect[1] + row.onlyRect[3] / 2] });
m = await untilMap((x) => Object.values(x.filters).every(Boolean), 20, 'Only again shows every row');
out.allAgain = m.counts;

// ---- 4. Escape closes it
await key('Escape');
m = await untilMap((x) => !x.open, 20, 'Escape closes the map');
await S.frames(3);
const pause = st().pause || {};
const h2 = await D.hud('info');
out.closed = { pauseOpen: pause.open, hud: h2.hidden, held: m.held };
if (pause.open) problems.push('Escape on the map opened the pause menu too');
if (h2.hidden !== '') problems.push(`the HUD is still hidden after the map closed (${h2.hidden})`);
await S.waitSim(0.5);
out.simRan = +(D.clock().t - t0).toFixed(2);
S.log('map_north_up', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
