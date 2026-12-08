// P2-1035: a staged vehicle stands on the ground or a deck, never on a toll booth or a roof (rule stand_ground,
// game/world/systems/stand_ground.gd). At each place of params.places (or of the data's places: the six edge places of
// lod/band_edge.json, where exit_x3 is the middle of the Noida toll booth row and exit_x1 the Gurugram toll plaza)
// the player is staged with the debug teleport at [x, 0, z] (no level asked: the top surface under the sky), then
// two rays at the vehicle (city('lod', {rays})): down from 0.25 m under its foot (a surface within params.maxGap
// (1.0 m) under it means it stands on a raised top over the ground) and up from 0.3 m over its foot to 2.5 m (a
// surface there means it stands inside a solid). A place with deck: true may stand raised (a flyover deck). Fails on
// either. The foot, the gap and the shift from the asked point are printed per place.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const places = (P.places || DATA.places || []).filter((p) => !P.only || P.only.includes(p.id));
const MAX_GAP = P.maxGap ?? 1.0;
const problems = [];
const out = {};
if (places.length === 0) return S.failed('no places');
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
for (const p of places) {
  const ok = await D.teleport([p.x, 0, p.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${p.id}: the ring` });
  await S.frames(10);
  const st = D.state().player;
  const [fx, fy, fz] = st.pos;
  const [down, up] = await D.city('lod', { rays: [[fx, fy - 0.25, fz, fx, fy - 60, fz, 1], [fx, fy + 0.3, fz, fx, fy + 2.5, fz, 1]] });
  const gap = down[0] ? Math.round((fy - down[3]) * 100) / 100 : null;
  const shift = Math.round(Math.hypot(fx - p.x, fz - p.z) * 10) / 10;
  const raised = gap != null && gap > 0;
  const sg = D.state().world.stand || null;
  const row = { ok, mode: st.mode, stand: sg, foot: [Math.round(fx * 10) / 10, Math.round(fy * 100) / 100, Math.round(fz * 10) / 10], gap, inside: !!up[0], shift };
  out[p.id] = row;
  S.log(`${p.id}: teleport ${ok}, ${st.mode} foot y ${row.foot[1]} at ${shift} m from the asked point; ${gap == null ? 'nothing' : `a surface ${gap} m`} under the foot; ${up[0] ? `a solid ${Math.round((up[3] - fy) * 100) / 100} m over the foot` : 'open over it'}${sg && sg.raised ? ` (rule stand_ground: the asked top was raised, moved ${Math.round(sg.moved * 10) / 10} m)` : ''}`);
  if (!ok) problems.push(`${p.id}: the teleport did not answer`);
  if (raised && gap > MAX_GAP && !p.deck) problems.push(`${p.id}: the vehicle stands ${gap} m over the surface under it (a booth top or a roof)`);
  if (up[0]) problems.push(`${p.id}: a solid within 2.5 m over the vehicle's foot (inside a booth or a wall)`);
  await S.shot(`stand_${p.id}`);
}
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
