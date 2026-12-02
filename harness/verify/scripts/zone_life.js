// P2-365: the life of a zone (from the golden street's P2-161 script): parked vehicles by the blueprint's parking
// pattern and moving traffic on the lane model with its signal. The zone's record in harness/data/zone_views.json gives
// the traffic zone (life.traffic_zone, game/data/traffic/zones.json), where the player waits (life.home), the views and
// the GOLDEN_STREET.md section 6 row ranges (rows.row4 to row7 parked, rows.row9 moving; the only copy the script checks
// against). A row the zone does not list is not checked.
// The player's vehicle waits at life.home, out of every lane the zone drives and out of the views. The traffic zone
// starts by itself when the game runs with traffic=on (params.auto: the script fails if it did not), else the script
// starts it with a seed. After `settle` s of sim (a minute: the street's steady state):
//   1. parked (traffic('life'), counted from what the plot pass draws in the traffic zone's metric rings): the rows
//      row4 (two-wheelers per 100 m and their rows), row5 (cars per 100 m, the official vehicles), row6 (the stand),
//      row7 (the rickshaws at the mouth, the kinds allowed inside), none in a moving lane;
//   2. a 2 minute run (120 s of sim), 30 s in each of rows.row9.views, sampled every sim second: the traffic agents the
//      camera sees (inside its frustum, within 120 m, a clear ray to the body's middle; the median per view against the
//      range of the light), and over the whole run the game's own counts: bodies inside each other, bodies off their
//      lane, agents on a piece their mode may not use, and where the rows ask: motor vehicles on a car-free piece and
//      the slow kind's top speed (row7.car_free), turns at the crossing (row9.no_turns), the signal (row9.signal: fronts
//      past a stop line on red, stops, creeps and jumps, a horn at the green, the countdown each second), the flow and
//      the mix at the stand lines (row9.flow, mix, buses);
//   3. the cost of the traffic's tick (the `ai` line of the per-system budget, 1.0 ms).
// Views in rows.row9.whole_cycle are judged over a whole signal cycle after the run (P2-307).
// Shots <view>_life_<light> at the middle of each view's 30 s. params: {zone (required), auto, seed, settle (60 s), full
// (false: no parked part, no flow and mix checks: the dusk and night runs)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const Z = window.__zoneViews ? window.__zoneViews(P.zone) : { ok: false, reason: 'the driver has no __zoneViews (harness/bin/godotdriver.mjs)' };
if (!Z.ok) return S.failed(`zone_life.js: ${Z.reason}`);
const R = Z.zone.rows || {};
const L = Z.zone.life || {};
if (!L.traffic_zone || !Array.isArray(L.home)) return S.failed(`zone_life.js: zone ${Z.id} has no life.traffic_zone and life.home in harness/data/zone_views.json`);
const TZ = L.traffic_zone;
const R9 = R.row9 || {};
const byName = new Map(Z.zone.views.map((v) => [v[0], v]));
const VIEWS = (R9.views || []).map((n) => byName.get(n));
// row 9: traffic in view by light, and the views counted with their own range (a stop line view: whole signal cycles
// with the red queue, decisions.md 2026-11-20)
const IN_VIEW = R9.in_view || {};
const IN_VIEW_BY_VIEW = R9.in_view_by_view || {};
const inView = (name, light) => (IN_VIEW_BY_VIEW[name] || {})[light] || IN_VIEW[light];
// P2-307 (decisions.md 2026-11-26): a view whose 30 s window measures the signal phase it lands in, not the street, has
// its median taken over one whole signal cycle (cycleS of traffic('signals')), sampled each second, at every light, in
// its own window after the 2 minute run (the run's flow and mix stay 2 minutes); its 30 s numbers are still printed.
const WHOLE_CYCLE = R9.whole_cycle || [];
const MIX = R9.mix || null;
const FLOW = R9.flow || null;
const SIG = R9.signal || null;
const CAR_FREE = (R.row7 || {}).car_free || null;
const HOME = L.home;
const full = P.full !== false;
const problems = [];
const within = (v, [lo, hi]) => v >= lo && v <= hi;
const need = (ok, text) => { if (!ok) problems.push(text); };

