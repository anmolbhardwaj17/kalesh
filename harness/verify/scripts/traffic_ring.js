// P2-958 (W8 of the 2026-12-03 world plan): the live traffic ring round the player (game/ai/traffic_live.gd, data
// game/data/traffic/ring.json), switched on by the game arg --traffic-ring=on (query traffic-ring=on). The player
// starts at a spawn pin (params.pin: cp_inner_circle, the CP arc; ito_flyover_south, the Ring Road; kashmere_gate_isbt, by a
// main road of the frame) and
// plays with real inputs only: the handbrake on, it stands and watches. Nothing is started by hook:
// the game starts the ring itself. Every 2 s of sim: the traffic vehicles the camera sees (traffic('view'), frustum,
// reach 120 m, clear ray) and the ones of them moving. Pass: the median of moving vehicles in view 5 to 20 over the
// watch; agents were put down and taken out, none of them in sight (audit popIn 0, popOut 0); no agent stood on a
// junction path for 60 s (live.junctionMaxS); no agent on a piece its mode may not use; no body inside one going its
// way by over 0.3 m (opposite ways brushing at a junction mouth is reported). Printed: the ring's target and alive
// count, put down by road class and on frame pieces, the traffic tick ms and the frame (perf) with the machine load. Shots <shot>_a mid watch and <shot>_b at the end.
// (P2-1013) The live ring moves over past a body that stands (the player's parked car counts as one nobody drives) and
// gives way where two junction paths meet at a shallow angle; printed: laneChanges, jxSameWay (same-way overlaps on
// unsignalled junction paths, checks; must be 0) and jxSameWayMax.
// (P2-1015) A ring body keeps left only in a narrow lane with no lane of its way beside it (a gali): on the 3.5 m lanes
// of a main road it kept left too, and a body moving over jumped 1 to 1.2 m sideways into a bus beside it. Printed:
// slides and slideMaxM (bodies moved sideways to their heading between two checks).
// (P2-1085) Under every rule the separation guard keeps any two bodies apart: overlapTicks must be 0; printed: guard
// {holds, maxS, at} (steps taken back, the longest hold and who held whom).
// (P2-1094) params jxStandS (s, 60): a body standing that long on a junction path fails; lanesBy (a task id): the
// guard's holds are judged on junction paths only (audit.guard jxMaxS) and the lane holds printed, not judged here.
// (P2-1112) On the space ledger (ring.json space, false until the flip task P2-1132; query traffic-space=on): every 2 s the longest any body in view has stood (traffic('view')
// standMaxS); one in view standing standS (s, 20) or longer fails, and so does a dead lock of the wait graph (a loop
// standing in sight) or a stop that names no blocker. Query traffic-space=off forces the old ring (until P2-1113).
// params: {pin, shot, settle (s, 35), watch (s, 90), reach (m, 120), jxStandS, lanesBy, standS, jxOf (P2-1135: path id
// prefixes whose junction order per approach is printed), jxMinPerMin and jxMaxWaitS (P2-1155, from P2-1138: the
// clusters' grants a minute at least, the longest wait for a grant under; P2-1140 brings the wait bar)}
// (P2-1155) On the space ledger, when the longest stand in view reaches 15 s, its body's wait chain is read then
// (traffic('chain'): each link's request with ask and grant times, its room, and the rule refusing it: apart, exit
// queue, order, ...) and printed beside the stand; a stand failure names it.
// (P2-1137) On the space ledger also invariant A: audit.space.stall (bodies whose speed read over 0.3 m/s for 3 s while
// they advanced under 0.05 m) must be 0; the junction order's byInfo prints askedAt and grantedAt apart.
// (P2-1139) On the space ledger every 2 s also the longest junction request age of the bodies in view (traffic('view')
// reqAgeMaxS: now less the ask time of its open request; a creep resets the stand, never this), printed beside the
// stand; one over param reqAgeS (s, 30) fails (life_probe.gd req_age_fail, the same rule).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const pin = P.pin || 'cp_inner_circle';
const shot = P.shot || `traffic_ring_${pin}`;
const settle = P.settle ?? 35;
const watch = P.watch ?? 90;
const reach = P.reach ?? 120;
await S.until(() => D.state().world && D.state().world.ready, { sim: 20, label: 'the city ring is attached' });
if (D.state().world.spawn.pin !== pin) return S.failed(`started at ${D.state().world.spawn.pin}, not ${pin}`);
// the game starts the live ring by itself within a second (traffic.gd _auto)
let on = null;
for (let k = 0; k < 10 && !on; k++) { const i = await D.traffic('stats'); if (i.on && i.live) on = i; else await S.waitSim(1); }
if (!on) return S.failed('the live ring did not start within 10 s of sim (is the query traffic-ring=on?)');
// real inputs: the handbrake on for the whole watch (the parked vehicle neither rolls nor creeps into a junction)
await D.input('handbrake', true);
await S.waitSim(settle);
const s0 = await D.traffic('stats');
S.log('settled', { under: s0.live.under, frame: s0.live.frame, target: s0.live.target, alive: s0.live.alive, pieces: s0.live.pieces, byClass: s0.live.byClass, putDown: s0.audit.putDown, popIn: s0.audit.popIn, popOut: s0.audit.popOut });
const rolling = [];
const seen = [];
let standMax = { s: 0, at: '' };
let reqAgeMax = { s: 0, at: '', seen: false };
let standChain = null;
const standTrail = [];
// (P2-1155 attempt 3) where a chain ends: a queue when its last link moves (0.3 m/s or more), holds a granted
// reservation or is a body the ring does not own (the player's parked car); a lock when it loops or ends at a body
// standing with no grant. params standQueue (true) judges the longest stand's chain (frame: P2-1140 brings the bar)
const chainEnd = (ch) => {
  if (!ch || !ch.chain || !ch.chain.length) return { verdict: 'none' };
  const e = ch.chain[ch.chain.length - 1];
  const end = { endsAt: e.id, kind: e.kind, speed: e.speed, granted: !!e.held, links: ch.chain.length };
  if (ch.loop) return { ...end, verdict: 'lock (loop)' };
  if (e.next !== null && e.next !== undefined) return { ...end, verdict: 'depth reached' };
  if (e.held || (e.speed || 0) >= 0.3) return { ...end, verdict: 'queue (ends at a granted or moving body)' };
  if (e.kind === 'foreign') return { ...end, verdict: 'queue (ends at a body the ring does not own)' };
  return { ...end, verdict: 'lock (ends at a standing body with no grant)' };
};
const chainLine = (ch) => ch.chain.map((e) => `${e.id} ${e.kind} on ${e.piece}${e.rear && e.rear !== e.piece ? ` (rear ${e.rear})` : ''} v ${e.speed} ofs ${e.ofs}${e.req ? ` req ${e.req.why}/${e.req.by} asked ${e.req.askedAt} granted ${e.req.grantedAt}` : ''} room ${e.room ? `${e.room.why}/${e.room.by}` : '-'}${e.held && e.held.path ? ` held ${e.held.path}${e.held.follow ? ' follow' : ''}${e.held.clear ? ' clear' : ''}${e.held.lead ? ` lead ${e.held.lead}` : ''} at ${e.held.grantedAt}` : ''}${e.claim !== undefined ? ` claim +${e.claim}` : ''} [${e.rule || ''}]`).join(' -> ') + (ch.loop ? ' (loop)' : '');
const load0 = window.__hostLoad ? window.__hostLoad() : null;
for (let t = 0; t < watch; t += 2) {
  await S.waitSim(2);
  const v = await D.traffic('view', { reach });
  rolling.push(v.rolling);
  if (v.reqAgeMaxS !== null && v.reqAgeMaxS !== undefined) {
    reqAgeMax.seen = true;
    if (v.reqAgeMaxS > reqAgeMax.s) reqAgeMax = { s: v.reqAgeMaxS, at: `${v.reqAgeAt}, t ${t + 2}`, seen: true };
  }
  seen.push(v.inView);
  if ((v.standMaxS || 0) > standMax.s) {
    standMax = { s: v.standMaxS, at: `${v.standAt}, t ${t + 2}` };
    if (v.standMaxS >= 15 && v.standId !== null && v.standId !== undefined) {
      const ch = await D.traffic('chain', { id: v.standId });
      if (ch && ch.on) standChain = { s: v.standMaxS, t: t + 2, chain: ch.chain, loop: ch.loop };
    }
  }
  // the chain of the body standing longest now, every poll from 10 s on (its blockers change while it stands)
  if ((v.standMaxS || 0) >= 10 && v.standId !== null && v.standId !== undefined && standTrail.length < 40) {
    const ch = await D.traffic('chain', { id: v.standId });
    if (ch && ch.on) standTrail.push(`t ${t + 2} stand ${v.standMaxS}: ${chainLine(ch)}`);
  }
  if (t === Math.round(watch / 2 / 2) * 2) await S.shot(`${shot}_a`);
}
const perf = await D.perf(2000);
const load1 = window.__hostLoad ? window.__hostLoad() : null;
await S.shot(`${shot}_b`);
await D.input('handbrake', false);
const info = await D.traffic('stats');
const au = info.audit;
const live = info.live;
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const row = {
  pin, movingInView: { median: med(rolling), min: Math.min(...rolling), max: Math.max(...rolling) }, inView: { median: med(seen), max: Math.max(...seen) }, standInView: standMax,
  reqAgeInView: reqAgeMax.seen ? { s: reqAgeMax.s, at: reqAgeMax.at } : null,
  target: live.target, alive: live.alive, pieces: live.pieces, byClass: live.byClass, putDown: au.putDown, despawned: au.despawned,
  popIn: au.popIn, popOut: au.popOut, heldAtEnd: live.held, junctionMaxS: live.junctionMaxS, junctionAt: live.junctionAt, junctionWhy: live.junctionWhy, under: live.under, frame: live.frame,
  bad: au.bad, overlapMax: au.overlapMax, overlapTicks: au.overlapTicks, overlapList: (au.overlapList || []).slice(0, 4), kinds: au.kinds,
  // (P2-1111) the ring on the space ledger (query traffic-space=on): the wait graph's counts and the table's build cost
  space: info.space ? { loops: au.space?.loops, deadLocks: au.space?.deadLocks, takenOut: au.space?.takenOut, noBlocker: au.space?.noBlocker, noBlockerList: (au.space?.noBlockerList || []).slice(0, 4), stall: au.space?.stall, stallList: (au.space?.stallList || []).slice(0, 4), now: au.space?.now, build: au.space?.build, laneChanges: au.space?.shift?.grants, lat: au.space?.lat } : null,
  guard: au.guard || { holds: 0, maxS: 0 }, jxSameWay: au.jxSameWay, jxSameWayMax: au.jxSameWayMax, jxList: au.jxList || [], laneChanges: au.laneChanges, slides: au.slides, slideMaxM: au.slideMaxM, stuckList: (au.stuckList || []).slice(0, 2),
  cost: { tickMs: info.cost.tickMs, tickMsMax: info.cost.tickMsMax, frameP50: perf?.frameMs?.p50, frameP95: perf?.frameMs?.p95, drawCalls: perf?.drawCalls, load: [load0?.avg1, load1?.avg1], cores: load1?.cores },
};
S.log('traffic ring', row);
const standEnd = standChain ? chainEnd(standChain) : { verdict: `no stand of 15 s (longest ${standMax.s} s)` };
if (standChain) S.log('stand chain', standChain);
S.log('longest stand chain end', standEnd);
// (P2-1155 attempt 3) stops with no blocker, always printed (must be 0)
S.log('stops with no blocker', info.space ? (au.space?.noBlocker || 0) : 'old ring (not counted)');
if (standTrail.length) S.log('stand trail', standTrail);
// (P2-1139) the longest junction request age in view beside the stand, always printed on the space ledger
const reqAgeS = P.reqAgeS ?? 30;
if (info.space) S.log('request age in view', { reqAgeMaxS: reqAgeMax.seen ? reqAgeMax.s : 'missing', at: reqAgeMax.at, reqAgeS, standMaxS: standMax.s, standAt: standMax.at });
// (P2-1135) the space ring's junction order per approach of the junctions named in params jxOf (path id prefixes):
// rank (road class x 10, class only), asks, grants, the longest granted wait and the oldest still waiting
// (P2-1155, from P2-1138) the clusters named in jxOf, summed over their approaches: grants and asks a minute and the
// longest wait for a grant (granted, or still waiting at the end), always printed; params jxMinPerMin and jxMaxWaitS
// (optional, P2-1140 brings the wait bar) judge them
let jxSum = null;
if (info.space && P.jxOf) {
  const jx = await D.traffic('junctions', { of: P.jxOf });
  const aps = jx.approaches || [];
  jxSum = { grantsPerMin: Math.round(aps.reduce((a, x) => a + (x.grantsPerMin || 0), 0) * 10) / 10, asksPerMin: Math.round(aps.reduce((a, x) => a + (x.asksPerMin || 0), 0) * 10) / 10,
    platoonPerMin: Math.round(aps.reduce((a, x) => a + (x.platoonPerMin || 0), 0) * 10) / 10,
    maxWaitS: Math.max(0, ...aps.map((x) => Math.max(x.maxWait || 0, x.longestNow || 0))) };
  S.log('junction cluster', jxSum);
  // (P2-1140) per approach: asks, grants and platoon grants (followers granted behind a moving leader) a minute, the
  // longest wait and what refuses the oldest request; then the paths named in params jxPair ({label, paths}) summed on
  // their own line (the merge pair f:jf4963.4/f:jf4963.0 into f:s1887.4 at the frame)
  S.log('junction approaches', aps.map((a) => `${a.approach} asks ${a.asksPerMin}/min grants ${a.grantsPerMin}/min platoon ${a.platoonPerMin}/min longest wait ${Math.max(a.maxWait || 0, a.longestNow || 0)} s oldest ${a.oldestWhy || '-'} by ${a.oldestBy || '-'}`));
  if (P.jxPair) {
    const pr = { label: P.jxPair.label, asks: 0, grants: 0, platoon: 0, asksPerMin: 0, grantsPerMin: 0, platoonPerMin: 0, maxWaitS: 0 };
    for (const a of aps) {
      for (const [pid, c] of Object.entries(a.byPath || {})) {
        if (!P.jxPair.paths.includes(pid) || typeof c !== 'object') continue;
        const span = a.span || 60;
        pr.asks += c.asks || 0; pr.grants += c.grants || 0; pr.platoon += c.platoon || 0;
        pr.asksPerMin += (c.asks || 0) * 60 / span; pr.grantsPerMin += (c.grants || 0) * 60 / span; pr.platoonPerMin += (c.platoon || 0) * 60 / span;
        pr.maxWaitS = Math.max(pr.maxWaitS, c.maxWait || 0, Object.keys(a.byPath).length === 1 ? (a.longestNow || 0) : 0);
      }
    }
    for (const k of ['asksPerMin', 'grantsPerMin', 'platoonPerMin', 'maxWaitS']) pr[k] = Math.round(pr[k] * 10) / 10;
    S.log('junction pair', pr);
  }
  if (P.mainStand !== undefined || P.mainGrants !== undefined) S.log('beside main', { standS: standMax.s, mainStandS: P.mainStand, grantsPerMin: jxSum.grantsPerMin, mainGrantsPerMin: P.mainGrants, asksPerMin: jxSum.asksPerMin, maxWaitS: jxSum.maxWaitS, mainMaxWaitS: P.mainWait });
  S.log('junction order', { capS: jx.capS, now: jx.now, approaches: (jx.approaches || []).map((a) => ({ approach: a.approach, cluster: a.cluster, rank: a.rank, cls: a.cls, asks: a.asks, grants: a.grants, asksPerMin: a.asksPerMin, grantsPerMin: a.grantsPerMin, maxWaitS: a.maxWait, waiting: a.waiting, longestNowS: a.longestNow, oldestWhy: a.oldestWhy, oldestBy: a.oldestBy, byInfo: a.byInfo })) });
}
// (P2-1157) params jxAlso: path id prefixes of a junction beside the cluster (f:jf4853, where f:s1887 splits) whose
// approaches are printed the same way, each lane's asks and grants a minute and the longest wait; jxAlsoMaxWaitS
// (optional) judges its longest wait for a grant
let alsoMaxWait = null;
if (info.space && P.jxAlso) {
  const jx2 = await D.traffic('junctions', { of: P.jxAlso });
  const aps2 = jx2.approaches || [];
  alsoMaxWait = Math.max(0, ...aps2.map((x) => Math.max(x.maxWait || 0, x.longestNow || 0)));
  S.log('junction beside', { of: P.jxAlso, approaches: aps2.length, asksPerMin: Math.round(aps2.reduce((a, x) => a + (x.asksPerMin || 0), 0) * 10) / 10, grantsPerMin: Math.round(aps2.reduce((a, x) => a + (x.grantsPerMin || 0), 0) * 10) / 10, maxWaitS: alsoMaxWait });
  S.log('junction beside approaches', aps2.map((a) => `${a.approach} asks ${a.asksPerMin}/min grants ${a.grantsPerMin}/min longest wait ${Math.max(a.maxWait || 0, a.longestNow || 0)} s oldest ${a.oldestWhy || '-'} by ${a.oldestBy || '-'}`));
}
const problems = [];
if (!(row.movingInView.median >= 5 && row.movingInView.median <= 20)) problems.push(`median moving vehicles in view ${row.movingInView.median}, not 5 to 20 (samples ${rolling.join(' ')})`);
const gone = Object.values(au.despawned || {}).reduce((a, b) => a + b, 0);
if (!(au.putDown > live.target && gone > 0)) problems.push(`the ring did not turn over (put down ${au.putDown}, taken out ${gone}, target ${live.target})`);
if (au.popIn !== 0 || au.popOut !== 0) problems.push(`agents came or went in sight (popIn ${au.popIn}, popOut ${au.popOut})`);
if (!(live.junctionMaxS < (P.jxStandS ?? 60))) problems.push(`an agent stood ${live.junctionMaxS} s on junction path ${live.junctionAt}`);
if (au.bad !== 0) problems.push(`${au.bad} agent ticks on pieces their mode may not use`);
// a body inside another going its way (a rear end: the following logic) fails; two going opposite ways brushing on a
// junction path's mouth is the lane geometry's (reported, the lane model's follow-up)
const sameWay = (au.overlapList || []).filter((o) => o.m > 0.3 && o.head && (o.head[0][0] * o.head[1][0] + o.head[0][1] * o.head[1][1]) > -0.5);
if (sameWay.length) problems.push(`bodies going the same way inside each other by ${Math.max(...sameWay.map((o) => o.m))} m (${sameWay[0].a} and ${sameWay[0].b} on ${sameWay[0].piece})`);
// (P2-1013) no two bodies going the same way inside each other (over 0.1 m, boxes shrunk 0.1 m a side) where one of
// them is on a junction path with no signal (the live ring has none): counted by the traffic's audit every check
// (P2-1085) the separation guard (game/ai/traffic_guard.gd): no two bodies inside each other at all (boxes shrunk 0.1 m
// a side, every check), and none held still by the guard for 20 s or more (a dead lock)
if (au.overlapTicks !== 0) problems.push(`bodies inside each other on ${au.overlapTicks} checks, worst ${au.overlapMax} m`);
if (P.lanesBy) {
  S.log('holds by place', { junctionPaths: { maxS: row.guard.jxMaxS || 0, at: row.guard.jxAt || [] }, all: { maxS: row.guard.maxS, at: row.guard.at || [] }, lanes: `not judged here: ${P.lanesBy}` });
  if ((row.guard.jxMaxS || 0) >= 20) problems.push(`a body held by the separation guard on a junction path for ${row.guard.jxMaxS} s (${(row.guard.jxAt || []).join(' ')})`);
} else if (row.guard.maxS >= 20) problems.push(`a body held by the separation guard for ${row.guard.maxS} s (${(row.guard.at || []).join(' ')})`);
if (info.space) {
  if (standMax.s >= (P.standS ?? 20)) problems.push(`a body in view stood ${standMax.s} s (${standMax.at})${standChain ? `; its chain at ${standChain.s} s: ${chainLine(standChain)}` : ''}`);
  if (!reqAgeMax.seen) problems.push("traffic('view') carries no reqAgeMaxS (the ledger ring's junction request age)");
  else if (reqAgeMax.s > reqAgeS) problems.push(`a body in view waited ${reqAgeMax.s} s on its junction request, over ${reqAgeS} s (${reqAgeMax.at})`);
  if ((au.space?.deadLocks || 0) !== 0) problems.push(`${au.space.deadLocks} dead locks by the wait graph (loops standing in sight)`);
  // (P2-1137) invariant A: no body reads over 0.3 m/s for 3 s while it advances under 0.05 m (audit.space.stall)
  if (au.space?.stall === undefined) problems.push('audit.space.stall missing (the ledger ring keeps invariant A)');
  else if (au.space.stall !== 0) problems.push(`${au.space.stall} bodies read moving and did not advance for 3 s (${JSON.stringify((au.space.stallList || []).slice(0, 2))})`);
  if (P.standQueue && standChain && !standEnd.verdict.startsWith('queue')) problems.push(`the longest stand's chain is not a queue: ${standEnd.verdict} (${chainLine(standChain)})`);
  if ((au.space?.noBlocker || 0) !== 0) problems.push(`${au.space.noBlocker} stops named no blocker (${JSON.stringify((au.space.noBlockerList || []).slice(0, 2))})`);
}
if (jxSum && P.jxMinPerMin !== undefined && !(jxSum.grantsPerMin >= P.jxMinPerMin)) problems.push(`the junction cluster granted ${jxSum.grantsPerMin} a minute, under ${P.jxMinPerMin}`);
if (alsoMaxWait !== null && P.jxAlsoMaxWaitS !== undefined && !(alsoMaxWait < P.jxAlsoMaxWaitS)) problems.push(`a request at ${P.jxAlso.join(', ')} waited ${alsoMaxWait} s for its grant, ${P.jxAlsoMaxWaitS} s or more`);
if (jxSum && P.jxMaxWaitS !== undefined && !(jxSum.maxWaitS < P.jxMaxWaitS)) problems.push(`a request at the junction cluster waited ${jxSum.maxWaitS} s for its grant, ${P.jxMaxWaitS} s or more`);
if (au.jxSameWay !== 0) problems.push(`same-way overlaps on unsignalled junction paths: ${au.jxSameWay} checks, worst ${au.jxSameWayMax} m`);
if (problems.length) return S.failed(problems.join('; '));
return S.ok(row);
