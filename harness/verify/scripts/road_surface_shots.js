// P2-035: the road surface at four photo sites (ITO, a CP radial, a Chandni Chowk area street, Paharganj) at about the
// play camera (2.6 m up, looking 30 m down the road), plus close shots from about 2 m of a zebra, a kerb and a road
// edge. Views are world metres of the pilot frame (the same streets as area_layout_shots.js); heading is a compass
// bearing (0 north, 90 east). The close shots find their paint and kerb with city('surface') along a line from a road
// point. The player stands 16 m behind each view (out of frame). Judged by eye against the area photos and
// REALITY_MATCH.md; the script only checks the ring is attached and the close shots found what they look at.
const S = window.__sim;
const D = S.D;
const SITES = [
  // name, x, z, heading, note
  ["rs_ito", { lat: 28.62559, lon: 77.246876 }, null, 0, "the Ring Road south of the ITO flyover, northbound (spawn pin ito_flyover_south)"],
  ["rs_cp_radial", -356.8, -1370.7, 3, "Janpath north into the CP outer circle"],
  ["rs_chandni", 340, -4154.9, 206, "Nai Sarak south of Chandni Chowk"],
  ["rs_paharganj", -984.3, -2704.2, 93, "Paharganj Main Bazar east"],
];
const problems = [];
const seen = new Set();
const out = {};
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label });
const dir = (deg) => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
// stand the player at x, z (ground height), then move it `back` metres behind the view so it is out of frame
async function stage(x, z, f, back) {
  await D.teleport([x - f[0] * back, 0, z - f[1] * back]);
  await ready(`tiles behind ${x}, ${z}`);
  await S.waitSim(0.5);
  const top = (await D.city('surface', { points: [[x, z]] }))[0];
  out[`ground_${Math.round(x)}_${Math.round(z)}`] = top.material;
  return top.drawn ? top.drawnY : top.colliderY;
}
// the first point along a line from (x, z) whose drawn material is `mat` (0.1 m steps)
async function find(x, z, f, maxM, mat) {
  const pts = [];
  for (let d = 0; d <= maxM; d += 0.1) pts.push([x + f[0] * d, z + f[1] * d]);
  const res = await D.city('surface', { points: pts });
  const hit = res.find((r) => (typeof mat === 'function' ? mat(r.material) : r.material === mat));
  seen.add(res.map((r) => r.material).filter((v, i, a) => a.indexOf(v) === i).join('/'));
  return hit ? { x: hit.x, z: hit.z, y: hit.drawnY } : null;
}
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const geo = async (p) => { const r = (await D.city('geo', { places: [{ id: 'p', lat: p.lat, lon: p.lon }] }))[0]; return [r.x, r.z]; };
for (const [name, x0, z0, heading] of SITES) {
  const [x, z] = typeof x0 === 'object' ? await geo(x0) : [x0, z0];
  const f = dir(heading);
  const y = await stage(x, z, f, 16);
  await D.setCamera({ pos: [x, y + 2.6, z], target: [x + f[0] * 30, y, z + f[1] * 30] });
  await S.waitSim(2);
  out[name] = { y: Math.round(y * 10) / 10 };
  await S.shot(name);
  if (name === 'rs_cp_radial') {
    // the footpath kerb on the left of Janpath (black and yellow) from 2 m, and the same view moved 4 cm
    const left = dir(heading - 90);
    const k = await find(x, z, left, 14, (mt) => mt !== 'road' && mt !== '');
    if (!k) problems.push(`no kerb within 14 m west of the CP view (${[...seen].join(', ')})`);
    else {
      for (const [sfx, dd] of [['', 0], ['_b', 0.04]]) {
        await D.setCamera({ pos: [k.x - left[0] * 1.5 - f[0] * (1.0 + dd), k.y + 1.2, k.z - left[1] * 1.5 - f[1] * (1.0 + dd)], target: [k.x + f[0] * (0.8 - dd), k.y + 0.05, k.z + f[1] * (0.8 - dd)] });
        await S.waitSim(1);
        await S.shot(`rs_close_kerb_cp${sfx}`);
      }
    }
  }
  if (name === 'rs_ito') {
    // the same road from 60 m (the anti-tiling and repetition check of REALITY_MATCH.md)
    await D.setCamera({ pos: [x - f[0] * 10, y + 14, z - f[1] * 10], target: [x + f[0] * 60, y, z + f[1] * 60] });
    await S.waitSim(1);
    await S.shot('rs_ito_60m');
  }
}
// close shots at ITO (Vikas Marg): the kerb and the road edge to the right of the eastbound carriageway, a zebra on
// the side road west of the crossing
{
  const [x, z] = await geo({ lat: 28.62559, lon: 77.246876 });
  const f = dir(0);
  const right = dir(90);
  const y = await stage(x, z, f, -20);
  const k = await find(x, z, right, 14, (mt) => mt !== 'road' && mt !== '');
  if (!k) problems.push(`no road edge within 14 m east of the ITO view (${[...seen].join(', ')})`);
  else {
    // the kerb from 2 m, from the road, a little ahead
    await D.setCamera({ pos: [k.x - right[0] * 1.6 - f[0] * 1.2, k.y + 1.3, k.z - right[1] * 1.6 - f[1] * 1.2], target: [k.x + f[0] * 0.6, k.y + 0.05, k.z + f[1] * 0.6] });
    await S.waitSim(1);
    await S.shot('rs_close_kerb');
    // the same view 4 cm to the side: a pair for the shimmer check (nothing may sparkle between the two)
    await D.setCamera({ pos: [k.x - right[0] * 1.6 - f[0] * 1.16, k.y + 1.3, k.z - right[1] * 1.6 - f[1] * 1.16], target: [k.x + f[0] * 0.64, k.y + 0.05, k.z + f[1] * 0.64] });
    await S.waitSim(1);
    await S.shot('rs_close_kerb_b');
    // the road edge from 2 m up, looking along the kerb
    await D.setCamera({ pos: [k.x - right[0] * 1.2, k.y + 1.8, k.z - right[1] * 1.2], target: [k.x - right[0] * 0.3 + f[0] * 3.0, k.y, k.z - right[1] * 0.3 + f[1] * 3.0] });
    await S.waitSim(1);
    await S.shot('rs_close_edge');
    out.kerb = k;
  }
  // a zebra: look along the side road of the crossing for paint
  // a zebra crossing north of the ITO crossing (bars read from tile 7_-5: x 1776.9 to 1779.4, z -1146.1 to -1143.1;
  // city('surface') leaves paint out, so the height is the road's under it)
  const zb = (await D.city('surface', { points: [[1778.1, -1144.6]] }))[0];
  const m = zb.drawn ? { x: 1778.1, z: -1144.6, y: zb.drawnY } : null;
  if (!m) problems.push('no marking found near the ITO zebra');
  else {
    await stage(m.x, m.z, [0, -1], 18);
    await D.setCamera({ pos: [m.x + 1.0, m.y + 1.7, m.z + 1.0], target: [m.x, m.y, m.z] });
    await S.waitSim(1);
    await S.shot('rs_close_zebra');
    out.zebra = m;
  }
  void y;
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
