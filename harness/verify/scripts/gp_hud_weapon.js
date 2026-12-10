// P2-1123 (gameplay lane, owner direction 2026-12-10, wanted_ammo_weapon.png): the ammo and weapon card top right at
// the M01 auto stand (spawn pin pd01_auto_stand), 1920x1080, by day (time=15, scenario gp_hud_weapon) and by night
// (time=22, gp_hud_weapon_night). No combat system exists yet: the demo hook hud('demo', {weapon}) makes the call the
// combat system will make (Hud.set_weapon({id, clip, reserve})), display only, no position, flag or save write.
// Checks:
// 1. The pistol at 12 and 48: hud('weapon') shows 12 in white, 48 in light grey and the pistol's side view, 0 panels.
// 2. Three fires (12 to 9, the reserve 48): each eases down and reads fire; then the lathi: its side view, no numbers.
// 3. The calm rule: 8 s with no fire or switch and the card is gone; one more fire brings it back within 2 frames.
// 4. With stars, chips and the card all on: the block's right edges within 2 px, 0 px overlap (also test_hud_weapon.gd).
// Shots gp_hud_weapon_<tag> (level 4, 4 chips, the pistol at 9 and 48: the reference's look) and
// gp_hud_weapon_lathi_<tag>. Night: the hour is 22 and the screen is dark by luminance.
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
const arm = (w) => D.hud('demo', { weapon: w });
const card = () => D.hud('weapon');

