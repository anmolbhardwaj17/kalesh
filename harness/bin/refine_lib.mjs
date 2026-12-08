// Refine register (P2-1078, flow reset 2026-12-09 3.2). Pure logic; task.mjs reads and writes it. Node built-ins only.
//
// One list of what is left to refine: builder leftovers, reader rows, owner notes that are not a breakage, cost lines, faults
// we find ourselves. No follow-up tasks. Data in harness/state/refine.json (a state tree file, statestore.mjs), written only by
// task.mjs; the page harness/design/REFINE.md is written from it on every change (renderPage) and is never edited by hand.
//
// A row: { id: 'R-n', date: 'YYYY-MM-DD', source, system, class, sev, where, what, from, state, closed? }.
//   sev:    car (seen from a car at speed), 10m (on foot at 10 m), 3m (hero bar only), perf (a cost line, judged in the window),
//           check (a check or tool is wrong; the player sees nothing).
//   source: owner (with the inbox id in from), self, reader (look-dev reader), window (the window run).
//   state:  open or closed (closed: { at, by, note }).
// Class fix (3.3): two open rows of one class in one system make classesDue name it; one fix in the shared system closes both.

export const SEVS = ['car', '10m', '3m', 'perf', 'check'];
export const SOURCES = ['owner', 'self', 'reader', 'window'];
export const STATES = ['open', 'closed'];
export const PAGE_REL = 'harness/design/REFINE.md';

export const REFINE_USAGE = `  refine add "sev|system|where|what" [--class c] [--source owner|self|reader|window] [--from <task or inbox id>] [--msg <inbox id>]
  refine add --sev <sev> --system <s> --where <w> --what "..." [--class c] [--source ...] [--from <id>] [--msg <inbox id>]
                                  Add one row to the refine register (harness/state/refine.json; P2-1078). sev: ${SEVS.join(', ')}.
                                  A 5 part row "sev|system|class|where|what" also sets the class. --msg sets from and source owner
  refine list [--system s] [--sev x] [--class c] [--all] [--json]
                                  Open rows (--all adds closed ones), sorted by sev then id
  refine close R-n --by <task id> [--note "..."]   Close a row: the task that fixed it
  refine classes                  Every system with 2 or more open rows of one class: 'class fix due' (flow reset 3.3)
  refine page                     Write harness/design/REFINE.md from the state; prints the row count of both
  refine import <page.md>         Add the R-n rows of a hand-kept page that the state lacks (same id kept)
                                  A wrong subcommand or flag prints this block and exits 2`;

/** Flags each subcommand reads (without --). */
export const SUB_FLAGS = {
  add: ['sev', 'system', 'where', 'what', 'class', 'source', 'from', 'msg'],
  list: ['system', 'sev', 'class', 'all', 'json'],
  close: ['by', 'note'],
  classes: ['json'],
  page: [],
  import: [],
};
/** Positional words after `refine <sub>` each subcommand takes. */
const SUB_POSITIONALS = { add: [0, 1], list: [0, 0], close: [1, 1], classes: [0, 0], page: [0, 0], import: [1, 1] };

/**
 * The usage check of `task.mjs refine ...` before any state is opened. args from lib.parseArgs. Returns null to go on, or
 * { exit, text }: exit 0 with the usage for --help, exit 2 with the usage for a wrong subcommand, flag or word count.
 */
export function refineUsageError(args) {
  const sub = args._[1];
  if (args.help !== undefined || sub === 'help' || sub === '--help') return { exit: 0, text: REFINE_USAGE };
  if (sub === undefined) return { exit: 2, text: `refine: which subcommand? (${Object.keys(SUB_FLAGS).join(', ')})\n${REFINE_USAGE}` };
  if (!SUB_FLAGS[sub]) return { exit: 2, text: `refine: unknown subcommand ${sub}\n${REFINE_USAGE}` };
  const bad = Object.keys(args).filter((k) => k !== '_' && !SUB_FLAGS[sub].includes(k)).map((k) => `--${k}`);
  if (bad.length) return { exit: 2, text: `refine ${sub}: unknown ${bad.join(' ')}\n${REFINE_USAGE}` };
  const n = args._.length - 2; const [lo, hi] = SUB_POSITIONALS[sub];
  if (n < lo || n > hi) return { exit: 2, text: `refine ${sub}: ${n < lo ? 'missing an argument' : `unknown ${args._.slice(2 + hi).join(' ')}`}\n${REFINE_USAGE}` };
  if (sub === 'close' && args.by === undefined) return { exit: 2, text: `refine close: --by <task id> is required (the task that fixed it)\n${REFINE_USAGE}` };
  const empty = SUB_FLAGS[sub].filter((k) => args[k] === true && !['all', 'json'].includes(k));
  if (empty.length) return { exit: 2, text: `refine ${sub}: ${empty.map((k) => `--${k}`).join(' ')} needs a value\n${REFINE_USAGE}` };
  return null;
}

