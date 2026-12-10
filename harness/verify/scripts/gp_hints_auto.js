// P2-1100 (HUD_GTA6_REFERENCE.md section 3, layer B): the control hint stack bottom right at the M01 auto stand (spawn
// pin pd01_auto_stand), 1920x1080, real inputs (F, the help key F1, the move and look keys) plus hud('hints') for the
// settings as the settings menu sets them, hud('say') and hud('demo', {text}) for a subtitle line and a text card.
// 1. The game starts in the auto: its vehicle hints teach for 6 s (the start is no entry). The first 3 times the player
//    gets back in, 1 to 3 vehicle lines show and are gone after 6 s; the 4th time none show for 6 s with no input, then
//    the help key shows them (and they go after 6 s), then 10 s with no input shows them again. Shot gp_hints_auto:
//    the stack sits above the speed with 0 px overlap by rect, on one dark backing (shot gp_hints_speed_back).
// 2. Dynamic: a calm 20 s walk after the foot teaching ran out shows 0 lines; On never more than 3; Off none (also not
//    on the help key or idle); On shows none while a subtitle line or a text card is up.
// 3. Prompt visibility 3: the hints, the object prompt and the usable dots at 30 percent opacity; a 10 m shot with the
//    outlined dot on the auto's roof against the sky (gp_hints_dot_sky).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
const st = () => D.state();
const hud = () => D.hud('info');
const hints = async () => (await hud()).elements.hints;
const problems = [];
const out = { entries: [] };
const rectGap = (a, b) => {
  // the overlap area of two [x, y, w, h] rects (0 when apart)
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? +(w * h).toFixed(1) : 0;
};
// samples the line count for `s` sim seconds (every few frames); answers {max, min, last}
async function watch(s, step = 4) {
  const t0 = D.clock().t;
  let max = 0, min = 99, last = null;
  while (D.clock().t - t0 < s) {
    last = await hints();
    const n = last.visible ? last.value.lines : 0;
    max = Math.max(max, n);
    min = Math.min(min, n);
    await S.frames(step);
  }
  return { max, min, last: last && last.value };
}
async function waitMode(m, sim) {
  await S.until(() => st().player.mode === m, { sim, label: `mode ${m}` });
}

// 1. the start in the auto teaches
await S.waitSim(1.0);
let hi = await hints();
let h = await hud();
out.start = { lines: hi.value.lines, reason: hi.value.reason, seen: hi.value.seen, rect: hi.rect, speed: h.elements.speed.rect, backing: hi.value.backing };
if (h.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${h.mode})`);
if (!(hi.visible && hi.value.lines >= 1 && hi.value.lines <= 3)) problems.push(`the start in the auto shows ${hi.value.lines} lines (${hi.value.reason})`);
out.overlapPx = rectGap(hi.rect, h.elements.speed.rect);
if (!h.elements.speed.visible) problems.push('the speed does not show in the auto');
if (out.overlapPx !== 0) problems.push(`the stack overlaps the speed by ${out.overlapPx} px2 (${hi.rect}, ${h.elements.speed.rect})`);
if (!(hi.rect[1] + hi.rect[3] <= h.elements.speed.rect[1])) problems.push(`the stack is not above the speed (${hi.rect}, ${h.elements.speed.rect})`);
const bk = hi.value.backing;
if (!(bk[2] > 0 && bk[1] <= hi.rect[1] + 0.5 && bk[1] + bk[3] >= h.elements.speed.rect[1] + h.elements.speed.rect[3] - 0.5)) problems.push(`the backing does not hold both (${bk})`);
if (h.groups.hints.at !== 'bottom_right') problems.push(`the hint group sits ${h.groups.hints.at}`);
await S.shot('gp_hints_auto');
let w = await watch(6.0);
if (w.min !== 0 || w.last.lines !== 0) problems.push(`the start's hints did not go after 6 s (${JSON.stringify(w.last)})`);

