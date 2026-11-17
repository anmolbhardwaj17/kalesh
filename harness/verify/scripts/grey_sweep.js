// P2-204 photo sweep of the grey test (owner 2026-11-16, trimmed 2026-11-17 to the places faults show): every ramp,
// flyover end, tunnel mouth, closed arm and big junction of harness/data/fixtures/grey_sweep.json
// (node harness/bin/greysweep.mjs --sites) shot from eye level (1.6 m over the road, 30 m back, looking at the spot)
// and from above (70 m up, 35 m back, looking down at it): shots sweep_<kind>_<id>_eye and _top. The player is
// staged at each spot with teleport (a look proof, not a play script) so the tiles round it stream in; a spot with no
// known height takes the height the player lands at. Then node harness/bin/greysweep.mjs --sheets makes one contact
// sheet per kind in harness/reports/greytest/sweep/. Pass: every site shot (a site whose tiles do not come in is listed).
const S = window.__sim;
const D = S.D;
const R = window.__scriptData || {};
if (!R.sites) return S.failed('needs harness/data/fixtures/grey_sweep.json (node harness/bin/greysweep.mjs --sites)');
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 60, label: 'the grey world is booted' });
const w0 = D.state().world;
if (!w0.grey) return S.failed(`the world is not the grey test (state().world.grey is ${w0.grey}; scenario query grey)`);
const log = [`frame bake ${w0.bakeHash}`];
const only = (R.only || '').split(',').filter(Boolean);
const sites = only.length ? R.sites.filter((s) => only.includes(s.kind)) : R.sites;
const failed = [];
let shot = 0;
await D.hud(false);
for (const s of sites) {
  const [x, y, z] = s.at;
  try {
    await D.teleport(y == null ? [x, 0, z] : [x, y + 0.5, z]);
    await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label: `${s.kind} ${s.id}: tiles` });
  } catch (e) { failed.push(`${s.kind} ${s.id}: ${String(e.message || e).slice(0, 120)}`); continue; }
  const p = D.state().player.pos;
  const gy = y == null ? p[1] : y;
  const [lx, lz] = s.look;
  await D.setCamera({ pos: [x - lx * 30, gy + 1.6, z - lz * 30], target: [x, gy + 1.2, z], fov: 70 });
  await S.waitSim(0.25);
  await S.shot(`sweep_${s.kind}_${s.id}_eye`); shot++;
  await D.setCamera({ pos: [x - lx * 35, gy + 70, z - lz * 35], target: [x, gy, z], fov: 60 });
  await S.waitSim(0.25);
  await S.shot(`sweep_${s.kind}_${s.id}_top`); shot++;
  await D.setCamera(null);
}
log.push(`sites ${sites.length}, shots ${shot}, not shot ${failed.length}`);
for (const f of failed) log.push(`not shot: ${f}`);
return failed.length ? { ok: false, reason: `${failed.length} of ${sites.length} sites not shot: ${failed.slice(0, 5).join('; ')}`, log } : { ok: true, log };
