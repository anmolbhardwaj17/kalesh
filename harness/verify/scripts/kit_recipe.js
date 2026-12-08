// P2-959: the kit pieces the zone family's recipe lays on the frame masses (game/world/systems/mass_pieces.gd,
// game/world/kits/kit_recipe.gd). Two uses:
// - after a real-input drive (scenario kit_recipe_drive: grey_timed_drives.js drives city_far_drive.json from India
//   Gate into the frame first): shoots the chase camera where the drive ended (kit_recipe_drive_end) and checks the
//   live tiles lay pieces by family (state().world.city.pieces);
// - a look proof (params.views, scenario kit_recipe_k2): teleport stages each place, then fixed cameras on the free ground in front of a
//   street front (eye10, eyeRoad, outside every mass) and 70 m up; shots kit_recipe_<id>_<10m|road|air><_tag>. params.requireMade: the family rows
//   (--kit-families fixture) must lay that Blender piece (made list, byKind.piece over 0).
// Logs the pieces info, the masses info and the frame cost (perf over 2 s, with the machine load in the report).
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const log = [];
const problems = [];
const tag = P.tag ? `_${P.tag}` : '';
await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
const pieces = () => (D.state().world.city || {}).pieces;
const check = (where) => {
  const p = pieces();
  if (!p) return problems.push(`${where}: no pieces system (state().world.city.pieces is null)`);
  if (!(p.tiles > 0) || !(p.instances > 0)) problems.push(`${where}: no live tile lays pieces (${JSON.stringify(p)})`);
  if (P.requireMade && !(p.made || []).includes(P.requireMade)) problems.push(`${where}: ${P.requireMade} is not laid (made ${JSON.stringify(p.made)})`);
  // the Blender piece is laid only where the made family stands (P.requireFamily on the live tiles)
  if (P.requireMade && (!P.requireFamily || ((p.byFamily || {})[P.requireFamily] || 0) > 0) && !((p.byKind || {}).piece > 0)) problems.push(`${where}: no bay is a Blender piece (${JSON.stringify(p.byKind)})`);
  log.push(`${where}: pieces ${JSON.stringify(p)}`);
};
const cost = async (where) => {
  const f = await D.perf(2000);
  log.push(`${where}: frame p50 ${f.frameMs && f.frameMs.p50} p95 ${f.p95FrameMs} ms, cpu ${JSON.stringify(f.cpuMs)} gpu ${JSON.stringify(f.gpuMs)}, draws ${f.drawCalls}, tris ${f.triangles}`);
};
if (!P.views) {
  await S.frames(60);
  check('drive end');
  await cost('drive end');
  await window.__shot(`kit_recipe_drive_end${tag}`);
} else {
  D.hud(false);
  for (const p of P.views) {
    const ok = await D.teleport([p.x, 0, p.z]);
    await S.frames(30);
    const y = Number(D.state().player.pos[1]) || 0;
    // the street front at p.front [x, z], seen along p.look (unit [x, z] from the eye to the front)
    // eye10 and eyeRoad are on the free ground in front of the front (outside every mass, picked from the masses
    // files: a look proof eye inside a mass sees its pieces from behind); the air eye is 90 m back and 70 m up
    for (const [name, eye, up] of [['10m', p.eye10, 1.7], ['road', p.eyeRoad, 1.7], ['air', null, 70]]) {
      const ex = eye ? eye[0] : p.front[0] - p.look[0] * 90;
      const ez = eye ? eye[1] : p.front[1] - p.look[1] * 90;
      // the road view looks along the lane (the wall's direction, 30 m on), the others at the front
      const tgt = name === 'road' ? [ex - p.look[1] * 30, y + up + 1, ez + p.look[0] * 30] : [p.front[0], y + (name === 'air' ? 0 : up + 2), p.front[1]];
      await D.setCamera({ pos: [ex, y + up, ez], target: tgt });
      await S.frames(40);
      await window.__shot(`kit_recipe_${p.id}_${name}${tag}`);
    }
    check(p.id);
    await cost(p.id);
    log.push(`${p.id}: teleport ${ok}, ground y ${y.toFixed(1)}, masses ${JSON.stringify((D.state().world.city || {}).masses)}`);
  }
  await D.setCamera(null);
}
return { ok: problems.length === 0, reason: problems.join('; '), log };
