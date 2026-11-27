// P2-012 shots: the skyline from the India Gate lawns, eight compass views at eye height (1.7 m over the lawn), with
// the far rings on. Each view logs what the far ring holds; the verifier reads the shots for a hole in the skyline
// (sky or the clear colour showing below the horizon where the city should stand). Params: {at: [x, z], ground: y,
// prefix: shot name prefix}. Camera poses only (a shot set, not a play script): the player stands where it spawned.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const at = P.at || [520, 452];
const eye = (P.ground ?? 212.3) + 1.7;
const prefix = P.prefix || 'far_compass';
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
// the player's vehicle stands on a lane about 120 m east, out of the views' foreground
await D.teleport([at[0] + (P.playerDx ?? 120), eye, at[1]]);
await S.until(() => D.state().world.ready, { sim: 30, label: 'the ring at the lawns' });
// the far ring reads its cells on workers: wait until every shell cell it holds is attached
await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 20, label: 'the far ring is attached' });
const far0 = D.state().world.farRing;
if (!far0) return S.failed('no far ring: bake it with node tools/bake/lod/build.ts');
const names = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const out = [];
for (let i = 0; i < 8; i++) {
  // compass bearing: north is -Z, east is +X
  const b = (i * Math.PI) / 4;
  const dir = [Math.sin(b), -Math.cos(b)];
  D.setCamera({ pos: [at[0], eye, at[1]], target: [at[0] + dir[0] * 100, eye + 2, at[1] + dir[1] * 100], fov: 70 });
  await S.frames(20);
  await S.shot(`${prefix}_${names[i]}`);
  const f = D.state().world.farRing;
  out.push({ view: names[i], shellsShown: f.shells.shown, shellTris: f.shells.tris, skyTris: f.sky.tris });
}
D.setCamera(null);
S.log('far ring', { at, eye, edgeM: far0.edgeM, views: out });
return S.ok({ at, edgeM: far0.edgeM, shells: far0.shells, sky: far0.sky, views: out });
