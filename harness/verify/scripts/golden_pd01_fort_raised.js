// P2-164 fault (c), the owner's note of 2026-11-25 (harness/design/reference/owner/2026-11-25_red_fort_night_interior.png:
// his fly view 36 m up inside the Red Fort by the Lahori Gate, "only the gate front is lit, the rest of the wall circuit
// is dark"): the wall circuit seen from that raised view and two more round it, so every stretch of the wall shows
// whether it is washed. Shots pd01_fort_raised_<name>_<light>.png. Landmark frame: the fort's origin
// game/world/tiles/landmarks.json red_fort pos [1749.264, 213.915, -4260.076]; the Lahori Gate at about local (-220, -40).
// The tile wait is 120 sim seconds (P2-164 round 2: 40 s ran out once at a machine load of 9).
// Use: node harness/bin/shoot.mjs --query "time=22" --hud off --script harness/verify/scripts/golden_pd01_fort_raised.js
const S = window.__sim;
const D = S.D;
const O = [1749.264, 213.915, -4260.076];
const at = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z];
const VIEWS = [
  // the owner's view: inside, north-east of the gate, 36 m up, looking south along the inside of the west wall
  ['owner', at(-170, 36, -10), at(-120, 0, -230)],
  // inside, the same height, looking north along the west wall and the north wall
  ['north', at(-170, 36, -60), at(-120, 0, 200)],
  // outside over the forecourt, 36 m up, looking at the west wall and both its ends
  ['forecourt', at(-420, 36, -40), at(-230, 0, -40)],
];
await S.until(() => D.state().world && D.state().world.ready, { sim: 30, label: 'the city ring is attached' });
const hour = D.state().time ? D.state().time.hour : 22;
const light = hour >= 5.5 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night';
await D.teleport([O[0] - 400, 0, O[2] - 40]);
await S.until(() => D.state().world.ready && D.state().world.queue.attach === 0 && D.state().world.queue.reading === 0, { sim: 120, label: 'tiles attached' });
for (const [name, pos, target] of VIEWS) {
  await D.setCamera({ pos, target });
  await S.waitSim(2);
  await S.shot(`pd01_fort_raised_${name}_${light}`);
}
await D.setCamera(null);
return S.ok({ light });
