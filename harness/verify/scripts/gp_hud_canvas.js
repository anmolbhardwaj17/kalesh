// P2-1188 (gameplay lane): the HUD's canvas draw calls at perf_baseline's boot view (no spawn, no viewport option: the
// same 1280x720 boot in the auto as perf_baseline). hud('info').canvas.drawCalls is the main viewport's canvas calls of
// the last frame (the HUD; the 3D world draws none), sampled over 20 frames, the max kept.
// 1. One sim second in (perf_baseline settles 1 s): the start's vehicle hint rows are up (1 to 3 rows). Calls with the
//    rows up, shot gp_hud_canvas_hints_<tag>. Fails over 150 calls (the HUD canvas warn line, decisions.md 2026-12-11).
// 2. The rows hide after their 6 s: calls again, shot gp_hud_canvas_calm_<tag>.
// 3. A caption line (hud('say'), as a giver would): calls with it up, shot gp_hud_canvas_caption_<tag>.
// <tag> is day or night by the hour (the night run uses time=22). Real state only: no position, flag or save writes.
const S = window.__sim;
const D = S.D;
const WARN = 150;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.waitSim(1.0);
const st = () => D.state();
const hud = () => D.hud('info');
const hour = st().time.hour;
const tag = hour >= 20 || hour < 5 ? 'night' : 'day';
const out = { hour, tag };
const problems = [];
// the max and mean of the canvas calls over n frames, with the hint rows and the edge cost of the last read
async function calls(n = 20) {
  let max = 0, sum = 0, last = null;
  for (let i = 0; i < n; i++) {
    await S.frames(1);
    last = await hud();
    const c = last.canvas.drawCalls;
    max = Math.max(max, c);
    sum += c;
  }
  return { max, avg: +(sum / n).toFixed(1), rows: last.elements.hints.visible ? last.elements.hints.value.lines : 0,
    labelCalls: last.canvas.labelCalls, day: last.canvas.day, screen: last.screen, mode: last.mode };
}

// 1. the boot view with the hint rows up
let h = await hud();
if (!h.canvas || typeof h.canvas.drawCalls !== 'number') return S.failed(`hud('info') has no canvas read (${JSON.stringify(h.canvas)})`);
out.hints = await calls();
if (!(out.hints.rows >= 1 && out.hints.rows <= 3)) problems.push(`the boot view shows ${out.hints.rows} hint rows (want 1 to 3)`);
await S.shot(`gp_hud_canvas_hints_${tag}`);
S.log('HUD canvas calls with the hint rows up', out.hints);
if (out.hints.max > WARN) problems.push(`${out.hints.max} HUD canvas calls with ${out.hints.rows} hint rows up (warn line ${WARN})`);

// 2. after the rows hide
const c0 = D.clock().t;
for (;;) {
  h = await hud();
  if (!h.elements.hints.visible || h.elements.hints.value.lines === 0) break;
  if (D.clock().t - c0 > 12) { problems.push('the hint rows did not hide in 12 s'); break; }
  await S.frames(4);
}
await S.waitSim(1.0);
out.calm = await calls();
await S.shot(`gp_hud_canvas_calm_${tag}`);
S.log('HUD canvas calls after the rows hide', out.calm);
if (out.calm.max > WARN) problems.push(`${out.calm.max} HUD canvas calls after the rows hide (warn line ${WARN})`);

// 3. a caption line up
const say = await D.hud('say', { set: 'givers', id: 'giv_elder_020', prio: 'talk' });
if (!say || say.played !== 1) problems.push(`hud('say') gave ${JSON.stringify(say)}`);
await S.waitSim(1.2);
out.caption = await calls();
await S.shot(`gp_hud_canvas_caption_${tag}`);
S.log('HUD canvas calls with a caption up', out.caption);
if (out.caption.max > WARN) problems.push(`${out.caption.max} HUD canvas calls with a caption up (warn line ${WARN})`);

return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
