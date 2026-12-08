// P2-960 (W10 of the 2026-12-03 world plan): the people ring round the player (game/ai/people_ring.gd, data
// game/data/people/ring.json and the area class grid game/data/people/area_class.json), switched on by the game args
// --people=on --people-ring=on (query people=on&people-ring=on). The player starts at a spawn pin (params.pin:
// cp_inner_circle, the CP arc; laxmi_nagar_market, Vikas Marg) and plays with real inputs only: the handbrake on, it
// stands and watches from the chase camera. Nothing is started by hook: the people system wakes the ring by itself.
// Every 2 s of sim over the watch: the people the camera sees (people('view'), frustum, reach 80 m, clear ray to the
// head); every 10 s people('check') (nobody in a live lane, inside a collider or placed thing, off the ground, inside
// another person). Pass by day (params.night false): the median in view inside the view range of the ring's main area
// class (ring.json classes.<class>.view); at night (params.night true, query time=22): the hour asks for at most a
// third of the ring's day walkers and the median in view is under the day range's top third. Always: every check
// counts 0 in a lane and 0 in geometry over the whole watch. Printed: the ring (area classes, paths, metres, walkers by
// day, build ms), alive, want, the people tick (avg and p95 us), the frame (perf) and the machine load.
// Shots <shot>_a mid watch and <shot>_b at the end.
// params: {pin, shot, night (false), settle (s, 20), watch (s, 120), reach (m, 80)}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const pin = P.pin || 'cp_inner_circle';
const shot = P.shot || `people_ring_${pin}`;
const night = !!P.night;
const settle = P.settle ?? 20;
const watch = P.watch ?? 120;
const reach = P.reach ?? 80;
await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
if (D.state().world.spawn.pin !== pin) return S.failed(`started at ${D.state().world.spawn.pin}, not ${pin}`);
// real inputs: the handbrake on for the whole run
await D.input('handbrake', true);
// the people system wakes the ring by itself once the world round the player is in
let awake = null;
for (let k = 0; k < 45 && !awake; k++) {
  const i = await D.people('info');
  if (i.state === 'off' || i.error) return S.failed(`people are off or broken: state ${i.state}, error ${i.error} (is the query people=on&people-ring=on?)`);
  if (i.zone === 'ring' && i.state === 'awake') awake = i; else await S.waitSim(2);
}
if (!awake) return S.failed('the people ring did not wake within 90 s of sim');
S.log('ring awake', { ring: awake.ring, alive: awake.alive, want: awake.want });
await S.waitSim(settle);
const counts = [];
const walking = [];
let inLane = 0;
let inGeometry = 0;
let checks = 0;
const bad = [];
const load0 = window.__hostLoad ? window.__hostLoad() : null;
for (let t = 0; t < watch; t += 2) {
  await S.waitSim(2);
  const v = await D.people('view', { reach });
  counts.push(v.count);
  walking.push(v.walking);
  if (t % 10 === 0) {
    const c = await D.people('check');
    checks += 1;
    inLane += c.inLane;
    inGeometry += c.inGeometry;
    // every row the check names but a closeness of two people or a foot off the ground: in a lane or inside geometry
    for (const b of (c.bad || []).filter((x) => !/^overlap|^off the ground/.test(x.why || '')).slice(0, 3)) if (bad.length < 6) bad.push(b);
  }
  if (t === Math.round(watch / 2 / 2) * 2) await S.shot(`${shot}_a`);
}
// params.probe: [[x, z, y]] points answered in full by people('probe') (what the ground is there)
const probes = [];
for (const q of P.probe || []) probes.push({ at: q, r: await D.people('probe', { at: [q[0], q[1]], y: q[2], rays: true }) });
if (probes.length) S.log('probes', probes);
const perf = await D.perf(2000);
const load1 = window.__hostLoad ? window.__hostLoad() : null;
await S.shot(`${shot}_b`);
await D.input('handbrake', false);
const info = await D.people('info', { list: true });
// where the walkers are from the ring's centre (the player stands there): within 40 m, and the nearest
const cen = (info.ring || {}).centre || [0, 0];
const dists = (info.list || info.people || []).filter((p) => p.kind === 'walk').map((p) => Math.hypot(p.pos[0] - cen[0], p.pos[2] - cen[1])).sort((a, b) => a - b);
const ring = info.ring || {};
const last = ring.last || {};
const cfgView = P.view || null;
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const dayWalkers = Object.values(last.byClass || {}).reduce((a, b) => a + b.walkers, 0);
const row = {
  pin, hour: info.hour, light: info.light, inView: { median: med(counts), min: Math.min(...counts), max: Math.max(...counts) }, walkingInView: med(walking),
  ring: { main: last.main, view: last.view, byClass: last.byClass, build: last.build, wakes: ring.wakes, why: ring.why, fromCentre: ring.fromCentre, dayWalkers },
  alive: info.alive, walking: info.walking, walkersNear40: dists.filter((d) => d < 40).length, nearestWalkerM: dists.length ? +dists[0].toFixed(1) : null, samples: last.samples, nearPaths: (info.ring || {}).near, waiting: info.waiting, want: info.want, checks, inLane, inGeometry, bad,
  cost: { tickUs: info.tickUs, wake: info.wake, frameP50: perf?.frameMs?.p50, frameP95: perf?.frameMs?.p95, drawCalls: perf?.drawCalls, load: [load0?.avg1, load1?.avg1], cores: load1?.cores },
};
S.log('people ring', row);
const problems = [];
const range = cfgView || (Array.isArray(last.view) && last.view.length === 2 ? last.view : null);
if (!night) {
  if (!range) problems.push(`no view range for the ring's main class ${last.main} (ring.json classes.<class>.view)`);
  else if (!(row.inView.median >= range[0] && row.inView.median <= range[1])) problems.push(`median people in view ${row.inView.median}, not ${range[0]} to ${range[1]} for ${last.main} (samples ${counts.join(' ')})`);
} else {
  const w = (info.want || {}).walkers ?? 0;
  if (!(w <= Math.ceil(dayWalkers / 3))) problems.push(`at ${info.hour} the hour asks for ${w} walkers, not at most a third of the day's ${dayWalkers}`);
  if (range && !(row.inView.median <= Math.ceil(range[1] / 3))) problems.push(`median people in view at night ${row.inView.median}, over a third of the day range's top ${range[1]}`);
}
if (inLane !== 0 || inGeometry !== 0) problems.push(`people in a live lane ${inLane}, inside geometry ${inGeometry} over ${checks} checks: ${JSON.stringify(bad.slice(0, 2))}`);
if (problems.length) return S.failed(problems.join('; '));
return S.ok(row);
