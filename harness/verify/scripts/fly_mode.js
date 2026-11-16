// P2-183: fly mode, driven like a player with real key, cursor and click events (debug.fly key, mouse, click).
// F8 on; looking with the arrow keys alone and with cursor movement alone; W at the default, Shift and Ctrl speeds with a
// frame time window while the tiles stream (no frame over 100 ms); the top view (T) at 50 m and 1500 m and back; the
// place list (M) by a number key, by arrows plus Enter and by a click; then every listed place in turn: each jump has
// its ring attached (no holes) within 3 s (judged in a quiet window, P2-189); F8 off at ITO drops the vehicle on a lane at grade, standing still.
const S = window.__sim;
const D = window.__game.debug;
const problems = [];
const out = {};
const fly = () => D.state().fly;
const key = (k, down) => D.fly('key', down === undefined ? { key: k } : { key: k, down });
const wrap = (a) => { let v = a; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
const r1 = (v) => Math.round(v * 10) / 10;
// Every jump has 3 s (P2-189: the Pragati Maidan ring was 3.3 s, its tunnel light pass is now 2x cheaper). A jump time
// is a perf number, so it is judged only in a quiet window (P2-108, harness/bin/perfwindow.mjs): the 1 minute load is
// read before and after each jump, and a jump over the limit while the load was over kit.config.json perfWindow
// quietLoad is printed as not judged (another lane's bake or check shares the CPU), never failed.
const LIMIT_MS = 3000;
const PW = window.__perfWindow || null;
const notJudged = [];
let loadMax = 0;

await S.frames(3);
if (!D.state().world) return S.failed('no streamed city (this scenario needs the pilot tiles)');
await S.until(() => D.state().world.booted, { sim: 60, label: 'city booted' });

// ---- on
await key('F8');
await S.until(() => fly()?.on && fly().current, { sim: 3, label: 'F8 turns fly mode on' });
out.on = { pos: fly().pos.map(r1), height: r1(fly().height) };

// ---- look: arrow keys alone, then the cursor alone
{
  const y0 = fly().yaw;
  await key('Right', true);
  await S.waitSim(0.5);
  await key('Right', false);
  const dyaw = wrap(fly().yaw - y0);
  const p0 = fly().pitch;
  await key('Up', true);
  await S.waitSim(0.3);
  await key('Up', false);
  const dpitch = fly().pitch - p0;
  if (!(dyaw > 0.4)) problems.push(`the Right arrow turned the view ${dyaw.toFixed(3)} rad in 0.5 s (want over 0.4, to the east)`);
  if (!(dpitch > 0.15)) problems.push(`the Up arrow raised the view ${dpitch.toFixed(3)} rad in 0.3 s (want over 0.15)`);
  const y1 = fly().yaw;
  const p1 = fly().pitch;
  const a = await D.fly('mouse', { dx: 200, dy: 0 });
  const b = await D.fly('mouse', { dx: 0, dy: 120 });
  const myaw = wrap(a.yaw - y1);
  const mpitch = b.pitch - a.pitch;
  if (Math.abs(myaw - 0.5) > 0.02) problems.push(`200 px of cursor movement turned the view ${myaw.toFixed(3)} rad (want 0.5)`);
  if (Math.abs(mpitch + 0.3) > 0.02) problems.push(`120 px of cursor movement down tilted the view ${mpitch.toFixed(3)} rad (want -0.3)`);
  out.look = { arrowYaw: dyaw, arrowPitch: dpitch, mouseYaw: myaw, mousePitch: mpitch };
}

// ---- height by Q and E: held, let go short of the target (the camera eases to a stop), repeated until near
async function goHeight(target, tol) {
  for (let i = 0; i < 12; i++) {
    const h = fly().height;
    const diff = target - h;
    if (Math.abs(diff) <= tol) return h;
    const mod = Math.abs(diff) > 400 ? 'Shift' : Math.abs(diff) > 40 ? null : 'Ctrl';
    const speed = mod === 'Shift' ? 250 : mod === 'Ctrl' ? 10 : 60;
    const k = diff > 0 ? 'E' : 'Q';
    if (mod) await key(mod, true);
    await key(k, true);
    // the easing carries the camera about speed x 0.25 s after the key is let go
    await S.until(() => Math.abs(target - fly().height) <= speed * 0.25 + tol * 0.5 || Math.sign(target - fly().height) !== Math.sign(diff), { sim: 30, label: `height ${target}` });
    await key(k, false);
    if (mod) await key(mod, false);
    await S.until(() => fly().speed < 0.3, { sim: 5, label: 'the camera stops' });
  }
  return fly().height;
}

// ---- a jump by the list: M, turn to the place's page, its number key
const names = fly().menu.names;
out.places = { count: names.length, outside: fly().menu.outside, names };
async function jumpTo(i, label) {
  let f = await key('M');
  if (!f.menu.open) problems.push(`${label}: M did not open the place list`);
  const page = Math.floor(i / 10);
  for (let k = 0; k < 4 && f.menu.page !== page; k++) f = await key(f.menu.page < page ? 'Right' : 'Left');
  if (f.menu.page !== page) { problems.push(`${label}: could not turn the list to page ${page + 1}`); return null; }
  const load0 = PW ? PW.load() : null;
  await key(String((i % 10 + 1) % 10));
  try {
    await S.until(() => fly().lastJump?.name === names[i] && fly().loading === '', { sim: 15, label });
  } catch (e) { problems.push(e.message); return null; }
  const j = fly().lastJump;
  const load = PW ? Math.max(load0 ?? 0, PW.load()) : null;
  if (load != null) loadMax = Math.max(loadMax, load);
  const busy = PW && load > PW.config.quietLoad;
  if (!j.ready) problems.push(`${names[i]}: ring not ready after ${j.ms} ms`);
  else if (j.ms > LIMIT_MS && busy) notJudged.push(`${names[i]}: ${j.ms} ms at load ${load} (limit ${PW.config.quietLoad})`);
  else if (j.ms > LIMIT_MS) problems.push(`${names[i]}: ring ready after ${j.ms} ms (limit ${LIMIT_MS}${load != null ? `, load ${load}` : ''})`);
  return { ...j, load, burst: fly().world.lastBurst };
}

// ---- speeds over the middle of the map (north from Mandi House): W at the default, Shift and Ctrl, a frame time
// window while the ring streams
const mandi = names.indexOf('Mandi House');
if (mandi < 0) problems.push('Mandi House is not in the place list');
else await jumpTo(mandi, 'jump to Mandi House');
await goHeight(90, 10);
out.speeds = {};
for (const [name, mod, want] of [['default', null, 60], ['shift', 'Shift', 250], ['ctrl', 'Ctrl', 10]]) {
  if (mod) await key(mod, true);
  await key('W', true);
  await S.waitSim(1.2);
  const held0 = D.state().world.totals?.read ?? 0;
  const pf = await D.perf(1500);
  const sp = fly().speed;
  await key('W', false);
  if (mod) await key(mod, false);
  await S.until(() => fly().speed < 0.3, { sim: 5, label: 'the camera stops' });
  const reads = (D.state().world.totals?.read ?? 0) - held0;
  const maxMs = pf.frameMs?.max ?? 0;
  out.speeds[name] = { speed: r1(sp), want, frameMaxMs: r1(maxMs), frameP95Ms: r1(pf.p95FrameMs), tilesRead: reads };
  if (Math.abs(sp - want) > want * 0.05) problems.push(`${name}: W held flies ${sp.toFixed(1)} m/s (want ${want})`);
  if (!(maxMs <= 100)) problems.push(`${name}: a frame took ${maxMs.toFixed(0)} ms while flying (limit 100)`);
}
if (!(out.speeds.shift.tilesRead > 0)) problems.push('no tile was read while flying 250 m/s: streaming does not follow the camera');

// ---- top view at 50 m and at 1500 m
out.top = {};
for (const [h, tol, waitS] of [[50, 4, 10], [1500, 40, 60]]) {
  const got = await goHeight(h, tol);
  const f = await key('T');
  await S.frames(2);
  if (!f.top || Math.abs(f.pitch + Math.PI / 2) > 1e-3) problems.push(`T at ${h} m: top ${f.top}, pitch ${f.pitch.toFixed(3)}`);
  const w0 = performance.now();
  let ready = false;
  try { await S.until(() => fly().world.ready, { sim: waitS, label: `the ring under the top view at ${h} m` }); ready = true; } catch (e) { problems.push(e.message); }
  const ms = Math.round(performance.now() - w0);
  await S.frames(5);
  await S.shot(`fly_top_${h}`);
  out.top[h] = { height: r1(got), readyMs: ms, ready, radius: fly().world.radius, tiles: fly().world.tiles, cap: fly().world.capTiles };
  const back = await key('T');
  if (back.top) problems.push(`T again at ${h} m did not leave the top view`);
}

// ---- the place list: number key (above), arrows plus Enter, click
{
  let f = await key('M');
  await S.frames(3);
  await S.shot('fly_menu');
  const from = f.menu.selected;
  if (from !== mandi) problems.push(`the list's mark is on row ${from + 1}, not on the last place jumped to (${mandi + 1})`);
  await key('Down');
  f = await key('Down');
  if (f.menu.selected !== from + 2) problems.push(`two Down presses marked row ${f.menu.selected + 1}, not ${from + 3}`);
  await key('Enter');
  await S.until(() => fly().lastJump?.name === names[from + 2] && fly().loading === '', { sim: 15, label: 'arrows plus Enter jump' }).catch((e) => problems.push(e.message));
  f = await key('M');
  const page = f.menu.page;
  await D.fly('click', { row: 3 });
  await S.until(() => fly().lastJump?.name === names[page * 10 + 3] && fly().loading === '', { sim: 15, label: 'click jump' }).catch((e) => problems.push(e.message));
  if (fly().menu.open) problems.push('the list stayed open after a jump');
}

// ---- every place: open the list, turn to its page, press its number (after a wait for a quiet window, at most 90 s)
out.jumps = {};
if (PW) out.window = await PW.waitQuiet();
const shots = new Set(['India Gate', 'Red Fort', 'Chandni Chowk', 'ITO crossing and flyover']);
for (let i = 0; i < names.length; i++) {
  const j = await jumpTo(i, `jump to ${names[i]}`);
  if (!j) continue;
  out.jumps[names[i]] = { ms: j.ms, ready: j.ready, tiles: fly().world.tiles, load: j.load, readMs: j.burst?.readMs != null ? Math.round(j.burst.readMs) : null, frames: j.burst?.frames ?? null };
  if (shots.has(names[i])) { await S.frames(5); await S.shot(`fly_place_${names[i].toLowerCase().replace(/[^a-z]+/g, '_').replace(/_$/, '')}`); }
}

// ---- off at ITO: the vehicle on a lane, standing
const ito = names.indexOf('ITO crossing and flyover');
if (ito >= 0) await jumpTo(ito, 'jump to ITO');
await key('F8');
await S.until(() => !fly().on && fly().phase === '', { sim: 20, label: 'F8 leaves fly mode' }).catch((e) => problems.push(e.message));
const drop = fly().lastDrop;
await S.waitSim(1.5);
const st = D.state();
const p = st.player;
out.drop = { ...drop, player: p?.pos?.map(r1), mode: p?.mode, speed: p?.speed, grounded: p?.grounded, camera: st.camera?.override };
if (!drop?.ok) problems.push(`leaving fly mode found no lane under the camera (${JSON.stringify(drop)})`);
else {
  if (!(drop.offM <= 400)) problems.push(`the lane is ${drop.offM.toFixed(1)} m from the point under the camera`);
  if (Math.hypot(p.pos[0] - drop.pos[0], p.pos[2] - drop.pos[2]) > 0.5) problems.push(`the player is at ${p.pos.map(r1)}, not on the lane point ${drop.pos.map(r1)}`);
  if (Math.abs(p.pos[1] - drop.pos[1]) > 0.5) problems.push(`the player stands ${(p.pos[1] - drop.pos[1]).toFixed(2)} m off the lane height`);
}
if (p?.mode !== 'vehicle') problems.push(`after fly mode the player is ${p?.mode}, not in the vehicle`);
if (!(Math.abs(p?.speed ?? 99) < 1)) problems.push(`the vehicle moves at ${p?.speed} m/s after the drop`);
if (!p?.grounded) problems.push('the vehicle is not on the ground after the drop');
if (fly().current) problems.push('the fly camera is still the current camera');
await S.shot('fly_dropped');
{
  const ms = Object.values(out.jumps).map((j) => j.ms).sort((a, b) => a - b);
  out.jumpMs = { n: ms.length, max: ms[ms.length - 1] ?? null, median: ms[Math.floor(ms.length / 2)] ?? null, limit: LIMIT_MS, loadMax, notJudged };
  S.log('jumps', JSON.stringify(out.jumpMs));
  if (notJudged.length) S.log('NOT JUDGED (busy machine):', notJudged.join('; '));
}
S.log(JSON.stringify(out));
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
