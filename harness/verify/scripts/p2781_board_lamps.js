// P2-781: the shop board lamps (kit piece board_goose: a painted board with two gooseneck lamps, kit_pieces.gd goose)
// on the golden market fronts (Old Lajpat Rai Market, PD-01): close views at 2.5 m and 1.2 m of an open bookshop's board
// (warm lamps) and a phone shop's (cool lamps), and a 10 m view along the front, shot in the light the game is started
// with (time=20 the shops still open, time=22 most shut: a shut shop's lamps are off, shop_hours.gdshaderinc board_dark).
// Also prints the board census near the view (city('boards'), city('shops')).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2781_board_lamps.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const tag = `h${Math.round(hour)}`;
const log = [];
await D.teleport([1302.5, 0, -4196.0]);
await S.waitSim(1.5);
const b = await D.city('boards', { at: [1290, -4210], radiusM: 30, list: true });
const fronts = (b.list || []).filter((e) => ['board', 'board_goose', 'board_tilt', 'board_lamp', 'flex', 'glow'].includes(e.piece));
const pieces = {};
for (const e of fronts) pieces[e.piece] = (pieces[e.piece] || 0) + 1;
log.push(`front boards within 30 m of (1290, -4210): ${fronts.length} ${JSON.stringify(pieces)}`);
const sh = await D.city('shops', { at: [1290, -4210], radiusM: 30, hours: [Math.round(hour)] });
log.push(`shops ${sh.shops}, open at ${Math.round(hour)}:00: ${JSON.stringify(sh.hours)}`);
// [name, eye x, eye y, eye z, look x, look y, look z]: the board faces at about x 1290.3 (the front faces east, +X)
const VIEWS = P.views || [
  ['books_3m', 1294.0, 218.3, -4208.8, 1290.4, 219.6, -4211.1],
  ['books_2m', 1292.6, 218.3, -4210.0, 1290.4, 219.8, -4211.1],
  ['phones_3m', 1299.0, 218.3, -4223.6, 1295.4, 219.6, -4225.8],
  ['jeweller_3m', 1287.0, 218.3, -4182.0, 1287.4, 219.6, -4185.8],
  ['jeweller_2m', 1286.2, 218.3, -4183.8, 1287.0, 219.8, -4186.0],
  ['front_10m', 1300.0, 218.3, -4199.0, 1290.5, 219.4, -4214.0],
];
for (const [name, x, y, z, tx, ty, tz] of VIEWS) {
  await D.setCamera({ pos: [x, y, z], target: [tx, ty, tz] });
  await S.waitSim(1.2);
  await window.__shot(`p2781_${name}_${tag}`);
}
await D.setCamera(null);
return { ok: true, log };
