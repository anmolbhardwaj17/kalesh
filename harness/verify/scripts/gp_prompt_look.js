// P2-1118 (gameplay lane, owner direction 2026-12-10, caption_and_prompt.png "OPEN FOR LUCIA"): the world button
// prompt like GTA VI at the M01 auto stand (spawn pin pd01_auto_stand, givers on), 1920x1080, real inputs only. Run by
// gp_prompt_look (time=15) and gp_prompt_look_night (time=22); shots carry the day or night tag.
// 1. F gets out: by the auto's door the prompt sits beside the door (its anchor, the nearest edge, within 120 px of the
//    door's point on screen, 0 px over the player), a key ring with F and the words GET IN AUTO in capitals, 0 panels
//    (shot gp_prompt_auto_<tag>).
// 2. The player walks into the stand elder's ring (Chacha): the prompt sits beside his chest (anchor within 120 px of
//    the chest point), 0 px over his head box, TALK TO CHACHA (shot gp_prompt_elder_<tag>).
//    hud('demo', {promptVerbs}) (display only) asks three verb rows: two draw, the second under the first (shot
//    gp_prompt_two_<tag>).
// 3. E: while he talks no usable dot is over him and no prompt shows (closes R-085; shot gp_prompt_talking_<tag>).
// Every HUD read of the run counts the prompt's verb rows: never more than 2 (logged).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const problems = [];
const out = { reads: 0, maxVerbs: 0, maxRows: 0 };
const hour = st().time.hour;
const night = hour >= 19 || hour < 5;
const tag = night ? 'night' : 'day';
out.time = { hour, clock: st().time.clock, tag };
if (!(Math.abs(hour - 15) < 0.6 || Math.abs(hour - 22) < 0.6)) problems.push(`the hour is ${hour} (want 15 or 22)`);
// every read counts the verbs on the prompt (the picker's and the drawn rows)
async function hud() {
  const i = await D.hud('info');
  out.reads++;
  const p = i.elements.prompt;
  if (p.visible) {
    out.maxVerbs = Math.max(out.maxVerbs, (p.value.verbs || []).length);
    out.maxRows = Math.max(out.maxRows, (p.value.rows || []).length);
  }
  return i;
}
async function waitHud(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await hud();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.elements.prompt).slice(0, 500)})`);
    await S.frames(1);
  }
}
async function giv(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const g = await D.hud('givers');
    if (pred(g)) return g;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(g).slice(0, 600)})`);
    await S.frames(1);
  }
}
// the prompt's look on its object: the ring beside the target, capitals, no panel
function look(p, label, want) {
  const v = p.value;
  const r = { text: p.text, rect: p.rect, at: v.at, side: v.side, target: v.targetPx, ringPx: v.ringPx, anchorPx: v.anchorPx, head: v.head,
    overHeadPx: v.overHeadPx, player: v.player, overPlayerPx: v.overPlayerPx, panels: v.panels, rows: v.rows };
  if (v.at !== 'object') problems.push(`${label}: the prompt is at ${v.at} (want on its object)`);
  if (!(v.anchorPx <= 120)) problems.push(`${label}: the prompt's anchor is ${v.anchorPx} px from the target (want 120 or less)`);
  if (v.overPlayerPx > 0) problems.push(`${label}: the prompt covers ${v.overPlayerPx} px squared of the player (want 0)`);
  if (v.panels !== 0) problems.push(`${label}: ${v.panels} panel behind the prompt (want 0)`);
  const row = (v.rows || [])[0];
  if (!row) { problems.push(`${label}: no prompt row drawn`); return r; }
  if (!(row.drawn && /^(key_ring|pad_)/.test(row.ring))) problems.push(`${label}: no ring glyph (${JSON.stringify(row)})`);
  if (!row.upper || row.words !== want.words) problems.push(`${label}: the words read ${row.words} upper ${row.upper} (want ${want.words})`);
  if (row.key !== want.key) problems.push(`${label}: the ring shows "${row.key}" (want ${want.key})`);
  if (!(row.px >= 15)) problems.push(`${label}: the words are ${row.px} px`);
  return r;
}
// ---- the elder stands
let g = await giv((x) => x.givers.length > 0 && x.givers[0].grounded, { sim: 25, label: 'the elder stands on the ground' });
const elder = g.givers.find((x) => x.mission === 'M01');
if (!elder) return S.failed(`no M01 giver (${JSON.stringify(g.givers)})`);
out.auto = { pos: st().player.pos };
// ---- 1. F out: the prompt by the auto's door
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
let h = await waitHud((i) => i.elements.prompt.visible && i.elements.prompt.value.at === 'object' && i.elements.prompt.value.opacity > 0.99,
  { sim: 3, label: 'the prompt on the auto' });
