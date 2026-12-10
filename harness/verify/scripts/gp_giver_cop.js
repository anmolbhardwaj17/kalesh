// P2-1073 (GAMEPLAY_TRACK.md GP-10): the giver markers follow the lead. Playing the cop (--lead=meera) at the M01 auto
// stand, the minimap (in the vehicle) and the map screen (M) show the cop's test giver COP0 only, never the driver's
// elder (M01, P2-1076). Shot gp_giver_cop_map. Real inputs only; no position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.waitSim(2.0);
const key = (k) => D.fly('key', { key: k });
const problems = [];
const out = {};
let g = await D.hud('givers');
for (let k = 0; k < 600 && !(g.givers.length > 0 && g.givers[0].grounded); k++) { await S.frames(1); g = await D.hud('givers'); }
out.givers = { lead: g.lead, offers: g.offers, markers: g.markers, givers: g.givers };
if (g.lead !== 'cop') problems.push(`the lead is ${g.lead} (want cop)`);
if (!(g.offers.length === 1 && g.offers[0].id === 'COP0')) problems.push(`the cop is offered ${JSON.stringify(g.offers)} (want COP0 only)`);
let h = await D.hud('info');
for (let k = 0; k < 60 && !(h.elements.minimap.value.givers || []).length; k++) { await S.frames(1); h = await D.hud('info'); }
const mmIds = (h.elements.minimap.value.givers || []).map((x) => x.id);
out.minimap = { visible: h.elements.minimap.visible, givers: h.elements.minimap.value.givers };
if (!(mmIds.length === 1 && mmIds[0] === 'COP0')) problems.push(`the cop's minimap giver markers are ${JSON.stringify(mmIds)} (want COP0 only)`);
await key('M');
let m = await D.hud('map');
for (let k = 0; k < 30 && !m.open; k++) { await S.frames(1); m = await D.hud('map'); }
await S.frames(2);
m = await D.hud('map');
const mapIds = (m.markers.missions || []).flatMap((x) => x.ids);
out.map = { open: m.open, lead: m.lead, counts: m.counts, ids: mapIds };
if (!(m.open && m.lead === 'cop' && m.counts.missions === 1 && mapIds.length === 1 && mapIds[0] === 'COP0')) problems.push(`the cop's map screen givers are ${JSON.stringify(mapIds)} (want COP0 only)`);
await S.shot('gp_giver_cop_map');
await key('M');
S.log('giver_cop', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ minimap: mmIds, map: mapIds, lead: g.lead });
