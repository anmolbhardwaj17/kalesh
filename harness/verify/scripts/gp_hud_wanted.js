// P2-1122 (gameplay lane, owner direction 2026-12-10, wanted_ammo_weapon.png): the wanted stars and police knowledge
// chips top right at the M01 auto stand (spawn pin pd01_auto_stand), 1920x1080, by day (time=15, scenario
// gp_hud_wanted) and by night (time=22, gp_hud_wanted_night). No wanted system exists yet (DEFERRED.md "Wanted HUD"):
// the demo hook hud('demo', {wanted}) makes the call the wanted system will make (Hud.set_wanted), display only, no
// position, flag or save write. Checks:
// 1. Levels 0 to 5 with 0 to 4 chips: hud('wanted') reports level filled stars and 5 - level dim, chips only for the
//    known items in the reference order, 0 panels; level 0 hides the group through the motion module.
// 2. Searching: the filled stars blink (lit and dim halves of about 0.5 s each, sampled in sim time); reduced motion
//    (hud('wanted', {reduced}), the setting): they stay lit and pulse (alpha 0.55 to 1).
// 3. All on: 5 stars, 4 chips, the weapon slot, the money and a long phone text: the top right stack overlaps by 0 px
//    and the money stays in the top third (R-092).
// Shots gp_hud_wanted_<tag> (level 4, 4 chips, the reference's look) and gp_hud_wanted_all_<tag> (all on). Night:
// the hour is 22 and the screen is dark by luminance.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const problems = [];
const out = {};
const hour = D.state().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
out.time = { hour, clock: D.state().time.clock, tag };
const ALL = ['witnesses', 'clothes', 'face', 'vehicle'];
const want = (w) => D.hud('demo', { wanted: w });
const wanted = () => D.hud('wanted');

