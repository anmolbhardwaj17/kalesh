// P2-159: close range views (VERIFY.md "Severity rule", 1.5 to 3 m on foot) of the ground the golden street task built:
// the Chandni Chowk sandstone along a front and in the middle, the side of its planted median, the Chowk mouth where
// the sandstone meets the crossing, and the Lahori Gate approach flags. Eye 1.6 m, looking `ahead` m forward and down to
// the ground. Same frame as golden_pd01_views.js (world metres, compass heading). Shots pd01c_<view>_<light>.
// With params.audit (scenario golden_pd01_audit) every view is also measured by the material audit (city('materials'),
// game/debug/material_probe.gd, as material_views.js does): the run fails on any problem the registry does not list as debt.
// With params.audit or params.shadows, the near shadow check of rule lk_prop_near_shadow at the fixed golden views and the
// owner's view of note mmwqkzs65 (P2-301, below).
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
// P2-301, rule lk_prop_near_shadow (owner note mmwqkzs65, 2026-11-21: "stones and pots on Chandni Chowk Road ... don't
// cast a shadow"): at each fixed golden view (GOLDEN_STREET.md section 7, the shimmer views cov_pd01_*) and the owner's
// view of that note (the Chowk mouth looking west along Chandni Chowk Road over its octagonal bollards and terracotta
// planters, kept as pd01c_owner_mmwqkzs65_<light>), the dressing props within 30 m of the camera drawn by a level that
// casts no sun shadow (state().world.dressing.nearNoShadow, dressing.gd near_shadow): 0 allowed. The same views are
// counted once more under the rule before P2-160 (stream('dressing', {shadowRule: 'big'}): only the big kinds cast),
// which must find the owner's case (more than 0), so the check is shown able to fail.
const SHADOW_VIEWS = [
  // [name, eye [x, z], target [x, z], eye height over the ground, shot]
  ['pd01_market_fp_n', [1306.5, -4187.8], [1313.45, -4227.19], 1.7],
  ['pd01_market_fp_s', [1323.8, -4287.8], [1316.85, -4248.41], 1.7],
  ['pd01_crossing_chowk', [1333.6, -4303.8], [1293.7, -4306.59], 1.7],
  ['pd01_chowk_mouth_w', [1313.6, -4304.8], [1273.7, -4307.59], 1.7],
  ['pd01_chowk_to_fort', [1281.6, -4306.8], [1321.5, -4304.01], 1.7],
  ['pd01_to_lahori', [1349.6, -4307.8], [1389.38, -4311.98], 1.7],
  ['pd01_fortside_to_market', [1340.6, -4229.8], [1300.75, -4233.29], 1.7],
  ['pd01_stand', [1323.5, -4168.8], [1338.48, -4205.89], 1.7],
  ['pd01_south_drive', [1350.6, -4402.8], [1348.51, -4362.85], 1.4],
  ['pd01c_owner_mmwqkzs65', [1309.0, -4306.0], [1270.0, -4302.5], 1.65, true],
];
if (P.audit || P.shadows) {
  const shade = { views: {}, now: 0, before: 0 };
  for (const [name, eye, look, h, shoot] of SHADOW_VIEWS) {
    if (only && !only.includes(name)) continue;
    // the player stands 3 m behind the eye (out of the frame); the ground there gives the eye's height
    const fl = Math.hypot(look[0] - eye[0], look[1] - eye[1]) || 1;
    await D.teleport([eye[0] - ((look[0] - eye[0]) / fl) * 3, 0, eye[1] - ((look[1] - eye[1]) / fl) * 3]);
    await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
    const gy = D.state().player.pos[1];
    await D.setCamera({ pos: [eye[0], gy + h, eye[1]], target: [look[0], gy + 0.5, look[1]] });
    await S.waitSim(1.5);
    const d = D.state().world.dressing || {};
    const before = await D.stream('dressing', { shadowRule: 'big' });
    const after = await D.stream('dressing', { shadowRule: 'near' });
    shade.views[name] = { cast: d.nearCast, none: d.nearNoShadow, kinds: d.nearNoShadowKinds, beforeNone: before.none, beforeKinds: before.kinds, afterNone: after.none };
    shade.now += (d.nearNoShadow || 0) + (after.none || 0);
    shade.before += before.none || 0;
    S.log(`SHADOW ${name}: ${d.nearCast} props within 30 m cast, ${d.nearNoShadow} do not; under the old rule ${before.none} would not`);
    if (shoot) {
      await S.waitSim(0.5);
      await S.shot(`${name}_${light}`);
    }
  }
  out.nearShadow = shade;
  S.log('near shadow', { now: shade.now, before: shade.before });
  if (shade.now > 0) return S.failed(`rule lk_prop_near_shadow: ${shade.now} dressing props within 30 m of the golden view cameras cast no shadow: ${Object.entries(shade.views).filter(([, v]) => v.none || v.afterNone).map(([k, v]) => `${k} ${JSON.stringify(v.kinds)}`).join('; ')}`, out);
  if (!(shade.before > 0)) return S.failed('rule lk_prop_near_shadow: the old rule (only big kinds cast) found no prop without a shadow either, so this check cannot see the owner case of note mmwqkzs65', out);
}
await D.setCamera(null);
if (P.audit) {
  out.audit = { problems: audit.problems.length, debt: audit.debt.length, list: audit.problems.slice(0, 20), views: audit.views };
  S.log('audit', { problems: audit.problems.length, debt: audit.debt.length });
  for (const p of audit.problems) S.log('problem', { view: p.view, id: p.id, why: p.why, pos: p.pos, node: p.node });
  if (audit.problems.length) return S.failed(`${audit.problems.length} material problems outside the debt list: ${audit.problems.slice(0, 5).map((p) => `${p.view} ${p.kind} ${p.material}`).join('; ')}`, out);
}
return S.ok(out);
