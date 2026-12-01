// P2-731: the MakeHuman body's shoulders under the Mixamo clips (owner 2026-11-29: "mixamo seems best but shoulders
// feel lowered"), the permanent test view. For stand, walk, idle, talk and wave: the owner's view first (the row and
// camera of the retired motion_compare, heading 150: since P2-735 three Mixamo clips of the pose, the measured one in
// the middle, as Mixamo is the one library), then the Mixamo clip alone, front and side, upper body close (about 2.2 m). All at phase 0 and the same sim time, so before and after shots match frame for
// frame. Input only: the sheet and the camera are debug staging like crowd_lineup; nothing moves the player.
// Shots mh_shoulders_<pose>_orig, _front, _side. Params: poses [names] (default all).
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const AT = [-150, 0, 60];
const SP = 1.5;
const POSES = {
  stand: ['idle_d', 'idle_c', 'bored'],
  walk: ['walk_c', 'walk_b', 'walk_d'],
  idle: ['idle_b', 'idle_a', 'idle_e'],
  talk: ['talk_b', 'talk_a', 'phone'],
  wave: ['', 'wave', ''],
};
const HOLD = 0.5;
await D.load('course');
await S.frames(3);
D.hud(false);
await S.waitSim(0.4);
const problems = [];
const out = {};
for (const pose of P.poses || Object.keys(POSES)) {
  const clips = POSES[pose];
  const cx = AT[0] + SP;
  await D.setCamera({ pos: [cx, 1.05, AT[2] + 5.6], target: [cx, 0.85, AT[2]], fov: 40 });
  let s = await D.people('sheet', { at: AT, body: 'mh_male', n: 3, cols: 3, spacing: SP, clips, phase: 0, heading: 150, plain: true, seed: 7 });
  if (!s || s.error || !s.people) { problems.push(`${pose}: sheet answered ${JSON.stringify(s).slice(0, 200)}`); continue; }
  await S.waitSim(HOLD);
  await S.shot(`mh_shoulders_${pose}_orig`);
  const mx = clips[1];
  const one = [AT[0], 0, AT[2]];
  for (const [view, heading] of [['front', 180], ['side', 90]]) {
    s = await D.people('sheet', { at: one, body: 'mh_male', n: 1, cols: 1, spacing: SP, clips: [mx], phase: 0, heading, plain: true, seed: 7 });
    if (!s || s.error || !s.people || s.people.length !== 1) { problems.push(`${pose} ${view}: sheet answered ${JSON.stringify(s).slice(0, 200)}`); continue; }
    await D.setCamera({ pos: [one[0], 1.4, one[2] + 2.2], target: [one[0], 1.3, one[2]], fov: 40 });
    await S.waitSim(HOLD);
    await S.shot(`mh_shoulders_${pose}_${view}`);
  }
  out[pose] = mx;
  S.log(`mh_shoulders ${pose}: ${mx}`);
}
await D.people('sheet', { clear: true });
if (problems.length) return S.failed(problems.join('; '));
return S.ok(out);
