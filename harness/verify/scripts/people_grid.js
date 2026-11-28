// P2-671: the walk grid against the world. Wakes the people zone at `at` (the Sis Ganj gate of PD-02 by default) and
// asks people('grid') for the height a walker stands at (people_paths.gd height_at) beside the ground a ray from above
// finds: every `ds` metres along `lats` lines across `path` (default gurudwara_gate, every 0.1 m across the strip),
// then every path of the zone (path "*", sweepDs). Fails when anyone's height on `path`, or on any path not in `skip`,
// is more than `max` m (0.05) off the ground. Prints GRID <path> worst and the place of the worst.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const at = P.at || [913.3, -4324.2];
const path = P.path || 'gurudwara_gate';
const max = P.max === undefined ? 0.05 : P.max;
const skip = P.skip || [];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport([at[0] + 6, 0, at[1] - 14]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
let info = null;
await S.until(async () => {
  info = await D.people('info');
  const g = await D.people('grid', { path, s: [0, 0.5] });
  return info && info.ready && info.walking > 20 && g && g.rows;
}, { sim: 90, label: 'the people zone is awake' });
await S.waitSim(2);
const problems = [];
let worst = 0;
const lats = P.lats || Array.from({ length: 19 }, (_, i) => Math.round((i - 9) * 10) / 100);
for (const lat of lats) {
  const g = await D.people('grid', { path, lat, ds: P.ds || 0.02 });
  if (!g || g.error) { problems.push(`grid ${path} lat ${lat}: ${JSON.stringify(g)}`); continue; }
  if (g.worst > worst) worst = g.worst;
  S.log(`GRID ${path} lat ${lat}: worst ${g.worst} m at ${JSON.stringify(g.at)}`);
  if (g.worst > max) problems.push(`${path} lat ${lat}: a walker would stand ${g.worst} m off the ground at ${JSON.stringify(g.at)}, want ${max} m or less`);
}
S.log(`GRID ${path}: worst ${worst} m over ${lats.length} lines (want ${max} m or less)`);
const all = await D.people('grid', { path: '*', ds: P.sweepDs || 0.1 });
const rows = Object.entries(all.paths || {}).sort((a, b) => b[1].worst - a[1].worst);
S.log(`GRID zone ${info.zone}: worst ${all.worst} m over ${all.lines} lines; by path ${rows.map(([k, v]) => `${k} ${v.worst}${v.worst > max ? ' ' + JSON.stringify(v.at) : ''}`).join(', ')}`);
for (const [k, v] of rows) {
  if (v.worst > max && !skip.includes(k)) problems.push(`${k}: a walker would stand ${v.worst} m off the ground at ${JSON.stringify(v.at)}, want ${max} m or less`);
}
return problems.length ? S.failed(problems.join('; ')) : S.ok({ worst, zone: all.worst });
