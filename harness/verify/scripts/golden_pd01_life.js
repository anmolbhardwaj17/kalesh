// P2-161: the life of the golden street, the Red Fort crossing (block PD-01): parked vehicles by the blueprint's
// parking pattern and moving traffic on the lane model with its signal. The numbers are GOLDEN_STREET.md section 6
// rows 4 to 7 and 9 (the only copy of the ranges is there; this script holds them to check against).
// The player's vehicle waits in a gali behind the market, out of every lane the zone drives and out of the four
// views. The zone `pd01` (game/data/traffic/zones.json) starts by itself when the game runs with traffic=on
// (params.auto: the script fails if it did not), else the script starts it with a seed. After `settle` s of sim (a
// minute: the street's steady state):
//   1. parked (traffic('life'), counted from what the plot pass draws): two-wheelers per 100 m on the market side
//      and the rows they stand in, cars per 100 m in the market-side strip, the autos of the stand, the cycle
//      rickshaws and e-rickshaws at the Chowk mouth, the official vehicle, none in a moving lane, none but cycle
//      rickshaws and two-wheelers inside the Chowk;
//   2. a 2 minute run (120 s of sim), 30 s in each of the four views named in row 9, sampled every sim second: the
//      traffic agents the camera sees (inside its frustum, within 120 m, a clear ray to the body's middle; the median
//      per view against the range of the light), and over the whole run the game's own counts: bodies inside each
//      other, bodies off their lane, agents on a piece their mode may not use, anything but a cycle rickshaw entering
//      a car-free piece, a turn at the crossing, the fastest cycle rickshaw, fronts past a stop line on red, the
//      vehicles that stopped at a red, crept, jumped or set off early, horns at the green, the countdown of the signal
//      heads against the phase each second, and by day the flow and the mix at the stand line of each carriageway;
//   3. the cost of the traffic's tick (the `ai` line of the per-system budget, 1.0 ms).
// P2-307: pd01_market_fp_n is judged over a whole signal cycle after the run (WHOLE_CYCLE below).
// Shots <view>_life_<light> at the middle of each view's 30 s. params: {auto, seed, settle (60 s), full (false: no parked
// part, no flow and mix checks: the dusk and night runs)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = [
  // [name, x, z, heading, camera height m] (GOLDEN_STREET.md section 7)
  ['pd01_south_drive', 1350.6, -4402.8, 183, 1.4],
  ['pd01_market_fp_n', 1306.5, -4187.8, 10, 1.7],
  ['pd01_stand', 1323.5, -4168.8, 22, 1.7],
  ['pd01_crossing_chowk', 1333.6, -4303.8, 274, 1.7],
];
// section 6 row 9: traffic in view by light; rows 4 to 7: parked
const IN_VIEW = { day: [8, 20], dusk: [10, 24], night: [2, 8] };
// pd01_south_drive looks at the stop line: counted over whole signal cycles with the red queue (decisions.md 2026-11-20)
const IN_VIEW_BY_VIEW = { pd01_south_drive: { day: [8, 26], dusk: [10, 30] } };
const inView = (name, light) => (IN_VIEW_BY_VIEW[name] || {})[light] || IN_VIEW[light];
// P2-307 (decisions.md 2026-11-26): pd01_market_fp_n looks along the market footpath at the main road, whose red empties
// its view; a 30 s window measured the phase it landed in, not the street. Its median is taken over one whole signal
// cycle (cycleS of traffic('signals'), 72 s), sampled each second, at every light, in its own window after the 2 minute
// run (the run's flow and mix stay 2 minutes); its 30 s numbers are still printed. Ranges stay those of row 9.
const WHOLE_CYCLE = ['pd01_market_fp_n'];
const PARKED = { twoWheelersPer100: [18, 30], row: [4, 10], carsPer100: [4, 10], standAutos: [6, 8], mouthRickshaws: [4, 10], official: [1, 2] };
const MIX = { auto: [25, 35], two_wheeler: [30, 40], car: [15, 25], erick: [5, 15] };
// P2-444 (owner 2026-11-26, the dense Chowk and crossing): 40 to 70 a carriageway in 2 minutes, was 30 to 60
const FLOW = [40, 70];
// a gali behind the market (game km 0.640, 4.6285): no zone agent drives it and no view sees it
const HOME = [1261.6, 0, -4161.3];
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
  if (!st.zone) return S.failed('with traffic=on the zone pd01 did not start by itself within 20 s of the player standing near it');
} else st = await D.traffic('start', { zone: 'pd01', seed: P.seed || 7 });
if (!st.zone || st.zone.id !== 'pd01') return S.failed(`the zone pd01 did not start (${JSON.stringify(st.zone)})`);
const out = { light, hour, zone: { filled: st.audit.filled, light: st.zone.light } };
S.log('zone', out.zone);
need(st.zone.light === light, `the zone reads the light as ${st.zone.light}, the clock says ${light}`);
// (the fill's fast vehicles run ahead of its slow ones at first: a minute brings the street to its steady mix)
await S.waitSim(P.settle ?? 60);

