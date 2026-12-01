// Tripwires (P2-481, process review 2026-11-27 cut 7): a size or count limit that a test checks but that breaks
// nothing when crossed (a file over 600 lines, an agent file over its byte cap, a rule file line with no rules.json
// row, a fixed crowd band). Four of six red checkpoints in two days were these, not real breakage. A tripwire now
// warns instead of failing: the test prints `WARN tripwire <name>: <item>` and passes; behaviour tests stay hard.
//
// The warnings stay visible: npm test runs through testguard.mjs, which gives every test process the log file in
// KALESH_TRIPWIRE_LOG (one JSON line per warning; vitest tests through tripwire(), the Godot runner through
// Check.trip()), prints a summary after the run and writes harness/reports/tripwires.json for the dashboard.
// A test run outside testguard (one vitest file, GODOT_TEST_ONLY) only prints the WARN lines.
//
// Library: tripwire(name, breaches, opts), readLog(file), summaryLines(entries), writeReport(root, entries, opts),
// finishRun(logFile, root, opts). The tripwires and the hard checks that stay: docs/ARCHITECTURE.md "Tooling".
import fs from 'node:fs';
import path from 'node:path';

/** The environment variable that names the run's log file (set by testguard.mjs). */
export const LOG_ENV = 'KALESH_TRIPWIRE_LOG';
/** The report the dashboard reads, under the checkout root. */
export const REPORT_REL = 'harness/reports/tripwires.json';
/** The tripwires that exist (a name outside this list is refused, so a typo cannot hide a new one). */
export const NAMES = ['module_size_ts', 'module_size_gd', 'agent_file_bytes', 'rule_rows', 'crowd_counts'];

// The default warn writes to stderr itself: vitest 5 shows a passing test's console.warn lines only with --silent=false.
const stderrLine = (l) => process.stderr.write(`${l}\n`);

/**
 * Report breaches of one tripwire as warnings. breaches: strings (empty, null and undefined items are dropped).
 * Prints one `WARN tripwire <name>: <item>` line per breach through warn (stderr), and appends one JSON line per breach to
 * env[LOG_ENV] when that is set. Returns the kept breaches. Refuses (throws) an unknown name.
 */
export function tripwire(name, breaches, { env = process.env, warn = stderrLine, source = 'vitest' } = {}) {
  if (!NAMES.includes(name)) throw new Error(`tripwire: unknown name "${name}" (known: ${NAMES.join(', ')})`);
  const list = (breaches || []).filter((b) => b !== null && b !== undefined && String(b) !== '').map(String);
  for (const b of list) warn(`WARN tripwire ${name}: ${b}`);
  const file = env?.[LOG_ENV];
  if (file && list.length) fs.appendFileSync(file, list.map((item) => `${JSON.stringify({ name, item, source })}\n`).join(''));
  return list;
}

/** The warnings of a log file: [{ name, item, source }], bad lines skipped, repeats (same name and item) once. */
export function readLog(file) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const seen = new Set();
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e.name !== 'string' || typeof e.item !== 'string') continue;
    const key = `${e.name}\u0000${e.item}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name: e.name, item: e.item, source: typeof e.source === 'string' ? e.source : 'unknown' });
  }
  return out;
}

/** The lines testguard prints after a run. */
export function summaryLines(entries) {
  if (!entries.length) return ['[tripwire] no warnings'];
  return [
    `[tripwire] WARN ${entries.length} tripwire warning(s), not failures: fix them in a task of their own or raise the limit with a reason`,
    ...entries.map((e) => `  ${e.name} (${e.source}): ${e.item}`),
  ];
}

/** Writes harness/reports/tripwires.json under root: { at, count, warnings }. Returns its path. */
export function writeReport(root, entries, { at = new Date().toISOString() } = {}) {
  const file = path.join(root, REPORT_REL);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ at, count: entries.length, warnings: entries }, null, 2)}\n`);
  return file;
}

/** After a test run: read the log, print the summary, write the report, delete the log. Returns the entries. */
export function finishRun(logFile, root, { log = console.log, at } = {}) {
  const entries = readLog(logFile);
  for (const l of summaryLines(entries)) log(l);
  try { writeReport(root, entries, at ? { at } : {}); } catch (e) { log(`[tripwire] report not written: ${e.message}`); }
  try { fs.rmSync(logFile, { force: true }); } catch { /* gone */ }
  return entries;
}
