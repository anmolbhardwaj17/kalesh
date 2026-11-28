// P2-700: the crowd lineup. The owner's MakeHuman bodies stand in a row in the course scene (people('lineup'),
// game/debug/mh_lineup.gd: the raw FBX read with Godot's own FBX import, plain grey, A-pose rest), each beside a 2 m pole
// with 10 cm bands and a red bar at the manifest height (game/data/people/mh_bodies.json). Input only: nothing moves the
// player; the sim is held for every shot; day light (scenario query light=afternoon).
// Shots: lineup_row (the whole row from the front), per body lineup_<body>_front and lineup_<body>_side at the close
// distance (3 m). Checks per body: the height Godot draws within 2 cm of the manifest, the feet within 2 cm of the
// ground, 53 bones, the toes toward +Z (the front camera's side).
// Params: bodies [ids] (default all 17), close (camera distance, m, 3), count (bodies in the row, repeated in more rows:
// a cost probe; with count over the body list the per-body shots are skipped and perf is read with and without the row).
// `node tools/characters/mh_intake.mjs --sheet` draws harness/reports/characters/mh_lineup.jpg from the shots.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const AT = [-150, 0, 60];
const SPACING = 1.8;
const close = P.close || 3;
await D.load('course');
await S.frames(3);
D.hud(false);
await S.waitSim(0.4);
await D.hold({ at: D.clock().t + 1e-4 });
await S.until(() => D.hold().paused, { sim: 2, label: 'hold' });
const problems = [];
const out = {};
const opts = { at: AT, spacing: SPACING };
if (P.bodies) opts.bodies = P.bodies;
if (P.count) opts.count = P.count;
const r = await D.people('lineup', opts);
if (!r || r.error || !r.bodies) {
  await D.hold({ release: true });
  return S.failed(`people('lineup') answered ${JSON.stringify(r)}`);
}
out.count = r.count;
out.triangles = r.triangles;
out.loadMs = r.loadMs;
out.boneNames = r.bodies[0].boneNames;
const row = r.bodies.filter((b, i) => i < (P.bodies || []).length || (!P.bodies && i < 17));
out.bodies = row.map((b) => ({ id: b.id, heightM: b.heightM, manifestHeightM: b.manifestHeightM, offCm: Math.round((b.heightM - b.manifestHeightM) * 1000) / 10, feetY: b.feetY, bones: b.bones, shapeKeys: b.shapeKeys, triangles: b.triangles, surfaces: b.surfaces, frontZ: b.frontZ }));
for (const b of out.bodies) {
  if (!(Math.abs(b.heightM - b.manifestHeightM) <= 0.02)) problems.push(`${b.id}: drawn ${b.heightM} m tall, manifest ${b.manifestHeightM} m (within 2 cm)`);
  if (!(Math.abs(b.feetY) <= 0.02)) problems.push(`${b.id}: feet at ${b.feetY} m (within 2 cm of the ground)`);
  if (b.bones !== 53) problems.push(`${b.id}: ${b.bones} bones in Godot's skeleton (53)`);
  if (!(b.frontZ > 0)) problems.push(`${b.id}: toes toward ${b.frontZ > 0 ? '+Z' : '-Z'} (want +Z)`);
}
S.log('lineup', out.bodies.map((b) => `${b.id} ${b.heightM} m (manifest ${b.manifestHeightM}, ${b.offCm} cm)`).join(', '));
const shoot = async (name, pos, target, fov) => {
  await D.setCamera({ pos, target, fov });
  await S.frames(4);
  await S.shot(name);
};
const span = (row.length - 1) * SPACING;
const cx = AT[0] + span / 2;
await shoot('lineup_row', [cx, 1.1, AT[2] + Math.max(8, span * 0.95)], [cx, 0.85, AT[2]], 36);
if (!P.count || P.count <= row.length) {
  for (const b of r.bodies.slice(0, row.length)) {
    const [x, y, z] = b.pos;
    // only this body and the pole of the view are shown (a view switch, nothing moves). Front: south of the body (it
    // faces +Z), level with 1 m so the whole 2 m pole fits; side: west of it
    await D.people('lineup', { solo: b.id, view: 'front' });
    await shoot(`lineup_${b.id}_front`, [x + 0.35, y + 1.0, z + close], [x + 0.35, y + 1.0, z], 45);
    await D.people('lineup', { solo: b.id, view: 'side' });
    await shoot(`lineup_${b.id}_side`, [x - close, y + 1.0, z - 0.2], [x, y + 1.0, z - 0.2], 45);
  }
  await D.people('lineup', { solo: '' });
} else {
  // cost probe: the row in view, then cleared
  await D.setCamera({ pos: [cx, 1.6, AT[2] + 14], target: [cx, 0.9, AT[2] - 10], fov: 50 });
  await S.frames(10);
  const on = await D.perf(1500);
  await D.people('lineup', { clear: true });
  await S.frames(10);
  const off = await D.perf(1500);
  out.cost = { people: r.count, on: { drawCalls: on.drawCalls, triangles: on.triangles, frameP50: on.frameMs?.p50, cpuMs: on.cpuMs }, off: { drawCalls: off.drawCalls, triangles: off.triangles, frameP50: off.frameMs?.p50, cpuMs: off.cpuMs } };
  S.log(`LINEUP COST ${r.count} raw bodies: draw calls ${on.drawCalls} (without ${off.drawCalls}), triangles ${on.triangles} (without ${off.triangles}), frame p50 ${on.frameMs?.p50} ms (without ${off.frameMs?.p50})`);
}
await D.setCamera(null);
if (!P.keep) await D.people('lineup', { clear: true });
await D.hold({ release: true });
S.log('crowd_lineup', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
