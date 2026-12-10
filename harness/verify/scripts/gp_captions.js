// P2-1117 (gameplay lane, owner direction 2026-12-10; HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10",
// caption_and_prompt.png): captions like GTA VI, Hinglish only, at the M01 auto stand (spawn pin pd01_auto_stand),
// 1920x1080. Run by gp_captions (time=15) and gp_captions_night (time=22); the shots carry the run's day or night tag.
// 1. In the auto the test mission DRV0 starts (mission('start'), the giver stand-in): its start card and its first line
//    show together and the caption keeps off the card by rect (startOverlapPx 0).
// 2. M01 starts the same way and its first objective's line m01_010 plays by its real cue (objective:pickup): the
//    caption shows 0 panels, 1 text row of 22 to 24 px, no speaker, no English row, 0 Devanagari, the line's Hinglish
//    text, bottom centre (shot gp_captions_day or gp_captions_night once the start card has gone).
// 3. F gets out (a real key); a line on foot sits under the character's feet: 0 px over the body and the shins
//    (shot gp_captions_foot or gp_captions_foot_night).
// 4. A line without a Hinglish caption (a missing id) shows its romanized key and is flagged (fallback).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const subs = () => D.hud('subs');
const problems = [];
const out = {};
const hour = st().time.hour;
const night = hour >= 19 || hour < 5;
const tag = night ? 'night' : 'day';
out.time = { hour, clock: st().time.clock, tag };
if (!(Math.abs(hour - 15) < 0.6 || Math.abs(hour - 22) < 0.6)) problems.push(`the hour is ${hour} (want 15 or 22)`);
async function waitSubs(pred, { sim, label, frames = 0 }) {
  const c0 = D.clock().t;
  for (let f = 0; ; f++) {
    const i = await subs();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim && f > frames) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i).slice(0, 500)})`);
    await S.frames(1);
  }
}
const look = (i, what) => {
  const r = { id: i.id, text: i.text, fallback: i.fallback, panels: i.panels, rows: i.rows.map((x) => ({ row: x.row, px: x.px, text: x.text, rect: x.rect })),
    lineRows: i.lineRows, font: i.font, rect: i.rect, speaker: i.speaker, devanagari: i.devanagari, placed: i.placed };
  if (i.panels !== 0) problems.push(`${what}: ${i.panels} panels behind the caption (want 0)`);
  if (i.rows.length !== 1 || i.rows[0].row !== 'line') problems.push(`${what}: rows ${JSON.stringify(i.rows.map((x) => x.row))} (want the one line row)`);
  if (i.lineRows !== 1) problems.push(`${what}: ${i.lineRows} text rows (want 1)`);
  for (const x of i.rows) if (!(x.px >= 22 && x.px <= 24)) problems.push(`${what}: ${x.row} at ${x.px} px (want 22 to 24 at 1080p)`);
  if (i.speaker !== '') problems.push(`${what}: a speaker name shows (${i.speaker})`);
  if (i.devanagari !== 0) problems.push(`${what}: ${i.devanagari} Devanagari characters`);
  if (!/^Figtree/.test(i.font)) problems.push(`${what}: the font is ${i.font} (want the kit's caption face, Figtree)`);
  if (i.screen[0] !== 1920 || i.screen[1] !== 1080) problems.push(`${what}: the screen is ${i.screen} (want 1920x1080)`);
  const cx = i.rect[0] + i.rect[2] / 2;
  if (Math.abs(cx - 960) > 4 || !(i.rect[1] > 1080 * 2 / 3 - 0.5)) problems.push(`${what}: not bottom centre (${i.rect})`);
  if (!(i.rect[2] <= i.maxWidth + 0.5)) problems.push(`${what}: ${i.rect[2]} px wide (want 60 percent of the width or less)`);
  return r;
};

// ---- 1. DRV0's start card and its first line together: 0 px overlap by rect
let r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
let i = await waitSubs((x) => x.visible && /^drv0_/.test(x.id), { sim: 1.0, label: 'the first DRV0 line shows' });
let both = null;
let maxStart = 0;
for (let f = 0; f < 240; f++) {
  i = await subs();
  const c = st().mission && st().mission.card;
  if (i.visible && c && c.kind === 'start' && c.visible && i.startCard[2] > 0) {
    maxStart = Math.max(maxStart, i.startOverlapPx);
    if (!both) both = { card: i.startCard, caption: i.rect, overlapPx: i.startOverlapPx, id: i.id };
  } else if (both) break;
  await S.frames(1);
}
out.startCard = { ...both, maxOverlapPx: maxStart };
if (!both) problems.push('the DRV0 start card and a caption never showed together');
else if (maxStart !== 0) problems.push(`the caption overlaps the DRV0 start card by ${maxStart} px`);
if (both && !(both.caption[1] >= both.card[1] + both.card[3])) problems.push(`the caption is not under the start card (${both.caption} against ${both.card})`);
await D.mission('quit');
await S.frames(3);
await waitSubs((x) => !x.visible, { sim: 2, label: 'the DRV0 line goes', frames: 30 });

