// P2-745: the A/B views of the scanned ground sets (content pilot, --surfaces=sets): the worn asphalt on the road, the
// footway's interlocking pavers and the Chowk's red sandstone paving. The scenario ground_sets boots with the switch on,
// ground_sets_off without it, both in the afternoon; both run this script and take the same poses, so the shots pair
// up by name (gs_<view>_<on|off>):
// the Janpath kerb at CP from 1 m and 2 m (mv_close_kerb and mv_kerb_cp, the material_views poses: asphalt, kerb and
// footway pavers) and the footway along it at eye height (mv_footpath_cp); the golden Chowk crossing at eye height
// (pd01_crossing_chowk, the fixed golden view: where a repeat of the 2 m scans would show) and its sandstone from 1.6 m
// (pd01_chowk_close); the asphalt of Netaji Subhash Marg by the crossing from 1.4 m (pd01_road_close).
// The switch is a boot arg: the script writes no flag and no material; it stages the views as every view script does
// (teleport the player near, set the camera) and reads state().world.buildings.surfaceSets: with params.sets the sets
// must load and be read by road and ground materials, without it they must stay off. It prints the video memory at the
// crossing (criterion 4: compare the on and off runs).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const tag = P.sets ? 'on' : 'off';
const out = { tag, views: [] };
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const sets = () => (D.state().world.buildings || {}).surfaceSets || {};
if (P.sets) {
  await S.until(() => sets().loaded || (sets().missing || []).length > 0, { sim: 300, label: 'the surface sets loaded (low priority pool work: behind the boot landmark builds on a loaded machine)' });
  const s = sets();
  out.sets = s;
  S.log('surface sets', s);
  if (!s.loaded) return S.failed(`the surface sets did not load: missing ${JSON.stringify(s.missing)}`, out);
  if (!(s.ground > 0)) return S.failed('no road or ground material reads the surface sets', out);
} else {
  out.sets = sets();
  if (out.sets.on || out.sets.loaded) return S.failed('the surface sets are on without --surfaces=sets', out);
}
const shot = async (name) => {
  await S.waitSim(1.5);
  await S.shot(`gs_${name}_${tag}`);
  out.views.push(name);
};
const dir = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
async function find(x, z, f, maxM, test) {
  const pts = [];
  for (let d = 0; d <= maxM; d += 0.1) pts.push([x + f[0] * d, z + f[1] * d]);
  const res = await D.city('surface', { points: pts });
  const hit = res.find((r) => test(r.material));
  return hit ? { x: hit.x, z: hit.z, y: hit.drawnY, material: hit.material } : null;
}

// 1. the Janpath kerb at CP (material_views.js section 3, the same poses)
{
  const [x, z, heading] = [-356.8, -1370.7, 3];
  const f = dir(heading);
  const left = dir(heading - 90);
  await D.teleport([x - f[0] * 16, 0, z - f[1] * 16]);
  await S.tilesReady('Janpath: tiles attached');
  await S.waitSim(0.5);
  const k = await find(x, z, left, 14, (mt) => mt !== 'road' && mt !== '');
  if (!k) return S.failed('no kerb within 14 m west of the Janpath view', out);
  out.kerb = k.material;
  await D.setCamera({ pos: [k.x - left[0] * 1.5 - f[0] * 1.0, k.y + 1.2, k.z - left[1] * 1.5 - f[1] * 1.0], target: [k.x + f[0] * 0.8, k.y + 0.05, k.z + f[1] * 0.8] });
  await shot('mv_kerb_cp');
  await D.setCamera({ pos: [k.x - left[0] * 0.95 - f[0] * 0.3, k.y + 0.75, k.z - left[1] * 0.95 - f[1] * 0.3], target: [k.x + f[0] * 0.7, k.y + 0.05, k.z + f[1] * 0.7] });
  await shot('mv_close_kerb');
  // the materials the view draws, by shader (the variant names its file: road_sets_b, ground_cover_sets)
  out.kerbMaterials = (await D.city('materials', { nearM: 25 })).materials.filter((m) => m.blocks >= 20).map((m) => m.material);
  S.log('materials at mv_close_kerb', out.kerbMaterials);
  await D.setCamera({ pos: [k.x + left[0] * 1.2 - f[0] * 2.0, k.y + 1.7, k.z + left[1] * 1.2 - f[1] * 2.0], target: [k.x + left[0] * 1.0 + f[0] * 10, k.y + 0.2, k.z + left[1] * 1.0 + f[1] * 10] });
  await shot('mv_footpath_cp');
  // the footway's pavers from 1.6 m, looking down along it
  await D.setCamera({ pos: [k.x + left[0] * 1.0 - f[0] * 1.0, k.y + 1.6, k.z + left[1] * 1.0 - f[1] * 1.0], target: [k.x + left[0] * 1.3 + f[0] * 2.0, k.y, k.z + left[1] * 1.3 + f[1] * 2.0] });
  await shot('cp_footway_close');
}
// 2. the golden Chowk crossing (golden_pd01_close.js) and its paving and road up close
const VIEWS = [
  // [name, eye [x, z], target [x, z], eye height, target height]
  ['pd01_crossing_chowk', [1333.6, -4303.8], [1293.7, -4306.59], 1.7, 1.7],
  ['pd01_chowk_close', [1313.6, -4304.8], [1310.6, -4305.0], 1.6, 0.0],
  ['pd01_road_close', [1333.6, -4303.8], [1333.6, -4300.8], 1.4, 0.0],
  ['pd01_market_fp_n', [1306.5, -4187.8], [1313.45, -4227.19], 1.7, 0.5],
];
for (const [name, eye, look, h, th] of VIEWS) {
  const fl = Math.hypot(look[0] - eye[0], look[1] - eye[1]) || 1;
  await D.teleport([eye[0] - ((look[0] - eye[0]) / fl) * 3, 0, eye[1] - ((look[1] - eye[1]) / fl) * 3]);
  await S.tilesReady(`${name}: tiles attached`);
  await S.waitSim(0.5);
  const top = (await D.city('surface', { points: [eye, look] }));
  const gy = top[0].drawn ? top[0].drawnY : D.state().player.pos[1];
  const ty = top[1].drawn ? top[1].drawnY : gy;
  out[`${name}_ground`] = [top[0].material, top[1].material];
  await D.setCamera({ pos: [eye[0], gy + h, eye[1]], target: [look[0], ty + th, look[1]] });
  await shot(name);
  if (name === 'pd01_crossing_chowk') {
    const pf = await D.perf(600);
    out.memory = { videoMB: Math.round(pf.gpuMB * 10) / 10, textureMB: Math.round(pf.textureMB * 10) / 10, setsMB: sets().mb || 0 };
    S.log(`MEMORY ${tag}: video ${out.memory.videoMB} MB, textures ${out.memory.textureMB} MB, sets ${out.memory.setsMB} MB`);
  }
}
await D.setCamera(null);
out.after = sets();
return S.ok(out);
