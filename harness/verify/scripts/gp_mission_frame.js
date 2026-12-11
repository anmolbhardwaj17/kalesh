// P2-1149 (R-047, R-049): the mission marker and the route ribbon at the chase camera, every frame of a ride with the
// actors moving. Real inputs only (S.drive on the GPS route the runner set: the steer and throttle actions; never a
// position or flag write). From the M01 auto stand (pd01_auto_stand) the passenger test PSG0 starts through
// mission('start') as a player takes it: the auto drives the GPS route to the family's hail (36 m), stops, the family
// walks in and boards (people moving round the auto), then the auto drives the GPS route to the drop (about 265 m)
// past a parked car, with the traffic moving. Every frame mission('frame', 2) (game/debug/mission_frame.gd) reads the
// screen boxes of the player's auto, of every actor in the frame (each vehicle within 150 m, the passengers on foot)
// and of the nearest two ribbon chevrons and the marker's diamond. Wanted over every frame in the auto: the nearest two
// chevrons never behind the auto, the marker never behind the auto, the HUD's world pin shown whenever the marker is
// over 25 m away (it fades out within 15 to 25 m); at the stand the marker on screen, seated both chevrons on screen. Printed: the reads, the share
// with both chevrons on screen, the most of a chevron's box under the auto's box (behind it from a quarter), the reads another actor covers a chevron or the marker and which, the ribbon's start.
// At the stand the hail (36 m) is hidden behind the auto, so no chevron is drawn and the marker must show; seated, at
// the start of the drop leg, both near chevrons must be on screen. Shots gp_mission_frame_start (at the stand),
// gp_mission_frame_board (the family walking in), gp_mission_frame_seated, gp_mission_frame_drive (mid drive, held).
const S = window.__sim;
const D = S.D;
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.waitSim(2.0);
const st = () => D.state();
const ms = () => st().mission;
const pax = () => ((ms() && ms().passengers) || [])[0] || null;
const problems = [];
const scan = { reads: 0, vehicle: 0, chevrons2: 0, bothOnScreen: 0, chevBehindPlayer: 0, markerInView: 0, markerBehindPlayer: 0,
  pinWanted: 0, pinShown: 0, pinOn: 0, pinEdge: 0, actorCoversChev: 0, actorCoversMarker: 0, coveredBy: {}, actorsSeen: {}, maxCoverPlayer: 0, startM: { min: Infinity, max: 0 }, examples: [] };
function take(f, where) {
  scan.reads++;
  if (!f || !f.ok || !f.player || f.player.kind !== 'vehicle') return;
  scan.vehicle++;
  for (const a of f.actors || []) scan.actorsSeen[a.kind] = (scan.actorsSeen[a.kind] || 0) + 1;
  if (f.ribbon && f.ribbon.count) { scan.startM.min = Math.min(scan.startM.min, f.ribbon.startM); scan.startM.max = Math.max(scan.startM.max, f.ribbon.startM); }
  const ch = f.chevrons || [];
  if (ch.length >= 2) scan.chevrons2++;
  if (ch.length >= 2 && ch[0].onScreen && ch[1].onScreen) scan.bothOnScreen++;
  let bad = false;
  for (const c of ch) {
    scan.maxCoverPlayer = Math.max(scan.maxCoverPlayer, c.coverPlayer || 0);
    if (c.behindPlayer) { scan.chevBehindPlayer++; bad = true; }
    if (c.behind && c.behind.length) { scan.actorCoversChev++; for (const id of c.behind) scan.coveredBy[id] = (scan.coveredBy[id] || 0) + 1; }
  }
  const m = f.marker;
  if (m && m.inView) scan.markerInView++;
  if (m && m.behindPlayer) { scan.markerBehindPlayer++; bad = true; }
  if (m && m.behind && m.behind.length) { scan.actorCoversMarker++; for (const id of m.behind) scan.coveredBy[id] = (scan.coveredBy[id] || 0) + 1; }
  const pin = f.pin || {};
  if (m && pin.distM != null && pin.distM > 25) {
    scan.pinWanted++;
    if (pin.shown) { scan.pinShown++; if (pin.mode === 'on') scan.pinOn++; else scan.pinEdge++; }
  }
  if (bad && scan.examples.length < 6) scan.examples.push({ where, player: f.player, chevrons: ch, marker: m, view: f.view });
}
const read = async (where) => { const f = await D.mission('frame', 2); take(f, where); return f; };
async function routeOf(objective) {
  await S.until(() => ms() && ms().objective === objective && ms().route && ms().route.on && ms().route.points > 1, { sim: 3, label: `the GPS route of objective ${objective + 1}` });
  return (await D.gps('info')).route.points;
}