// get out and back in 4 times
for (let n = 1; n <= 4; n++) {
  await S.press('enter_exit', 1, 0.1);
  await waitMode('foot', 6);
  await S.waitSim(1.0);
  await S.press('enter_exit', 1, 0.1);
  await waitMode('vehicle', 8);
  await S.waitSim(0.3);
  const first = await hints();
  const a = await watch(5.0);
  const b = await watch(1.5);
  const e = { n, seen: first.value.seen.vehicle, reason: first.value.reason, first: first.value.lines, max5: a.max, min5: a.min, after: b.last.lines };
  out.entries.push(e);
  if (n <= 3) {
    if (!(first.value.lines >= 1 && first.value.lines <= 3 && a.min >= 1)) problems.push(`get-in ${n}: ${first.value.lines} lines at once, at least ${a.min} over 5 s (want 1 to 3 all the time)`);
    if (b.last.lines !== 0) problems.push(`get-in ${n}: the hints did not go after 6 s (${b.last.lines})`);
  } else if (a.max !== 0 || b.max !== 0) problems.push(`get-in 4: ${Math.max(a.max, b.max)} lines with no input (want none)`);
}
// the 4th time: the help key shows them, idle 10 s shows them
await S.press('hud_help', 1, 0.1);
await S.frames(3);
hi = await hints();
out.help = { lines: hi.value.lines, reason: hi.value.reason };
if (!(hi.value.lines >= 1 && hi.value.reason === 'help')) problems.push(`the help key shows ${hi.value.lines} lines (${hi.value.reason})`);
w = await watch(6.5);
if (w.last.lines !== 0) problems.push(`the help hints did not go after 6 s (${w.last.lines})`);
w = await watch(3.3);
out.idle = { before: w.max };
if (w.max !== 0) problems.push(`hints showed ${w.max} lines before 10 s of no input`);
w = await watch(0.8);
out.idle.after = w.last.lines;
out.idle.reason = w.last.reason;
if (!(w.last.lines >= 1 && w.last.reason === 'idle')) problems.push(`10 s with no input shows ${w.last.lines} lines (${w.last.reason})`);
// a short drive on to the tree shade, stop, the help key: the stack and the speed on their backing over road in shadow
D.input('throttle', 0.4);
await S.waitSim(5.0);
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.4, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
await S.press('hud_help', 1, 0.1);
await S.waitSim(0.4);
hi = await hints();
h = await hud();
out.shade = { lines: hi.value.lines, overlapPx: rectGap(hi.rect, h.elements.speed.rect), backing: hi.value.backing, pos: st().player.pos };
if (out.shade.overlapPx !== 0) problems.push(`after the drive the stack overlaps the speed (${out.shade.overlapPx} px2)`);
await S.shot('gp_hints_speed_back');
await S.press('hud_help', 1, 0.1);
await S.waitSim(0.4);

// 2. on foot: the 5th time out teaches nothing; a calm 20 s walk shows 0 lines
const car = st().player;
await S.press('enter_exit', 1, 0.1);
await waitMode('foot', 6);
await S.waitSim(0.8);
const me = st().player.pos;
const hd = car.heading;
const back = [-Math.sin(hd), 0, Math.cos(hd)];
const at = (m) => [me[0] + back[0] * m, me[1], me[2] + back[2] * m];
await D.hud('hints', { resetPeak: true });
const t0 = D.clock().t;
while (D.clock().t - t0 < 20) {
  await S.walk([at(0), at(8)], { gait: 'walk', label: 'calm walk out', maxOffM: 3 });
  await S.walk([at(8), at(0)], { gait: 'walk', label: 'calm walk back', maxOffM: 3 });
}
hi = await hints();
out.calmWalk = { simS: +(D.clock().t - t0).toFixed(2), peak: hi.value.peak, seenFoot: hi.value.seen.foot, setting: hi.value.setting };
if (hi.value.peak !== 0) problems.push(`Dynamic: ${hi.value.peak} lines in a calm 20 s walk after the teaching (want 0)`);
// On: never more than 3; none while a subtitle line or a text card is up
await D.hud('hints', { bottomRight: 'on', resetPeak: true });
w = await watch(2.0);
hi = await hints();
out.on = { max: w.max, min: w.min, peak: hi.value.peak };
if (!(w.min >= 1 && hi.value.peak <= 3)) problems.push(`On: ${w.min} to ${hi.value.peak} lines (want 1 to 3 all the time)`);
const say = await D.hud('say', { set: 'givers', id: 'giv_elder_020', prio: 'talk' });
await S.frames(4);
let sub = await D.hud('subs');
await S.waitSim(0.3); // the stack's 160 ms exit fade
w = await watch(1.0, 2);
out.subtitle = { up: sub.visible, max: w.max, blocked: w.last.blocked };
if (!sub.visible) problems.push('the subtitle line did not show');
else if (w.max !== 0) problems.push(`On: ${w.max} lines while a subtitle line is up`);
for (let i = 0; i < 600; i++) { sub = await D.hud('subs'); if (!sub.visible) break; await S.frames(5); }
await D.hud('demo', { text: { set: 'givers', id: 'giv_elder_010' }, textS: 3 });
await S.frames(4);
h = await hud();
await S.waitSim(0.3); // the stack's 160 ms exit fade
w = await watch(1.0, 2);
out.card = { up: h.groups.notifications.visible, max: w.max, blocked: w.last.blocked };
if (!h.groups.notifications.visible) problems.push('the text card did not show');
else if (w.max !== 0) problems.push(`On: ${w.max} lines while a text card is up`);
await S.waitSim(3.5);
// Off: none, not on the help key, not idle
await D.hud('hints', { bottomRight: 'off' });
await S.waitSim(0.3); // the stack's 160 ms exit fade
await D.hud('hints', { resetPeak: true });
await S.press('hud_help', 1, 0.1);
await S.waitSim(11.0);
hi = await hints();
out.off = { peak: hi.value.peak };
if (hi.value.peak !== 0) problems.push(`Off: ${hi.value.peak} lines`);