export const emptyRegister = () => ({ rows: [], notes: [] });
export const rowsOf = (data) => (Array.isArray(data?.rows) ? data.rows : []);
export const openRows = (data) => rowsOf(data).filter((r) => r.state === 'open');
const num = (id) => Number(String(id).replace(/^R-/, ''));

/** Next id: R-001, R-002, ... (never reused; three digits at least). */
export function nextId(data) {
  const n = rowsOf(data).map((r) => num(r.id)).filter(Number.isFinite);
  return `R-${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`;
}

const val = (v) => (v === undefined || v === null || v === true ? '' : String(v).replace(/\s+/g, ' ').trim());

/**
 * "sev|system|where|what" or "sev|system|class|where|what" to fields. Returns { sev, system, class, where, what } or { error }.
 * A | inside the text cannot be told apart from a separator: use refine add with flags for that.
 */
export function parseRowSpec(spec) {
  const parts = String(spec ?? '').split('|').map((s) => s.trim());
  if (parts.length === 4) { const [sev, system, where, what] = parts; return { sev, system, class: '', where, what }; }
  if (parts.length === 5) { const [sev, system, cls, where, what] = parts; return { sev, system, class: cls, where, what }; }
  return { error: `a refine row is "sev|system|where|what" (or "sev|system|class|where|what"), got ${parts.length} part${parts.length === 1 ? '' : 's'}: ${spec}` };
}

/** Checks the fields of a new row. Returns an error string or null. */
export function rowError(f) {
  if (!SEVS.includes(val(f.sev))) return `sev must be one of ${SEVS.join(', ')} (got "${val(f.sev)}")`;
  if (!SOURCES.includes(val(f.source))) return `source must be one of ${SOURCES.join(', ')} (got "${val(f.source)}")`;
  for (const k of ['system', 'where', 'what']) if (!val(f[k])) return `a refine row needs ${k}`;
  return null;
}

/** Adds a row. at: ISO time (its day is the row date). Returns { data, row } or { error }. */
export function addRow(data, f, { at }) {
  const fields = { ...f, source: val(f.source) || 'self' };
  const err = rowError(fields);
  if (err) return { error: err };
  const row = { id: nextId(data), date: String(at).slice(0, 10), source: fields.source, system: val(fields.system), class: val(fields.class), sev: val(fields.sev), where: val(fields.where), what: val(fields.what), from: val(fields.from), state: 'open' };
  return { data: { ...emptyRegister(), ...data, rows: [...rowsOf(data), row] }, row };
}

/** Closes an open row: the task (or rule) that fixed it. Returns { data, row } or { error }. */
export function closeRow(data, id, { by, note, at }) {
  const row = rowsOf(data).find((r) => r.id === id);
  if (!row) return { error: `no refine row ${id}` };
  if (row.state !== 'open') return { error: `${id} is already ${row.state}` };
  if (!val(by)) return { error: `refine close ${id} needs --by <task id>: the task that fixed it` };
  const closed = { ...row, state: 'closed', closed: { at, by: val(by), ...(val(note) ? { note: val(note) } : {}) } };
  return { data: { ...data, rows: rowsOf(data).map((r) => (r.id === id ? closed : r)) }, row: closed };
}

