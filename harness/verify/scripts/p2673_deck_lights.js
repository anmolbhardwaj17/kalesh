// P2-673: flyover decks lit at night by their own kit lamps (game/world/infra/kit_road.gd lamps_of; the street lamp rig
// lights their heads, street_lamp_place.gd _decks), and the deck lamps under another deck hung from its underside.
// View `ito_owner`: the owner's view of P2-665 (harness/reports/owner/2026-11-28_lamps_through_flyover.png): fly mode
// (F8), a jump by the place list to "Yamuna bank at the ITO bridge" and Q down to 6 m, as a player does (heading east).
// Views given as [name, camera x, z, height, target x, z, target height, deck top y (else the drawn ground)] are staged
// with the camera (`loha_deck`: on the Loha Pul's road deck under the rail deck, its soffit fittings; `ito_ramp`: 6 m
// over the ITO bridge's ramp, heading east).
// Per view: the deck kit heads within 120 m (pools with the deck flag), how many have a real light, and per deck head
// in view within NEAR_M its pool point and the point midway to its neighbour on the same deck (20 to 50 m apart),
// projected on the 1280 x 720 shot; tools/look/pool_contrast.mjs reads the luminance (centre over midway).
// Logs POOLS (pool_contrast.mjs format) and DECKLAMPS {views: {name: {deck, lit, stats}}}; fails when a view has no lit
// deck head.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/p2673_deck_lights.js > out.txt
//      node tools/look/pool_contrast.mjs out.txt
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const W = 1280;
const H = 720;
const NEAR_M = 90;
const PLACE = P.place || 'Yamuna bank at the ITO bridge';
const VIEWS = P.views || [
  ['loha_deck', 2712.0, -5246.0, 1.7, 2660.0, -5222.0, 3.0, 212.52],
  ['ito_ramp', 2688.0, -1216.0, 6.0, 2788.0, -1216.0, 1.0, 211.9],
  ['ito_owner'],
];
const HEIGHT = P.height || 6;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
const summary = { views: {} };
const problems = [];
const quiet = () => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0;

function project(cam, p) {
  const f = cam.dir;
  const fl = Math.hypot(f[0], f[1], f[2]);
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl];
  let r = [-fw[2], 0, fw[0]];
  const rl = Math.hypot(r[0], r[2]);
  r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2], r[0] * fw[1] - r[1] * fw[0]];
  const d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
  const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2];
  if (z < 0.5) return null;
  const t = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * (W / H));
  const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  const px = (x * 0.5 + 0.5) * W;
  const py = (0.5 - y * 0.5) * H;
  if (px < 8 || px > W - 8 || py < 8 || py > H - 8) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}
const lamps = async (o = {}) => {
  const r = await D.stream('lamps', o);
  return (r && (r.result || r)) || {};
};
const key = (k, down) => D.fly('key', down === undefined ? { key: k } : { key: k, down });
const fly = () => D.state().fly;
// fly_mode.js goHeight: Q and E held, let go short of the target, repeated until near
async function goHeight(target, tol) {
  for (let i = 0; i < 12; i++) {
    const diff = target - fly().height;
    if (Math.abs(diff) <= tol) break;
    const mod = Math.abs(diff) > 400 ? 'Shift' : Math.abs(diff) > 40 ? null : 'Ctrl';
    const speed = mod === 'Shift' ? 250 : mod === 'Ctrl' ? 10 : 60;
    const k = diff > 0 ? 'E' : 'Q';
    if (mod) await key(mod, true);
    await key(k, true);
    await S.until(() => Math.abs(target - fly().height) <= speed * 0.25 + tol * 0.5 || Math.sign(target - fly().height) !== Math.sign(diff), { sim: 30, label: `height ${target}` });
    await key(k, false);
    if (mod) await key(mod, false);
    await S.until(() => fly().speed < 0.3, { sim: 5, label: 'the camera stops' });
  }
  return fly().height;
}

