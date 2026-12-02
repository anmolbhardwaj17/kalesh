// P2-562: the shop census of the nine finish views of PD-01 (all but pd01_top) at the hour the game is started with:
// every shop front (city('shops'), game/debug/shop_census.gd) within 30 m of each view point (or `radiusM`), how many
// are open and lit from inside and how many shut with the shutter down. An open shop at night is always lit (the folded
// room's tubes, room_b.gdshader; the mapped room's lit share 1.01, surface_b.gdshaderinc), so lit = open after 20:30.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/p2562_view_census.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews(P.zone || 'PD-01') : { ok: false, reason: 'no __zoneViews' };
if (!Z.ok) return S.failed(`p2562_view_census.js: ${Z.reason}`);
const views = Z.zone.views.filter((v) => v[3] >= 0);
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const night = hour >= 20.5 || hour < 5;
const r = P.radiusM || 30;
const log = [];
const rows = {};
let bad = 0;
for (const [name, x, z] of views) {
  const c = await D.city('shops', { at: [x, z], radiusM: r, hours: [hour], list: true });
  const list = (c && c.list) || [];
  const open = list.filter((s) => s.shut[0] < 0.5).length;
  const shut = list.length - open;
  // a shut shop's shutter is down to its step (shut 1), an open one rolled up (shut 0): nothing half way at the hour
  const half = list.filter((s) => s.shut[0] > 0.05 && s.shut[0] < 0.95).length;
  const lit = night ? open : 0;
  rows[name] = { shops: list.length, open, lit, shut, half };
  if (half) bad++;
  log.push(`${name}: ${list.length} shops within ${r} m at ${hour}:00: ${open} open${night ? `, ${lit} lit from inside` : ''}, ${shut} shut with the shutter down${half ? `, ${half} half way` : ''}`);
}
return { ok: bad === 0, reason: bad ? `${bad} views with a shutter half way` : '', log, rows };
