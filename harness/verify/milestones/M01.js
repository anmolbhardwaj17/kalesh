// M01 "Train at 6:10" (P2-1076, GAMEPLAY_TRACK.md GP-13), played start to finish with real inputs only (keys and the
// steer and throttle actions; never a position, flag or save write). milestones.json M01: the page starts at the auto
// stand on the golden street (spawn pin pd01_auto_stand, givers on, 16:30), data harness/data/fixtures/route_m01.json
// (tools/fixtures/gen_m01_routes.mjs). Six beats, each logged and shot:
//  1 giver    F out, walk to the stand elder through the kerb barrier gap, E: his five lines, M01 starts; the goal line
//             and the objective marker on the compass within 5 s of sim (M01_giver); back in the auto at the chase
//             camera, the marker's pin and the nearest two ribbon chevrons on screen and not behind the auto (M01_goal)
//  2 pickup   walk back, F in, drive the GPS route to the family's hail and stop: they board (M01_pickup)
//  3 station  "New Delhi station before 6:10": the Kagazi Bazaar gali line to the Ajmeri Gate forecourt inside the timer
//             (M01_gali in the gali, M01_station at the drop)
//  4 hail2    the nervous man 45 m on boards (M01_hail2)
//  5 pahadi   leg 3 to Pahadi Market on Janpath, the stop in the kerb lane (the gap to the kerb printed, 1.5 m or
//             less); he gets off in a hurry and steps onto the footpath (M01_pahadi)
//  6 bag      the bag on the back seat, then the pass card: time, best, medal, fare and the bag and diary hook (M01_pass)
// P2-1149: at M01_goal (the sim held) mission('frame', 2) reads the screen boxes of the auto, every actor in the frame,
// the nearest two chevrons and the marker: both chevrons on screen, none and no marker behind the auto (the every frame
// scan of a ride is the lockstep scenario gp_mission_frame); the Pahadi drop's kerb gap and the step onto the footpath;
// the Saved note after the pass shows words, not a mission id.
// The drives run the sim at 2.5x (a time hook, as a player's own clock would; inputs still go once a frame) so the
// whole run fits budgetMs on a loaded machine.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.gali || !R.leg3 || !R.toHail2) return S.failed('needs harness/data/fixtures/route_m01.json (node tools/fixtures/gen_m01_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const card = () => (ms() && ms().card) || {};
const key = (k) => D.fly('key', { key: k });
const problems = [];
const beats = [];
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
const FAST = 2.5;
const scale0 = D.clock().scale;
// P2-1125: the whole HUD by day and at night (verify --milestone M01, then --query time=22): hud('layout') (the lean
// read of hud('info')) 4 times a second of sim (every 250 ms of wall time while the sim holds under the pass card),
// every overlap between the drawn groups and the mission cards (overlaps, 0 wanted) and every group in the centre
// third but a prompt on its object (inCentreThird, 0 wanted). It reads only; it ends with the script or its page.
const scan = { samples: 0, bothGoals: 0, overlapSamples: 0, maxOverlapPx: 0, centreSamples: 0, pairs: {}, centre: {}, seen: {}, examples: [], error: null };
let scanning = true;
const scanLoop = (async () => {
  let lastT = -1;
  let lastW = 0;
  while (scanning) {
    const c = D.clock();
    const w = Date.now();
    if (c.t - lastT >= 0.25 || ((c.paused || c.scale < 0.05) && w - lastW >= 250)) {
      lastT = c.t;
      lastW = w;
      const h = await D.hud('layout');
      scan.samples++;
      for (const n of Object.keys(h.rects || {})) scan.seen[n] = (scan.seen[n] || 0) + 1;
      // one goal text at a time (decisions.md 2026-12-11): the banner and the tracker are never drawn together
      if (h.visibleGroups.includes('banner') && h.visibleGroups.includes('objective')) scan.bothGoals++;
      const ov = h.overlaps || [];
      if (ov.length) {
        scan.overlapSamples++;
        for (const o of ov) {
          const k = `${o.a}+${o.b}`;
          scan.pairs[k] = Math.max(scan.pairs[k] || 0, o.px);
          scan.maxOverlapPx = Math.max(scan.maxOverlapPx, o.px);
        }
      }
      const ct = h.visible ? h.inCentreThird : [];
      if (ct.length) {
        scan.centreSamples++;
        for (const n of ct) scan.centre[n] = (scan.centre[n] || 0) + 1;
      }
      if ((ov.length || ct.length) && scan.examples.length < 6) {
        const rects = {};
        for (const n of [...ov.flatMap((o) => [o.a, o.b]), ...ct]) rects[n] = h.rects[n];
        scan.examples.push({ t: +c.t.toFixed(2), beat: beats.length, mode: h.mode, overlaps: ov, centre: ct, rects, prompt: h.prompt });
      }
    }
    await S.frames(1);
  }
})().catch((e) => { scan.error = String(e && e.message || e); });
async function beat(n, name, data, shot) {
  const b = { n, name, t: +D.clock().t.toFixed(1), ...data };
  beats.push(b);
  S.log(`beat ${n}: ${name}`, b);
  await S.shot(shot);
}
async function untilFrames(pred, n, label) {
  for (let i = 0; i < n; i++) {
    if (pred()) return i;
    await S.frames(1);
  }
  throw new Error(`${label}: not within ${n} frames (card ${JSON.stringify(card())})`);
}
async function giv(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const g = await D.hud('givers');
    if (pred(g)) return g;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(g).slice(0, 400)})`);
    await S.frames(1);
  }
}
let lastF = null;
const failCheck = (f) => {
  if (f) lastF = { s: Math.round(f.s), off: +f.off.toFixed(1), kmh: Math.round(f.speed * 3.6), pos: f.pos.map((v) => +v.toFixed(1)) };
  if (ms() && ms().state === 'failed') {
    const c = evs('passenger:crash').pop();
    throw new Error(`the mission failed: ${ms().reason} (drive ${JSON.stringify(lastF)}, crash ${JSON.stringify(c && c.data)}, beats ${beats.length})`);
  }
};

// P2-1149: the framing read (game/debug/mission_frame.gd) at the held chase camera shots. The every frame scan of a
// ride runs in the lockstep scenario gp_mission_frame: here (no lockstep, 2.5x) reads inside a drive cost it its line
const fscan = { samples: 0, chevBehindPlayer: 0, markerBehindPlayer: 0, bothOnScreen: 0, pinShown: 0, actorCovers: 0, coveredBy: {}, examples: [] };
function frameTake(f, where) {
  if (!f || !f.ok || !f.player || f.player.kind !== 'vehicle') return;
  fscan.samples++;
  const ch = f.chevrons || [];
  if (ch.length >= 2 && ch[0].onScreen && ch[1].onScreen) fscan.bothOnScreen++;
  if (f.pin && f.pin.shown) fscan.pinShown++;
  let bad = false;
  for (const c of ch) {
    if (c.behindPlayer) { fscan.chevBehindPlayer++; bad = true; }
    if (c.behind.length) { fscan.actorCovers++; for (const id of c.behind) fscan.coveredBy[id] = (fscan.coveredBy[id] || 0) + 1; }
  }
  if (f.marker && f.marker.behindPlayer) { fscan.markerBehindPlayer++; bad = true; }
  if (bad && fscan.examples.length < 4) fscan.examples.push({ where, t: +D.clock().t.toFixed(1), player: f.player, chevrons: ch, marker: f.marker, view: f.view });
}
/** The framing at a named chase camera shot: the pin shown, the two nearest chevrons on screen, nothing behind the auto. */
function frameShotCheck(f, name) {
  const ch = (f && f.chevrons) || [];
  if (!(f && f.player && f.player.kind === 'vehicle')) problems.push(`${name}: not in the auto at the shot (${JSON.stringify(f && f.player)})`);
  if (!(ch.length >= 2 && ch[0].onScreen && ch[1].onScreen)) problems.push(`${name}: the nearest two chevrons not both on screen: ${JSON.stringify(ch)}`);
  if (ch.some((c) => c.behindPlayer)) problems.push(`${name}: a near chevron behind the auto: ${JSON.stringify(ch)}`);
  if (!(f && f.pin && f.pin.shown)) problems.push(`${name}: the marker's world pin is not shown: ${JSON.stringify(f && f.pin)}`);
  if (f && f.marker && f.marker.behindPlayer) problems.push(`${name}: the marker behind the auto: ${JSON.stringify(f.marker)}`);
  return { view: f && f.view, chevrons: ch.map((c) => ({ onScreen: c.onScreen, behindPlayer: c.behindPlayer, fromPlayerM: c.fromPlayerM, rect: c.rect })), marker: f && f.marker && { inView: f.marker.inView, behindPlayer: f.marker.behindPlayer, rect: f.marker.rect }, pin: f && f.pin, ribbon: f && f.ribbon, player: f && f.player && f.player.rect };
}
/** The world gap from the auto's kerb side to the kerb line (R-143): the kerb line {at: [x, z], left} from the fixture. */
const AUTO_HALF_W = 0.7;
const kerbGap = (pos, k) => +(((k.at[0] - pos[0]) * k.left[0] + (k.at[1] - pos[2]) * k.left[1]) - AUTO_HALF_W).toFixed(2);
const pastKerb = (pos, k) => +((pos[0] - k.at[0]) * k.left[0] + (pos[2] - k.at[1]) * k.left[1]).toFixed(2);

