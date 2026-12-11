// P2-1148: the HUD page of the pause menu, real inputs only (keys through fly('key'), the throttle and F as a player
// presses them), at the M01 auto stand (spawn pin pd01_auto_stand), 1920x1080. The HUD hides under the menu, so every
// check is made after the menu closes.
//   part before  driving, Escape opens the menu, H the HUD page (shot hud_settings_page); Left sets the minimap Off,
//                Down then Right the compass On; Escape twice back to play. Driving 3 s: the minimap stays hidden
//                (alpha 0 at every sample; shot hud_settings_minimap_off). F out, 10 s calm on foot: the compass stays
//                shown (Dynamic would hide it after 8 s; shot hud_settings_compass_on). Printed: the saved groups
//                (state().progress.settings.hud.groups) and hud('settings').
//   relaunch     (godotdriver) quit by the window close path and continue with the kept save folder.
//   part after   the saved groups and what the HUD runs with are the same as before the quit (printed); after 10 s with
//                no input the minimap is hidden and the compass shown (shot hud_settings_continue). Control: a line
//                plays (hud('say'), as a giver would) and its caption slides in (max slide over 1 px). The page
//                again: Down to Subtitle size, Right (Large), Down, Right (Reduced motion On). A second line: over its
//                first 1 s the caption's slide is 0 px at every frame while it fades in (a strip of shots
//                hud_settings_reduced_f0 to f5), at 1.3 times the caption size (shots hud_settings_caption_large and
//                hud_settings_reduced).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const part = String(P.part || '');
if (!['before', 'after'].includes(part)) return S.failed(`params.part must be before or after (got ${JSON.stringify(P.part)})`);
const st = () => D.state();
const key = (k) => D.fly('key', { key: k });
const settings = () => D.hud('settings');
const problems = [];
const out = { part };
await S.until(() => st().world && st().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.until(() => st().progress && st().progress.started, { sim: 10, label: 'the save started for the play scene' });
await S.waitSim(2.0);

async function openPage() {
  await key('Escape');
  await S.until(() => st().pause && st().pause.open, { sim: 2, label: 'Escape opens the pause menu' });
  await key('H');
  await S.frames(2);
  const p = st().pause;
  if (p.page !== 'hud' || !p.hudPage.shown) problems.push(`H did not show the HUD page (${p.page}, ${JSON.stringify(p.hudPage).slice(0, 200)})`);
  return p;
}
async function closeMenu() {
  await key('Escape');
  await S.frames(2);
  if (st().pause.page !== 'main') problems.push(`Escape on the HUD page did not go back to the menu (${st().pause.page})`);
  await key('Escape');
  await S.until(() => st().pause && !st().pause.open, { sim: 2, label: 'Escape closes the menu' });
}
// samples a group's alpha for `sim` s; answers {min, max}
async function alphaOver(group, sim) {
  const t0 = D.clock().t;
  let min = 1;
  let max = 0;
  let n = 0;
  while (D.clock().t - t0 < sim) {
    const a = (await settings()).motion[group].alpha;
    min = Math.min(min, a);
    max = Math.max(max, a);
    n++;
    await S.frames(3);
  }
  return { min, max, n };
}
const groupsSaved = () => (((st().progress || {}).settings || {}).hud || {}).groups || null;

if (part === 'before') {
  if (st().player.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${st().player.mode})`);
  D.input('throttle', 0.35);
  await S.waitSim(1.5);
  D.input('throttle', 0.15);
  let s = await settings();
  out.start = { settings: s.settings, applied: s.applied };
  if (!(s.motion.minimap.alpha > 0.99)) problems.push(`Dynamic: the minimap is not shown while driving (alpha ${s.motion.minimap.alpha})`);
  D.input('throttle', 0);
  await openPage();
  await S.shot('hud_settings_page');
  await key('Left');
  await key('Down');
  await key('Right');
  await S.frames(2);
  out.page = st().pause.hudPage;
  await closeMenu();
  s = await settings();
  if (s.settings.groups.minimap !== 'off' || s.settings.groups.compass !== 'on') problems.push(`the page did not set minimap Off and compass On (${JSON.stringify(s.settings.groups)})`);
  if (!(s.write && s.write.ok)) problems.push(`the settings were not written (${JSON.stringify(s.write)})`);
  D.input('throttle', 0.35);
  await S.waitSim(1.0);
  D.input('throttle', 0.2);
  const mm = await alphaOver('minimap', 3.0);
  out.driveMinimap = mm;
  if (mm.max > 0) problems.push(`minimap Off: it showed while driving (max alpha ${mm.max} over ${mm.n} samples)`);
  if (!(Math.abs(st().player.speed) > 1)) problems.push(`not driving at the minimap check (${st().player.speed} m/s)`);
  await S.shot('hud_settings_minimap_off');
  D.input('throttle', 0);
  D.input('brake', 1);
  await S.until(() => Math.abs(st().player.speed) < 0.4, { sim: 8, label: 'the auto stops' });
  D.input('brake', 0);
  await S.press('enter_exit', 1, 0.1);
  await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
  await S.waitSim(10.0);
  const cp = await alphaOver('compass', 1.0);
  out.footCompass = cp;
  if (!(cp.min > 0.99)) problems.push(`compass On: it is not shown on foot after 10 s calm (min alpha ${cp.min})`);
  s = await settings();
  if (s.motion.minimap.alpha > 0) problems.push(`minimap Off: it shows on foot (alpha ${s.motion.minimap.alpha})`);
  await S.shot('hud_settings_compass_on');
  out.savedGroups = groupsSaved();
  out.hudSettings = { settings: s.settings, applied: s.applied, write: s.write };
  S.log('state().progress.settings.hud.groups before the relaunch', out.savedGroups);
  S.log("hud('settings') before the relaunch", out.hudSettings);
  if (!out.savedGroups || out.savedGroups.minimap !== 'off' || out.savedGroups.compass !== 'on') problems.push(`the profile does not hold the choices (${JSON.stringify(out.savedGroups)})`);
  return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
}

// ---- part after: the choices held
const rl = window.__relaunch || null;
if (!rl) return S.failed('no relaunch summary (window.__relaunch): part after runs after a relaunch step');
let s = await settings();
// the settings the quit left (the relaunch step reads state().progress.settings at the quit)
out.before = rl.quitSettings && rl.quitSettings.hud ? { savedGroups: rl.quitSettings.hud.groups, atQuit: rl.quitSettings.hud } : null;
out.savedGroups = groupsSaved();
out.hudSettings = { settings: s.settings, applied: s.applied, loaded: s.loaded };
S.log('state().progress.settings.hud.groups before the relaunch', out.before && out.before.savedGroups);
const sorted = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, o[k]]));
if (!out.before || sorted(out.before.savedGroups) !== sorted(out.savedGroups)) problems.push(`the saved groups differ: before ${JSON.stringify(out.before && out.before.savedGroups)}, after ${JSON.stringify(out.savedGroups)}`);
S.log('state().progress.settings.hud.groups after the relaunch', out.savedGroups);
S.log("hud('settings') after the relaunch", out.hudSettings);
S.log('relaunch times', { quitMs: rl.quitMs, readyMs: rl.readyMs, controlMs: rl.controlMs });
if (!out.savedGroups || out.savedGroups.minimap !== 'off' || out.savedGroups.compass !== 'on') problems.push(`the profile lost the choices (${JSON.stringify(out.savedGroups)})`);
if (s.settings.source !== 'saved' || s.applied.modes.minimap !== 'off' || s.applied.modes.compass !== 'on') problems.push(`the HUD does not run with them (${JSON.stringify(s.applied.modes)}, ${s.settings.source})`);
await S.waitSim(10.0);
s = await settings();
out.held = { mode: st().player.mode, minimap: s.motion.minimap.alpha, compass: s.motion.compass.alpha };
if (s.motion.minimap.alpha > 0 || !(s.motion.compass.alpha > 0.99)) problems.push(`after 10 s: minimap alpha ${s.motion.minimap.alpha} (want 0), compass ${s.motion.compass.alpha} (want 1)`);
await S.shot('hud_settings_continue');

// a caption enters through the motion module: its slide over 1 s from the line's start (shots on the way when asked)
async function captionEnter(id, shots) {
  const say = await D.hud('say', { set: 'givers', id, prio: 'talk' });
  if (!say || say.played !== 1) problems.push(`hud('say', ${id}) gave ${JSON.stringify(say)}`);
  const t0 = D.clock().t;
  let maxSlide = 0;
  let maxAlpha = 0;
  const slides = [];
  let n = 0;
  let k = 0;
  while (D.clock().t - t0 < 1.0) {
    const m = (await settings()).motion.subtitles;
    maxSlide = Math.max(maxSlide, m.slide);
    maxAlpha = Math.max(maxAlpha, m.alpha);
    if (n < 40) slides.push(m.slide);
    n++;
    if (shots && k < 6 && D.clock().t - t0 >= k * 0.15) {
      await S.shot(`hud_settings_reduced_f${k}`);
      k++;
    }
    await S.frames(1);
  }
  return { id, maxSlide, maxAlpha, frames: n, shots: k, slides };
}
async function captionGone() {
  const c0 = D.clock().t;
  while ((await D.hud('subs')).visible && D.clock().t - c0 < 15) await S.waitSim(0.25);
  await S.waitSim(0.5);
}
// control: with reduced motion off the caption slides in
out.control = await captionEnter('giv_elder_010', false);
if (!(out.control.maxSlide > 1)) problems.push(`control: the caption did not slide with reduced motion off (max ${out.control.maxSlide} px)`);
await captionGone();
await openPage();
for (let i = 0; i < 10; i++) await key('Down');
await key('Right');
await key('Down');
await key('Right');
await S.frames(2);
out.page2 = { sel: st().pause.hudPage.selId };
await closeMenu();
s = await settings();
if (s.settings.subtitleSize !== 'large' || !s.settings.reducedMotion) problems.push(`the page did not set Large and reduced motion (${JSON.stringify(s.settings)})`);
out.reduced = await captionEnter('giv_elder_020', true);
if (out.reduced.maxSlide !== 0) problems.push(`reduced motion: the caption slid ${out.reduced.maxSlide} px`);
if (!(out.reduced.maxAlpha > 0.99)) problems.push(`reduced motion: the caption did not come in within 1 s (alpha ${out.reduced.maxAlpha})`);
const subs = await D.hud('subs');
const px = subs && subs.rows.length ? subs.rows[subs.rows.length - 1].px : 0;
out.caption = { px, sizeK: subs.sizeK, rows: subs.lineRows, rect: subs.rect, text: subs.text, inCentreThird: subs.rect && subs.rect[1] < 720 };
if (!(px >= 29 && px <= 31)) problems.push(`the Large caption is ${px} px (want 30, 1.3 times 23)`);
await S.shot('hud_settings_caption_large');
await S.shot('hud_settings_reduced');
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
