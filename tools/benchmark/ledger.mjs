// The complaint ledger (P2-133, system audit S11): every owner look complaint with its class, its permanent board views,
// its rule registry row and the check that should have caught it; inbox coverage, repeats per class per week, the bug a
// new complaint opens on its check, the caught state from the safeguard replay, and the permanent views a task's changed
// files re-shoot inside its one verify --quick (capped at the owner's 5 minutes). Pure: data in, data out; the CLI is
// harness/bin/ledger.mjs, the data is harness/data/benchmark_complaints.json.
import { changedViews, globToRe, replayMatch } from './board.mjs';

/** The ledger classes: the rules.json classes marked [ledger] plus the three look classes of the registry that owner
 * complaints also fall in (decision 2026-11-17, P2-133). */
export const LEDGER_CLASSES = ['not_from_photos', 'flat_surface', 'toy_prop', 'light_logic', 'too_clean', 'empty', 'half_done', 'floating', 'z_fighting', 'clone_pattern', 'wrong_district', 'wrong_scale', 'close_detail', 'reel', 'urban_logic', 'people', 'look_style'];
/** What an inbox message of the range is when it is not a look complaint. */
export const TRIAGE_KINDS = {
  map: 'map data, the inspector or the map design (map repair rules and the grey test)',
  process: 'agents, shells, limits, builders, PRs, the dashboard, status',
  cards: 'asset cards, uploads and their review',
  request: 'a new feature or content (a task or a held item)',
  question: 'a question, answered in the reply',
  general: 'a standing quality demand with no frame (a rule registry row)',
  reel_plan: 'reel planning and taste, not a complaint about a cut',
  bug: 'a function bug, not a look',
};
const ID_RE = /mm[a-z0-9]{6,}/g;
export const inboxIds = (s) => String(s || '').match(ID_RE) || [];

/** The local date (YYYY-MM-DD) of an ISO time at a UTC offset in minutes. */
export function localDate(ts, offsetMin = 0) {
  return new Date(Date.parse(ts) + offsetMin * 60000).toISOString().slice(0, 10);
}

/** ISO week of a YYYY-MM-DD date (weeks start on Monday): "2026-W46". */
export function isoWeek(date) {
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`bad date ${date}`);
  const day = (d.getUTCDay() + 6) % 7; // Monday 0
  d.setUTCDate(d.getUTCDate() - day + 3); // the Thursday of this week decides the year
  const y = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

const ruleMap = (rules) => new Map(((rules && rules.rules) || []).map((r) => [r.id, r]));

