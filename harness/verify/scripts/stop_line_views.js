// P2-470: stop lines and zebras of the final road map at eye level in normal play (the composite city). Each view of
// harness/data/fixtures/stop_line_views.json (made from the stop census, tools/bake/frame/stopcensus.mjs) names the
// middle of an arm's stop line and the way to its junction: the player is put down 25 m back on the arriving lanes,
// the camera stands 12 m back at 1.6 m over the road and looks along the lanes to 10 m past the line. Shots
// stop_<view id> (read by eye: the line across the arriving lanes, the zebra between it and the junction).
const S = window.__sim;
const D = window.__game.debug;
const DATA = window.__scriptData || {};
const views = DATA.views || [];
const log = [];
const problems = [];
const ready = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });

await S.until(() => D.state().world && D.state().world.booted, { sim: 120, label: 'city booted' });
if (!D.state().world.city) problems.push('state().world.city is null: the city did not stream the composite');
if (!views.length) problems.push('no views in the fixture');
D.hud(false);
for (const v of views) {
  const [lx, ly, lz] = v.line;
  const [dx, dz] = v.dir;
  const heading = Math.atan2(dx, -dz);
  const ok = await D.teleport([lx - dx * 25, ly + 1, lz - dz * 25, heading]);
  if (ok === false) { problems.push(`${v.id}: teleport refused`); continue; }
  await S.frames(20);
  await ready(`${v.id}: tiles attached`);
  await D.setCamera({ pos: [lx - dx * 12, ly + 1.6, lz - dz * 12], target: [lx + dx * 10, ly, lz + dz * 10] });
  await S.frames(30);
  await window.__shot(`stop_${v.id}`);
  const p = D.state().player.pos;
  log.push(`${v.id}: ${v.cls}, ${v.lanes} lanes, zebra ${v.zebra}; line at ${lx}, ${ly}, ${lz}; player at ${p.map((n) => Math.round(n * 10) / 10).join(', ')}`);
}
await D.setCamera(null);
return { ok: problems.length === 0, reason: problems.join('; '), log };