// ---- 2. M01's first line by its cue, the caption shot once the start card has gone
r = await D.mission('start', 'M01');
if (!r || r.id !== 'M01') return S.failed(`mission('start', 'M01') gave ${JSON.stringify(r)}`);
i = await waitSubs((x) => x.visible && x.id === 'm01_010', { sim: 2.0, label: 'M01 line m01_010 shows' });
const linePrio = i.lines && i.lines.current && i.lines.current.prio;
// the start card comes up a frame or two after mission:start: wait for it, then for it to go
const cardOn = () => { const c = st().mission && st().mission.card; return !!(c && c.kind === 'start' && c.visible); };
let cardSeen = false;
for (let f = 0; f < 900; f++) {
  if (cardOn()) cardSeen = true;
  else if (cardSeen || f > 90) break;
  await S.frames(1);
}
out.m01Card = { seen: cardSeen, gone: !cardOn() };
// the cue: the runner plays objective pickup's `say` at mission priority when that objective starts (mission:objective)
await S.until(() => st().mission && st().mission.objective >= 0, { sim: 2, label: 'M01 is on its first objective' });
const ms = st().mission;
out.cue = { id: i.id, linePrio, mission: ms.id, objectiveId: ms.objectiveId, objective: ms.objective, state: ms.state };
if (!(ms.id === 'M01' && ms.objectiveId === 'pickup' && linePrio === 2)) problems.push(`m01_010 did not play on its cue objective:pickup at mission priority (${JSON.stringify(out.cue)})`);
if (!cardSeen) problems.push('no M01 start card');
await S.frames(4);
i = await subs();
if (!(i.visible && i.id === 'm01_010')) problems.push(`m01_010 was gone before the start card (${i.id}); the shot shows ${i.id || 'nothing'}`);
out.vehicle = look(i, 'in the auto');
out.vehicle.mode = st().player.mode;
if (i.text !== 'Chal bhai, family kahan khadi hai?') problems.push(`the caption reads "${i.text}" (want the Hinglish line of m01_010)`);
if (i.fallback) problems.push('m01_010 is flagged as a romanized fallback');
await S.shot(`gp_captions_${tag}`);
await D.mission('quit');
await S.frames(3);
await waitSubs((x) => !x.visible, { sim: 4, label: 'the M01 line goes', frames: 30 });

// ---- 3. on foot: the caption under the feet, 0 px over the body and the shins
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(1.0);
const say = await D.hud('say', { set: 'givers', id: 'giv_elder_020', prio: 'talk' });
if (!say || say.played !== 1) problems.push(`hud('say') gave ${JSON.stringify(say)}`);
i = await waitSubs((x) => x.visible && x.id === 'giv_elder_020', { sim: 1, label: 'the line on foot shows' });
await S.waitSim(0.5);
i = await subs();
out.foot = look(i, 'on foot');
Object.assign(out.foot, { body: i.body, shins: i.shins, bodyOverlapPx: i.bodyOverlapPx, shinOverlapPx: i.shinOverlapPx, prompt: i.prompt, promptOverlapPx: i.promptOverlapPx });
if (!(i.body[3] > 100)) problems.push(`the character's body is not on screen (${i.body})`);
if (i.shinOverlapPx !== 0) problems.push(`the caption covers the shins by ${i.shinOverlapPx} px`);
if (i.bodyOverlapPx !== 0) problems.push(`the caption covers the character by ${i.bodyOverlapPx} px`);
if (i.promptOverlapPx !== 0) problems.push(`the caption covers the prompt by ${i.promptOverlapPx} px`);
out.foot.feetY = i.feetY;
out.foot.feetClearPx = i.placed === 'under_feet' ? +(i.rect[1] - i.feetY).toFixed(1) : null;
if (i.placed === 'under_feet' && !(i.rect[1] - i.feetY >= i.feetGap - 0.5)) problems.push(`the caption is ${out.foot.feetClearPx} px under the feet (want ${i.feetGap} or more)`);
await S.shot(night ? 'gp_captions_foot_night' : 'gp_captions_foot');
await waitSubs((x) => !x.visible, { sim: 8, label: 'the foot line goes', frames: 30 });

// ---- 4. a line without a Hinglish caption: its romanized text, flagged
await D.hud('say', { set: 'fixture', id: 'no_such_line' });
i = await waitSubs((x) => x.visible && x.id === 'no_such_line', { sim: 0.5, label: 'the missing line shows' });
out.fallback = { text: i.text, fallback: i.fallback };
if (!(i.fallback && i.text === 'fixture.no_such_line')) problems.push(`a line with no hinglish shows ${JSON.stringify(out.fallback)} (want its key, flagged)`);
S.log('captions', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ time: out.time, startCard: out.startCard, vehicle: out.vehicle,
  foot: { rect: out.foot.rect, body: out.foot.body, shins: out.foot.shins, bodyOverlapPx: out.foot.bodyOverlapPx, shinOverlapPx: out.foot.shinOverlapPx, placed: out.foot.placed, feetY: out.foot.feetY, feetClearPx: out.foot.feetClearPx }, fallback: out.fallback });
