// P2-012 shots: the skyline from the India Gate lawns, eight compass views at eye height (1.7 m over the lawn), with
// the far rings on. Each view logs what the far ring holds; the verifier reads the shots for a hole in the skyline
// (sky or the clear colour showing below the horizon where the city should stand). Params: {at: [x, z], ground: y,
// prefix: shot name prefix, nudge: [view names] also shot turned by nudgeDeg (the far windows' shimmer pair, P2-524)}. Camera poses only (a shot set, not a play script): the player stands where it spawned.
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
if (!D.state().world.farRing) return S.failed("no far ring in this world: verify checks the inputs first (needs farRing, tileset.mjs farRingInputs); the game log line 'far ring:' says why");
// the far ring reads its cells on workers: wait until every shell cell it holds is attached
await S.until(() => { const f = D.state().world.farRing; return f && f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 20, label: 'the far ring is attached' });
const far0 = D.state().world.farRing;
const names = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const out = [];
for (let i = 0; i < 8; i++) {
  // compass bearing: north is -Z, east is +X
  const b = (i * Math.PI) / 4;
  const dir = [Math.sin(b), -Math.cos(b)];
  D.setCamera({ pos: [at[0], eye, at[1]], target: [at[0] + dir[0] * 100, eye + 2, at[1] + dir[1] * 100], fov: 70 });
  await S.frames(20);
  await S.shot(`${prefix}_${names[i]}`);
  // (P2-524) the window pattern's shimmer check: the same view turned by `nudgeDeg` (about a third of a pixel at
  // 1280 px and 70 degrees) for views named in `nudge`; tools/look compare or the reader diffs the pair
  if ((P.nudge || []).includes(names[i])) {
    const nb = b + ((P.nudgeDeg ?? 0.018) * Math.PI) / 180;
    D.setCamera({ pos: [at[0], eye, at[1]], target: [at[0] + Math.sin(nb) * 100, eye + 2, at[1] - Math.cos(nb) * 100], fov: 70 });
    await S.frames(20);
    await S.shot(`${prefix}_${names[i]}_nudge`);
  }
  const f = D.state().world.farRing;
  out.push({ view: names[i], shellsShown: f.shells.shown, shellTris: f.shells.tris, skyTris: f.sky.tris });
}
D.setCamera(null);
S.log('far ring', { at, eye, edgeM: far0.edgeM, views: out });
return S.ok({ at, edgeM: far0.edgeM, shells: far0.shells, sky: far0.sky, views: out });
