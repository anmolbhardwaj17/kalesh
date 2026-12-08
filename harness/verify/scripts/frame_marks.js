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
  const at = v.at || [mk.pos[0], mk.pos[2]];
  // v.onRoad: the camera stands on the nearest drawn road face within 20 m of (x, z) (P2-1043: a graph centre line
  // can lie on a planted median, so a road view must find its carriageway)
  let vx = v.x, vz = v.z;
  if (v.onRoad) {
    const pts = [];
    for (let r = 0; r <= 20; r += 2) for (let k = 0; k < (r ? Math.max(8, Math.round(r * 1.6)) : 1); k++) { const a = (k / Math.max(8, Math.round(r * 1.6))) * Math.PI * 2; pts.push([v.x + r * Math.cos(a), v.z + r * Math.sin(a)]); }
    const sf = (await D.city('surface', { points: pts })) || [];
    const hit = sf.find((q) => q.drawn && /road/.test(String(q.material)));
    if (hit) { vx = hit.x; vz = hit.z; } else problems.push(`${v.id}: no drawn road within 20 m of ${v.x}, ${v.z}`);
    S.log(`${v.id}: on the road at ${vx.toFixed(1)}, ${vz.toFixed(1)} (${hit ? hit.material : 'none found'})`);
  }
  const dx = at[0] - vx, dz = at[1] - vz, d = Math.hypot(dx, dz);
  if (v.onRoad) {
    // the player steps 10 m back from the camera, away from the mark, so the camera never stands in its body
    await D.teleport([vx - (dx / d) * 10, 0, vz - (dz / d) * 10]);
    await S.until(() => D.state().world.ready, { sim: 30, label: `${v.id}: the tiles` });
  }
  const ahead = v.ahead ?? (v.onRoad ? 0 : 6);
  const cx = vx + (dx / d) * ahead, cz = vz + (dz / d) * ahead;
  // the road's own level under the camera (P2-1043): v.y when given, else the highest drawn surface there (a teleport
  // onto a road over an underpass can land the player on the lower deck, and a guessed y put the camera in the ground)
  let ground = v.y;
  if (ground == null) {
    const sf = (await D.city('surface', { points: [[cx, cz]] }))?.[0];
    ground = sf && sf.drawn ? sf.drawnY : D.state().player.pos[1];
    S.log(`${v.id}: road level ${ground.toFixed(2)} (${sf && sf.drawn ? `drawn ${sf.material}` : 'player'})`);
  }
  const y = ground + v.eye;
  const ty = v.ty ?? mk.pos[1] + mk.heightM * 0.45;
  await D.setCamera({ pos: [cx, y, cz], target: [at[0], ty, at[1]], fov: v.fov ?? 60 });
  const row = { distM: Math.round(d), cam: [cx, y, cz].map((q) => Math.round(q * 10) / 10) };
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
