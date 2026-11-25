// P2-359 the shops at tile seams fold: the bake puts a building's facade modules in its shell's tile
// (tools/bake/areas/generator.ts, tile/cutter.ts shellTile), so a shop on a tile line is cut out of its own shell.
// Booted at the Red Fort crossing (spawn pd01_auto_stand) like P2-355, so the live ring is the Chowk's nine tiles: prints
// state().world.buildings.folded, then shoots P2-355's view of the north row of tile 5_-18 (p55_north_row, same camera)
// and two seam shops of the main street from 5 m: x 1000.8 z -4283.6 (on the x 1000 line, facing north to the road)
// and x 999.3 z -4432.0 (on the same line, facing west).
// Use: shoot.mjs --query "time=15&spawn=pd01_auto_stand" --hud off --script <this>
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const log = [];
const nets = () => (((D.state().world || {}).buildings || {}).folded || {}).nets || {};
const groundAt = async (x, z, base) => {
  const r = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  const ys = [];
  if (r.drawn) ys.push(r.drawnY);
  if (r.hit) ys.push(r.colliderY);
  const y = ys.length ? Math.max(...ys) : base;
  return Math.abs(y - base) < 6 ? y : base;
};
const base = D.state().player.pos[1];
const view = async (x, z, tx, tz, eh, th) => {
  const gy = await groundAt(x, z, base);
  await D.setCamera({ pos: [x, gy + eh, z], target: [tx, gy + th, tz] });
};
await S.until(() => nets().loaded, { sim: 30, label: 'the room nets load after ready' });
await S.waitSim(0.5);
const folded = { ...(D.state().world.buildings.folded || {}), nets: undefined };
log.push(`folded ${JSON.stringify(folded)}`);
await view(1279.0, -4365.0, 1279.0, -4359.0, 1.7, 1.4);
await S.waitSim(1);
await S.shot('p55_north_row');
// the two seam shops by their own floor (the bake's module y), 1.7 m over it
await D.setCamera({ pos: [1000.8, 223.8 + 1.7, -4288.6], target: [1000.8, 223.8 + 1.4, -4283.6] });
await S.waitSim(1);
await S.shot('p59_seam_main');
await D.setCamera({ pos: [994.3, 223.2 + 1.7, -4432.0], target: [999.3, 223.2 + 1.4, -4432.0] });
await S.waitSim(1);
await S.shot('p59_seam_west');
await D.setCamera(null);
return { ok: Number(folded.unfolded) === 0, log };
