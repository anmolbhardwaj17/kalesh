// P2-189: fly mode jumps on the grey frame tiles (--grey, the frame bake game/world/tiles_frame/, `npm run bake -- frame`):
// the same streaming path as the pilot (world_stream.gd fly_jump: core.warp, then the whole ring live) on the frame tile
// set. F8, then a jump by the place list to Connaught Place, ITO and Cyber City (places of the grey world's own list,
// game/data/grey_fly_places.json since P2-200), each twice (from far away, then back): every jump has its ring attached within 3 s,
// judged in a quiet window (P2-108: a jump over the limit while the 1 minute load is over perfWindow quietLoad is
// printed as not judged). Times printed.
const S = window.__sim;
const D = window.__game.debug;
const PW = window.__perfWindow || null;
const LIMIT_MS = 3000;
const problems = [];
const notJudged = [];
const fly = () => D.state().fly;
const key = (k) => D.fly('key', { key: k });

await S.frames(3);
if (!D.state().world) return S.failed('no streamed city');
await S.until(() => D.state().world.booted, { sim: 90, label: 'grey world booted' });
if (!D.state().world.grey) return S.failed(`the world is not the grey test (state().world.grey ${D.state().world.grey}; query grey)`);
await key('F8');
await S.until(() => fly()?.on && fly().current, { sim: 3, label: 'F8 turns fly mode on' });
const names = fly().menu.names;
// P2-200: the grey world lists its own places (game/data/grey_fly_places.json): the CP flag, the ITO block and Cyber City
const want = [/^CP Central Park flag/, /^IT-01 ITO crossing/, /^Cyber City towers/].map((re) => names.find((n) => re.test(n)) || String(re));
for (const n of want) if (!names.includes(n)) problems.push(`${n} is not in the grey place list (${names.length} places)`);
if (problems.length) return S.failed(problems.join('; '), { names });

async function jumpTo(i) {
  let f = await key('M');
  const page = Math.floor(i / 10);
  for (let k = 0; k < 6 && f.menu.page !== page; k++) f = await key(f.menu.page < page ? 'Right' : 'Left');
  if (f.menu.page !== page) { problems.push(`could not turn the list to page ${page + 1}`); return null; }
  const load0 = PW ? PW.load() : null;
  await key(String((i % 10 + 1) % 10));
  try {
    await S.until(() => fly().lastJump?.name === names[i] && fly().loading === '', { sim: 20, label: `jump to ${names[i]}` });
  } catch (e) { problems.push(e.message); return null; }
  const j = fly().lastJump;
  const load = PW ? Math.max(load0 ?? 0, PW.load()) : null;
  const busy = PW && load > PW.config.quietLoad;
  if (!j.ready) problems.push(`${names[i]}: ring not ready after ${j.ms} ms`);
  else if (j.ms > LIMIT_MS && busy) notJudged.push(`${names[i]}: ${j.ms} ms at load ${load}`);
  else if (j.ms > LIMIT_MS) problems.push(`${names[i]}: ring ready after ${j.ms} ms (limit ${LIMIT_MS}${load != null ? `, load ${load}` : ''})`);
  const b = fly().world.lastBurst || {};
  return { ms: j.ms, ready: j.ready, tiles: fly().world.tiles, load, readMs: b.readMs != null ? Math.round(b.readMs) : null, frames: b.frames ?? null };
}

const out = { window: PW ? await PW.waitQuiet() : null, jumps: [] };
for (const n of [...want, ...want]) {
  const j = await jumpTo(names.indexOf(n));
  if (!j) continue;
  out.jumps.push({ name: n, ...j });
  S.log(`jump ${n}: ${j.ms} ms (reads done ${j.readMs} ms, ${j.frames} frames), ${j.tiles} tiles live, load ${j.load}`);
  await S.frames(5);
  await S.shot(`fly_grey_${n.toLowerCase().replace(/[^a-z]+/g, '_').replace(/_$/, '')}`);
}
out.notJudged = notJudged;
if (notJudged.length) S.log('NOT JUDGED (busy machine):', notJudged.join('; '));
S.log(JSON.stringify(out));
return problems.length ? S.failed(problems.join('; '), out) : S.ok(out);
