// P2-725: the owner's flyover night views (owner note mmx0ikxq7, 2026-11-28: harness/reports/owner/
// 2026-11-28_flyover_paired_lamps.png and _2.png): the Sultan on the ITO Ring Road flyover deck at night, seen by the
// chase camera from behind. The game starts at the spawn pin ito_flyover_south in the sedan (query
// "time=22&spawn=ito_flyover_south&vehicle=sedan_sultan"); real inputs drive the route ito_flyover (city_routes.json,
// embedded below) and stop at three stations: `ground` on the Ring Road at grade before the ramp (the lit ground road),
// `deck_a` on the deck (the owner's first view) and `deck_b` further on (his second view). At each stop: the shot
// p2725_<view> (chase camera, as he played) and
// - PAIRS: deck kit heads (street_lamp_probe pools, deck flag) within PAIR_M of the car that stand at one station
//   across the carriageway (along the road under STATION_M apart, across 3 to ACROSS_M): a paired pole. Want 0.
// - the car's boot and roof points projected on the 1280 x 720 shot (CARLUMA): tools/look/car_luma.mjs reads the luma
//   there and wants the deck views' boot no brighter than the ground view's.
// Fails on a pair, a missed stop or a deck view with no deck head lit.
// Use: node harness/bin/shoot.mjs --query "time=22&spawn=ito_flyover_south&vehicle=sedan_sultan" --hud off \
//        --script harness/verify/scripts/p2725_flyover_lamps.js > out.txt && node tools/look/car_luma.mjs out.txt
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const W = 1280;
const H = 720;
const PAIR_M = 110;
const STATION_M = 6;
// two heads facing each other over one carriageway (a deck's two edges: 6 m apart on the ITO decks) or over the gap
// between twin decks; heads with a pole of the other side between them (12 m and more) are not a pair
const ACROSS_M = 9.5;
// the route ito_flyover (harness/data/fixtures/city_routes.json, P1-024), with a stop in the pool of the Ring Road's
// lit pole at 2318, -966 (the ground view)
const ROUTE = P.route || [[2326.661, 206.809, -940.143], [2323.24, 206.936, -956.57], [2322.34, 207.34, -967.5], [2319.24, 208.718, -1004.97], [2317.04, 210.112, -1033.02], [2317.1, 212.7, -1092.87], [2317.04, 213.688, -1152.74], [2316.64, 213.756, -1212.54], [2316.33, 213.746, -1272.28], [2315.52, 213.31, -1332.1]];
// [name, index of the route point to stop on, on the deck]
const STOPS = P.stops || [['ground', 2, false], ['deck_a', 6, true], ['deck_b', 8, true]];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const st0 = D.state();
const problems = [];
if (st0.player.mode !== 'vehicle') problems.push(`the start is ${st0.player.mode}, not a vehicle`);
const quiet = () => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0;
const lamps = async (o = {}) => {
  const r = await D.stream('lamps', o);
  return (r && (r.result || r)) || {};
};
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
  if (z < 0.3) return null;
  const t = Math.tan(((cam.fov * Math.PI) / 180) * 0.5);
  const x = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * (W / H));
  const y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  const px = (x * 0.5 + 0.5) * W;
  const py = (0.5 - y * 0.5) * H;
  if (px < 8 || px > W - 8 || py < 8 || py > H - 8) return null;
  return [Math.round(px), Math.round(py), Math.round(z * 10) / 10];
}
// deck heads at one station across the carriageway: along the road (the route's heading here) under STATION_M apart,
// across 3 to ACROSS_M, both within PAIR_M of the car
function pairsOf(deck, pos, heading) {
  const fwd = [Math.sin(heading), -Math.cos(heading)];
  const near = deck.filter((p) => Math.hypot(p[0][0] - pos[0], p[0][2] - pos[2]) < PAIR_M);
  const out = [];
  for (let i = 0; i < near.length; i++)
    for (let j = i + 1; j < near.length; j++) {
      const dx = near[j][0][0] - near[i][0][0];
      const dz = near[j][0][2] - near[i][0][2];
      const along = Math.abs(dx * fwd[0] + dz * fwd[1]);
      const across = Math.abs(dx * -fwd[1] + dz * fwd[0]);
      if (along < STATION_M && across > 3 && across < ACROSS_M && Math.abs(near[j][0][1] - near[i][0][1]) < 3)
        out.push({ a: near[i][0].map(Math.round), b: near[j][0].map(Math.round), along: Math.round(along * 10) / 10, across: Math.round(across * 10) / 10 });
    }
  return out;
}