// ---- PSG0 at the stand: the chase camera, the ribbon to the hail, the marker
const r = await D.mission('start', 'PSG0');
if (!r || r.id !== 'PSG0') return S.failed(`mission('start', 'PSG0') gave ${JSON.stringify(r)}`);
await S.until(() => pax() && pax().people.every((p) => p.body === 'crowd'), { sim: 25, label: 'the family is drawn on crowd bodies' });
const toHail = await routeOf(0);
await S.waitSim(1.0);
// the hail is 36 m on, all of it hidden behind the auto at the chase camera: no chevron is drawn there, the marker
// (its diamond over the roof line) and the pin lead
const f0 = await read('stand');
const start = { view: f0.view, player: f0.player, chevrons: f0.chevrons, marker: f0.marker, pin: f0.pin, ribbon: f0.ribbon, actors: (f0.actors || []).length };
S.log('frame at the stand', start);
if (!(f0.marker && f0.marker.onScreen && !f0.marker.behindPlayer)) problems.push(`at the stand the hail marker is not on screen clear of the auto: ${JSON.stringify(f0.marker)}`);
await S.shot('gp_mission_frame_start');

// ---- to the hail; the family walks in and boards (every frame read)
await S.drive(toHail, { kmh: 22, minKmh: 8, maxOffM: 8, stuckS: 8, label: 'to the hail', onFrame: () => read('hail') });
let boardShot = false;
const tb = D.clock().t;
while (!(ms().objective >= 1) && D.clock().t - tb < 15) {
  await read('board');
  const p = pax();
  if (!boardShot && p && p.people.some((q) => q.state === 'walk_in' || q.state === 'climb')) {
    boardShot = true;
    await S.shot('gp_mission_frame_board');
  }
  if (ms().state === 'failed') break;
  await S.frames(1);
}
if (!(ms().objective >= 1)) problems.push(`the family did not board within 15 s (${JSON.stringify(pax() && pax().state)})`);

// ---- to the drop (every frame read; one held shot mid drive)
let shotDrive = null;
let res = null;
let out1 = null;
if (ms().objective >= 1) {
  const toDrop = await routeOf(1);
  // seated, the route to the drop (about 265 m) drawn: both near chevrons on screen and clear of the auto
  await S.until(() => ms().route.chevrons > 0, { sim: 4, label: 'the ribbon to the drop is drawn' });
  const f1 = await read('drop_start');
  const ch1 = f1.chevrons || [];
  out1 = { chevrons: ch1, marker: f1.marker, ribbon: f1.ribbon, pin: f1.pin };
  if (!(ch1.length >= 2 && ch1[0].onScreen && ch1[1].onScreen)) problems.push(`at the drop leg's start the nearest two chevrons are not both on screen: ${JSON.stringify(ch1)}`);
  await S.shot('gp_mission_frame_seated');
  try {
    res = await S.drive(toDrop, {
      kmh: 34, minKmh: 10, maxOffM: 8, stuckS: 10, label: 'to the drop',
      onFrame: async (i) => {
        await read('drop');
        if (!shotDrive && i.s > 90 && i.speed > 5) {
          const sc = D.clock().scale;
          D.timeScale(0);
          await S.frames(2);
          const fh = await read('drop_shot');
          shotDrive = { s: Math.round(i.s), kmh: Math.round(i.speed * 3.6), chevrons: fh.chevrons, marker: fh.marker, pin: fh.pin, ribbon: fh.ribbon, actors: (fh.actors || []).map((a) => a.id) };
          await S.shot('gp_mission_frame_drive');
          D.timeScale(sc);
        }
      },
    });
  } catch (e) {
    problems.push(String(e.message || e));
  }
}
if (ms() && ms().state === 'failed') problems.push(`PSG0 failed: ${ms().reason}`);
scan.startM.min = Number.isFinite(scan.startM.min) ? scan.startM.min : null;
S.log('frame scan', scan);
await D.mission('quit');
if (scan.vehicle < 300) problems.push(`only ${scan.vehicle} frames read in the auto`);
if (scan.chevBehindPlayer) problems.push(`a near chevron behind the auto in ${scan.chevBehindPlayer} reads: ${JSON.stringify(scan.examples.slice(0, 2))}`);
if (scan.markerBehindPlayer) problems.push(`the marker behind the auto in ${scan.markerBehindPlayer} reads: ${JSON.stringify(scan.examples.slice(0, 2))}`);
if (scan.pinShown < scan.pinWanted) problems.push(`the world pin missing in ${scan.pinWanted - scan.pinShown} of ${scan.pinWanted} reads with the marker over 25 m away`);
if (!(scan.actorsSeen.vehicle > 0)) problems.push(`no other vehicle in any read (actors seen ${JSON.stringify(scan.actorsSeen)})`);
if (!boardShot) problems.push('no boarding shot');
if (!shotDrive) problems.push('no mid drive shot');
const out = { start, dropStart: out1, drive: shotDrive, res: res && { s: Math.round(res.s), simS: +res.simS.toFixed(1), maxOffM: +res.maxOffM.toFixed(2) },
  scan: { ...scan, bothOnScreenShare: +(scan.bothOnScreen / Math.max(1, scan.vehicle)).toFixed(3), examples: scan.examples.length } };
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
