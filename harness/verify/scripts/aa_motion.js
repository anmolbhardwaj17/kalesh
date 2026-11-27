// P2-478: the motion check of the anti-aliasing modes (criterion "no new shimmer or smear in motion"). A scripted drive
// (stream('path'), the player's car carried along Netaji Subhash Marg past the corridor trees and the market at
// speedKmh) behind the chase camera, with traffic and people on; per mode a burst of shots `every` ms apart, read
// side by side for ghost trails behind moving cars and people, tree and wire crawl, and the soft shadow under motion.
// params: {modes: ['off', 'taa', 'metalfx@0.77'], soft: {taa: 2, 'metalfx@0.77': 2}, speedKmh: 35, shots: 5, every: 250}. Shoots only.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const MODES = P.modes || ['off', 'taa', 'metalfx@0.77'];
const SOFT = P.soft || { taa: 2, 'metalfx@0.77': 2 };
const KMH = P.speedKmh ?? 35;
const N = P.shots ?? 5;
const EVERY = P.every ?? 250;
const PTS = P.points || [[1305.9, -4057.9], [1308.6, -4140.0], [1317.0, -4205.0], [1329.7, -4273.2]];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
await D.timeOfDay({ hour: 15, pin: true });
const out = { modes: {} };
for (const mode of MODES) {
  await D.stream('shadow', { quality: SOFT[mode] ?? 0 });
  await D.teleport([PTS[0][0], 0, PTS[0][1]]);
  await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label: `${mode}: tiles attached` });
  const y = D.state().player.pos[1];
  await D.bench('worst', { on: true, keep: true, at: PTS[0], y, aa: mode });
  await S.frames(10);
  await D.traffic('start', { count: 40, radius: 200, at: PTS[1], seed: 7 });
  await D.stream('path', { points: PTS.map(([x, z]) => [x, y + 0.2, z]), speedKmh: KMH, loop: false });
  await S.waitSim(4);
  const tags = [];
  for (let i = 0; i < N; i++) {
    const tag = `aa_motion_${mode.replace('@0.', '_')}_${i}`;
    await S.shot(tag);
    tags.push(tag);
    await S.waitSim(EVERY / 1000);
  }
  await D.stream('path', { stop: true });
  await D.traffic('stop');
  out.modes[mode] = tags;
}
await D.bench('worst', { on: false });
return S.ok(out);
