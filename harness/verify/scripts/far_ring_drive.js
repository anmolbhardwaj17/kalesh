// P2-012 play script: the far rings follow a player who drives. Start: the default spawn pin (the auto stand on Janpath,
// south of Connaught Place). The route is the game's own lane route (gps plan, mode auto) toward the ITO crossing, in
// legs of about legM (350) metres along route cp_ito (the router sees only the live tiles' lanes, P2-524); the player
// drives `lengthM` metres (default 1500) with real inputs only (S.drive: throttle, brake and steer), no position or flag writes. Passes when, during the drive,
// shell tiles entered and left the shells ring, at least one shell was hidden under its full tile as that tile came
// live, and the far ring never reported a pending read for more than 3 s of sim. Shots far_ring_drive_start and
// far_ring_drive_end (the play camera).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
const P = window.__scriptParams || {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const f0 = D.state().world.farRing;
if (!f0) return S.failed("no far ring in this world: verify checks the inputs first (needs farRing, tileset.mjs farRingInputs); the game log line 'far ring:' says why");
await S.until(() => { const f = D.state().world.farRing; return f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 20, label: 'the far ring is attached' });
await D.hud(false);
const route = R.routes && R.routes.cp_ito;
if (!route) return S.failed('needs stream_routes.json routes.cp_ito');
// (P2-524) the lane router plans on the live tiles' lanes only (ITO, 2 km out, is not live at the start), so the drive
// is planned in legs: each leg is the game's own lane route (gps plan, mode auto) from the player to the point of
// route cp_ito about legM ahead of where the player is, driven with S.drive, until lengthM metres are driven
const want = P.lengthM ?? 1500;
const legM = P.legM ?? 350;
const RP = route.points;
const cum = [0];
for (let i = 1; i < RP.length; i++) cum.push(cum[i - 1] + Math.hypot(RP[i][0] - RP[i - 1][0], RP[i][2] - RP[i - 1][2]));
const ahead = (pos) => {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < RP.length; i++) { const d = Math.hypot(RP[i][0] - pos[0], RP[i][2] - pos[2]); if (d < bd) { bd = d; bi = i; } }
  let j = bi;
  while (j < RP.length - 1 && cum[j] - cum[bi] < legM) j++;
  return RP[j];
};
const start = D.state().world.farRing.counts;
await S.shot('far_ring_drive_start');
let pendingSince = null;
let pendingMaxS = 0;
const track = [];
let lastT = -1;
let len = 0;
const legs = [];
for (let leg = 0; leg < (P.maxLegs ?? 8) && len < want - 5; leg++) {
  const p0 = D.state().player;
  const to = ahead(p0.pos);
  const plan = await D.gps('plan', { from: p0.pos, to, mode: 'auto', heading: p0.heading });
  if (!plan || !plan.points || plan.points.length < 2) return S.failed(`leg ${leg}: no lane route toward ITO: ${plan && plan.reason}`, { legs, track });
  // the leg's points up to the metres still to drive (a router detour can make a leg longer than legM)
  const pts = [plan.points[0]];
  let legLen = 0;
  for (let i = 1; i < plan.points.length && legLen < want - len; i++) {
    const a = plan.points[i - 1], b = plan.points[i];
    legLen += Math.hypot(b[0] - a[0], b[2] - a[2]);
    pts.push(b);
  }
  const last = len + legLen >= want;
  const kmh = P.kmh ?? 50;
  const res = await S.drive(pts, {
    kmh, label: `Janpath toward ITO, leg ${leg}`, sim: P.simS ?? Math.round(30 + (legLen / (kmh / 3.6)) * 2), stop: last,
    onFrame: () => {
      const f = D.state().world.farRing;
      const t = S.clock().t;
      if (f.shells.pending > 0) { if (pendingSince == null) pendingSince = t; pendingMaxS = Math.max(pendingMaxS, t - pendingSince); } else pendingSince = null;
      if (t - lastT >= 5) { lastT = t; track.push({ t: Math.round(t), pos: D.state().player.pos.map((v) => Math.round(v)), held: f.shells.held, shown: f.shells.shown, counts: f.counts }); }
    },
  });
  len += res && res.s ? res.s : 0;
  legs.push({ to: to.map((v) => Math.round(v)), planM: Math.round(plan.lengthM ?? 0), legM: Math.round(legLen), droveM: Math.round(res && res.s ? res.s : 0), clipped: !!plan.clipped });
}
await S.waitSim(1);
await S.shot('far_ring_drive_end');
const end = D.state().world.farRing.counts;
const d = Object.fromEntries(Object.keys(end).map((k) => [k, end[k] - start[k]]));
S.log('far ring drive', { droveM: Math.round(len), legs, delta: d, pendingMaxS, track });
const problems = [];
if (len < want * 0.9) problems.push(`drove ${Math.round(len)} m of ${want}`);
if (!(d.entered > 0 && d.left > 0)) problems.push(`shell tiles did not come and go (entered ${d.entered}, left ${d.left})`);
if (!(d.hid > 0)) problems.push('no shell was hidden under a full tile that came live');
if (pendingMaxS > 3) problems.push(`a shell read was pending for ${pendingMaxS.toFixed(1)} s of sim`);
const out = { droveM: Math.round(len), legs, delta: d, pendingMaxS, track };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
