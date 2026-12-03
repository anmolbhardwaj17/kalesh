// P2-794: the element bench (tools/look/bench.mjs, ELEMENT_FINISH_PLAN.md section 3). One run per light: the bench tool
// starts it with --query "time=15&traffic=off&people=off" (or time=22) and params {element, light, time, dists,
// samples} (the samples of harness/data/benches/<element>.json, checked by the tool). Each sample is shot from each of
// `dists` metres (camera to target, 3D) at an eye 1.6 m over the ground under the camera, the sim held, the clock
// pinned at `time`, hud off. Shots bench_<element>_<sample>_<dist tag>_<light> (dist tag d1p5, d3, d10).
//  place  {at: [x, z] world metres, heading (compass deg the camera looks along), h (target height over the ground, 1.0)}:
//         the camera stands back from the point along the heading and looks at it (golden_pd01_close.js frame).
//  person {at, heading, h (1.2), row (a crowd row of bodies.json), look, clip ('idle_e'), hair, hairCol, phase (0.3),
//         turn (P2-804: degrees the person turns from facing the camera, 180 shows the back),
//         rest, skin}: the row stands still at `at` facing the camera through people('sheet') (as p787_hair_sheet.js stages
//         it, made after the camera is set so its level of detail is the distance's), the street crowd off.
// The player is put `back` m (the far distance + 6) behind the target along the heading, out of every frame.
// Ends with one log line `BENCH <json>`: per shot {sample, dist, light, shot, hour, camDist, target, cam}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const dists = P.dists || [1.5, 3, 10];
const light = P.light || 'day';
const tag = (d) => `d${String(d).replace('.', 'p')}`;
const EYE = 1.6;
await S.until(() => D.state().world && D.state().world.ready, { sim: 60, label: 'the city ring is attached' });
D.hud(false);
if (typeof P.time === 'number') await D.timeOfDay({ hour: P.time, pin: true });
const groundAt = async (x, z, hint) => {
  const r = await D.people('probe', { at: [x, z], y: hint });
  return r && typeof r.y === 'number' && r.why !== 'no ground' ? r.y : hint;
};
const recs = [];
let held = false;
const release = async () => { if (held) { await D.hold({ release: true }); held = false; await S.frames(2); } };
for (const s of P.samples || []) {
  await release();
  const rad = (s.heading * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const [x, z] = s.at;
  const back = Math.max(...dists) + 6;
  await D.teleport([x - fx * back, 0, z - fz * back]);
  await S.tilesReady(`${s.id}: tiles`);
  const py = D.state().player.pos[1];
  const gy = await groundAt(x, z, py);
  const h = typeof s.h === 'number' ? s.h : s.kind === 'person' ? 1.2 : 1.0;
  const target = [x, gy + h, z];
  await D.hold({ at: D.clock().t + 1e-4 });
  await S.until(() => D.hold().paused, { sim: 2, label: `${s.id}: hold` });
  held = true;
  for (const d of dists) {
    // the eye stands 1.6 m over the ground under the camera: probe there, then set the run so the 3D distance is d
    let cy = gy;
    let run = d;
    for (let i = 0; i < 2; i++) {
      const dy = cy + EYE - target[1];
      run = Math.sqrt(Math.max(d * d - dy * dy, 0.01));
      cy = await groundAt(x - fx * run, z - fz * run, gy);
    }
    const pos = [x - fx * run, cy + EYE, z - fz * run];
    await D.setCamera({ pos, target, fov: s.fov || 50 });
    await S.frames(2);
    if (s.kind === 'person') {
      const o = { at: [x, gy, z], bodies: [s.row], n: 1, clips: [s.clip || 'idle_e'], phase: s.phase ?? 0.3, heading: (s.heading + 180 + (s.turn || 0)) % 360, seed: s.seed ?? 7 };
      if (s.look) o.looks = [s.look];
      if (typeof s.hair === 'number') { o.hair = [s.hair]; o.hairCol = [s.hairCol || 0]; }
      if (s.rest) o.rest = true;
      // P2-803: `skin` [tone, age, tan, blush] sets the person's skin (the people bench carries the corridor's darkest
      // and lightest tones); a walk row (bench.mjs shotRows) arrives with its walk clip as `clip`
      if (Array.isArray(s.skin)) o.skin = [s.skin];
      const sh = await D.people('sheet', o);
      if (!sh || sh.error || !sh.people) { await release(); return S.failed(`${s.id}: people('sheet') answered ${JSON.stringify(sh)}`); }
    }
    // dressing and plots re-band near props over a few frames after a camera move (knowledge: reel scout round 2)
    await S.frames(8);
    const st = D.state();
    const cam = st.camera && st.camera.pos ? st.camera.pos : pos;
    const camDist = Math.hypot(cam[0] - target[0], cam[1] - target[1], cam[2] - target[2]);
    const hour = st.time ? st.time.hour : null;
    const name = `bench_${P.element}_${s.id}_${tag(d)}_${light}`;
    await S.shot(name);
    recs.push({ sample: s.id, dist: d, light, shot: name, hour, camDist: Math.round(camDist * 1000) / 1000, target: target.map((v) => Math.round(v * 100) / 100), cam: cam.map((v) => Math.round(v * 100) / 100) });
  }
  if (s.kind === 'person') await D.people('sheet', { clear: true });
}
await release();
await D.setCamera(null);
S.log(`BENCH ${JSON.stringify(recs)}`);
return S.ok({ shots: recs.length });
