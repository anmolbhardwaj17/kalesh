// P2-355 the room nets load after the city is ready (game/world/systems/buildings.gd start_nets). Booted at the Red
// Fort crossing (spawn pd01_auto_stand) so the Chowk's folded shops are in the first ring: the P2-350 square-on view
// (own_c) is shot as soon as the city is ready, while the nets may still load (the old photo through its pinhole
// stands in), and again once they are loaded; then the north row of tile 5_-18 (x 1262 to 1297, z -4359), whose
// shops face north and have no shell wall (P2-355's unfolded list), from 6 m north of them (they stand on a 2.5 m step over a row of shutters).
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
const y = await groundAt(1283.0, -4322.6, base);
const view = async (name, x, z, tx, tz, eh, th) => {
  const gy = await groundAt(x, z, base);
  await D.setCamera({ pos: [x, gy + eh, z], target: [tx, gy + th, tz] });
};
await view('own_c', 1283.0, -4322.6, 1283.0, -4327.6, 2.0, 1.4);
await S.waitSim(0.2);
const early = nets();
log.push(`ready: nets loaded ${early.loaded} pending ${early.pending} started ${early.started}`);
await S.shot('p55_own_c_early');
await S.until(() => nets().loaded, { sim: 30, label: 'the room nets load after ready' });
await S.waitSim(0.5);
log.push(`nets loaded in ${nets().loadMs} ms, array ${nets().pollMs} ms on the main thread`);
await S.shot('p55_own_c_late');
await view('north_row', 1279.0, -4365.0, 1279.0, -4359.0, 1.7, 1.4);
await S.waitSim(1);
await S.shot('p55_north_row');
log.push(`folded ${JSON.stringify({ ...(D.state().world.buildings.folded || {}), nets: undefined })} ground ${y.toFixed(2)}`);
await D.setCamera(null);
return { ok: true, log };
