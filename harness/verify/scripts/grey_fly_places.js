// P2-200 grey test 10: fly mode over the grey frame tiles (--grey) with the grey test's own place list
// (game/data/grey_fly_places.json from tools/fixtures/gen_grey_fly.mjs, GREY_TEST_BRIEF.md section 6).
// F8, then a jump by the place list (M, the page keys and a number key, as a player picks) to every place in turn:
// each jump has its ring attached (no hole: every tile of the full ring round the focus is live) within 3 s, judged in a
// quiet window (P2-108: a jump over 3 s while the 1 minute load is over perfWindow quietLoad is printed as not judged);
// every slower jump is listed with its time. The place labels show while flying (one per place, no building blocks:
// the pilot's buildings stay hidden). The hole watch (stream('holes')) runs through every jump. T works (top view and
// back). Shots: fly_grey_ito_buildings_shown (the before: B shows the pilot's buildings), fly_grey_ito and
// fly_grey_cyber_city (buildings hidden, the labels on), fly_grey_ito_top.
const S = window.__sim;
const D = window.__game.debug;
const PW = window.__perfWindow || null;
const LIMIT_MS = 3000;
const problems = [];
const notJudged = [];
const slow = [];
const fly = () => D.state().fly;
const key = (k, o = {}) => D.fly('key', { key: k, ...o });

await S.frames(3);
if (!D.state().world) return S.failed('no streamed city');
await S.until(() => D.state().world.booted, { sim: 90, label: 'grey world booted' });
if (!D.state().world.grey) return S.failed(`the world is not the grey test (state().world.grey ${D.state().world.grey}; query grey)`);
await key('F8');
await S.until(() => fly()?.on && fly().current, { sim: 3, label: 'F8 turns fly mode on' });
const names = fly().menu.names;
const g0 = D.state().grey;
// the places of the file that the list leaves out lie outside the frame tiles: only skyline pieces may (they stand
// beyond the edge by design: the Lotus Temple and the Signature Bridge)
const all = ((window.__scriptData || {}).places || []).map((p) => p.name);
const left = all.filter((n) => !names.includes(n));
if (!all.length) problems.push('needs game/data/grey_fly_places.json as the scenario data');
if (names.length + left.length !== all.length || fly().menu.outside !== left.length) problems.push(`list ${names.length} + outside ${fly().menu.outside} does not add up to the file's ${all.length}`);
for (const n of left) if (!/skyline/i.test(n)) problems.push(`${n} lies outside the frame tiles`);
S.log(`${names.length} of ${all.length} places listed; outside the frame tiles (skyline pieces): ${left.join(', ') || 'none'}`);
if (!g0.places || g0.places.labels !== names.length) problems.push(`labels ${g0.places?.labels} for ${names.length} places`);
if (g0.buildings.shown) problems.push('the pilot buildings show in fly mode at the start');
await S.frames(3);
if (!D.state().grey.places.shown) problems.push('the place labels do not show while flying');
if (problems.length) return S.failed(problems.join('; '), { names: names.length });

async function jumpTo(i) {
  let f = await key('M');
  const page = Math.floor(i / 10);
  for (let k = 0; k < 40 && f.menu.page !== page; k++) f = await key(f.menu.page < page ? 'Right' : 'Left');
  if (f.menu.page !== page) { problems.push(`could not turn the list to page ${page + 1}`); return null; }
  const load0 = PW ? PW.load() : null;
  await key(String((i % 10 + 1) % 10));
  try {
    await S.until(() => fly().lastJump?.name === names[i] && fly().loading === '', { sim: 30, label: `jump to ${names[i]}` });
  } catch (e) { problems.push(e.message); return null; }
  const j = fly().lastJump;
  const load = PW ? Math.max(load0 ?? 0, PW.load()) : null;
  const busy = PW && load > PW.config.quietLoad;
  if (!j.ready) problems.push(`${names[i]}: ring not ready after ${j.ms} ms`);
  else if (j.ms > LIMIT_MS) {
    slow.push({ name: names[i], ms: j.ms, load });
    if (busy) notJudged.push(`${names[i]}: ${j.ms} ms at load ${load}`);
    else problems.push(`${names[i]}: ring ready after ${j.ms} ms (limit ${LIMIT_MS}${load != null ? `, load ${load}` : ''})`);
  }
  return { ms: j.ms, tiles: fly().world.tiles };
}

const out = { window: PW ? await PW.waitQuiet() : null, places: names.length, jumps: 0, msMax: 0, msP50: 0, slow, notJudged };
await D.stream('holes', { on: true });
const times = [];
const idx = (re) => names.findIndex((n) => re.test(n));
const ito = idx(/^IT-01 ITO crossing/);
const cyber = idx(/^Cyber City towers/);
for (let i = 0; i < names.length; i++) {
  const j = await jumpTo(i);
  if (!j) continue;
  times.push(j.ms);
  if (i === ito) {
    await S.frames(20);
    await key('B');
    await S.frames(10);
    await S.shot('fly_grey_ito_buildings_shown');
    await key('B');
    await S.frames(10);
    if (D.state().grey.buildings.shown) problems.push('B did not hide the buildings again');
    await S.shot('fly_grey_ito');
    await key('T');
    await S.until(() => fly().top, { sim: 5, label: 'T top view' });
    await S.frames(20);
    await S.shot('fly_grey_ito_top');
    await key('T');
    await S.until(() => !fly().top, { sim: 5, label: 'T back' });
  }
  if (i === cyber) {
    await S.frames(20);
    await S.shot('fly_grey_cyber_city');
  }
  if (i % 25 === 0) S.log(`jump ${i + 1} of ${names.length}: ${names[i]} ${j.ms} ms, ${j.tiles} tiles live`);
}
const holes = await D.stream('holes', { on: false });
times.sort((a, b) => a - b);
out.jumps = times.length;
out.msMax = times[times.length - 1];
out.msP50 = times[Math.floor(times.length / 2)];
out.holes = { samples: holes.samples, undrawn: holes.undrawn, noCollider: holes.noCollider, outside: holes.outside, misses: holes.misses.slice(0, 5) };
if (ito < 0 || cyber < 0) problems.push(`ITO (${ito}) or Cyber City (${cyber}) is not in the list`);
if (times.length !== names.length) problems.push(`${names.length - times.length} jumps did not finish`);
S.log(`${times.length} jumps: p50 ${out.msP50} ms, max ${out.msMax} ms; over ${LIMIT_MS} ms: ${slow.length ? slow.map((s) => `${s.name} ${s.ms} ms (load ${s.load})`).join('; ') : 'none'}`);
S.log(`hole watch over the jumps: ${holes.samples} samples, ${holes.undrawn} undrawn, ${holes.noCollider} without a collider, ${holes.outside} outside the tile set`);
if (notJudged.length) S.log('NOT JUDGED (busy machine):', notJudged.join('; '));
await key('F8');
await S.until(() => !fly().on, { sim: 30, label: 'F8 leaves fly mode' });
S.log(JSON.stringify(out));
return problems.length ? S.failed(problems.slice(0, 12).join('; '), out) : S.ok(out);
