// P2-632: no place label floats in the world in normal play (the composite city). The frame edge layer
// (game/world/systems/city_edges.gd) reads the grey world's edges.json, whose labels are the grey test's review text
// (--grey). P2-469's walk at Terminal 3 showed 'Arrivals kerb: the prepaid rank' in the air. The permanent test view:
// the player put down 20 m from that gate, the camera at eye level (1.6 m) 12 m from the gate looking at its label, after the edge cells
// round the player are built. Pass: city('edges') reports 0 labels drawn and at least one left out. Shot city_t3_arrivals_kerb_eye (read by eye).
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
// the gate G84 of edges.json: 'Arrivals kerb: the prepaid rank' at T3 (ground 221.5, label 8 m over it)
const at = P.at || [-6635.8, 221.53, 3764.54];
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
if (!D.state().world.city) problems.push('state().world.city is null: the city did not stream the composite');
D.hud(false);
// put the player down 20 m south-east of the gate (the edge cells build nearest the player first)
const stand = [at[0] + 14, 0, at[2] + 14];
await D.teleport([stand[0], stand[1], stand[2], 0]);
await S.frames(30);
await ready('T3 tiles attached');
// the edge layer builds its cells nearest the player first, one a frame: wait for it to finish
let edges = null;
for (let i = 0; i < 240; i++) {
  let r = null;
  try { r = await D.city('edges', { kind: 'gate', limit: 1 }); } catch (e) { problems.push(`city(edges): ${e && e.message ? e.message : e}`); break; }
  edges = (r && r.result) || r || null;
  if (edges && edges.info && edges.info.cells > 0 && !edges.info.pending) break;
  await S.waitSim(0.5);
}
if (!(edges && edges.info && !edges.info.pending)) problems.push('the edge layer did not finish building in 120 s of sim');
const pl = D.state().player;
const y = Number(pl.pos[1]) || at[1];
// the eye 12 m from the gate on the player's side (clear of the vehicle the player stands by), 1.6 m over the road
const dx = pl.pos[0] - at[0];
const dz = pl.pos[2] - at[2];
const dl = Math.hypot(dx, dz) || 1;
await D.setCamera({ pos: [at[0] + (dx / dl) * 12, y + 1.6, at[2] + (dz / dl) * 12], target: [at[0], at[1] + 5, at[2]] });
await S.frames(30);
await window.__shot('city_t3_arrivals_kerb_eye');
await D.setCamera(null);
const info = (edges && edges.info) || {};
log.push(`edge layer: cells ${info.cells}/${info.cellsTotal}, boxes ${info.boxes}, strips ${info.strips}, labels drawn ${info.labels}, labels left out ${info.labelsLeftOut}, player at ${pl.pos.map((v) => Math.round(v * 10) / 10).join(', ')}`);
if (!(Number(info.labels) === 0)) problems.push(`${info.labels} place labels are drawn in normal play`);
if (!(Number(info.labelsLeftOut) > 0)) problems.push(`no label was left out (labelsLeftOut ${info.labelsLeftOut}): the check did not reach the labels`);
return { ok: problems.length === 0, reason: problems.join('; '), log, edges: info };
