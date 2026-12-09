// P2-1073 (GAMEPLAY_TRACK.md GP-10): the talk giver at the M01 auto stand (spawn pin pd01_auto_stand), real inputs
// only. The stand elder (Chacha) gives DRV0 by talk (DRV0 stands in for M01 until M01 has its data).
// 1. Markers for the driver: the minimap (in the auto) shows the elder's marker and not the cop's test giver (COP0);
//    the map screen (M) lists the driver's giver only. Shot gp_giver_map.
// 2. F gets out, the player walks to the elder: inside the ring the prompt reads "E Talk" (shot gp_giver_ring).
// 3. E plays the five giver lines (talk priority, subtitles; shot gp_giver_talking) and DRV0 starts within 1 s of sim
//    after the last line ends (events dialogue:end and mission:start), its start card shows (shot gp_giver_start).
// No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
async function giv(pred, { sim, label }) {
  const c0 = D.clock().t;
  for (;;) {
    const g = await D.hud('givers');
    if (pred(g)) return g;
    if (D.clock().t - c0 > sim) throw new Error(`${label}: not true after ${sim} s of sim (${JSON.stringify(g).slice(0, 600)})`);
    await S.frames(1);
  }
}
// ---- 1. the driver's markers
let g = await giv((x) => x.givers.length > 0 && x.givers[0].grounded && x.givers[0].body === 'crowd', { sim: 25, label: 'the elder stands on the ground on a crowd body' });
out.start = { lead: g.lead, offers: g.offers, givers: g.givers, auto: st().player.pos };
if (g.lead !== 'driver') problems.push(`the lead is ${g.lead} (want driver)`);
if (!(g.offers.length === 1 && g.offers[0].id === 'DRV0' && g.offers[0].kind === 'talk')) problems.push(`offers ${JSON.stringify(g.offers)} (want DRV0 by talk only)`);
const elder = g.givers.find((x) => x.mission === 'DRV0');
let h = await D.hud('info');
for (let k = 0; k < 60 && !(h.elements.minimap.value.givers || []).length; k++) { await S.frames(1); h = await D.hud('info'); }
const mmIds = (h.elements.minimap.value.givers || []).map((x) => x.id);
out.minimap = { visible: h.elements.minimap.visible, givers: h.elements.minimap.value.givers };
if (!(mmIds.length === 1 && mmIds[0] === 'DRV0')) problems.push(`the minimap giver markers are ${JSON.stringify(mmIds)} (want DRV0 only, no COP0)`);
await key('M');
let m = await D.hud('map');
for (let k = 0; k < 30 && !m.open; k++) { await S.frames(1); m = await D.hud('map'); }
await S.frames(2);
m = await D.hud('map');
const mapIds = (m.markers.missions || []).flatMap((x) => x.ids);
out.map = { open: m.open, lead: m.lead, counts: m.counts, ids: mapIds };
if (!(m.open && m.counts.missions === 1 && mapIds.length === 1 && mapIds[0] === 'DRV0')) problems.push(`the map screen givers are ${JSON.stringify(mapIds)} (want DRV0 only)`);
await S.shot('gp_giver_map');
await key('M');
for (let k = 0; k < 30 && (await D.hud('map')).open; k++) await S.frames(1);
// ---- 2. out and into the ring
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.waitSim(0.8);
const me = st().player.pos;
const e = elder.pos;
const dx = me[0] - e[0];
const dz = me[2] - e[2];
const dl = Math.hypot(dx, dz) || 1;
const to = [e[0] + (dx / dl) * 1.8, me[1], e[2] + (dz / dl) * 1.8];
out.walk = { from: me, to, elder: e, distM: +dl.toFixed(2) };
await S.walk([me, to], { gait: 'walk', label: 'walk to the elder', maxOffM: 2.5 });
await S.waitSim(0.5);
g = await giv((x) => x.inRing === 'DRV0', { sim: 3, label: 'the player is in the elder\'s ring' });
h = await D.hud('info');
for (let k = 0; k < 30 && !h.elements.prompt.visible; k++) { await S.frames(1); h = await D.hud('info'); }
out.ring = { inRing: g.inRing, prompt: h.elements.prompt.text, promptValue: h.elements.prompt.value, player: st().player.pos };
if (!/^E Talk/.test(h.elements.prompt.text)) problems.push(`the prompt in the ring reads "${h.elements.prompt.text}" (want E Talk)`);
await S.shot('gp_giver_ring');
// ---- 3. E: the lines, then DRV0
const ev0 = D.events().length;
await S.press('interact', 1, 0.1);
g = await giv((x) => x.model.talk && x.model.talk.mission === 'DRV0', { sim: 1, label: 'E begins the talk' });
await S.waitSim(4.5);
const subs = await D.hud('subs');
out.talking = { subtitle: subs.id, speaker: subs.speaker, rows: subs.rows && subs.rows.map((r) => r.text) };
if (!subs.visible) problems.push('no subtitle while the elder talks');
await S.shot('gp_giver_talking');
await S.until(() => D.events().slice(ev0).some((x) => x.type === 'mission:start'), { sim: 32, label: 'DRV0 starts after the talk' });
const evs = D.events().slice(ev0);
const lines = evs.filter((x) => x.type === 'dialogue:line').map((x) => ({ id: x.data.id, t: +x.t.toFixed(3) }));
const ends = evs.filter((x) => x.type === 'dialogue:end');
const startEv = evs.find((x) => x.type === 'mission:start');
const lastEnd = ends.filter((x) => x.t <= startEv.t + 1e-6).pop();
out.talk = { lines, lastEndT: lastEnd && +lastEnd.t.toFixed(3), startT: +startEv.t.toFixed(3), mission: startEv.data && startEv.data.id,
  gapS: lastEnd ? +(startEv.t - lastEnd.t).toFixed(3) : null, giverEvents: evs.filter((x) => x.type.startsWith('giver:')).map((x) => x.type) };
const want = ['giv_elder_010', 'giv_elder_020', 'giv_elder_030', 'giv_elder_040', 'giv_elder_050'];
if (JSON.stringify(lines.map((x) => x.id)) !== JSON.stringify(want)) problems.push(`the giver lines played ${JSON.stringify(lines.map((x) => x.id))}`);
if (!lastEnd || !(startEv.t - lastEnd.t <= 1.0)) problems.push(`DRV0 started ${out.talk.gapS} s after the last line (want within 1 s)`);
if (st().mission == null || st().mission.id !== 'DRV0') problems.push(`the mission is ${JSON.stringify(st().mission && st().mission.id)} (want DRV0)`);
await S.frames(3);
const card = st().mission && st().mission.card;
out.card = card && { kind: card.kind, visible: card.visible, title: card.title };
if (!(card && card.visible && card.kind === 'start')) problems.push(`no start card after the talk (${JSON.stringify(out.card)})`);
await S.shot('gp_giver_start');
g = await D.hud('givers');
out.after = { offers: g.offers, givers: g.givers.length, markers: g.markers };
if (g.markers.length !== 0) problems.push(`giver markers still show during the mission (${JSON.stringify(g.markers)})`);
S.log('giver_talk', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ gapS: out.talk.gapS, lines: out.talk.lines.length, minimap: mmIds, map: mapIds,
  prompt: out.ring.prompt, elder: elder.pos, body: elder.body });
