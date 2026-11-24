// P2-312: landmarks fade with the scene haze in fly mode (owner 2026-11-22: "a monument 10 km away stays fully visible
// while everything else at that distance is lost in the haze, and the haze only lands on it up close"). Driven like a
// player (debug.fly key and mouse: F8, Q/E for height, the cursor to look, W to fly), never by moving the camera.
// For each view the camera flies to a point `dist` metres (on the ground plane) from a landmark at about `height`
// metres over the city, looks at it and:
//  - reads city('kit', {hazeAt}) at the camera's real distance to the landmark: the fog the skyline material gives a far
//    level against the fog the scene gives the city at that distance with the camera's own Environment (fly mode
//    thins its haze with height). They must agree within GAP (the haze report mirrors the shader, landmark_haze.gd);
//  - reads the mean colour of the landmark's screen box with the landmarks shown and hidden (city('pixels'), the
//    debug show toggle city('kit', {visible})): the luma difference is how much the monument stands out of the haze.
//    From 5 km on it must be at most (1 - the city's fog there) x HALF plus 0.01: the haze lets through no more of the
//    monument than of anything else there whose own contrast is under half the luma range;
//  - takes the shot p2312_<view>.
// Views: India Gate (kit levels) at 1 km, Humayun's Tomb (backdrop silhouette) at 2 and 5 km, the Lotus Temple
// (backdrop) at 10 km, all from inside the pilot. Light: afternoon, pinned.
const S = window.__sim;
const D = window.__game.debug;
const P = window.__scriptParams || {};
const problems = [];
const out = { views: {} };
const fly = () => D.state().fly;
const key = (k, down) => D.fly('key', down === undefined ? { key: k } : { key: k, down });
const wrap = (a) => { let v = a; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
const r1 = (v) => Math.round(v * 10) / 10;
const GAP = P.gap ?? 0.03;
const HALF = P.half ?? 0.5;
const HEIGHT = P.height ?? 800;
// pos: the foot of the landmark (world x, y, z), h: its height, dir: unit vector from it toward the camera
const IG = { id: 'india_gate', pos: [626.2, 211.4, 463.0], h: 42 };
const HT = { id: 'humayuns_tomb', pos: [2691, 216.7, 2642.6], h: 47 };
const LT = { id: 'lotus_temple', pos: [3474.5, 216.7, 7068.8], h: 40.8 };
const VIEWS = P.views || [
  { name: 'india_gate_1km', lm: IG, dist: 1000, dir: [0, -1] },
  { name: 'humayuns_tomb_2km', lm: HT, dist: 2000, dir: [-0.688, -0.726] },
  { name: 'humayuns_tomb_5km', lm: HT, dist: 5000, dir: [-0.688, -0.726] },
  { name: 'lotus_temple_10km', lm: LT, dist: 10000, dir: [-0.1505, -0.9886] },
];

await S.frames(3);
if (!D.state().world) return S.failed('no streamed city (this scenario needs the pilot tiles)');
await S.until(() => D.state().world.booted, { sim: 60, label: 'city booted' });
await D.timeOfDay({ hour: P.hour ?? 15.0, pin: true });
await key('F8');
await S.until(() => fly()?.on && fly().current, { sim: 3, label: 'F8 turns fly mode on' });

// the view by the cursor: 0.0025 rad a pixel, right turns east, down tilts down (fly_mode.js checks the rates)
async function face(yaw, pitch) {
  const f = fly();
  const dx = wrap(yaw - f.yaw) / 0.0025;
  const dy = -(pitch - f.pitch) / 0.0025;
  if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) await D.fly('mouse', { dx, dy });
  await S.frames(2);
}
async function hold(keys, until, label) {
  for (const k of keys) await key(k, true);
  try { await S.until(until, { sim: 90, label }); } finally { for (const k of keys.slice().reverse()) await key(k, false); }
  await S.until(() => fly().speed < 0.3, { sim: 8, label: 'the camera stops' });
}
async function goHeight(target, tol) {
  for (let i = 0; i < 12; i++) {
    const diff = target - fly().height;
    if (Math.abs(diff) <= tol) break;
    const mod = Math.abs(diff) > 400 ? 'Shift' : Math.abs(diff) > 40 ? null : 'Ctrl';
    const speed = mod === 'Shift' ? 250 : mod === 'Ctrl' ? 10 : 60;
    await hold([...(mod ? [mod] : []), diff > 0 ? 'E' : 'Q'], () => Math.abs(target - fly().height) <= speed * 0.25 + tol * 0.5 || Math.sign(target - fly().height) !== Math.sign(diff), `height ${target}`);
  }
  return fly().height;
}
// level flight to (x, z): face it, hold W (Shift far off, Ctrl close), let go short of it (the easing carries on)
async function goTo(x, z, tol) {
  for (let i = 0; i < 12; i++) {
    const p = fly().pos;
    const dx = x - p[0];
    const dz = z - p[2];
    const d = Math.hypot(dx, dz);
    if (d <= tol) break;
    await face(Math.atan2(dx, -dz), -0.2);
    const ux = dx / d;
    const uz = dz / d;
    const mod = d > 400 ? 'Shift' : d > 40 ? null : 'Ctrl';
    const speed = mod === 'Shift' ? 250 : mod === 'Ctrl' ? 10 : 60;
    const left = () => (x - fly().pos[0]) * ux + (z - fly().pos[2]) * uz;
    await hold([...(mod ? [mod] : []), 'W'], () => left() <= speed * 0.25 + tol * 0.5, `fly to ${Math.round(x)}, ${Math.round(z)}`);
  }
  const p = fly().pos;
  return Math.hypot(x - p[0], z - p[2]);
}

