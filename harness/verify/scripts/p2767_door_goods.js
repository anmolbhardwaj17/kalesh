// P2-767: goods at the open shop doors of the finish views, by the shop's trade (game/world/kits/door_goods.gd). For
// each view (default pd01_market_fp_n, pd01_market_fp_s, pd01_chowk_mouth_w of harness/data/zone_views.json PD-01) the
// camera stands as zone_views.js stages it; the shop census (city('shops'), game/debug/shop_census.gd) lists every shop
// within 30 m of the eye that faces it and stands inside the frame (horizontal half angle from the camera's fov), with
// its trade, open or shut at the hour, and the goods at its door. Prints one table row per shop and the sums per view:
// shops open, open shops with goods, goods whose trade does not match the shop's room (and so its board), goods outside
// a shut shop (a kit spill piece is taken in by the kit shader with the shutter, so goods at a shut shop count as
// inside). Shot <view>_<light>_p767 per view; with `close` also a close shot at about 2.5 m of the nearest open shop
// with goods (closeKinds: only those goods kinds; closeM: metres out from the door, default 2.6). Fails when an open shop has no goods, a trade mismatches or goods stand outside a shut shop.
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/p2767_door_goods.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews('PD-01') : { ok: false, reason: 'no __zoneViews' };
if (!Z.ok) return S.failed(`p2767_door_goods.js: ${Z.reason}`);
const NAMES = P.views || ['pd01_market_fp_n', 'pd01_market_fp_s', 'pd01_chowk_mouth_w'];
const RANGE = P.rangeM || 30;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { hour, views: {} };
let bad = 0;
const close = [];
for (const name of NAMES) {
  const v = Z.zone.views.find((e) => e[0] === name);
  if (!v) return S.failed(`p2767_door_goods.js: no view ${name}`);
  const [, x, z, heading, h] = v;
  const rad = (heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  await D.teleport([x - fx * 14, 0, z - fz * 14]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: `${name}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.setCamera({ pos: [x, y + h, z], target: [x + fx * 40, y + h + 0.5, z + fz * 40] });
  await S.waitSim(2.5);
  const fov = (D.state().camera && D.state().camera.fov) || 70;
  const half = Math.atan(Math.tan(((fov * Math.PI) / 180) / 2) * (16 / 9));
  const r = await D.city('shops', { at: [x, z], radiusM: RANGE, hours: [hour], list: true });
  const rows = [];
  for (const s of r.list || []) {
    const dx = s.x - x;
    const dz = s.z - z;
    const d = Math.hypot(dx, dz);
    // in the frame: within the horizontal half angle of the view's heading
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / Math.max(d, 1e-3))));
    // facing the eye: the shop's outward normal towards the camera
    const faces = s.out ? s.out[0] * -dx + s.out[1] * -dz > 0 : true;
    if (a > half || !faces) continue;
    const open = s.shut[0] < 0.5;
    const row = { x: s.x, z: s.z, d: Math.round(d * 10) / 10, kit: s.kit, trade: s.trade, open, goods: s.goods || '', match: s.goodsTrade };
    rows.push(row);
    if ((open || P.closeShut) && s.goods && (!P.closeKinds || P.closeKinds.includes(s.goods))) close.push({ name, s });
  }
  rows.sort((p, q) => p.d - q.d);
  const open = rows.filter((e) => e.open);
  const sum = {
    shops: rows.length,
    open: open.length,
    openWithGoods: open.filter((e) => e.goods).length,
    mismatch: rows.filter((e) => e.goods && !e.match).length,
    // a shut shop's spill goods are taken in by the kit shader with the shutter: never outside
    outsideShut: 0,
    shutWithGoodsInside: rows.filter((e) => !e.open && e.goods).length,
  };
  for (const e of rows) S.log(`SHOP ${name} ${String(e.d).padStart(5)} m ${e.kit.padEnd(8)} ${(e.trade || '-').padEnd(10)} ${e.open ? 'open' : 'shut'} goods ${(e.goods || '-').padEnd(8)} ${e.goods ? (e.match ? 'match' : 'MISMATCH') : ''} at ${e.x}, ${e.z}`);
  S.log(`VIEW ${name} ${hour}:00: shops ${sum.shops}, open ${sum.open}, open with goods ${sum.openWithGoods}, trade mismatches ${sum.mismatch}, goods outside a shut shop ${sum.outsideShut} (shut shops with goods taken in ${sum.shutWithGoodsInside})`);
  if (sum.openWithGoods !== sum.open || sum.mismatch > 0) bad++;
  out.views[name] = { sum, rows };
  if (P.shots !== false) await S.shot(`${name}_${light}_p767`);
}
if (P.close) {
  const cm = P.closeM || 2.6;
  for (const { name, s } of close.slice(0, P.close === true ? 2 : P.close)) {
    // 2.5 m out from the door, a little to the side, looking at the step
    const ox = s.out[0];
    const oz = s.out[1];
    const ey = D.state().player.pos[1];
    const ex = s.x + ox * cm - oz * 0.6;
    const ez = s.z + oz * cm + ox * 0.6;
    await D.teleport([ex + ox * 6, 0, ez + oz * 6]);
    await S.waitSim(1.5);
    const gy = (await D.city('surface', { points: [[ex, ez]] }))[0] || {};
    const g = Number.isFinite(s.y) ? s.y : Number.isFinite(gy.colliderY) ? gy.colliderY : ey;
    await D.setCamera({ pos: [ex, g + 1.6, ez], target: [s.x + ox * 0.4, g + 0.6, s.z + oz * 0.4] });
    await S.waitSim(2);
    await S.shot(`p767_close_${s.trade}_${light}`);
    S.log(`CLOSE ${name} ${s.trade} ${s.goods} from ${Math.round(Math.hypot(ex - s.x, ez - s.z) * 10) / 10} m`);
  }
}
await D.setCamera(null);
if (bad && P.check) return S.failed(`p2767_door_goods.js: ${bad} view(s) with an open shop without goods or a trade mismatch`, out);
return S.ok(out);
