// P2-554: the far rings on the whole map, from 300 m. At each place of params.places (default ix_dhaula_kuan,
// t3_fork, ix_cyber_city, exit_x1; their lanes from harness/data/fixtures/city_rough_views.json, exit_x1 from
// game/data/grey_fly_places.json in params.points) the player is staged on its lane, the far ring is waited for
// (every shell, skyline and skirt cell it holds attached), and the camera stands 300 m over the place looking out
// away from the map's middle (the worst way: toward the edge), the horizon in the upper third. The shot
// far_rough_<id>, then city('lod', {skyhole}) counts the background pixels under the horizon line (sky below the
// horizon, a hole in the far city or past its edge). Fails on any such pixel. Camera poses only (a look proof).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || null;
const all = (DATA && (DATA.places || DATA)) || [];
const ids = P.places || ['ix_dhaula_kuan', 't3_fork', 'ix_cyber_city', 'exit_x1'];
const H = P.heightM ?? 300;
// the map's middle (tiles x -36..24, z -26..32 of 250 m): the views look away from it
const MID = P.mid || [-1500, 750];
const problems = [];
const out = {};
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
for (const id of ids) {
  const p = all.find((q) => q.id === id) || (P.points || {})[id];
  if (!p) { problems.push(`no place ${id}`); continue; }
  const lane = p.lane && Array.isArray(p.lane.at) ? p.lane : null;
  await (lane ? D.teleport([lane.at[0], lane.at[1] + 0.5, lane.at[2], lane.heading]) : D.teleport([p.x, 0, p.z]));
  await S.until(() => D.state().world.ready, { sim: 30, label: `${id}: the ring` });
  if (!D.state().world.farRing) return S.failed("no far ring in this world: verify checks the inputs first (needs farRing, tileset.mjs farRingInputs); the game log line 'far ring:' says why");
  await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells && f.skirt.loaded === f.skirt.cells; }, { sim: 30, label: `${id}: the far ring is attached` });
  const pos = D.state().player.pos;
  let dx = p.x - MID[0], dz = p.z - MID[1];
  if (P.headingDeg && P.headingDeg[id] !== undefined) { const r = (P.headingDeg[id] * Math.PI) / 180; dx = Math.sin(r); dz = -Math.cos(r); }
  const l = Math.hypot(dx, dz) || 1;
  const f = [dx / l, dz / l];
  const y = pos[1] + H;
  // 8.5 degrees down: the horizon about a quarter of the frame under its top at 70 degrees
  await D.setCamera({ pos: [p.x, y, p.z], target: [p.x + f[0] * 1000, y - 150, p.z + f[1] * 1000], fov: 70 });
  await S.frames(30);
  await S.shot(`far_rough_${id}`);
  await D.city('lod', { skyhole: 'a' });
  await S.frames(12);
  await D.city('lod', { skyhole: 'b' });
  await S.frames(12);
  const hole = await D.city('lod', { skyhole: 'read' });
  // the probe's own check, once: with the far rings hidden the same view must show sky under the horizon
  if (P.control !== false && out.control === undefined) {
    await D.city('lod', { far: false });
    await D.city('lod', { skyhole: 'a' });
    await S.frames(12);
    await D.city('lod', { skyhole: 'b' });
    await S.frames(12);
    const c = await D.city('lod', { skyhole: 'read' });
    await D.city('lod', { far: true });
    out.control = { place: id, skyBelowFarHidden: c.below, rows: c.rows };
    S.log(`control at ${id}: far rings hidden, ${c.below} pixel(s) of sky below the horizon (${c.rows} rows)`);
    if (!(c.below > 0)) problems.push(`control: the probe counted no sky below the horizon with the far rings hidden at ${id}`);
    await S.frames(10);
  }
  const far = D.state().world.farRing;
  const row = { look: [Math.round(f[0] * 100) / 100, Math.round(f[1] * 100) / 100], skyBelow: hole.below, rows: hole.rows, firstRow: hole.firstRow, horizonY: hole.horizonY, size: [hole.width, hole.height], worstColumn: hole.worstColumn, camFar: hole.far,
    far: { folder: far.folder, composite: far.composite, MB: Math.round((far.bytes / 1048576) * 10) / 10, skyM: far.skyM, shells: far.shells.held, sky: far.sky.loaded, skirt: far.skirt.loaded, floor: far.floor } };
  S.log(`${id}: ${hole.below} pixel(s) of sky below the horizon (line at y ${hole.horizonY} of ${hole.height}, ${hole.rows} row(s), worst column ${JSON.stringify(hole.worstColumn)}); far ring ${JSON.stringify(row.far)}`);
  if (!far.composite) problems.push(`${id}: the far ring is not the composite's (${far.folder})`);
  if (hole.below > 0) problems.push(`${id}: ${hole.below} pixel(s) of sky below the horizon`);
  out[id] = row;
}
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
