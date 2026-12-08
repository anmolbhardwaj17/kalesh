// Partial state (P2-129, system audit S5, target system 9 "Done means done"). Pure logic over a backlog object; task.mjs
// and the dashboard use it. Node built-ins only.
//
// A task merged below its bar is `partial`, not `done`: `task.mjs partial <id> --reason "..." --followup <id>`. It keeps a
// record `t.partial = { at, reason, followup, lane, legacy?, forced? }`; `task.mjs done <id>` closes it (closedAt).
// - A partial counts as satisfied for dependencies (its code is merged and its follow-up usually depends on it), never for
//   gates: the phase gate, gate --final and phase-done fail while it is open.
// - One counted partial per lane (main, map, reel, cars, prep, cp-trial, blender, world, people). While a lane has one, `next` holds new look, area and prop work of that
//   lane; the partial's follow-up and non-look tasks still go out. A follow-up that is itself merged partial continues the
//   chain and does not count twice.
// - Legacy partials (the 13 of the 2026-11-15 audit, decision "Audit plan") show as debt and gate the phase, but do not
//   count against the lane limit: their follow-ups wait for the golden street gate.

export const PARTIAL = 'partial';
// `cars` (RP-63, P2-323): the car platform lane (VEHICLE_PLATFORM.md section 16). Never inferred from a title: car tasks carry
// an explicit `lane: cars` (task.mjs tag), so a partial in one lane never holds look work of another.
// `prep` (P2-578, DISTRICT PREP LANE 2026-11-27): the zone studies of harness/design/ZONE_BATCHES.md (district references,
// batch zone sheets, the PD-07, ST-01 and CP-05 studies), run by a light agent beside the builders. Explicit only, like cars.
// `cp-trial`, `blender`, `world`, `people` (P2-944, RP-172, flow audit E7): the lanes the work now runs in, listed in
// harness/state/plan_RP168.json rp172.lanes (cp-trial in .worktrees/lane2, blender in .worktrees/blender, world in the main
// checkout, people held behind P2-863). Explicit only, like cars: harness/bin/lane_tag_rp172.mjs prints their tag commands.
export const LANES = ['main', 'map', 'reel', 'cars', 'prep', 'cp-trial', 'blender', 'world', 'people', 'gameplay'];
// The open tasks the prep lane owns (P2-578): titles of P2-577's prep tasks, plus the three named studies. Used to print the
// tag commands and by the tests; laneOf never reads it (an untagged prep task still infers main).
export const PREP_TITLE_RE = /^(District reference|Batch zone sheets)\b/;
export const PREP_STUDY_IDS = ['P2-367', 'P2-368', 'P2-390'];
/** Open (not done or skipped) tasks that belong in lane prep, by title or id. */
export function prepCandidates(b) {
  return (b.tasks || []).filter((t) => !['done', 'skipped'].includes(t.status) && (PREP_TITLE_RE.test(String(t.title || '')) || PREP_STUDY_IDS.includes(t.id)));
}
/** Statuses that satisfy a dependency. Gates still need every task done or skipped. */
export const DEP_OK = new Set(['done', 'skipped', PARTIAL]);

// Lane and look inference from the title, used only when a task has no explicit `lane` / `look` (task.mjs tag sets them).
const REEL_RE = /\breels?\b/i;
const MAP_RE = /\b(grey test|bake|map inspector|map data|road map|final map|names registry|map facts|closure kit|data pipeline|lane model|road (widths|heights|network)|tiles?)\b/i;
const LOOK_RE = /\b(area pass|look|props?|dressing|vegetation|trees?|plants?|street lights?|lights|lighting|night|surfaces?|shaders?|materials?|textures?|wear|vehicles?|buildings?|landmarks?|shop|shops|doors?|shutters|facades?|windows?|golden street|hero roads?|billboards?|ground|parking|medians?|flags?|subways?|tunnels?|viaduct|water|kerbs?|markings|interiors?|polish|stylised)\b/i;
const NOT_LOOK_RE = /(task\.mjs|dashboard|\breels?\b|grey test|\bexam\b|ledger|triage|registry|inspector|art cards|ask (the owner|anmol)|photos wanted|\bdocs?\b|plan the|agent files|\bbrief\b|credits|perf on|verification:|intake check|parts spec|time of day switch)/i;

/** The lane a task runs in: its `lane` field, else reel or map work by title, else main. */
export function laneOf(t) {
  if (t && LANES.includes(t.lane)) return t.lane;
  const s = String(t?.title || '');
  if (REEL_RE.test(s)) return 'reel';
  if (MAP_RE.test(s)) return 'map';
  return 'main';
}

/** Whether a task is new look, area or prop work (held while its lane has an open partial). `look` field wins. */
export function isLookWork(t) {
  if (typeof t?.look === 'boolean') return t.look;
  if (['content', 'art'].includes(t?.kind) || (t?.agent && t.agent !== 'builder')) return false;
  const s = String(t?.title || '');
  return LOOK_RE.test(s) && !NOT_LOOK_RE.test(s);
}

const byId = (b) => new Map((b.tasks || []).map((t) => [t.id, t]));

