// P2-744: the A/B views of the scanned wall sets (content pilot, --surfaces=sets). The scenario surface_sets boots with the
// switch on, surface_sets_off without it, both at 9.30 in the morning (the sun low in the east-southeast: the gali wall
// and the east facing market fronts stand in its light, so their relief shows); both run this script and take the same
// poses, so the shots pair up by name:
// the wall foot in the gali off Chandni Chowk at knee height from 1.6 m (mv_close_wall_base, the material_views pose),
// the golden market footpath at eye height (pd01_market_fp_n, golden_pd01_close.js), and the market fronts of the pilot
// block (blueprint chandni_chowk_main M1 to M3) from 3, 15 and 60 m. The switch is a boot arg: the script writes no flag
// and no material; it stages the views as every view script does (teleport the player near, set the camera) and reads
// state().world.buildings.surfaceSets: with params.sets the sets must load and be read by the kit materials, without it
// they must stay off. Shots sets_<view>_<on|off>.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.sets ? 'on' : 'off';
const out = { tag };
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const sets = () => (D.state().world.buildings || {}).surfaceSets || {};
if (P.sets) {
  await S.until(() => sets().loaded || (sets().missing || []).length > 0, { sim: 300, label: 'the surface sets loaded (low priority pool work: behind the boot landmark builds on a loaded machine)' });
  const s = sets();
  out.sets = s;
  S.log('surface sets', s);
  if (!s.loaded) return S.failed(`the surface sets did not load: missing ${JSON.stringify(s.missing)}`, out);
  if (!(s.materials > 0)) return S.failed('no material reads the surface sets', out);
} else {
  out.sets = sets();
  if (out.sets.on || out.sets.loaded) return S.failed('the surface sets are on without --surfaces=sets', out);
}
const settle = async (label) => {
  await S.tilesReady(label);
  await S.waitSim(1.5);
};
const shot = async (name) => {
  await S.shot(`sets_${name}_${tag}`);
};
// 1. the gali wall foot (material_views.js: wallView mv_doors_gali, then the knee height pose)
{
  const [x, y, z, nx, nz, o, back] = [87.8, 225.8, -4276.4, 1.0, 0.08, 1.5, 3];
  const [tx, tz] = [nz, -nx];
  await D.teleport([x + nx * o - tx * (back + 8), y, z + nz * o - tz * (back + 8)]);
  await settle('gali: tiles attached');
  await D.setCamera({ pos: [x + 1.6, y + 0.9, z + 0.13 + 1.2], target: [x, y + 0.25, z - 0.6] });
  await S.waitSim(1.5);
  await shot('mv_close_wall_base');
  // the same wall at eye height from 2.2 m (the doors and plaster up close)
  await D.setCamera({ pos: [x + 2.2, y + 1.6, z + 0.18 - 3.0], target: [x, y + 1.2, z - 3.0] });
  await S.waitSim(1);
  await shot('mv_doors_gali_close');
}
// 2. the golden market footpath and the market fronts (world metres of the golden views)
const VIEWS = (P.views || [
  // [name, eye [x, z], target [x, z], eye height, target height]
  ['pd01_market_fp_n', [1306.5, -4187.8], [1313.45, -4227.19], 1.7, 0.5],
  // (the market front of M3 faces east at about x 1290 at z -4214 and x 1281.5 at z -4180, behind its 7 m walk and the
  // service lane: city('surface') along z -4214 and -4180)
  ['pd01_front_3m', [1293.2, -4214.0], [1289.0, -4214.6], 1.7, 2.0],
  ['pd01_front_15m', [1305.0, -4211.0], [1289.0, -4213.5], 1.7, 3.0],
  ['pd01_front_60m', [1317.0, -4265.0], [1290.0, -4214.0], 1.7, 4.0],
]);
for (const [name, eye, look, h, th] of VIEWS) {
  const fl = Math.hypot(look[0] - eye[0], look[1] - eye[1]) || 1;
  await D.teleport([eye[0] - ((look[0] - eye[0]) / fl) * 3, 0, eye[1] - ((look[1] - eye[1]) / fl) * 3]);
  await settle(`${name}: tiles attached`);
  const gy = D.state().player.pos[1];
  await D.setCamera({ pos: [eye[0], gy + h, eye[1]], target: [look[0], gy + th, look[1]] });
  await S.waitSim(1.5);
  await shot(name);
  if (name === 'pd01_market_fp_n') {
    // the video memory at the same view (P2-744 criterion: the switch on adds 40 MB or less; compare the on and off runs)
    const pf = await D.perf(600);
    out.memory = { videoMB: Math.round(pf.gpuMB * 10) / 10, textureMB: Math.round(pf.textureMB * 10) / 10, setsMB: sets().mb || 0 };
    S.log(`MEMORY ${tag}: video ${out.memory.videoMB} MB, textures ${out.memory.textureMB} MB, sets ${out.memory.setsMB} MB`);
  }
}
await D.setCamera(null);
out.after = sets();
return S.ok(out);
