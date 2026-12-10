// P2-1076 (GAMEPLAY_TRACK.md GP-13): M01 leg 2 by the main roads, inputs only: the same flow as route_m01_gali.js
// (M01 through mission('start') at the stand, the GPS route to the hail, the family boards), then the main line of
// harness/data/fixtures/route_m01.json (the lane router's quickest with every piece of the Kagazi Bazaar gali block
// closed: north up Netaji Subhash Marg and round the old city to the Ajmeri Gate forecourt, about 5.4 km).
// Pass: the family's drop_off completes with time left on the timer. Shots at player height route_m01_main_in (on
// the main road, at the route hint) and route_m01_main_drop.
const ROUTE = 'main';
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R[ROUTE] || !Array.isArray(R[ROUTE].points)) return S.failed('needs harness/data/fixtures/route_m01.json (node tools/fixtures/gen_m01_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not pd01_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const problems = [];
const out = { route: ROUTE, lengthM: R[ROUTE].lengthM };
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
const OFF = R.offset || [621.6, 467.2];
const near = (pos, block, m) => Math.hypot(pos[0] - (block[0] + OFF[0]), pos[2] - (block[1] + OFF[1])) < m;
/** A shot at player height: 1.6 m over the road, 5 m behind the auto and 1.2 m to its right, looking 12 m ahead. */
async function eyeShot(name) {
  const p = st().player;
  const fx = Math.sin(p.heading);
  const fz = -Math.cos(p.heading);
  await D.setCamera({ pos: [p.pos[0] - fx * 5 - fz * 1.2, p.pos[1] + 1.6, p.pos[2] - fz * 5 + fx * 1.2], target: [p.pos[0] + fx * 12, p.pos[1] + 1.2, p.pos[2] + fz * 12] });
  await S.frames(4);
  await S.shot(name);
  await D.setCamera(null);
  await S.frames(1);
}
async function routeOf(objective, label) {
  await S.until(() => ms() && ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 3.0, label });
  return (await D.gps('info')).route.points;
}
const r = await D.mission('start', 'M01');
if (!r || r.id !== 'M01') return S.failed(`mission('start', 'M01') gave ${JSON.stringify(r)}`);
await S.until(() => ms() && ms().passengers && ms().passengers.length === 2 && ms().passengers[0].people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the family is drawn' });
await S.drive(await routeOf(0, 'the GPS route to the hail'), { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'to the hail', onFrame: collect });
await S.until(() => ms().objective === 1, { sim: 12, label: 'the family boards' });
const t0 = D.clock().t;
const timer0 = ms().timer;
// the fixture's line (gali: the router's quickest through the gali; main: held off the gali block). A line that passes
// near itself is driven in parts, so the projection never jumps along it.
// RIGHT: stretches of the line driven to the right of the kerb lane's centre, [from m, to m, metres right], ramped in
// and out over 40 m: a way round a kerb lane that runs onto a footpath (none now: the generator keeps the main line
// off the slip road at (1268, -4748), MAIN_CLOSED).
const RIGHT = [];
const line = (() => {
  const a = R[ROUTE].points;
  let s = 0;
  return a.map((q, i) => {
    if (i) s += Math.hypot(q[0] - a[i - 1][0], q[2] - a[i - 1][2]);
    const m = RIGHT.reduce((acc, [s0, s1, r]) => Math.max(acc, r * Math.max(0, Math.min(1, (s - s0 + 40) / 40, (s1 + 40 - s) / 40))), 0);
    if (!m) return q;
    const p0 = a[Math.max(0, i - 1)];
    const p1 = a[Math.min(a.length - 1, i + 1)];
    const L = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) || 1;
    // right of travel: (-dz, dx) with east +X and south +Z
    return [q[0] - ((p1[2] - p0[2]) / L) * m, q[1], q[2] + ((p1[0] - p0[0]) / L) * m];
  });
})();
out.lineM = Math.round(line.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - line[i][0], q[2] - line[i][2]), 0));
const parts = (() => {
  const A = [0];
  for (let i = 1; i < line.length; i++) A.push(A[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
  const cuts = [];
  for (let i = 0; i < line.length; i++) for (let j = i + 1; j < line.length; j++) {
    if (A[j] - A[i] > 60 && Math.hypot(line[i][0] - line[j][0], line[i][2] - line[j][2]) < 16) cuts.push((A[i] + A[j]) / 2);
  }
  const at = [...new Set(cuts.map((c) => line.findIndex((_, k) => A[k] >= c)))].filter((k) => k > 0 && k < line.length - 1).sort((a, b) => a - b);
  const out2 = [];
  let k0 = 0;
  for (const k of at) { if (k - k0 >= 2) { out2.push(line.slice(k0, k + 1)); k0 = k; } }
  out2.push(line.slice(k0));
  return out2;
})();
out.parts = parts.length;
out.timerAtStart = timer0;
let shotIn = false;
const gali = [-1, -4131];
const main = [285.8, -5196.1];
let res = null;
const trace = [];
let traceAt = 0;
try {
  let simS = 0;
  let maxOff = 0;
  for (let k = 0; k < parts.length; k++) {
  traceAt = 0;
  res = await S.drive(parts[k], {
  stop: k === parts.length - 1,
  kmh: 42, minKmh: 10, bendLookM: 5, maxOffM: 8, stuckS: 12, sim: 900, label: `leg 2 by the ${ROUTE}`,
  onFrame: async (f) => {
    collect();
    if (f.s > traceAt) { traceAt = f.s + 5; trace.push([Math.round(f.s), +f.off.toFixed(1), +(f.speed * 3.6).toFixed(0), +f.heading.toFixed(2)]); if (trace.length > 400) trace.shift(); }
    if (ms() && ms().state === 'failed') throw new Error(`the mission failed: ${ms().reason}`);
    if (!shotIn && near(f.pos, ROUTE === 'gali' ? gali : main, 40)) { shotIn = true; await eyeShot(`route_m01_${ROUTE}_in`); }
  },
  });
  simS += res.simS;
  maxOff = Math.max(maxOff, res.maxOffM);
  }
  res = { s: out.lineM, simS, maxOffM: maxOff };
} catch (e) {
  const p = st().player;
  out.stuck = { trace: trace.slice(-30), events: [...seen.values()].filter((e) => /passenger:(thrown|react)|vehicle|crash/.test(e.type)).slice(-6).map((e) => [e.type, e.data]), why: String(e.message || e).slice(0, 200), pos: p.pos, speed: p.speed, heading: p.heading, timer: ms() && ms().timer };
  await S.shot(`route_m01_${ROUTE}_stuck`);
  await eyeShot(`route_m01_${ROUTE}_stuck_eye`);
  S.log('route_m01', out);
  return S.failed(out.stuck.why, out);
}
out.drive = { s: Math.round(res.s), simS: +res.simS.toFixed(1), maxOffM: +res.maxOffM.toFixed(2) };
try {
  await S.until(() => ms() && (ms().objective >= 2 || ms().state === 'failed'), { sim: 15, label: 'the family gets off at the forecourt' });
} catch (e) {
  problems.push(`${e.message} (mission ${JSON.stringify({ objective: ms() && ms().objective, state: ms() && ms().state, timer: ms() && ms().timer })})`);
}
const fails = evs('mission:fail');
out.legS = +(D.clock().t - t0).toFixed(1);
out.timerLeft = fails.length ? 0 : +(timer0 - out.legS).toFixed(1);
out.checkpoints = evs('mission:checkpoint').map((e) => e.data.checkpoint);
out.hintsSeen = (ms() && ms().routeHints) || null;
if (fails.length) problems.push(`the mission failed on the ${ROUTE}: ${JSON.stringify(fails.map((e) => e.data.reason))}`);
if (!(ms() && ms().objective >= 2)) problems.push(`the drop at the forecourt did not complete (objective ${ms() && ms().objective})`);
if (!shotIn) problems.push(`no shot in the ${ROUTE} (the line never came within 40 m of the shot point)`);
await eyeShot(`route_m01_${ROUTE}_drop`);
S.log('route_m01', out);
await D.mission('quit');
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
