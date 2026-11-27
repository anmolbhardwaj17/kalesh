// P2-468: the rough nine views of the whole-map pass in normal play (the composite city, game/world/tiles_city): each
// grey fly place of game/data/grey_fly_places.json named in params.places (default the nine of RP-96 step 1) is
// staged with teleport (a look proof, not a play script) and shot at eye level (1.6 m, standing 12 m behind the
// vehicle on its lane, looking along the road; params.headings overrides the lane's heading) and from 120 m (170 m back,
// looking down at the vehicle). Logs state().world.city (tiles by set, live tiles by set, the edge layer) at every
// place. Shots rough_<id>_eye, rough_<id>_120. P2-553: city('vram') printed at every place (video, texture and buffer MB),
// and a place whose video memory is over params.vramMB (default 1,200 MB) fails the run. With the data
// harness/data/fixtures/city_rough_views.json (tools/fixtures/gen_far_routes.mjs) each view is staged on the car lane at
// grade nearest its place (a place point may be in a field or on a stand-in building).
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
const NINE = ['ix_ridge_cross', 'lm_hanuman_statue', 'lm_kashmere_gate', 'ix_nizamuddin', 'join_vikas_marg', 'ix_dhaula_kuan', 't3_fork', 'ix_cyber_city', 'lm_qutub_minar'];
const ids = P.places || NINE;
const DATA = window.__scriptData || null;
const all = (DATA && (DATA.places || DATA)) || [];
const headings = P.headings || {};
const VRAM_MB = Number(P.vramMB) || 1200;
const vram = {};

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
const w0 = D.state().world;
log.push(`boot: folder ${w0.folder}, loadMs ${w0.loadMs}, city ${JSON.stringify(w0.city && { sets: w0.city.sets, live: w0.city.live, bridges: w0.city.bridges })}`);
if (!w0.city) problems.push('state().world.city is null: the city did not stream the composite');
D.hud(false);
for (const id of ids) {
  const p = all.find((q) => q.id === id) || (P.points || {})[id];
  if (!p) { problems.push(`no place ${id}`); continue; }
  // P2-553: a place of city_rough_views.json carries the nearest car lane at grade: the vehicle stands on it, turned along it
  const lane = p.lane && Array.isArray(p.lane.at) ? p.lane : null;
  const ok = lane ? await D.teleport([lane.at[0], lane.at[1] + 0.5, lane.at[2], lane.heading]) : await D.teleport([p.x, 0, p.z]);
  await S.frames(30);
  const pl = D.state().player;
  const pos = pl.pos;
  const y = Number(pos[1]) || 0;
  // eye level: a person standing 12 m behind the vehicle on its lane, looking along the road past it
  const h = headings[id] !== undefined ? (headings[id] * Math.PI) / 180 : Number(pl.heading) || 0;
  const f = [Math.sin(h), -Math.cos(h)];
  const side = [-f[1], f[0]];
  // on the lane behind the vehicle (P2-553: 2.5 m to the side stood in a median railing at Vikas Marg); off a lane, 2.5 m aside
  const sideM = lane ? 0 : 2.5;
  const ex = pos[0] - f[0] * 12 + side[0] * sideM, ez = pos[2] - f[1] * 12 + side[1] * sideM;
  await D.setCamera({ pos: [ex, y + 1.6, ez], target: [pos[0] + f[0] * 60, y + 2.0, pos[2] + f[1] * 60] });
  await S.frames(20);
  await window.__shot(`rough_${id}_eye`);
  await D.setCamera({ pos: [pos[0] - f[0] * 170, y + 120, pos[2] - f[1] * 170], target: [pos[0], y, pos[2]] });
  await S.frames(30);
  await window.__shot(`rough_${id}_120`);
  const v = await D.city('vram', { top: 0 });
  const vr = (v && v.result) || v || {};
  vram[id] = { videoMB: vr.videoMB, textureMB: vr.textureMB, bufferMB: vr.bufferMB };
  if (!(Number(vr.videoMB) < VRAM_MB)) problems.push(`${id}: video memory ${vr.videoMB} MB, not under ${VRAM_MB} MB`);
  const c = D.state().world.city;
  log.push(`${id}: teleport ${ok}${lane ? ` on ${lane.id} (${lane.offM} m from the place)` : ''}, player ${pos.map((v) => Number(v).toFixed(1)).join(', ')}, vram ${JSON.stringify(vram[id])}, live ${JSON.stringify(c && c.live)}, edges ${c && c.edges ? `${c.edges.cells}/${c.edges.cellsTotal} cells, ${c.edges.boxes} boxes, ${c.edges.onPilotLeftOut} on pilot left out` : 'none'}`);
}
await D.setCamera(null);
const peak = Math.max(...Object.values(vram).map((x) => Number(x.videoMB) || 0));
log.push(`vram: peak ${peak} MB over ${Object.keys(vram).length} places (line ${VRAM_MB} MB)`);
return { ok: problems.length === 0, reason: problems.join('; '), log, vram, vramPeakMB: peak };
