// P2-038: the plot edges and lived-in ground, at the views of the area layout studies (area_layout_shots.js, P2-078)
// that show the ground between the kerb and the buildings, plus a few closer views of the new pieces (the CP parking
// band from above, a compound wall at ITO, a construction site, the roadworks, a stand). Eye height street views with
// the player 14 m behind the camera, out of frame. Heading is a compass bearing (0 north, 90 east); -1 = top view
// (camera `h` metres over the point); -2 = oblique view of the point (camera `h` up, south-east of it, the player at the
// point). Params (scenario `params`): {only: [name prefixes]}. Judged by eye; the script
// checks the ring is attached, the plots system is live and no tile was refused.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const only = P.only || null;
const VIEWS = [
  ["cp_inner_st1", -253.2, -1650.3, 70, 1.7, "inner circle parking band south-east, F block"],
  ["cp_inner_st2", -341.1, -1966.2, 95, 1.7, "middle circle north between C and K blocks"],
  ["cp_inner_st3", -502.6, -1850.3, 303, 1.7, "inner circle north-west carriageway, along B block"],
  ["cp_band_top", -232, -1640, -1, 70, "the F block parking band from 70 m up"],
  ["cp_outer_st1", -81.1, -1589.4, 25, 1.7, "outer circle at Barakhamba Road, north along M block"],
  ["chandni_main_st1", 968.9, -4323.1, 273, 1.7, "Chandni Chowk west past Sis Ganj"],
  ["chandni_main_st2", 389.6, -4370.2, 93, 1.7, "Chandni Chowk east from Town Hall"],
  ["ito_st1", 1898.1, -1262.5, 90, 1.7, "Vikas Marg east to the crossing"],
  ["ito_st2", 1774.3, -1431.4, 174, 1.7, "Bahadur Shah Zafar Marg south to ITO"],
  ["ito_works", 2044, -1275, -2, 16, "the roadworks on Vikas Marg (oblique)"],
  ["paharganj_stand", -472, -2767, -2, 16, "the auto queue on the station approach road (oblique)"],
  ["cp_stand", -475, -1758, -2, 16, "the auto stand by Rajiv Chowk gates 7 and 8 (oblique)"],
  ["site_kartavya", 165, -496, -2, 22, "a construction site off Kartavya Path (oblique)"],
  ["jantar_st1", -644.1, -983.6, 99, 1.7, "Sansad Marg north"],
  ["paharganj_st2", -510.1, -2847.1, 82, 1.7, "station forecourt, east"],
  ["janpath_st1", -373, -1094.4, 4, 1.7, "Janpath market stretch north"],
  ["india_gate_st1", 382.6, 444.8, 93, 1.7, "Kartavya Path walk, east to India Gate"],
  ["cp_middle_top", -341.1, -1966.2, -1, 60, "the Middle Circle north from 60 m up: back faces, parking both sides"],
  ["com_top", -373, -1094.4, -1, 80, "a commercial street from above: the Janpath market stretch"],
  ["res_top", 997, -1090, -1, 80, "a residential street from above: compounds east of Mandi House"],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const problems = [];
const out = {};
for (const [name, x, z, heading, h] of VIEWS) {
  if (only && !only.some((p) => name.startsWith(p))) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = heading < 0 ? 0 : Math.sin(rad);
  const fz = heading < 0 ? 0 : -Math.cos(rad);
  const ok = await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  // the player's height right after a teleport can still be the old place's (paharganj_st2 after jantar_st1 put the
  // camera 4 m under the station forecourt, verifier 2026-11-15): wait until it stands at the new place, on the ground
  const px = x - fx * 14;
  const pz = z - fz * 14;
  await S.until(() => { const p = D.state().player; return p.grounded && Math.hypot(p.pos[0] - px, p.pos[2] - pz) < 3; }, { sim: 10, label: `${name}: the player on the ground` });
  await S.waitSim(0.5);
  const y = D.state().player.pos[1];
  if (heading < -1.5) await D.setCamera({ pos: [x + h * 0.7, y + h, z + h * 0.9], target: [x, y, z] });
  else if (heading < 0) await D.setCamera({ pos: [x, y + h, z + h * 0.35], target: [x, y, z] });
  else await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + 1.2, z + fz * 40] });
  await S.waitSim(heading < 0 ? 3 : 2);
  const w = D.state().world;
  out[name] = { teleport: ok, plots: w.plots || null };
  await S.shot(name);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
const w = D.state().world;
if (!w.plots || !w.plots.tiles) problems.push('the plots system has no live tile (no plots.json in the tile folder? npm run plots)');
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
