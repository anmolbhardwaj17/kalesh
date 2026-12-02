// P2-565: a same-session A/B of the night ground light in a zone's finish views. Stages each view (zone_views.js pose),
// and per variant sets the street lamp rig's A/B and tune (stream('lamps', {lights, decals, halos, glow, tune}),
// street_lamp_probe.gd set_ab), waits and shoots <view>_<tag>_<light>, with its region view at
// <regions>/<view>_<tag>_<light>.png for tools/look/ground_luma.mjs (--light <tag>_<light>). The rig is put back after.
// Params: {zone (default PD-01), only: [views], regions (dir, default harness/reports/look/regions565), variants: [{tag,
// ab: {...}}], heads (true: log the rig's pools within 120 m with their colour)}.
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --zone PD-01 --script harness/verify/scripts/p2565_ab.js --params '{...}'
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const zone = P.zone || 'PD-01';
const dir = P.regions || 'harness/reports/look/regions565';
const variants = P.variants || [{ tag: 'base', ab: {} }];
const Z = window.__zoneViews(zone);
const names = (P.only || Z.zone.views.filter((v) => v[3] >= 0).map((v) => v[0]));
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, views: {} };
for (const name of names) {
  await window.__runScript('harness/verify/scripts/zone_views.js', { zone, only: [name], pose: true });
  out.views[name] = {};
  for (const v of variants) {
    const r = await D.stream('lamps', { lights: 14, decals: true, halos: true, glow: true, tune: null, ...(v.ab || {}) });
    await S.waitSim(1);
    await S.shot(`${name}_${v.tag}_${light}`);
    await D.city('materials', { regionsPng: `${dir}/${name}_${v.tag}_${light}.png`, rangeM: 6000 });
    if (P.heads) out.views[name][v.tag] = { stats: r && (r.result || r).stats, pools: r && (r.result || r).pools };
  }
}
await D.stream('lamps', { lights: 14, decals: true, halos: true, glow: true, tune: null });
await D.setCamera(null);
S.log(`AB ${JSON.stringify(out)}`);
return S.ok(out);