for (const [name, x, z, h, tx, tz, th, base] of VIEWS) {
  if (x === undefined) {
    // the owner's view: fly mode and a jump by the place list
    let f = D.state().fly && D.state().fly.on ? D.state().fly : await key('F8');
    await S.until(() => D.state().fly && D.state().fly.on && D.state().fly.menu, { sim: 3, label: 'F8 turns fly mode on' });
    const names = D.state().fly.menu.names;
    const i = names.indexOf(PLACE);
    if (i < 0) { problems.push(`${PLACE} is not on the fly place list`); continue; }
    f = await key('M');
    const page = Math.floor(i / 10);
    for (let k = 0; k < 40 && f.menu.page !== page; k++) f = await key(f.menu.page < page ? 'Right' : 'Left');
    await key(String((i % 10 + 1) % 10));
    await S.until(() => D.state().fly.lastJump?.name === PLACE && D.state().fly.loading === '', { sim: 30, label: `jump to ${PLACE}` });
    // the owner's height (his shot: 6 m up)
    await goHeight(HEIGHT, 1.0);
  } else {
    if (D.state().fly && D.state().fly.on) await key('F8');
    await D.teleport([x, 0, z]);
    await S.until(quiet, { sim: 120, label: `${name}: tiles attached` });
    // the deck top `base` when given (the probe reads the tile files, which hold no deck top), else the drawn ground
    const g0 = await D.stream('probe', { x, z });
    const y = base ?? ((g0 && (g0.result || g0)).drawnY) ?? D.state().player.pos[1];
    await D.setCamera({ pos: [x, y + h, z], target: [tx, y + th, tz] });
  }
  await S.waitSim(4);
  await S.until(quiet, { sim: 60, label: `${name}: view tiles attached` });
  await S.waitSim(2);
  const cam = D.state().camera;
  const r = await lamps();
  const deck = (r.pools || []).filter((p) => p[5] === 1);
  const pairs = [];
  const used = new Set();
  for (const a of deck) {
    if (Math.hypot(a[0][0] - cam.pos[0], a[0][2] - cam.pos[2]) > NEAR_M) continue;
    let best = null;
    for (const b of deck) {
      if (b === a) continue;
      const dd = Math.hypot(a[1][0] - b[1][0], a[1][2] - b[1][2]);
      if (dd < 20 || dd > 50 || Math.abs(a[1][1] - b[1][1]) > 3) continue;
      if (!best || dd < best.dd) best = { b, dd };
    }
    if (!best) continue;
    const k = [a, best.b].map((l) => l[0].join(',')).sort().join('|');
    if (used.has(k)) continue;
    used.add(k);
    const mid = [0, 1, 2].map((c) => (a[1][c] + best.b[1][c]) / 2);
    const vis = (await lamps({ seen: [a[1], mid] })).seen || [];
    const ps = project(cam, a[1]);
    const ms = project(cam, mid);
    if (!ps || !ms || !vis[0] || !vis[1]) continue;
    pairs.push({ pool: ps, mid: ms, fixed: false, lit: a[3] === 1, poolWorld: a[1], midWorld: mid.map((q) => Math.round(q * 100) / 100), apartM: Math.round(best.dd * 10) / 10 });
  }
  await S.shot(`p2673_${name}`);
  const lit = deck.filter((p) => p[3] === 1).length;
  out.views[name] = { shot: `p2673_${name}`, camera: cam, pools: deck.length, lit, stats: r.stats, pairs };
  S.log(`DECKHEADS ${name}`, deck.map((p) => [p[0].map(Math.round), p[1].map(Math.round), p[3], p[4]]));
  summary.views[name] = { deck: deck.length, lit, pairs: pairs.length, decks: r.stats && r.stats.decks };
  S.log(`VIEW ${name}: ${deck.length} deck heads within 120 m, ${lit} with a real light, ${pairs.length} pairs in view`);
  if (light === 'night' && !lit) problems.push(`${name}: no deck head lit`);
}
if (D.state().fly && D.state().fly.on) await key('F8');
await D.setCamera(null);
S.log('POOLS', out);
S.log('DECKLAMPS', summary);
return problems.length ? S.failed(problems.join('; ')) : S.ok(summary);
