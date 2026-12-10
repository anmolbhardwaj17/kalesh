// P2-1071 (GAMEPLAY_TRACK.md GP-8): the line player and the subtitle on the golden street (spawn pin pd01_auto_stand,
// the M01 auto stand), 1920x1080. In the auto a passer-by's bark plays (hud('say'), as a passer-by would) and shows;
// the test mission DRV0 starts (mission('start'), the giver stand-in) and its first objective's four lines play at
// mission priority: the first cuts the bark, each subtitle shows within 1 frame of its dialogue:line, the four start
// in order on their sec timings, the Hinglish line row reads at 15 px or more with no English row (P2-1117) (shot gp_subtitles_golden
// while the auto drives the GPS route with real inputs). Then a missing line id shows its key and counts one warning
// (shot gp_subtitles_missing); on foot by the auto (F) a line never covers the Get in prompt (shot gp_subtitles_prompt).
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
const seen = new Map();
const collect = () => { for (const e of D.events()) if (/^dialogue:/.test(e.type) && !seen.has(e.seq)) seen.set(e.seq, e); };
async function waitSubs(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await subs();
    collect();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i).slice(0, 400)})`);
    await S.frames(1);
  }
}
const lagOk = (i, what) => {
  if (!(i.lagFrames !== null && i.lagFrames <= 1)) problems.push(`${what}: the subtitle showed ${i.lagFrames} frames after dialogue:line (want 1 or less)`);
};
const rowsOk = (i, what) => {
  // P2-1117: captions are Hinglish only, one line row and no English row
  const line = i.rows.find((r) => r.row === 'line');
  const en = i.rows.find((r) => r.row === 'en');
  if (!line || en) problems.push(`${what}: want the Hinglish line row and no English row (${JSON.stringify(i.rows)})`);
  for (const r of i.rows) if (!(r.px >= 15)) problems.push(`${what}: row ${r.row} at ${r.px} px (want 15 or more)`);
  if (i.screen[0] !== 1920 || i.screen[1] !== 1080) problems.push(`${what}: the screen is ${i.screen} (want 1920x1080)`);
  const cx = i.rect[0] + i.rect[2] / 2;
  if (Math.abs(cx - 960) > 4 || !(i.rect[1] > 540)) problems.push(`${what}: the subtitle is not bottom centre (${i.rect})`);
};

// ---- 1. a bark in the auto
const seq0 = Math.max(0, ...D.events().map((e) => e.seq || 0));
let r = await D.hud('say', { set: 'fixture', id: 'bark_careful', prio: 'bark' });
if (!r || r.played !== 1) return S.failed(`hud('say') bark gave ${JSON.stringify(r)}`);
let i = await waitSubs((x) => x.visible && x.id === 'bark_careful', { sim: 0.5, label: 'the bark shows' });
lagOk(i, 'bark');
await S.frames(1);
i = await subs();
if (!(i.rect[3] < 200)) problems.push(`the bark's subtitle is ${i.rect[3]} px tall (want one line a row)`);
out.bark = { rows: i.rows, rect: i.rect, lagFrames: i.lagFrames };

