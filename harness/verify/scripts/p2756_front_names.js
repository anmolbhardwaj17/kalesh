// P2-756 (punch row 73): the shop names on the golden market fronts. Every market kit shop in the golden corridor
// (door_goods.gd BOX) is listed (city('shops'), kit and trade), and `per` of them (default 4, spread along the row) are
// shot from `dist` m out of the front (default 5) at eye height 1.6 m, looking up at the board over the shop, so the
// names read. Shots p756n_<n>_<light>. With params.kit another kit's shops (hardware: the trade rows beside them).
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/p2756_front_names.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const KIT = P.kit || 'market';
const PER = P.per || 4;
const DIST = P.dist || 5;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const BOX = [1221.6, 1361.6, -4412.8, -4152.8];
await D.teleport([(BOX[0] + BOX[1]) / 2, 0, (BOX[2] + BOX[3]) / 2]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
const r = await D.city('shops', { box: BOX, hours: [hour], list: true });
const all = (r.list || []).filter((s) => s.kit === KIT);
const kits = {};
for (const s of r.list || []) kits[s.kit] = (kits[s.kit] || 0) + 1;
S.log(`SHOPS in the corridor by kit: ${JSON.stringify(kits)}`);
// spread along the row (sorted north to south), skipping shut ones by day
const open = all.filter((s) => light !== 'day' || s.shut[0] < 0.5).sort((a, b) => a.z - b.z);
const pick = [];
for (let k = 0; k < PER && open.length; k++) pick.push(open[Math.min(open.length - 1, Math.floor(((k + 0.5) * open.length) / PER))]);
let n = 0;
for (const s of pick) {
  n++;
  const ox = s.out[0];
  const oz = s.out[1];
  const ex = s.x + ox * DIST - oz * 1.0;
  const ez = s.z + oz * DIST + ox * 1.0;
  await D.teleport([ex + ox * 4, 0, ez + oz * 4]);
  await S.until(() => D.state().world.queue.attach === 0, { sim: 10, label: 'attached' });
  const gy = Number.isFinite(s.y) ? s.y : D.state().player.pos[1];
  await D.setCamera({ pos: [ex, gy + 1.6, ez], target: [s.x, gy + 2.9, s.z] });
  await S.waitSim(1.5);
  await S.shot(`p756n_${KIT}_${n}_${light}`);
  S.log(`SHOT ${n} ${s.kit} ${s.trade} at ${s.x}, ${s.z} from ${DIST} m`);
}
await D.setCamera(null);
return S.ok({ shops: all.length, kits });
