#!/usr/bin/env node
// P2-829 (RP-168): the frame line table. Reads the frame_line_* scenarios (harness/verify/scripts/frame_line.js) from
// one or more verify reports, prints a row per view and hour (GPU ms p95, game CPU ms p95, frame, draw calls,
// triangles, the load) and the CP trial share at cp_trial_front_10m (ms left under 10, 12 and 14 ms, draw calls left),
// the light calibration's cost where both runs exist, and writes harness/reports/perf/frame_line_2026-12.json.
// Logic in frameline_lib.mjs (tested). Measures only: a line change is the owner's call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, cliArgs, readJSON, writeJSON } from './lib.mjs';
import { FRAME_LINE_DEFAULTS, compareRows, compareText, lightCalDelta, markLoad, rowText, rowsOf, shareOf, shareText } from './frameline_lib.mjs';

const USAGE = `node harness/bin/frameline.mjs [--from <verify report json>[,<more>]] [--out <json>] [--view cp_trial_front_10m] [--against <table json>]
  --from  verify reports holding frame_line_* scenarios (default harness/reports/latest.json); of two rows for the same
          view and run, the one taken at the lower load is kept (the other is listed under replaced)
  --out   default harness/reports/perf/frame_line_2026-12.json
  --view  the CP trial view whose share is printed (default cp_trial_front_10m)
  --against  an earlier frame line table (this tool's json, e.g. the loaded P2-829 one): prints each row beside it with
          the change (now minus before) and both loads, and keeps the comparison under "against" (P2-1006)`;

const args = cliArgs(process.argv.slice(2), ['from', 'out', 'view', 'against', 'help'], USAGE);
if (args.help) { console.log(USAGE); process.exit(0); }
const froms = String(args.from || 'harness/reports/latest.json').split(',').map((f) => path.resolve(ROOT, f.trim()));
const byKey = new Map();
const replaced = [];
const sources = [];
for (const f of froms) {
  if (!fs.existsSync(f)) { console.log(`no verify report at ${f}`); process.exit(2); }
  const rep = readJSON(f);
  const names = Object.keys(rep.scenarios || {}).filter((n) => n.startsWith('frame_line'));
  sources.push({ file: path.relative(ROOT, f), commit: rep.commit || null, at: rep.finishedAt || rep.startedAt || rep.at || null, scenarios: names, ok: Object.fromEntries(names.map((n) => [n, rep.scenarios[n].ok !== false])), consoleErrors: Object.fromEntries(names.map((n) => [n, (rep.scenarios[n].errors || rep.scenarios[n].consoleErrors || []).length])) });
  for (const n of names) for (const r of rowsOf(n, rep.scenarios[n])) {
    const k = `${r.view}|${r.tag}`;
    const old = byKey.get(k);
    if (old && !((r.loadMax ?? Infinity) < (old.loadMax ?? Infinity))) { replaced.push({ ...r, source: path.relative(ROOT, f) }); continue; }
    if (old) replaced.push(old);
    byKey.set(k, { ...r, source: path.relative(ROOT, f) });
  }
}
const rows = markLoad([...byKey.values()], FRAME_LINE_DEFAULTS.compareLoad);
if (!rows.length) { console.log('no frame_line_* rows in the reports'); process.exit(2); }
const view = args.view || 'cp_trial_front_10m';
let against = null;
if (args.against) {
  const af = path.resolve(ROOT, String(args.against));
  if (!fs.existsSync(af)) { console.log(`no frame line table at ${af}\n\n${USAGE}`); process.exit(2); }
  const old = readJSON(af);
  if (!Array.isArray(old?.rows)) { console.log(`${af} has no rows: not a frame line table\n\n${USAGE}`); process.exit(2); }
  against = { file: path.relative(ROOT, af), written: old.meta?.written || null, rows: compareRows(old.rows, rows) };
}
const shares = rows.filter((r) => r.view === view).map((r) => shareOf(r));
const cal = lightCalDelta(rows);
const out = {
  _doc: 'P2-829 (RP-168): the frame line measure. frame = max(GPU cost p95 by the ballast method, game CPU p95 from the CPU split without the harness forced draw). loaded: the window load went over the compare limit (knowledge world-runtime P2-770: compare only at load 4 or less); its numbers stand but are not a quiet number. share: ms left under the 10 ms warn, the 12 ms fail line and a possible 14 ms line, and draw calls left under 2,500 warn and 3,500 fail, for the CP kit, roofs and contact sets. Measures only; a line change is the owner\'s call.',
  meta: { written: new Date().toISOString(), host: { cores: os.cpus().length, loadNow: os.loadavg().map((v) => Math.round(v * 100) / 100) }, perfScenarios: [...new Set(rows.map((r) => r.scenario))], script: 'harness/verify/scripts/frame_line.js', sources, compareLoad: FRAME_LINE_DEFAULTS.compareLoad, lines: FRAME_LINE_DEFAULTS.lines, calls: FRAME_LINE_DEFAULTS.calls },
  rows, cpShare: { view, rows: shares }, lightCal: cal, replaced, ...(against ? { against } : {}),
};
const outFile = path.resolve(ROOT, args.out || 'harness/reports/perf/frame_line_2026-12.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
writeJSON(outFile, out);
console.log(`FRAME LINE TABLE (${rows.length} rows; frame = max(gpu, game cpu); compare limit load ${FRAME_LINE_DEFAULTS.compareLoad})`);
for (const r of rows) console.log(`  ${rowText(r)}`);
console.log(`CP SHARE at ${view} (what the kit, roofs and contact sets may spend):`);
for (const s of shares) console.log(`  ${shareText(s)}`);
if (cal.length) {
  console.log('LIGHT CAL cost (with minus without --light-cal):');
  for (const c of cal) console.log(`  ${c.view} at ${c.hour}: gpu ${c.gpuP95Ms} ms, cpu ${c.cpuP95Ms} ms, frame ${c.frameP95Ms} ms, ${c.drawCalls} calls, ${c.triangles} tris; loads ${c.loads.join(' / ')}`);
}
if (against) {
  console.log(`BESIDE ${against.file} (before -> now, change now minus before):`);
  for (const c of against.rows) console.log(`  ${compareText(c)}`);
}
console.log(`written ${path.relative(ROOT, outFile)}`);
