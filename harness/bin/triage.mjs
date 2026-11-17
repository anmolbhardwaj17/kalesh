// Inbox triage (P2-134, system audit S7 and S11). Every owner note acknowledged with `task.mjs inbox-ack` says where it
// lands, so a note is never only a reply and never jumps the queue by default:
//   broken     a function that worked is broken: a priority 1 bug task (bugs of priority 1 go first, so it may jump the queue)
//   known      a look complaint of a class the complaint ledger already has: evidence on that class, no new task
//   newclass   a new class of problem: a rule registry row (pending) and a check task first, then the instance fix that
//              depends on the check
//   direction  a change of plan, scope, design or mode: a replan item the planner takes at the next task boundary
//              (`next` prints REPLAN); --applied "what" when the orchestrator applied it at once (a mode switch)
//   answer     only a question, thanks or a sign-off: answered in the reply, nothing else is written
// Notes that arrived before triage existed (`inboxTriageFrom` in kit.config.json) may be acknowledged without --triage;
// acknowledged notes are never re-triaged (owner, 2026-11-18). Pure: data in, drafts out; task.mjs writes them.
// No static import of tools/: task.mjs runs from scratch copies of harness/bin alone (statestore tests). The caller passes
// the ledger classes (tools/benchmark/ledger.mjs LEDGER_CLASSES) as `classes`.
import { whenWorked } from './queue.mjs';

/** The local date (YYYY-MM-DD) of an ISO time at a UTC offset in minutes (as tools/benchmark/ledger.mjs localDate). */
const localDate = (ts, offsetMin = 0) => new Date(Date.parse(ts) + offsetMin * 60000).toISOString().slice(0, 10);

export const TRIAGE = {
  broken: 'a function that worked is broken: a priority 1 bug task (it may jump the queue)',
  known: 'a look complaint of a class the complaint ledger already has: evidence on that class, no new task',
  newclass: 'a new class of problem: a rule registry row and a check task first, then the instance fix with a dep on the check',
  direction: 'a change of plan, scope, design or mode: a replan item for the planner at the next task boundary',
  answer: 'only a question, thanks or a sign-off: answered in the reply, nothing else is written',
};
export const KINDS = Object.keys(TRIAGE);
/** Notes from this time on need --triage (P2-134 went live). kit.config.json `inboxTriageFrom` overrides it. */
export const TRIAGE_FROM = '2026-11-17T23:30:00Z';

// The flags of each kind; any other kind refuses them so a note never lands half in one place and half in another.
const KIND_FLAGS = {
  broken: { need: ['title'], may: ['desc', 'accept', 'type'] },
  known: { need: ['class'], may: ['complaint'] },
  newclass: { need: ['rule', 'rule-text', 'class', 'scope', 'check', 'fix'], may: ['class-desc', 'fix-type'] },
  direction: { need: [], may: ['replan', 'applied'] },
  answer: { need: [], may: [] },
};
const COMMON = ['reply', 'tasks', 'promise', 'no-promise', 'triage', 'help'];
export const ACK_FLAGS = [...new Set([...COMMON, ...Object.values(KIND_FLAGS).flatMap((k) => [...k.need, ...k.may])])];

export const ACK_USAGE = `usage: task.mjs inbox-ack <id> --reply "..." --triage <kind> [kind flags] [--tasks P2-010,P2-011] [--promise PR-1 | --no-promise "why"]
  --triage broken    --title "<bug title>" [--desc "..."] [--accept "a|b"] [--type bug]   a priority 1 bug task
  --triage known     --class <ledger class> [--complaint <ledger id>]                     evidence on the class, no task
  --triage newclass  --rule <id> --rule-text "..." --class <c> [--class-desc "..."] --scope <s> --check "<check task title>"
                     --fix "<fix task title>" [--fix-type <type>]                         rule row, check task, fix after it
  --triage direction [--replan "what the plan should change"] [--applied "what was applied at once"]   a replan item
  --triage answer                                                                          the reply only
  --triage is required for notes from inboxTriageFrom (kit.config.json) on; older notes may leave it out.`;

