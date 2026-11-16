// Rule registry (P2-124, system audit S9 and S10): the pure logic behind harness/bin/rules.mjs and the dashboard.
// The rule files (OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md, VERIFY.md, FIDELITY_BAR.md, STYLE_BIBLE.md, REELS.md,
// CINEMATOGRAPHY.md, and the checked parts of ROAD_RULES.md) stay the human text; harness/data/rules.json is what tools
// read: one row per rule with its class, its source lines, the check that enforces it and its status.
//
// How a row points at its source: `src` is a list of { file, line, anchor }. `anchor` is the start of the source line,
// normalised (norm()). A line is covered when an anchor of its file is a prefix of it, so an edited line shows as
// unmapped and its old anchor as stale: the registry must follow the rule files. `line` is for people; `relink`
// rewrites it from the anchor. A src may also be { ref } (an owner note or decision with no line in the rule files).
//
// Check ids (enforced_by), each must resolve:
//   scenario:<name>        a scenario of harness/verify/scenarios.json
//   script:<path>[#text]   a script in the repo (that contains text)
//   test:<path>[#text]     a test file (that contains text)
//   gate:<ID.name>         a bake gate id, quoted in tools/bake/**
//   auto:<name>            a scripted image check of the benchmark board (tools/benchmark/autocheck.mjs)
//   critic:<rule id>       a critic question: a registry row the board critic is given (board.by critic or auto:*)
// Status: enforced (enforced_by set and every id resolves), pending (task names the task that builds the check),
// not_enforced (nothing checks it; listed in red on the dashboard). Node built-ins only.
import fs from 'node:fs';
import path from 'node:path';

export const STATUSES = ['enforced', 'pending', 'not_enforced'];
export const CHECK_KINDS = ['scenario', 'script', 'test', 'gate', 'auto', 'critic'];
const BOARD_BY = /^(critic|view|not_board|auto:(cast|flat|speckle|flicker|sheen))$/;

