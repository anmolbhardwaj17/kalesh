// P2-442 aviation obstruction lamps (game/render/beacons.gd): the red lamps on the Lal Mandir's shikhara tips, the tall
// building groups and the Signature Bridge pylon, at night, blinking about 1 s on and 1 s off, every lamp of a site in
// step, off by day. For each view (a site near [x, z], a camera `dist` metres from it along `from` (compass degrees
// from the site toward the camera), `up` metres over the ground) two shots 1 s apart: the first in the middle of the
// site's on time, the second 1 s later (off). The luma of a 5 px square round each lamp on the screen is read in both
// (city('pixels')). Then the day check: the clock to 13:00, the lamps lit count (0 by day).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2442_beacons.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || [
  // the Lal Mandir's spires from the Chowk (north of the temple, the owner's crossing view) and from the east walk of
  // Netaji Subhash Marg north of the Chowk (golden_pd01_fortedge.js frame), 50 m and 200 m off, eye 1.6 m
  { id: 'spires_50m', at: [1274, -4281], kind: 'spire', cam: [1284, -4334], up: 1.6 },
  { id: 'spires_200m', at: [1274, -4281], kind: 'spire', cam: [1300, -4476], up: 1.6 },
  // a tower group of the centre 1 km off, from a terrace 30 m up; the Signature Bridge pylon 1 km off
  { id: 'cp_towers_1km', at: [250, -1950], kind: 'tower', dist: 1000, from: 180, up: 30, r: 600 },
  { id: 'pylon_1km', at: [1389, -9940], kind: 'pylon', dist: 1000, from: 200, up: 20, r: 400 },
];
const r = async (p) => {
  const x = await p;
  return x && x.result !== undefined ? x.result : x;
};
await S.until(() => D.state().world && D.state().world.ready, { sim: 40, label: 'the city ring is attached' });
const out = { views: [], counts: null };
for (const v of VIEWS) {
  const info0 = await r(D.city('beacons', { at: v.at, r: v.r || 120 }));
  out.counts = info0.kinds;
  const sites = (info0.near || []).filter((s) => s.kind === v.kind).sort((a, b) => b.lamps - a.lamps);
  if (!sites.length) {
    out.views.push({ id: v.id, error: `no ${v.kind} site within ${v.r || 120} m of ${v.at}` });
    continue;
  }
  const site = sites[0];
  const tgt = site.c;
  const b = v.cam ? Math.atan2(v.cam[0] - tgt[0], -(v.cam[1] - tgt[2])) : (v.from * Math.PI) / 180;
  const cx = v.cam ? v.cam[0] : tgt[0] + Math.sin(b) * v.dist;
  const cz = v.cam ? v.cam[1] : tgt[2] - Math.cos(b) * v.dist;
  const dist = Math.hypot(cx - tgt[0], cz - tgt[2]);
  await D.setCamera(null);
  // the player stands 8 m behind the camera, out of the view
  await D.teleport([cx + Math.sin(b) * 8, 0, cz - Math.cos(b) * 8, b + Math.PI]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0, { sim: 120, label: 'tiles attached' });
  await S.waitSim(P.warm || 2);
  const pr = await D.stream('probe', { x: cx, z: cz });
  const gy = pr && pr.drawn ? pr.drawnY : pr && pr.hit ? pr.colliderY : ((D.state().player || {}).pos || [0, 0, 0])[1];
  const eye = [cx, gy + v.up, cz];
  const look = [tgt[0], tgt[1] - (v.kind === 'spire' ? 9 : 0), tgt[2]];
  await D.setCamera({ pos: eye, target: look });
  await D.frames(6);
  // wait for the middle of the site's on time (phase + t * 0.5 = 0.25 mod 1)
  const t0 = (await r(D.city('beacons', {}))).t;
  const wait = (((0.25 - site.phase - t0 * 0.5) % 1) + 1) % 1 / 0.5;
  if (!site.steady) await S.waitSim(wait);
  const shots = [];
  let rects = null;
  for (const k of [0, 1]) {
    if (k === 1) await S.waitSim(1.0);
    const name = `p2442_${v.id}_${k === 0 ? 'a' : 'b'}`;
    await S.shot(name);
    const st = await r(D.city('beacons', { at: [tgt[0], tgt[2]], r: 30, listed: true }));
    if (!rects) rects = (st.listed || []).filter((q) => q[0] > 3 && q[1] > 3 && q[0] < 1277 && q[1] < 717 && Math.abs(q[2] - dist) < dist * 0.25 + 15).slice(0, 8).map((q) => [Math.round(q[0]) - 2, Math.round(q[1]) - 2, 5, 5]);
    const px = rects.length ? await r(D.city('pixels', { rects })) : { rects: [] };
    const lumas = px.rects.map((q) => q.luma);
    shots.push({ shot: name, t: st.t, on: (st.near || []).filter((s) => s.kind === v.kind).map((s) => s.on), drawn: (st.listed || []).length, onScreen: (st.listed || []).filter((q) => q[0] >= 0 && q[1] >= 0 && q[0] < 1280 && q[1] < 720).length, lumaMax: lumas.length ? Math.max(...lumas) : null, lumas, rgb: px.rects.slice(0, 2).map((q) => q.rgb) });
  }
  out.views.push({ id: v.id, site: { c: tgt, lamps: site.lamps, steady: site.steady, phase: site.phase }, eye: eye.map((x) => Math.round(x)), dist: Math.round(dist), shots });
}
// by day: the lamps are off
await D.timeOfDay({ hour: 13, pin: true });
await S.waitSim(1.5);
const day = await r(D.city('beacons', {}));
out.day = { hour: 13, night: day.night, lit: day.lit };
await D.setCamera(null);
S.log('BEACONS', out);
return S.ok({ counts: out.counts, day: out.day, views: out.views.map((v) => ({ id: v.id, error: v.error, on: v.shots && v.shots.map((s) => [s.drawn, s.lumaMax]) })) });
