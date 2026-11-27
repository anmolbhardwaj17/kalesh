// P2-566: a converted car GLB on the car bay pad (load('carbay')), with the file's own materials and textures:
// car('model', {path}) loads it where the car stands (the car hidden). Params: {path (absolute .glb), views (bay views,
// default bay_front34, bay_rear34, bay_side), tag (shot name prefix, default 'model'), minParts (2), minTextured (1)}.
// Fails when it does not load, has fewer separate parts or textured materials than asked, or a side is over 13 m.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await D.load('carbay');
await S.frames(3);
D.hud(false);
await D.timeOfDay({ hour: 15.5, pin: true });
await D.car('block', { at: 'none' });
await S.waitSim(2.0);
const problems = [];
const r = await D.car('model', { path: P.path || '' });
S.log('model', r);
if (!r || !r.parts) problems.push(`the model did not load (${JSON.stringify(r)})`);
else {
  if (r.parts < (P.minParts ?? 2)) problems.push(`${r.parts} separate parts (at least ${P.minParts ?? 2})`);
  if (r.textured < (P.minTextured ?? 1)) problems.push(`${r.textured} materials with a colour texture (at least ${P.minTextured ?? 1})`);
  if (Math.max(...r.size) > 13) problems.push(`a side of ${Math.max(...r.size)} m (a car is under 13 m)`);
}
const tag = P.tag || 'model';
for (const name of P.views || ['bay_front34', 'bay_rear34', 'bay_side']) {
  await D.car('view', { name });
  await D.frames(3);
  await S.shot(`${tag}_${name}`);
}
await D.car('model', { path: '' });
return problems.length ? S.failed(problems.join('; '), r) : S.ok(r);