// ---- 1. the giver: out of the auto, to the elder, E
let g = await giv((x) => x.givers.length > 0 && x.givers.some((q) => q.mission === 'M01' && q.grounded), { sim: 25, label: 'the elder stands at the stand' });
const elder = g.givers.find((x) => x.mission === 'M01');
const auto0 = st().player.pos;
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
const me = st().player.pos;
// as gp_giver_talk.js: round the auto's back, through the gap in the kerb barrier (world 1334.0, -4185.7), stop on the
// footpath just north of the elder, inside his ring
const gap = [1334.0, me[1], -4185.7];
const stop = [1335.0, me[1], -4185.1];
const sx = gap[0] - me[0];
const sz = gap[2] - me[2];
const u = Math.max(0, Math.min(1, ((auto0[0] - me[0]) * sx + (auto0[2] - me[2]) * sz) / (sx * sx + sz * sz || 1)));
let nx = me[0] + sx * u - auto0[0];
let nz = me[2] + sz * u - auto0[2];
let nl = Math.hypot(nx, nz);
if (nl < 0.3) { nx = -sz; nz = sx; nl = Math.hypot(nx, nz) || 1; }
const walkPath = [me];
if (Math.hypot(me[0] + sx * u - auto0[0], me[2] + sz * u - auto0[2]) < 2.4) walkPath.push([auto0[0] + (nx / nl) * 3.0, me[1], auto0[2] + (nz / nl) * 3.0]);
walkPath.push(gap, stop);
await S.walk(walkPath, { gait: 'walk', label: 'walk to the elder', maxOffM: 2.5 });
await S.waitSim(0.5);
await giv((x) => x.inRing === 'M01', { sim: 3, label: 'in the elder\'s ring' });
await S.press('interact', 1, 0.1);
await S.until(() => evs('mission:start').some((e) => e.data.id === 'M01'), { sim: 40, label: 'M01 starts after the elder\'s lines' });
const tStart = evs('mission:start').find((e) => e.data.id === 'M01').t;
const giverLines = evs('dialogue:line').filter((e) => String(e.data.id).startsWith('giv_elder')).map((e) => e.data.id);
let goal = null;
await S.until(() => ms() && ms().goal, { sim: 5, label: 'the goal line within 5 s' });
const goalAtS = +(D.clock().t - tStart).toFixed(2);
let h = await D.hud('info');
const t5 = tStart + 5;
// the objective marker on screen: on the compass strip (when the hail is inside its window) or the minimap's target
const onScreen = (x) => (x.elements.compass.visible && (x.elements.compass.value.markers || []).some((m) => m.kind === 'objective'))
  || (x.elements.minimap.visible && !!x.elements.minimap.value.target);