const str = (v) => (v !== undefined && v !== null && v !== true ? String(v) : null);
const short = (s, n = 300) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t; };

/** True when a note must be triaged: it arrived at or after `from`. A note with no time counts as new. */
export function triageRequired(msg, from = TRIAGE_FROM) {
  const t = Date.parse(msg?.ts || '');
  return Number.isNaN(t) || t >= Date.parse(from);
}

/** Flags inbox-ack does not know (each with --), or []. */
export function unknownAckFlags(args) { return Object.keys(args).filter((k) => k !== '_' && !ACK_FLAGS.includes(k)).map((k) => `--${k}`); }

/**
 * What a triage kind writes, checked before anything is written. Returns { error } or
 * { kind, tasks: [{ key, fields, type, depKeys }], rule, newClass, evidence, replan, record }.
 * `tasks[].fields` are task.mjs add fields; `depKeys` name other drafts of the same plan (the fix depends on the check).
 */
export function planTriage({ kind, args = {}, msg, backlog = { tasks: [] }, ledger = { complaints: [] }, rules = { rules: [], classes: {} }, replan = { items: [] }, classes = [], now = new Date().toISOString(), phase = 'P2', required = true, from = TRIAGE_FROM }) {
  if (kind === undefined || kind === null) {
    if (required) return { error: `--triage is required for notes from ${from} on (this one: ${msg?.ts || 'no time'}). Kinds:\n${KINDS.map((k) => `  ${k.padEnd(9)} ${TRIAGE[k]}`).join('\n')}` };
    return { kind: null, tasks: [], record: null };
  }
  if (kind === true || !KINDS.includes(String(kind))) return { error: `--triage must be one of ${KINDS.join(', ')}` };
  const spec = KIND_FLAGS[kind];
  const missing = spec.need.filter((f) => !str(args[f]));
  if (missing.length) return { error: `--triage ${kind} needs ${missing.map((f) => `--${f}`).join(', ')}` };
  const foreign = Object.keys(KIND_FLAGS).flatMap((k) => [...KIND_FLAGS[k].need, ...KIND_FLAGS[k].may]).filter((f) => !spec.need.includes(f) && !spec.may.includes(f) && f in args);
  if (foreign.length) return { error: `--triage ${kind} does not take ${[...new Set(foreign)].map((f) => `--${f}`).join(', ')} (${TRIAGE[kind]})` };
  const off = Number(ledger.ledger?.range?.utcOffsetMin || 330);
  const day = msg?.ts ? localDate(msg.ts, off) : now.slice(0, 10);
  const said = short(msg?.text);
  const note = `owner note ${msg.id} (${day})`;

  if (kind === 'broken') {
    const accept = str(args.accept) ? String(args.accept).split('|').map((s) => s.trim()).filter(Boolean)
      : [`The fault of ${note} is reproduced first (a test or scenario fails on the old build), then the same check passes, with its number`];
    const fields = { title: str(args.title), desc: `From ${note}: "${said}".${str(args.desc) ? ` ${str(args.desc)}` : ''}`, accept, agent: 'builder', priority: 1, kind: 'bug', phase };
    return { kind, tasks: [{ key: 'bug', fields, type: str(args.type) || 'bug', depKeys: [] }], record: { kind } };
  }

  if (kind === 'known') {
    const cls = str(args.class);
    if (!classes.includes(cls)) return { error: `--class ${cls} is not a ledger class (${classes.join(', ') || 'none loaded'}); a new class of problem is --triage newclass` };
    const inClass = (ledger.complaints || []).filter((c) => c.class === cls);
    const heldIn = Object.entries(ledger.held || {}).some(([k, h]) => !k.startsWith('_') && (h.items || []).some((i) => i.class === cls));
    if (!inClass.length && !heldIn) return { error: `ledger class ${cls} has no complaint yet, so it is not known: file the first one with ledger.mjs add, or use --triage newclass` };
    const cid = str(args.complaint);
    if (cid) {
      const c = (ledger.complaints || []).find((x) => x.id === cid);
      if (!c) return { error: `--complaint ${cid} is not in the ledger` };
      if (c.class !== cls) return { error: `--complaint ${cid} is class ${c.class}, not ${cls}` };
    }
    if ((ledger.evidence || []).some((e) => e.inbox === msg.id)) return { error: `${msg.id} is already evidence in the ledger` };
    const evidence = { inbox: msg.id, date: day, class: cls, said, ...(cid ? { complaint: cid } : {}), at: now };
    return { kind, tasks: [], evidence, record: { kind, class: cls, ...(cid ? { complaint: cid } : {}) } };
  }

  if (kind === 'newclass') {
    const id = str(args.rule); const cls = str(args.class); const scope = str(args.scope);
    if (!/^[a-z0-9_]+$/.test(id)) return { error: `--rule ${id}: a rule id is lower case letters, digits and _` };
    if ((rules.rules || []).some((r) => r.id === id)) return { error: `--rule ${id} is already in rules.json: a known rule is --triage known (look) or broken (function)` };
    const scopes = [...new Set((rules.rules || []).map((r) => r.scope).filter(Boolean))];
    if (scopes.length && !scopes.includes(scope)) return { error: `--scope ${scope} is not a rule scope (${scopes.join(', ')})` };
    const newClass = !(cls in (rules.classes || {}));
    if (newClass && !str(args['class-desc'])) return { error: `--class ${cls} is not in rules.json classes: add --class-desc "what the class is" to create it` };
    const why = `From ${note}: "${said}". New class of problem: rule ${id} ("${short(args['rule-text'], 200)}"), class ${cls}.`;
    const check = { title: str(args.check), desc: `${why} Build the check that enforces it (a test, scenario, critic line or image check) before the instance is fixed, then set the rule row's enforced_by and status enforced.`, agent: 'builder', priority: 2, kind: 'feature', phase,
      accept: [`The check flags the case of ${note} on the old build, with its number`, `harness/data/rules.json row ${id} names the check in enforced_by with status enforced, and rules.mjs validate exits 0`] };
    const fix = { title: str(args.fix), desc: `${why} The instance fix; it waits for the check so the check proves the fix.`, agent: 'builder', priority: 2, kind: 'bug', phase,
      accept: [`The check of rule ${id} passes on the fixed build where it failed before, with its number`] };
    const rule = { id, text: str(args['rule-text']), class: cls, scope, src: [{ ref: note }], enforced_by: [], status: 'pending', task: null, judged_by: null, last_caught: null };
    return { kind, tasks: [{ key: 'check', fields: check, type: 'tooling', depKeys: [] }, { key: 'fix', fields: fix, type: str(args['fix-type']), depKeys: ['check'] }], rule, newClass: newClass ? { id: cls, text: str(args['class-desc']) } : null, record: { kind, rule: id, class: cls } };
  }

  if (kind === 'direction') {
    const applied = str(args.applied);
    const item = { id: nextReplanId(replan), msg: msg.id, text: str(args.replan) || said, at: now, status: applied ? 'done' : 'open', ...(applied ? { done: { at: now, by: 'orchestrator', note: applied } } : {}) };
    return { kind, tasks: [], replan: item, record: { kind, replan: item.id } };
  }

  return { kind, tasks: [], record: { kind } }; // answer
}