const out = { views: {} };
const summary = {};
let from = 0;
for (const [name, to, onDeck] of STOPS) {
  const pts = ROUTE.slice(from, to + 1);
  if (from > 0) pts.unshift(D.state().player.pos.slice());
  try {
    await S.drive(pts, { kmh: 40, label: `to ${name}`, sim: 120 });
  } catch (e) {
    problems.push(String(e.message || e));
    break;
  }
  from = to;
  await S.until(quiet, { sim: 60, label: `${name}: tiles attached` });
  // the chase camera settles behind the stopped car
  await S.waitSim(2.5);
  const st = D.state();
  const cam = st.camera;
  const pos = st.player.pos;
  const h = st.player.heading;
  const fwd = [Math.sin(h), 0, -Math.cos(h)];
  const boot = [pos[0] - fwd[0] * 2.1, pos[1] + 0.95, pos[2] - fwd[2] * 2.1];
  const roof = [pos[0] - fwd[0] * 0.6, pos[1] + 1.38, pos[2] - fwd[2] * 0.6];
  const r = await lamps();
  const deck = (r.pools || []).filter((p) => p[5] === 1);
  const pairs = pairsOf(deck, pos, h);
  const lit = deck.filter((p) => p[3] === 1 && Math.hypot(p[0][0] - pos[0], p[0][2] - pos[2]) < PAIR_M).length;
  const masts = (r.masts || []).filter((m) => Math.hypot(m[0][0] - pos[0], m[0][2] - pos[2]) < PAIR_M).length;
  await S.shot(`p2725_${name}`);
  out.views[name] = { shot: `p2725_${name}`, deck: onDeck, pos: pos.map((v) => Math.round(v * 100) / 100), boot: project(cam, boot), roof: project(cam, roof), camera: cam };
  summary[name] = { deckHeads: deck.filter((p) => Math.hypot(p[0][0] - pos[0], p[0][2] - pos[2]) < PAIR_M).length, lit, pairs: pairs.length, masts, rigLit: r.stats && r.stats.lit, decks: r.stats && r.stats.decks };
  S.log(`STOP ${name}`, { pos: out.views[name].pos, pairs, heads: deck.map((p) => [p[0].map(Math.round), p[3]]), ground: (r.pools || []).filter((p) => p[5] !== 1 && Math.hypot(p[0][0] - pos[0], p[0][2] - pos[2]) < 45).map((p) => [p[0].map(Math.round), p[1].map(Math.round), p[3]]) });
  // (diagnosis) params.tunes {label: {tune keys}}: the same view again with the rig's numbers overridden
  for (const [tl, tune] of Object.entries(P.tunes || {})) {
    await lamps({ tune });
    await S.waitSim(1);
    await S.shot(`p2725_${name}_${tl}`);
    out.views[`${name}_${tl}`] = { ...out.views[name], shot: `p2725_${name}_${tl}` };
    await lamps({ tune: null });
    await S.waitSim(0.5);
  }
  if (onDeck && pairs.length) problems.push(`${name}: ${pairs.length} deck lamp pairs at one station (${JSON.stringify(pairs[0])})`);
  if (onDeck && !lit) problems.push(`${name}: no deck head lit within ${PAIR_M} m`);
  if (!out.views[name].boot) problems.push(`${name}: the car's boot is off the shot`);
}
S.log('CARLUMA', out);
S.log('FLYLAMPS', summary);
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
