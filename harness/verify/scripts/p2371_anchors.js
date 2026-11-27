// P2-371: the PD-02 anchors up close and in the city: Gurdwara Sis Ganj Sahib's gateway, steps and counters at about
// 3 m, its front from the median in the angle of the dated photo day_p1 (harness/design/target/PD-02/), the fountain
// chowk at 3 m and 10 m, and a high oblique of both among the Chowk's fronts. Each pose is world metres [name, eye x,
// eye height over the ground, eye z, target x, target height, target z]; the ground is the drawn surface under the eye.
// Prints the kit report of the gurudwara (its triangles per level, the level drawn, colliders, height) as LANDMARK.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-02 --script harness/verify/scripts/p2371_anchors.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const POSES = [
  ['p2371_gate_3m', 911.4, 1.7, -4327.0, 911.0, 3.6, -4321.4],
  ['p2371_counter_2m', 919.6, 1.6, -4324.4, 916.2, 1.6, -4320.6],
  ['p2371_front_photo', 962.0, 1.7, -4334.0, 885.0, 16.0, -4320.0],
  // (round 2) the corner domes as photo C7 (day_p1) frames them: from the median west of the fountain, the big kiosk at
  // the near corner and the front running away down the Chowk
  ['p2371_domes_c7', 846.0, 1.7, -4337.0, 884.0, 22.0, -4319.0],
  // the passage through the gateway at 3 m: the hall's inner door, its leaves, the lantern
  ['p2371_passage_3m', 912.4, 1.7, -4326.5, 912.4, 2.6, -4316.0],
  ['p2371_fountain_3m', 879.8, 1.7, -4339.2, 875.6, 2.6, -4335.5],
  ['p2371_fountain_10m', 887.5, 1.7, -4341.0, 875.6, 3.0, -4335.5],
  ['p2371_city_oblique', 990.0, 70.0, -4430.0, 895.0, 10.0, -4320.0],
  // (P2-624) the Sunehri Masjid beside the gurudwara, the flat khaki block of the domes_c7 view before: its front at
  // 3 m and from the Chowk at about 12 m
  ['p2624_masjid_3m', 862.0, 1.7, -4326.6, 862.0, 3.2, -4323.2],
  ['p2624_masjid_12m', 857.0, 1.7, -4335.0, 862.0, 7.5, -4323.2],
];
const only = P.only || null;
const light = (() => {
  const h = D.state().time ? D.state().time.hour : 15;
  return h >= 5.5 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night';
})();
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const groundAt = async (x, z, fallback) => {
  const s = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  return Number.isFinite(s.colliderY) ? s.colliderY : Number.isFinite(s.drawnY) ? s.drawnY : fallback;
};
for (const [name, ex, eh, ez, tx, th, tz] of POSES) {
  if (only && !only.includes(name)) continue;
  // the player 14 m behind the eye, out of frame
  const dx = tx - ex;
  const dz = tz - ez;
  const d = Math.hypot(dx, dz) || 1;
  await D.teleport([ex - (dx / d) * 14, 0, ez - (dz / d) * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const py = D.state().player.pos[1];
  const gy = await groundAt(ex, ez, py);
  const ty = await groundAt(tx, tz, gy);
  await D.setCamera({ pos: [ex, gy + eh, ez], target: [tx, ty + th, tz] });
  await S.waitSim(2);
  S.log(`POSE ${name}: eye ${ex}, ${Math.round((gy + eh) * 10) / 10}, ${ez} target ${tx}, ${Math.round((ty + th) * 10) / 10}, ${tz}`);
  await S.shot(`${name}_${light}`);
  if (name === 'p2371_gate_3m' || name === 'p2371_city_oblique') {
    const k = await D.city('kit', {});
    const lm = ((k && k.landmarks) || []).find((e) => e.id === 'gurdwara_sis_ganj_sahib_q5620491');
    S.log(`LANDMARK ${name}: ${lm ? JSON.stringify({ tier: lm.tier, recipe: lm.recipe, built: lm.built, triangles: lm.triangles, level: lm.level, distance: lm.distance, colliders: lm.colliders, heightM: lm.heightM, registryHeightM: lm.registryHeightM, worship: lm.worship, combatArena: lm.combatArena }) : 'not in the kit report'}`);
  }
}
await D.setCamera(null);
return S.ok({ light });
