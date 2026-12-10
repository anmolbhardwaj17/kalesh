// P2-1067 (GAMEPLAY_TRACK.md GP-4): the grey HUD frame at the M01 auto stand (spawn pin pd01_auto_stand), 1920x1080.
// 1. The demo hook hud('demo') feeds a goal, a timer, a money change and a hit as mission events and the ledger would
//    (display only): the goal shows top centre within 1 s, moves to the tracker after 4 s; the money shows and hides
//    4 s after the change; hud('info') reads every element (visible, text, value, rect).
// 2. A real mission (DRV0 through mission('start'), as a player takes one from its giver): its first goal shows top
//    centre within 1 s (event hud_objective), then the tracker and the timer; the auto drives the GPS route with real
//    inputs and the driving shot gp_hud_play_golden checks the frame: under 9 percent covered, nothing in the centre
//    40 by 50 percent box, margins of 3 percent of the width left and right and 5 percent of the height top and bottom
//    (P2-1099), no text under 15 px. P2-1099: every group fades in and out through the motion module, so a check that
//    a panel went waits out its 160 ms exit.
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const hud = () => D.hud('info');
// waits (polled once a frame, sim seconds) until pred(hud('info')) holds; answers that info
async function waitHud(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await hud();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.elements).slice(0, 400)})`);
    await S.frames(1);
  }
}
const problems = [];
const out = {};
let h = await hud();
out.start = { visible: h.visible, hidden: h.hidden, mode: h.mode, screen: h.screen, words: h.words, speed: h.elements.speed };
if (!h.visible) problems.push(`the HUD is hidden in play (${h.hidden})`);
if (h.mode !== 'vehicle' || !h.elements.speed.visible) problems.push(`no speed in the auto at the stand (${h.mode}, ${JSON.stringify(h.elements.speed)})`);
if (h.elements.banner.visible || h.elements.tracker.visible || h.elements.money.visible) problems.push('a goal or money shows before anything happened');
if (!(h.words > 10)) problems.push(`the UI words did not load (${h.words})`);
const ELEMENTS = ['banner', 'tracker', 'timer', 'money', 'prompt', 'dots', 'health', 'speed', 'minimap'];
for (const k of ELEMENTS) {
  const e = h.elements[k];
  if (!e || typeof e.visible !== 'boolean' || !('text' in e) || !('value' in e)) problems.push(`hud('info') does not read ${k} (visible, text, value): ${JSON.stringify(e)}`);
}

// ---- 1. the demo
const W = h.screen[0];
const HH = h.screen[1];
let t0 = D.clock().t;
await D.hud('demo', { title: 'mission_drv0', goal: 'goal_drv0_leave', timer: 30 });
await waitHud((i) => i.elements.banner.visible, { sim: 1.0, label: 'the demo goal shows top centre within 1 s' });
out.demoBannerS = +(D.clock().t - t0).toFixed(2);
h = await hud();
const b = h.elements.banner;
out.banner = { text: b.text, rect: b.rect };
const bcx = b.rect[0] + b.rect[2] / 2;
if (!(Math.abs(bcx - W / 2) < 4 && b.rect[1] + b.rect[3] < HH * 0.25)) problems.push(`the new goal is not top centre: ${JSON.stringify(b.rect)}`);
if (!/Netaji Subhash Marg/.test(b.text) || /goal_/.test(b.text)) problems.push(`the goal is not in words: ${b.text}`);
if (!h.elements.timer.visible) problems.push('the demo timer does not show');
await S.frames(2);
await S.shot('gp_hud_demo_banner');
await waitHud((i) => i.elements.tracker.visible, { sim: 5.0, label: 'the goal moves to the tracker' });
out.demoTrackerS = +(D.clock().t - t0).toFixed(2);
await S.waitSim(0.3);
h = await hud();
if (!(out.demoTrackerS >= 3.9 && out.demoTrackerS <= 4.6)) problems.push(`the goal moved to the tracker after ${out.demoTrackerS} s (want 4)`);
if (h.elements.banner.visible) problems.push('the banner still shows with the tracker');
const tr = h.elements.tracker.rect;
if (!(tr[0] >= W * 0.03 - 0.5 && tr[1] >= HH * 0.05 - 0.5 && tr[0] < W * 0.25)) problems.push(`the tracker is not top left: ${JSON.stringify(tr)}`);
out.tracker = { text: h.elements.tracker.text, rect: tr, timer: h.elements.timer.text };
// money
t0 = D.clock().t;
const m0 = h.elements.money.value.to;
await D.hud('demo', { money: 250 });
await waitHud((i) => i.elements.money.visible, { sim: 1.0, label: 'the money change shows' });
await S.waitSim(1.0);
h = await hud();
out.money = { text: h.elements.money.text, value: h.elements.money.value, rect: h.elements.money.rect };
if (h.elements.money.value.shown !== m0 + 250) problems.push(`the money did not count up to ${m0 + 250}: ${JSON.stringify(h.elements.money.value)}`);
await D.hud('demo', { health: 0.6, healthS: 2 });
await S.frames(2);
h = await hud();
out.health = h.elements.health;
if (!h.elements.health.visible || !(h.elements.health.value.ratio < 0.7)) problems.push(`a hit does not show the vitals: ${JSON.stringify(h.elements.health)}`);
await S.shot('gp_hud_demo_money');
out.demoAll = Object.fromEntries(ELEMENTS.map((k) => [k, { visible: h.elements[k].visible, text: h.elements[k].text, value: h.elements[k].value }]));
await waitHud((i) => !i.elements.money.visible, { sim: 4.5, label: 'the money hides after 4 s' });
out.moneyHideS = +(D.clock().t - t0).toFixed(2);
if (!(out.moneyHideS >= 3.9 && out.moneyHideS <= 4.6)) problems.push(`the money hid after ${out.moneyHideS} s (want 4)`);
await D.hud('demo', { clear: true, timer: null });
await S.frames(2);

// ---- 2. a real mission's goal, then the driving frame
const seq0 = Math.max(0, ...D.events().map((e) => e.seq || 0));
t0 = D.clock().t;
const r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
await waitHud((i) => i.elements.banner.visible, { sim: 1.0, label: 'the mission goal shows within 1 s' });
out.missionBannerS = +(D.clock().t - t0).toFixed(2);
// the event reaches the harness with the next snapshot the game pushes: wait for it (sim time), do not read it at once
const findHev = () => D.events().find((e) => (e.seq || 0) > seq0 && e.type === 'hud_objective');
await S.until(() => !!findHev(), { sim: 1.0, label: 'the hud_objective event' }).catch(() => null);
const hev = findHev();
out.hudObjective = hev ? hev.data : null;
if (!hev || !/Netaji/.test(hev.data.text)) problems.push(`no hud_objective event with the goal text: ${JSON.stringify(hev)}`);
await S.until(() => st().mission && st().mission.route && st().mission.route.on && st().mission.route.points > 1, { sim: 1.5, label: 'the GPS route' });
const g = await D.gps('info');
const pts = g.route.points;
// drive the first 70 m of the route (real inputs), then shoot at speed
let acc = 0;
const part = [pts[0]];
for (let i = 1; i < pts.length && acc < 70; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); part.push(pts[i]); }
await S.drive(part, { kmh: 30, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 start, 70 m' });
D.input('throttle', 0.35);
// the first DRV0 objective has no timer: the demo adds one and a fare, so the shot holds every driving element
await D.hud('demo', { timer: 45, money: 80 });
await waitHud((i) => i.elements.tracker.visible, { sim: 4.0, label: 'the mission goal in the tracker' });
await S.waitSim(0.3);
h = await hud();
await S.shot('gp_hud_play_golden');
D.input('throttle', 0);
D.input('brake', 1);
const f = h.frame;
out.golden = { mode: h.mode, speed: h.elements.speed.text, timer: h.elements.timer.text, tracker: h.elements.tracker.text, frame: f,
  rects: Object.fromEntries(ELEMENTS.filter((k) => h.elements[k].visible).map((k) => [k, h.elements[k].rect])) };
if (h.screen[0] !== 1920 || h.screen[1] !== 1080) problems.push(`the shot is ${h.screen} (want 1920x1080)`);
if (h.mode !== 'vehicle' || !h.elements.speed.visible || !(h.elements.speed.value > 5)) problems.push(`no speed while driving: ${JSON.stringify(h.elements.speed)}`);
if (!h.elements.tracker.visible || !h.elements.timer.visible || !h.elements.money.visible) problems.push(`the tracker, timer or money is missing while driving (${h.elements.tracker.visible}, ${h.elements.timer.visible}, ${h.elements.money.visible})`);
if (!(f.coverageWithSlot < 0.09)) problems.push(`the HUD covers ${(f.coverageWithSlot * 100).toFixed(1)} percent with the minimap slot (want under 9)`);
if (!f.centreClear) problems.push('a HUD panel is in the centre 40 by 50 percent box');
if (!(f.margins.left >= W * 0.03 - 0.5 && f.margins.right >= W * 0.03 - 0.5 && f.margins.top >= HH * 0.05 - 0.5 && f.margins.bottom >= HH * 0.05 - 0.5)) problems.push(`margins ${JSON.stringify(f.margins)}`);
if (!(f.minTextPx >= 15)) problems.push(`text of ${f.minTextPx} px (want 15 or more)`);
await S.until(() => Math.abs(st().player.speed) < 0.5, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
await D.mission('quit');
await S.frames(3);
h = await waitHud((i) => !i.elements.tracker.visible && !i.elements.banner.visible && !i.elements.timer.visible, { sim: 0.6, label: 'the goal fades out after the quit' }).catch(() => hud());
if (h.elements.tracker.visible || h.elements.banner.visible || h.elements.timer.visible) problems.push('the goal or the timer still shows after the quit');
S.log('hud_frame', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ demoBannerS: out.demoBannerS, demoTrackerS: out.demoTrackerS, moneyHideS: out.moneyHideS,
  missionBannerS: out.missionBannerS, coverage: f.coverage, coverageWithSlot: f.coverageWithSlot, margins: f.margins, minTextPx: f.minTextPx, centreClear: f.centreClear });