while (!onScreen(h) && D.clock().t < t5) { await S.frames(1); h = await D.hud('info'); }
goal = { goal: ms().goal, goalAtS, markerAtS: +(D.clock().t - tStart).toFixed(2),
  compass: (h.elements.compass.value.markers || []).filter((m) => m.kind === 'objective'), minimapTarget: h.elements.minimap.value.target, marker: ms().marker };
if (!onScreen(h)) problems.push(`no objective marker on the compass or the minimap within 5 s of the start (${JSON.stringify(h.elements.compass.value).slice(0, 300)})`);
if (giverLines.length !== 5) problems.push(`the elder said ${giverLines.length} lines (want 5)`);
await beat(1, 'the elder gives M01', { lines: giverLines, ...goal }, 'M01_giver');

// ---- 2. back to the auto, to the hail
await S.walk([...walkPath].reverse(), { gait: 'walk', label: 'walk back to the auto', maxOffM: 2.5 });
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'vehicle', { sim: 6, label: 'in the auto after F' });
D.timeScale(FAST);
await S.until(() => ms().objective === 0 && ms().route && ms().route.on && ms().route.points > 1, { sim: 3, label: 'the GPS route to the hail' });
// P2-1149: at the chase camera, the auto parked at the stand: the pin, the nearest two chevrons, nothing behind the auto
D.timeScale(scale0);
await S.until(() => ms().route && ms().route.chevrons > 0, { sim: 3, label: 'the ribbon is drawn' });
await S.waitSim(1.5);
const fGoal = await D.mission('frame', 2);
frameTake(fGoal, 'goal');
const goalFrame = frameShotCheck(fGoal, 'M01_goal');
S.log('M01_goal frame', goalFrame);
await S.shot('M01_goal');
D.timeScale(FAST);
await S.drive((await D.gps('info')).route.points, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'to the hail', onFrame: async (f) => { collect(); failCheck(f); } });
await S.until(() => ms().objective === 1, { sim: 15, label: 'the family boards' });
await beat(2, 'the family boards', { goal: ms().goal, timer: ms().timer, hints: ms().routeHints }, 'M01_pickup');