// ---- replan items (harness/state/replan.json) ----
export const emptyReplan = () => ({ _doc: 'Replan items (P2-134): owner notes triaged as direction. Open items make task.mjs next print REPLAN at the next task boundary; the planner closes each with task.mjs replan done <id> --note "...".', items: [] });
export function nextReplanId(data) { const n = (data?.items || []).map((i) => Number(String(i.id).replace(/^RP-/, ''))).filter((x) => x > 0); return `RP-${(n.length ? Math.max(...n) : 0) + 1}`; }
export const openReplan = (data) => (data?.items || []).filter((i) => i.status === 'open');
export function closeReplan(data, id, { note, tasks = [], at = new Date().toISOString() } = {}) {
  const it = (data?.items || []).find((i) => i.id === id);
  if (!it) return { error: `no replan item ${id}` };
  if (it.status !== 'open') return { error: `replan item ${id} is already ${it.status}` };
  if (!note) return { error: `replan done ${id} needs --note "what the plan changed"` };
  it.status = 'done'; it.done = { at, by: 'planner', note, ...(tasks.length ? { tasks } : {}) };
  return { data, item: it };
}

// ---- where a note landed, for the dashboard ----
/** The open tasks that work a ledger class: unfixed complaint fixes and the held tasks with an item in the class. */
export function classTasks(ledger, backlog, cls) {
  const open = (id) => { const t = backlog.tasks.find((x) => x.id === id); return t && !['done', 'skipped'].includes(t.status); };
  const ids = new Set();
  for (const c of ledger?.complaints || []) if (c.class === cls && c.fixed && open(c.fixed)) ids.add(c.fixed);
  for (const [k, h] of Object.entries(ledger?.held || {})) if (!k.startsWith('_') && (h.items || []).some((i) => i.class === cls) && open(k)) ids.add(k);
  return [...ids].sort();
}