out.door = look(h.elements.prompt, 'auto door', { words: 'GET IN AUTO', key: 'F' });
out.door.distM = h.elements.prompt.value.distM;
await S.shot(`gp_prompt_auto_${tag}`);
// ---- 2. into the elder's ring (the path of gp_giver_talk.js: round the auto's back, through the kerb barrier gap)
const me = st().player.pos;
const a = out.auto.pos;
const gap = [1334.0, me[1], -4185.7];
const stop = [1335.0, me[1], -4185.1];
const sx = gap[0] - me[0];
const sz = gap[2] - me[2];
const sl2 = sx * sx + sz * sz || 1;
const u = Math.max(0, Math.min(1, ((a[0] - me[0]) * sx + (a[2] - me[2]) * sz) / sl2));
const cx = me[0] + sx * u;
const cz = me[2] + sz * u;
let nx = cx - a[0];
let nz = cz - a[2];
let nl = Math.hypot(nx, nz);
if (nl < 0.3) { nx = -sz; nz = sx; nl = Math.hypot(nx, nz) || 1; }
const path = [me];
if (Math.hypot(cx - a[0], cz - a[2]) < 2.4) path.push([a[0] + (nx / nl) * 3.0, me[1], a[2] + (nz / nl) * 3.0]);
path.push(gap, stop);
await S.walk(path, { gait: 'walk', label: 'walk to the elder', maxOffM: 2.5 });
await S.waitSim(0.5);
g = await giv((x) => x.inRing === 'M01', { sim: 3, label: 'the player is in the elder\'s ring' });
// turn the view to the elder (look keys, as a player looks round), so he stands beside the player on screen
await S.press('look_right', 1, 0.5);
await S.waitSim(0.3);
h = await waitHud((i) => i.elements.prompt.visible && i.elements.prompt.value.id === `Giver_M01` && i.elements.prompt.value.at === 'object'
  && i.elements.prompt.value.opacity > 0.99, { sim: 3, label: 'the prompt on the elder' });
out.elder = look(h.elements.prompt, 'elder', { words: 'TALK TO CHACHA', key: 'E' });
out.elder.distM = h.elements.prompt.value.distM;
if (!Array.isArray(h.elements.prompt.value.head)) problems.push('elder: no head box read');
else if (h.elements.prompt.value.overHeadPx !== 0) problems.push(`elder: the prompt is ${h.elements.prompt.value.overHeadPx} px squared over his head box (want 0)`);
await S.shot(`gp_prompt_elder_${tag}`);
// the two verb stack (hud('demo', {promptVerbs}), display only): three rows asked, two drawn, the second under the first
await D.hud('demo', { promptVerbs: [{ action: 'interact', verb: 'verb_talk' }, { action: 'enter_exit', verb: 'verb_use' }, { action: 'interact', verb: 'verb_get_in' }] });
h = await waitHud((i) => i.elements.prompt.visible && (i.elements.prompt.value.rows || []).length === 2, { sim: 2, label: 'the two verb prompt' });
await S.frames(2);
h = await hud();
const two = h.elements.prompt.value.rows || [];
out.two = { rows: two.map((r) => ({ words: r.words, key: r.key, ringRect: r.ringRect })), overHeadPx: h.elements.prompt.value.overHeadPx };
if (!(two.length === 2 && two[1].ringRect[1] > two[0].ringRect[1] + two[0].ringRect[3] - 1)) problems.push(`the two verb prompt does not stack (${JSON.stringify(out.two)})`);
await S.shot(`gp_prompt_two_${tag}`);
await D.hud('demo', { promptVerbs: [] });
await waitHud((i) => (i.elements.prompt.value.rows || []).length === 1, { sim: 2, label: 'back to one verb' });
// ---- 3. E: while he talks, no dot over him and no prompt
await S.press('interact', 1, 0.1);
await giv((x) => x.model.talk && x.model.talk.mission === 'M01', { sim: 1, label: 'E begins the talk' });
const talk = { reads: 0, dotOnElder: 0, promptOnElder: 0, dotsDrawn: [] };
const c0 = D.clock().t;
let shot = false;
while (D.clock().t - c0 < 6.0) {
  const i = await hud();
  const gv = await D.hud('givers');
  if (!(gv.model.talk && gv.model.talk.mission === 'M01')) break;
  talk.reads++;
  if (i.elements.dots.items.some((x) => x.id === 'Giver_M01')) talk.dotOnElder++;
  if (i.elements.prompt.visible && i.elements.prompt.value.id === 'Giver_M01') talk.promptOnElder++;
  talk.dotsDrawn.push(i.elements.dots.value);
  if (!shot && D.clock().t - c0 > 3.0) { await S.shot(`gp_prompt_talking_${tag}`); shot = true; }
  await S.frames(3);
}
talk.dotsDrawn = [...new Set(talk.dotsDrawn)];
out.talk = talk;
if (talk.reads < 20) problems.push(`only ${talk.reads} reads while he talks`);
if (talk.dotOnElder) problems.push(`a usable dot over the elder in ${talk.dotOnElder} of ${talk.reads} reads while he talks`);
if (talk.promptOnElder) problems.push(`the prompt on the elder in ${talk.promptOnElder} reads while he talks`);
if (!shot) problems.push('the talk ended before the talking shot');
if (out.maxVerbs > 2 || out.maxRows > 2) problems.push(`a prompt showed ${out.maxVerbs} verbs and ${out.maxRows} rows (want 2 or less)`);
S.log('prompt_look', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ tag, hour, door: { anchorPx: out.door.anchorPx, ringPx: out.door.ringPx, words: out.door.rows[0].words },
  elder: { anchorPx: out.elder.anchorPx, ringPx: out.elder.ringPx, overHeadPx: out.elder.overHeadPx, words: out.elder.rows[0].words }, talkReads: talk.reads,
  dotOnElder: talk.dotOnElder, maxVerbs: out.maxVerbs, reads: out.reads });