// ---- 2. DRV0's lines cut the bark and play in order while the auto drives
const r2 = await D.mission('start', 'DRV0');
if (!r2 || r2.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r2)}`);
i = await waitSubs((x) => x.visible && x.id === 'drv0_go_1', { sim: 1.0, label: 'the first mission line shows' });
lagOk(i, 'drv0_go_1');
if (!(i.rect[3] < 200)) problems.push(`the first line's subtitle is ${i.rect[3]} px tall (want one line a row)`);
if (i.lines.cuts !== 1) problems.push(`the mission line did not cut the bark (cuts ${i.lines.cuts})`);
out.firstLine = { rows: i.rows, rect: i.rect, lagFrames: i.lagFrames, cuts: i.lines.cuts, avoid: i.avoid };
await S.until(() => st().mission && st().mission.route && st().mission.route.on && st().mission.route.points > 1, { sim: 1.5, label: 'the GPS route' });
const g = await D.gps('info');
const pts = g.route.points;
let acc = 0;
const part = [pts[0]];
for (let k = 1; k < pts.length && acc < 45; k++) { acc += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][2] - pts[k - 1][2]); part.push(pts[k]); }
await S.drive(part, { kmh: 25, minKmh: 8, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 start, 45 m' });
D.input('throttle', 0.3);
i = await waitSubs((x) => x.visible && /^drv0_go_/.test(x.id), { sim: 2, label: 'a mission line while driving' });
lagOk(i, i.id);
rowsOk(i, 'driving');
await S.shot('gp_subtitles_golden');
out.golden = { id: i.id, rows: i.rows, rect: i.rect, lagFrames: i.lagFrames, speed: st().player.speed, avoid: i.avoid, overlaps: i.overlaps };
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.5, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
// every lag of the four lines: read each new line as it shows
const lags = { drv0_go_1: out.firstLine.lagFrames, [i.id]: i.lagFrames };
for (;;) {
  const x = await waitSubs((y) => !y.visible || !(y.id in lags), { sim: 12, label: 'the next line' });
  if (!x.visible) break;
  lags[x.id] = x.lagFrames;
  lagOk(x, x.id);
}
collect();
// the subtitle's own record of every line it showed: the lag of each of the four
const hist = (await subs()).history || [];
for (const id of ['drv0_go_1', 'drv0_go_2', 'drv0_go_3', 'drv0_go_4']) {
  const hrow = hist.find((x) => x.id === id);
  lags[id] = hrow ? hrow.lagFrames : null;
  if (!hrow || !(hrow.lagFrames <= 1)) problems.push(`${id}: the subtitle showed ${hrow ? hrow.lagFrames : 'never'} frames after dialogue:line (want 1 or less)`);
}
const ev = [...seen.values()].filter((e) => e.seq > seq0).sort((a, b) => a.seq - b.seq);
const starts = ev.filter((e) => e.type === 'dialogue:line' && /^drv0_go_/.test(e.data.id));
out.order = starts.map((e) => e.data.id);
out.lags = lags;
if (out.order.join() !== 'drv0_go_1,drv0_go_2,drv0_go_3,drv0_go_4') problems.push(`the mission lines played as ${out.order} (want drv0_go_1 to 4 in order)`);
out.gaps = [];
for (let k = 1; k < starts.length; k++) {
  const gap = starts[k].t - starts[k - 1].t;
  out.gaps.push({ id: starts[k - 1].data.id, gapS: +gap.toFixed(3), secS: starts[k - 1].data.sec });
  if (Math.abs(gap - starts[k - 1].data.sec) > 0.1) problems.push(`${starts[k - 1].data.id} ran ${gap.toFixed(2)} s (sec ${starts[k - 1].data.sec})`);
}
if (!ev.some((e) => e.type === 'dialogue:cut' && e.data.id === 'bark_careful')) problems.push('no dialogue:cut for the bark');
await D.mission('quit');
await S.frames(3);

// ---- 3. a missing line id shows its key, one warning
const w0 = (await subs()).lines.warnings;
r = await D.hud('say', { set: 'fixture', id: 'no_such_line' });
i = await waitSubs((x) => x.visible && x.id === 'no_such_line', { sim: 0.5, label: 'the missing line shows' });
const lineRow = i.rows.find((x) => x.row === 'line');
if (!i.fallback) problems.push('the missing line is not flagged as a romanized fallback');
out.missing = { rows: i.rows, warnings: i.lines.warnings - w0 };
if (!lineRow || lineRow.text !== 'fixture.no_such_line') problems.push(`the missing line shows ${JSON.stringify(i.rows)} (want its key fixture.no_such_line)`);
if (i.lines.warnings - w0 !== 1) problems.push(`${i.lines.warnings - w0} warnings for the missing line (want 1)`);
await S.shot('gp_subtitles_missing');
await waitSubs((x) => !x.visible, { sim: 4, label: 'the missing line goes' });

// ---- 4. on foot by the auto: a line keeps off the Get in prompt
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
let h = await D.hud('info');
for (let k = 0; k < 120 && !h.elements.prompt.visible; k++) { await S.frames(1); h = await D.hud('info'); }
if (!h.elements.prompt.visible) problems.push('no Get in prompt by the auto');
await D.hud('say', { set: 'fixture', id: 'drv0_stop_1' });
i = await waitSubs((x) => x.visible && x.id === 'drv0_stop_1', { sim: 0.5, label: 'the line on foot shows' });
await S.frames(2);
i = await subs();
h = await D.hud('info');
const pr = h.elements.prompt.rect;
const sr = i.rect;
const inter = h.elements.prompt.visible && sr[0] < pr[0] + pr[2] && pr[0] < sr[0] + sr[2] && sr[1] < pr[1] + pr[3] && pr[1] < sr[1] + sr[3];
out.foot = { prompt: pr, promptAt: h.elements.prompt.value.at, subtitle: sr, overlaps: inter, avoid: i.avoid };
if (inter || i.overlaps) problems.push(`the subtitle covers the prompt (${sr} over ${pr})`);
await S.shot('gp_subtitles_prompt');
S.log('subtitles', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ lags: out.lags, gaps: out.gaps, order: out.order, cuts: out.firstLine.cuts,
  rows: out.golden.rows.map((x) => ({ row: x.row, px: x.px, text: x.text })), missingWarnings: out.missing.warnings, foot: out.foot });
