// P2-1073 (GAMEPLAY_TRACK.md GP-10): the phone giver. From the M01 auto stand DRV0 starts through mission('start') and
// is driven to its drop zone with real inputs (as gp_mission_drv0.js). While the pass card shows no text card shows;
// Enter closes the pass card and Chacha's first text shows top right within 5 s of sim of the pass (shot
// gp_giver_text), stays 6 s, the second text follows; Y (phone_reply) on it starts the next test mission DRV1, the
// text card fades out as DRV1's start card shows (within 12 frames) and stays off while it shows (shot gp_giver_reply).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const card = () => (ms() && ms().card) || {};
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
async function routeOf(objective) {
  await S.until(() => ms() && ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 1.5, label: `the GPS route of objective ${objective + 1}` });
  return (await D.gps('info')).route.points;
}
const r = await D.mission('start', 'DRV0');
if (!r || r.id !== 'DRV0') return S.failed(`mission('start', 'DRV0') gave ${JSON.stringify(r)}`);
await S.until(() => ms() && ms().goal !== '', { sim: 5, label: 'the goal is set' });
await S.drive(await routeOf(0), { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, stop: false, label: 'DRV0 to the first marker' });
await S.until(() => ms() && ms().objective === 1, { sim: 8, label: 'the first objective completes' });
await S.drive(await routeOf(1), { kmh: 28, minKmh: 10, maxOffM: 8, stuckS: 8, label: 'DRV0 to the drop zone' });
await S.until(() => ms() && ms().done, { sim: 6, label: 'DRV0 passes' });
const tDone = D.events().filter((e) => e.type === 'mission:done').pop();
// the pass card: no text card under it
let g;
let textUnderPass = 0;
for (let k = 0; k < 90; k++) {
  await S.frames(1);
  g = await D.hud('givers');
  if (card().visible && g.card.visible) textUnderPass++;
}
out.pass = { cardKind: card().kind, cardVisible: card().visible, textUnderPass, offers: g.offers };
if (textUnderPass > 0) problems.push(`a text card showed over the pass card in ${textUnderPass} frames`);
// P2-1076: the elder's M01 (talk) stays offered beside it; the phone offers are DRV1 only
const phoneOffers = g.offers.filter((o) => o.kind === 'phone');
if (!(phoneOffers.length === 1 && phoneOffers[0].id === 'DRV1')) problems.push(`after DRV0 the phone offers are ${JSON.stringify(g.offers)} (want DRV1 by phone)`);
await key('Enter');
for (let k = 0; k < 60 && card().visible; k++) await S.frames(1);
const tClosed = D.clock().t;
// the first text
for (let k = 0; k < 1200; k++) {
  g = await D.hud('givers');
  if (g.card.visible) break;
  await S.frames(1);
}
const tText = D.clock().t;
out.text1 = { card: g.card, model: g.model, afterPassS: tDone ? +(tText - tDone.t).toFixed(3) : null, afterCloseS: +(tText - tClosed).toFixed(3) };
if (!g.card.visible) return S.failed('no text card after DRV0', out);
if (!(tDone && tText - tDone.t <= 5.0)) problems.push(`the text came ${out.text1.afterPassS} s of sim after the pass (want within 5)`);
if (g.model.showing.id !== 'giv_m02_text_010') problems.push(`the first text is ${g.model.showing.id}`);
if (!(g.card.rect[0] + g.card.rect[2] > 1920 * 0.6 && g.card.rect[1] < 1080 * 0.3)) problems.push(`the text card is not top right (${g.card.rect})`);
if (!/^Y Reply/.test(g.card.reply)) problems.push(`the reply hint reads "${g.card.reply}"`);
await S.waitSim(1.0);
await S.shot('gp_giver_text');
// it stays 6 s, then the second text
const e0 = D.events().length;
await S.until(() => D.events().slice(e0).some((e) => e.type === 'phone:text'), { sim: 8, label: 'the second text follows' });
const texts = D.events().filter((e) => e.type === 'phone:text').slice(-2);
out.texts = texts.map((e) => ({ id: e.data.id, t: +e.t.toFixed(3) }));
const stayS = texts.length === 2 ? texts[1].t - texts[0].t : null;
out.stayS = stayS && +stayS.toFixed(3);
if (!(stayS != null && Math.abs(stayS - 6.0) <= 0.1)) problems.push(`the first text stayed ${out.stayS} s (want 6)`);
await S.waitSim(1.0);
// Y on the second text starts DRV1
const e1 = D.events().length;
await S.press('phone_reply', 1, 0.1);
await S.until(() => ms() && ms().id === 'DRV1' && ms().state === 'running', { sim: 2, label: 'Y starts DRV1' });
// the text card fades out as the start card comes in (P2-1099 hud_motion: nothing pops), so it may still be drawn for
// the fade's first frames; after FADE_FRAMES it must be gone while the start card shows
const FADE_FRAMES = 12;
let overStart = 0;
let fadeFrames = 0;
let startSeen = 0;
for (let k = 0; k < 60; k++) {
  g = await D.hud('givers');
  if (card().visible) startSeen++;
  if (card().visible && g.card.visible) { if (startSeen <= FADE_FRAMES) fadeFrames++; else overStart++; }
  await S.frames(1);
}
const evs = D.events().slice(e1).map((e) => e.type).filter((t) => /^(phone|giver|mission):/.test(t));
out.reply = { events: evs, mission: ms().id, startSeen, overStart, fadeFrames, lastStart: g.lastStart, queued: g.model.queued };
if (!evs.includes('phone:reply') || g.lastStart.via !== 'phone' || g.lastStart.mission !== 'DRV1') problems.push(`the reply did not start DRV1 by phone (${JSON.stringify(out.reply)})`);
if (startSeen === 0) problems.push('no start card for DRV1');
if (overStart > 0) problems.push(`a text card showed over the start card in ${overStart} frames after its fade (${fadeFrames} fade frames)`);
await S.shot('gp_giver_reply');
S.log('giver_phone', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ afterPassS: out.text1.afterPassS, stayS: out.stayS, reply: out.reply.events, mission: out.reply.mission });
