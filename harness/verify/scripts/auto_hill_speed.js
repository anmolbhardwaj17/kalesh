// P2-231: the auto's own hill speed on a plain test ramp (the flyover lane of the course scene: a straight 6 percent
// ramp of smooth panels, no bend, no junction, no step). The slow climbs of grey_structures (12 of 14 read 20.8 to
// 24.4 km/h on 2.6 to 4.6 percent) are judged against this: if the auto holds 30 km/h or more here on 6 percent, a
// slower climb in the grey world is the road's fault (its surface, its sag, its lane line), not the vehicle's.
// Two runs with real inputs only (throttle and a light steer to keep x 100): from a standstill 40 m before the ramp,
// and arriving at the ramp at speed. Logged: the speed every 10 m, the ramp's foot and crest (read from the height),
// the least speed on the ramp from 10 m past its foot (the rule of grey_structures) and the grade.
// The step's data may name another vehicle ({id}); default the auto.
const S = window.__sim;
const D = S.D;
const id = (window.__scriptData && window.__scriptData.id) || 'auto';
const MIN_KMH = (window.__scriptData && window.__scriptData.minKmh) || 30;
await D.load('course');
await S.frames(3);
await D.vehicle('use', { id });
const st = () => D.state().player;
const keepLane = () => {
  const p = st();
  D.input('steer', Math.max(-1, Math.min(1, -0.12 * (p.pos[0] - 100) - 2.5 * p.heading)));
};

/** One run north from z = `fromZ` at full throttle to the deck: samples every 10 m of z. */
async function run(fromZ) {
  await D.teleport([100, 0, fromZ]);
  await S.frames(3);
  D.input('throttle', 0);
  await S.waitSim(0.6);
  const y0 = st().pos[1];
  const samples = [];
  let next = Math.floor(st().pos[2] / 10) * 10;
  let foot = null;
  let crest = null;
  let least = Infinity;
  let leastAt = null;
  let top = -Infinity;
  let lastRiseZ = fromZ;
  D.input('throttle', 1);
  await S.until(() => {
    keepLane();
    const p = st();
    const z = p.pos[2];
    const y = p.pos[1] - y0;
    if (foot === null && y > 0.15) foot = z;
    if (y > top + 0.01) { top = y; lastRiseZ = z; }
    // the crest: the height has not risen for 8 m (the deck)
    if (foot !== null && crest === null && y > 2 && lastRiseZ - z > 8) crest = lastRiseZ;
    if (foot !== null && crest === null && foot - z >= 10) {
      const kmh = p.speed * 3.6;
      if (kmh < least) { least = kmh; leastAt = [Math.round(z), Math.round(y * 100) / 100]; }
    }
    if (z <= next) {
      samples.push([Math.round(z), Math.round(y * 100) / 100, Math.round(p.speed * 36) / 10]);
      next -= 10;
    }
    return z < -200 || (crest !== null && crest - z > 15);
  }, { sim: 90, label: `the ${id} from z ${fromZ} to the deck` });
  D.input('throttle', 0);
  D.input('steer', 0);
  const riseM = Math.round(top * 100) / 100;
  const lengthM = foot !== null && crest !== null ? Math.round(foot - crest) : null;
  return { fromZ, footZ: foot === null ? null : Math.round(foot), crestZ: crest === null ? null : Math.round(crest), riseM, gradePct: lengthM ? Math.round((riseM / lengthM) * 1000) / 10 : null, leastKmh: Math.round(least * 10) / 10, leastAt, samples };
}

// the ramp's foot first (a slow look), then the two judged runs
const far = await run(130);
const footZ = far.footZ ?? -60;
const near = await run(footZ + 40);
const info = await D.vehicle('info');
S.log(`${id} hill speed`, { tune: { massKg: info.tune.massKg, engineN: info.tune.engineN, gearForce: info.tune.gearForce, gearTopKmh: info.tune.gearTopKmh }, atSpeed: far, fromStandstill: near });
const problems = [];
if (far.crestZ === null) problems.push('the run never reached the crest of the ramp');
if (!(far.leastKmh >= MIN_KMH)) problems.push(`arriving at speed, the ${id} fell to ${far.leastKmh} km/h on the ${far.gradePct} percent ramp (want ${MIN_KMH} or more) at z ${far.leastAt}`);
const out = { id, gradePct: far.gradePct, riseM: far.riseM, atSpeedLeastKmh: far.leastKmh, fromStandstillLeastKmh: near.leastKmh, atSpeed: far.samples, fromStandstill: near.samples };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
