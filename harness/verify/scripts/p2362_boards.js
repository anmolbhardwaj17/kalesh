// P2-362 a shop's front board names the trade of the room behind it (game/world/kits/board_trades.gd, the kit shader's
// sign_trade table). Booted at the Red Fort crossing (spawn pd01_auto_stand) like P2-359, so the live ring is the
// Chowk's nine tiles: the board census of that ring (city('boards'): every front board and every blade over a shop, its
// bay's room and the cells the shader can draw on it), the city load time, then the two views where the owner's eye caught it, re-shot at their
// cameras: P2-350's own_c (a 'Janta Medical Store' board over a phone shop) and P2-359's seam_main (a 'Dariba Sona
// Sansaar' jeweller board over a cloth room), each with the census of the boards in view, and two close views at 3 m.
// Use: shoot.mjs --query "time=15&spawn=pd01_auto_stand" --hud off --script <this>
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const log = [];
const w0 = D.state().world;
const spawn = D.state().player.pos.slice();
log.push(`load: world.loadMs ${w0.loadMs} lastBurst ${JSON.stringify({ ms: (w0.lastBurst || {}).ms, readMs: (w0.lastBurst || {}).readMs })} tiles ${w0.loaded.length}`);
const census = await D.city('boards', {});
const short = (c) => ({ tableMs: c.tableMs, boards: c.boards, shops: c.shops, matched: c.matched, mismatched: c.mismatched, noRoom: c.noRoom, blades: c.blades, byKit: c.byKit, byTrade: c.byTrade });
log.push(`census ring ${JSON.stringify(short(census))}`);
for (const b of census.bad || []) log.push(`  mismatch ${JSON.stringify(b)}`);
const nets = () => (((D.state().world || {}).buildings || {}).folded || {}).nets || {};
const groundAt = async (x, z, base) => {
  const r = (await D.city('surface', { points: [[x, z]] }))[0] || {};
  const ys = [];
  if (r.drawn) ys.push(r.drawnY);
  if (r.hit) ys.push(r.colliderY);
  const y = ys.length ? Math.max(...ys) : base;
  return Math.abs(y - base) < 6 ? y : base;
};
// the boards round a view's target, so the shot can be read against its rooms
const near = async (name, x, z, r) => {
  const c = await D.city('boards', { at: [x, z], radiusM: r, list: true });
  log.push(`${name}: ${c.shops} shop boards and ${c.blades.shops} blades within ${r} m, ${c.mismatched} and ${c.blades.mismatched} mismatched`);
  for (const b of c.list || []) log.push(`  ${b.kit} ${b.piece} at ${b.x}, ${b.z}: room ${b.room}, ${b.group} cells ${JSON.stringify(b.cells)}`);
};
// P2-350 own_c: the player waits on the open Chowk east of the view (as p2350_rooms.js)
await D.teleport([1318, 0, -4316]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'own_c: tiles attached' });
await S.until(() => nets().loaded || !nets().started, { sim: 30, label: 'the room nets load after ready' });
await S.waitSim(0.5);
let base = D.state().player.pos[1];
let y = await groundAt(1283.0, -4322.6, base);
await D.setCamera({ pos: [1283.0, y + 2.0, -4322.6], target: [1283.0, y + 1.4, -4327.6] });
await S.waitSim(2);
await S.shot('p62_own_c');
await near('own_c', 1283.0, -4327.6, 6);
// close, on foot: 3 m off the same fronts at eye height, into the rooms, then up at the phone shop's glow box and the
// sweet shop's flex from 3 m along the walk
await D.setCamera({ pos: [1283.0, y + 1.65, -4324.6], target: [1283.0, y + 2.4, -4327.6] });
await S.waitSim(1);
await S.shot('p62_own_c_3m');
await D.setCamera({ pos: [1280.5, y + 1.65, -4324.1], target: [1284.0, y + 3.0, -4327.4] });
await S.waitSim(1);
await S.shot('p62_own_c_boards_3m');
// P2-359 seam_main: the seam shop of the main street by its own floor (the bake's module y), 1.7 m over it; the player
// back at the spawn, as P2-359 shot it
await D.teleport(spawn);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'seam_main: tiles attached' });
await S.waitSim(0.5);
await D.setCamera({ pos: [1000.8, 223.8 + 1.7, -4288.6], target: [1000.8, 223.8 + 1.4, -4283.6] });
await S.waitSim(1.5);
await S.shot('p62_seam_main');
await near('seam_main', 1000.8, -4283.6, 6);
await D.setCamera(null);
const end = await D.city('boards', {});
log.push(`census end ${JSON.stringify(short(end))}`);
return { ok: census.shops > 0 && census.mismatched === 0 && end.mismatched === 0 && census.blades.mismatched === 0 && end.blades.mismatched === 0, log };
