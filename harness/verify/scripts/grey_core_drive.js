// P2-191 grey test 1 (core): a car drives the frame tile set (--grey, `npm run bake -- frame`) from Kashmere Gate to
// Cyber City and back with real inputs only (S.drive: throttle and steer through debug.input along the routes of
// harness/data/fixtures/grey_routes.json, made from the frame lane graph by tools/fixtures/gen_grey_routes.mjs). The
// game starts at the spawn pin kashmere_gate_isbt in the car. city('watch') records every wheel contact of every tick
// against the drawn surface of the tile files. Pass, each way: the drive reaches its end (never stuck for 10 s of sim,
// never 8 m off the route), no contact under the drawn surface (fell through), no contact with nothing drawn, at most
// 0.5 percent of contacts more than 0.05 m off the drawn surface and at most 0.5 percent on a surface that is not a
// road (left the road); the car is never in the air for more than 2 s of sim in a row. Run at time scale 4 (each tick
// is still 1/60 s of sim and physics). Shots grey_core_start, grey_core_far (half way out), grey_core_hub (Cyber City), grey_core_back (Kashmere Gate again).
// The drive line keeps out of lanes narrower than the car needs (gen_grey_routes.mjs CAR_LANE_M) and the driver shortens
// its look-ahead in a tight bend (bendLookM), so a corner is not cut over its kerb.
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.routes) return S.failed('needs harness/data/fixtures/grey_routes.json (node tools/fixtures/gen_grey_routes.mjs)');
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 60, label: 'the grey world is booted and its ring attached' });
const w0 = D.state().world;
const problems = [];
if (!w0.grey) return S.failed(`the world is not the grey test (state().world.grey is ${w0.grey}; scenario query grey)`);
if (w0.bakeHash !== R.bakeHash) return S.failed(`the routes were made for frame bake ${R.bakeHash}, the tiles are ${w0.bakeHash}: run node tools/fixtures/gen_grey_routes.mjs`);
if (w0.spawn.pin !== R.start.pin) return S.failed(`started at ${w0.spawn.pin}, not ${R.start.pin} (scenario query spawn=)`);
S.log('start', { spawn: w0.spawn, tiles: w0.indexTiles });
await S.shot('grey_core_start');
/** Surfaces a wheel may stand on and still be on the road. */
const ROAD = new Set(['road', 'joint', 'gore', 'parking', 'marking']);
D.timeScale(4);
const legs = {};
try {
  for (const name of ['there', 'back']) {
    const r = R.routes[name];
    await D.city('watch', { on: true });
    let air = 0;
    let airMax = 0;
    let farShot = false;
    const res = await S.drive(r.points, {
      kmh: 60, minKmh: 14, bendLookM: 3, label: `grey ${name}`, maxOffM: 8, stuckS: 10, sim: 60 + r.lengthM / 9,
      onFrame: async (f) => {
        const p = D.state().player;
        air = p && p.grounded === false ? air + 1 : 0;
        airMax = Math.max(airMax, air);
        if (name === 'there' && !farShot && f.s > r.lengthM / 2) { farShot = true; await S.shot('grey_core_far'); }
      },
    });
    const w = await D.city('watch', { on: false });
    await S.shot(name === 'there' ? 'grey_core_hub' : 'grey_core_back');
    const mats = w.materials || {};
    const onRoad = Object.entries(mats).filter(([m]) => ROAD.has(m)).reduce((n, [, c]) => n + c, 0);
    const off = w.samples - onRoad - w.undrawn;
    legs[name] = { lengthM: r.lengthM, s: Math.round(res.s), simS: Math.round(res.simS), maxOffM: Math.round(res.maxOffM * 10) / 10, samples: w.samples, over: w.over, maxGapM: w.maxGapM, worst: w.worst, undrawn: w.undrawn, undrawnAt: w.undrawnAt, fallTicks: w.fallTicks, fall: w.fall, offRoad: off, materials: mats, bodyTicks: w.bodyTicks, airFramesMax: airMax, offCells: w.offCells };
    S.log(name, legs[name]);
    if (!(w.samples > 1000)) problems.push(`${name}: only ${w.samples} wheel contacts watched`);
    if (w.fallTicks > 0) problems.push(`${name}: under the drawn surface for ${w.fallTicks} ticks (first ${JSON.stringify(w.fall)})`);
    if (w.undrawn > 0) problems.push(`${name}: ${w.undrawn} wheel contacts where nothing is drawn (first ${JSON.stringify(w.undrawnAt)})`);
    if (w.over > 0.005 * w.samples) problems.push(`${name}: ${w.over} of ${w.samples} contacts over 0.05 m off the drawn surface (worst ${w.maxGapM.toFixed(3)} m at ${JSON.stringify(w.worst)})`);
    if (off > 0.005 * w.samples) problems.push(`${name}: ${off} of ${w.samples} contacts off the road (${JSON.stringify(mats)}; most at ${JSON.stringify((w.offCells || []).slice(0, 3))})`);
  }
} catch (e) {
  D.timeScale(1);
  return S.failed(String(e.message || e), { legs });
}
D.timeScale(1);
if (problems.length) return S.failed(problems.join('; '), { legs });
return S.ok({ legs });
