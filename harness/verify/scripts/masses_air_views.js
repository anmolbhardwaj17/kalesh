// P2-1009: the frame masses from the air at midday: Laxmi Nagar (JP-01 on Vikas Marg), Cyber City and Hauz Khas, each
// from 70 m over the ground, 150 m south of the place, looking north at it. Teleport stages the ring (a look proof, not
// a play script). Logs state().world.city.masses per place. Shots masses_air_<id> (params.tag appends _<tag>).
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
const PLACES = [
  { id: 'laxmi_nagar', x: 4246.6, z: -1407.8 },
  { id: 'cyber_city', x: -6118.4, z: 6517.2 },
  { id: 'hauz_khas', x: -2048.4, z: 4997.2 },
];
const tag = P.tag ? `_${P.tag}` : '';
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
D.hud(false);
for (const p of PLACES) {
  const ok = await D.teleport([p.x, 0, p.z]);
  await S.frames(30);
  const pos = D.state().player.pos;
  const y = Number(pos[1]) || 0;
  await D.setCamera({ pos: [p.x, y + 70, p.z + 150], target: [p.x, y, p.z - 120] });
  await S.frames(60);
  await window.__shot(`masses_air_${p.id}${tag}`);
  const c = D.state().world.city;
  const m = c && c.masses;
  if (!m || !(m.tiles > 0)) problems.push(`${p.id}: no live masses tile (${JSON.stringify(m)})`);
  log.push(`${p.id}: teleport ${ok}, ground y ${y.toFixed(1)}, masses ${JSON.stringify(m)}`);
}
await D.setCamera(null);
return { ok: problems.length === 0, reason: problems.join('; '), log };
