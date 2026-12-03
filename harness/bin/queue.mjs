// The task queue (moved out of task.mjs in P2-134): which task goes next, in what order the open tasks will be worked, and
// when one given task will be worked, in words the dashboard shows the owner. Pure: a backlog (and the open replan items)
// in, an answer out. task.mjs `next` and `status` print it; the dashboard Messages view says where each note landed.
import { PARTIAL, DEP_OK, laneOf, holdReason, isCountedFollowup } from './partials.mjs';

export const phaseIndex = (b, pid) => b.phases.findIndex((p) => p.id === pid);
export const activePhase = (b) => b.phases.find((p) => p.status !== 'done') || null;
// A partial (merged below its bar) satisfies a dependency: its code is in main and its follow-up usually depends on it.
export function depsDone(b, t) { return (t.deps || []).every((d) => { const x = b.tasks.find((y) => y.id === d); return x && DEP_OK.has(x.status); }); }

/** The ready tasks of the active phase and earlier in the order `next` hands them out, and the ones a partial holds. */
export function queueOrder(b, lane = null) {
  const ap = activePhase(b);
  if (!ap) return { ap: null, eligible: [], held: [] };
  const apIdx = phaseIndex(b, ap.id);
  const ready = b.tasks.filter((t) => t.status === 'todo' && phaseIndex(b, t.phase) <= apIdx && depsDone(b, t) && (!lane || laneOf(t) === lane));
  // P2-129: look, area and prop work waits while its lane has an open partial (only its follow-up and non-look work go out).
  const held = ready.map((t) => ({ t, why: holdReason(b, t) })).filter((h) => h.why);
  const eligible = ready.filter((t) => !held.some((h) => h.t === t));
  // Bugs go before features of the same priority (owner, 2026-10-10); an explicit order field breaks ties before the id.
  // The follow-up of an open partial goes first among tasks of its priority (P2-129: clear the debt before new work).
  const bugFirst = (t) => (t.kind === 'bug' ? 0 : 1);
  const debtFirst = (t) => (isCountedFollowup(b, t) ? 0 : 1);
  // P2-944: inside one lane (--lane) the planner's explicit order goes before bug-first: a lane list (plan_RP168.json
  // rp172.lanes) is an ordered plan, and a bug the planner put at its tail must not jump it. Priority still goes first, so a
  // priority 1 bug (triage broken) still leads; tasks with no order keep bug-first among themselves.
  const ord = (t) => t.order ?? 1e9;
  eligible.sort((x, y) => (phaseIndex(b, x.phase) - phaseIndex(b, y.phase)) || ((x.priority ?? 3) - (y.priority ?? 3)) || (debtFirst(x) - debtFirst(y))
    || (lane ? (ord(x) - ord(y)) || (bugFirst(x) - bugFirst(y)) : (bugFirst(x) - bugFirst(y)) || (ord(x) - ord(y))) || x.id.localeCompare(y.id));
  return { ap, apIdx, eligible, held };
}

/**
 * The next thing to do. Sentinels in order: RESUME (a task is in progress), REPLAN (P2-134: open direction items from the
 * owner's notes; the main or world lane only, at a task boundary), PHASE_NEEDS_PLANNING, a task, PHASE_GATE, STUCK, ALL_PHASES_DONE.
 */
