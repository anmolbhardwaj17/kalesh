// P2-509: the baked libraries at work. The game boots at the scenario's spawn pin and the script reads the boot
// profile (state().world.boot): the libraries named in params.boot (kits, landmarks, infra, plots: P2-518) came from the store
// (game/world/baked/lib/, tools/libs/bake.mjs) with nothing built in script, and the time to ready. Then the vehicle
// drives params.route of city_routes.json (real inputs) while the ring streams on, and the libraries in params.drive
// must have read their new entries from the store too. Shots baked_libs_<params.tag>_start and _drive show the street
// drawn from it. Fails when the store is off (--style-off=baked) or an entry was built in script (a stale store: run
// `npm run build`, which runs the offline step). A library's stats are per tile folder (landmarks_tiles, infra_tiles).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const data = window.__scriptData || {};
const r = data.routes && data.routes[P.route];
if (!r) return S.failed(`needs route ${P.route} of city_routes.json`);
const stats = (baked, lib) => {
  const out = { hit: 0, built: 0, stale: 0, miss: 0 };
  for (const [k, v] of Object.entries(baked || {})) {
    if (k !== lib && !k.startsWith(`${lib}_`)) continue;
    for (const f of Object.keys(out)) out[f] += v[f] || 0;
  }
  return out;
};
await S.until(() => D.state().world && D.state().world.ready && D.state().world.booted, { sim: 20, label: 'the city booted' });
const w0 = D.state().world;
const boot = w0.boot || {};
S.log('boot', { loadMs: w0.loadMs, laps: boot.laps, prepareMs: boot.prepareMs, baked: boot.baked });
const problems = [];
if (!(boot.baked && boot.baked.on)) problems.push('the baked store is off');
for (const lib of P.boot || []) {
  const s = stats(boot.baked, lib);
  if (!(s.hit > 0)) problems.push(`${lib}: nothing read from the store at boot (${JSON.stringify(s)})`);
  if (s.built > 0) problems.push(`${lib}: ${s.built} built in script at boot (stale store: run npm run build)`);
}
await S.shot(`baked_libs_${P.tag}_start`);
const res = await S.drive(r.points, { kmh: P.kmh || 30, label: `the drive ${P.route}` });
await S.waitSim(1.0);
const w1 = D.state().world;
S.log('after the drive', { s: res.s, pos: res.end.pos, tiles: w1.tiles, baked: w1.baked });
for (const lib of P.drive || []) {
  const s = stats(w1.baked, lib);
  if (!(s.hit > 0)) problems.push(`${lib}: nothing read from the store by the end of the drive (${JSON.stringify(s)})`);
  if (s.built > 0) problems.push(`${lib}: ${s.built} built in script (stale store: run npm run build)`);
}
await S.shot(`baked_libs_${P.tag}_drive`);
const out = { loadMs: w0.loadMs, laps: boot.laps, baked: w1.baked };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
