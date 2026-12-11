// P2-1077 (GAMEPLAY_TRACK.md GP-14): M02 "Who wants the bag" by the service lane behind the blocks, real inputs only. From the CP auto stand
// on Janpath (spawn pin cp_auto_stand, 19:30) M02 starts through mission('start') (as Chacha's text gives it; the text
// and Y are in the M02 play script). The auto drives the service line of harness/data/fixtures/route_m02.json
// (tools/fixtures/gen_m02_routes.mjs: north up Janpath, round the CP outer circle, out at Barakhamba and the service lane behind
// to the Hailey lane) with S.drive (the InputMap actions, as a player's keys). The driver eases off once the dark car
// has lost him, so the police jeep comes up (the cameo), then drives on to the hide-out.
// Pass: the dark car is lost (objective 1), the jeep is lost or leaves (objective 2) and the hide-out stop completes
// (objective 3), with no mission:fail; P2-1152: the jeep came from a side arm of a junction ahead of the auto (entry kind
// side_arm, its hold ahead along the auto's heading: fwdM above 0), the arm and the distance printed (jeep_entry). Shots at player height: route_m02_service_lane_in (in the service lane) and
// route_m02_service_lane_hide (the hide-out). The other route is route_m02_main.js (the same flow, the main-road line).
const ROUTE = 'service';
const NAME = 'route_m02_service_lane';
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R[ROUTE] || !Array.isArray(R[ROUTE].points)) return S.failed('needs harness/data/fixtures/route_m02.json (node tools/fixtures/gen_m02_routes.mjs)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn && D.state().world.spawn.pin !== 'cp_auto_stand') return S.failed(`started at ${JSON.stringify(D.state().world.spawn)}, not cp_auto_stand`);
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const chaser = (id) => ((ms() && ms().chasers) || []).find((c) => c.actor === id) || null;
const problems = [];
const out = { route: ROUTE, lengthM: R[ROUTE].lengthM };
const seen = new Map();
const collect = () => { for (const e of D.events()) if (!seen.has(e.seq)) seen.set(e.seq, e); };
const evs = (type) => { collect(); return [...seen.values()].filter((e) => e.type === type); };
const via = R.places[ROUTE === 'main' ? 'mainVia' : 'serviceVia'];
/** A shot with the sim held (timeScale 0), at player height: 1.6 m over the road, 5 m behind the auto, 1.2 m right. */
async function eyeShot(name) {
  const sc = D.clock().scale;
  D.timeScale(0);
  try {
    await S.frames(2);
    const p = st().player;
    const fx = Math.sin(p.heading);
    const fz = -Math.cos(p.heading);
    await D.setCamera({ pos: [p.pos[0] - fx * 5 - fz * 1.2, p.pos[1] + 1.6, p.pos[2] - fz * 5 + fx * 1.2], target: [p.pos[0] + fx * 12, p.pos[1] + 1.2, p.pos[2] + fz * 12] });
    await S.frames(4);
    await S.shot(name);
    await D.setCamera(null);
    await S.frames(1);
  } finally {
    D.timeScale(sc);
  }
}
const r = await D.mission('start', 'M02');
if (!r || r.id !== 'M02') return S.failed(`mission('start', 'M02') gave ${JSON.stringify(r)}`);
await S.until(() => chaser('dark_car') && chaser('dark_car').pos, { sim: 5, label: 'the dark car is spawned' });
const scale0 = D.clock().scale;
D.timeScale(2.5);
let shotIn = false;
let lostAt = null, jeepAt = null, jeepGone = null, jeepClose = null;
// P2-1152 (R-202): the jeep's way in, as state().mission.chasers prints it (the arm, the junction, how far ahead)
let jeepEntry = null;
const trace = [];
let traceAt = 0;
const speedAt = () => {
  const dc = chaser('dark_car');
  if (dc && dc.state === 'lost' && lostAt === null) lostAt = D.clock().t;
  const easing = lostAt !== null && jeepAt === null && D.clock().t - lostAt < 120;
  return (easing ? 24 : 46) / 3.6;
};
let res = null;
try {
  res = await S.drive(R[ROUTE].points, {
    kmh: 46, minKmh: 12, bendLookM: 6, maxOffM: 9, stuckS: 12, sim: 600, label: `M02 by the ${ROUTE}`, speedAt,
    onFrame: async (f) => {
      collect();
      const dc = chaser('dark_car');
      const jp = chaser('jeep');
      if (f.s > traceAt) { traceAt = f.s + 20; trace.push([Math.round(f.s), Math.round(f.speed * 3.6), ms().objective, dc && dc.state, dc && dc.distM, jp && jp.state, jp && jp.distM]); }
      if (ms() && ms().state === 'failed') throw new Error(`the mission failed: ${ms().reason}`);
      if (jp && jp.distM != null && (jeepClose === null || jp.distM < jeepClose)) jeepClose = jp.distM;
      if (jp && jp.entry) jeepEntry = jp.entry;
      if (jeepAt === null && jp && jp.state === 'cameo' && jp.distM < 30) jeepAt = Math.round(f.s);
      if (jeepAt !== null && jeepGone === null && jp && ['leave', 'off', 'lost'].includes(jp.state)) jeepGone = [Math.round(f.s), jp.state];
      if (!shotIn && Math.hypot(f.pos[0] - via.x, f.pos[2] - via.z) < 40) { shotIn = true; await eyeShot(`${NAME}_in`); }
    },
  });
} catch (e) {
  D.timeScale(scale0);
  out.stuck = { trace: trace.slice(-20), why: String(e.message || e).slice(0, 300), pos: st().player.pos, jeep: chaser('jeep') && chaser('jeep').state };
  await S.shot(`${NAME}_stuck`);
  S.log(NAME, out);
  return S.failed(out.stuck.why, out);
}
out.drive = { s: Math.round(res.s), simS: +res.simS.toFixed(1), maxOffM: +res.maxOffM.toFixed(2) };
try {
  await S.until(() => ms().objective >= 3 || ms().state === 'failed', { sim: 40, label: 'the hide-out stop completes' });
} catch (e) {
  problems.push(`${e.message} (objective ${ms().objective}, goal ${ms().goal}, jeep ${JSON.stringify(chaser('jeep') && chaser('jeep').state)})`);
}
D.timeScale(scale0);
out.lost = evs('chaser:lost').map((e) => [e.data.actor, +e.t.toFixed(1)]);
out.jeep = { at: jeepAt, gone: jeepGone, closestM: jeepClose };
const je = jeepEntry || {};
out.entry = { kind: je.kind, junction: je.junction, arm: je.arm, side: je.side, turnDeg: je.turnDeg, aheadM: je.aheadM, fwdM: je.fwdM, spawnM: je.spawnM, holdM: je.holdM, heldSeen: je.heldSeen, releaseM: je.releaseM, meetS: je.meetS, repicks: je.repicks, why: je.why };
S.log('jeep_entry', out.entry);
if (je.kind !== 'side_arm') problems.push(`the jeep did not come from a side arm ahead: ${JSON.stringify(out.entry)}`);
else if (!(je.fwdM > 0)) problems.push(`the jeep's hold is not ahead of the auto (fwdM ${je.fwdM})`);
out.trace = trace;
const fails = evs('mission:fail');
if (fails.length) problems.push(`the mission failed on the ${ROUTE}: ${JSON.stringify(fails.map((e) => e.data.reason))}`);
if (!out.lost.some((l) => l[0] === 'dark_car')) problems.push('the dark car never lost the auto');
if (!(ms().objective >= 3)) problems.push(`the hide-out did not complete (objective ${ms().objective})`);
if (!shotIn) problems.push(`no shot on the ${ROUTE} (the line never came within 40 m of the via point)`);
await eyeShot(`${NAME}_hide`);
S.log(NAME, out);
await D.mission('quit');
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ drive: out.drive, lost: out.lost, jeep: out.jeep, entry: out.entry });
