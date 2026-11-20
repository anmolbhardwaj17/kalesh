// P2-162: a look into the people zone's hard rules while tuning: lets the zone run `seconds` of sim near `at`, asks
// people('check') every 5 s and logs every person it names with the full answer of people('probe') at its place.
// Use: node harness/bin/shoot.mjs --query "time=15&people=on" --hud off --script harness/verify/scripts/people_check.js
//   [--params '{"seconds":40,"at":[1333.6,-4303.8]}']
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const at = P.at || [1333.6, -4303.8];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.teleport([at[0], 0, at[1]]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 30, label: 'tiles attached' });
let info = null;
await S.until(async () => { info = await D.people('info'); return info && info.ready; }, { sim: 40, label: 'the people zone is awake' });
const seen = {};
let worst = { inLane: 0, inGeometry: 0, offGround: 0, overlaps: 0 };
for (let t = 0; t < (P.seconds || 40); t += 5) {
  await S.waitSim(5);
  const c = await D.people('check');
  for (const k of Object.keys(worst)) worst[k] = Math.max(worst[k], c[k]);
  for (const b of c.bad) {
    const key = `${b.id}:${b.why}`;
    if (seen[key]) continue;
    seen[key] = true;
    const pr = await D.people('probe', { at: [b.pos[0], b.pos[2]], y: b.pos[1] });
    S.log(`BAD ${JSON.stringify(b)} probe ${JSON.stringify(pr).slice(0, 500)}`);
  }
}
info = await D.people('info');
S.log(`CHECK over ${P.seconds || 40} s: worst ${JSON.stringify(worst)}; alive ${info.alive}, walking ${info.walking}, waiting ${info.waiting}; skipped ${JSON.stringify(info.skipped)}; tick ${JSON.stringify(info.tickUs)}`);
return S.ok({ worst, alive: info.alive });
