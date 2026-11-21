// P2-013: the street dressing by recipe at player height (VERIFY.md rubric, OWNER_EYE.md, WORLD_LOGIC.md,
// REALITY_MATCH.md, GAME.md "Level design rules" small-detail rule): one view per area and close views of the props
// (1.5 to 3 m). Each view is [name, teleport [x, y, z], camera [x, y, z], target [x, y, z]] in world metres: the
// player is put on the street (out of the frame), the tiles round it attach, the debug camera takes the view. The
// script checks the dressing system drew library props in the loaded tiles and leaves the look to the verifier's eye;
// it records the dressing info (props, life points, lights lit at night) per view, and fails a view where a dressing
// prop within 30 m of the camera casts no sun shadow (rule lk_prop_near_shadow, P2-302).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || [];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const problems = [];
const out = {};
for (const [name, tp, pos, target] of VIEWS) {
  await D.teleport(tp);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 20, label: `${name}: tiles attached` });
  await D.setCamera({ pos, target });
  await S.waitSim(P.settle ?? 1.5);
  const d = D.state().world.dressing;
  if (!d || !(d.props > 0)) problems.push(`${name}: no dressing drawn (${JSON.stringify(d)})`);
  // rule lk_prop_near_shadow (P2-302): every dressing prop within 30 m of the camera is drawn by a level that casts
  // the sun's shadow
  if (d && d.nearNoShadow > 0) problems.push(`${name}: ${d.nearNoShadow} dressing props within 30 m cast no shadow (${JSON.stringify(d.nearNoShadowKinds)})`);
  if (d) S.log(`SHADOW ${name}: ${d.nearCast} dressing props within 30 m cast a shadow, ${d.nearNoShadow} do not`);
  out[name] = d;
  await S.shot(name);
}
await D.setCamera(null);
const info = await D.stream('info');
if (info.errors && info.errors.length) problems.push(`tile errors: ${info.errors.join('; ')}`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