// 3. prompt visibility 3: walk back to the auto, the prompt and the hints at 30 percent
await D.hud('hints', { bottomRight: 'on', visibility: 3 });
const here = st().player.pos;
await S.walk([here, at(0)], { gait: 'walk', label: 'back to the auto', maxOffM: 3 });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
async function face(target, pitch) {
  // the look stick's pitch sign is learned on the way: when the pitch error grows over 8 frames, it flips
  const c0 = D.clock().t;
  let sign = -1, lastP = null, n = 0;
  for (;;) {
    const s0 = st();
    const cd = s0.camera ? s0.camera.dir : [0, 0, -1];
    const err = wrap(Math.atan2(target[0] - s0.player.pos[0], -(target[2] - s0.player.pos[2])) - Math.atan2(cd[0], -cd[2]));
    const perr = pitch == null ? 0 : pitch - cd[1];
    if (Math.abs(err) < 0.08 && Math.abs(perr) < 0.05) break;
    if (D.clock().t - c0 > 8) { problems.push(`the camera did not turn (${err.toFixed(2)} rad, pitch ${perr.toFixed(2)})`); break; }
    if (pitch != null && ++n % 8 === 0) {
      if (lastP != null && Math.abs(perr) > Math.abs(lastP) + 0.01) sign = -sign;
      lastP = perr;
    }
    D.input('look_x', Math.max(-1, Math.min(1, err * 1.5)));
    if (pitch != null) D.input('look_y', Math.max(-1, Math.min(1, sign * perr * 2.0)));
    await S.frames(1);
  }
  D.input('look_x', 0);
  D.input('look_y', 0);
}
await face(car.pos, null);
await S.waitSim(0.6);
h = await hud();
out.vis3 = { hints: h.elements.hints.value.alpha, prompt: h.elements.prompt.value.opacity, promptShown: h.elements.prompt.visible,
  dots: h.elements.dots.opacity, scale: h.elements.prompt.value.opacityScale };
const near = (v) => Math.abs(v - 0.3) < 0.011;
if (!near(out.vis3.hints)) problems.push(`visibility 3: the hints at ${out.vis3.hints}`);
if (!out.vis3.promptShown || !near(out.vis3.prompt)) problems.push(`visibility 3: the prompt at ${out.vis3.prompt} (shown ${out.vis3.promptShown})`);
if (!near(out.vis3.dots)) problems.push(`visibility 3: the dots at ${out.vis3.dots}`);
// the dot against the sky at 10: walk 4.5 m off, face the auto, look a little up so its roof is on the sky
await D.hud('hints', { visibility: 10, bottomRight: 'dynamic' });
await S.walk([st().player.pos, at(4.5)], { gait: 'walk', label: 'walk 4.5 m off the auto', maxOffM: 3 });
await face(car.pos, 0.12);
await S.waitSim(0.5);
h = await hud();
out.dot = { n: h.elements.dots.value, items: h.elements.dots.items, outline: h.elements.dots.outline, cam: st().camera && st().camera.dir };
if (!(h.elements.dots.value >= 1)) problems.push(`no usable dot on screen (${JSON.stringify(h.elements.dots.items)})`);
await S.shot('gp_hints_dot_sky');
out.simS = +D.clock().t.toFixed(1);
S.log('hints_auto', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ start: out.start.lines, entries: out.entries, help: out.help, idle: out.idle,
  calmPeak: out.calmWalk.peak, on: out.on, subtitle: out.subtitle.max, card: out.card.max, off: out.off.peak, vis3: out.vis3, overlapPx: out.overlapPx });
