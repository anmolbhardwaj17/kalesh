// P2-822: the fixed views of a trial area (harness/data/trial/<id>.json, shot by node harness/bin/trial.mjs <id>).
// params: {views: [{name, eye: [x, z], h, target: [x, z, th]}], hours: [{label, hour, views: [names]}], settle, lifeS}
// World metres. The eye stands h m over the drawn ground under it (city('surface'), the player's height when nothing is
// drawn there); the target th m over that same ground. One game run: the day clock is pinned to each hour in turn
// (the look relights live, as benchmark_shots.js), the player waits 14 m behind the eye on the flat. Shots
// <view>_<label>.png. lifeS: sim seconds to wait at the first view (traffic and people fill when the game runs them).
// Fails only when the city is not ready or a view has no ground; the shots are judged by eye.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = new Map((P.views || []).map((v) => [v.name, v]));
const HOURS = P.hours || [];
if (!VIEWS.size || !HOURS.length) return S.failed('trial_views.js: no views or hours in the params (node harness/bin/trial.mjs writes them)');
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await D.hud(false);
const settled = (label) => S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 40, label });
const problems = [];
const out = { views: {} };
const r1 = (v) => Math.round(v * 10) / 10;
let first = true;
for (const H of HOURS) {
  await D.timeOfDay({ hour: H.hour, pin: true });
  await S.waitSim(1);
  for (const name of H.views) {
    const v = VIEWS.get(name);
    if (!v) { problems.push(`${name}: no such view`); continue; }
    const [ex, ez] = v.eye;
    const [tx, tz, th] = v.target;
    const fl = Math.hypot(tx - ex, tz - ez) || 1;
    await D.teleport([ex - ((tx - ex) / fl) * 14, 0, ez - ((tz - ez) / fl) * 14]);
    await settled(`${name}: tiles attached`);
    const s = ((await D.city('surface', { points: [[ex, ez]] })) || [])[0] || {};
    let gy = Number.isFinite(s.drawnY) && s.drawn !== false ? s.drawnY : Number.isFinite(s.colliderY) && s.hit ? s.colliderY : null;
    if (gy === null) {
      problems.push(`${name}: no ground under the eye`);
      gy = D.state().player.pos[1];
    }
    await D.setCamera({ pos: [ex, gy + v.h, ez], target: [tx, gy + th, tz] });
    if (first && P.lifeS) {
      await S.waitSim(P.lifeS);
      first = false;
    }
    await S.waitSim(P.settle || 2.5);
    const c = D.state().camera || {};
    out.views[`${name}_${H.label}`] = { ground: r1(gy), material: s.material || null, cam: (c.pos || []).map(r1) };
    S.log(`VIEW ${name} at ${H.label}: eye ${ex}, ${ez} +${v.h} m over ground ${r1(gy)} (${s.material || 'none'}), target ${tx}, ${tz} +${th} m`);
    await S.shot(`${name}_${H.label}`);
  }
}
await D.setCamera(null);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
