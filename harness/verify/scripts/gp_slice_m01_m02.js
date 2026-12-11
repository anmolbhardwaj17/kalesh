// P2-1141 (refine row R-199): the slice in one sitting, real inputs only. Scenario gp_slice_m01_m02 runs this script
// twice around a relaunch step (harness/bin/godotdriver.mjs, docs/GAME_HOOKS.md "Quit and continue (relaunch)"):
//   part m01  a new game at the auto stand (spawn pin pd01_auto_stand, 16:30, givers on): no save loaded, nothing
//             played; then the M01 play script (harness/verify/milestones/M01.js, beats unchanged, its shots named
//             slice_M01_<beat>, the pass card slice_m01_pass) to its pass card, and the save holds M01's best, fare and
//             the bag flag.
//   relaunch  the window close (the "quit" autosave), the game started again on the same save folder at the CP auto
//             stand at 19:30 (no save fixture): the play scene loads the profile (Continue).
//   part m02  the continue (slice_continue): the kept save loaded with M01 passed; then the M02 play script
//             (harness/verify/milestones/M02.js, beats unchanged: Chacha's phone text, the reply, the chase, the hide-out)
//             to its pass card (slice_m02_pass). state().progress then holds both bests, both fares and the bag flag.
// Each part logs its save digest; the relaunch summary (window.__relaunch) carries the digest before and after the quit.
const S = window.__sim;
const D = S.D;
const P = window.__scriptParams || {};
const part = String(P.part || '');
if (!['m01', 'm02'].includes(part)) return S.failed(`params.part must be m01 or m02 (got ${JSON.stringify(P.part)})`);
const st = () => D.state();
const pr = () => st().progress || {};
const digest = (p) => ({
  seq: p.seq, lead: p.lead, money: p.leads && p.leads.driver && p.leads.driver.money,
  ledger: p.leads && p.leads.driver && p.leads.driver.ledgerCount, lastLedger: p.leads && p.leads.driver && p.leads.driver.lastLedger,
  flags: [...(p.flagsSet || [])].sort(), missions: p.missions, lastLoad: p.lastLoad, lastSave: p.lastSave,
});
const problems = [];
await S.until(() => st().world && st().world.ready, { sim: 30, label: 'the city ring is attached' });
await S.until(() => pr().started, { sim: 10, label: 'the save started for the play scene' });

/** Runs a milestone play script as a helper; its shots get the slice names (`names` first, else slice_<name>). */
async function play(id, data, names) {
  const shoot = window.__shot;
  window.__shot = (name) => shoot(names[name] || `slice_${name}`);
  try {
    return await window.__runScript(`harness/verify/milestones/${id}.js`, {}, { data });
  } finally { window.__shot = shoot; }
}

if (part === 'm01') {
  const p0 = pr();
  const start = digest(p0);
  S.log('slice new game', start);
  if (!(p0.lastLoad && p0.lastLoad.missing)) problems.push(`not a new game: lastLoad ${JSON.stringify(p0.lastLoad)}`);
  if (Object.keys(p0.missions || {}).length) problems.push(`missions already played at the start: ${JSON.stringify(p0.missions)}`);
  if ((p0.flagsSet || []).length) problems.push(`flags already set at the start: ${p0.flagsSet}`);
  if (st().world.spawn && st().world.spawn.pin !== 'pd01_auto_stand') return S.failed(`started at ${JSON.stringify(st().world.spawn)}, not pd01_auto_stand`);
  const r = await play('M01', 'harness/data/fixtures/route_m01.json', { M01_pass: 'slice_m01_pass' });
  if (!r || r.ok !== true) return S.failed(`M01: ${r && r.reason}`, { start, m01: r && r.summary });
  await S.waitSim(1.0);
  const end = digest(pr());
  S.log('slice after M01', end);
  const m = end.missions && end.missions.M01;
  if (!(m && m.passes === 1 && m.bestS > 0)) problems.push(`no M01 best in the save: ${JSON.stringify(end.missions)}`);
  if (end.money !== start.money + 450) problems.push(`driver money ${start.money} -> ${end.money} (want the M01 fare, Rs 450)`);
  for (const f of ['mission_paid_m01', 'm01_done', 'm01_bag']) if (!end.flags.includes(f)) problems.push(`no flag ${f} after M01 (${end.flags})`);
  const summary = { part, start, end, m01: r.summary };
  return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
}

// part m02: the continue
const rl = window.__relaunch || null;
if (!rl) return S.failed('no relaunch summary (window.__relaunch): part m02 runs after a relaunch step');
const p1 = pr();
const cont = digest(p1);
S.log('slice continue', { cont, relaunch: { quitMs: rl.quitMs, readyMs: rl.readyMs, controlMs: rl.controlMs, load: rl.load, before: rl.before, after: rl.after } });
if (!(p1.lastLoad && p1.lastLoad.ok)) problems.push(`the continue loaded no save: ${JSON.stringify(p1.lastLoad)}`);
if (!(p1.missions && p1.missions.M01 && p1.missions.M01.passes === 1)) problems.push(`the continued save has no M01 pass: ${JSON.stringify(p1.missions)}`);
if (!(rl.quitSave && rl.quitSave.reason === 'quit')) problems.push(`the last save before the relaunch was not the quit autosave: ${JSON.stringify(rl.quitSave)}`);
if (p1.lastLoad && rl.quitSave && p1.lastLoad.seq !== rl.quitSave.seq) problems.push(`the continue loaded seq ${p1.lastLoad.seq}, the quit wrote seq ${rl.quitSave.seq}`);
await S.waitSim(1.0);
await S.shot('slice_continue');
if (problems.length) return S.failed(problems.join('; '), { part, cont });
const r = await play('M02', 'harness/data/fixtures/route_m02.json', { M02_pass: 'slice_m02_pass' });
if (!r || r.ok !== true) return S.failed(`M02: ${r && r.reason}`, { cont, m02: r && r.summary });
await S.waitSim(1.0);
const end = digest(pr());
S.log('slice after M02', end);
const ms = end.missions || {};
for (const id of ['M01', 'M02']) if (!(ms[id] && ms[id].passes >= 1 && ms[id].bestS > 0)) problems.push(`no ${id} best in the save: ${JSON.stringify(ms)}`);
for (const f of ['mission_paid_m01', 'mission_paid_m02', 'm01_bag', 'm01_done', 'm02_done']) if (!end.flags.includes(f)) problems.push(`no flag ${f} at the end (${end.flags})`);
if (end.money !== cont.money + 200) problems.push(`driver money ${cont.money} -> ${end.money} (want the M02 fare, Rs 200)`);
if (end.ledger !== cont.ledger + 1 || !(end.lastLedger && end.lastLedger.why === 'mission_m02')) problems.push(`the ledger has no M02 fare: ${end.ledger} entries, last ${JSON.stringify(end.lastLedger)}`);
const summary = { part, cont, end, relaunch: { quitMs: rl.quitMs, readyMs: rl.readyMs, controlMs: rl.controlMs, load: rl.load }, m02: r.summary };
return problems.length ? S.failed(problems.join('; '), summary) : S.ok(summary);
