// P2-833 tuning only (not a scenario): the CP trial views air70 and walk at 15:00 under the light calibration with
// several air gain sets (timeOfDay({lightCal: {...}}) overrides), shots sweep_<set>_<view>. params: {views, sets: [{id, cal}]}
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'ring' });
await D.hud(false);
const settled = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
await D.timeOfDay({ hour: 15, pin: true });
for (const v of P.views) {
  const [ex, ez] = v.eye;
  const [tx, tz, th] = v.target;
  const fl = Math.hypot(tx - ex, tz - ez) || 1;
  await D.teleport([ex - ((tx - ex) / fl) * 14, 0, ez - ((tz - ez) / fl) * 14]);
  await settled(v.name);
  const s = ((await D.city('surface', { points: [[ex, ez]] })) || [])[0] || {};
  const gy = Number.isFinite(s.drawnY) ? s.drawnY : D.state().player.pos[1];
  await D.setCamera({ pos: [ex, gy + v.h, ez], target: [tx, gy + th, tz] });
  for (const set of P.sets) {
    await D.timeOfDay({ lightCal: set.cal });
    await S.waitSim(2.5);
    const lc = D.state().time.lightCal || {};
    S.log(`SWEEP ${set.id} ${v.name}: haze ${JSON.stringify(lc.haze)} air ${JSON.stringify(lc.air)}`);
    await S.shot(`sweep_${set.id}_${v.name}`);
  }
}
await D.setCamera(null);
return S.ok({});