async function waitC(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const w = await card();
    if (pred(w)) return w;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(w).slice(0, 600)})`);
    await S.frames(1);
  }
}

// the screen luminance (night must be night)
let luma = null;
try { const px = await D.city('pixels', { rects: [[0, 0, 1920, 1080]] }); const rr = (px.result || px).rects || []; luma = rr[0] && +rr[0].luma.toFixed(3); } catch (e) { luma = null; }
out.time.luma = luma;
if (tag === 'night' && !(Math.abs(hour - 22) < 0.01 && luma !== null && luma < 0.3)) problems.push(`night: hour ${hour}, screen luma ${luma} (want 22 and under 0.3)`);
if (tag === 'day' && !(luma !== null && luma > 0.3)) problems.push(`day: screen luma ${luma} (want over 0.3)`);

// 1. the pistol at 12 and 48
let w = await card();
if (w.visible) problems.push('a weapon card before any weapon');
await arm({ id: 'pistol', clip: 12, reserve: 48 });
w = await waitC((x) => x.alpha > 0.99 && !x.easing, { sim: 2, label: 'the pistol card shows' });
out.pistol = { clip: w.clipText, reserve: w.reserveText, icon: w.icon, last: w.last, wakeFrames: w.wakeFrames, rects: w.rects, panels: w.panels };
if (w.clipText !== '12' || w.reserveText !== '48' || w.icon !== 'weapon_pistol' || !w.iconLoaded || w.panels !== 0) problems.push(`pistol: ${w.clipText} and ${w.reserveText}, ${w.icon} (want 12, 48, weapon_pistol)`);

// 2. three fires, 12 to 9; the numbers ease and read fire
const fires = [];
for (let clip = 11; clip >= 9; clip--) {
  await arm({ id: 'pistol', clip, reserve: 48 });
  const seen = new Set();
  const c0 = D.clock().t;
  for (;;) {
    const x = await card();
    seen.add(x.clipText);
    if (!x.easing && x.clipText === String(clip)) { fires.push({ clip: x.clipText, reserve: x.reserveText, last: x.last, seen: [...seen] }); break; }
    if (D.clock().t - c0 > 1) { problems.push(`fire to ${clip}: reads ${x.clipText} after 1 s`); break; }
    await S.frames(1);
  }
  await S.waitSim(0.25);
}
out.fires = fires;
if (fires.length !== 3 || !fires.every((f) => f.last === 'fire' && f.reserve === '48')) problems.push(`fires: ${JSON.stringify(fires)}`);

// the reference look: level 4, all 4 chips, the pistol at 9 and 48
await D.hud('demo', { wanted: { level: 4, searching: false, known: ALL } });
let info;
const cs = D.clock().t;
for (;;) {
  info = await D.hud('info');
  if (info.elements.wanted.alpha > 0.99 && info.elements.weapon.alpha > 0.99) break;
  if (D.clock().t - cs > 3) { problems.push(`stars and card: not both shown after 3 s (${info.elements.wanted.alpha}, ${info.elements.weapon.alpha})`); break; }
  await S.frames(1);
}
await S.frames(2);
info = await D.hud('info');
const R = (a) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });
const wd = info.elements.wanted;
w = info.elements.weapon;
const right = 1920 - 1920 * 0.03;
const edges = { stars: R(wd.stars[4].rect), chips: R(wd.chipRects[3].rect), reserve: R(w.rects.reserve), weapon: R(w.rects.icon) };
const edgeOff = Math.max(...Object.values(edges).map((r) => Math.abs(r.x + r.w - right)));
const boxes = { wanted: R(wd.rect), clip: R(w.rects.clip), reserve: R(w.rects.reserve), weapon: R(w.rects.icon) };
let over = 0;
const names = Object.keys(boxes);
for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) {
  const p = boxes[names[a]], q = boxes[names[b]];
  over += Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)) * Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y));
}
out.block = { rightEdgeOffPx: +edgeOff.toFixed(2), overlapPx: over, boxes };
if (edgeOff > 2) problems.push(`block: a right edge ${edgeOff.toFixed(1)} px off ${right} (${JSON.stringify(edges)})`);
if (over !== 0) problems.push(`block: overlap ${over} px (${JSON.stringify(boxes)})`);
await S.shot(`gp_hud_weapon_${tag}`);

// the lathi: the side view, no numbers
await arm({ id: 'lathi' });
w = await waitC((x) => x.shownId === 'lathi' && x.alpha > 0.99, { sim: 2, label: 'the lathi card shows' });
out.lathi = { numbers: w.numbers, clip: w.clipText, icon: w.icon, last: w.last, rects: w.rects };
if (w.numbers || w.clipText !== '' || w.icon !== 'weapon_lathi' || w.rects.clip) problems.push(`lathi: numbers ${w.numbers} (${w.clipText}), ${w.icon}`);
await S.frames(4);
await S.shot(`gp_hud_weapon_lathi_${tag}`);

// 3. the calm rule: back to the pistol, then 8 s with no change and the card is gone
await D.hud('demo', { wanted: { level: 0 } });
await arm({ id: 'pistol', clip: 9, reserve: 48 });
await waitC((x) => x.shownId === 'pistol' && x.alpha > 0.99, { sim: 2, label: 'the pistol again' });
const calm0 = D.clock().t;
let early = null;
for (;;) {
  const x = await card();
  const s = D.clock().t - calm0;
  if (s < 7.8 && x.alpha < 0.99 && early === null) early = { s: +s.toFixed(2), alpha: x.alpha };
  if (!x.drawn) { out.calm = { goneAfterS: +s.toFixed(2), phase: x.phase }; break; }
  if (s > 10) { problems.push(`calm: still drawn after ${s.toFixed(1)} s (alpha ${x.alpha})`); break; }
  await S.waitSim(0.1);
}
if (early) problems.push(`calm: faded early at ${early.s} s (alpha ${early.alpha})`);
if (out.calm && !(out.calm.goneAfterS >= 8 && out.calm.goneAfterS <= 9)) problems.push(`calm: gone after ${out.calm.goneAfterS} s (want 8 to 9)`);
// one more fire wakes it: the first drawn frame within 2 frames of the call
await arm({ id: 'pistol', clip: 8, reserve: 48 });
w = await waitC((x) => x.wakeFrames >= 0, { sim: 1, label: 'the card wakes' });
out.wake = { wakeFrames: w.wakeFrames, last: w.last, alpha: w.alpha };
if (!(w.wakeFrames >= 0 && w.wakeFrames <= 2) || w.last !== 'fire') problems.push(`wake: ${w.wakeFrames} frames (want 2 or fewer) after a ${w.last}`);
w = await waitC((x) => x.alpha > 0.99 && x.clipText === '8', { sim: 1, label: 'the card back at 8' });

// unarmed at the end: the card goes
await arm({ id: '' });
await waitC((x) => !x.drawn, { sim: 1.5, label: 'the card goes when unarmed' });
info = await D.hud('info');
S.log('hud_weapon', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ time: out.time, pistol: `${out.pistol.clip}/${out.pistol.reserve}`, fires: fires.map((f) => f.seen.join('>')), lathi: out.lathi.icon, block: { rightEdgeOffPx: out.block.rightEdgeOffPx, overlapPx: over }, calm: out.calm, wake: out.wake });
