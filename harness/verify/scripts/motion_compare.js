// P2-727: the motion libraries side by side on the owner's MakeHuman body (mh_male, plain grey), the same action set
// for each (game/data/people/motion_test.json `actions` and per library `clips`, the crowd clip ids of bodies.json;
// '' is a gap and leaves its slot empty). Per action one people('sheet') row: UAL (current), Mixamo (current), CMU,
// left to right, all at phase 0, played at their own speed while the sim runs; the camera stands still in front.
// Input only: nothing moves the player, the sheet and the camera are debug staging like crowd_lineup.
// Shots motion_<action>_<frame> every 1/fps sim seconds for `secs` seconds; harness/bin/motionsheet.mjs makes
// harness/reports/characters/motion_compare.mp4 and motion_compare.jpg from them.
// Params: actions [ids] (default all), secs (3), fps (12), heading (150).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const T = P.test;
if (!T) return S.failed('motion_compare: no test data (the scenario passes motion_test.json as params.test)');
const AT = [-150, 0, 60];
const SP = 1.5;
const secs = P.secs || 3;
const fps = P.fps || 12;
await D.load('course');
await S.frames(3);
D.hud(false);
await S.waitSim(0.4);
const out = {};
const problems = [];
const actions = P.actions || T.actions;
const cx = AT[0] + SP;
for (const act of actions) {
  const clips = T.libraries.map((l) => l.clips[act] || '');
  await D.setCamera({ pos: [cx, 1.05, AT[2] + 5.6], target: [cx, 0.85, AT[2]], fov: 40 });
  await S.frames(2);
  const s = await D.people('sheet', { at: AT, body: 'mh_male', n: clips.length, cols: clips.length, spacing: SP, clips, phase: 0, heading: P.heading ?? 150, plain: true, stools: true, seed: 7 });
  if (!s || s.error || !s.people) { problems.push(`${act}: sheet answered ${JSON.stringify(s).slice(0, 200)}`); continue; }
  out[act] = s.people.map((p) => ({ clip: p.clip, kind: p.kind, speed: p.speed, slide: p.slide, ground: p.ground }));
  const want = clips.filter((c) => c !== '').length;
  if (s.people.length !== want) problems.push(`${act}: ${s.people.length} people drawn, ${want} asked`);
  S.log(`motion ${act}: ` + s.people.map((p) => `${p.clip}${p.kind === 'walk' ? ` ${p.speed.toFixed(2)} m/s slide ${(p.slide * 100).toFixed(1)}%` : ''}`).join(' | '));
  await S.frames(2);
  const n = Math.round(secs * fps);
  for (let k = 0; k < n; k++) {
    await S.shot(`motion_${act}_${String(k).padStart(3, '0')}`);
    await S.waitSim(1 / fps);
  }
}
await D.people('sheet', { clear: true });
S.log(`motion: ${actions.length} actions, ${Math.round(secs * fps)} frames each`);
if (problems.length) return S.failed(problems.join('; '));
return S.ok(out);
