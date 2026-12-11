// P2-1160 (gameplay lane, M03 and M04 block): the leads' combat moves on the full body action slot
// (game/characters/anim_actions.gd), course scene. Per lead (Bittu, Meera, Danny) combat('move') plays every move with a
// second lead body standing in front as the opponent or victim: the combo (jab, cross, hook chained at each move's
// recovery), block, both dodges, the front and side hit, the knockdown and the get up, and the lead's takedown pair (the
// victim stood 0.15 m off its mark and snapped on). The sim is held at frames of the combo, the side hit, the
// knockdown and get up, and the takedown for the strips (shots gp_cm_<lead>_<set>_<n>, laid out by the reader's sheet
// harness/reports/P2-1160/). Checks per lead: every attack's striking limb furthest within 2 ticks of its combat.json
// contact tick, planted feet of every standing move under 5 cm, the takedown victim within 0.3 m of its mark at the
// start. Logs every number and the animation cost per tick. Staging only (combat and foot hooks); no position writes.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const LEADS = P.leads || ['bittu', 'meera', 'danny'];
const STRIPS = P.strips !== false;
await D.load('course');
await S.frames(3);
await S.waitSim(0.4);
await D.foot('stage', { x: -290, z: 40, h: 0 });
await S.waitSim(0.5);
const out = { leads: {}, cost: {} };
const problems = [];
async function hold(t) {
  await D.hold({ at: t });
  await S.until(() => D.hold().paused, { sim: 3, label: 'hold' });
}
async function release() {
  await D.hold({ release: true });
  await S.until(() => !D.hold().paused, { sim: 2, label: 'release' });
}
// side view of the pair: the camera to the player's left, 4.2 m out, framing the player and the victim
async function frame(name, i, dist = 4.2) {
  const p = i.pos;
  const h = i.heading;
  const f = [Math.sin(h), -Math.cos(h)];
  const r = [Math.cos(h), Math.sin(h)];
  const mid = [p[0] + f[0] * 0.6, p[2] + f[1] * 0.6];
  D.setCamera({ pos: [mid[0] - r[0] * dist, p[1] + 1.25, mid[1] - r[1] * dist], target: [mid[0], p[1] + 0.85, mid[1]] });
  await S.frames(3);
  await S.shot(name);
}
// plays a move; with `ticks` holds the sim at those ticks of it (from its start) and shoots each; answers the record
async function play(lead, move, opts = {}, ticks = null, name = '') {
  if (!ticks || !STRIPS) return D.combat('move', { lead, move, ...opts });
  const st = await D.combat('move', { lead, move, ...opts, wait: false });
  const i = await D.foot('info');
  for (let k = 0; k < ticks.length; k++) {
    await hold(st.startT + ticks[k] / 60 + 1e-4);
    await frame(`gp_cm_${lead}_${name}_${k}`, i);
    D.setCamera(null);
    await release();
  }
  // S.until takes no async test: poll the record in sim time
  for (let n = 0; n < 200; n++) {
    const r = await D.combat('result');
    if (r.done) return r;
    await S.waitSim(0.05);
  }
  throw new Error(`${lead} ${move}: the move never finished`);
}
const SLIDE_CM = 5;
for (const lead of LEADS) {
  const rec = {};
  const td = (await D.combat('info')).takedowns[lead];
  // the combo: cross asked at the jab's tick 26, hook at the cross's tick 30 (in each one's recovery)
  const combo = await play(lead, 'jab', { then: [['cross', 26], ['hook', 30]] }, [8, 16, 30, 44, 52, 62, 80], 'combo');
  rec.combo = combo;
  if (!Array.isArray(combo.chain)) { S.log('combo record', combo); problems.push(`${lead} combo: no chain record`); }
  for (const c of combo.chain || []) {
    if (c.dTicks === null || Math.abs(c.dTicks) > 2) problems.push(`${lead} ${c.move} in the combo: furthest at tick ${c.furthestTick}, contact ${c.contactTick}`);
  }
  // the per move feet are judged below; the chained combo's are printed (a press mid recovery fades two unlike poses)
  S.log(`${lead} combo`, { chain: (combo.chain || []).map((c) => [c.move, c.contactTick, c.furthestTick]), slideCm: combo.slideCm });
  for (const move of ['jab', 'cross', 'hook', 'block', 'dodge_r', 'dodge_l', 'hit_front', 'hit_side', 'knockdown', 'getup', 'takedown']) {
    let r;
    if (move === 'hit_side') r = await play(lead, move, {}, [0, 8, 16, 26, 44], 'hitside');
    else if (move === 'knockdown') r = await play(lead, move, {}, [0, 20, 40, 60, 84], 'down');
    else if (move === 'getup') r = await play(lead, move, {}, [0, 40, 80, 120, 150], 'getup');
    else if (move === 'takedown') {
      const c = td.contact;
      r = await play(lead, move, {}, [0, Math.max(1, c - 10), c, c + 20, c + 60, c + 110], 'takedown');
    } else r = await play(lead, move);
    rec[move] = r;
    if (!r || !r.slideCm) { S.log(`${lead} ${move} record`, r); problems.push(`${lead} ${move}: no record (${JSON.stringify(r)})`); continue; }
    if (r.kind === 'attack' && (r.dTicks === null || Math.abs(r.dTicks) > 2)) problems.push(`${lead} ${r.move}: furthest at tick ${r.furthestTick}, contact ${r.contactTick}`);
    if (r.standing && r.slideCm.max >= SLIDE_CM) problems.push(`${lead} ${r.move}: a planted foot slid ${r.slideCm.max} cm`);
    if (move === 'takedown' && !(r.gapM >= 0 && r.gapM <= 0.3)) problems.push(`${lead} takedown: victim ${r.gapM} m off its mark`);
    S.log(`${lead} ${r.move}`, { clip: r.clip, contact: r.contactTick, furthest: r.furthestTick, dTicks: r.dTicks, reachM: r.reachM, slideCm: r.slideCm, gapM: r.gapM, markM: r.markM, ms: r.msPerTick, loopMs: r.loopMsPerTick });
  }
  await D.combat('clear');
  out.leads[lead] = rec;
  const ms = Object.values(rec).map((r) => r.msPerTick).filter((v) => v > 0).sort((a, b) => a - b);
  const loop = Object.values(rec).map((r) => r.loopMsPerTick).filter((v) => v > 0).sort((a, b) => a - b);
  out.cost[lead] = { msPerTickMedian: ms[Math.floor(ms.length / 2)], msPerTickMax: ms[ms.length - 1], loopMsPerTickMedian: loop[Math.floor(loop.length / 2)] };
}
S.log('cost', out.cost);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