// ---- 3. the station by the gali
const timer0 = ms().timer;
const t3 = D.clock().t;
let galiShot = false;
const galiAt = [R.offset[0] - 1, R.offset[1] - 4131];
const res3 = await S.drive(R.gali.points, {
  kmh: 38, minKmh: 10, bendLookM: 5, maxOffM: 8, stuckS: 12, sim: 600, label: 'the gali to the station',
  onFrame: async (f) => {
    collect();
    failCheck(f);
    if (!galiShot && Math.hypot(f.pos[0] - galiAt[0], f.pos[2] - galiAt[1]) < 40) {
      galiShot = true;
      D.timeScale(scale0);
      await S.shot('M01_gali');
      D.timeScale(FAST);
    }
  },
});
await S.until(() => ms().objective >= 2 || ms().state === 'failed', { sim: 15, label: 'the family gets off at the forecourt' });
failCheck();
await beat(3, 'the station inside the timer', { legS: +(D.clock().t - t3).toFixed(1), timerLeft: +(timer0 - (D.clock().t - t3)).toFixed(1), driveS: +res3.simS.toFixed(1), galiShot }, 'M01_station');

// ---- 4. the nervous man
await S.drive(R.toHail2.points, { kmh: 12, minKmh: 5, maxOffM: 6, stuckS: 8, label: 'to the nervous man', onFrame: async (f) => { collect(); failCheck(f); } });
await S.until(() => ms().objective >= 3 || ms().state === 'failed', { sim: 20, label: 'the nervous man boards' });
failCheck();
await beat(4, 'the nervous man boards', { goal: ms().goal }, 'M01_hail2');

// ---- 5. Pahadi Market
const t5b = D.clock().t;
await S.drive(R.leg3.points, { kmh: 38, minKmh: 10, bendLookM: 5, maxOffM: 8, stuckS: 12, sim: 600, label: 'leg 3 to Pahadi Market', onFrame: async (f) => { collect(); failCheck(f); } });
// P2-1149 (R-143): the stop in the kerb lane, the gap from the auto's kerb side to the kerb line
const kerb = R.places && R.places.pahadi && R.places.pahadi.kerbLine;
if (!kerb) problems.push('the fixture has no kerb line at Pahadi Market (node tools/fixtures/gen_m01_routes.mjs)');
const stopPos = st().player.pos;
const gapM = kerb ? kerbGap(stopPos, kerb) : null;
S.log('Pahadi stop', { pos: stopPos, kerbGapM: gapM, kerb });
if (!(gapM !== null && gapM <= 1.5 && gapM > -0.2)) problems.push(`the auto stopped ${gapM} m from the kerb at Pahadi Market (want 1.5 m or less)`);
await S.until(() => ms().objective >= 4 || ms().state === 'failed', { sim: 20, label: 'he gets off at Pahadi Market' });
failCheck();
// he steps off onto the footpath: past the kerb line (the footpath runs about 2 m on from it)
const nervous = () => ((ms().passengers || []).find((p) => p.actor === 'nervous_man') || { people: [] }).people[0] || null;
let onFootpath = null;
let manTrace = [];
const tOff = D.clock().t;
while (D.clock().t - tOff < 8) {
  const m = nervous();
  if (m && kerb) {
    const past = pastKerb(m.pos, kerb);
    manTrace.push([+(D.clock().t - tOff).toFixed(1), m.state, past]);
    if (past > 0.3) { onFootpath = { afterS: +(D.clock().t - tOff).toFixed(2), pastKerbM: past, state: m.state, pos: m.pos }; break; }
  }
  await S.frames(1);
}
if (!onFootpath) problems.push(`the nervous man did not step onto the footpath within 8 s: ${JSON.stringify(manTrace.slice(-6))}`);
await beat(5, 'Pahadi Market', { legS: +(D.clock().t - t5b).toFixed(1), goal: ms().goal, kerbGapM: gapM, onFootpath }, 'M01_pahadi');

