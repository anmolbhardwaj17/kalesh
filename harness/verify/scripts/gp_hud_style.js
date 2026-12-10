// P2-1116 (gameplay lane, owner direction 2026-12-10): the HUD look kit sheet over the golden street at the M01 auto
// stand (spawn pin pd01_auto_stand), 1920x1080. hud(false) hides the grey HUD (display only) and hud('style', {sheet})
// lays every text style and icon of game/ui/hud/hud_style.gd where the final HUD holds them. Checks: 3 OFL fonts and 17
// icons load; every text is 15 px or more with no panel behind it; prompts and labels in capitals, the caption not.
// The day shot (time=15), then the real L key (time_cycle, the pause menu's next time of day) twice: evening 18:30
// and night 22:00. The frosted panel follows the hour: luminance 0.6 to 0.8 by day, 0.12 to 0.25 at night with blue
// above red above green, between them at dusk. Shots gp_hud_style_day, gp_hud_style_dusk, gp_hud_style_night (the
// sheet tool harness/bin/hudsheet.mjs puts them beside the owner's reference crops). No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const problems = [];
const out = {};
const key = (k) => D.fly('key', { key: k });

D.hud(false);
let r = await D.hud('style', { sheet: true });
await S.frames(3);
r = await D.hud('style');
out.fonts = r.fonts.map((f) => `${f.role}:${f.family}:${f.loaded}`);
out.icons = r.icons.filter((i) => i.loaded).length;
if (r.fonts.length !== 3 || !r.fonts.every((f) => f.loaded)) problems.push(`fonts ${JSON.stringify(r.fonts)}`);
if (r.icons.length !== 17 || out.icons !== 17) problems.push(`icons loaded ${out.icons} of ${r.icons.length}`);
const sh = r.sheet;
if (!sh || !sh.on) return S.failed(`the sheet did not show: ${JSON.stringify(r).slice(0, 300)}`);
out.texts = sh.texts.map((t) => ({ style: t.style, text: t.text, px: t.px, upper: t.upper }));
const styles = new Set(sh.texts.map((t) => t.style));
for (const s of ['caption', 'prompt', 'label', 'readout', 'numerals', 'numerals_dim']) if (!styles.has(s)) problems.push(`no ${s} text on the sheet`);
for (const t of sh.texts) {
  if (t.panel) problems.push(`a panel behind "${t.text}"`);
  if (!(t.px >= 15)) problems.push(`"${t.text}" is ${t.px} px`);
  if ((t.style === 'prompt' || t.style === 'label') !== t.upper) problems.push(`"${t.text}" (${t.style}) capitals ${t.upper}`);
}
const ids = new Set(sh.icons.filter((i) => i.drawn).map((i) => i.id));
out.iconsOnSheet = ids.size;
for (const i of r.icons) if (!ids.has(i.id) && !/^pad_(east|west|north)$/.test(i.id)) problems.push(`icon ${i.id} not on the sheet`);
for (const i of sh.icons) if (!(Math.min(i.rect[2], i.rect[3]) >= 17.5 && Math.max(i.rect[2], i.rect[3]) <= 193)) problems.push(`icon ${i.id} drawn at ${i.rect}`);

async function at(label, lo, hi) {
  const h = D.state().time.hour;
  const s = await D.hud('style');
  const p = s.sheet.panel;
  out[label] = { hour: h, clock: D.state().time.clock, luminance: +p.luminance.toFixed(3), rgba: p.rgba.map((v) => +v.toFixed(3)), kit: +s.tint.luminance.toFixed(3) };
  if (!(p.luminance >= lo && p.luminance <= hi)) problems.push(`${label}: panel luminance ${p.luminance.toFixed(3)} at ${h} (want ${lo} to ${hi})`);
  await S.shot(`gp_hud_style_${label}`);
  return p;
}
await S.frames(2);
await at('day', 0.6, 0.8);
// L: the next time of day (a real key; the pause menu picks the preset and pins the clock)
await key('L');
await S.until(() => Math.abs(D.state().time.hour - 18.5) < 0.01, { sim: 3, label: 'L steps to the evening' });
await S.waitSim(3.0); // the time note fades after 2.5 s
await at('dusk', 0.25, 0.6);
await key('L');
await S.until(() => Math.abs(D.state().time.hour - 22.0) < 0.01, { sim: 3, label: 'L steps to the night' });
await S.waitSim(3.0);
const n = await at('night', 0.12, 0.25);
if (!(n.rgba[2] > n.rgba[0] && n.rgba[0] > n.rgba[1])) problems.push(`the night panel is not navy violet: ${n.rgba}`);
await D.hud('style', { sheet: false });
D.hud(true);
await S.frames(2);
r = await D.hud('style');
if (r.sheet.on) problems.push('the sheet stays after sheet false');
S.log('hud_style', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ fonts: out.fonts, icons: out.icons, day: out.day, dusk: out.dusk, night: out.night });
