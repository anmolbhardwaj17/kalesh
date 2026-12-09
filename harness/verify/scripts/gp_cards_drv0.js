// P2-1069 (GAMEPLAY_TRACK.md GP-6): the mission cards and the pause mission panel on the test mission DRV0, from the
// M01 auto stand, real inputs only (keys through fly('key'), driving through S.drive's InputMap actions; mission('start')
// is the player taking the mission from its giver). No position, flag or save writes.
//  A. The start card shows within 1 s of the start (shot gp_cards_start). Escape opens the pause menu: its mission
//     panel has 3 entries (shot gp_cards_pause). Backspace (Quit mission) returns to free roam: no mission, no route,
//     0 money paid, the save's money, missions, checkpoint and writes unchanged; the throttle moves the auto.
//  C. DRV0T (DRV0's fail drill: its first marker is the stand, its drop zone timer 12 s; Enter skips the start
//     card): at the checkpoint the timer runs out: the fail card says
//     "The timer ran out" with Retry, Restart and Quit and no Skip (shot drv0_fail). Enter retries: control back in
//     under 3 s of sim. A 2nd fail: no Skip. A 3rd fail: Skip shows (shot drv0_fail3). R restarts: objective 1 again and the
//     fails cleared. Then the pause panel's Quit after the checkpoint puts the save's checkpoint back.
//  B. DRV0 driven to the drop zone: the pass card slows the sim to 0.3x and holds, then shows the time, the best, the
//     medal and the money counted up to 150 (shot drv0_done); Enter closes it and gives the sim back.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const pr = () => st().progress;
const card = () => (ms() && ms().card) || {};
const pause = () => st().pause || {};
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
const scale0 = D.clock().scale;
// waits in render frames (the sim may be held under a card or the pause menu)
async function untilFrames(pred, n, label) {
  for (let i = 0; i < n; i++) {
    if (pred()) return i;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames (card ${JSON.stringify(card())}, mission ${JSON.stringify(ms() && { state: ms().state, objective: ms().objective })})`);
}
const saveView = () => {
  const p = pr();
  return { money: p.leads.driver.money, missions: JSON.stringify(p.missions), checkpoint: JSON.stringify(p.checkpoint), flags: p.flags, seq: p.seq };
};
async function startDrv0() {
  const r = await D.mission('start', 'DRV0');
  if (!r || r.id !== 'DRV0') throw new Error(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
}
async function routeOf(objective) {
  await S.until(() => ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 1.5, label: `the GPS route of objective ${objective + 1}` });
  return (await D.gps('info')).route.points;
}

// ---- A. start card, pause panel, quit
const saveA = saveView();
const tA = D.clock().t;
await startDrv0();
await S.until(() => card().kind === 'start' && card().visible, { sim: 1.0, label: 'the start card within 1 s' });
out.startCard = { afterS: +(D.clock().t - tA).toFixed(2), title: card().title, sub: card().sub, covers: card().covers };
if (!/Golden street run/.test(card().title) || !/auto driver/.test(card().sub)) problems.push(`the start card reads ${card().title} / ${card().sub}`);
await S.shot('gp_cards_start');
await key('Escape');
await untilFrames(() => pause().open, 30, 'the pause menu opens');
out.pausePanel = pause().mission;
if (!(pause().mission && pause().mission.shown && pause().mission.entries.length === 3)) problems.push(`the pause mission panel: ${JSON.stringify(pause().mission)}`);
await S.shot('gp_cards_pause');
await key('Backspace');
await untilFrames(() => !pause().open && ms().state === 'idle', 30, 'Quit mission from the pause panel');
await S.waitSim(0.5);
const saveA1 = saveView();
out.quit = { state: ms().state, route: ms().route, nodes: ms().nodes, before: saveA, after: saveA1, lastPick: pause().mission.lastPick };
if (saveA1.money - saveA.money !== 0) problems.push(`Quit paid ${saveA1.money - saveA.money}`);
for (const k of ['missions', 'checkpoint', 'flags', 'seq']) if (saveA1[k] !== saveA[k]) problems.push(`the save's ${k} changed on Quit: ${saveA[k]} -> ${saveA1[k]}`);
if (ms().route && ms().route.on) problems.push('the GPS route is still on after Quit');
if (ms().nodes !== 0) problems.push(`${ms().nodes} mission nodes left after Quit`);
{
  const p0 = st().player.pos.slice();
  D.input('throttle', 1);
  await S.waitSim(1.5);
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.until(() => Math.abs(st().player.speed) < 0.3, { sim: 6, label: 'the auto stops after the free roam check' });
  D.input('brake', 0);
  out.quit.freeRoamM = +Math.hypot(st().player.pos[0] - p0[0], st().player.pos[2] - p0[2]).toFixed(2);
  if (out.quit.freeRoamM < 2) problems.push(`free roam after Quit: the auto moved ${out.quit.freeRoamM} m`);
}

// ---- C. fail, retry, skip, restart, quit after the checkpoint (DRV0T: DRV0's fail drill, a 12 s timer)
const saveC = saveView();
const rT = await D.mission('start', 'DRV0T');
if (!rT || rT.id !== 'DRV0T') return S.failed(`mission('start', 'DRV0T') gave ${JSON.stringify(rT)}`);
await S.until(() => card().kind === 'start', { sim: 1.0, label: 'the start card' });
await key('Enter');
await untilFrames(() => card().kind !== 'start', 10, 'Enter skips the start card');
await S.until(() => ms().objective === 1 && ms().checkpoint === 'cp_stop', { sim: 3, label: 'the checkpoint' });
const fails = [];
for (let n = 1; n <= 3; n++) {
  // a loaded machine runs this street at under 0.1x real time: the wall cap only catches a stopped sim
  await S.until(() => ms().state === 'failed', { sim: 16, wallMs: 600000, label: `fail ${n}: the timer runs out` });
  await untilFrames(() => card().kind === 'fail' && card().visible, 120, `fail ${n}: the fail card`);
  await untilFrames(() => D.clock().paused, 240, `fail ${n}: the fail card holds the sim`);
  const f = { n, fails: ms().fails, reason: card().lines[0], choices: card().choices, lines: card().lines };
  fails.push(f);
  if (f.reason !== 'The timer ran out') problems.push(`fail ${n}: the reason line is ${f.reason}`);
  const wantSkip = n >= 3;
  if (f.choices.includes('skip') !== wantSkip) problems.push(`fail ${n}: skip ${f.choices.includes('skip') ? 'shown' : 'missing'} (choices ${f.choices})`);
  if (n === 1) await S.shot('drv0_fail');
  if (n === 3) { await S.shot('drv0_fail3'); break; }
  const tr = D.clock().t;
  await key('Enter');
  await S.until(() => ms().state === 'running' && ms().goal !== '' && !card().visible && !D.clock().paused, { sim: 3, label: `retry ${n} by Enter` });
  f.backS = +(D.clock().t - tr).toFixed(3);
  if (!(f.backS < 3)) problems.push(`retry ${n}: control back after ${f.backS} s of sim`);
}
out.fails = fails;
const evR = D.events().length;
await key('R');
await S.until(() => ms().state === 'running' && !card().visible && D.events().slice(evR).some((e) => e.type === 'mission:objective' && e.data.objective === 0), { sim: 3, label: 'R restarts the mission at objective 1' });
const rEv = D.events().slice(evR).filter((e) => e.type.startsWith('mission:')).map((e) => `${e.type}:${e.data.objective}${e.data.restart ? ':restart' : ''}`);
out.restart = { events: rEv, fails: ms().fails, objective: ms().objective };
if (!rEv.includes('mission:retry:0:restart') || ms().fails !== 0) problems.push(`after Restart: ${JSON.stringify(out.restart)}`);
const cpMid = pr().checkpoint;
await key('Escape');
await untilFrames(() => pause().open && pause().mission.shown, 30, 'the pause panel during the restarted run');
await key('Backspace');
await untilFrames(() => !pause().open && ms().state === 'idle', 30, 'Quit mission after the checkpoint');
const saveC1 = saveView();
out.quitC = { cpDuring: cpMid, before: saveC, after: saveC1 };
if (saveC1.money !== saveC.money) problems.push(`the second Quit paid ${saveC1.money - saveC.money}`);
if (!cpMid) problems.push('the save had no checkpoint during the run');
if (saveC1.checkpoint !== saveC.checkpoint) problems.push(`the save's checkpoint after Quit is ${saveC1.checkpoint} (before the start ${saveC.checkpoint})`);
if (saveC1.missions !== saveC.missions) problems.push('the save\'s missions changed on the second Quit');

// ---- B. the pass card
await startDrv0();
await S.drive(await routeOf(0), { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 to the first marker' });
await S.until(() => ms().objective === 1, { sim: 8, label: 'the first objective completes' });
// the pass card holds the sim, so S.drive must not still be braking when it comes (its sim waits would sit out the
// card): drive to about 9 m before the drop zone's centre, then brake by hand and watch the card in frames
const r2 = await routeOf(1);
const cut = [];
{
  let left = 0;
  const keep = [];
  for (let i = r2.length - 1; i > 0; i--) {
    left += Math.hypot(r2[i][0] - r2[i - 1][0], r2[i][2] - r2[i - 1][2]);
    if (left >= 9) { keep.push(i); break; }
  }
  cut.push(...r2.slice(0, (keep[0] || r2.length - 1) + 1));
}
await S.drive(cut, { kmh: 24, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 to the drop zone' });
D.input('throttle', 0);
D.input('brake', 1);
let minScale = 9;
await untilFrames(() => { minScale = Math.min(minScale, D.clock().scale); return card().kind === 'pass' && D.clock().paused; }, 2400, 'the auto stops in the drop zone; the pass card slows and holds');
D.input('brake', 0);
out.pass = { minScale, heldAtS: card().t };
if (!(minScale <= 0.31 && minScale >= 0.29)) problems.push(`the pass card slowed the sim to ${minScale} (want 0.3)`);
const hudPass = await D.hud('info');
out.pass.hudHidden = hudPass.hidden;
await untilFrames(() => card().phase === 'hook' && card().money === 150, 900, 'the pass card stats and money counted up');
out.pass.lines = card().lines;
out.pass.title = card().title;
const L = card().lines.join(' | ');
if (!/^Time\s+\d:\d\d\.\d/.test(card().lines[0] || '')) problems.push(`no time line on the pass card: ${L}`);
if (!/Best\s+\d:\d\d\.\d/.test(L)) problems.push(`no best on the pass card: ${L}`);
if (!/Medal\s+(Gold|Silver|Bronze|No medal)/.test(L)) problems.push(`no medal on the pass card: ${L}`);
if (!/Rs 150/.test(L)) problems.push(`no money 150 on the pass card: ${L}`);
if (hudPass.hidden === '') problems.push('the HUD shows over the pass card');
await S.shot('drv0_done');
await key('Enter');
await untilFrames(() => !card().visible && !D.clock().paused && D.clock().scale === scale0, 30, 'Enter closes the pass card and gives the sim back');

S.log('cards', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ startCardS: out.startCard.afterS, pausePanel: out.pausePanel.entries, quit: out.quit.after, passLines: out.pass.lines, minScale, fails: fails.map((f) => ({ n: f.n, choices: f.choices, backS: f.backS })), restart: out.restart, quitC: out.quitC });
