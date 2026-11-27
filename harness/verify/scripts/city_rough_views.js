// P2-468: the rough nine views of the whole-map pass in normal play (the composite city, game/world/tiles_city): each
// grey fly place of game/data/grey_fly_places.json named in params.places (default the nine of RP-96 step 1) is
// staged with teleport (a look proof, not a play script) and shot at eye level (1.6 m, standing 12 m behind the
// vehicle on its lane, looking along the road; params.headings overrides the lane's heading) and from 120 m (170 m back,
// looking down at the vehicle). Logs state().world.city (tiles by set, live tiles by set, the edge layer) at every
// place. Shots rough_<id>_eye, rough_<id>_120.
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

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
const w0 = D.state().world;
log.push(`boot: folder ${w0.folder}, loadMs ${w0.loadMs}, city ${JSON.stringify(w0.city && { sets: w0.city.sets, live: w0.city.live, bridges: w0.city.bridges })}`);
if (!w0.city) problems.push('state().world.city is null: the city did not stream the composite');
D.hud(false);
for (const id of ids) {
  const p = all.find((q) => q.id === id) || (P.points || {})[id];
  if (!p) { problems.push(`no place ${id}`); continue; }
  const ok = await D.teleport([p.x, 0, p.z]);
  await S.frames(30);
  const pl = D.state().player;
  const pos = pl.pos;
  const y = Number(pos[1]) || 0;
  // eye level: a person standing 12 m behind the vehicle on its lane, looking along the road past it
  const h = headings[id] !== undefined ? (headings[id] * Math.PI) / 180 : Number(pl.heading) || 0;
  const f = [Math.sin(h), -Math.cos(h)];
  const side = [-f[1], f[0]];
  const ex = pos[0] - f[0] * 12 + side[0] * 2.5, ez = pos[2] - f[1] * 12 + side[1] * 2.5;
  await D.setCamera({ pos: [ex, y + 1.6, ez], target: [pos[0] + f[0] * 60, y + 2.0, pos[2] + f[1] * 60] });
  await S.frames(20);
  await window.__shot(`rough_${id}_eye`);
  await D.setCamera({ pos: [pos[0] - f[0] * 170, y + 120, pos[2] - f[1] * 170], target: [pos[0], y, pos[2]] });
  await S.frames(30);
  await window.__shot(`rough_${id}_120`);
  const c = D.state().world.city;
  log.push(`${id}: teleport ${ok}, player ${pos.map((v) => Number(v).toFixed(1)).join(', ')}, live ${JSON.stringify(c && c.live)}, edges ${c && c.edges ? `${c.edges.cells}/${c.edges.cellsTotal} cells, ${c.edges.boxes} boxes, ${c.edges.onPilotLeftOut} on pilot left out` : 'none'}`);
}
await D.setCamera(null);
return { ok: problems.length === 0, reason: problems.join('; '), log };
