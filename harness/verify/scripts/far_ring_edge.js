// P2-1019: the seam of the backdrop band at the map's edge. At the six edge places of the band (lod/band_edge.json,
// written by tools/bake/lod/build.ts: exit_x1, exit_x3, exit_x4, edge_civil_lines, edge_east_bund, edge_ring_rail)
// the player is staged at the place, the far ring is waited for, and the camera stands 300 m over it looking out away
// from the map's middle (far_ring_rough's view). The shot far_edge_<id>; city('lod', {edgeluma}) measures the ground's
// luma just inside and just outside the map's boundary (the pairs of band_edge.json, 30 m each side) and
// city('lod', {skyhole}) counts the sky under the horizon. Fails on a luma step over params.maxStep (0.04) or any sky
// pixel under the horizon. Then the same look level at 1.5 m (a car) and 10 m (params.eyeM), shots far_edge_<id>_car
// and far_edge_<id>_foot10, each with its own sky count (P2-1020). P2-1020: the band blocks held (MB) and in view
// (city('lod', {bandview}): triangles and draws) at each view; params.maxViewTris and params.maxBandMB fail over
// them. Camera poses only (a look proof). P2-1035: the pose rays see the world's colliders only (mask 1, never a
// passing car), and each patch is printed with what a ray through it meets. P2-1028: the level camera stands on open ground out of walls and
// embankments (levelPose, city('lod', {rays})), and each sky count dumps its mask to user://far_edge_<id>_<tag>_sky.png.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const places = (DATA.places || []).filter((p) => !P.places || P.places.includes(p.id));
const H = P.heightM ?? 300;
const MAX = P.maxStep ?? 0.04;
const problems = [];
// the vegetation stream layers (trees, bushes, hedges: city_buildings_busiest's Veg_*)
const VEG = P.vegLayers ?? ['Veg_*'];
// (P2-1028) a hole in the world is a patch: the specks left with the vegetation hidden are 1 to 4 pixels on the edges
// of near solid geometry (a toll booth, an auto, a far roof; the raster, there with the band off too), so the level
// views judge the pixels in 8-connected patches of params.minBlob (6) or more
const MIN_BLOB = P.minBlob ?? 6;
const out = {};
if (places.length === 0) return S.failed('no edge places: run npm run farlod:city (it writes game/world/tiles_city/lod/band_edge.json)');
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
async function levelPose(p, pos) {
  const [lx, lz] = p.look;
  const sx = -lz, sz = lx;
  // never the player's own spot (its vehicle stands there); the rays from its eye start 3 m up, over its roof
  const cands = [[-20, 0], [-10, 0], [-20, 10], [-20, -10], [-10, 10], [-10, -10], [-20, 20], [-20, -20], [-30, 0], [-40, 0], [10, 10], [10, -10], [20, 0]];
  let fallback = null;
  for (const [back, side] of cands) {
    const x = p.x + lx * back + sx * side, z = p.z + lz * back + sz * side;
    const [down] = await D.city('lod', { rays: [[x, pos[1] + 40, z, x, pos[1] - 20, z, 1]] });
    const g = down[0] ? down[3] : pos[1];
    if (g > pos[1] + 3) continue;
    const eye = g + 1.5;
    const [from, ahead, up] = await D.city('lod', { rays: [
      [pos[0], pos[1] + 3, pos[2], x, eye, z, 1],
      [x, eye, z, x + lx * 60, eye, z + lz * 60, 1],
      [x, eye, z, x, eye + 30, z, 1],
    ] });
    const pose = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, g: Math.round(g * 100) / 100, back, side, under: !!up[0], blockedAhead: !!ahead[0] };
    // a camera reached from the player's eye with no wall between is out of the geometry; open ahead and under
    // the open sky is better, then open ahead, then any such
    if (from[0]) continue;
    const rank = (ahead[0] ? 2 : 0) + (up[0] ? 1 : 0);
    if (rank === 0) return pose;
    if (!fallback || rank < fallback.rank) fallback = { ...pose, rank };
  }
  return fallback ?? { x: p.x - lx * 20, z: p.z - lz * 20, g: pos[1], back: -20, side: 0, under: null, none: true };
}
for (const p of places) {
  await D.teleport([p.x, 0, p.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${p.id}: the ring` });
  if (!D.state().world.farRing) return S.failed('no far ring in this world (needs farRing: npm run farlod:city)');
  // (P2-1020) and the band's blocks (shells, massing, cards) where the bake has them
  await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells && f.skirt.loaded === f.skirt.cells && (!f.band || (f.band.loaded === f.band.tiles && f.mass.loaded === f.mass.cells)); }, { sim: 30, label: `${p.id}: the far ring is attached` });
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
  const view = async () => { try { return await D.city('lod', { bandview: true }); } catch { return null; } };
  const bv = await view();
  const bandMB = far.bandBlocksBytes != null ? Math.round((far.bandBlocksBytes / 1048576) * 10) / 10 : null;
  const row = { inside: lum.inside, outside: lum.outside, step: lum.step, medianPairStep: lum.medianPairStep, pairs: lum.pairs, used: lum.used, skyBelow: hole.below, skirt: far.skirt.loaded, MB: Math.round((far.bytes / 1048576) * 10) / 10, bandMB, bandTiles: far.band?.loaded, massCells: far.mass?.loaded, cards: far.cards?.loaded, air: bv };
  S.log(`${p.id}: luma inside ${lum.inside}, outside ${lum.outside}, step ${lum.step} (median pair ${lum.medianPairStep}, ${lum.used} of ${lum.pairs} pairs on screen); ${hole.below} pixel(s) of sky below the horizon; skirt cells ${far.skirt.loaded}, far ${row.MB} MB; band blocks held ${bandMB} MB (${far.band?.loaded} shell tiles, ${far.mass?.loaded} mass cells, cards ${far.cards?.loaded}); in view from 300 m ${bv ? `${bv.tris} triangles in ${bv.draws} draws (shells ${bv.band}, mass ${bv.mass}, cards ${bv.cards})` : 'n/a'}`);
  if (bv && P.maxViewTris && bv.tris > P.maxViewTris) problems.push(`${p.id}: ${bv.tris} band triangles in view from 300 m over ${P.maxViewTris}`);
  if (P.maxBandMB && bandMB > P.maxBandMB) problems.push(`${p.id}: band blocks hold ${bandMB} MB over ${P.maxBandMB}`);
  if (!(lum.used > 0)) problems.push(`${p.id}: no edge pair on screen`);
  else if (lum.step > MAX) problems.push(`${p.id}: luma step ${lum.step} over ${MAX}`);
  if (hole.below > 0) problems.push(`${p.id}: ${hole.below} pixel(s) of sky below the horizon`);
  // the bars of the plan: from a car (1.5 m) and on foot at 10 m too, the same look, level (shots only)
  // (P2-1028) the level camera kept out of walls and embankments (city('lod', {rays})): the first of the candidate
  // points behind and beside the place whose ground is open (the top surface over it no higher than the player's
  // ground plus 3 m), reached from the player's eye with no wall between, open 60 m ahead and nothing over it
  const pose = await levelPose(p, pos);
  row.levelPose = pose;
  for (const eh of P.eyeM ?? [1.5, 10]) {
    const cy = pose.g + eh;
    await D.setCamera({ pos: [pose.x, cy, pose.z], target: [pose.x + p.look[0] * 1000, cy, pose.z + p.look[1] * 1000], fov: 70 });
    await S.frames(20);
    const tag = eh < 5 ? 'car' : 'foot10';
    await S.shot(`far_edge_${p.id}_${tag}`);
    // (P2-1020) the sky under the horizon and the band in view at the level views too
    // 16 frames apart (the anti-aliasing's jitter cycle), so the three frames share their jitter phase
    await D.city('lod', { skyhole: 'a' });
    await S.frames(16);
    await D.city('lod', { skyhole: 'b' });
    await S.frames(16);
    // the third frame (black again) leaves out the foliage that moved in the wind between the frames
    await D.city('lod', { skyhole: 'c' });
    await S.frames(16);
    const all = await D.city('lod', { skyhole: 'read', dump: `user://far_edge_${p.id}_${tag}_sky.png` });
    // (P2-1028) the count again with the vegetation layers hidden: the masks (dump) of 2026-12-08 put every counted
    // pixel of these views on the leaf edges of the nearest trees and bushes (alpha scissor leaves, the background
    // showing where a leaf edge pixel is discarded), never at the band or the end of the world; the world's end is
    // judged on the count without them, the leaf edge count is printed
    await D.stream('layers', { hide: VEG });
    await S.frames(16);
    await D.city('lod', { skyhole: 'a' });
    await S.frames(16);
    await D.city('lod', { skyhole: 'b' });
    await S.frames(16);
    await D.city('lod', { skyhole: 'c' });
    await S.frames(16);
    const lh = await D.city('lod', { skyhole: 'read', dump: `user://far_edge_${p.id}_${tag}_sky_noveg.png`, minBlob: MIN_BLOB });
    await D.stream('layers', { show: VEG });
    const lv = await view();
    row[tag] = { skyBelow: lh.below, skyPatch: lh.patch, largestPatch: lh.largest, skyBelowWithVeg: all.below, view: lv, patches: lh.patches };
    // (P2-1035) what lies behind each patch: [x, y, pixels, hit, distance, hit x, y, z] (a world ray through its first pixel)
    if (lh.patch > 0) S.log(`${p.id} ${tag} patches: ${JSON.stringify(lh.patches)}`);
    S.log(`${p.id} ${tag} (${eh} m, camera ${pose.back} m back ${pose.side} m aside${pose.under ? ' under a deck' : ''}${pose.blockedAhead ? ' (a wall within 60 m ahead)' : ''}${pose.none ? ' (no open pose)' : ''}): ${lh.patch} pixel(s) of sky below the horizon in patches of ${MIN_BLOB} or more (largest ${lh.largest}), ${lh.below} in all with the vegetation hidden${lh.below ? ` (horizon y ${lh.horizonY}, rows ${lh.rows} from y ${lh.firstRow}, worst column ${JSON.stringify(lh.worstColumn)})` : ''}, ${all.below} with it (leaf edges), ${lh.moved ?? 0} moving and ${lh.lone ?? 0} lone pixel(s) left out; band in view ${lv ? `${lv.tris} triangles in ${lv.draws} draws` : 'n/a'}`);
    if (lh.patch > 0) problems.push(`${p.id} ${tag}: ${lh.patch} pixel(s) of sky below the horizon in patches of ${MIN_BLOB} or more (largest ${lh.largest})`);
    if (lv && P.maxViewTris && lv.tris > P.maxViewTris) problems.push(`${p.id} ${tag}: ${lv.tris} band triangles in view over ${P.maxViewTris}`);
  }
  out[p.id] = row;
}
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
