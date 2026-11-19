// P2-076 shimmer check: z-fighting and flicker at every view of harness/data/shimmer_jobs.json (written by
// node harness/bin/shimmer.mjs jobs: the benchmark board's views without a moving actor plus the coverage views of
// harness/data/shimmer_views.json; day and night, near and far, the tunnel, sign streets, junction paint, the owner's
// wall). At each view the sim is held and the game draws every surface as a flat code colour four times with the
// camera nudged by about a hundredth of a pixel (city('shimmer'), game/debug/shimmer_probe.gd); the driver compares
// the frames (window.__shimmer, tools/shimmer/flicker.mjs) and names the two surfaces of every flipping block, with a
// crop. Then the coplanar overlap audit: every drawn triangle within radiusM (city('tris')) and every kit piece the
// ring loaded, once, in its own space (tools/shimmer/coplanar.mjs: two faces within 1 mm and 1 degree that overlap).
// First the check proves it can fail: its fixture (two quads in one plane, and two 4 mm apart) must flip at the first
// and not at the second. Fails on any flipping pixel or coplanar pair. Report: node harness/bin/shimmer.mjs report.
const S = window.__sim;
const D = S.D;
const J = window.__scriptData || {};
const P = window.__scriptParams || {};
const only = Array.isArray(J.only) && J.only.length ? J.only : null;
const jobs = (J.jobs || []).filter((j) => !only || only.includes(j.key));
if (!jobs.length) return S.failed('no shimmer jobs: run node harness/bin/shimmer.mjs jobs');
const SH = window.__shimmer;
if (typeof SH !== 'function') return S.failed('window.__shimmer is missing: the Godot driver has no shimmer side (harness/bin/godotdriver.mjs)');
const dir = await SH('dir');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const problems = [];
const views = {};
const tris = {};
const kits = { triangles: 0, groups: [] };
let fixture = null;
async function groundY(x, z) {
  try {
    const p = await D.stream('probe', { x, z });
    if (p && p.drawn) return p.drawnY;
    if (p && p.hit) return p.colliderY;
  } catch (e) { /* older probe shapes */ }
  return null;
}
const settle = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label });
let hour = null;
async function atHour(h) {
  if (hour === h) return;
  await D.timeOfDay({ hour: h, pin: true });
  hour = h;
  await S.waitSim(1);
}
const brief = (v) => ({ flips: v.flips, loose: v.loose, pixels: v.pixels, blocks: v.blocks, regions: v.regions.slice(0, 6), pairs: v.pairs.slice(0, 4) });
let n = 0;
for (const j of jobs) {
  await atHour(j.hour);
  await D.teleport(j.player);
  await settle(`${j.key}: tiles attached`);
  let pos = j.pos;
  let target = j.target;
  if (j.ground) {
    await S.waitSim(0.5);
    const y = await groundY(j.pos[0], j.pos[2]);
    const gy = y == null ? D.state().player.pos[1] : y;
    pos = [j.pos[0], gy + (j.eyeH || 1.65), j.pos[2]];
    target = [j.target[0], gy + (j.eyeH || 1.65) + j.target[1], j.target[2]];
  }
  await D.setCamera({ pos, target, ...(j.fov ? { fov: j.fov } : {}) });
  await S.waitSim(j.settle || 2.5);
  await D.hold({ at: D.clock().t + 1e-4 });
  await S.until(() => D.hold().paused, { sim: 2, label: `${j.key}: hold` });
  if (!fixture && P.fixture !== false) {
    const fr = await D.city('shimmer', { key: `${j.key}__fixture`, dir, fixture: true });
    const fv = await SH('view', fr, { keep: true });
    const fights = fv.pairs.filter((p) => /ShimmerFixtureFight/.test(p.a.node) && /ShimmerFixtureFight/.test(p.b.node));
    const gaps = fv.pairs.filter((p) => /ShimmerFixtureGap/.test(p.a.node) || /ShimmerFixtureGap/.test(p.b.node));
    fixture = { view: j.key, fightPixels: fights.reduce((s, p) => s + p.pixels, 0), gapPixels: gaps.reduce((s, p) => s + p.pixels, 0) };
    if (!fixture.fightPixels) problems.push('the flicker scan did not catch its fixture (two quads in one plane)');
    if (fixture.gapPixels) problems.push(`the flicker scan flagged its 4 mm fixture pair (${fixture.gapPixels} px): the nudges are too big`);
  }
  const res = await D.city('shimmer', { key: j.key, dir });
  const v = await SH('view', res);
  views[j.key] = brief(v);
  if (v.pixels) problems.push(`${j.key}: ${v.pixels} flipping px in ${v.blocks} blocks (${v.pairs.slice(0, 2).map((p) => `${p.a.mesh} [${p.a.material}] vs ${p.b.mesh} [${p.b.material}]`).join('; ')})`);
  if (P.tris !== false) {
    // round the middle of the view: the camera and what it looks at (a far view's subject is out of a camera sphere)
    const span = Math.hypot(target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]);
    const reach = Math.min(span, P.reachM || 60);
    const mid = [0, 1, 2].map((k) => pos[k] + ((target[k] - pos[k]) / (span || 1)) * reach * 0.5);
    const t = await D.city('tris', { file: `${dir}/tris/${j.key}.bin`, at: mid, radiusM: Math.max(P.radiusM || 25, reach * 0.5 + 15) });
    const a = await SH('tris', t.file);
    tris[j.key] = { triangles: a.triangles, sources: a.sources, groups: a.groups.slice(0, 12), pairs: a.pairs };
    if (a.groups.length) problems.push(`${j.key}: ${a.pairs} coplanar pairs in ${a.groups.length} groups (${a.groups.slice(0, 2).map((g) => `${g.a} / ${g.b} ${g.area} m2`).join('; ')})`);
    const l = await D.city('tris', { file: `${dir}/tris/${j.key}__kits.bin`, local: true });
    const la = await SH('tris', l.file);
    kits.triangles += la.triangles;
    for (const g of la.groups) kits.groups.push({ view: j.key, ...g });
  }
  await D.hold({ release: true });
  n++;
  S.progress(`${j.key} (${n} of ${jobs.length})`);
}
if (kits.groups.length) problems.push(`kit pieces: ${kits.groups.length} coplanar groups (${kits.groups.slice(0, 3).map((g) => `${g.a} / ${g.b} ${g.area} m2`).join('; ')})`);
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
const totals = {
  views: Object.keys(views).length,
  flipPixels: Object.values(views).reduce((s, v) => s + v.pixels, 0),
  flipViews: Object.values(views).filter((v) => v.pixels).length,
  coplanarGroups: Object.values(tris).reduce((s, t) => s + t.groups.length, 0),
  kitGroups: kits.groups.length,
};
const out = { dir, fixture, totals, views, tris, kits: { triangles: kits.triangles, groups: kits.groups.slice(0, 80) } };
return problems.length ? S.failed(`${problems.length} problems: ${problems.slice(0, 8).join(' | ')}`, out) : S.ok(out);