await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
await D.teleport(HOME);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: 'tiles attached at the golden street' });
let st = await D.traffic('stats');
if (P.auto) {
  // with traffic=on the zone starts by itself once the player is near
  for (let k = 0; k < 40 && !st.zone; k++) { await S.waitSim(0.5); st = await D.traffic('stats'); }
  if (!st.zone) return S.failed(`with traffic=on the zone ${TZ} did not start by itself within 20 s of the player standing near it`);
} else st = await D.traffic('start', { zone: TZ, seed: P.seed || 7 });
if (!st.zone || st.zone.id !== TZ) return S.failed(`the zone ${TZ} did not start (${JSON.stringify(st.zone)})`);
const out = { light, hour, zone: { filled: st.audit.filled, light: st.zone.light } };
S.log('zone', out.zone);
need(st.zone.light === light, `the zone reads the light as ${st.zone.light}, the clock says ${light}`);
// (the fill's fast vehicles run ahead of its slow ones at first: a minute brings the street to its steady mix)
await S.waitSim(P.settle ?? 60);

// ---------------------------------------------------------------- 1. parked
if (full) {
  const life = await D.traffic('life', { zone: TZ });
  if (!life.ok) return S.failed(`life metric: ${life.reason}`);
  const per100 = (n) => Math.round((n / (life.corridorM / 100)) * 10) / 10;
  const ring = (id) => life.rings[id] || { byKind: {} };
  const kindsIn = (id, kinds) => kinds.reduce((s, k) => s + (ring(id).byKind[k] || 0), 0);
  const r4 = R.row4 || null;
  const r5 = R.row5 || null;
  const r6 = (R.row6 || {}).stand || null;
  const r7 = (R.row7 || {}).mouth || null;
  const r7in = (R.row7 || {}).inside || null;
  const market = life.rings[(r4 || r5 || {}).ring] || { twoWheelers: 0, cars: 0 };
  const stand = r6 ? kindsIn(r6.ring, r6.kinds) : 0;
  const mouth = r7 ? kindsIn(r7.ring, r7.kinds) : 0;
  const official = r5 && r5.official ? kindsIn(r5.official.ring, r5.official.kinds) : 0;
  const inside = r7in ? ring(r7in.ring).byKind : {};
  const insideMotor = r7in ? Object.entries(inside).filter(([k]) => !r7in.allow.includes(k)).reduce((s, [, n]) => s + n, 0) : 0;
  out.parked = {
    twoWheelers: market.twoWheelers, twoWheelersPer100: per100(market.twoWheelers), rows: life.rows,
    cars: market.cars, carsPer100: per100(market.cars), standAutos: stand, mouthRickshaws: mouth, mouthByKind: r7 ? ring(r7.ring).byKind : {},
    official, inLane: life.inLane.length, chowkInside: inside, corridor: (life.rings.corridor || { byKind: {} }).byKind,
  };
  S.log('parked', out.parked);
  if (r4) {
    need(within(out.parked.twoWheelersPer100, r4.two_wheelers_per100), `parked two-wheelers on the market side ${out.parked.twoWheelersPer100} per 100 m (${market.twoWheelers}), want ${r4.two_wheelers_per100.join(' to ')}`);
    need(life.rows.length > 0 && life.rows.every((n) => within(n, r4.row)), `two-wheeler rows of ${life.rows.join(', ')}, want each ${r4.row.join(' to ')}`);
  }
  if (r5) need(within(out.parked.carsPer100, r5.cars_per100), `parked cars in the market-side strip ${out.parked.carsPer100} per 100 m (${market.cars}), want ${r5.cars_per100.join(' to ')}`);
  if (r6) need(within(stand, r6.range), `${stand} autos at the stand, want ${r6.range.join(' to ')}`);
  if (r7) need(within(mouth, r7.range), `${mouth} cycle rickshaws and e-rickshaws at the Chowk mouth, want ${r7.range.join(' to ')}`);
  if (r5 && r5.official) need(within(official, r5.official.range), `${official} official vehicles at the crossing, want ${r5.official.range.join(' or ')}`);
  need(life.inLane.length === 0, `${life.inLane.length} parked vehicles stand in a moving lane (${JSON.stringify(life.inLane.slice(0, 3))})`);
  if (r7in) need(insideMotor === 0, `parked motor vehicles inside the Chowk: ${JSON.stringify(inside)}`);
}

