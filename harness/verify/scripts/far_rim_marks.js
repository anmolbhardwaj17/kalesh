// P2-1021: the skyline rim past the band and its marks (tools/bake/lod/rim.ts; the marks of landmark_list.json
// `skyline`, placed at their real bearing from India Gate in lod/index.json rim.marks). For each view of params.views
// ({id, x, z, eye (metres over the ground the player stands on), look: a mark id or [x, z], hours}) the player is
// staged at the place, the far ring and the rim are waited for, and the camera stands `eye` over the place looking at
// the mark (level for an eye under 50 m, down 8 degrees from the air); a shot far_rim_<id>_<hour> per hour. At every
// view city('lod', {rimmarks}) counts how often each mark is drawn (the rim, the far silhouettes, the infra kit) and
// the rim's triangles and draws in view: fails when a mark is drawn more or less than once, the rim is not one draw
// or over params.maxTris. Camera poses only (a look proof).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const problems = [];
const out = { rim: null, views: {} };
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
const first = await D.city('lod', { rimmarks: true });
if (!P.rimOff && (!first.marks || !first.rim || !first.rim.loaded)) return S.failed('no rim in this world: run npm run farlod:city (lod/index.json rim)');
const marks = Object.fromEntries((first.marks || []).map((m) => [m.id, m]));
for (const v of P.views || []) {
  await D.timeOfDay({ hour: (v.hours || [11])[0], pin: true });
  await D.teleport([v.x, 0, v.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${v.id}: the ring` });
  await S.until(() => { const f = D.state().world.farRing; return f && (P.rimOff || (f.rim && f.rim.loaded)) && f.shells.pending === 0 && f.sky.loaded === f.sky.cells && f.skirt.loaded === f.skirt.cells; }, { sim: 30, label: `${v.id}: the rim is attached` });
  const ground = D.state().player.pos[1];
  const at = typeof v.look === 'string' ? marks[v.look]?.pos : v.look;
  if (!at) { problems.push(`${v.id}: no mark ${v.look}`); continue; }
  // v.cam: a camera place of its own [x, z] (a look proof past the edge: the player stays at x, z), its height `eye`
  // over the mark's ground when it looks at a mark
  // v.ahead: the camera stands this many metres ahead of the player toward the look (out of the player's own vehicle)
  const a0 = v.cam ? null : (() => { const ex = at[0] - v.x, ez = at[1] - v.z, l = Math.hypot(ex, ez) || 1; return [ex / l, ez / l]; })();
  const cx = v.cam ? v.cam[0] : v.x + (a0[0] * (v.ahead ?? 0)), cz = v.cam ? v.cam[1] : v.z + (a0[1] * (v.ahead ?? 0));
  const y = (v.cam && typeof v.look === 'string' ? marks[v.look].groundY : ground) + v.eye;
  const dx = at[0] - cx, dz = at[1] - cz, d = Math.hypot(dx, dz);
  const drop = v.eye >= 50 ? Math.tan((8 * Math.PI) / 180) * 1000 : 0;
  const tgt = [cx + (dx / d) * 1000, y - drop + (v.lift ?? 0), cz + (dz / d) * 1000];
  await D.setCamera({ pos: [cx, y, cz], target: tgt, fov: v.fov ?? 60 });
  const row = { distM: Math.round(d), ground: Math.round(ground * 10) / 10 };
  for (const h of v.hours || [11]) {
    await D.timeOfDay({ hour: h, pin: true });
    await S.frames(40);
    await S.shot(`far_rim_${v.id}_${h}`);
  }
  const rm = await D.city('lod', { rimmarks: true });
  row.view = rm.view;
  row.marks = rm.marks.map((m) => `${m.id} ${m.drawn}`);
  out.rim = rm.rim;
  S.log(`${v.id}: ${Math.round(d)} m to ${typeof v.look === 'string' ? v.look : 'the look point'}; rim ${rm.rim.tris} triangles, ${rm.rim.surfaces} surface(s), in view ${rm.view.rim} triangles in ${rm.view.rimDraws} draw(s); marks drawn ${rm.marks.map((m) => `${m.id} ${m.drawn} (rim ${m.rim}, nodes ${m.nodes})`).join(', ')}`);
  // params.rimOff: the same views with --style-off=rim (the A/B shots): no counts
  if (P.rimOff) { out.views[v.id] = row; continue; }
  // once, or never for a mark drawn by nobody (drawnBy none)
  for (const m of rm.marks) if (m.drawn !== (m.drawnBy === 'none' ? 0 : 1)) problems.push(`${v.id}: ${m.id} (${m.drawnBy}) drawn ${m.drawn} times`);
  if (rm.rim.surfaces !== 1) problems.push(`${v.id}: the rim has ${rm.rim.surfaces} surfaces (one draw call wanted)`);
  if (rm.view.rimDraws > 1) problems.push(`${v.id}: the rim takes ${rm.view.rimDraws} draws`);
  if (P.maxTris && rm.rim.tris > P.maxTris) problems.push(`${v.id}: the rim has ${rm.rim.tris} triangles over ${P.maxTris}`);
  out.views[v.id] = row;
}
await D.setCamera(null);
await D.timeOfDay({ hour: 11, pin: true });
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
