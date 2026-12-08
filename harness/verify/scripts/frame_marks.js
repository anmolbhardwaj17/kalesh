// P2-476: the far landmark stand-ins of the frame (game/world/landmarks/frame_marks.gd, game/data/frame_marks.json).
// For each view of params.views ({id, x, z, eye (m over the player's ground), look: a mark id, hours}) the player is
// staged on the road, the camera stands `eye` over it looking level at the mark's middle height, and a shot
// frame_marks_<id>_<hour> is taken per hour. At every view city('framemarks') gives each mark's place, built top,
// triangles per level and the levels drawn from the camera, and the far silhouettes still drawn: fails when a mark is
// off its data place, its top is not within 10 % of the registry height, a level is over params.maxNear or
// params.maxFar triangles, the mark it replaces is still a far silhouette, or a mark is drawn by more or fewer than one
// level. Camera poses only (a look proof).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const problems = [];
const out = { marks: null, views: {} };
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
const first = await D.city('framemarks', {});
const marks = first.marks || {};
if (!Object.keys(marks).length) return S.failed('no frame marks in this world (the composite city and game/data/frame_marks.json)');
for (const [id, m] of Object.entries(marks)) {
  const off = Math.abs(m.builtTopM - m.heightM) / m.heightM;
  S.log(`${id}: at ${m.pos.map((v) => v.toFixed(1)).join(', ')}, registry ${m.heightM} m, built top ${m.builtTopM.toFixed(2)} m (${(off * 100).toFixed(1)} %), near ${m.trianglesNear} triangles, far ${m.trianglesFar}, replaces ${m.replaces ?? 'none'} (taken out: ${m.dropped || 'none'})`);
  if (off > 0.1) problems.push(`${id}: built top ${m.builtTopM.toFixed(1)} m against ${m.heightM} m`);
  if (P.maxNear && m.trianglesNear > P.maxNear) problems.push(`${id}: near ${m.trianglesNear} triangles`);
  if (P.maxFar && m.trianglesFar > P.maxFar) problems.push(`${id}: far ${m.trianglesFar} triangles`);
  if (m.replaces && first.farSilhouettes.includes(m.replaces)) problems.push(`${id}: the far silhouette ${m.replaces} is still drawn`);
}
out.marks = marks;
for (const v of P.views || []) {
  const mk = marks[v.look];
  if (!mk) { problems.push(`${v.id}: no mark ${v.look}`); continue; }
  await D.timeOfDay({ hour: (v.hours || [11])[0], pin: true });
  await D.teleport([v.x, 0, v.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${v.id}: the tiles` });
  // v.y: the road's own level (a teleport onto a road over an underpass can land the player on the lower deck)
  const ground = v.y ?? D.state().player.pos[1];
  const at = v.at || [mk.pos[0], mk.pos[2]];
  const dx = at[0] - v.x, dz = at[1] - v.z, d = Math.hypot(dx, dz);
  const ahead = v.ahead ?? 6;
  const cx = v.x + (dx / d) * ahead, cz = v.z + (dz / d) * ahead, y = ground + v.eye;
  const ty = v.ty ?? mk.pos[1] + mk.heightM * 0.45;
  await D.setCamera({ pos: [cx, y, cz], target: [at[0], ty, at[1]], fov: v.fov ?? 60 });
  const row = { distM: Math.round(d) };
  for (const h of v.hours || [11]) {
    await D.timeOfDay({ hour: h, pin: true });
    await S.frames(40);
    await S.shot(`frame_marks_${v.id}_${h}`);
  }
  const rep = await D.city('framemarks', { at: [cx, y, cz] });
  const m = rep.marks[v.look];
  row.drawnLevels = m.drawnLevels;
  row.farSilhouettes = rep.farSilhouettes;
  const twice = rep.farSilhouettes.filter((s) => s === v.look || s === m.replaces).length;
  S.log(`${v.id}: ${Math.round(d)} m to ${v.look}; levels drawn ${JSON.stringify(m.drawnLevels)}; far silhouettes drawn ${rep.farSilhouettes.join(', ') || 'none'}; ${v.look} drawn ${m.drawnLevels.length + twice} time(s)`);
  if (m.drawnLevels.length + twice !== 1) problems.push(`${v.id}: ${v.look} drawn ${m.drawnLevels.length + twice} times`);
  out.views[v.id] = row;
}
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