export function computeNext(b, lane = null, { replan = [] } = {}) {
  const doing = b.tasks.find((t) => t.status === 'doing' && (!lane || laneOf(t) === lane));
  if (doing) return { sentinel: 'RESUME', task: doing };
  // REPLAN goes to the main checkout's lane: main, or world since RP-172 (P2-944).
  if (replan.length && (!lane || lane === 'main' || lane === 'world')) return { sentinel: 'REPLAN', items: replan };
  const { ap, apIdx, eligible, held } = queueOrder(b, lane);
  if (!ap) return { sentinel: 'ALL_PHASES_DONE' };
  // A phase is planned once the planner marks it (task.mjs planned <P>); carry-over tasks moved into a later phase do not count as its plan.
  if (ap.planned === false) return { sentinel: 'PHASE_NEEDS_PLANNING', phase: ap };
  if (eligible.length) return { sentinel: null, task: eligible[0], held };
  // P2-944: a lane whose open tasks all wait (on deps in another lane, or held by a partial) is not a stuck phase: it prints
  // LANE_WAITING with its first waiting task, so a lane builder is not sent to the planner.
  if (lane) { const w = laneWaiting(b, lane, apIdx); if (w) return { sentinel: 'LANE_WAITING', lane, ...w, held }; }
  const phaseTasks = b.tasks.filter((t) => t.phase === ap.id && t.status !== 'skipped'); // skipped tasks (moved elsewhere) do not count as a plan
  if (phaseTasks.length === 0) return { sentinel: 'PHASE_NEEDS_PLANNING', phase: ap };
  const open = b.tasks.filter((t) => phaseIndex(b, t.phase) <= apIdx && t.status !== 'done' && t.status !== 'skipped');
  if (open.length === 0) return { sentinel: 'PHASE_GATE', phase: ap };
  return { sentinel: 'STUCK', phase: ap, open, held };
}

/**
 * The waiting tasks of one lane (P2-944): open (todo or blocked) tasks of the active phase and earlier, in the order `next`
 * would hand them out, with why each waits. Null when the lane has none. `first` is the one the lane takes next.
 */
export function laneWaiting(b, lane, apIdx = phaseIndex(b, activePhase(b)?.id)) {
  const open = b.tasks.filter((t) => ['todo', 'blocked'].includes(t.status) && phaseIndex(b, t.phase) <= apIdx && laneOf(t) === lane);
  if (!open.length) return null;
  open.sort((x, y) => (phaseIndex(b, x.phase) - phaseIndex(b, y.phase)) || ((x.priority ?? 3) - (y.priority ?? 3)) || ((x.order ?? 1e9) - (y.order ?? 1e9)) || x.id.localeCompare(y.id));
  const why = (t) => {
    if (t.status === 'blocked') return 'blocked';
    const deps = (t.deps || []).filter((d) => !DEP_OK.has(b.tasks.find((x) => x.id === d)?.status));
    return deps.length ? `after ${deps.join(', ')}` : (holdReason(b, t) || 'waiting');
  };
  const waiting = open.map((t) => ({ t, why: why(t) }));
  return { first: waiting[0], waiting };
}

/** When a task will be worked, in owner words: "being built now", "next in the queue", "4th in the queue", "after P2-140",
 * "in phase P3", "done 2026-11-18". `order` is queueOrder(b) (pass it in when asking for many tasks). */
export function whenWorked(b, id, order = queueOrder(b)) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t) return 'not in the backlog';
  const day = (s) => String(s || '').slice(0, 10);
  if (t.status === 'doing') return 'being built now';
  if (t.status === 'done') return `done ${day(t.done || t.closed)}`.trim();
  if (t.status === 'skipped') return 'skipped';
  if (t.status === 'blocked') return 'blocked';
  if (t.status === PARTIAL) return `merged below its bar, follow-up ${t.partial?.followup || '?'}`;
  const i = order.eligible.findIndex((x) => x.id === id);
  if (i === 0) return 'next in the queue';
  if (i > 0) return `${ordinal(i + 1)} in the queue`;
  if (order.held.some((h) => h.t.id === id)) return 'held until an open partial closes';
  const open = (t.deps || []).filter((d) => !DEP_OK.has(b.tasks.find((x) => x.id === d)?.status));
  if (open.length) return `after ${open.join(', ')}`;
  if (order.ap && phaseIndex(b, t.phase) > phaseIndex(b, order.ap.id)) return `in phase ${t.phase}, after ${order.ap.id}`;
  return 'queued';
}

export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${s}`;
}
