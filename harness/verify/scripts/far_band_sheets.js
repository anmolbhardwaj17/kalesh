// P2-1023: the whole backdrop band proved at the six edge places of lod/band_edge.json (exit_x1, exit_x3, exit_x4,
// edge_civil_lines, edge_east_bund, edge_ring_rail; tools/bake/lod/build.ts): one sheet per place, 12 frames: three
// views looking out away from the map's middle (the place's `look`) in the four lights of the day curve (dawn 6.3,
// afternoon 15, golden 17.75, night 22):
//   eye     a car's eye, 1.7 m over the ground at the map's end in front of the place (the inside point of the edge
//           pair nearest the place's look ray, params.edgeBackM (10 m) back of it; params.atEdge false: 10 m back of
//           the place), level
//   bridge  a flyover deck's height, params.bridgeM (12 m) over the same ground, 1 degree down
//   air     300 m over the place, 150 m down at 1 km (far_ring_edge's air view)
// Shots fbs_<id>_<view>_<light>; the sheet far_band_<id> (step {sheets: true}, seqsheet.mjs). At night, per place:
// the band's lights (city('lod', {lights})): loaded, shown, one draw; at exit_x1 (params.movePlace) the moving lights
// near the place sampled twice 1 s of sim apart, positions printed: fails when none moved. Camera poses only (a look
// proof); the player stands at the place.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const DATA = window.__scriptData || {};
const places = (DATA.places || []).filter((p) => !P.places || P.places.includes(p.id));
const LIGHTS = P.lights || [['dawn', 6.3], ['afternoon', 15], ['golden', 17.75], ['night', 22]];
const BRIDGE = P.bridgeM ?? 12;
const EDGE_BACK = P.edgeBackM ?? 10;
// params.prefix names the shots and sheets (fbs); params.noLights skips the lights checks (the before, band off)
const PRE = P.prefix ?? 'fbs';
const problems = [];
const out = { places: {} };
const sheets = [];
if (places.length === 0) return S.failed('no edge places: run npm run farlod:city (it writes game/world/tiles_city/lod/band_edge.json)');
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
await D.hud(false);
const r1 = (v) => Math.round(v * 10) / 10;
for (const p of places) {
  await D.timeOfDay({ hour: 15, pin: true });
  await D.teleport([p.x, 0, p.z]);
  await S.until(() => D.state().world.ready, { sim: 30, label: `${p.id}: the ring` });
  await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells && f.skirt.loaded === f.skirt.cells && (!f.band || (f.band.loaded === f.band.tiles && f.mass.loaded === f.mass.cells)) && (P.noLights || !f.lights || f.lights.loaded !== false); }, { sim: 30, label: `${p.id}: the far ring is attached` });
  const g = D.state().player.pos[1];
  const [lx, lz] = p.look;
  // the eye and bridge views stand at the map's end in front of the place (params.atEdge, default on): the inside
  // point of the edge pair nearest the place's look ray, EDGE_BACK m back of it (the place itself often looks at its
  // own toll wall, a building or the embankment); the air view stays over the place
  let ex = p.x, ez = p.z, eg = g, edgeAt = null;
  if (P.atEdge !== false && Array.isArray(p.pairs) && p.pairs.length) {
    let best = null;
    for (const q of p.pairs) {
      const dx = q[0] - p.x, dz = q[2] - p.z;
      if (dx * lx + dz * lz <= 0) continue;
      const side = Math.abs(dx * lz - dz * lx);
      if (!best || side < best.side) best = { side, q };
    }
    if (best) {
      // the player (its vehicle) stands 40 m behind the camera, out of the frame
      await D.teleport([best.q[0] - lx * (EDGE_BACK + 40), 0, best.q[2] - lz * (EDGE_BACK + 40)]);
      await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 30, label: `${p.id}: the edge point` });
      ex = best.q[0]; ez = best.q[2]; eg = D.state().player.pos[1];
      edgeAt = [r1(ex), r1(eg), r1(ez)];
    }
  }
  const views = {
    eye: { pos: [ex - lx * EDGE_BACK, eg + 1.7, ez - lz * EDGE_BACK], target: [ex + lx * 1000, eg + 1.7, ez + lz * 1000] },
    bridge: { pos: [ex - lx * EDGE_BACK, eg + BRIDGE, ez - lz * EDGE_BACK], target: [ex + lx * 1000, eg + BRIDGE - 17, ez + lz * 1000] },
    air: { pos: [p.x, g + 300, p.z], target: [p.x + lx * 1000, g + 150, p.z + lz * 1000] },
  };
  if (edgeAt) S.log(`${p.id}: eye and bridge at the edge point ${JSON.stringify(edgeAt)}, ${Math.round(Math.hypot(ex - p.x, ez - p.z))} m out from the place`);
  const row = { ground: r1(g), night: {} };
  for (const [vid, cam] of Object.entries(views)) {
    await D.setCamera({ ...cam, fov: 70 });
    for (const [lname, hour] of LIGHTS) {
      await D.timeOfDay({ hour, pin: true });
      await S.frames(40);
      await S.shot(`${PRE}_${p.id}_${vid}_${lname}`);
      if (lname === 'night' && !P.noLights) {
        const li = await D.city('lod', { lights: { near: [p.x, p.z], r: 4000, n: 6 } });
        const bv = await D.city('lod', { bandview: true });
        row.night[vid] = { shown: li.lights.shown, draws: li.lights.draws, lightDraws: bv.lightDraws, calls: bv.calls ?? null, count: li.lights.count, moving: li.lights.moving, night: r1(li.lights.night * 100) / 100 };
        S.log(`${p.id} ${vid} night: lights ${li.lights.count} (${li.lights.moving} moving), shown ${li.lights.shown}, ${bv.lightDraws} draw(s); band ${bv.tris} triangles in ${bv.draws} draws (${JSON.stringify(bv.calls ?? null)}), rim ${bv.rimDraws}`);
        if (!li.lights.shown || bv.lightDraws !== 1) problems.push(`${p.id} ${vid}: the lights are not one shown draw at night (${li.lights.shown}, ${bv.lightDraws})`);
      }
    }
  }
  // the highway past the toll: its moving lights 1 s of sim apart
  if (p.id === (P.movePlace ?? 'exit_x1')) {
    await D.timeOfDay({ hour: 22, pin: true });
    const a = (await D.city('lod', { lights: { near: [p.x, p.z], r: 4000, n: 6 } })).cars;
    await S.waitSim(1);
    const b = (await D.city('lod', { lights: { near: [p.x, p.z], r: 4000, n: 400 } })).cars;
    const at = new Map(b.map((c) => [c[0], c]));
    const pairs = a.map((c) => { const q = at.get(c[0]); return q ? { i: c[0], from: c.slice(1), to: q.slice(1), m: r1(Math.hypot(q[1] - c[1], q[3] - c[3])) } : { i: c[0], from: c.slice(1), to: null, m: null }; });
    row.moving = pairs;
    S.log(`${p.id}: moving lights 1 s of sim apart: ${pairs.map((q) => `#${q.i} ${JSON.stringify(q.from)} -> ${JSON.stringify(q.to)} (${q.m} m)`).join('; ')}`);
    if (a.length === 0 || !pairs.some((q) => q.m > 1)) problems.push(`${p.id}: no moving light moved in 1 s`);
  }
  out.places[p.id] = row;
  sheets.push({
    name: `${PRE === 'fbs' ? 'far_band' : PRE}_${p.id}`, title: `P2-1023 backdrop band: ${p.name}`, subtitle: `${p.id}: looking out from the map's end (eye 1.7 m and ${BRIDGE} m at the edge, air 300 m over the place)`,
    timesLabel: 'light', times: LIGHTS.map(([l, h]) => `${l} ${h}`), tile: [400, 225],
    rows: Object.keys(views).map((vid) => ({ label: vid, sub: vid === 'eye' ? 'a car, 1.7 m' : vid === 'bridge' ? `a flyover, ${BRIDGE} m` : 'the air, 300 m', shots: LIGHTS.map(([l]) => `${PRE}_${p.id}_${vid}_${l}`) })),
  });
}
await D.setCamera(null);
await D.timeOfDay({ hour: 11, pin: true });
out.sheets = sheets;
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
