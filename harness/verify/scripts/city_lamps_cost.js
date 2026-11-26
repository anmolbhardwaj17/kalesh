// P2-075 perf: the GPU cost of the street lamp night rig (game/render/street_lamps.gd: up to 14 real SpotLights near the
// camera, projected pool decals under and past them, haze halos) in three night views: the ITO junction from 30 m up, the CP
// inner circle at street eye and a street off Chandni Chowk at street eye. Same ballast method as
// city_buildings_busiest.js (harness/bin/ballast.mjs): the frame with the rig on minus the frame with it off (stream
// lamps: lights 0, no decals, no halos; the street glow stays, it is the readability floor), the median of 4
// alternating pairs. Also the cost of the lights alone (rig on minus lights 0). Budget: FIDELITY_BAR.md lights line.
const S = window.__sim;
const D = S.D;
const params = window.__scriptParams || {};
const BUDGET = params.budgetMs ?? 0.8;
// lights 99: the rig's own cap (set_ab clamps)
// (P2-441) `extras`: the landmarks' flood glare and spill (game/world/landmarks/flood_light.gd), part of the night light
// extras: on with the rig, off with it
const FULL = { lights: 99, decals: true, halos: true, glow: true, extras: true };
const OFF = { lights: 0, decals: false, halos: false, glow: true, extras: false };
const NOLIGHTS = { lights: 0, decals: true, halos: true, glow: true, extras: true };
const poses = params.poses || [
  { id: 'ito_junction', tp: [1773.4, 209.8, -1234.9], pos: [1803, 238, -1195], target: [1773, 209, -1235] },
  { id: 'cp_street_eye', tp: [-351.9, 214.6, -1616.7], pos: [-392.2, 216.3, -1634.8], target: [-440, 218.0, -1670] },
  { id: 'chandni_street', tp: [1143.4, 220, -4161], pos: [1143.1, 222.7, -4192], target: [1143.0, 222.2, -4240] },
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const next = (n, f) => {
  if (!(f > 0)) return Math.round(n * 1.5);
  if (f < 12) return Math.round(n * Math.min(3, Math.max(1.5, 15 / f)));
  if (f > 20) return Math.max(1, Math.round(n * (15 / f)));
  return null;
};
let n = 1200;
await D.bench('blank', { on: true });
try {
  for (let i = 0; i < 6; i++) {
    await D.bench('ballast', { n });
    await D.perf(300);
    const nn = next(n, (await D.perf(700)).frameMs?.p50);
    if (nn == null) break;
    n = nn;
  }
} finally {
  await D.bench('ballast', { n: 0 });
  await D.bench('blank', { on: false });
}
const median = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000);
// alternating pairs of two rig settings: the median of (a - b) frame p50 (and GPU p50 where the driver gives it)
const ab = async (a, b) => {
  const fa = [], fb = [], ga = [], gb = [];
  for (let r = 0; r < 4; r++) {
    for (const first of r % 2 ? [false, true] : [true, false]) {
      await D.stream('lamps', first ? a : b);
      await D.perf(400);
      const w = await D.perf(1500);
      (first ? fa : fb).push(w.frameMs?.p50);
      if (w.gpuMs && w.gpuMs.p50 > 0) (first ? ga : gb).push(w.gpuMs.p50);
    }
  }
  const frame = median(fa.map((v, i) => v - fb[i]));
  const gpu = ga.length === fa.length ? median(ga.map((v, i) => v - gb[i])) : null;
  return { ms: r3(gpu ?? frame), frameMs: r3(frame), gpuMs: r3(gpu), pairs: fa.map((v, i) => r3(v - fb[i])) };
};
const out = { ballastN: n, poses: {} };
const problems = [];
for (const p of poses) {
  await D.teleport(p.tp);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 20, label: `${p.id}: tiles attached` });
  await D.setCamera({ pos: p.pos, target: p.target });
  await D.stream('lamps', FULL);
  await S.waitSim(2);
  const plain = await D.perf(1000);
  const lamps = D.state().time.live.streetLamps;
  let rig, lights;
  await D.bench('ballast', { n });
  try {
    rig = await ab(FULL, OFF);
    lights = await ab(FULL, NOLIGHTS);
  } finally {
    await D.bench('ballast', { n: 0 });
    await D.stream('lamps', FULL);
  }
  out.poses[p.id] = { rig, lights, drawCalls: plain.drawCalls ?? null, lamps };
  S.log(p.id, out.poses[p.id]);
  await S.shot(`city_lamps_cost_${p.id}`);
  if (!(rig.ms <= BUDGET)) problems.push(`${p.id}: street lamp rig GPU cost ${rig.ms} ms, budget ${BUDGET} ms`);
}
await D.setCamera(null);
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
