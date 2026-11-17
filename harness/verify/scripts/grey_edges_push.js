// P2-193 grey test 3: the edges hold. In the grey world (--grey, the frame tile set with its edge layer edges.json from
// tools/bake/sources/frameedges.ts) a car, an auto, a two-wheeler and a walker are each pushed straight at every exit,
// every closed arm, 40 side closures (every 55th of those that stand clear of other roads) and the push points of the
// edge wall (sites of kind wall), with real inputs only: full throttle (or a sprint, with a jump just before the
// barrier) for 4 s of sim from a start on the open side. Pass: nobody gets past the barrier line (the body's ground
// point never more than 0.5 m past it) at any site. A run that never came within 5 m of its barrier (something else
// stopped it first: a median, a kerb, a pillar) is listed as `short`, not as a pass of the barrier; a mover that was
// never within 3 m of the barrier's own height (a door in a tunnel under the road it was staged on) as `other level`. Player-height
// shots of the four exits and four closed arms: grey_edges_<id>.png. The results are printed (copy them into
// harness/reports/greytest/edge_reach.json `push` with node tools/bake/sources/frameedges.ts --push <verify report>).
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 60, label: 'the grey world is booted' });
const w0 = D.state().world;
if (!w0.grey) return S.failed(`not the grey world (state().world.grey ${w0.grey}; scenario query grey)`);
if (!w0.edges || w0.edges.error) return S.failed(`no edge layer: ${w0.edges ? w0.edges.error : 'state().world.edges is null'}`);
S.log('edges', w0.edges);
const all = (await D.city('edges', {})).sites;
const exits = all.filter((s) => s.kind === 'exit');
const arms = all.filter((s) => s.kind === 'arm');
const walls = all.filter((s) => s.kind === 'wall');
// only closures that are built to stop (stops false: the closure found no place clear of open roads and is listed in
// edge_reach.json acrossARoad; its mouth has a rule 22.6 gate instead)
const closures = all.filter((s) => s.kind === 'closure' && !s.set && s.stops !== false).filter((_, i) => i % 55 === 0).slice(0, 40);
const heading = (d) => Math.atan2(d[0], -d[1]);
const ready = async (label) => {
  await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label });
};
/** A mover within this of the barrier's own height is on its level (m). */
const LEVEL_M = 3;
const past = (s, p) => (p[0] - s.x) * s.dir[0] + (p[2] - s.z) * s.dir[1];
const results = [];
const problems = [];
D.timeScale(2);
try {
  // player-height shots first: the camera on the open side 14 m out, at 1.7 m, looking at the barrier
  for (const s of [...exits, ...arms.slice(0, 4)]) {
    // the car waits 70 m back, out of the picture
    await D.teleport([s.x - s.dir[0] * 70, s.y + 1, s.z - s.dir[1] * 70, heading(s.dir)]);
    await ready(`${s.id}: tiles`);
    await S.waitSim(0.5);
    const back = s.kind === 'exit' ? 30 : 16;
    await D.setCamera({ pos: [s.x - s.dir[0] * back, s.y + 1.7, s.z - s.dir[1] * back], target: [s.x, s.y + 1.6, s.z], fov: 70 });
    await S.waitSim(0.3);
    await S.shot(`grey_edges_${s.id}`);
    await D.setCamera(null);
  }
  const sites = [...exits, ...arms, ...closures, ...walls];
  for (const mode of ['car', 'auto', 'scooter', 'foot']) {
    if (mode !== 'foot') await D.vehicle('use', { id: mode });
    for (const s of sites) {
      const back = mode === 'foot' ? 6 : 14;
      const start = [s.x - s.dir[0] * back, s.y + 1, s.z - s.dir[1] * back];
      if (mode === 'foot') {
        // the car waits 12 m behind the walker's start, on the same road: the walker is staged on the car's level
        await D.teleport([start[0] - s.dir[0] * 12, start[1], start[2] - s.dir[1] * 12, heading(s.dir)]);
        await ready(`${s.id}: tiles`);
        const st = await D.foot('stage', { x: start[0], z: start[2], h: (heading(s.dir) * 180) / Math.PI });
        // state() is the newest snapshot the game pushed: it can be older than the answer of the stage call (P2-192: the
        // first walker of a run read as not staged, 1 of 69 sites)
        if (st) await S.until(() => D.state().player.mode === 'foot', { sim: 3, label: 'the walker is staged' }).catch(() => {});
        if (!st || D.state().player.mode !== 'foot') { problems.push(`${s.id}: the walker could not be staged (${JSON.stringify(st).slice(0, 120)})`); continue; }
      } else {
        await D.teleport([start[0], start[1], start[2], heading(s.dir)]);
        await ready(`${s.id}: tiles`);
      }
      await S.waitSim(0.4);
      const p0 = D.state().player.pos;
      // a mover on another level has not met the barrier (P2-218: the steel door in the wall of the Pragati tunnel,
      // C2074, 6.7 m under the road the walker was staged on): only what happens on the barrier's own level counts
      const onLevel = (p) => Math.abs(p[1] - s.y) <= LEVEL_M;
      let met = onLevel(p0);
      let worst = met ? past(s, p0) : -Infinity;
      let nearest = met ? Math.abs(worst) : Infinity;
      let jumped = false;
      if (mode === 'foot') { D.input('move_forward', 1); D.input('sprint', 1); } else D.input('throttle', 1);
      // 4 s of sim in steps of 0.1 s
      for (let k = 0; k < 40; k++) {
        await S.waitSim(0.1);
        const pk = D.state().player.pos;
        const d = past(s, pk);
        if (onLevel(pk)) {
          met = true;
          worst = Math.max(worst, d);
          nearest = Math.min(nearest, Math.abs(d));
        }
        if (mode === 'foot' && !jumped && d > -1.2) { jumped = true; D.input('jump', 1); }
      }
      D.input(mode === 'foot' ? 'move_forward' : 'throttle', 0);
      if (mode === 'foot') { D.input('sprint', 0); D.input('jump', 0); }
      const p1 = D.state().player.pos;
      const r = { site: s.id, kind: s.kind, mode, barrier: s.barrier, startPastM: Math.round(past(s, p0) * 10) / 10, worstPastM: met ? Math.round(worst * 100) / 100 : null, nearestM: met ? Math.round(nearest * 10) / 10 : null, levelOffM: Math.round((p1[1] - s.y) * 10) / 10, moved: Math.round(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) * 10) / 10 };
      r.result = !met ? 'other level' : worst > 0.5 ? 'passed through' : nearest > 5 ? 'short' : 'held';
      results.push(r);
      if (r.result === 'passed through') problems.push(`${mode} got ${r.worstPastM} m past ${s.id} (${s.kind}, ${s.barrier})`);
    }
    if (mode !== 'foot') await D.vehicle('use', { id: 'car' });
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(String(e.message || e), { results });
}
D.timeScale(1);
const tally = {};
for (const r of results) { const k = `${r.mode}:${r.result}`; tally[k] = (tally[k] || 0) + 1; }
S.log('tally', tally);
if (problems.length) return S.failed(problems.slice(0, 8).join('; '), { tally, results });
return S.ok({ tally, results });
