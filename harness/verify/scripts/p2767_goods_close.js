// P2-767: close shots of the door goods kinds for the critic (harness/bin/reality.mjs): every open shop in the golden
// corridor (door_goods.gd BOX) whose door goods are one of `kinds` (default goods_showcase, goods_books), up to `per`
// shops a kind, each from `dists` metres out of the door (default 1.5 and 3) at eye height 1.6 m, a little to the side,
// looking at the goods on the step (side: from along the front that many metres out of it). Shots p767c_<kind>_<n>_<d>m_<light>. Run with DRESS_PREVIEW naming the kinds while
// they are under the critic bar.
// Use: DRESS_PREVIEW=goods_showcase,goods_books node harness/bin/shoot.mjs --query "time=15" --hud off --script harness/verify/scripts/p2767_goods_close.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const KINDS = P.kinds || ['goods_showcase', 'goods_books'];
const DISTS = P.dists || [1.5, 3];
const PER = P.per || 3;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const BOX = [1221.6, 1361.6, -4412.8, -4152.8];
const at = [(BOX[0] + BOX[1]) / 2, (BOX[2] + BOX[3]) / 2];
await D.teleport([at[0], 0, at[1]]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
const r = await D.city('shops', { box: BOX, hours: [hour], list: true });
const out = {};
for (const kind of KINDS) {
  const shops = (r.list || []).filter((s) => s.goods === kind && s.shut[0] < 0.5).slice(0, PER);
  S.log(`KIND ${kind}: ${shops.length} open shops with it in the corridor (${(r.list || []).filter((s) => s.goods === kind).length} in all)`);
  out[kind] = shops.length;
  let n = 0;
  for (const s of shops) {
    n++;
    for (const dm of DISTS) {
      const ox = s.out[0];
      const oz = s.out[1];
      // (side: from along the front, `side` metres out, for a door with a stall standing in front of it)
      const out = P.side ? P.side : dm;
      const along = P.side ? dm : dm * 0.3;
      const ex = s.x + ox * out - oz * along;
      const ez = s.z + oz * out + ox * along;
      await D.teleport([ex + ox * 6, 0, ez + oz * 6]);
      await S.until(() => D.state().world.queue.attach === 0, { sim: 10, label: 'attached' });
      // the shop's own foot (its bay's origin): the ground probe under the eye can meet a deck or a roof
      const gy = Number.isFinite(s.y) ? s.y : D.state().player.pos[1];
      await D.setCamera({ pos: [ex, gy + 1.6, ez], target: [s.x + ox * 0.3, gy + 0.55, s.z + oz * 0.3] });
      await S.waitSim(1.5);
      await S.shot(`p767c_${kind}_${n}_${P.side ? 'side_' : ''}${String(dm).replace('.', 'p')}m_${light}`);
      S.log(`SHOT ${kind} ${n} at ${s.x}, ${s.z} (${s.kit} ${s.trade}) from ${dm} m`);
    }
  }
}
await D.setCamera(null);
return S.ok(out);
