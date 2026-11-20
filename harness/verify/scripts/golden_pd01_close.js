// P2-159: close range views (VERIFY.md "Severity rule", 1.5 to 3 m on foot) of the ground the golden street task built:
// the Chandni Chowk sandstone along a front and in the middle, the side of its planted median, the Chowk mouth where
// the sandstone meets the crossing, and the Lahori Gate approach flags. Eye 1.6 m, looking `ahead` m forward and down to
// the ground. Same frame as golden_pd01_views.js (world metres, compass heading). Shots pd01c_<view>_<light>.
// With params.audit (scenario golden_pd01_audit) every view is also measured by the material audit (city('materials'),
// game/debug/material_probe.gd, as material_views.js does): the run fails on any problem the registry does not list as debt.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_close.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const audit = { views: {}, problems: [], debt: [] };
const VIEWS = [
  // [name, x, z, heading, metres ahead to the look point]
  ['pd01c_chowk_front', 1290.0, -4299.2, 274, 2.5],
  ['pd01c_chowk_middle', 1300.0, -4305.0, 274, 3.0],
  ['pd01c_chowk_median', 1300.0, -4308.6, 180, 2.0],
  ['pd01c_chowk_mouth', 1322.0, -4304.0, 94, 3.0],
  ['pd01c_lahori_flags', 1380.0, -4307.8, 84, 2.5],
  // the median wall of Netaji Subhash Marg (blueprint golden D1, Street View 06) from the southbound kerb lane, and the
  // grey tile walk of the fort side (F1)
  ['pd01c_median_wall', 1333.5, -4228.0, 262, 3.0],
  // the Street View 06 framing: from the southbound kerb lane along the wall, the fort side beyond
  ['pd01c_median_sv06', 1333.6, -4226.0, 200, 9.0],
  ['pd01c_fort_walk', 1337.8, -4200.0, 0, 2.5],
  // eye level along the Chowk and across the forecourt (40 m ahead): the walk shots of the street
  ['pd01c_chowk_walk', 1300.0, -4300.0, 274, 40],
  ['pd01c_forecourt_walk', 1360.0, -4307.8, 84, 40],
  ['pd01c_median_walk', 1334.0, -4170.0, 352, 40],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light };
// params.only: the names of the views to take (a builder's spot check of a few; the scenario takes them all)
const only = P.only || null;
for (const [name, x, z, heading, ahead] of VIEWS) {
  if (only && !only.includes(name)) continue;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + 1.6, z], target: [x + fx * ahead, y + (ahead > 10 ? 1.6 : 0), z + fz * ahead] });
  await S.waitSim(2);
  out[name] = Math.round(y * 10) / 10;
  await S.shot(`${name}_${light}`);
  if (P.audit) {
    const r = await D.city('materials', { nearM: 25 });
    audit.views[name] = { counts: r.counts, materials: r.materials.filter((m) => m.blocks >= 20).map((m) => ({ material: m.material, id: m.id, share: m.share, detail: m.detail })) };
    for (const p of r.problems) (p.debt ? audit.debt : audit.problems).push({ view: name, ...p });
  }
}
await D.setCamera(null);
if (P.audit) {
  out.audit = { problems: audit.problems.length, debt: audit.debt.length, list: audit.problems.slice(0, 20), views: audit.views };
  S.log('audit', { problems: audit.problems.length, debt: audit.debt.length });
  for (const p of audit.problems) S.log('problem', { view: p.view, id: p.id, why: p.why, pos: p.pos, node: p.node });
  if (audit.problems.length) return S.failed(`${audit.problems.length} material problems outside the debt list: ${audit.problems.slice(0, 5).map((p) => `${p.view} ${p.kind} ${p.material}`).join('; ')}`, out);
}
return S.ok(out);