// ---------------------------------------------------------------- 1. parked
if (full) {
  const life = await D.traffic('life', { zone: 'pd01' });
  if (!life.ok) return S.failed(`life metric: ${life.reason}`);
  const per100 = (n) => Math.round((n / (life.corridorM / 100)) * 10) / 10;
  const market = life.rings.market;
  const stand = life.rings.stand.byKind.auto || 0;
  const mouth = (life.rings.chowk_mouth.byKind.cycle_rick || 0) + (life.rings.chowk_mouth.byKind.erick || 0);
  const official = life.rings.official.byKind.police_van || 0;
  const inside = life.rings.chowk_inside.byKind;
  const insideMotor = Object.entries(inside).filter(([k]) => !['cycle_rick', 'scooter', 'moto'].includes(k)).reduce((s, [, n]) => s + n, 0);
  out.parked = {
    twoWheelers: market.twoWheelers, twoWheelersPer100: per100(market.twoWheelers), rows: life.rows,
    cars: market.cars, carsPer100: per100(market.cars), standAutos: stand, mouthRickshaws: mouth, mouthByKind: life.rings.chowk_mouth.byKind,
    official, inLane: life.inLane.length, chowkInside: inside, corridor: life.rings.corridor.byKind,
  };
  S.log('parked', out.parked);
  need(within(out.parked.twoWheelersPer100, PARKED.twoWheelersPer100), `parked two-wheelers on the market side ${out.parked.twoWheelersPer100} per 100 m (${market.twoWheelers}), want ${PARKED.twoWheelersPer100.join(' to ')}`);
  need(life.rows.length > 0 && life.rows.every((n) => within(n, PARKED.row)), `two-wheeler rows of ${life.rows.join(', ')}, want each ${PARKED.row.join(' to ')}`);
  need(within(out.parked.carsPer100, PARKED.carsPer100), `parked cars in the market-side strip ${out.parked.carsPer100} per 100 m (${market.cars}), want ${PARKED.carsPer100.join(' to ')}`);
  need(within(stand, PARKED.standAutos), `${stand} autos at the stand, want ${PARKED.standAutos.join(' to ')}`);
  need(within(mouth, PARKED.mouthRickshaws), `${mouth} cycle rickshaws and e-rickshaws at the Chowk mouth, want ${PARKED.mouthRickshaws.join(' to ')}`);
  need(within(official, PARKED.official), `${official} official vehicles at the crossing, want ${PARKED.official.join(' or ')}`);
  need(life.inLane.length === 0, `${life.inLane.length} parked vehicles stand in a moving lane (${JSON.stringify(life.inLane.slice(0, 3))})`);
  need(insideMotor === 0, `parked motor vehicles inside the Chowk: ${JSON.stringify(inside)}`);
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
const motorInChowk = Object.entries(closed).filter(([k]) => !['cycle_rick', 'cycle'].includes(k)).reduce((s, [, n]) => s + n, 0);
const turns = Object.entries(au.turns || {}).filter(([k]) => !k.endsWith(' cycle_rick'));
out.run = {
  alive: end.count, overlapTicks: d('overlapTicks'), overlapMaxM: au.overlapMax, offLane: d('offLane'), badAccess: d('bad'), laneChanges: d('laneChanges'),
  closedToCars: closed, turnsAtCrossing: au.turns, cycleRickKmh: Math.round((au.maxSpeed.cycle_rick || 0) * 36) / 10, stuck: au.stuck, popIn: au.popIn, popOut: au.popOut,
  despawned: au.despawned, horns: au.horns, bodiesMade: au.bodies,
  signal: { stopped: sig.stopped - sig0.stopped, crept: sig.crept - sig0.crept, jumped: sig.jumped - sig0.jumped, early: sig.early - sig0.early, ranRed: sig.ranRed, changes: sig.changes - sig0.changes, byKind: sig.byKind },
  countdown: { samples: countdownSeen, wrong: countdownBad },
};
need(out.run.overlapTicks === 0, `bodies inside each other on ${out.run.overlapTicks} checks (deepest ${au.overlapMax} m; ${JSON.stringify(au.overlapList)})`);
need(out.run.offLane === 0, `${out.run.offLane} checks found a body off its lane (${JSON.stringify(au.offList)})`);
need(out.run.badAccess === 0, `${out.run.badAccess} agent ticks on a piece the mode may not use (${JSON.stringify(au.badList)})`);
need(motorInChowk === 0, `motor vehicles entered car-free pieces: ${JSON.stringify(closed)}`);
need((closed.cycle_rick || 0) > 0, 'no cycle rickshaw rode the Chowk');
need(turns.length === 0, `turns at the crossing by other than cycle rickshaws: ${JSON.stringify(turns)}`);
need(out.run.cycleRickKmh > 0 && out.run.cycleRickKmh <= 10, `the fastest cycle rickshaw did ${out.run.cycleRickKmh} km/h, want 10 or less`);
need(sig.ranRed === 0, `${sig.ranRed} fronts past a stop line on red (not a creep, a jump or an early start)`);
// the owner's rule of 20 Nov: every car and bus stops; of the two-wheelers and autos 5 to 15 percent creep or jump
// (since the zone started: a 2 minute run sees one or two reds, so the share is printed and held to a wide band)
const broke = (k) => { const b = sig.byKind[k] || {}; return (b.crept || 0) + (b.jumped || 0) + (b.early || 0); };
const faced = (k) => broke(k) + ((sig.byKind[k] || {}).stopped || 0);
need(broke('car') + broke('bus') === 0, `cars or buses crept, jumped or set off early at a red (${JSON.stringify(sig.byKind)})`);
const small = ['two_wheeler', 'auto', 'erick'];
const smallFaced = small.reduce((n, k) => n + faced(k), 0);
out.run.signal.smallSharePct = smallFaced ? Math.round((small.reduce((n, k) => n + broke(k), 0) / smallFaced) * 1000) / 10 : 0;
need(smallFaced < 20 || out.run.signal.smallSharePct <= 25, `${out.run.signal.smallSharePct} percent of two-wheelers and autos crept or jumped at a red (${smallFaced} met one), want 5 to 15`);
need(out.run.signal.changes >= 4, `the signal changed ${out.run.signal.changes} times in 2 minutes`);
need(out.run.signal.stopped >= (light === 'night' ? 1 : 5), `only ${out.run.signal.stopped} vehicles stopped at the red`);
need(countdownSeen > 0 && countdownBad === 0, `the countdown was out of step with the phase on ${countdownBad} of ${countdownSeen} samples`);
need(au.stuck === 0, `${au.stuck} agents stood so long they were taken out`);
if (full) {
  // (a few: with 5 to 15 percent and some 30 of them at the front of a red in this run, none at all is not expected)
  need(small.reduce((n, k) => n + broke(k), 0) >= 1 || smallFaced < 20, `no two-wheeler or auto crept, jumped or set off early at a red since the zone started (${JSON.stringify(sig.byKind)})`);
  need(((au.horns || {}).green || 0) >= 1, 'no horn at a green in 2 minutes');
  // the flow and the mix at the stand line of each carriageway
  const all = {};
  let total = 0;
  out.flow = {};
  for (const c of end.zone.counters) {
    out.flow[c.id] = c.n;
    need(within(c.n, FLOW), `${c.id}: ${c.n} vehicles passed the stand line in 2 minutes, want ${FLOW.join(' to ')}`);
    for (const [k, n] of Object.entries(c.kinds)) { all[k] = (all[k] || 0) + n; total += n; }
  }
  out.mix = {};
  for (const [k, n] of Object.entries(all)) out.mix[k] = Math.round((n / total) * 1000) / 10;
  // the mix is a hard check again since P2-292 spread the sources' decks (any 2 minutes deal the mix's shares)
  for (const [k, range] of Object.entries(MIX)) need(within(out.mix[k] || 0, range), `${k} are ${out.mix[k] || 0} percent of the main road's traffic at the stand lines in 2 minutes, want ${range.join(' to ')}`);
  out.busesIn2Min = all.bus || 0;
  need(within(out.busesIn2Min, [1, 3]), `${out.busesIn2Min} buses passed the stand lines in 2 minutes, want about one a minute (1 to 3)`);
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
