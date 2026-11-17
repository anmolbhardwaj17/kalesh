// P2-226: the grey test's place labels from the air (--grey): F8, a jump by the place list to the ITO crossing, a climb
// to about 225 m with the view 22 degrees down (real keys and cursor movement), then a shot. Labels of a fixed screen
// size used to pile up in a band at the horizon; label_declutter.gd now shows at most its cap, none overlapping on
// screen, shrunk and faded with distance. Pass: labels show (at least 6), no more than the cap, and every shown label's
// screen box is apart from the others (state().grey.places.boxes). The shot grey_labels_ito is read by eye.
const S = window.__sim;
const D = window.__game.debug;
const fly = () => D.state().fly;
const key = (k, o = {}) => D.fly('key', { key: k, ...o });

await S.frames(3);
if (!D.state().world) return S.failed('no streamed city');
await S.until(() => D.state().world.booted, { sim: 90, label: 'grey world booted' });
if (!D.state().world.grey) return S.failed('the world is not the grey test (query grey)');
await key('F8');
await S.until(() => fly()?.on && fly().current, { sim: 3, label: 'F8 turns fly mode on' });
const names = fly().menu.names;
const i = names.findIndex((n) => /^IT-01 ITO crossing/.test(n));
if (i < 0) return S.failed('IT-01 ITO crossing is not in the grey place list');
let f = await key('M');
const page = Math.floor(i / 10);
for (let k = 0; k < 40 && f.menu.page !== page; k++) f = await key(f.menu.page < page ? "Right" : "Left");
if (f.menu.page !== page) return S.failed(`could not turn the place list to page ${page + 1}`);
await key(String((i % 10 + 1) % 10));
await S.until(() => fly().lastJump?.name === names[i] && fly().loading === '', { sim: 20, label: 'jump to ITO' });
// the height: hold E or Q until the camera is within 10 m of 225 m over the surface
for (let n = 0; n < 4 && Math.abs(fly().height - 225) > 10; n++) {
  const k = fly().height < 225 ? 'E' : 'Q';
  await key(k, { down: true });
  await S.until(() => (k === 'E' ? fly().height >= 222 : fly().height <= 228), { sim: 20, label: `${k} to 225 m` });
  await key(k, { down: false });
  await S.frames(10);
}
// look 22 degrees down (0.0025 rad a pixel of cursor movement)
const dp = -0.38 - fly().pitch;
if (Math.abs(dp) > 0.01) await D.fly('mouse', { dx: 0, dy: Math.max(-300, Math.min(300, -dp / 0.0025)) });
await S.frames(90);
const places = D.state().grey.places;
await S.shot('grey_labels_ito');
const out = { height: Math.round(fly().height), pitch: Math.round(fly().pitch * 100) / 100, places: { labels: places.labels, drawn: places.drawn, cap: places.cap, overlaps: places.overlaps, farthestM: places.farthestM } };
S.log(JSON.stringify(out));
const problems = [];
if (Math.abs(fly().height - 225) > 15) problems.push(`the camera is ${Math.round(fly().height)} m up, not about 225 m`);
if (!(places.drawn >= 6)) problems.push(`only ${places.drawn} labels show over ITO`);
if (places.drawn > places.cap) problems.push(`${places.drawn} labels show, over the cap of ${places.cap}`);
if (places.overlaps > 0) problems.push(`${places.overlaps} pairs of shown labels overlap on screen`);
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