// ---------------------------------------------------------------- 2. the 2 minute run
const before = (await D.traffic('stats', { reset: true })).audit;
const sig0 = (await D.traffic('signals')).audit;
const medianOf = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const y0 = D.state().player.pos[1];
out.views = {};
let countdownBad = 0;
let countdownSeen = 0;
const shownBy = {};
for (const [name, x, z, heading, h] of VIEWS) {
  const rad = (heading * Math.PI) / 180;
  // the camera stands on the street's own ground there (the gali the player waits in lies a metre higher)
  const g = await D.stream('probe', { x, z });
  const y = g && g.hit ? g.colliderY : y0;
  await D.setCamera({ pos: [x, y + h, z], target: [x + Math.sin(rad) * 40, y + h + 0.5, z - Math.cos(rad) * 40] });
  const seen = [];
  const rolling = [];
  // (the step check starts again in each view: the camera move takes a moment of sim time)
  for (const key of Object.keys(shownBy)) delete shownBy[key];
  for (let k = 1; k <= 30; k++) {
    await S.waitSim(1);
    const v = await D.traffic('view', { reach: 120 });
    seen.push(v.inView);
    rolling.push(v.rolling);
    // the countdown of every head against its group's phase, and that it steps down a second at a time
    const sg = await D.traffic('signals');
    for (const s of sg.signals) {
      for (const [hid, head] of Object.entries(s.heads || {})) {
        const grp = s.groups.main;
        countdownSeen++;
        // the whole seconds left to the group's change, at least 1, nothing on amber; and what the signal says it shows
        const want = grp.aspect === 'amber' ? 0 : Math.min(99, Math.max(1, Math.ceil(grp.left)));
        if (head.aspect !== grp.aspect || head.shows !== want || head.shows !== grp.shows) { countdownBad++; if (countdownBad <= 4) S.log('countdown', { view: name, k, head, aspect: grp.aspect, left: grp.left, shows: grp.shows }); }
        const key = `${s.id}.${hid}`;
        // it steps down by the sim seconds that passed since the last look (within the one second a whole number hides)
        const last = shownBy[key];
        if (last && last.aspect === head.aspect && head.aspect !== 'amber' && Math.abs(last.shows - head.shows - (sg.t - last.t)) >= 1) { countdownBad++; if (countdownBad <= 4) S.log('countdown step', { view: name, k, last, head, t: sg.t }); }
        shownBy[key] = { ...head, t: sg.t };
      }
    }
    if (k === 15) await S.shot(`${name}_life_${light}`);
  }
  out.views[name] = { median: medianOf(seen), min: Math.min(...seen), max: Math.max(...seen), rollingMedian: medianOf(rolling) };
  if (WHOLE_CYCLE.includes(name)) continue;
  need(within(out.views[name].median, inView(name, light)), `${name}: median ${out.views[name].median} traffic vehicles in view over 30 s (${Math.min(...seen)} to ${Math.max(...seen)}), want ${inView(name, light).join(' to ')} by ${light}`);
}
const end = await D.traffic('stats');
// the views counted over a whole signal cycle (after the 2 minute run: its counters are read above)
const cycleS = Math.round(Math.max(...(await D.traffic('signals')).signals.map((s) => s.cycleS || 0))) || 72;
for (const [name, x, z, heading, h] of VIEWS.filter((v) => WHOLE_CYCLE.includes(v[0]))) {
  const rad = (heading * Math.PI) / 180;
  const g = await D.stream('probe', { x, z });
  const y = g && g.hit ? g.colliderY : y0;
  await D.setCamera({ pos: [x, y + h, z], target: [x + Math.sin(rad) * 40, y + h + 0.5, z - Math.cos(rad) * 40] });
  const seen = [];
  const rolling = [];
  for (let k = 1; k <= cycleS; k++) {
    await S.waitSim(1);
    const v = await D.traffic('view', { reach: 120 });
    seen.push(v.inView);
    rolling.push(v.rolling);
  }
  const w30 = out.views[name];
  out.views[name] = { median: medianOf(seen), min: Math.min(...seen), max: Math.max(...seen), rollingMedian: medianOf(rolling), cycleS, window30: w30 };
  need(within(out.views[name].median, inView(name, light)), `${name}: median ${out.views[name].median} traffic vehicles in view over a whole ${cycleS} s signal cycle (${Math.min(...seen)} to ${Math.max(...seen)}), want ${inView(name, light).join(' to ')} by ${light}`);
}
await D.setCamera(null);
const au = end.audit;
const sig = end.signals.audit;
const d = (k) => (au[k] || 0) - (before[k] || 0);
const closed = au.closedToCars || {};
const motorInChowk = Object.entries(closed).filter(([k]) => !(CAR_FREE ? CAR_FREE.allow : []).includes(k)).reduce((s, [, n]) => s + n, 0);
const turns = Object.entries(au.turns || {}).filter(([k]) => !(R9.no_turns && R9.no_turns.except && k.endsWith(` ${R9.no_turns.except}`)));
out.run = {
  alive: end.count, overlapTicks: au.overlapTicks || 0, overlapTicksWindow: d('overlapTicks'), overlapMaxM: au.overlapMax, slides: d('slides'), slideMaxM: au.slideMaxM ?? 0, offLane: d('offLane'), badAccess: d('bad'), laneChanges: d('laneChanges'),
  closedToCars: closed, turnsAtCrossing: au.turns, cycleRickKmh: Math.round((au.maxSpeed[CAR_FREE ? CAR_FREE.slow : 'cycle_rick'] || 0) * 36) / 10, stuck: au.stuck, popIn: au.popIn, popOut: au.popOut,
  despawned: au.despawned, horns: au.horns, bodiesMade: au.bodies,
  signal: { stopped: sig.stopped - sig0.stopped, crept: sig.crept - sig0.crept, jumped: sig.jumped - sig0.jumped, early: sig.early - sig0.early, ranRed: sig.ranRed, changes: sig.changes - sig0.changes, byKind: sig.byKind },
  countdown: { samples: countdownSeen, wrong: countdownBad },
};
need(out.run.overlapTicks === 0, `bodies inside each other on ${out.run.overlapTicks} checks since the zone started (P2-769; ${out.run.overlapTicksWindow} in the 2 minute run; deepest ${au.overlapMax} m; ${JSON.stringify(au.overlapList)})`);
// P2-769: a body's rear axle moving sideways to the way it faces (traffic_audit.gd slides)
need(out.run.slides === 0, `${out.run.slides} bodies slid sideways (deepest ${au.slideMaxM} m between two checks: ${JSON.stringify(au.slideWorst || null)}; first ${JSON.stringify((au.slideList || []).slice(0, 4))})`);
S.log(`overlaps ${out.run.overlapTicks} since the zone started, ${out.run.overlapTicksWindow} in the run (deepest ${au.overlapMax} m${au.overlapMax > 0 ? ': ' + JSON.stringify(au.overlapList) : ''}), sideways slides ${out.run.slides} (deepest ${au.slideMaxM ?? 0} m)`);
need(out.run.offLane === 0, `${out.run.offLane} checks found a body off its lane (${JSON.stringify(au.offList)})`);
need(out.run.badAccess === 0, `${out.run.badAccess} agent ticks on a piece the mode may not use (${JSON.stringify(au.badList)})`);
need(motorInChowk === 0, `motor vehicles entered car-free pieces: ${JSON.stringify(closed)}`);
if (CAR_FREE && CAR_FREE.need) need((closed[CAR_FREE.need] || 0) > 0, `no ${CAR_FREE.need === 'cycle_rick' ? 'cycle rickshaw' : CAR_FREE.need} rode the Chowk`);
if (R9.no_turns) need(turns.length === 0, `turns at the crossing by other than ${R9.no_turns.except === 'cycle_rick' ? 'cycle rickshaws' : R9.no_turns.except}: ${JSON.stringify(turns)}`);
if (CAR_FREE && CAR_FREE.kmh) need(out.run.cycleRickKmh > 0 && out.run.cycleRickKmh <= CAR_FREE.kmh, `the fastest cycle rickshaw did ${out.run.cycleRickKmh} km/h, want ${CAR_FREE.kmh} or less`);
need(sig.ranRed === 0, `${sig.ranRed} fronts past a stop line on red (not a creep, a jump or an early start)`);
// the owner's rule of 20 Nov: every car and bus stops; of the two-wheelers and autos 5 to 15 percent creep or jump
// (since the zone started: a 2 minute run sees one or two reds, so the share is printed and held to a wide band)
const broke = (k) => { const b = sig.byKind[k] || {}; return (b.crept || 0) + (b.jumped || 0) + (b.early || 0); };
const faced = (k) => broke(k) + ((sig.byKind[k] || {}).stopped || 0);
const small = ['two_wheeler', 'auto', 'erick'];
const smallFaced = small.reduce((n, k) => n + faced(k), 0);
out.run.signal.smallSharePct = smallFaced ? Math.round((small.reduce((n, k) => n + broke(k), 0) / smallFaced) * 1000) / 10 : 0;
if (SIG) {
  need(broke('car') + broke('bus') === 0, `cars or buses crept, jumped or set off early at a red (${JSON.stringify(sig.byKind)})`);
  need(smallFaced < 20 || out.run.signal.smallSharePct <= 25, `${out.run.signal.smallSharePct} percent of two-wheelers and autos crept or jumped at a red (${smallFaced} met one), want 5 to 15`);
  need(out.run.signal.changes >= SIG.min_changes, `the signal changed ${out.run.signal.changes} times in 2 minutes`);
  need(out.run.signal.stopped >= SIG.min_stopped[light], `only ${out.run.signal.stopped} vehicles stopped at the red`);
  need(countdownSeen > 0 && countdownBad === 0, `the countdown was out of step with the phase on ${countdownBad} of ${countdownSeen} samples`);
}
need(au.stuck === 0, `${au.stuck} agents stood so long they were taken out (P2-788: ${JSON.stringify(au.stuckList || [])})`);
if (full) {
  if (SIG) {
    // (a few: with 5 to 15 percent and some 30 of them at the front of a red in this run, none at all is not expected)
    need(small.reduce((n, k) => n + broke(k), 0) >= 1 || smallFaced < 20, `no two-wheeler or auto crept, jumped or set off early at a red since the zone started (${JSON.stringify(sig.byKind)})`);
    need(((au.horns || {}).green || 0) >= 1, 'no horn at a green in 2 minutes');
  }
  // the flow and the mix at the stand line of each carriageway
  const all = {};
  let total = 0;
  out.flow = {};
  for (const c of end.zone.counters) {
    out.flow[c.id] = c.n;
    if (FLOW) need(within(c.n, FLOW), `${c.id}: ${c.n} vehicles passed the stand line in 2 minutes, want ${FLOW.join(' to ')}`);
    for (const [k, n] of Object.entries(c.kinds)) { all[k] = (all[k] || 0) + n; total += n; }
  }
  out.mix = {};
  for (const [k, n] of Object.entries(all)) out.mix[k] = Math.round((n / total) * 1000) / 10;
  // the mix is a hard check again since P2-292 spread the sources' decks (any 2 minutes deal the mix's shares)
  for (const [k, range] of Object.entries(MIX || {})) need(within(out.mix[k] || 0, range), `${k} are ${out.mix[k] || 0} percent of the main road's traffic at the stand lines in 2 minutes, want ${range.join(' to ')}`);
  out.busesIn2Min = all.bus || 0;
  if (R9.buses) need(within(out.busesIn2Min, R9.buses), `${out.busesIn2Min} buses passed the stand lines in 2 minutes, want about one a minute (${R9.buses.join(' to ')})`);
}
// ---------------------------------------------------------------- 3. cost
out.cost = end.cost;
need(end.cost.tickMs <= 1.0, `the traffic tick costs ${end.cost.tickMs} ms a tick on average (${end.count} agents), over the 1.0 ms ai line`);
S.log('run', out.run);
S.log('views', out.views);
if (full) S.log('flow and mix', { flow: out.flow, mix: out.mix, buses: out.busesIn2Min });
S.log('cost', out.cost);
S.log('sources', end.zone.sources.map((s) => `${s.id} ${s.spawned} (${Object.entries(s.kinds).map(([k, n]) => `${k} ${n}`).join(', ')}) blocked ${s.blocked}`).join('; '));
S.log('counters', end.zone.counters);
if (problems.length) return S.failed(problems.slice(0, 10).join('; '));
return S.ok(out);
