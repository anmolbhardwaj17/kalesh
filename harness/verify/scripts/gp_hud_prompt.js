// P2-1067 (GAMEPLAY_TRACK.md GP-4): the grey HUD on foot at the M01 auto stand (spawn pin pd01_auto_stand), 1920x1080,
// with real inputs only. F gets the player out of the auto; standing by its door (within the 2.6 m reach F gets in
// at, so within 3 m) the prompt "F Get in" sits on the auto (shot gp_hud_prompt). Walking back along the auto to about
// 4 m from its door the prompt goes and a dot stays on it (within 6 m, shot gp_hud_dot); at about 9 m the dot goes too.
// Escape opens the pause menu: the HUD hides (shot gp_hud_paused); closing it shows the HUD again.
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const hud = () => D.hud('info');
const key = (k) => D.fly('key', { key: k });
async function waitHud(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const i = await hud();
    if (pred(i)) return i;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(i.elements).slice(0, 400)})`);
    await S.frames(1);
  }
}
const problems = [];
const out = {};
const car = st().player;
out.auto = { pos: car.pos, heading: car.heading, vehicle: car.vehicle };
// get out with F
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
let h = await waitHud((i) => i.elements.prompt.visible, { sim: 2, label: 'the prompt on the auto' });
const p = h.elements.prompt;
out.prompt = { text: p.text, value: p.value, rect: p.rect, dots: h.elements.dots.items };
if (!(p.value.distM <= 3)) problems.push(`the prompt shows at ${p.value.distM} m (want within 3)`);
if (p.value.at !== 'object') problems.push(`the prompt is not on the auto (at ${p.value.at})`);
if (!/^F Get in/.test(p.text)) problems.push(`the prompt reads "${p.text}" (want F Get in)`);
if (!(p.value.verbs.length >= 1 && p.value.verbs.length <= 2)) problems.push(`${p.value.verbs.length} verbs on the prompt`);
const autoId = p.value.id;
if (h.hidden !== '' || !h.visible) problems.push(`the HUD is hidden on foot (${h.hidden})`);
if (h.elements.speed.visible) problems.push('the speed shows on foot');
await S.shot('gp_hud_prompt');
// walk back along the auto: about 4 m from the door (facing it again), then about 9 m
const me = st().player.pos;
const hd = car.heading;
const back = [-Math.sin(hd), 0, Math.cos(hd)];
const at = (m) => [me[0] + back[0] * m, me[1], me[2] + back[2] * m];
await S.walk([me, at(4.2)], { gait: 'walk', label: 'walk 4 m back along the auto', maxOffM: 2.5 });
// walking away turned the on-foot camera away from the auto: the look keys turn it back, as a player looks round
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const c0 = D.clock().t;
for (;;) {
  const s0 = st();
  const cd = s0.camera ? s0.camera.dir : [0, 0, -1];
  const err = wrap(Math.atan2(car.pos[0] - s0.player.pos[0], -(car.pos[2] - s0.player.pos[2])) - Math.atan2(cd[0], -cd[2]));
  if (Math.abs(err) < 0.08) break;
  if (D.clock().t - c0 > 6) { problems.push(`the camera did not turn to the auto (${err.toFixed(2)} rad left)`); break; }
  D.input('look_x', Math.max(-1, Math.min(1, err * 1.5)));
  await S.frames(1);
}
D.input('look_x', 0);
await S.waitSim(0.5);
h = await hud();
const dotAuto = h.elements.dots.items.find((i) => i.id === autoId);
out.dot = { prompt: h.elements.prompt.visible, dot: dotAuto, dots: h.elements.dots.value };
if (h.elements.prompt.visible && h.elements.prompt.value.id === autoId) problems.push(`the prompt still shows at ${h.elements.prompt.value.distM} m`);
if (!dotAuto || !(dotAuto.distM > 3 && dotAuto.distM <= 6)) problems.push(`no dot on the auto between 3 and 6 m: ${JSON.stringify(h.elements.dots)}`);
if (!(h.elements.dots.value >= 1)) problems.push('no dot drawn on screen');
await S.shot('gp_hud_dot');
await S.walk([at(4.2), at(9.5)], { gait: 'walk', label: 'walk on to 9 m', maxOffM: 2.5 });
await S.waitSim(0.5);
h = await hud();
const far = h.elements.dots.items.find((i) => i.id === autoId);
out.far = { dots: h.elements.dots.items };
if (far) problems.push(`a dot on the auto at ${far.distM} m (want none past 6)`);
// pause hides the HUD
await key('Escape');
await S.frames(3);
h = await hud();
out.paused = { open: st().pause && st().pause.open, visible: h.visible, hidden: h.hidden };
if (!(st().pause && st().pause.open)) problems.push('Escape did not open the pause menu');
if (h.visible || h.hidden !== 'pause') problems.push(`the HUD shows on pause (${h.hidden})`);
await S.frames(2);
await S.shot('gp_hud_paused');
await key('Escape');
await S.frames(3);
h = await hud();
out.resumed = { visible: h.visible, hidden: h.hidden };
if (!h.visible) problems.push(`the HUD did not come back after the pause (${h.hidden})`);
S.log('hud_prompt', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ promptDistM: out.prompt.value.distM, prompt: out.prompt.text, dotDistM: out.dot.dot.distM, paused: out.paused });