/** Open partials (status partial). */
export function openPartials(b) { return (b.tasks || []).filter((t) => t.status === PARTIAL); }

/** The lane a partial counts in: the lane recorded when it was opened, else the task's lane. */
export const partialLane = (t) => (t.partial && LANES.includes(t.partial.lane) ? t.partial.lane : laneOf(t));

/** Ids of open partials whose follow-up is `id`. */
export function partialsWaitingOn(b, id) { return openPartials(b).filter((t) => t.partial?.followup === id).map((t) => t.id); }

/**
 * Counted open partials of a lane: not legacy, and not the follow-up of another open partial (a chain counts once).
 * `exceptId` leaves one task out (the one being marked).
 */
export function countedPartials(b, lane, exceptId = null) {
  const open = openPartials(b);
  const followups = new Set(open.map((t) => t.partial?.followup).filter(Boolean));
  return open.filter((t) => t.id !== exceptId && !t.partial?.legacy && partialLane(t) === lane && !followups.has(t.id));
}

/** The follow-up chain of a partial: [{id, status, title}] following partial follow-ups until an open or missing task. */
export function followupChain(b, id) {
  const m = byId(b); const out = []; const seen = new Set([id]);
  let cur = m.get(id)?.partial?.followup;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const t = m.get(cur);
    out.push({ id: cur, status: t ? t.status : 'missing', title: t ? t.title : '' });
    if (!t || t.status !== PARTIAL) break;
    cur = t.partial?.followup;
  }
  return out;
}

/** Every follow-up id reachable from the counted partials of a lane (their chains). */
function followupsOfLane(b, lane) {
  const ids = new Set();
  for (const p of countedPartials(b, lane)) for (const c of followupChain(b, p.id)) ids.add(c.id);
  return ids;
}

/**
 * Why `next` holds a task, or null. Held: look work in a lane with a counted open partial, unless the task is on that
 * partial's follow-up chain.
 */
export function holdReason(b, t) {
  if (!isLookWork(t)) return null;
  const lane = laneOf(t);
  const counted = countedPartials(b, lane);
  if (!counted.length) return null;
  if (followupsOfLane(b, lane).has(t.id)) return null;
  return `look work held: lane ${lane} has open partial ${counted.map((p) => `${p.id} (follow-up ${p.partial?.followup || '?'})`).join(', ')}`;
}

/** True when the task is on the follow-up chain of a counted open partial (next puts these first within a priority). */
export function isCountedFollowup(b, t) { return followupsOfLane(b, laneOf(t)).has(t.id); }

/**
 * Checks for `task.mjs partial`: returns { error } or { lane, chainOf, overLimit: [ids] }.
 * `chainOf`: open partials this task is the follow-up of (marking it continues their chain, no new count).
 */
export function checkMark(b, t, { followup, lane, legacy } = {}) {
  if (!followup) return { error: 'partial needs --followup <task id> (the task that brings it to its bar)' };
  if (followup === t.id) return { error: 'a task cannot be its own follow-up' };
  if (!(b.tasks || []).some((x) => x.id === followup)) return { error: `No follow-up task ${followup}` };
  if (!['doing', 'done', PARTIAL].includes(t.status)) return { error: `${t.id} is ${t.status}: only a task merged below its bar (doing, done or partial) can be marked partial` };
  const ln = lane || laneOf(t);
  if (!LANES.includes(ln)) return { error: `unknown lane ${ln} (lanes: ${LANES.join(', ')})` };
  const chainOf = partialsWaitingOn(b, t.id);
  const overLimit = legacy || chainOf.length ? [] : countedPartials(b, ln, t.id).map((p) => p.id);
  return { lane: ln, chainOf, overLimit };
}

/** The debt list the dashboard and status show: every open partial with its follow-up chain, oldest first. */
export function debtList(b) {
  return openPartials(b).map((t) => ({
    id: t.id, title: t.title, phase: t.phase, lane: partialLane(t), legacy: !!t.partial?.legacy, forced: !!t.partial?.forced,
    reason: t.partial?.reason || '', followup: t.partial?.followup || null, at: t.partial?.at || null, chain: followupChain(b, t.id),
    counted: !t.partial?.legacy,
  })).sort((x, y) => String(x.id).localeCompare(String(y.id)));
}

/** One line per open partial for status and gate output: `P2-054 -> P2-096 (partial) -> P2-101 (todo)`. */
export function debtLine(d) {
  return `${d.id} -> ${d.chain.map((c) => `${c.id} (${c.status})`).join(' -> ') || '?'}${d.legacy ? ' [legacy]' : ` [lane ${d.lane}]`}`;
}

/** Gate reason for open partials among `tasks` (already filtered to the gate's phases), or null. */
export function gateReason(b, tasks) {
  const open = tasks.filter((t) => t.status === PARTIAL);
  if (!open.length) return null;
  return `Open partials (merged below the bar; close each with task.mjs done <id> once its follow-up brings it to the bar): ${open.map((t) => `${t.id} (follow-up ${t.partial?.followup || '?'})`).join(', ')}`;
}