// ---- 6. the bag, the pass card
D.timeScale(scale0);
await untilFrames(() => card().kind === 'pass' && D.clock().paused, 3600, 'the bag beat ends and the pass card holds');
await untilFrames(() => card().phase === 'hook', 1200, 'the pass card shows its stats and the hook');
const L = card().lines.join(' | ');
const pass = { lines: card().lines, title: card().title, done: ms().done, medal: ms().medal, elapsedS: ms().elapsedS, flags: ms().flags };
if (!/^Time\s+\d+:\d\d\.\d/.test(card().lines[0] || '')) problems.push(`no time line on the pass card: ${L}`);
if (!/Best\s+\d+:\d\d\.\d/.test(L)) problems.push(`no best on the pass card: ${L}`);
if (!/Rs 450/.test(L)) problems.push(`no fare Rs 450 on the pass card: ${L}`);
if (!/bag/i.test(L) || !/diary/i.test(L)) problems.push(`no bag and diary hook on the pass card: ${L}`);
const bagEv = evs('mission:objective').filter((e) => e.data.objective === 4);
await beat(6, 'the bag and the pass card', { ...pass, bagBeat: bagEv.length > 0 }, 'M01_pass');
await key('Enter');
await untilFrames(() => !card().visible && !D.clock().paused, 60, 'Enter closes the pass card');
// P2-1149 (R-047): the Saved note after the pass autosave says words (mission done), never a key or a mission id (m01, crs0)
const note = (st().progress && st().progress.note) || null;
if (!(note && note.text) || /_|\b[a-z]{1,4}\d+\b/i.test(note.text)) problems.push(`the Saved note shows ${JSON.stringify(note)}`);
S.log('frame_scan', fscan);
if (fscan.chevBehindPlayer) problems.push(`a near chevron behind the auto in ${fscan.chevBehindPlayer} of ${fscan.samples} reads: ${JSON.stringify(fscan.examples.slice(0, 2))}`);
if (fscan.markerBehindPlayer) problems.push(`the marker behind the auto in ${fscan.markerBehindPlayer} of ${fscan.samples} reads: ${JSON.stringify(fscan.examples.slice(0, 2))}`);
scanning = false;
await scanLoop;
S.log('hud_scan', scan);
if (scan.error) problems.push(`the HUD scan stopped: ${scan.error}`);
if (scan.samples < 40) problems.push(`only ${scan.samples} HUD samples`);
if (scan.bothGoals) problems.push(`the goal banner and the tracker drawn together in ${scan.bothGoals} samples`);
if (scan.overlapSamples) problems.push(`HUD groups overlap in ${scan.overlapSamples} of ${scan.samples} samples (largest ${scan.maxOverlapPx} px squared): ${JSON.stringify(scan.pairs)} ${JSON.stringify(scan.examples.slice(0, 2))}`);
if (scan.centreSamples) problems.push(`HUD groups in the centre third in ${scan.centreSamples} of ${scan.samples} samples: ${JSON.stringify(scan.centre)} ${JSON.stringify(scan.examples.slice(0, 2))}`);
const fails = evs('mission:fail');
if (fails.length) problems.push(`the mission failed on the way: ${JSON.stringify(fails.map((e) => e.data.reason))}`);
if (beats.length !== 6) problems.push(`${beats.length} beats of 6`);
const summary = { beats: beats.map((b) => `${b.n} ${b.name} @${b.t}`), simS: +D.clock().t.toFixed(1), fails: fails.length,
  kerbGapM: gapM, onFootpath, savedNote: note && note.text, goalFrame,
  frame: { samples: fscan.samples, chevBehindPlayer: fscan.chevBehindPlayer, markerBehindPlayer: fscan.markerBehindPlayer, bothOnScreen: fscan.bothOnScreen, pinShown: fscan.pinShown, actorCovers: fscan.actorCovers, coveredBy: fscan.coveredBy },
  hour: st().time, hud: { samples: scan.samples, bothGoals: scan.bothGoals, overlapSamples: scan.overlapSamples, maxOverlapPx: scan.maxOverlapPx, centreSamples: scan.centreSamples, seen: scan.seen } };
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
