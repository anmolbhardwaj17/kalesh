// P2-1023: the drive to the Gurugram toll (exit_x1) at night with real inputs only, and the highway past it running
// on with moving light sprites (ROAD_RULES.md 19.6). The player's car is staged params.backM (600) inside the exit on
// the line it pushes along (the exit site of city('edges', {kind: 'exit'}) nearest exit_x1: barrier, x, z, dir), the
// game's own lane route (gps plan, mode auto) to params.stopM (30) before the barrier is driven with S.drive
// (throttle, brake, steer) and the car stops there. Shots in the signed chase camera: edge_backdrop_start, then
// edge_backdrop_toll (the view past the toll, the band's lights on). The band's moving lights within 4 km of the toll
// are sampled twice 1 s of sim apart (city('lod', {lights})): printed, fails when none moved; fails when the lights
// are not shown at night, the drive ends more than params.reachM (75) from the barrier or params.endM (15) from the
// lane route's end. Then edge_backdrop_past and edge_backdrop_past_1s: a camera params.lookM (30 m) over the stopped car
// looking on past the toll (the plaza hides the band at eye height), 1 s of sim apart.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const X1 = P.place || [-7198.4, 7787.2];
const BACK = P.backM ?? 600;
const STOP = P.stopM ?? 30;
const problems = [];
await S.until(() => D.state().world && D.state().world.booted && D.state().world.ready, { sim: 120, label: 'the city is booted' });
await D.hud(false);
const ex = (await D.city('edges', { kind: 'exit', near: X1, limit: 1 })).sites?.[0];
if (!ex) return S.failed('no exit site near exit_x1 (city edges)');
const dl = Math.hypot(ex.dir[0], ex.dir[1]) || 1;
const dir = [ex.dir[0] / dl, ex.dir[1] / dl];
S.log(`exit ${ex.id} ${ex.name ?? ''} at [${Math.round(ex.x)}, ${Math.round(ex.z)}], push dir [${dir.map((v) => v.toFixed(2))}], ${Math.round(ex.distM ?? 0)} m from exit_x1`);
// staging: the start inside the exit (a teleport, as every play script stages its start; the drive is real inputs)
await D.teleport([ex.x - dir[0] * BACK, 0, ex.z - dir[1] * BACK, Math.atan2(dir[0], -dir[1])]);
await S.until(() => { const w = D.state().world; return w.ready && w.queue.attach === 0 && w.queue.reading === 0; }, { sim: 40, label: 'the start is attached' });
await S.until(() => { const f = D.state().world.farRing; return f && f.lights && f.lights.loaded; }, { sim: 30, label: 'the band lights are read' });
await S.waitSim(1);
await S.shot('edge_backdrop_start');
const p0 = D.state().player;
const to = [ex.x - dir[0] * STOP, p0.pos[1], ex.z - dir[1] * STOP];
const plan = await D.gps('plan', { from: p0.pos, to, mode: 'auto', heading: p0.heading });
if (!plan || !plan.points || plan.points.length < 2) return S.failed(`no lane route to the toll: ${plan && plan.reason}`);
const kmh = P.kmh ?? 50;
const res = await S.drive(plan.points, { kmh, label: 'to the Gurugram toll', sim: Math.round(30 + ((plan.lengthM ?? BACK) / (kmh / 3.6)) * 2), stop: true });
await S.waitSim(2);
const pos = D.state().player.pos;
const left = Math.hypot(pos[0] - ex.x, pos[2] - ex.z);
S.log(`drove ${Math.round(res && res.s ? res.s : 0)} m on a ${Math.round(plan.lengthM ?? 0)} m lane route; stopped ${Math.round(left)} m from the barrier`);
const end = plan.points[plan.points.length - 1];
const fromEnd = Math.hypot(pos[0] - end[0], pos[2] - end[2]);
S.log(`the lane route ends ${Math.round(Math.hypot(end[0] - ex.x, end[2] - ex.z))} m from the barrier; the car stopped ${Math.round(fromEnd)} m from the route's end`);
if (left > (P.reachM ?? 75)) problems.push(`stopped ${Math.round(left)} m from the toll barrier`);
if (fromEnd > (P.endM ?? 15)) problems.push(`stopped ${Math.round(fromEnd)} m from the lane route's end`);
await S.shot('edge_backdrop_toll');
const a = await D.city('lod', { lights: { near: [ex.x, ex.z], r: 4000, n: 6 } });
await S.waitSim(1);
const b = await D.city('lod', { lights: { near: [ex.x, ex.z], r: 4000, n: 400 } });
const at = new Map(b.cars.map((c) => [c[0], c]));
const moved = a.cars.map((c) => { const q = at.get(c[0]); return { i: c[0], from: c.slice(1), to: q ? q.slice(1) : null, m: q ? Math.round(Math.hypot(q[1] - c[1], q[3] - c[3]) * 10) / 10 : null }; });
S.log(`lights: ${a.lights.count} (${a.lights.moving} moving), shown ${a.lights.shown}, night ${a.lights.night}; moving lights 1 s of sim apart: ${moved.map((q) => `#${q.i} ${JSON.stringify(q.from)} -> ${JSON.stringify(q.to)} (${q.m} m)`).join('; ')}`);
if (!a.lights.shown) problems.push('the band lights are not shown at night');
if (!moved.some((q) => q.m > 1)) problems.push('no moving light near the toll moved in 1 s');
await S.shot('edge_backdrop_toll_1s');
// the look past the toll: the plaza's wall and the trees past it hide the band at a car's eye, so the camera rises
// params.lookM (30 m, a flyover's view) over the stopped car and looks on along the push line, twice 1 s of sim apart (a camera pose, no game write)
const lookM = P.lookM ?? 30;
await D.setCamera({ pos: [pos[0] - dir[0] * 8, pos[1] + lookM, pos[2] - dir[1] * 8], target: [pos[0] + dir[0] * 1500, pos[1] + lookM - 60, pos[2] + dir[1] * 1500], fov: 60 });
await S.frames(30);
await S.shot('edge_backdrop_past');
await S.waitSim(1);
await S.shot('edge_backdrop_past_1s');
await D.setCamera(null);
const out = { exit: ex.id, droveM: Math.round(res && res.s ? res.s : 0), leftM: Math.round(left), lights: a.lights, moved };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
