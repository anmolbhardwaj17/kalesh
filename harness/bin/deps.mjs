// Dependency and approach rules for task.mjs (P2-130, system audit S5 and S22). Pure logic over a backlog object; node
// built-ins only (partials.mjs for DEP_OK and the look-work check).
//
// 1. `start` and `done` refuse a task whose deps are not done, skipped or partial (a partial satisfies a dep, P2-129).
//    Override: `--force-deps "reason"`; it is recorded on the task (`forcedDeps`), journaled and shown on the dashboard.
// 2. After a failed round on a look, area or prop task, the next `start` needs `--approach "..."` naming a different asset
//    source or technique from the earlier rounds; the same approach twice is refused. Tooling tasks are not held to it.
// 3. `task.mjs deps-report` lists tasks that were closed (done or partial) while a dependency was still open.
import { DEP_OK, isLookWork } from './partials.mjs';

const byId = (b) => new Map((b.tasks || []).map((t) => [t.id, t]));
const ts = (s) => { const n = Date.parse(s || ''); return Number.isNaN(n) ? null : n; };

/** Deps of `t` that do not satisfy it now: [{id, status}] (a missing task counts as `missing`). */
export function openDeps(b, t) {
  const m = byId(b);
  return (t.deps || []).map((id) => ({ id, status: m.get(id)?.status || 'missing' })).filter((d) => !DEP_OK.has(d.status));
}

/** Refusal text for start or done when deps are open, or null. */
export function depsRefusal(b, t, verb) {
  const open = openDeps(b, t);
  if (!open.length) return null;
  return `${verb} ${t.id} refused: dependencies not done, skipped or partial: ${open.map((d) => `${d.id} (${d.status})`).join(', ')}. Finish them first, or override with --force-deps "reason" (journaled, shown on the dashboard).`;
}

/** The record `--force-deps` leaves on a task. */
export function forceRecord(b, t, cmd, reason, at) {
  return { at, cmd, reason, deps: openDeps(b, t).map((d) => `${d.id}:${d.status}`) };
}

// ---- approach after a failed round ----

const STOP = new Set(['a', 'an', 'the', 'of', 'for', 'to', 'and', 'with', 'in', 'on', 'from', 'by', 'use', 'using', 'via', 'as']);
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !STOP.has(w));

/** True when two approach texts name the same thing: equal after normalising, or one contains the other, or 80% word overlap. */
export function sameApproach(a, b) {
  const x = words(a); const y = words(b);
  if (!x.length || !y.length) return false;
  const sx = new Set(x); const sy = new Set(y);
  const common = [...sx].filter((w) => sy.has(w)).length;
  if (common === sx.size || common === sy.size) return true;
  return common / new Set([...sx, ...sy]).size >= 0.8;
}

/** A task has had a failed round when a fail note exists or an approach was recorded. */
export function hadFailedRound(t) {
  return (t.notes || []).some((n) => /^attempt \d+ failed/.test(String(n))) || (t.approaches || []).length > 0;
}

/**
 * Approach check for `start`: returns { required, error?, approach? }. Required only for look, area and prop work after a
 * failed round, and never when the task is already doing (a resume). An approach given anywhere else is just recorded.
 */
export function approachCheck(t, approach) {
  const given = approach && approach !== true ? String(approach).trim() : '';
  const required = isLookWork(t) && t.status !== 'doing' && hadFailedRound(t);
  if (!required) return { required: false, approach: given || null };
  if (!given) {
    const last = (t.notes || []).filter((n) => /^attempt \d+ failed/.test(String(n))).slice(-1)[0] || '';
    return { required: true, error: `start ${t.id} needs --approach "..." after a failed round (look, area and prop work): name a different asset source or technique from the earlier rounds. Last failure: ${last || 'see the task notes'}${(t.approaches || []).length ? `. Earlier approaches: ${t.approaches.map((a) => `"${a.approach}"`).join('; ')}` : ''}` };
  }
  const prior = (t.approaches || []).find((a) => sameApproach(a.approach, given));
  if (prior) return { required: true, error: `start ${t.id} refused: approach "${given}" is the same as the one tried in attempt ${prior.attempt} ("${prior.approach}"). Name a different asset source or technique.` };
  return { required: true, approach: given };
}

// ---- report ----

/**
 * Tasks closed (done, or merged partial) while a dependency was open. A dep was open at the close when it is not done,
 * skipped or partial now, or when its own close (done time, or partial time) came after the task's. Returns
 * [{id, title, closed, status, open: [{id, status, why}], forced}].
 */
export function doneWithOpenDeps(b) {
  const m = byId(b); const out = [];
  for (const t of b.tasks || []) {
    const closedAt = t.status === 'done' ? (t.partial?.at ? t.partial.at : t.done) : t.status === 'partial' ? (t.partial?.at || t.done) : null;
    if (t.status !== 'done' && t.status !== 'partial') continue;
    const tClose = ts(closedAt) ?? ts(t.done);
    const open = [];
    for (const id of t.deps || []) {
      const d = m.get(id);
      if (!d) { open.push({ id, status: 'missing', why: 'no such task' }); continue; }
      if (!DEP_OK.has(d.status)) { open.push({ id, status: d.status, why: `still ${d.status}` }); continue; }
      if (d.status === 'skipped') continue;
      const dClose = ts(d.partial?.at) ?? ts(d.done);
      if (tClose != null && dClose != null && dClose > tClose) open.push({ id, status: d.status, why: `closed ${String(d.partial?.at || d.done).slice(0, 10)}, after ${t.id}` });
    }
    if (open.length) out.push({ id: t.id, title: t.title, status: t.status, closed: closedAt ? String(closedAt).slice(0, 10) : null, open, forced: (t.forcedDeps || []).length > 0 });
  }
  return out;
}

/** Tasks that were started or closed with --force-deps (dashboard list). */
export function forcedList(b) {
  return (b.tasks || []).filter((t) => (t.forcedDeps || []).length).map((t) => ({ id: t.id, title: t.title, status: t.status, forced: t.forcedDeps }));
}