// Lower case, markdown marks and list markers gone, one space. The anchor of a line is a prefix of this.
export function norm(line) {
  return String(line)
    .replace(/^\s*(?:[-*+]\s+|\d+[a-z]?\.\s+)/i, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s*\|\s*/g, ' | ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// The lines of a rule file that must each be a rule row or a listed non-rule: every line with text, except headings,
// fenced code, HTML comments, horizontal rules and the header and separator rows of tables.
export function ruleLines(text) {
  const lines = String(text).split('\n');
  const out = [];
  let fence = false, comment = false;
  const isSep = (l) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (/^```/.test(t)) { fence = !fence; continue; }
    if (fence) continue;
    if (comment) { if (t.includes('-->')) comment = false; continue; }
    if (t.startsWith('<!--')) { if (!t.includes('-->')) comment = true; continue; }
    if (!t || /^#{1,6}\s/.test(t) || /^(-{3,}|\*{3,})$/.test(t)) continue;
    if (t.startsWith('|') && (isSep(t) || (i + 1 < lines.length && isSep(lines[i + 1].trim())))) continue;
    out.push({ line: i + 1, text: raw, norm: norm(raw) });
  }
  return out;
}

// The shortest anchor (at least min characters, cut at a word end) that is a prefix of this line and of no other.
export function anchorFor(n, others, min = 40) {
  let len = Math.min(min, n.length);
  for (;;) {
    let cut = n.indexOf(' ', len);
    if (cut < 0) cut = n.length;
    const a = n.slice(0, cut);
    if (cut >= n.length || !others.some((o) => o !== n && o.startsWith(a))) return a;
    len = cut + 1;
  }
}

const srcList = (r) => (Array.isArray(r.src) ? r.src : []);

// Coverage of the rule files: every rule line mapped, every anchor finding exactly one line.
// files: [{ file, full }], texts: { file: text }. Rows: registry.rules and registry.notRules.
export function coverage(reg, texts) {
  const entries = [];
  for (const r of reg.rules || []) for (const s of srcList(r)) if (s.file) entries.push({ id: r.id, kind: 'rule', s });
  for (const r of reg.notRules || []) entries.push({ id: `not a rule (${r.why || '?'})`, kind: 'not', s: r });
  const perFile = [], unmapped = [], stale = [], ambiguous = [], drift = [];
  for (const f of reg.files || []) {
    const text = texts[f.file];
    if (text == null) { stale.push({ file: f.file, id: '(file)', anchor: '', why: 'file missing' }); continue; }
    const lines = ruleLines(text);
    const mine = entries.filter((e) => e.s.file === f.file);
    let mapped = 0;
    for (const l of lines) {
      const hit = mine.some((e) => e.s.anchor && l.norm.startsWith(e.s.anchor));
      if (hit) mapped++;
      else if (f.full) unmapped.push({ file: f.file, line: l.line, text: l.text.trim(), anchor: anchorFor(l.norm, lines.map((x) => x.norm)) });
    }
    for (const e of mine) {
      const hits = lines.filter((l) => e.s.anchor && l.norm.startsWith(e.s.anchor));
      if (!hits.length) stale.push({ file: f.file, id: e.id, line: e.s.line, anchor: e.s.anchor, why: 'anchor matches no line (the line was edited or removed)' });
      else if (hits.length > 1) ambiguous.push({ file: f.file, id: e.id, anchor: e.s.anchor, lines: hits.map((h) => h.line) });
      else if (hits[0].line !== e.s.line) drift.push({ file: f.file, id: e.id, from: e.s.line, to: hits[0].line });
    }
    perFile.push({ file: f.file, full: !!f.full, lines: lines.length, mapped, unmapped: f.full ? lines.length - mapped : null });
  }
  return { perFile, unmapped, stale, ambiguous, drift, ok: !unmapped.length && !stale.length && !ambiguous.length };
}

// Rewrite src line numbers from the anchors (after a rule file moved lines). Returns the number changed.
export function relink(reg, texts) {
  let n = 0;
  const fix = (s) => {
    if (!s.file || texts[s.file] == null) return;
    const hits = ruleLines(texts[s.file]).filter((l) => s.anchor && l.norm.startsWith(s.anchor));
    if (hits.length === 1 && hits[0].line !== s.line) { s.line = hits[0].line; n++; }
  };
  for (const r of reg.rules || []) for (const s of srcList(r)) fix(s);
  for (const s of reg.notRules || []) fix(s);
  return n;
}

// The default resolver of check ids, against a repo root.
export function makeResolver(root, reg) {
  const cache = new Map();
  const read = (rel) => { if (!cache.has(rel)) { try { cache.set(rel, fs.readFileSync(path.join(root, rel), 'utf8')); } catch { cache.set(rel, null); } } return cache.get(rel); };
  let scenarios = null, bakeText = null;
  const walk = (dir, out) => { let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; } for (const e of ents) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else if (/\.(ts|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(fs.readFileSync(p, 'utf8')); } return out; };
  const critic = new Set((reg?.rules || []).filter((r) => r.board && (r.board.by === 'critic' || /^auto:/.test(r.board.by))).map((r) => r.id));
  return (id) => {
    const m = /^([a-z]+):(.+)$/.exec(String(id || ''));
    if (!m) return { ok: false, why: 'not <kind>:<name>' };
    const [, kind, rest] = m;
    if (kind === 'scenario') {
      if (!scenarios) { const s = JSON.parse(read('harness/verify/scenarios.json') || '[]'); const a = Array.isArray(s) ? s : s.scenarios || Object.values(s); scenarios = new Set(a.map((x) => x.name)); }
      return scenarios.has(rest) ? { ok: true } : { ok: false, why: `no scenario ${rest} in harness/verify/scenarios.json` };
    }
    if (kind === 'script' || kind === 'test') {
      const [file, needle] = rest.split('#');
      if (kind === 'test' && !/\.test\.|(^|\/)tests?\//.test(file)) return { ok: false, why: `${file} is not a test file` };
      const t = read(file);
      if (t == null) return { ok: false, why: `no file ${file}` };
      if (needle && !t.includes(needle)) return { ok: false, why: `${file} does not contain "${needle}"` };
      return { ok: true };
    }
    if (kind === 'gate') {
      if (bakeText == null) bakeText = walk(path.join(root, 'tools', 'bake'), []).join('\n');
      return bakeText.includes(`'${rest}'`) || bakeText.includes(`"${rest}"`) ? { ok: true } : { ok: false, why: `no bake gate '${rest}' in tools/bake` };
    }
    if (kind === 'auto') {
      const t = read('tools/benchmark/autocheck.mjs') || '';
      return t.includes(`check: '${rest}'`) ? { ok: true } : { ok: false, why: `no check '${rest}' in tools/benchmark/autocheck.mjs` };
    }
    if (kind === 'critic') return critic.has(rest) ? { ok: true } : { ok: false, why: `no critic question ${rest} (a registry row with board.by critic or auto:*)` };
    return { ok: false, why: `unknown check kind ${kind} (one of ${CHECK_KINDS.join(', ')})` };
  };
}

// Validate the registry. resolve(id) -> { ok, why }; taskExists(id) -> bool. Returns a list of problems (empty = ok).
export function validate(reg, { resolve, taskExists = () => true, lines = null } = {}) {
  const errs = [];
  if (!reg || !Array.isArray(reg.rules)) return ['rules.json has no rules list'];
  const classes = new Set(Object.keys(reg.classes || {}));
  const files = new Set((reg.files || []).map((f) => f.file));
  const ids = new Set();
  for (const r of reg.rules) {
    const at = `rule ${r.id || '(no id)'}`;
    if (!r.id || !/^[a-z0-9_]+$/.test(r.id)) errs.push(`${at}: id must be lower case letters, digits and _`);
    if (ids.has(r.id)) errs.push(`${at}: id used twice`);
    ids.add(r.id);
    if (!r.text || typeof r.text !== 'string') errs.push(`${at}: no text`);
    if (!classes.has(r.class)) errs.push(`${at}: class ${r.class} is not in classes`);
    if (!STATUSES.includes(r.status)) errs.push(`${at}: status ${r.status} is not one of ${STATUSES.join(', ')}`);
    const src = srcList(r);
    if (!src.length) errs.push(`${at}: no src`);
    for (const s of src) {
      if (s.ref) continue;
      if (!s.file || !s.anchor || !(s.line > 0)) errs.push(`${at}: a src needs file, line and anchor (or ref)`);
      else if (!files.has(s.file)) errs.push(`${at}: src file ${s.file} is not in files`);
    }
    const by = Array.isArray(r.enforced_by) ? r.enforced_by : null;
    if (!by) errs.push(`${at}: enforced_by must be a list (empty when nothing checks it)`);
    for (const id of by || []) { const v = resolve(id); if (!v.ok) errs.push(`${at}: check ${id} does not resolve: ${v.why}`); }
    if (r.status === 'enforced' && !(by && by.length)) errs.push(`${at}: enforced with no check`);
    if (r.status === 'not_enforced' && by && by.length) errs.push(`${at}: not_enforced but has checks (${by.join(', ')}): it is enforced`);
    if (r.status === 'pending') {
      if (!/^P\d+[A-Z]?-\d+$/.test(r.task || '')) errs.push(`${at}: pending needs the task id that builds the check`);
      else if (!taskExists(r.task)) errs.push(`${at}: task ${r.task} is not in the backlog`);
    }
    if (r.last_caught != null && !(r.last_caught.date && r.last_caught.what)) errs.push(`${at}: last_caught needs date and what`);
    if (r.board) {
      if (!BOARD_BY.test(r.board.by || '')) errs.push(`${at}: board.by ${r.board.by} is not critic, view, not_board or auto:<check>`);
      if (lines && !lines.includes(r.board.line)) errs.push(`${at}: board.line ${r.board.line} is not a scorecard line`);
      if (r.board.by === 'not_board' && !r.board.instead) errs.push(`${at}: board not_board needs instead`);
    }
  }
  for (const n of reg.notRules || []) if (!n.file || !n.anchor || !n.why) errs.push(`not a rule at ${n.file}:${n.line}: needs file, line, anchor and why`);
  return errs;
}

export function counts(reg) {
  const by = (k) => { const o = {}; for (const r of reg.rules || []) { const v = typeof k === 'function' ? k(r) : r[k]; o[v] = (o[v] || 0) + 1; } return o; };
  const status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  Object.assign(status, by('status'));
  return { total: (reg.rules || []).length, status, byClass: by('class'), byFile: by((r) => { const s = srcList(r).find((x) => x.file); return s ? path.basename(s.file) : 'owner notes'; }) };
}

// The board critic's register (benchmark.mjs): the rows with a `board` entry, in the old benchmark_rules.json shape.
export function boardRules(reg) {
  return (reg.rules || []).filter((r) => r.board).map((r) => ({ id: r.id, line: r.board.line, by: r.board.by, text: r.text, ...(r.board.instead ? { instead: r.board.instead } : {}) }));
}

// What the dashboard shows: counts, and every rule nothing enforces yet (not_enforced first, then pending by task).
export function dashboardSummary(reg) {
  const c = counts(reg);
  const short = (s) => (s.length > 220 ? s.slice(0, 217).replace(/\s+\S*$/, '') + '...' : s);
  const row = (r) => { const s = srcList(r).find((x) => x.file); return { id: r.id, text: short(r.text), class: r.class, status: r.status, task: r.task || null, judgedBy: r.judged_by || null, src: s ? `${path.basename(s.file)}:${s.line}` : (srcList(r)[0]?.ref || '') }; };
  const open = (reg.rules || []).filter((r) => r.status !== 'enforced');
  open.sort((a, b) => (a.status === b.status ? String(a.task || '').localeCompare(String(b.task || '')) || a.class.localeCompare(b.class) : a.status === 'not_enforced' ? -1 : 1));
  const tasks = {};
  for (const r of open) if (r.status === 'pending') tasks[r.task] = (tasks[r.task] || 0) + 1;
  return { ...c, pendingByTask: tasks, open: open.map(row) };
}

// The file layout of rules.json: top level keys one per line, one rule (and one non-rule line) per line, so a diff
// shows which rule changed.
export function stringifyRegistry(reg) {
  const parts = [];
  for (const [k, v] of Object.entries(reg)) {
    let s;
    if ((k === 'rules' || k === 'notRules' || k === 'files') && Array.isArray(v)) s = v.length ? `[\n${v.map((x) => '    ' + JSON.stringify(x)).join(',\n')}\n  ]` : '[]';
    else if (k === 'classes' && v && typeof v === 'object') s = `{\n${Object.entries(v).map(([a, b]) => `    ${JSON.stringify(a)}: ${JSON.stringify(b)}`).join(',\n')}\n  }`;
    else s = JSON.stringify(v);
    parts.push(`  ${JSON.stringify(k)}: ${s}`);
  }
  return `{\n${parts.join(',\n')}\n}\n`;
}
