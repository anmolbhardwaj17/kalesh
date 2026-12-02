// P2-058: small motion in the golden street's finish views. For each view (zone_views.js pose: the fixed camera, no
// traffic started), 6 frames over 3 s of real time (the shaders' TIME is real time): <view>_m<k>_<light>. The frames
// are read by eye and compared by tools/look/motion_diff.mjs (what moved between frame 0 and the others, besides people
// and cars, is judged on the sheet it writes).
// params: views ([names], default the three of the acceptance), frames (6), every_ms (500).
// Use: node harness/bin/shoot.mjs --build --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/p2058_motion.js
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const VIEWS = P.views || ['pd01_market_fp_n', 'pd01_to_lahori', 'pd01_stand'];
const FRAMES = P.frames || 6;
const EVERY = P.every_ms || 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, views: {} };
for (const name of VIEWS) {
  const staged = await window.__runScript('harness/verify/scripts/zone_views.js', { zone: 'PD-01', only: [name], pose: true });
  if (!staged || staged.ok === false) return S.failed(`p2058_motion.js: ${name} did not stage`, staged);
  await S.waitSim(1);
  const t0 = Date.now();
  const at = [];
  for (let k = 0; k < FRAMES; k++) {
    const due = t0 + k * EVERY;
    if (Date.now() < due) await sleep(due - Date.now());
    at.push(Date.now() - t0);
    await S.shot(`${name}_m${k}_${light}`);
  }
  out.views[name] = { frames: FRAMES, atMs: at };
  S.log(`MOTION ${name} ${light}: ${FRAMES} frames at ${at.join(', ')} ms`);
}
await D.setCamera(null);
return S.ok(out);
