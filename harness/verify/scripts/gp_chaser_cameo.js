// P2-1075 (GAMEPLAY_TRACK.md GP-12): the police jeep cameo at Connaught Place, real inputs only. From the CP auto stand
// (spawn pin cp_auto_stand) the test mission CHS1 (game/data/missions/CHS1.json) starts through mission('start'); its
// police jeep (game/missions/actors/chaser.gd in cameo mode, patrol_car) starts about 60 m south on Janpath while the
// auto drives north and west round the CP blocks on a gps('plan') route (S.drive, the InputMap actions). The jeep
// follows (shot gp_chaser_mirror: a rear view with the jeep behind the auto), its follow ends 20 s in
// (chaser:cameo_end), it turns off at the next junction (chaser:turn_off with the junction path piece), goes on past
// it (chaser:off) and the mission passes. The route log: 0 pieces the jeep's mode may not use, 0 stands over 5 s away
// from the player. No position, flag or save writes.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'cp_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not cp_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const ch = () => (ms() && ms().chasers && ms().chasers[0]) || null;
const problems = [];
const out = { start: st().player.pos };
let lastC = null;
const ev0 = D.events().length;
const r = await D.mission('start', 'CHS1');
if (!r || r.id !== 'CHS1') return S.failed(`mission('start', 'CHS1') gave ${JSON.stringify(r)}`);
const t0 = D.clock().t;
await S.until(() => ch() && ch().pos, { sim: 5, label: 'the jeep is spawned' });
out.spawn = { pos: ch().pos, distM: ch().distM, vehicle: ch().vehicle, mode: ch().mode };
const p1 = st().player;
const plan = await D.gps('plan', { from: p1.pos, to: [out.start[0] - 450, out.start[2] - 300], mode: 'auto', heading: p1.heading });
if (!plan.ok || !(plan.lengthM > 400)) return S.failed(`no drive route (${plan.reason})`);
out.planM = Math.round(plan.lengthM);
const samples = [];
let lastS = -1;
let mirror = null;
const follow = [];
try {
  out.drive = await S.drive(plan.points, {
    kmh: 34, minKmh: 14, bendLookM: 8, maxOffM: 9, stuckS: 10, label: 'the drive with the jeep behind', stop: true,
    onFrame: async (i) => {
      const c = ch();
      const t = D.clock().t - t0;
      if (ms() && ms().done) throw new Error('DONE');
      if (!c) return;
      lastC = c;
      if (t - lastS >= 2) { lastS = t; samples.push([+t.toFixed(1), Math.round(i.s), c.state, c.distM, c.speed, c.los]); }
      if (c.state === 'cameo' && t > 8) follow.push(c.distM);
      if (!mirror && c.state === 'cameo' && t > 8 && c.los && c.distM < 26) {
        // the rear view: a camera ahead of the auto, low, looking back past it at the jeep
        const p = st().player;
        const fx = Math.sin(p.heading), fz = -Math.cos(p.heading);
        await D.setCamera({ pos: [p.pos[0] + fx * 6.5, p.pos[1] + 2.2, p.pos[2] + fz * 6.5], target: [c.pos[0], c.pos[1] + 0.9, c.pos[2]] });
        await S.frames(3);
        await S.shot('gp_chaser_mirror');
        await D.setCamera(null);
        await S.frames(2);
        mirror = { t: +t.toFixed(2), distM: c.distM, jeep: c.pos, auto: p.pos };
      }
    },
  });
} catch (e) {
  if (String(e && e.message) !== 'DONE') problems.push(String(e && e.message ? e.message : e));
}
try { await S.until(() => ms().done || (ch() && ch().state === 'off'), { sim: 20, label: 'the jeep is off' }); } catch (e) { problems.push(String(e.message || e)); }
try { await S.until(() => ms().done, { sim: 6, label: 'the mission passes' }); } catch (e) { problems.push(String(e.message || e)); }
out.samples = samples;
out.mirror = mirror;
out.followM = follow.length ? { min: Math.min(...follow), max: Math.max(...follow), n: follow.length } : null;
const evs = D.events().slice(ev0).filter((e) => String(e.type).startsWith('chaser:') || String(e.type).startsWith('mission:'));
out.t0 = t0;
out.events = evs.map((e) => ({ type: e.type, simT: e.data && e.data.simT, distM: e.data && e.data.distM, piece: e.data && e.data.piece, turnDeg: e.data && e.data.turnDeg }));
const at = (type) => { const e = evs.find((x) => x.type === type); return e && e.data ? e.data.simT : null; };
const tEnd = at('chaser:cameo_end');
const tTurn = at('chaser:turn_off');
const tOff = at('chaser:off');
const tStart = t0;
out.timing = { cameoEndS: tEnd != null && tStart != null ? +(tEnd - tStart).toFixed(2) : null, turnAfterEndS: tEnd != null && tTurn != null ? +(tTurn - tEnd).toFixed(2) : null, offAfterTurnS: tTurn != null && tOff != null ? +(tOff - tTurn).toFixed(2) : null };
const c = lastC;
out.log = c && { pieces: c.pieces, badPieces: c.badPieces, bad: c.bad, stops: c.stops, maxStopS: c.maxStopS, unsticks: c.unsticks, routes: c.routes, routeFails: c.routeFails, routeMsMax: c.routeMsMax, turnPiece: c.turnPiece, turnDeg: c.turnDeg };
if (!mirror) problems.push('no rear view shot: the jeep never followed within 26 m in sight');
if (!out.followM || out.followM.max > 60) problems.push(`the jeep did not follow (${JSON.stringify(out.followM)})`);
if (!(out.timing.cameoEndS != null && Math.abs(out.timing.cameoEndS - 20) < 1.5)) problems.push(`cameo_end ${out.timing.cameoEndS} s after the start (want 20)`);
if (!(out.timing.turnAfterEndS != null && out.timing.turnAfterEndS >= 0 && out.timing.turnAfterEndS < 45)) problems.push(`no turn off within 45 s of the cameo end (${JSON.stringify(out.timing)})`);
// the next junction: every junction the jeep passed between the end of its follow and its turn was one whose every
// way out was the player's (chaser:through), so the turn off is at the first junction that offers another way
const tEv = evs.find((x) => x.type === 'chaser:turn_off');
out.throughBefore = evs.filter((x) => x.type === 'chaser:through' && (tTurn == null || x.data.simT <= tTurn)).map((x) => x.data.piece);
if (tEv && tEv.data.throughBefore !== out.throughBefore.length) problems.push(`turn_off says ${tEv.data.throughBefore} junctions before it, the log ${out.throughBefore.length}`);
if (tOff == null) problems.push('no chaser:off');
if (evs.some((e) => e.type === 'chaser:caught')) problems.push('a cameo caught the player');
if (!c) problems.push('no jeep read'); else {
  if (c.badPieces !== 0) problems.push(`${c.badPieces} pieces the jeep may not use (${c.bad})`);
  if (c.stops.length !== 0 || c.maxStopS > 5) problems.push(`${c.stops.length} stands over 5 s (max ${c.maxStopS})`);
}
if (!(ms() && ms().done)) problems.push(`the mission did not pass (${ms() && ms().state})`);
S.log('cameo', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ timing: out.timing, throughBefore: out.throughBefore, followM: out.followM, mirror, log: out.log });
