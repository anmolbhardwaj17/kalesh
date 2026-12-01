// Acceptance templates by task type (P2-131, system audit S6): the pure logic behind task.mjs add, add-json and edit --type,
// harness/bin/apply_templates.mjs and harness/bin/accept_check.mjs. The lines live in harness/data/accept_templates.json (its
// _doc says how a line is written). Node built-ins only; nothing here writes a file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLookWork } from './partials.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEMPLATES_FILE = path.join(HERE, '..', 'data', 'accept_templates.json');
export const RULES_FILE = path.join(HERE, '..', 'data', 'rules.json');

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
export const loadTemplates = (file = TEMPLATES_FILE) => readJSON(file, null);
export const loadRules = (file = RULES_FILE) => readJSON(file, { rules: [] });

/** Statuses of a backlog task that count as closed: a type and a template are not asked of them. */
export const CLOSED = new Set(['done', 'partial', 'skipped']);
/** Tasks the check and the apply script look at: todo and blocked ones of P2 and later. `doing` is left alone. */
export const isOpenTask = (t) => ['todo', 'blocked'].includes(t.status) && /^P(\d+)/.test(t.phase || '') && Number(/^P(\d+)/.exec(t.phase)[1]) >= 2;

const SUFFIX = /\s+\(pending: ([A-Za-z0-9-]+)\)\s*$/;
/** The criterion without its (pending: ...) suffix. */
export const baseText = (s) => String(s).replace(SUFFIX, '').trim();
export const pendingTask = (s) => (SUFFIX.exec(String(s)) || [])[1] || null;
const norm = (s) => baseText(s).toLowerCase().replace(/[`*_]/g, '').replace(/\s+/g, ' ');

// ---- type guess ----

const REEL_RE = /\b(reels?|beat map)\b/i;
const MISSION_RE = /^M\d{2}\b/;
// Places the game builds (looked at by eye): the strong patterns win over every other title word.
const STRONG_AREA_RE = /(^area pass|golden street(?! props)|\bhero roads?\b|rail yard|monsoon state|blue line viaduct|\bstreet life\b|backdrop ring)/i;
// Engine and gameplay code and anything the player operates, not a place or a prop.
const SYSTEM_RE = /\b(camera|mouse look|climb|entry and exit|HUD|UI and text|fonts?|presets|anti-aliasing|time of day switch|breakable|signature presence|faces for|mixamo|LOD rings|render budget|trip skip|fast travel|cutscene|dialogue line|city life|stand-in lead|plan phase|style switches|floating origin|moving trains|credits\b)/i;
const STRONG_TOOLING_RE = /(cheap checks|bake refuses|world logic checks|shimmer check|benchmark board|pilot verification|photos wanted|map inspector|layout study, blueprint|parts spec and intake|^asset library:|^rules:|\b(grey test|owner's) page\b|\bplay copy\b)/i;
// Perf measurement in the game (scenarios and budgets): system work, even when it is part of a verification batch (P2-229).
const PERF_RE = /\b(perf|performance|frame time)\b/i;
// A planner task that does not plan (agent files, consolidation, design docs, a rulebook) takes the doc lines of the planner
// template, which switch on by this regex over the title (accept_templates.json plan_* `when`, doc_* `unless`).
export const PLAN_TITLE_RE = /\b(plan|replan|phase|backlog)\b/i;
const STRONG_PROP_RE = /(national flag)/i;
const STRONG_LOOK_RE = /(night city look|night street light|shop interiors|surface shader|road surfaces|ground and parking|tunnel polish|road medians|small motion)/i;
const MAP_RE = /\b(grey test|bake|map inspector|map data|names registry|map facts|place registry|closure kit|data pipeline|lane model|road (widths|heights|network|map)|final road map|map in the pipeline|ground model|tiles?|level crossings?|exits? X\d|near edge|far edge|rail layer|metro layer|water network|district zoning|fly mode)\b/i;
const LANDMARK_RE = /\b(landmarks?|India Gate|Statesman House|Loha Pul|Khanna's farmhouse|Metro stations?|Recognisable buildings)\b/i;
const AREA_RE = /\b(south spine|Hauz Khas|Sanjay Van|Bela basti|floodplain|Shakarpur den|Yellow Line|NH-48 frontage|pedestrian subways?|institutions|CP Central Park|car-free streets|Chandni Chowk as it looks|airport|Interior kit|drive-through roads|street dressing)\b/i;
const VEHICLE_RE = /\b(vehicles?|autos?|traffic|vehicle parts)\b/i;
const PROP_RE = /\b(props?|street furniture|signage|billboards?|flags?|asset library|sign ?boards?|boats?|vegetation|laundry|trees|sign atlases)\b/i;
const TOOLING_RE = /(task\.mjs|dashboard|\bregistry\b|ledger|triage|\bexam\b|promises|process registry|reaper|size checks|consolidate|agent files|briefs?\b|builds:|app icon|rule registry|asset (intake|contract)|uploads checked|standing pages|zone states|walk shots|independent art director|reality scores|state off task|target board|candidate target|STYLE_BIBLE|checks? (on|in))/i;

/**
 * The type of a task: its `type` field, else a guess from the agent, kind and title. Returns { type, why }. The guess is
 * only used to name a missing type; the strict types (look, area, landmark, prop) are refused without one at add time.
 */
export function guessType(t) {
  if (t?.type) return { type: t.type, why: 'set' };
  const title = String(t?.title || '');
  const agent = t?.agent || 'builder';
  if (agent === 'planner') return { type: 'planner', why: 'agent planner' };
  if (agent === 'content-writer' || t?.kind === 'content') return { type: 'content', why: 'content' };
  if (agent === 'art-director' || t?.kind === 'art') return { type: 'art', why: 'art' };
  if (agent === 'orchestrator') return { type: 'owner', why: 'agent orchestrator' };
  if (agent === 'verifier') return { type: 'audit', why: 'agent verifier' };
  if (MISSION_RE.test(title)) return { type: 'mission', why: 'title Mxx' };
  if (REEL_RE.test(title)) return { type: 'reel', why: 'reel' };
  if (t?.kind === 'bug' && !isLookWork(t)) return { type: 'bug', why: 'kind bug' };
  if (PERF_RE.test(title) && !/\bchecks?\b/i.test(title)) return { type: 'system', why: 'perf title' };
  if (STRONG_TOOLING_RE.test(title)) return { type: 'tooling', why: 'tooling title' };
  if (STRONG_PROP_RE.test(title)) return { type: 'prop', why: 'prop title' };
  if (STRONG_LOOK_RE.test(title)) return { type: 'look', why: 'look title' };
  if (/^render budget/i.test(title)) return { type: 'system', why: 'system title' };
  if (STRONG_AREA_RE.test(title)) return { type: 'area', why: 'area title' };
  if (SYSTEM_RE.test(title)) return { type: 'system', why: 'system title' };
  if (MAP_RE.test(title)) return { type: 'map', why: 'map title' };
  if (TOOLING_RE.test(title)) return { type: 'tooling', why: 'tooling title' };
  if (LANDMARK_RE.test(title)) return { type: 'landmark', why: 'landmark title' };
  if (VEHICLE_RE.test(title)) return { type: 'vehicle', why: 'vehicle title' };
  if (AREA_RE.test(title)) return { type: 'area', why: 'area title' };
  if (PROP_RE.test(title)) return { type: 'prop', why: 'prop title' };
  if (isLookWork(t)) return { type: 'look', why: 'look work' };
  return { type: 'system', why: 'default' };
}

// ---- lines ----

/**
 * Whether a line is switched on for a task of a type (P2-229): `types` (only these types) and `notTypes` (never these), then
 * `when` (a regex that must match) and `unless` (a regex that must not), over the title and desc, or over the title only
 * when the line says `"in": "title"` (a word like camera in a desc is often incidental: "re-shot at the same camera").
 */
export function lineOn(l, t, type) {
  if (Array.isArray(l.types) && !l.types.includes(type)) return false;
  if (Array.isArray(l.notTypes) && l.notTypes.includes(type)) return false;
  const text = l.in === 'title' ? String(t?.title || '') : `${t?.title || ''} ${t?.desc || ''}`;
  if (l.when && !new RegExp(l.when, 'i').test(text)) return false;
  if (l.unless && new RegExp(l.unless, 'i').test(text)) return false;
  return true;
}

/** The most template lines added to a task beyond its own (process review E, 2026-11-21). */
export const MAX_TEMPLATE_LINES = 3;
// The "green" line goes last: the builder's own checks and the report already carry it, so it is the first to fall off the cap.
const LAST_COMMON = new Set(['green']);

/** The template lines of a type for a task, in order: common (green last), the type's, and the bug lines when the task kind is bug (not for a noBugLines type). */
export function linesFor(tpl, type, t) {
  const common = tpl.common || [];
  const out = [...common.filter((l) => !LAST_COMMON.has(l.id)), ...(tpl.lines?.[type] || []), ...common.filter((l) => LAST_COMMON.has(l.id))];
  // P2-480: a type in noBugLines (fix) keeps its own lines only, whatever the task kind
  if (t?.kind === 'bug' && type !== 'bug' && !(tpl.noBugLines || []).includes(type)) out.push(...(tpl.bug_lines || []));
  if (type === 'bug') out.push(...(tpl.bug_lines || []));
  return out.filter((l) => lineOn(l, t || {}, type));
}

/**
 * The state of the check behind a line: { hard: true } or { hard: false, task }. A line with a rule is hard when the rule is
 * enforced (or not enforced and there is no task: only a reader judges it) and pending on the rule's task otherwise; a line
 * with only a task is pending until that task is done (backlog given) or always pending (no backlog).
 */
export function lineState(line, rules, backlog) {
  const row = line.rule ? (rules.rules || []).find((r) => r.id === line.rule) : null;
  if (row) {
    if (row.status === 'enforced') return { hard: true };
    if (row.status === 'pending' && row.task) return { hard: false, task: row.task, ...(isSkipped(row.task, backlog) ? { skipped: true } : {}) };
    if (line.task) return taskState(line.task, backlog);
    return { hard: true };
  }
  if (line.task) return taskState(line.task, backlog);
  return { hard: true };
}
// Only a done task built its check: a partial one left part of it, a skipped one built none (accept_check flags a line that
// waits on a skipped task, so the template is re-pointed instead of the line hardening by itself; P2-229).
function taskState(id, backlog) {
  const t = backlog?.tasks?.find((x) => x.id === id);
  if (t && t.status === 'done') return { hard: true };
  return { hard: false, task: id, ...(isSkipped(id, backlog) ? { skipped: true } : {}) };
}
const isSkipped = (id, backlog) => backlog?.tasks?.some((x) => x.id === id && x.status === 'skipped') || false;

/**
 * The state of a line for one task: lineState, except that a line pending on the task itself is hard (P2-229): the task that
 * builds the check must pass it at its own end ("reel preflight passes" on the preflight task), never wait for itself.
 */
export function lineStateFor(line, t, ctx) {
  const st = lineState(line, ctx.rules, ctx.backlog);
  return !st.hard && t?.id && st.task === t.id ? { hard: true } : st;
}

/** The written criterion of a line for a task: placeholders filled and the (pending: <task>) suffix when its check is not built. */
export function renderLine(line, t, ctx) {
  const text = String(line.text).replace(/\{id\}/g, t?.id || '<id>');
  const st = lineStateFor(line, t, ctx);
  return st.hard ? text : `${text} (pending: ${st.task})`;
}

/** Whether an existing acceptance line covers a template line (same text, or the line's `covers` regex matches). */
export function covered(line, accept) {
  const re = line.covers ? new RegExp(line.covers, 'i') : null;
  const own = norm(String(line.text).replace(/\{id\}/g, ''));
  return (accept || []).some((a) => { const n = norm(a); return n.startsWith(own.slice(0, 60)) || (re && re.test(a)); });
}

/**
 * The template lines a task takes (process review E): only lines whose check is built (hard), at most MAX_TEMPLATE_LINES.
 * A line pending on a task that is skipped, parked (DEFERRED.md) or not built yet is dropped, never written as "(pending: X)";
 * it comes back when its task is done and the template is applied again.
 */
export function templateLines(tpl, type, t, ctx) {
  return linesFor(tpl, type, t).filter((l) => lineStateFor(l, t, ctx).hard).slice(0, MAX_TEMPLATE_LINES);
}

/**
 * The template lines a task still lacks, rendered: [{ id, text }]. `accept` is the task's current acceptance.
 * Nothing is removed or reworded; an existing line that covers a template line is kept as it is.
 */
export function missingLines(tpl, type, t, ctx, accept = t?.accept || []) {
  return templateLines(tpl, type, t, ctx).filter((l) => !covered(l, accept)).map((l) => ({ id: l.id, text: renderLine(l, t, ctx) }));
}

/** The new acceptance list of a task for a type: its old lines first, then the missing template lines. */
export function appendTemplate(tpl, type, t, ctx) {
  const add = missingLines(tpl, type, t, ctx);
  return { accept: [...(t.accept || []), ...add.map((a) => a.text)], added: add };
}

/**
 * Template lines of a task that carry a "(pending: X)" suffix. Returns [{ index, from, to }]: `to` is the plain line when the
 * check is built now (X done or rule enforced), and null when it is not (X skipped, parked or unbuilt): drop the line
 * (process review E). Only lines whose base text is a template line of the task's type are touched.
 */
export function hardenable(tpl, t, ctx) {
  const type = t.type;
  if (!type) return [];
  const lines = linesFor(tpl, type, t);
  const out = [];
  (t.accept || []).forEach((a, index) => {
    const pend = pendingTask(a);
    if (!pend) return;
    const base = norm(a);
    const l = lines.find((x) => norm(String(x.text).replace(/\{id\}/g, t.id || '')) === base);
    if (!l) return;
    out.push({ index, from: a, to: lineStateFor(l, t, ctx).hard ? baseText(a) : null });
  });
  return out;
}

// ---- the check ----

/** Problems of one open task: [] when it has a known type, at least minLines lines and every template line. */
export function checkTask(tpl, t, ctx) {
  const probs = [];
  if (!t.type) probs.push('no type');
  else if (!tpl.types.includes(t.type)) probs.push(`unknown type ${t.type}`);
  const n = (t.accept || []).length;
  if (n < tpl.minLines) probs.push(`${n} acceptance lines (need ${tpl.minLines})`);
  if (t.type && tpl.types.includes(t.type)) {
    const miss = missingLines(tpl, t.type, t, ctx);
    if (miss.length) probs.push(`missing template lines: ${miss.map((m) => m.id).join(', ')}`);
    const stale = hardenable(tpl, t, ctx);
    if (stale.length) probs.push(`${stale.length} "(pending: X)" line(s) to ${stale.some((h) => h.to === null) ? 'drop or ' : ''}harden: run apply_templates.mjs --harden`);
  }
  return probs;
}

/** Offenders over a backlog: [{ id, title, type, problems }] for every open task with a problem. */
export function offenders(tpl, backlog, ctx) {
  const c = { ...ctx, backlog };
  const out = [];
  for (const t of backlog.tasks || []) {
    if (!isOpenTask(t)) continue;
    const problems = checkTask(tpl, t, c);
    if (problems.length) out.push({ id: t.id, title: t.title, type: t.type || null, problems });
  }
  return out;
}

/** Open tasks whose desc has no `Pillar: <name>` line (a warning; VERIFY.md "Pillars in every phase plan"). */
export const withoutPillar = (backlog) => (backlog.tasks || []).filter((t) => isOpenTask(t) && !/\bPillar:\s*\S/.test(t.desc || '')).map((t) => t.id);

/**
 * task.mjs add and add-json: resolves the type of a new task. `given` is the --type or JSON type. Returns { type } or
 * { error }. Without a type, a task that looks like a look, area, landmark or prop task is refused; anything else takes the guess.
 */
export function typeForNewTask(tpl, t, given) {
  if (given !== undefined && given !== null && given !== '' && given !== true) {
    if (!tpl.types.includes(String(given))) return { error: `unknown --type ${given} (types: ${tpl.types.join(', ')})` };
    return { type: String(given) };
  }
  const g = guessType(t);
  if (tpl.strict.includes(g.type)) {
    return { error: `this looks like a ${g.type} task (${g.why}): pass --type ${g.type} (or ${tpl.types.filter((x) => x !== g.type).join(', ')}) so the ${g.type} acceptance lines are attached` };
  }
  return { type: g.type };
}