/** Problems with the ledger itself: classes, views, rules, triage kinds, held items. Empty when it is sound. */
export function checkLedger(ledger, { board, rules } = {}) {
  const out = [];
  const views = new Set(((board && board.views) || []).map((v) => v.id));
  const R = ruleMap(rules);
  const seen = new Set();
  for (const c of ledger.complaints || []) {
    const at = c.id || '(no id)';
    if (!c.id) out.push('a complaint has no id');
    if (seen.has(c.id)) out.push(`${at}: duplicate id`);
    seen.add(c.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(c.date || ''))) out.push(`${at}: date must be YYYY-MM-DD`);
    if (!c.said) out.push(`${at}: no owner words (said)`);
    if (!LEDGER_CLASSES.includes(c.class)) out.push(`${at}: class ${c.class} is not a ledger class`);
    if (c.class === 'reel') {
      if (!c.reel) out.push(`${at}: a reel complaint names the cut it is about (reel)`);
    } else {
      if (!(c.views || []).length) out.push(`${at}: no permanent view`);
      for (const v of c.views || []) if (board && !views.has(v)) out.push(`${at}: view ${v} is not a board view`);
    }
    if (!c.rule) out.push(`${at}: no rule registry row`);
    else if (rules && !R.has(c.rule)) out.push(`${at}: rule ${c.rule} is not in rules.json`);
    for (const k of c.check || []) if (!/^(auto|critic|scenario|script|test|gate):/.test(k)) out.push(`${at}: check ${k} is not a check id (auto:, critic:, scenario:, script:, test:, gate:)`);
  }
  for (const [id, v] of Object.entries(ledger.triage || {})) {
    const kind = String(v).split(':')[0];
    if (!(kind in TRIAGE_KINDS)) out.push(`triage ${id}: kind ${kind} is not one of ${Object.keys(TRIAGE_KINDS).join(', ')}`);
  }
  const ids = new Set((ledger.complaints || []).map((c) => c.id));
  // P2-134: owner notes triaged `known` (task.mjs inbox-ack --triage known): evidence on a class the ledger already has.
  const evSeen = new Set();
  (ledger.evidence || []).forEach((e, i) => {
    const at = `evidence ${e.inbox || `#${i + 1}`}`;
    if (!inboxIds(e.inbox).length) out.push(`${at}: no inbox id`);
    if (evSeen.has(e.inbox)) out.push(`${at}: duplicate inbox id`);
    evSeen.add(e.inbox);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.date || ''))) out.push(`${at}: date must be YYYY-MM-DD`);
    if (!LEDGER_CLASSES.includes(e.class)) out.push(`${at}: class ${e.class} is not a ledger class`);
    if (e.complaint && !ids.has(e.complaint)) out.push(`${at}: complaint ${e.complaint} is not in the ledger`);
  });
  for (const [task, h] of Object.entries(ledger.held || {})) {
    if (task.startsWith('_')) continue;
    if (!(h.items || []).length) out.push(`held ${task}: no items`);
    (h.items || []).forEach((it, i) => {
      const at = `held ${task} item ${i + 1}`;
      if (!LEDGER_CLASSES.includes(it.class)) out.push(`${at}: class ${it.class} is not a ledger class`);
      if (!(it.views || []).length) out.push(`${at}: no permanent view`);
      for (const v of it.views || []) if (board && !views.has(v)) out.push(`${at}: view ${v} is not a board view`);
      if (it.complaint && !ids.has(it.complaint)) out.push(`${at}: complaint ${it.complaint} is not in the ledger`);
      if (it.rule && rules && !R.has(it.rule)) out.push(`${at}: rule ${it.rule} is not in rules.json`);
    });
  }
  return out;
}

/** Inbox coverage for the ledger range: every owner message of those days is a complaint (its source or an echo in
 * `also`), a notView, or triaged. Returns the counts and the ids that are none of these (`missing`). */
export function coverage({ inbox, ledger }) {
  const r = ledger.ledger?.range || {};
  const off = Number(r.utcOffsetMin || 0);
  const inRange = (inbox || []).filter((m) => { const d = localDate(m.ts, off); return d >= r.from && d <= r.to; });
  const asComplaint = new Set();
  for (const c of ledger.complaints || []) for (const id of [...inboxIds(c.inbox), ...(c.also || [])]) asComplaint.add(id);
  for (const e of ledger.evidence || []) for (const id of inboxIds(e.inbox)) asComplaint.add(id);
  const asNotView = new Set((ledger.notViews || []).flatMap((n) => inboxIds(n.inbox)));
  const triaged = new Set(Object.keys(ledger.triage || {}));
  const byKind = {};
  const missing = [];
  let complaints = 0; let notViews = 0;
  for (const m of inRange) {
    if (asComplaint.has(m.id)) complaints++;
    else if (asNotView.has(m.id)) notViews++;
    else if (triaged.has(m.id)) { const k = String(ledger.triage[m.id]).split(':')[0]; byKind[k] = (byKind[k] || 0) + 1; } else missing.push(m.id);
  }
  const known = new Set(inRange.map((m) => m.id));
  const stale = [...triaged].filter((id) => !known.has(id));
  return { range: `${r.from} to ${r.to}`, messages: inRange.length, complaints, notViews, triaged: byKind, missing, stale };
}

/** Repeats per class per week. A complaint is a repeat when an earlier complaint (by date, then ledger order) is in the
 * same class: the class came back. The first ever complaint of a class is not a repeat. `evidence` (P2-134: notes triaged
 * known, { inbox, date, class }) counts like complaints, after the complaints of its day. */
