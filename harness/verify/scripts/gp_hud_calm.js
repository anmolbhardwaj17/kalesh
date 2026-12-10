// P2-1099 (harness/design/HUD_GTA6_REFERENCE.md section 6): the HUD stays calm, at the M01 auto stand (spawn pin
// pd01_auto_stand), 1920x1080, real inputs only (no demo, no mission, no target). F gets out, the player walks about
// 10 m back along the auto, stands 10 s with no input, walks back and drives off (about 30 s of sim in all).
// Over the whole run: 0 pops (no group's alpha changes by more than 0.5 in one sim step: hud('info').motion.pops,
// counted by the motion module every step). Standing on foot with no mission and no target, 10 s after the last
// input at most 2 groups are visible (hud('info').visibleGroups; shot gp_hud_calm_foot).
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const hud = () => D.hud('info');
const problems = [];
const out = { samples: [] };
let h = await hud();
if (h.mode !== 'vehicle') return S.failed(`not in the auto at the stand (${h.mode})`);
await D.hud('demo', { resetPops: true });
const t0 = D.clock().t;
const sample = async (label) => {
  const i = await hud();
  out.samples.push({ label, t: +(D.clock().t - t0).toFixed(2), mode: i.mode, visible: i.visibleGroups, pops: i.motion.pops, maxStep: i.motion.maxStep });
  return i;
};
const car = st().player;
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
await sample('out');
const me = st().player.pos;
const hd = car.heading;
const back = [-Math.sin(hd), 0, Math.cos(hd)];
const at = (m) => [me[0] + back[0] * m, me[1], me[2] + back[2] * m];
await S.walk([me, at(10)], { gait: 'walk', label: 'walk 10 m back along the auto', maxOffM: 2.5 });
await sample('walked');
// 10 s with no input
await S.waitSim(10.0);
h = await sample('calm 10 s');
out.calm = { visible: h.visibleGroups, minimap: h.groups.minimap.alpha, vitals: h.groups.vitals.alpha, prompt: h.elements.prompt.visible,
  mission: !!(st().mission && st().mission.id), target: h.elements.minimap.value.target };
if (h.mode !== 'foot') problems.push(`not on foot at the calm check (${h.mode})`);
if (h.elements.minimap.value.target) problems.push(`a GPS target is set (${h.elements.minimap.value.target})`);
if (!(h.visibleGroups.length <= 2)) problems.push(`${h.visibleGroups.length} groups visible 10 s after the last input (${h.visibleGroups.join(', ')}; want 2 or fewer)`);
await S.shot('gp_hud_calm_foot');
// walk back and drive off
await S.walk([at(10), me], { gait: 'walk', label: 'walk back to the auto', maxOffM: 2.5 });
await S.waitSim(0.3);
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'vehicle', { sim: 6, label: 'in the auto after F' });
await sample('in');
D.input('throttle', 0.35);
await S.waitSim(4.0);
h = await sample('driving');
await S.shot('gp_hud_calm_drive');
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.4, { sim: 8, label: 'the auto stops' });
D.input('brake', 0);
h = await sample('end');
out.simS = +(D.clock().t - t0).toFixed(2);
out.pops = h.motion.pops;
out.maxStep = h.motion.maxStep;
out.groups = Object.fromEntries(Object.entries(h.groups).map(([n, g]) => [n, { moves: g.moves, pops: g.pops, maxStep: g.maxStep }]));
if (h.motion.pops !== 0) problems.push(`${h.motion.pops} pops (largest alpha step ${h.motion.maxStep}): ${JSON.stringify(out.groups)}`);
if (!(out.simS >= 25)) problems.push(`the run was ${out.simS} s of sim (want about 30)`);
S.log('hud_calm', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ pops: out.pops, maxStep: out.maxStep, simS: out.simS, calmVisible: out.calm.visible });
