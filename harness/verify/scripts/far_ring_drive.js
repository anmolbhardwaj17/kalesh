// P2-012 play script: the far rings follow a player who drives. Start: the default spawn pin (the auto stand on Janpath,
// south of Connaught Place). The route is the game's own lane route (gps plan, mode auto) from the player to the ITO
// crossing (stream_routes.json places.ito_crossing); the player drives its first `lengthM` metres (default 1500) with
// real inputs only (S.drive: throttle, brake and steer), no position or flag writes. Passes when, during the drive,
// shell tiles entered and left the shells ring, at least one shell was hidden under its full tile as that tile came
// live, and the far ring never reported a pending read for more than 3 s of sim. Shots far_ring_drive_start and
// far_ring_drive_end (the play camera).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
const P = window.__scriptParams || {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const f0 = D.state().world.farRing;
if (!f0) return S.failed('no far ring in this world: bake it with node tools/bake/lod/build.ts');
await S.until(() => { const f = D.state().world.farRing; return f.shells.pending === 0 && f.sky.loaded === f.sky.cells; }, { sim: 20, label: 'the far ring is attached' });
await D.hud(false);
const ito = R.places && R.places.ito_crossing;
if (!ito) return S.failed('needs stream_routes.json places.ito_crossing');
const p0 = D.state().player;
const plan = await D.gps('plan', { from: p0.pos, to: ito.at, mode: 'auto', heading: p0.heading });
if (!plan || !plan.points || plan.points.length < 2) return S.failed(`no lane route from the spawn to ITO: ${plan && plan.reason}`);
// the first lengthM metres of the route
const want = P.lengthM ?? 1500;
const pts = [plan.points[0]];
let len = 0;
for (let i = 1; i < plan.points.length && len < want; i++) {
  const a = plan.points[i - 1], b = plan.points[i];
  len += Math.hypot(b[0] - a[0], b[2] - a[2]);
  pts.push(b);
}
const start = D.state().world.farRing.counts;
await S.shot('far_ring_drive_start');
let pendingSince = null;
let pendingMaxS = 0;
const track = [];
let lastT = -1;
const res = await S.drive(pts, {
  kmh: P.kmh ?? 50, label: 'Janpath toward ITO', sim: P.simS ?? 240,
  onFrame: () => {
    const f = D.state().world.farRing;
    const t = S.clock().t;
    if (f.shells.pending > 0) { if (pendingSince == null) pendingSince = t; pendingMaxS = Math.max(pendingMaxS, t - pendingSince); } else pendingSince = null;
    if (t - lastT >= 5) { lastT = t; track.push({ t: Math.round(t), pos: D.state().player.pos.map((v) => Math.round(v)), held: f.shells.held, shown: f.shells.shown, counts: f.counts }); }
  },
});
await S.waitSim(1);
await S.shot('far_ring_drive_end');
const end = D.state().world.farRing.counts;
const d = Object.fromEntries(Object.keys(end).map((k) => [k, end[k] - start[k]]));
S.log('far ring drive', { routeM: Math.round(len), drove: res && res.s, delta: d, pendingMaxS, track });
const problems = [];
if (!(d.entered > 0 && d.left > 0)) problems.push(`shell tiles did not come and go (entered ${d.entered}, left ${d.left})`);
if (!(d.hid > 0)) problems.push('no shell was hidden under a full tile that came live');
if (pendingMaxS > 3) problems.push(`a shell read was pending for ${pendingMaxS.toFixed(1)} s of sim`);
const out = { routeM: Math.round(len), drive: res && { s: res.s, end: res.end }, delta: d, pendingMaxS, track };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
