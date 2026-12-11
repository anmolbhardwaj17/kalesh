// P2-1163 (gameplay lane, M03 and M04 block): the enemy fighters in the city on real inputs. Chandni Chowk east
// (zone PD-02), the north walking lane (footpath pd02:walk_n of game/data/people/zones.json), 30 m in from its west
// end, far from Gurdwara Sis Ganj Sahib and outside every no-combat zone (combat('where').zone is ""). The player is
// staged on foot there (foot('stage')); three thugs are spawned 6 m in front (combat('spawn'), a seeded brain) and the
// scripted player (combat('pilot'), game/debug/fight_pilot.gd) fights with the keys only: attack, block, dodge,
// interact, move_forward and the look stick, pressed through the InputMap as a player's keys are.
//   1. Seeds 1, 2 and 3, style full (combo, block and dodge): the player wins with over 40 health each time.
//   2. Seed 1, style noblock (never blocks or dodges): the player loses.
//   In every fight: never more than 2 thugs in the attack state at one tick (combat('fighters').maxAttackers, closes
//   R-247 with the pacing), and 0 ticks with a fighter's capsule inside the world or a vehicle or its feet under the
//   ground (combat('watch')).
//   3. A suspect 8 m ahead on the lane flees along the footpaths with the player sprinting after it: it covers 100 m of
//   footpath in under 25 s (routes[id].at100 ticks, the paths it took).
// Shots: melee_three_thugs_<t>s (seed 1, from 10 m beside the fight at 3, 6, 10 and 15 s), melee_three_thugs_play
// (the play camera), melee_suspect_<n>. Prints each fight's numbers and the pool's think cost.
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
await S.waitSim(1.0);
const problems = [];
const out = { runs: [] };
const now = () => D.clock().t;

const spot = await D.combat('where', { path: 'pd02:walk_n', s: 30 });
out.spot = spot;
S.log('spot', spot);
if (spot.zone) problems.push(`the fight spot stands in the no-combat zone ${spot.zone}`);
const hDeg = (spot.heading * 180) / Math.PI;

async function holdAt(t) {
  await D.hold({ at: t });
  await S.until(() => D.hold().paused, { sim: 3, label: 'hold' });
}
async function release() {
  await D.hold({ release: true });
  await S.until(() => !D.hold().paused, { sim: 2, label: 'release' });
}
// the fight from 10 m: the debug camera beside the fight's middle, 3 m up, the sim held while it shoots
async function shoot10(name) {
  await holdAt(now() + 1 / 60);
  const f = await D.combat('fighters');
  const pts = [f.player.pos];
  for (const v of Object.values(f.fighters)) if (!v.beaten) pts.push([v.pos[0], v.pos[2]]);
  const c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const y = (await D.foot('info')).pos[1];
  // across the lane (the lane runs along spot.heading), from its south side
  const h = spot.heading + Math.PI / 2;
  const dir = [Math.sin(h), -Math.cos(h)];
  D.setCamera({ pos: [c[0] + dir[0] * 10, y + 3.0, c[1] + dir[1] * 10], target: [c[0], y + 1.0, c[1]] });
  await S.frames(3);
  await S.shot(name);
  D.setCamera(null);
  await S.frames(1);
  await release();
  return f;
}

async function fight(seed, style, shots) {
  await D.combat('reset');
  await D.foot('stage', { x: spot.x, z: spot.z, h: hDeg });
  await S.waitSim(0.5);
  await D.combat('watch', { on: true, reset: true });
  const sp = await D.combat('spawn', { kind: 'thug', n: 3, distM: 6, spreadDeg: 80, seed });
  if (sp.zone) problems.push(`seed ${seed}: the thugs stand in the no-combat zone ${sp.zone}`);
  await D.combat('pilot', { style, limitS: 60 });
  const t0 = now();
  const marks = shots ? [3, 6, 10, 15] : [];
  let f;
  let played = !shots;
  for (;;) {
    await S.waitSim(0.25);
    const t = now() - t0;
    if (marks.length && t >= marks[0]) {
      f = await shoot10(`melee_three_thugs_${marks[0]}s`);
      marks.shift();
    }
    if (!played && t >= 4.5) {
      await S.shot('melee_three_thugs_play');
      played = true;
    }
    f = await D.combat('fighters');
    if (f.pilot.result || t > 65) break;
  }
  await D.combat('pilot', { style: 'off' });
  const run = {
    seed, style, result: f.pilot.result, health: f.player.health, seconds: Number((f.pilot.ticks / 60).toFixed(2)),
    maxAttackers: f.maxAttackers, attackHist: f.attackHist, watch: f.watch, stats: f.pilot.stats,
    thinkUsMean: f.thinkUsMean, stepUs: f.stepUs,
    fighters: Object.fromEntries(Object.entries(f.fighters).map(([id, v]) => [id, { health: v.health, phase: v.phase, state: v.state }])),
  };
  S.log(`fight seed ${seed} ${style}`, run);
  out.runs.push(run);
  if (run.maxAttackers > 2) problems.push(`seed ${seed} ${style}: ${run.maxAttackers} thugs attacked in one tick`);
  if (run.watch.inside || run.watch.under) problems.push(`seed ${seed} ${style}: ${run.watch.inside} ticks inside geometry, ${run.watch.under} under the ground (${JSON.stringify(run.watch.worst.slice(0, 3))})`);
  return run;
}

for (const seed of [1, 2, 3]) {
  const r = await fight(seed, 'full', seed === 1);
  if (r.result !== 'won' || !(r.health > 40)) problems.push(`seed ${seed}: the full player ${r.result} with ${r.health} health (want won over 40)`);
}
const nb = await fight(1, 'noblock', false);
if (nb.result !== 'lost') problems.push(`the player who never blocks ${nb.result} with ${nb.health} health (want lost)`);

// the suspect
await D.combat('reset');
const start = await D.combat('where', { path: 'pd02:walk_n', s: 20 });
await D.foot('stage', { x: start.x, z: start.z, h: (start.heading * 180) / Math.PI });
await S.waitSim(0.5);
await D.combat('watch', { on: true, reset: true });
const sp = await D.combat('spawn', { kind: 'suspect', place: { path: 'pd02:walk_n', s: 28 }, seed: 9 });
const sid = sp.ids[0];
await D.combat('pilot', { style: 'chase', target: sid, limitS: 40 });
const ts = now();
let f;
let shot = 0;
for (;;) {
  await S.waitSim(0.25);
  f = await D.combat('fighters');
  const r = f.routes[sid];
  if (shot < 2 && now() - ts >= 3 + shot * 6) {
    await S.shot(`melee_suspect_${shot}`);
    shot += 1;
  }
  if ((r && r.at100 >= 0) || now() - ts > 30) break;
}
await D.combat('pilot', { style: 'off' });
const route = f.routes[sid] || {};
out.suspect = { route, at100S: route.at100 >= 0 ? Number((route.at100 / 60).toFixed(2)) : null, state: f.fighters[sid] && f.fighters[sid].state, watch: f.watch };
S.log('suspect', out.suspect);
if (!(route.at100 >= 0) || route.at100 / 60 >= 25) problems.push(`the suspect covered ${route.metres} m of footpath (100 m at tick ${route.at100}; want under 25 s)`);
if (f.watch.inside || f.watch.under) problems.push(`suspect: ${f.watch.inside} ticks inside geometry, ${f.watch.under} under the ground (${JSON.stringify(f.watch.worst.slice(0, 3))})`);
await D.combat('reset');
S.log('result', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
