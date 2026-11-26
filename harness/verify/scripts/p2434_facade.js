// P2-434 facade logic of the building kit (game/world/kits/facade_logic.gd): outside stairs clear of doors, shop
// openings and awnings; boards the right way round, only up to the second floor over a shop, naming the room's trade,
// never the same text twice near on one row. Booted at the Red Fort crossing (spawn pd01_auto_stand: the golden
// corridor's live ring, as city_shop_boards), it prints the facade census of the ring (city('boards', {facade: true}):
// stairs, twins, floors, trades, mirrored boards, the far shells' boards), then re-shoots the look judge's fault views
// at their cameras (params.jobs: {key, hour, cam, target, player}; default the PD-01 2026-11-25 views v07, v08, v10,
// v03, v09, v15, b01_out_day, b02_in_day) with the census round each view's target (params.radius, default 45 m).
// With --style-off=facade the same census counts the city as before P2-434 (the A/B). Round 2: the ring keeps at least
// params.minFlights (250) stair flights, none by a door, opening or awning, none with its foot in the air or buried.
// Use: shoot.mjs --query "time=15&spawn=pd01_auto_stand" --hud off --script <this> [--params '{"jobs": [...]}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const JOBS = P.jobs || [
  { key: 'v07', hour: 15, cam: [1203.71, 222.31, -4512.81], target: [1209.68, 221.92, -4513.44], player: [1189.79, 0, -4511.35] },
  { key: 'v08', hour: 15, cam: [1190.78, 225.37, -4511.45], target: [1205.7, 221.82, -4513.02], player: [1176.86, 0, -4509.99] },
  { key: 'v10', hour: 22, cam: [1215.23, 222.1, -4514.8], target: [1214.45, 221.75, -4520.75], player: [1204.11, 0, -4506.29] },
  { key: 'v03', hour: 15, cam: [1236.05, 242.18, -4516.63], target: [1176.1, 221.72, -4514.3], player: [1250.04, 0, -4517.17] },
  { key: 'v09', hour: 15, cam: [1262.01, 241.59, -4492.29], target: [1205.7, 221.12, -4513.02], player: [1275.14, 0, -4487.46] },
  { key: 'v15', hour: 15, cam: [1176.45, 243.26, -4504.74], target: [1234.92, 220.54, -4518.18], player: [1163.06, 0, -4508.84] },
  { key: 'b01_out_day', hour: 15, cam: [1151.6, 223.7, -4452.8], target: [1086.6, 224.5, -4452.8], player: [1165.6, 0, -4452.81] },
  { key: 'b02_in_day', hour: 15, cam: [1109.6, 223.77, -4142.8], target: [1156.6, 222.06, -4142.8], player: [1095.6, 0, -4142.8] },
];
const R = P.radius || 45;
const log = [];
const settle = async (label) => {
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
};
const short = (c) => {
  const f = c.facade || {};
  return { shops: c.shops, mismatched: c.mismatched, blades: c.blades, stairs: { ...(f.stairs || {}), bad: undefined }, boards: { ...(f.boards || {}), bad: undefined, twinList: undefined },
    mirrored: f.mirrored, shells: c.shells, facadeMs: c.facadeMs };
};
const bad = (c) => [...(((c.facade || {}).stairs || {}).bad || []), ...(((c.facade || {}).boards || {}).bad || []), ...(((c.facade || {}).boards || {}).twinList || [])];
await settle('the city ring is attached');
const ring = await D.city('boards', { facade: true });
log.push(`ring census ${JSON.stringify(short(ring))}`);
for (const b of bad(ring)) log.push(`  ring ${JSON.stringify(b)}`);
// (round 2) a stair that clashes moves to a clear bay instead of going: the ring keeps its stairs (emptiness as a number:
// round 1 dropped 1000 flights to 49), and every flight's foot stands on the ground or on the landing under it
const ringFlights = ring.facade?.stairs?.flights || 0;
const totals = { ringFlights, stairNear: (ring.facade?.stairs?.near || 0), stairFloat: ring.facade?.stairs?.floating || 0, stairSunk: ring.facade?.stairs?.sunk || 0, twins: ring.facade?.boards?.twins || 0, above: ring.facade?.boards?.aboveFloor2 || 0,
  noShop: ring.facade?.boards?.noShop || 0, wrong: ring.facade?.boards?.wrongTrade || 0, mirrored: (ring.facade?.mirrored?.modules || 0) + (ring.shells?.mirroredBays || 0),
  shellUpper: ring.shells?.upperSignBays || 0 };
let hour = null;
for (const j of JOBS) {
  if (hour !== j.hour) {
    await D.timeOfDay({ hour: j.hour, pin: true });
    hour = j.hour;
    await S.waitSim(1);
  }
  await D.teleport(j.player);
  await settle(`${j.key}: tiles attached`);
  await D.setCamera({ pos: j.cam, target: j.target, fov: 60 });
  await S.waitSim(2.5);
  await S.shot(`p2434_${j.key}`);
  const c = await D.city('boards', { facade: true, at: [j.target[0], j.target[2]], radiusM: R });
  log.push(`${j.key} census within ${R} m of the target ${JSON.stringify(short(c))}`);
  for (const b of bad(c)) log.push(`  ${j.key} ${JSON.stringify(b)}`);
  totals.stairNear += c.facade?.stairs?.near || 0;
  totals.stairFloat += c.facade?.stairs?.floating || 0;
  totals.stairSunk += c.facade?.stairs?.sunk || 0;
  totals.twins += c.facade?.boards?.twins || 0;
  totals.above += c.facade?.boards?.aboveFloor2 || 0;
  totals.noShop += c.facade?.boards?.noShop || 0;
  totals.wrong += c.facade?.boards?.wrongTrade || 0;
  totals.mirrored += (c.facade?.mirrored?.modules || 0) + (c.shells?.mirroredBays || 0);
  totals.shellUpper += c.shells?.upperSignBays || 0;
}
await D.setCamera(null);
log.push(`TOTALS ${JSON.stringify(totals)}`);
const MIN_RING_FLIGHTS = P.minFlights ?? 250;
const ok = (P.jobs ? true : ringFlights >= MIN_RING_FLIGHTS) && totals.stairNear === 0 && totals.stairFloat === 0 && totals.stairSunk === 0 && totals.twins === 0 && totals.above === 0 && totals.noShop === 0 && totals.wrong === 0 && totals.mirrored === 0 && totals.shellUpper === 0;
return { ok, reason: ok ? '' : `facade faults left ${JSON.stringify(totals)}`, log };
