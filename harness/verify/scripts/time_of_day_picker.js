// P2-319: the time of day picker (game/ui/pause_menu.gd, game/core/time_presets.gd), driven with real keys only
// (fly('key'): Input.parse_input_event, the keyboard path). The player stays where the spawn pin put it (the auto stand
// at the Red Fort crossing, pd01_auto_stand); no position or flag writes. The shots look from eye height (1.7 m) on
// the crossing west into the Chandni Chowk mouth (the city_night_chandni view night_pd01_crossing_chowk).
// 1. L in play steps from the running 15:00 clock to evening, then night, dawn, morning and afternoon: each pick pins
//    the day clock at the preset hour, the look relights in place to it (state().time.lookHour), the night share and
//    the street lamps follow (full night and lamps lit at 22:00, no lamp or night light by day). Shots tod_<preset>.
// 2. Esc opens the pause menu (the sim is held), its controls help lists L and Esc; 1 picks dawn, Right morning, Left
//    dawn again, 4 evening; P closes it and the sim runs again. Shots tod_menu_open, tod_note.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEW = P.view || { pos: [1333.6, 217.9, -4303.8], target: [1293.7, 217.4, -4306.6] };
const HOURS = { dawn: 6, morning: 9, afternoon: 14, evening: 18.5, night: 22 };
const problems = [];
const out = { presets: {}, menu: {} };
const st = () => D.state();
const key = (k) => D.fly('key', { key: k });
const near = (a, b, e = 1 / 60) => Math.abs(a - b) <= e;

await S.until(() => st().world && st().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.until(() => st().world.queue.attach === 0 && st().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
let pz = st().pause;
if (!pz) return S.failed('state().pause is missing: the PauseMenu autoload did not load');
out.start = { clock: st().time.clock, pinned: st().time.pinned, preset: pz.preset };
if (st().time.pinned) problems.push('the day clock is pinned at the start (no --time or --light was asked)');

// ---- 1. L in play
await D.setCamera({ pos: VIEW.pos, target: VIEW.target });
const order = [];
for (let n = 0; n < 5; n++) {
  const before = st().pause.picks;
  await key('L');
  await S.frames(2);
  pz = st().pause;
  if (pz.picks !== before + 1) { problems.push(`L press ${n + 1} picked nothing (picks ${pz.picks})`); continue; }
  const id = pz.preset;
  order.push(id);
  if (n === 0 && !/Time of day:/.test(pz.note)) problems.push(`no note after L: "${pz.note}"`);
  if (n === 0) { await S.shot('tod_note'); }
  await D.hud(false);
  await S.waitSim(P.settle ?? 1.5); // the dressing lamps relight on their own beat (dressing.gd RELIGHT_S)
  const t = st().time;
  const live = t.live || {};
  const dress = (st().world && st().world.dressing) || {};
  const rec = { clock: t.clock, hour: t.hour, pinned: t.pinned, lookHour: t.lookHour, night: live.night, windowShare: live.windowShare,
    nightLightsOn: live.nightLightsOn, streetLamps: live.streetLamps, dressingLights: dress.lights };
  out.presets[id] = rec;
  S.log(`TOD ${id}: ${JSON.stringify(rec)}`);
  if (!(id in HOURS)) problems.push(`L press ${n + 1}: preset "${id}" is not one of the five`);
  else {
    if (!near(t.hour, HOURS[id])) problems.push(`${id}: day clock at ${t.clock}, not the preset hour`);
    if (!t.pinned) problems.push(`${id}: the day clock is not pinned after a pick`);
    if (t.lookHour == null || !near(t.lookHour, HOURS[id])) problems.push(`${id}: the look did not relight to the hour (lookHour ${t.lookHour})`);
  }
  if (id === 'night') {
    if (!(live.night >= 0.99)) problems.push(`night: the light's night share is ${live.night}`);
    if (!(dress.lights > 0)) problems.push(`night: no street lamp light is lit (dressing lights ${dress.lights})`);
  }
  // by day no lamp is lit; the afternoon is full day on the curve (09:00 still carries part of the dawn key's night
  // share, 0.19: the day curve has no morning key, day_cycle.gd KEYS, but nothing that share drives is lit)
  if (id === 'afternoon' || id === 'morning') {
    if (dress.lights > 0) problems.push(`${id}: ${dress.lights} street lamp lights are lit by day`);
    if (live.nightLightsOn > 0) problems.push(`${id}: ${live.nightLightsOn} night lights are on by day`);
  }
  if (id === 'afternoon' && !(live.night <= 0.05)) problems.push(`afternoon: the light's night share is ${live.night}`);
  await S.shot(`tod_${id}`);
  await D.hud(true);
}
out.order = order;
if (order.join(',') !== 'evening,night,dawn,morning,afternoon') problems.push(`L from the 15:00 start went ${order.join(', ')} (expected evening, night, dawn, morning, afternoon)`);

// ---- 2. the pause menu
await D.setCamera(null);
await key('Escape');
await S.frames(3);
pz = st().pause;
if (!pz.open) problems.push('Escape did not open the pause menu');
if (!pz.held) problems.push('the pause menu did not hold the sim');
const help = (pz.help || []).join(' | ');
out.menu.help = pz.help;
if (!/\bL next time of day\b/.test(help)) problems.push(`the controls help does not list L: ${help}`);
if (!/Escape or P this menu/.test(help)) problems.push(`the controls help does not list the menu key: ${help}`);
const steps = [['1', 'dawn'], ['Right', 'morning'], ['Left', 'dawn'], ['4', 'evening']];
for (const [k, want] of steps) {
  await key(k);
  await S.frames(3);
  pz = st().pause;
  if (pz.preset !== want) problems.push(`menu key ${k}: preset ${pz.preset}, expected ${want}`);
  if (!pz.open) problems.push(`menu key ${k} closed the menu`);
}
const t0 = D.hold().t;
await S.frames(10);
const h1 = D.hold();
if (!h1.paused || h1.t !== t0) problems.push(`the sim ran while the menu was open (t ${t0} to ${h1.t}, paused ${h1.paused})`);
await S.frames(4);
await S.shot('tod_menu_open');
await key('P');
await S.frames(3);
pz = st().pause;
if (pz.open) problems.push('P did not close the pause menu');
await S.waitSim(0.5);
const h2 = D.hold();
if (h2.paused || !(h2.t > t0)) problems.push(`the sim stayed held after the menu closed (t ${h2.t}, paused ${h2.paused})`);
out.menu.final = { preset: pz.preset, picks: pz.picks, heldT: t0, afterT: h2.t };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