for (const v of VIEWS) {
  const { lm } = v;
  const tx = lm.pos[0] + v.dir[0] * v.dist;
  const tz = lm.pos[2] + v.dir[1] * v.dist;
  await goHeight(HEIGHT, 25);
  const off = await goTo(tx, tz, 20);
  await goHeight(HEIGHT, 25);
  const c = fly().pos;
  const aim = [lm.pos[0], lm.pos[1] + lm.h * 0.4, lm.pos[2]];
  const hx = aim[0] - c[0];
  const hz = aim[2] - c[2];
  const ground = Math.hypot(hx, hz);
  await face(Math.atan2(hx, -hz), Math.atan2(aim[1] - c[1], ground));
  try { await S.until(() => fly().world.ready, { sim: 30, label: `${v.name}: the ring is attached` }); } catch (e) { problems.push(e.message); }
  // the landmark system copies the camera's fog every 0.5 s; fly mode refreshes its Environment every 10 s
  await S.waitSim(1.5);
  await S.frames(5);
  const cam = fly().pos;
  const slant = Math.hypot(aim[0] - cam[0], aim[1] - cam[1], aim[2] - cam[2]);
  const kit = await D.city('kit', { hazeAt: [[slant, cam[1] - lm.pos[1]]] });
  const hz0 = kit.haze.at[0];
  const gap = hz0.landmark - hz0.scene;
  // the landmark's screen box: its foot and top, padded by a quarter of its height
  const sc = await D.city('screen', { points: [lm.pos, [lm.pos[0], lm.pos[1] + lm.h, lm.pos[2]]] });
  const [a, b] = sc.points;
  const hpx = Math.max(Math.abs(a.y - b.y), 2);
  const pad = Math.max(2, Math.round(hpx * 0.25));
  const rect = [Math.round(Math.min(a.x, b.x) - hpx * 0.6 - pad), Math.round(Math.min(a.y, b.y) - pad), Math.round(hpx * 1.2 + 2 * pad), Math.round(hpx + 2 * pad)];
  const inView = a.front && a.x > 0 && a.x < sc.size[0] && a.y > 0 && a.y < sc.size[1];
  const shownPx = (await D.city('pixels', { rects: [rect] })).rects[0];
  await S.shot(`p2312_${v.name}`);
  await D.city('kit', { visible: false });
  await S.frames(3);
  const hiddenPx = (await D.city('pixels', { rects: [rect] })).rects[0];
  await D.city('kit', { visible: true });
  await S.frames(3);
  const contrast = Math.abs(shownPx.luma - hiddenPx.luma);
  out.views[v.name] = {
    landmark: lm.id, cam: cam.map(r1), heightM: r1(fly().height), groundDistM: r1(ground), slantM: r1(slant), offM: r1(off),
    sceneDensity: kit.haze.sceneDensity, materialDensity: kit.haze.materialDensity, cap: kit.haze.cap, cameraEnv: kit.haze.cameraEnv,
    sceneFog: hz0.scene, landmarkFog: hz0.landmark, gap: Math.round(gap * 1e4) / 1e4,
    rect, boxPx: Math.round(hpx), lumaShown: shownPx.luma, lumaHidden: hiddenPx.luma, contrast: Math.round(contrast * 1e4) / 1e4,
  };
  if (!inView) problems.push(`${v.name}: the landmark is not on screen (${Math.round(a.x)}, ${Math.round(a.y)})`);
  if (Math.abs(gap) > GAP) problems.push(`${v.name}: the landmark gets fog ${hz0.landmark.toFixed(3)} where the city gets ${hz0.scene.toFixed(3)} at ${Math.round(slant)} m (gap ${gap.toFixed(3)}, limit ${GAP})`);
  const limit = (1 - hz0.scene) * HALF + 0.01;
  if (v.dist >= 5000 && contrast > limit) problems.push(`${v.name}: the landmark stands out of the haze by ${contrast.toFixed(3)} luma at ${Math.round(slant)} m (limit ${limit.toFixed(3)}; the city's fog there is ${hz0.scene.toFixed(3)})`);
}
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