export function repeats(complaints, evidence = []) {
  const ev = (evidence || []).map((e) => ({ id: e.inbox, date: e.date, class: e.class }));
  const order = [...(complaints || []), ...ev].map((c, i) => ({ c, i })).sort((a, b) => String(a.c.date).localeCompare(String(b.c.date)) || a.i - b.i);
  const seen = new Set();
  const table = {};
  const weeks = new Set();
  const total = {};
  for (const { c } of order) {
    const w = isoWeek(c.date);
    weeks.add(w);
    const row = (table[c.class] ||= {});
    const cell = (row[w] ||= { complaints: 0, repeats: 0, ids: [] });
    cell.complaints++;
    cell.ids.push(c.id);
    if (seen.has(c.class)) { cell.repeats++; total[w] = (total[w] || 0) + 1; } else total[w] = total[w] || 0;
    seen.add(c.class);
  }
  return { weeks: [...weeks].sort(), classes: table, total };
}

/** The enforced checks that should have caught a complaint: its own rule when that row is enforced (the complaint's
 * `check` list narrows it), else every enforced critic or image check of its class. [] when there is none. */
export function enforcedChecks(c, rules) {
  const R = ruleMap(rules);
  const own = R.get(c.rule);
  if (own && own.status === 'enforced' && (own.enforced_by || []).length) {
    const narrowed = c.check?.length ? own.enforced_by.filter((k) => c.check.includes(k)) : [];
    return [{ rule: own.id, checks: narrowed.length ? narrowed : own.enforced_by }];
  }
  // the class fallback counts only checks that judge a frame (the board critic and image checks): a format script
  // (a reel's 1080x1920, a storyboard schema) cannot catch a taste complaint
  const judges = (k) => /^(critic|auto):/.test(k);
  return [...R.values()].filter((r) => r.class === c.class && r.status === 'enforced' && (r.enforced_by || []).some(judges)).map((r) => ({ rule: r.id, checks: r.enforced_by.filter(judges) }));
}

/** The priority 1 bug a new complaint opens on the check that missed it (task.mjs add fields). */
export function bugDraft(c, hits, { phase = 'P2', earlier = 0 } = {}) {
  const checks = [...new Set(hits.flatMap((h) => h.checks))];
  const rulesTxt = hits.map((h) => h.rule).join(', ');
  const views = (c.views || []).join(', ') || c.reel || 'its cut';
  return {
    phase,
    title: `Check missed a ${c.class} complaint: ${checks.slice(0, 3).join(', ')} (${c.id})`,
    desc: `Complaint ledger (P2-133): the owner said "${c.said}" (${c.date}${c.inbox ? `, inbox ${inboxIds(c.inbox)[0] || c.inbox}` : ''}). Class ${c.class}${earlier ? `, a repeat (${earlier} earlier in this class)` : ''}; rule ${rulesTxt} is enforced by ${checks.join(', ')}, and it did not flag this. Fix the check first: make it flag the old build on the view${(c.views || []).length > 1 ? 's' : ''} ${views} (benchmark.mjs replay, or the named auto check), then fix the instance. Pillar: filmi, never cheap.`,
    accept: [
      `The check (${checks.slice(0, 3).join(', ')}) flags the old build of ${c.id} on ${views}: the replay or the auto check names it, with its number`,
      `ledger.mjs replay-sync then ledger.mjs status show ${c.id} as caught`,
      'The instance is fixed only after the check catches it; npm test green',
    ],
    agent: 'builder', priority: 1, kind: 'bug', type: 'bug',
  };
}

/** caught, missed or not replayed: caught only when the replay flagged the old build through the complaint's check
 * (an `auto X` hit needs auto:X among its checks; a critic hit needs a critic: check). */
export function caughtState(c, rules) {
  const rp = c.replay;
  if (!rp || !rp.run) return 'not replayed';
  if (!rp.caught) return 'missed';
  const checks = new Set([...(c.check || []), ...enforcedChecks(c, rules).flatMap((h) => h.checks), ...(c.auto || []).map((a) => `auto:${a}`)]);
  const ok = (rp.by || []).some((b) => (b.startsWith('auto ') ? checks.has(`auto:${b.slice(5).split(' ')[0]}`) : b.startsWith('critic') && [...checks].some((k) => k.startsWith('critic:'))));
  return ok ? 'caught' : 'missed';
}

