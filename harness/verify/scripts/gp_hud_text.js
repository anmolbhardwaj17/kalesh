// P2-1124 (owner direction 2026-12-10, caption_and_prompt.png and wanted_ammo_weapon.png): every other HUD text group
// in the look kit at the M01 auto stand (spawn pin pd01_auto_stand) on the golden street, 1920x1080. Real inputs drive
// (throttle), call up the hints (the help key F1) and get out (F); hud('demo') feeds a goal with a timer, a money change
// and a phone text as a mission and the givers would (display only, no ledger, flag or position write).
// 1. Driving: the tracker and the timer top left, the money top right, the speed and the hint stack bottom right with
//    hud('info').look: 0 panels on the tracker, timer, money, speed and hints, every text group in a kit font (money,
//    timer and speed in the numerals), the hint lines in rings (shot gp_hud_text_hints_<tag>); then a phone text (it
//    blocks the hints by design): the card frosted, its header naming the sender once (the line's speaker is
//    "Chacha (message)", R-084). Shot gp_hud_text_drive_<tag>.
// 2. On foot (F): the autosave's Saved note bottom right in the label style with no panel. Shot gp_hud_text_foot_<tag>.
// Night (time=22): the hour is 22 and the screen luma under 0.3 before any shot.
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
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.look).slice(0, 600)})`);
    await S.frames(1);
  }
}
const problems = [];
const out = {};
const hour = st().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
out.time = { hour, clock: st().time.clock, tag };
let luma = null;
try { const px = await D.city('pixels', { rects: [[0, 0, 1920, 1080]] }); const rr = (px.result || px).rects || []; luma = rr[0] && +rr[0].luma.toFixed(3); } catch (e) { luma = null; }
out.time.luma = luma;
if (tag === 'night' && !(Math.abs(hour - 22) < 0.01 && luma !== null && luma < 0.3)) problems.push(`night: hour ${hour}, screen luma ${luma} (want 22 and under 0.3)`);
if (tag === 'day' && !(luma !== null && luma > 0.3)) problems.push(`day: screen luma ${luma} (want over 0.3)`);
let h = await hud();
if (h.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${h.mode})`);
if (!h.look || typeof h.look.greyPanels !== 'number') return S.failed(`hud('info') has no look read (${JSON.stringify(h.look)})`);

// ---- 1. driving
D.input('throttle', 0.35);
await S.waitSim(1.5);
D.input('throttle', 0.15);
await D.hud('demo', { title: 'mission_drv0', goal: 'goal_drv0_leave', timer: 95 });
await waitHud((i) => i.groups.objective.visible && !i.groups.banner.visible, { sim: 6.0, label: 'the tracker top left' });
await D.hud('demo', { money: 120 });
await S.press('hud_help', 1, 0.1);
// 1a. the hint stack (a text card blocks the hints, so the card comes after): tracker, timer, money, speed, hints
h = await waitHud((i) => i.groups.money.alpha >= 0.99 && i.elements.hints.visible && i.elements.hints.value.alpha >= 0.99,
  { sim: 2.0, label: 'money and hints in' });
let L = h.look;
out.hints = { speed: h.elements.speed.text, look: L, lines: h.elements.hints.value.lines, rings: h.elements.hints.value.rings,
  panels: h.elements.hints.value.panels, timer: h.elements.timer.text, money: h.elements.money.text };
if (!(h.elements.speed.value > 3)) problems.push(`not driving at the hints shot (${h.elements.speed.value} km/h)`);
for (const n of ['tracker', 'timer', 'money', 'speed', 'hints']) {
  if (!h.elements[n].visible) problems.push(`drive: ${n} is not shown`);
  if (L.groups[n].panels !== 0) problems.push(`drive: ${n} draws ${L.groups[n].panels} panel(s)`);
}
if (L.greyPanels !== 0) problems.push(`drive: ${L.greyPanels} grey panel(s) on the text groups`);
if (L.offKit.length) problems.push(`drive: not in a kit font: ${L.offKit.join(', ')}`);
for (const n of ['money', 'timer', 'speed']) if (!L.groups[n].fonts.includes('Russo One')) problems.push(`drive: ${n} is not in the numerals (${L.groups[n].fonts})`);
const rings = h.elements.hints.value.rings || [];
if (!(rings.length >= 1 && rings.every((r) => r.ring && r.key))) problems.push(`drive: the hint lines have no rings (${JSON.stringify(rings)})`);
await S.shot(`gp_hud_text_hints_${tag}`);
// 1b. a phone text from Chacha (speaker "Chacha (message)") with a money change: the card frosted, the sender once
await D.hud('demo', { money: 60, text: { set: 'givers', id: 'giv_m02_text_010' }, textS: 20 });
h = await waitHud((i) => i.groups.money.alpha >= 0.99 && i.groups.notifications.alpha >= 0.99, { sim: 2.0, label: 'money and card in' });
L = h.look;
const g = await D.hud('givers');
out.drive = { speed: h.elements.speed.text, look: L, card: { header: g.card.header, rows: g.card.rows, reply: g.card.reply, rect: g.card.rect, day: g.card.day } };
if (!(h.elements.speed.value > 3)) problems.push(`not driving at the card shot (${h.elements.speed.value} km/h)`);
if (L.greyPanels !== 0 || L.offKit.length) problems.push(`card: ${L.greyPanels} panel(s), off kit ${L.offKit.join(', ')}`);
if (!g.card.visible) problems.push('drive: no phone card');
if (!(L.groups.phone && L.groups.phone.frosted)) problems.push(`drive: the phone card is not frosted (${JSON.stringify(L.groups.phone)})`);
const header = String(g.card.header || '');
if (header !== 'Chacha' || /message/i.test(header)) problems.push(`drive: the card header reads "${header}" (want the sender once: Chacha)`);
if (!/^Y Reply/.test(g.card.reply)) problems.push(`drive: the reply reads "${g.card.reply}"`);
await S.shot(`gp_hud_text_drive_${tag}`);
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.4, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);

// ---- 2. on foot: the Saved note of the get out autosave
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
h = await waitHud((i) => i.look.groups.saved !== undefined && i.look.groups.saved.shown, { sim: 2.0, label: 'the Saved note' });
await S.waitSim(0.6);
h = await hud();
if (!h.look.groups.saved.shown) problems.push('foot: the Saved note went before the shot');
out.foot = { mode: h.mode, saved: h.look.groups.saved, offKit: h.look.offKit, greyPanels: h.look.greyPanels };
if (h.look.groups.saved.panels !== 0) problems.push(`foot: the Saved note draws ${h.look.groups.saved.panels} panel(s)`);
if (h.look.groups.saved.offKit.length) problems.push(`foot: the Saved note is not in a kit font (${h.look.groups.saved.fonts})`);
if (h.look.greyPanels !== 0 || h.look.offKit.length) problems.push(`foot: ${h.look.greyPanels} panel(s), off kit ${h.look.offKit.join(', ')}`);
await S.shot(`gp_hud_text_foot_${tag}`);
S.log('hud_text', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ tag, luma, greyPanels: out.hints.look.greyPanels, header: out.drive.card.header,
  rings: out.hints.rings.map((r) => `${r.ring}:${r.key}`), fonts: Object.fromEntries(Object.entries(out.drive.look.groups).map(([n, v]) => [n, v.fonts])) });
