// P2-163: the frame cost of a 60 s drive and walk of the golden street's corridor (block PD-01, GOLDEN_STREET.md section 6
// row 15), with life on (traffic=on, people=on in the scenario query) in the light the game starts with. Real inputs only
// (S.drive and S.walk steer with debug.input; no teleport, no position write): the game starts at the spawn pin
// chandni_bollards_nsm in the car, on Netaji Subhash Marg southbound 50 m north of the south drive view; the car drives
// south past pd01_south_drive into the crossing and turns into the Chowk mouth, stopping short of the bollards (the
// chandni_bollards route of harness/data/fixtures/city_routes.json); F gets the player out; the player jogs west through
// the bollard line along the car-free Chowk past pd01_chowk_mouth_w and pd01_chowk_to_fort. A perf window runs beside
// each half (debug.perf with its own duration, the input loop going on meanwhile): `drive` and `walk`, 30 s each. The
// half's frame p95 is the larger of the cpu p95 and the frame interval p95 (the interval catches a streaming hitch);
// budget p95 10.0 ms warn, 12.0 fail, fps floor 55. Load is read around each half (P2-108/P2-309: a half that is not
// clean never fails). A drive or walk that gets stuck (traffic in the way) is logged, not failed: the window is the
// point. params: {halfMs (30000), kmh (20)}.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const PW = window.__perfWindow;
if (!PW) return S.failed('the perf window (window.__perfWindow) needs the godot target harness (godotdriver.mjs)');
const HALF = P.halfMs ?? 30000;
const WARN = 10.0;
const FAIL = 12.0;
const FPS_FLOOR = 55;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (num(v) ? Math.round(v * 100) / 100 : null);
// the chandni_bollards route (city_routes.json) to the Chowk mouth, stopped 12 m short of the bollards (x 1316)
const DRIVE = [[1352.274, 216.705, -4449.977], [1349.06, 216.445, -4400.67], [1346.58, 216.274, -4364.85], [1344.25, 216.219, -4322.12], [1342.27, 216.297, -4316.58], [1338.79, 216.374, -4311.83], [1334.08, 216.452, -4308.3]];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
if (D.state().world.spawn?.pin !== 'chandni_bollards_nsm') return S.failed(`started at ${D.state().world.spawn?.pin}, not chandni_bollards_nsm`);
if (D.state().player.mode !== 'vehicle') return S.failed(`the player starts ${D.state().player.mode}, not in a vehicle`);
await D.hud(false);
await S.waitSim(3);
const hour = D.state().time ? D.state().time.hour : 15;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
const out = { light, hour, halves: {}, perfWindow: { limit: PW.config.quietLoad, clean: true, poses: {} } };
const problems = [];
const warns = [];
const notJudged = [];
const half = async (id, act) => {
  const quiet = await PW.waitQuiet();
  const loads = [quiet.load];
  const t0 = D.clock().t;
  const pp = D.perf(HALF);
  let actErr = null;
  let actRes = null;
  try { actRes = await act(); } catch (e) { actErr = String(e && e.message ? e.message : e).slice(0, 200); }
  loads.push(PW.load());
  const w = await pp;
  loads.push(PW.load());
  const win = PW.verdict({ loads });
  const cpu = r2(w.cpuMs?.p95);
  const inter = r2(w.frameMs?.p95);
  const p95 = num(inter) && inter > (cpu ?? 0) ? inter : cpu;
  const row = { p95Ms: p95, cpuP95Ms: cpu, frameIntervalP95Ms: inter, frameIntervalMaxMs: r2(w.frameMs?.max), avgFps: r2(w.avgFps), drawCalls: w.drawCalls ?? null, drawCallsAvg: w.drawCallsAvg ?? null, triangles: w.triangles ?? null, forcedDraws: w.forcedDraws ?? null, simS: r2(D.clock().t - t0), action: actErr ? { error: actErr } : actRes, loadMax: win.loadMax, clean: win.clean, reasons: win.reasons };
  let level = 'ok';
  if (num(p95) && p95 > FAIL) level = 'fail';
  else if (num(row.avgFps) && row.avgFps < FPS_FLOOR) level = 'fail';
  else if (num(p95) && p95 > WARN) level = 'warn';
  row.level = level === 'ok' ? 'ok' : win.clean ? level : 'not_judged';
  out.halves[id] = row;
  out.perfWindow.poses[id] = { ...win, costMs: p95, budgetMs: FAIL };
  if (!win.clean) out.perfWindow.clean = false;
  const text = `${id}_${light}: p95 ${p95 ?? '-'} ms (cpu ${cpu ?? '-'}, interval ${inter ?? '-'}, max ${row.frameIntervalMaxMs ?? '-'}), ${row.avgFps ?? '-'} fps, ${row.drawCalls ?? '-'} calls, ${row.simS} s of sim${actErr ? `; ${id} stopped: ${actErr}` : ''}; ${PW.text(win)}; ${row.level}`;
  S.log(text);
  if (row.level === 'fail') problems.push(text);
  else if (row.level === 'warn') warns.push(text);
  else if (row.level === 'not_judged') notJudged.push(`${text}: not judged (${win.reasons.join('; ')})`);
};
// P2-769: the player's car touches no traffic and no parked vehicle on the drive (game/debug/bump_probe.gd: contacts
// with the vehicles layer, counted each sim tick)
await D.vehicle('bumps', { on: true });
await half('drive', async () => {
  const r = await S.drive(DRIVE, { kmh: P.kmh ?? 20, label: 'Netaji Subhash Marg south into the Chowk mouth' });
  return { lengthM: r.length != null ? Math.round(r.length) : null, maxOffM: r.maxOffM ?? null };
});
const bumps = await D.vehicle('bumps', { on: false });
out.bumps = bumps;
S.log(`drive_${light}: ${bumps.touches} collisions with traffic or parked vehicles over ${bumps.ticks} ticks (${bumps.contactTicks} ticks in contact)${bumps.touches ? ' ' + JSON.stringify(bumps.list) : ''}`);
if (bumps.touches > 0) problems.push(`the car touched traffic or parked vehicles ${bumps.touches} times on the drive: ${JSON.stringify(bumps.list).slice(0, 400)}`);
await S.shot(`golden_pd01_corridor_drive_${light}`);
// out of the car: F, held until the player stands
D.input('enter_exit', 1);
await S.until(() => D.state().player.mode === 'foot', { sim: 6, label: 'out of the car' });
D.input('enter_exit', 0);
await S.waitSim(0.6);
const p0 = D.state().player.pos;
// west along the car-free Chowk through the bollard line (gap 1.13 m), the chandni_bollards route's last points
const WALK = [[p0[0], p0[1], p0[2]], [1322.68, 216.607, -4305.92], [1297.02, 217.258, -4308.14], [1249.17, 218.548, -4310.81]];
await half('walk', async () => {
  const r = await S.walk(WALK, { label: 'west along Chandni Chowk', stuckS: 8 });
  return { lengthM: r && r.length != null ? Math.round(r.length) : null };
});
await S.shot(`golden_pd01_corridor_walk_${light}`);
const vals = Object.values(out.halves).map((v) => v.p95Ms).filter(num);
out.worstP95Ms = vals.length ? Math.max(...vals) : null;
out.warnings = warns;
if (notJudged.length) out.notJudged = notJudged;
if (problems.length) return S.failed(problems.join('; '), out);
return S.ok(out);
