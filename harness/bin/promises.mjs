// Promises list (P2-132, system audit S12, target system 13). Pure logic; task.mjs and the dashboard use it. Node built-ins only.
//
// A reply to the owner that promises a standing behaviour ("from now on", "every builder", "will check") is not done when it is
// sent. It stays on this list, tied to the rule or task that makes it true, until `task.mjs promise kept <id>`.
// - `promise add "text" --by <rule id or task id,...> [--msg <inbox id>] [--at <date the promise was made>]`, `promise list [--all]`, `promise kept <id> --note "..."`.
// - `inbox-ack` refuses a reply that looks like a standing promise unless `--promise <id>` names a list entry (or
//   `--no-promise "why"` says it promises nothing). status prints how many are not yet true; the dashboard lists them with age.
// - Stored in harness/state/promises.json ({ promises: [...] }), a state tree file (statestore.mjs).

/** Phrases that make a reply a standing promise. Not exhaustive on purpose: --no-promise is the explicit way out of a false hit. */
const PROMISE_PATTERNS = [
  /\bfrom (now|here) on\b/i,
  /\bgoing forward\b/i,
  /\bfrom this point\b/i,
  /\b(every|each) (single )?(few )?(task|tasks|builder|builders|verifier|verifiers|critic|critics|agent|agents|phase|phases|reply|replies|run|runs|message|messages|object|objects)\b/i,
  /\b(every|each) time\b/i,
  /\balways\b/i,
  /\bnever again\b/i,
  /\bwill (always |also |now )?(check|verify|enforce|require|refuse|review|track|score|run|use)\b/i,
  /\b(must|has to|have to) (pass|use|check|follow)\b/i,
];

/** The first phrase of `text` that reads as a standing promise, or null. */
export function promisePhrase(text) {
  const s = String(text || '');
  for (const re of PROMISE_PATTERNS) { const m = s.match(re); if (m) return m[0]; }
  return null;
}

export const emptyList = () => ({ promises: [] });
export const promisesOf = (data) => (Array.isArray(data?.promises) ? data.promises : []);
export const isOpen = (p) => !p.kept;

/** Next id: PR-1, PR-2, ... (never reused). */
export function nextId(data) {
  const n = promisesOf(data).map((p) => Number(String(p.id).replace(/^PR-/, ''))).filter(Number.isFinite);
  return `PR-${(n.length ? Math.max(...n) : 0) + 1}`;
}

/** Splits "P2-136, P2-040" or "P2-136|P2-040" into ids. */
export const splitBy = (v) => String(v === true || v == null ? '' : v).split(/[,|]/).map((x) => x.trim()).filter(Boolean);

/** Adds a promise. Returns { data, promise } or { error }. */
export function addPromise(data, { text, by, msg, at, since }) {
  const t = String(text || '').trim();
  if (!t) return { error: 'promise add needs the promise text: promise add "text" --by <rule id or task id>' };
  const ids = splitBy(by);
  if (!ids.length) return { error: 'promise add needs --by <rule id or task id>: what makes this promise true' };
  if (since && (since === true || !Number.isFinite(Date.parse(since)))) return { error: '--at needs a date, for example --at 2026-11-14T08:52:39Z (the time the promise was made)' };
  const promise = { id: nextId(data), text: t, by: ids, msg: msg && msg !== true ? String(msg) : null, added: since ? new Date(since).toISOString() : at, kept: null };
  return { data: { ...data, promises: [...promisesOf(data), promise] }, promise };
}

/** The --by ids that are backlog tasks and are not done or skipped yet, with their status. Rule ids (not tasks) are ignored. */
export function openBy(backlog, p) {
  const byId = new Map((backlog?.tasks || []).map((t) => [t.id, t]));
  return (p.by || []).filter((id) => byId.has(id)).map((id) => ({ id, status: byId.get(id).status })).filter((x) => !['done', 'skipped'].includes(x.status));
}

/** Marks a promise kept. Refused while a task named in --by is still open, unless force. Returns { data, promise } or { error }. */
export function keepPromise(data, backlog, id, { note, at, force = false }) {
  const p = promisesOf(data).find((x) => x.id === id);
  if (!p) return { error: `No promise ${id}. Known: ${promisesOf(data).map((x) => x.id).join(', ') || 'none'}` };
  if (p.kept) return { error: `${id} is already kept (${p.kept.at.slice(0, 10)})` };
  const open = openBy(backlog, p);
  if (open.length && !force) return { error: `${id} cannot be kept yet: ${open.map((o) => `${o.id} is ${o.status}`).join(', ')}. Finish them, or use --force with a --note saying why it is true anyway.` };
  const kept = { at, note: note && note !== true ? String(note) : null, forced: open.length > 0 };
  const promise = { ...p, kept };
  return { data: { ...data, promises: promisesOf(data).map((x) => (x.id === id ? promise : x)) }, promise };
}

/** Age in whole days (at least 0) since the promise was added. */
export function ageDays(p, now = new Date()) {
  const ms = new Date(now).getTime() - new Date(p.added).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 86400000)) : 0;
}

/** Open promises with age and the state of the tasks that make them true, oldest first (what status and the dashboard show). */
export function openList(data, backlog, now = new Date()) {
  const byId = new Map((backlog?.tasks || []).map((t) => [t.id, t]));
  return promisesOf(data).filter(isOpen).map((p) => ({
    ...p, ageDays: ageDays(p, now),
    tasks: (p.by || []).map((id) => ({ id, title: byId.get(id)?.title || null, status: byId.get(id)?.status || 'rule' })),
    ready: openBy(backlog, p).length === 0,
  })).sort((a, b) => String(a.added).localeCompare(String(b.added)));
}

/** The status line: how many promises are not yet true. */
export function statusLine(open) {
  if (!open.length) return 'promises: none open';
  const oldest = Math.max(...open.map((p) => p.ageDays));
  const ready = open.filter((p) => p.ready).length;
  return `promises: ${open.length} not yet true (oldest ${oldest} d${ready ? `, ${ready} with every task done: confirm with promise kept` : ''})  -> run: node harness/bin/task.mjs promise list`;
}

/** The inbox-ack gate. Returns an error text when the reply must carry --promise, else null. */
export function ackRefusal(data, reply, { promise, noPromise }) {
  const phrase = promisePhrase(reply);
  if (!phrase) return null;
  if (noPromise && noPromise !== true) return null;
  if (noPromise === true) return '--no-promise needs a reason: --no-promise "why this reply promises no standing behaviour"';
  if (promise === true || !promise) {
    return `The reply promises a standing behaviour ("${phrase}"). Track it until it is true:\n  node harness/bin/task.mjs promise add "<the promise>" --by <rule id or task id>\nthen ack with --promise <id> (list: promise list). If it promises nothing standing, use --no-promise "why".`;
  }
  const ids = splitBy(promise);
  const known = new Set(promisesOf(data).map((p) => p.id));
  const missing = ids.filter((i) => !known.has(i));
  return missing.length ? `--promise names ${missing.join(', ')}: not on the list. Add it first with promise add.` : null;
}
