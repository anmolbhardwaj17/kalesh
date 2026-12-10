// P2-1099 (harness/design/HUD_GTA6_REFERENCE.md section 2): every HUD group in its corner, at the M01 auto stand
// (spawn pin pd01_auto_stand) on the golden street, 1920x1080. Real inputs drive and walk; the demo hook hud('demo')
// feeds a goal, a money change, a phone text card and a hit (display only), hud('say') a line as a giver would.
// 1. Driving: the goal shows top centre, then the tracker top left with the vitals under it (the hit), the text card
//    under the money top right (P2-1122), the minimap alone bottom left, the speed bottom right (shot
//    gp_hud_corners_drive). The reserved slots (compass top centre, wanted and weapon top right, hints bottom right)
//    sit in their corners, empty.
// 2. On foot by the auto (F), the entry prompt on the auto; a line plays: the subtitle sits bottom centre, its bottom
//    edge over the character's feet (closes R-073), off the prompt, out of the centre third; when the prompt is at its
//    bottom centre fallback the subtitle sits above it (shot gp_hud_corners_foot).
// Both: 0 groups in the centre third (hud('info').inCentreThird; a prompt on its object may), 0 pops.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const hud = () => D.hud('info');
async function waitHud(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await hud();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.groups).slice(0, 600)})`);
    await S.frames(1);
  }
}
const problems = [];
const out = {};
const corners = (h, want, label) => {
  const g = h.groups;
  for (const [n, at] of Object.entries(want)) {
    if (!g[n]) { problems.push(`${label}: hud('info').groups has no ${n}`); continue; }
    if (g[n].at !== at) problems.push(`${label}: ${n} sits ${g[n].at || 'nowhere'} (want ${at}; ${JSON.stringify(g[n].rect)})`);
    if (g[n].corner !== at && !(n === 'prompts' && g[n].corner === 'bottom_centre')) problems.push(`${label}: ${n} is listed for ${g[n].corner} (want ${at})`);
  }
  if (h.inCentreThird.length) problems.push(`${label}: ${h.inCentreThird.join(', ')} in the centre third`);
};
let h = await hud();
for (const n of ['objective', 'vitals', 'wanted', 'weapon', 'notifications', 'money', 'minimap', 'compass', 'prompts', 'subtitles', 'hints', 'speed']) {
  const g = h.groups[n];
  if (!g || !['off', 'dynamic', 'on'].includes(g.mode) || typeof g.alpha !== 'number' || !Array.isArray(g.rect)) problems.push(`hud('info').groups.${n} lacks corner, rect, alpha or mode: ${JSON.stringify(g)}`);
}
if (h.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${h.mode})`);
await D.hud('demo', { resetPops: true });

// ---- 1. driving
D.input('throttle', 0.35);
await S.waitSim(1.5);
D.input('throttle', 0.15);
await D.hud('demo', { title: 'mission_drv0', goal: 'goal_drv0_leave' });
h = await waitHud((i) => i.groups.banner.alpha >= 0.99, { sim: 1.0, label: 'the goal banner' });
out.banner = h.groups.banner;
corners(h, { banner: 'top_centre' }, 'drive banner');
const bannerUnderCompass = h.groups.banner.rect[1] >= h.groups.compass.rect[1] + h.groups.compass.rect[3];
if (!bannerUnderCompass) problems.push(`the banner is not under the compass slot (${h.groups.banner.rect}, ${h.groups.compass.rect})`);
await waitHud((i) => i.groups.objective.visible && !i.groups.banner.visible, { sim: 5.0, label: 'the tracker top left' });
await D.hud('demo', { money: 120, text: { set: 'givers', id: 'giv_elder_010' }, health: 0.6, healthS: 20 });
await S.waitSim(0.5);
h = await hud();
out.drive = { mode: h.mode, speed: h.elements.speed.text, groups: h.groups, visibleGroups: h.visibleGroups, inCentreThird: h.inCentreThird };
if (h.mode !== 'vehicle' || !(h.elements.speed.value > 3)) problems.push(`not driving at the shot (${h.mode}, ${h.elements.speed.value} km/h)`);
for (const n of ['objective', 'vitals', 'notifications', 'money', 'minimap', 'speed']) {
  if (!h.groups[n].visible || h.groups[n].alpha < 0.99) problems.push(`drive: ${n} is not fully shown (alpha ${h.groups[n].alpha})`);
}
corners(h, { objective: 'top_left', vitals: 'top_left', compass: 'top_centre', wanted: 'top_right', weapon: 'top_right',
  notifications: 'top_right', money: 'top_right', minimap: 'bottom_left', hints: 'bottom_right', speed: 'bottom_right' }, 'drive');