const sevRank = (s) => { const i = SEVS.indexOf(s); return i < 0 ? SEVS.length : i; };
const byId = (a, b) => num(a.id) - num(b.id);
const bySevThenId = (a, b) => sevRank(a.sev) - sevRank(b.sev) || byId(a, b);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/** The classes of a row: "tone, wear" is two. */
export const classesOf = (r) => String(r.class || '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);

/** Rows filtered by system, sev and class (case-insensitive), open only unless all; sorted by sev, then id. */
export function listRows(data, { system, sev, cls, all = false } = {}) {
  return rowsOf(data)
    .filter((r) => all || r.state === 'open')
    .filter((r) => !val(system) || same(r.system, system))
    .filter((r) => !val(sev) || same(r.sev, sev))
    .filter((r) => !val(cls) || classesOf(r).includes(val(cls).toLowerCase()))
    .sort(bySevThenId);
}

/** { total, bySev: { car: n, ... } } of the open rows. */
export function openCounts(data) {
  const bySev = Object.fromEntries(SEVS.map((s) => [s, 0]));
  for (const r of openRows(data)) bySev[r.sev] = (bySev[r.sev] || 0) + 1;
  return { total: openRows(data).length, bySev };
}

/** Every (system, class) with 2 or more open rows: [{ system, class, ids }], by system then class. */
export function classesDue(data) {
  const groups = new Map();
  for (const r of openRows(data)) for (const c of classesOf(r)) {
    const k = `${r.system.toLowerCase()}\u0000${c}`;
    if (!groups.has(k)) groups.set(k, { system: r.system, class: c, ids: [] });
    groups.get(k).ids.push(r.id);
  }
  return [...groups.values()].filter((g) => g.ids.length >= 2).sort((a, b) => a.system.localeCompare(b.system) || a.class.localeCompare(b.class));
}

/** The one status line: 'refine: N open (car a, 10m b, ...)', plus the class fixes due. */
export function statusLine(data) {
  const c = openCounts(data);
  const due = classesDue(data);
  return `refine: ${c.total} open (${SEVS.map((s) => `${s} ${c.bySev[s]}`).join(', ')})${due.length ? `  class fix due: ${due.map((d) => `${d.system}/${d.class}`).join(', ')}  -> run: node harness/bin/task.mjs refine classes` : ''}`;
}

/** One line per class fix due, or a line saying there is none. */
export function classesText(data) {
  const due = classesDue(data);
  if (!due.length) return 'No class fix due: no system has 2 open rows of one class.';
  return due.map((d) => `${d.system}: class "${d.class}", ${d.ids.length} open rows (${d.ids.join(', ')})  class fix due`).join('\n');
}

/** One line of a row for list output. */
export function rowLine(r) {
  return `${r.id} [${r.sev}] ${r.system}${r.class ? ` / ${r.class}` : ''}  ${r.where}: ${r.what}${r.from ? `  (from ${r.from})` : ''}${r.state !== 'open' ? `  [${r.state}${r.closed ? ` ${String(r.closed.at).slice(0, 10)} by ${r.closed.by}${r.closed.note ? `: ${r.closed.note}` : ''}` : ''}]` : ''}`;
}

// ---- the page ----
const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim() || '-';
const day = (iso) => String(iso || '').slice(5, 10);
const HEAD = ['Id', 'Date', 'Source', 'System', 'Class', 'Sev', 'Where', 'What', 'From'];
const rowCells = (r) => [r.id, day(r.date), r.source, r.system, r.class, r.sev, r.where, r.what, r.from];
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((cells) => `| ${cells.map(cell).join(' | ')} |`)].join('\n');

/** The page harness/design/REFINE.md, written from the register alone. */
export function renderPage(data) {
  const open = openRows(data).sort(byId);
  const closed = rowsOf(data).filter((r) => r.state !== 'open').sort(byId);
  const c = openCounts(data);
  const due = classesDue(data);
  const systems = new Map();
  for (const r of open) systems.set(r.system, [...(systems.get(r.system) || []), r]);
  const sysLines = [...systems.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([s, rs]) => `- ${s}: ${rs.length} (${SEVS.filter((v) => rs.some((r) => r.sev === v)).map((v) => `${v} ${rs.filter((r) => r.sev === v).length}`).join(', ')})`);
  const notes = Array.isArray(data?.notes) ? data.notes : [];
  return [
    '# Refine register',
    '',
    'Written by `node harness/bin/task.mjs` from `harness/state/refine.json` (P2-1078). Do not edit this page by hand: every `task.mjs done --refine`, `refine add`, `refine close` and `refine page` writes it again. Flow reset: `harness/design/audits/2026-12-09_FLOW_RESET.md` 3.2.',
    '',
    `Rows: ${rowsOf(data).length} (open ${open.length}, closed ${closed.length}). Open by sev: ${SEVS.map((s) => `${s} ${c.bySev[s]}`).join(', ')}.`,
    '',
    '## How to use it',
    '',
    '- One row per fault. No follow-up tasks. Add: `task.mjs done <id> --summary "..." --refine "sev|system|where|what"` (repeat the flag), or `task.mjs refine add "sev|system|where|what" --source owner --msg <inbox id>`. Close: `task.mjs refine close R-n --by <task id>`.',
    '- **sev**: `car` (seen from a car at speed), `10m` (on foot at 10 m), `3m` (hero bar only), `perf` (a cost line, judged only in the window), `check` (a check or tool is wrong, the player sees nothing). A crash, a console error or a feature that does not do its job is never a row: it fails the task or is a priority 1 bug.',
    '- **source**: `owner` (his note, with the inbox id), `self` (builder, orchestrator, district check), `reader` (look-dev reader), `window` (the window run).',
    '- **Refine pass**: one task per system, up to 5 rows, sorted car, 10m, 3m (`task.mjs refine list --system <s>`). After each world milestone and after each owner playtest.',
    '- **Class fix**: two open rows of one class in one system get one fix in the shared system with a test that fails on any instance (`task.mjs refine classes`).',
    '- `3m` rows wait for that area\'s refinement. `perf` rows wait for the window.',
    '',
    '## Class fix due',
    '',
    ...(due.length ? due.map((d) => `- ${d.system}: class "${d.class}", rows ${d.ids.join(', ')}`) : ['None: no system has 2 open rows of one class.']),
    '',
    '## Open rows by system',
    '',
    ...(sysLines.length ? sysLines : ['None.']),
    '',
    `## Open rows (${open.length})`,
    '',
    table(HEAD, open.map(rowCells)),
    '',
    `## Closed rows (${closed.length})`,
    '',
    table([...HEAD, 'Closed'], closed.map((r) => [...rowCells(r), r.closed ? `${day(r.closed.at)} by ${r.closed.by}${r.closed.note ? `: ${r.closed.note}` : ''}` : r.state])),
    ...(notes.length ? ['', '## Notes', '', ...notes.map((n) => `- ${n}`)] : []),
    '',
  ].join('\n');
}