async function waitW(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const w = await wanted();
    if (pred(w)) return w;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(w).slice(0, 500)})`);
    await S.frames(1);
  }
}

// the screen luminance (night must be night)
let luma = null;
try { const px = await D.city('pixels', { rects: [[0, 0, 1920, 1080]] }); const rr = (px.result || px).rects || []; luma = rr[0] && +rr[0].luma.toFixed(3); } catch (e) { luma = null; }
out.time.luma = luma;
if (tag === 'night' && !(Math.abs(hour - 22) < 0.01 && luma !== null && luma < 0.3)) problems.push(`night: hour ${hour}, screen luma ${luma} (want 22 and under 0.3)`);
if (tag === 'day' && !(luma !== null && luma > 0.3)) problems.push(`day: screen luma ${luma} (want over 0.3)`);

// 1. levels 0 to 5, chips 0 to 4
let w = await wanted();
if (w.visible) problems.push('stars before any wanted level');
out.levels = [];
for (let lv = 1; lv <= 5; lv++) {
  const known = ALL.slice(0, lv - 1);
  await want({ level: lv, searching: false, known });
  w = await waitW((x) => x.level === lv && x.alpha > 0.99, { sim: 2, label: `level ${lv}` });
  out.levels.push({ level: lv, filled: w.filled, dim: w.dim, lit: w.lit, chips: w.chips, rect: w.rect });
  if (w.filled !== lv || w.dim !== 5 - lv || w.lit !== lv) problems.push(`level ${lv}: ${w.filled} filled, ${w.dim} dim, ${w.lit} lit`);
  if (JSON.stringify(w.chips) !== JSON.stringify(known)) problems.push(`level ${lv}: chips ${w.chips}, want ${known}`);
  if (w.panels !== 0) problems.push(`level ${lv}: ${w.panels} panels`);
  if (!w.chipRects.every((c) => c.loaded)) problems.push(`level ${lv}: a chip icon is missing`);
  // filled stars on the right
  const order = w.stars.map((s) => (s.filled ? 1 : 0)).join('');
  if (order !== '0'.repeat(5 - lv) + '1'.repeat(lv)) problems.push(`level ${lv}: star order ${order}`);
}
// out of order and unknown ids: only known chips, in the reference order
await want({ level: 2, known: ['vehicle', 'face'] });
w = await waitW((x) => x.level === 2 && x.alpha > 0.99, { sim: 2, label: 'level 2, face and vehicle' });
out.chipOrder = w.chips;
if (JSON.stringify(w.chips) !== JSON.stringify(['face', 'vehicle'])) problems.push(`chips ${w.chips}, want face, vehicle`);
// level 0 hides the group
await want({ level: 0 });
w = await waitW((x) => !x.drawn, { sim: 1.5, label: 'level 0 hides the stars' });
out.level0 = { visible: w.visible, filled: w.filled, alpha: w.alpha };

// 2. searching: the blink, then reduced motion's pulse
await want({ level: 3, searching: true, known: ['witnesses', 'face'] });
await waitW((x) => x.level === 3 && x.alpha > 0.99, { sim: 2, label: 'level 3 searching' });
const samples = [];
const c0 = D.clock().t;
while (D.clock().t - c0 < 2.2) {
  const x = await wanted();
  samples.push({ t: +(D.clock().t - c0).toFixed(3), lit: x.lit, filled: x.filled, s: x.searchS });
  await S.frames(1);
}
// half periods: the sim time between lit changes
const flips = [];
for (let i = 1; i < samples.length; i++) if ((samples[i].lit > 0) !== (samples[i - 1].lit > 0)) flips.push(samples[i].s);
const halves = flips.slice(1).map((s, i) => +(s - flips[i]).toFixed(3));
out.blink = { samples: samples.length, litStates: [...new Set(samples.map((x) => x.lit))], flips: flips.length, halves };
if (!samples.some((x) => x.lit === 3) || !samples.some((x) => x.lit === 0)) problems.push(`searching: lit counts ${out.blink.litStates} (want 3 and 0)`);
if (!samples.every((x) => x.filled === 3)) problems.push('searching: the filled count moved');
if (halves.length < 2 || !halves.every((d) => d >= 0.4 && d <= 0.6)) problems.push(`searching: half periods ${halves} (want about 0.5 s)`);
await D.hud('wanted', { reduced: true });
const pulse = [];
const c1 = D.clock().t;
while (D.clock().t - c1 < 1.4) {
  const x = await wanted();
  pulse.push({ lit: x.lit, a: x.stars[4].alpha });
  await S.frames(1);
}
await D.hud('wanted', { reduced: false });
const al = pulse.map((p) => p.a);
out.reduced = { samples: pulse.length, litMin: Math.min(...pulse.map((p) => p.lit)), alphaMin: Math.min(...al), alphaMax: Math.max(...al) };
if (out.reduced.litMin !== 3) problems.push(`reduced: lit dropped to ${out.reduced.litMin}`);
if (!(out.reduced.alphaMin <= 0.62 && out.reduced.alphaMin >= 0.5 && out.reduced.alphaMax >= 0.95)) problems.push(`reduced: pulse ${out.reduced.alphaMin} to ${out.reduced.alphaMax}`);

// the reference look: level 4 of 5, all 4 chips, not searching
await want({ level: 4, searching: false, known: ALL });
w = await waitW((x) => x.level === 4 && x.alpha > 0.99 && x.chips.length === 4, { sim: 2, label: 'level 4 with 4 chips' });
out.ref = { rect: w.rect, starPx: w.starPx, chipPx: w.chipPx, chipColour: w.chipColour };
await S.frames(2);
await S.shot(`gp_hud_wanted_${tag}`);

// 3. all on: 5 stars, 4 chips, the weapon slot, money and a long phone text
await D.hud('demo', { wanted: { level: 5, searching: false, known: ALL }, money: 12450, text: { set: 'givers', id: 'giv_m02_text_010' }, textS: 20 });
let i;
const c2 = D.clock().t;
for (;;) {
  i = await D.hud('info');
  const g = i.groups;
  if (g.money.alpha > 0.99 && g.notifications.alpha > 0.99 && i.elements.wanted.alpha > 0.99 && i.elements.wanted.level === 5) break;
  if (D.clock().t - c2 > 3) { problems.push(`all on: not all shown after 3 s (${JSON.stringify({ money: g.money.alpha, notif: g.notifications.alpha, wanted: i.elements.wanted.alpha })})`); break; }
  await S.frames(1);
}
await S.frames(2);
i = await D.hud('info');
const R = (a) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });
const rects = { wanted: R(i.elements.wanted.rect), weapon: R(i.slots.weapon), money: R(i.groups.money.rect), card: R(i.groups.notifications.rect) };
let over = 0;
const names = Object.keys(rects);
for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) {
  const p = rects[names[a]], q = rects[names[b]];
  const ox = Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x));
  const oy = Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y));
  over += ox * oy;
}
const card = i.elements.notifications || null;
out.all = { rects, overlapPx: over, moneyBottom: rects.money.y + rects.money.h, cardRows: card && card.rows, chips: i.elements.wanted.chips, filled: i.elements.wanted.filled };
if (over !== 0) problems.push(`all on: the top right stack overlaps by ${over} px (${JSON.stringify(rects)})`);
if (!(rects.money.y + rects.money.h <= 360)) problems.push(`all on: the money ends at ${rects.money.y + rects.money.h} px, below the top third`);
if (!(rects.card.h >= 90)) problems.push(`all on: the phone card is only ${rects.card.h} px tall (want a long text)`);
if (i.elements.wanted.filled !== 5 || i.elements.wanted.chips.length !== 4) problems.push(`all on: ${i.elements.wanted.filled} filled, ${i.elements.wanted.chips.length} chips`);
await S.shot(`gp_hud_wanted_all_${tag}`);

await want({ level: 0 });
await waitW((x) => !x.drawn, { sim: 1.5, label: 'the stars go at the end' });
S.log('hud_wanted', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ time: out.time, levels: out.levels.map((l) => `${l.level}:${l.filled}/${l.dim}/${l.chips.length}`), blink: out.blink.halves, reduced: out.reduced, all: { overlapPx: over, moneyBottom: out.all.moneyBottom, card: rects.card } });
