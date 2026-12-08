// P2-1064 (GAMEPLAY_TRACK.md GP-1): the save core in play. In the course scene the player drives the car a few metres
// (throttle, then brake), stops and gets out with F (enter_exit). Getting out of a vehicle autosaves: state().progress
// shows the autosave (reason vehicle_exit, ok, seq 1 or more), the playing lead's saved place is where the character
// stands (block metres; the course has no world frame, so block "" and offset 0), the saved vehicle is the car just left
// with its health, all three leads and the 4 slice districts are in the save, the playtime counts, and the grey
// "Saved" note shows bottom right. Real inputs only: no position, flag or save writes from the script.
const S = window.__sim;
const D = S.D;
await D.load('course');
await S.frames(3);
await S.waitSim(1.0);
const st = () => D.state();
const pr = () => st().progress;
const problems = [];
const out = {};
const p0 = pr();
if (!p0) return S.failed('state().progress is missing (the SaveGame autoload)');
out.start = { started: p0.started, harness: p0.harness, leads: Object.keys(p0.leads), districts: p0.districts, seq: p0.seq };
if (!p0.started) problems.push('the save did not start in a play scene with a player');
if (!p0.harness) problems.push('a harness run must keep its saves apart (progress.harness false)');
if (Object.keys(p0.leads).sort().join() !== 'cop,driver,fixer') problems.push(`leads ${Object.keys(p0.leads)} (want driver, cop, fixer)`);
if ([...p0.districts].sort().join() !== 'CP,IT,PD,ST') problems.push(`districts ${p0.districts} (want PD, ST, CP, IT)`);
if (p0.lastSave) problems.push('a save was written before any play');
// drive a few metres and stop
const car0 = st().player.pos;
D.input('throttle', 1);
await S.waitSim(2.0);
D.input('throttle', 0);
D.input('brake', 1);
await S.until(() => Math.abs(st().player.speed) < 0.3, { sim: 8, label: 'the car stops' });
D.input('brake', 0);
await S.waitSim(0.3);
const car1 = st().player.pos;
out.droveM = Math.hypot(car1[0] - car0[0], car1[2] - car0[2]);
if (!(out.droveM > 2)) problems.push(`the car moved ${out.droveM.toFixed(2)} m (want over 2)`);
// get out: the autosave
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'on foot after F' });
await S.until(() => pr().lastSave && pr().lastSave.reason === 'vehicle_exit', { sim: 3, label: 'the autosave on getting out' });
await S.waitSim(0.3);
const p1 = pr();
const me = st().player;
const lead = p1.lead;
const saved = p1.leads[lead];
out.lastSave = p1.lastSave;
out.lead = lead;
out.place = saved.place;
out.vehicle = saved.vehicle;
out.playtimeS = p1.playtimeS;
out.note = p1.note;
out.player = { pos: me.pos, lead: me.lead, vehicle: me.vehicle };
if (!p1.lastSave.ok || p1.lastSave.kind !== 'autosave' || !(p1.lastSave.seq >= 1) || !(p1.lastSave.bytes > 500))
  problems.push(`the autosave did not write: ${JSON.stringify(p1.lastSave)}`);
if (me.lead && lead !== { bittu: 'driver', meera: 'cop', danny: 'fixer' }[me.lead]) problems.push(`saved lead ${lead}, playing ${me.lead}`);
// the character took a step or two since the save: the saved place is where it got out, within 1.5 m of it now
const gap = Math.hypot(saved.place.x - me.pos[0], saved.place.z - me.pos[2]);
out.placeGapM = gap;
if (!(gap < 1.5)) problems.push(`the saved place is ${gap.toFixed(2)} m from the character (want under 1.5)`);
const fromCar = Math.hypot(saved.place.x - car1[0], saved.place.z - car1[2]);
if (!(fromCar > 0.8 && fromCar < 3)) problems.push(`the saved place is ${fromCar.toFixed(2)} m from the car (want beside its door)`);
if (saved.vehicle.id !== 'car' || !(saved.vehicle.health > 0)) problems.push(`saved vehicle ${JSON.stringify(saved.vehicle)} (want the car with its health)`);
if (!(p1.playtimeS > 2)) problems.push(`playtime ${p1.playtimeS} s (want the time played)`);
if (!p1.note || !p1.note.shown) problems.push('the Saved note is not on screen');
if (p1.warnings !== 0) problems.push(`${p1.warnings} save warnings`);
await S.shot('gp_save_note');
// a second exit soon after does not save again (one autosave per 5 s of sim): get in and out at once
const seq1 = p1.lastSave.seq;
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'vehicle', { sim: 4, label: 'back in the car' });
await S.press('enter_exit', 1, 0.1);
await S.until(() => st().player.mode === 'foot', { sim: 4, label: 'out again' });
await S.waitSim(0.3);
out.seqAfterQuickExit = pr().lastSave.seq;
if (pr().lastSave.seq !== seq1) problems.push(`a second exit ${(pr().playtimeS - p1.playtimeS).toFixed(1)} s later saved again (seq ${pr().lastSave.seq})`);
S.log('save autosave', out);
return problems.length ? S.failed(problems.join('; '), out) : S.ok({ reason: out.lastSave.reason, seq: out.lastSave.seq, bytes: out.lastSave.bytes, lead, placeGapM: +gap.toFixed(3), vehicle: saved.vehicle.id, playtimeS: out.playtimeS });