/** Splits one markdown table line into cells (honours \|). */
export function splitCells(line) {
  const s = String(line).trim().replace(/^\|/, '').replace(/\|$/, '');
  const out = []; let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (s[i] === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += s[i];
  }
  out.push(cur.trim());
  return out;
}

/** The R-n table lines of a page: { open, closed, total } (a row is closed when its table has the Closed column). */
export function countPageRows(md) {
  let open = 0, closed = 0;
  for (const line of String(md).split('\n')) {
    if (!/^\|\s*R-\d+\s*\|/.test(line)) continue;
    if (splitCells(line).length >= 10) closed++; else open++;
  }
  return { open, closed, total: open + closed };
}

/**
 * The R-n rows of a page (the hand-kept page before P2-1078 or one this tool wrote). MM-DD dates take `year`. A cell '-' is
 * empty. A closed row keeps its Closed text as closed.note. Returns rows in page order.
 */
export function parsePage(md, { year = '2026' } = {}) {
  const rows = [];
  for (const line of String(md).split('\n')) {
    if (!/^\|\s*R-\d+\s*\|/.test(line)) continue;
    const c = splitCells(line).map((x) => (x === '-' ? '' : x));
    const [id, date, source, system, cls, sev, where, what, from, closedText] = c;
    const iso = /^\d{2}-\d{2}$/.test(date) ? `${year}-${date}` : date;
    const row = { id, date: iso, source, system, class: cls, sev, where, what, from, state: c.length >= 10 ? 'closed' : 'open' };
    if (row.state === 'closed') {
      const m = /^(?:closed\s+)?(\d{2}-\d{2})(?:\s+by\s+([^:]+))?:?\s*(.*)$/.exec(closedText || '');
      row.closed = m ? { at: `${year}-${m[1]}`, by: (m[2] || '').trim() || 'orchestrator', ...(m[3] ? { note: m[3].trim() } : {}) } : { at: iso, by: 'unknown', note: closedText || '' };
    }
    rows.push(row);
  }
  return rows;
}

/** Adds the page rows whose id the register lacks (ids kept). Returns { data, added }. */
export function importRows(data, pageRows) {
  const have = new Set(rowsOf(data).map((r) => r.id));
  const added = pageRows.filter((r) => !have.has(r.id));
  return { data: { ...emptyRegister(), ...data, rows: [...rowsOf(data), ...added].sort(byId) }, added };
}

/**
 * The --refine values of argv (repeatable; parseArgs would join repeats with '|', which is the row separator, so they are read
 * here). Returns { specs } or { error } for a --refine with no value.
 */
export function refineSpecsFromArgv(argv) {
  const specs = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--refine=')) { specs.push(a.slice('--refine='.length)); continue; }
    if (a !== '--refine') continue;
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) return { error: '--refine needs a row: --refine "sev|system|where|what"' };
    specs.push(v); i++;
  }
  return { specs };
}