/** The replay of the ledger's complaints on a finished run's scores and auto checks (replayMatch in each complaint's
 * own build). A complaint none of whose keys the run shot is not replayed. */
export function replayResults(complaints, { run, scores = [], auto = {}, shotKeys = [] }) {
  const keys = new Set([...shotKeys, ...scores.map((s) => s.view), ...Object.keys(auto)]);
  const out = {};
  for (const c of complaints || []) {
    if (c.class === 'reel' || !c.build || !(c.views || []).length) continue;
    const keyed = { ...c, views: c.views.map((v) => `${v}__${c.build}`) };
    if (!keyed.views.some((k) => keys.has(k))) { out[c.id] = null; continue; }
    const [m] = replayMatch({ complaints: [keyed], scores, auto });
    out[c.id] = { run, caught: m.caught, by: m.hits.map((h) => h.by), views: [...new Set(m.hits.map((h) => h.view))] };
  }
  return out;
}

/** Every board view the ledger names (complaints and held items): the permanent test views. */
export function ledgerViews(ledger) {
  const n = new Map();
  for (const c of ledger.complaints || []) for (const v of c.views || []) n.set(v, (n.get(v) || 0) + 2);
  for (const [k, h] of Object.entries(ledger.held || {})) if (!k.startsWith('_')) for (const it of h.items || []) for (const v of it.views || []) n.set(v, (n.get(v) || 0) + 1);
  return n; // view -> weight (complaints count double)
}

/**
 * The permanent views a task's changed files re-shoot inside its one verify --quick: the files minus `quick.skip`
 * (map data and tooling), mapped by the board's globs (changedViews), kept to the ledger's views, the most named first,
 * trimmed until the estimate (bootMs + n x msPerView) fits quick.maxSec. Returns {views, why, est, trimmed, skipped}.
 */
export function quickViews({ ledger, board, changed }) {
  const q = ledger.ledger?.quick || {};
  const skip = (q.skip || []).map(globToRe);
  const files = (changed || []).filter((f) => !skip.some((re) => re.test(f)));
  const skipped = (changed || []).length - files.length;
  const named = ledgerViews(ledger);
  const hit = changedViews(board, files);
  const order = [...hit.keys()].filter((v) => named.has(v)).sort((a, b) => named.get(b) - named.get(a) || a.localeCompare(b));
  const msPer = Number(q.msPerView || 4000);
  const boot = Number(q.bootMs || 5000);
  const cap = Number(q.maxSec || 300) * 1000;
  const views = [];
  const trimmed = [];
  for (const v of order) { if (boot + (views.length + 1) * msPer <= cap) views.push(v); else trimmed.push(v); }
  const estMs = views.length ? boot + views.length * msPer : 0;
  return { views, why: Object.fromEntries(views.map((v) => [v, hit.get(v)])), estSec: Math.round(estMs / 1000), trimmed, skipped, files: files.length, capSec: cap / 1000 };
}

/** The dashboard payload: totals, caught states, repeats per class per week, coverage, held tasks. */
export function ledgerSummary({ ledger, rules, inbox = null }) {
  const cs = ledger.complaints || [];
  const states = {};
  const byClass = {};
  for (const c of cs) {
    const s = caughtState(c, rules);
    states[s] = (states[s] || 0) + 1;
    const b = (byClass[c.class] ||= { complaints: 0, caught: 0, missed: 0, 'not replayed': 0, enforced: false });
    b.complaints++;
    b[s]++;
    if (enforcedChecks(c, rules).length) b.enforced = true;
  }
  for (const e of ledger.evidence || []) { const b = byClass[e.class]; if (b) b.evidence = (b.evidence || 0) + 1; }
  const rep = repeats(cs, ledger.evidence);
  const held = Object.entries(ledger.held || {}).filter(([k]) => !k.startsWith('_')).map(([task, h]) => ({ task, classes: [...new Set((h.items || []).map((i) => i.class))], items: (h.items || []).length }));
  return { complaints: cs.length, evidence: (ledger.evidence || []).length, states, byClass, repeats: rep, held, coverage: inbox ? coverage({ inbox, ledger }) : null, target: 'zero repeats per class per week' };
}
