// P2-330: the versions of a body pack in the car bay (load('carbay')): pack_models.gd makes from suv_mule (the
// mule_suv fixture pack on the ladder_suv chassis) the dictionary a delivered model answers; car('row') draws the bay's
// test row along the strip: 40 parked in MultiMesh bands by distance (close, near, mid, far, with plot_dress's
// shadow-only bands), paint and wear per instance, and 16 traffic bodies with their mesh LODs. Nothing moves: the
// probes build the row and pose the bay camera.
//  1. the levels: traffic level 0 8,000 triangles or fewer, level 1 3,000, level 2 900, the far proxy 250 (wheels in);
//     each level fewer indices than the one before; one vertex buffer a surface.
//  2. draw calls (a frame A/B per kind): 2 per traffic body, 1 per parked band past 35 m (mid and far), printed with
//     the shadow passes.
//  3. bay_row: the row with five paints and three wear levels (shots bay_row, bay_row_near).
//  4. LOD outlines at 10, 30, 70 and 160 m (car('lod')): the engine's LOD choice against level 0 drawn flat, under
//     3 percent of the outline's pixels apart; shots bay_lod_10, bay_lod_30, bay_lod_70, bay_lod_160 (lit).
const S = window.__sim;
const D = S.D;
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
await D.car('block', { at: 'none' });
await S.waitSim(2.0);
const problems = [];
const sum = {};
const r = await D.car('row', { car: 'suv_mule', parked: 40, traffic: 16, calls: true });
S.log('row', r);
sum.levelTris = r.levelTris;
sum.levelIndices = r.levelIndices;
sum.vertexBuffers = r.vertexBuffers;
sum.bands = r.bands;
sum.drawCalls = r.drawCalls;
const lim = [8000, 3000, 900, 250];
r.levelTris.forEach((t, i) => { if (!(t <= lim[i])) problems.push(`level ${i} ${t} triangles (${lim[i]} or fewer)`); });
for (const k of ['body', 'glass']) {
  const n = r.levelIndices[k];
  for (let i = 1; i < n.length; i++) if (!(n[i] < n[i - 1])) problems.push(`${k} level ${i} has ${n[i]} indices, not fewer than ${n[i - 1]}`);
}
const dc = r.drawCalls;
if (dc.traffic.perBody !== 2) problems.push(`a traffic body draws ${dc.traffic.perBody} calls (2)`);
for (const b of ['mid', 'far']) {
  if (!(r.bands[b] > 0)) problems.push(`no parked car in the ${b} band`);
  else if (dc[b].visible !== 1) problems.push(`the ${b} band draws ${dc[b].visible} calls for ${dc[b].instances} cars (1)`);
}
await D.car('view', { name: 'bay_row' });
await D.frames(3);
await S.shot('bay_row');
await D.car('view', { name: 'bay_row_near' });
await D.frames(3);
await S.shot('bay_row_near');
sum.lod = {};
for (const d of [10, 30, 70, 160]) {
  const l = await D.car('lod', { d });
  sum.lod[d] = l;
  S.log(`lod ${d} m`, l);
  if (!(l.outlinePx > 50)) problems.push(`at ${d} m the outline has only ${l.outlinePx} pixels`);
  if (!(l.diffPct < 3)) problems.push(`at ${d} m the LOD outline differs in ${l.diffPct} percent of its pixels (under 3)`);
  await D.car('view', { name: `bay_lod_${d}` });
  await D.frames(3);
  await S.shot(`bay_lod_${d}`);
}
await D.car('view', { name: 'bay_row' });
return problems.length ? S.failed(problems.join('; '), sum) : S.ok(sum);
