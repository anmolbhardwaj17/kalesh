// P2-831: the light calibration on the look-dev stage (game/render/light_cal.gd, game arg --light-cal=on). Started on
// the stage (--scene=lookdev --time=12), it reads the light at 12:00 in the sun and in open shade (the shadow-only roof
// shown through the stream layers hook, as lookdev.js does) for each set of params.sets, and shoots per light the
// grey ball from the sun's side and from the side away from it, the grey floor and the 24 patch chart:
// lightcal_<set>_<light>_<view>. Staging only: a debug camera, nothing in the scene is moved.
// params: {ball: [x, y, z], chart: [x, y, z], floor: [x, y, z], sets: [{label, cal}]}; `cal` is what the day clock
// hook takes as lightCal (true, false or {sun, fill, exposure}); a set with no `cal` keeps the switch as the game
// started (the scenario light_cal_stage: --light-cal=on from the start, no hook write). Each pose is logged as a
// LIGHTCAL_POSE line ({shot, pos, target, fov}) that tools/look/light_cal.mjs reads back to find the refs in the shot.
// params.expect ('on' or 'off'): fail unless state().time.lightCal.on says so (the scenario's check of the switch).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const sets = P.sets && P.sets.length ? P.sets : [{ label: 'game' }];
if (!P.ball || !P.chart || !P.floor) return S.failed('light_cal.js: params need ball, chart and floor (node tools/look/light_cal.mjs)');
await S.until(() => D.state().scene === 'lookdev', { sim: 20, label: 'the look-dev stage is loaded' });
await D.hud(false);
const LIGHTS = [{ id: 'noon', shade: false }, { id: 'shade', shade: true }];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const r3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
const out = { sets: [] };
for (const set of sets) {
  if (set.cal !== undefined) await D.timeOfDay({ lightCal: set.cal });
  for (const l of LIGHTS) {
    await D.timeOfDay({ hour: 12, pin: true });
    await D.stream('layers', l.shade ? { show: ['lookdevshade'] } : { hide: ['lookdevshade'] });
    await S.waitSim(1.0);
    const t = D.state().time;
    const cal = t.lightCal || {};
    if (P.expect && (cal.on ? 'on' : 'off') !== P.expect) return S.failed(`light_cal.js: the switch reads ${cal.on ? 'on' : 'off'}, expected ${P.expect}`);
    const sun = cal.sun || [180, 45];
    const az = (sun[0] * Math.PI) / 180;
    const el = (sun[1] * Math.PI) / 180;
    const toSun = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
    const flat = Math.hypot(toSun[0], toSun[2]) || 1;
    const away = [-toSun[0] / flat, 0, -toSun[2] / flat];
    const poses = [
      // the ball's sunlit pole faces the camera (the camera on the line to the sun)
      { view: 'ballsun', pos: add(P.ball, toSun, 1.2), target: P.ball, fov: 20 },
      // the side away from the sun, level with the ball: the self-shaded half, lit by the sky and the floor only
      { view: 'ballshade', pos: add(P.ball, away, 1.2), target: P.ball, fov: 20 },
      { view: 'floor', pos: add(P.floor, [0, 1.6, 2.0]), target: P.floor, fov: 30 },
      { view: 'chart', pos: add(P.chart, [0, 0.1, 1.0]), target: P.chart, fov: 40 },
    ];
    for (const p of poses) {
      await D.setCamera({ pos: p.pos, target: p.target, fov: p.fov });
      await S.waitSim(0.25);
      const name = `lightcal_${set.label}_${l.id}_${p.view}`;
      await S.shot(name);
      S.log(`LIGHTCAL_POSE ${JSON.stringify({ shot: name, set: set.label, light: l.id, view: p.view, pos: r3(p.pos), target: r3(p.target), fov: p.fov })}`);
    }
    S.log(`LIGHTCAL_STATE ${JSON.stringify({ set: set.label, light: l.id, lightCal: cal, hour: t.hour, lookHour: t.lookHour })}`);
    out.sets.push({ set: set.label, light: l.id, on: !!cal.on });
  }
}
await D.setCamera(null);
return S.ok(out);
