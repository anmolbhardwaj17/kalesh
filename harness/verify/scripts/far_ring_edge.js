// P2-1019: the seam of the backdrop band at the map's edge. At the six edge places of the band (lod/band_edge.json,
// written by tools/bake/lod/build.ts: exit_x1, exit_x3, exit_x4, edge_civil_lines, edge_east_bund, edge_ring_rail)
// the player is staged at the place, the far ring is waited for, and the camera stands 300 m over it looking out away
// from the map's middle (far_ring_rough's view). The shot far_edge_<id>; city('lod', {edgeluma}) measures the ground's
// luma just inside and just outside the map's boundary (the pairs of band_edge.json, 30 m each side) and
// city('lod', {skyhole}) counts the sky under the horizon. Fails on a luma step over params.maxStep (0.04) or any sky
// pixel under the horizon. Then the same look level at 1.5 m (a car) and 10 m (params.eyeM), shots far_edge_<id>_car
// and far_edge_<id>_foot10. Camera poses only (a look proof).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const places = (DATA.places || []).filter((p) => !P.places || P.places.includes(p.id));
const H = P.heightM ?? 300;
const MAX = P.maxStep ?? 0.04;
const problems = [];
const out = {};
if (places.length === 0) return S.failed('no edge places: run npm run farlod:city (it writes game/world/tiles_city/lod/band_edge.json)');
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
for (const p of places) {
  await D.teleport([p.x, 0, p.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${p.id}: the ring` });
  if (!D.state().world.farRing) return S.failed('no far ring in this world (needs farRing: npm run farlod:city)');
  await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells && f.skirt.loaded === f.skirt.cells; }, { sim: 30, label: `${p.id}: the far ring is attached` });
  const pos = D.state().player.pos;
  const y = pos[1] + H;
  await D.setCamera({ pos: [p.x, y, p.z], target: [p.x + p.look[0] * 1000, y - 150, p.z + p.look[1] * 1000], fov: 70 });
  await S.frames(30);
  await S.shot(`far_edge_${p.id}`);
  const lum = await D.city('lod', { edgeluma: p.pairs, r: 4 });
  await D.city('lod', { skyhole: 'a' });
  await S.frames(12);
  await D.city('lod', { skyhole: 'b' });
  await S.frames(12);
  const hole = await D.city('lod', { skyhole: 'read' });
  const far = D.state().world.farRing;
  const row = { inside: lum.inside, outside: lum.outside, step: lum.step, medianPairStep: lum.medianPairStep, pairs: lum.pairs, used: lum.used, skyBelow: hole.below, skirt: far.skirt.loaded, MB: Math.round((far.bytes / 1048576) * 10) / 10 };
  S.log(`${p.id}: luma inside ${lum.inside}, outside ${lum.outside}, step ${lum.step} (median pair ${lum.medianPairStep}, ${lum.used} of ${lum.pairs} pairs on screen); ${hole.below} pixel(s) of sky below the horizon; skirt cells ${far.skirt.loaded}, far ${row.MB} MB`);
  if (!(lum.used > 0)) problems.push(`${p.id}: no edge pair on screen`);
  else if (lum.step > MAX) problems.push(`${p.id}: luma step ${lum.step} over ${MAX}`);
  if (hole.below > 0) problems.push(`${p.id}: ${hole.below} pixel(s) of sky below the horizon`);
  // the bars of the plan: from a car (1.5 m) and on foot at 10 m too, the same look, level (shots only)
  for (const eh of P.eyeM ?? [1.5, 10]) {
    await D.setCamera({ pos: [p.x - p.look[0] * 20, pos[1] + eh, p.z - p.look[1] * 20], target: [p.x + p.look[0] * 1000, pos[1] + eh, p.z + p.look[1] * 1000], fov: 70 });
    await S.frames(20);
    await S.shot(`far_edge_${p.id}_${eh < 5 ? 'car' : 'foot10'}`);
  }
  out[p.id] = row;
}
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