const G = h.groups;
if (!(G.vitals.rect[1] >= G.objective.rect[1] + G.objective.rect[3])) problems.push(`the vitals are not under the tracker (${G.vitals.rect}, ${G.objective.rect})`);
if (!(G.notifications.rect[1] >= G.weapon.rect[1] + G.weapon.rect[3])) problems.push(`the text card is not under the weapon slot (${G.notifications.rect})`);
// P2-1122: the money sits under the weapon slot and the text card under the money (a long text never pushes the money
// out of the top third, R-092)
if (!(G.money.rect[1] >= G.weapon.rect[1] + G.weapon.rect[3])) problems.push(`the money is not under the weapon slot (${G.money.rect}, ${G.weapon.rect})`);
if (!(G.notifications.rect[1] >= G.money.rect[1] + G.money.rect[3])) problems.push(`the text card is not under the money (${G.notifications.rect}, ${G.money.rect})`);
if (!(G.hints.rect[1] + G.hints.rect[3] <= G.speed.rect[1])) problems.push(`the hint slot is not above the speed (${G.hints.rect}, ${G.speed.rect})`);
const bl = Object.entries(G).filter(([n, g]) => g.visible && g.at === 'bottom_left').map(([n]) => n);
if (bl.join() !== 'minimap') problems.push(`bottom left holds ${bl.join(', ')} (want the minimap alone)`);
await S.shot('gp_hud_corners_drive');
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.4, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
await D.hud('demo', { clear: true });

// ---- 2. on foot, the prompt at its bottom centre fallback, a line above it
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
h = await waitHud((i) => i.elements.prompt.visible, { sim: 2, label: 'the prompt on the auto' });
// the camera stays as the player left it: the auto's prompt sits on the auto (an orbit camera keeps a thing 1 to 3 m
// from the player on screen at every yaw and pitch, so the bottom centre fallback is not reachable here; a 12 s look
// sweep was tried in P2-1099). When the prompt is at its fallback the subtitle must sit above it.
await S.waitSim(0.5);
const say = await D.hud('say', { set: 'givers', id: 'giv_elder_020', prio: 'talk' });
if (!say || say.played !== 1) problems.push(`hud('say') gave ${JSON.stringify(say)}`);
await S.waitSim(0.6);
h = await hud();
const subs = await D.hud('subs');
const P = h.groups.prompts;
const T = h.groups.subtitles;
out.foot = { mode: h.mode, bottom: h.bottom, prompt: P, subtitles: T, subs: { rect: subs.rect, avoid: subs.avoid, overlaps: subs.overlaps }, visibleGroups: h.visibleGroups, inCentreThird: h.inCentreThird };
if (h.mode !== 'foot') problems.push(`not on foot (${h.mode})`);
if (!P.visible) problems.push('no entry prompt by the auto');
if (!T.visible) problems.push('no subtitle on foot');
corners(h, { subtitles: 'bottom_centre', minimap: 'bottom_left' }, 'foot');
if (P.on === 'fallback') {
  corners(h, { prompts: 'bottom_centre' }, 'foot');
  if (!(T.rect[1] + T.rect[3] <= P.rect[1] + 0.5)) problems.push(`the subtitle is not above the prompt (${T.rect}, ${P.rect})`);
}
if (subs.overlaps) problems.push('the subtitle overlaps the prompt');
if (!(h.bottom.feetY > 0)) problems.push(`the character's feet are not on screen (${JSON.stringify(h.bottom)})`);
// P2-1117: the caption sits under the feet when it fits there, else over them; never across them
else if (!(T.rect[1] + T.rect[3] <= h.bottom.feetY + 0.5 || T.rect[1] >= h.bottom.feetY - 0.5)) problems.push(`the subtitle covers the feet (feet ${h.bottom.feetY}, subtitle ${T.rect})`);
if (!(T.rect[1] >= h.screen[1] * 2 / 3 - 0.5)) problems.push(`the subtitle reaches into the centre third (${T.rect})`);
await S.shot('gp_hud_corners_foot');
h = await hud();
out.pops = h.motion.pops;
out.maxStep = h.motion.maxStep;
if (h.motion.pops !== 0) problems.push(`${h.motion.pops} pops (largest alpha step ${h.motion.maxStep})`);
S.log('hud_corners', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ pops: out.pops, maxStep: out.maxStep, drive: out.drive.visibleGroups,
  foot: out.foot.visibleGroups, feetY: out.foot.bottom.feetY, subtitle: out.foot.subtitles.rect, prompt: out.foot.prompt.rect });