/**
 * Where one inbox message landed and when it will be worked: { kind, label, where, when, ids }. kind is null while the
 * note waits, 'before' for a note acknowledged before triage existed (left as it was), else a triage kind.
 */
export function landing(m, { backlog = { tasks: [], phases: [] }, order, replan = { items: [] }, ledger = null } = {}) {
  const a = m.ack;
  const when = (id) => whenWorked(backlog, id, order);
  if (!a) return { kind: null, label: 'waiting', where: 'not read yet', when: 'before the next task', ids: [] };
  const tr = a.triage;
  const tasks = a.tasks || [];
  if (!tr) return { kind: 'before', label: 'before triage', where: tasks.length ? `tasks ${tasks.join(', ')}` : 'reply only', when: tasks.map((t) => `${t}: ${when(t)}`).join('; '), ids: tasks };
  if (tr.kind === 'broken') return { kind: 'broken', label: 'broken', where: `priority 1 bug ${tasks.join(', ')}`, when: tasks.map((t) => when(t)).join('; '), ids: tasks };
  if (tr.kind === 'known') {
    const open = classTasks(ledger, backlog, tr.class);
    return { kind: 'known', label: 'known class', where: `ledger class ${tr.class.replace(/_/g, ' ')}${tr.complaint ? `, with ${tr.complaint}` : ''} (no new task)`, when: open.length ? `with ${open.map((t) => `${t} (${when(t)})`).join(', ')}` : 'no open task in the class: its check judges every build', ids: open };
  }
  if (tr.kind === 'newclass') {
    const [check, fix] = tr.tasks || tasks;
    return { kind: 'newclass', label: 'new class', where: `rule ${tr.rule}, check ${check}, fix ${fix}`, when: `check ${when(check)}; fix ${when(fix)}`, ids: [check, fix].filter(Boolean) };
  }
  if (tr.kind === 'direction') {
    const it = (replan.items || []).find((i) => i.id === tr.replan);
    const st = !it ? 'replan item missing' : it.status === 'open' ? 'planner at the next task boundary' : `${it.done?.by === 'orchestrator' ? 'applied' : 'replanned'} ${String(it.done?.at || '').slice(0, 10)}: ${short(it.done?.note, 120)}`;
    return { kind: 'direction', label: 'direction', where: `replan ${tr.replan}`, when: st, ids: [tr.replan] };
  }
  return { kind: 'answer', label: 'answer', where: 'answered in the reply', when: '', ids: tasks };
}
