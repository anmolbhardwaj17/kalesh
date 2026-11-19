// Independent rescores (P2-260, harness/design/REALITY_MATCH.md "Scorer"): the two counting write paths besides the look
// judge. A verifier or critic report file becomes scorer `critic` (reality.mjs critic <file>), the owner's score from the
// Props page becomes scorer `owner` (POST /api/props/score). Pure: the caller gives the repo checks (task, commit, kind).
//
// Report file, markdown (what a verifier returns under SCORES) or JSON with the same fields:
//   role: verifier            (or critic; builder and anything else is refused)
//   task: P2-155              (a task of the backlog)
//   commit: cff2f30b          (the snapshot commit the scores were given on; it must hold a "[P2-155] ..." commit)
//   date: 2026-11-19          (optional, default today; never in the future)
//   | kind | shape | size | material | wear | detail | mounting | light | game | why |
//   |---|---|---|---|---|---|---|---|---|---|
//   | bollard_steel | 8: same taper as the photo | 8.5: 0.9 m | 6: paint too clean | ... | reads as the real one |
// A line cell is the score (0 to 10 in halves), then its one-line why after ':', '-', '(' or a space. Every line under 8
// needs its own why; a line at 8 or more may lean on the row's `why` (or `note`) column. A `<line> why` column works too.
// JSON: {role, task, commit, date, objects: [{id (or kind), scores: {8 lines}, why: {line: text}, note}]}.
import crypto from 'node:crypto';
import { LINES, checkScores, applyScore, counts, scorerOf } from './scores.mjs';

export const CRITIC_ROLES = ['verifier', 'critic'];
/** A line below this needs its own why; at or above it the row's why may stand for it. */
export const OWN_WHY_BELOW = 8;
export const TASK_RE = /^P\d+[A-Z]?-\d+$/;
export const COMMIT_RE = /^[0-9a-f]{7,40}$/;

const clean = (s) => String(s ?? '').replace(/[*`]/g, '').trim();
const colName = (s) => clean(s).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

/** One line cell: {score, why} ("8", "8: why", "8 - why", "8 (why)", "8 why"); score NaN when it is not a number. */
export function parseCell(cell) {
  const m = /^(\d+(?:\.\d+)?)(.*)$/s.exec(clean(cell));
  if (!m) return { score: NaN, why: '' };
  const why = m[2].replace(/^\s*(?:[:;,(\-–]|\/)\s*/, '').replace(/\)\s*$/, '').trim();
  return { score: Number(m[1]), why };
}

/** Parses the markdown form: the `key: value` lines before the table and the first table with a kind (or id) column. */
export function parseCriticMarkdown(text) {
  const out = { objects: [] };
  const lines = String(text).split(/\r?\n/);
  let header = null;
  for (const raw of lines) {
    const l = raw.trim();
    if (!l.startsWith('|')) {
      if (header) { if (out.objects.length) break; else continue; }
      const kv = /^(?:[-*]\s*)?\**\s*(role|task|commit|date|at)\s*\**\s*:\s*(.+)$/i.exec(l);
      if (kv) out[kv[1].toLowerCase() === 'at' ? 'date' : kv[1].toLowerCase()] = clean(kv[2]);
      continue;
    }
    const cells = l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    if (!header) {
      const names = cells.map(colName);
      if (names.some((n) => n === 'kind' || n === 'id' || n === 'object')) header = names;
      continue;
    }
    if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')) continue;
    const get = (n) => { const i = header.indexOf(n); return i >= 0 ? cells[i] ?? '' : undefined; };
    const id = clean(get('kind') ?? get('id') ?? get('object'));
    const scores = {};
    const why = {};
    for (const line of LINES) {
      const cell = get(line);
      if (cell === undefined || clean(cell) === '') continue;
      const p = parseCell(cell);
      scores[line] = p.score;
      const own = get(`${line} why`);
      why[line] = clean(own) || p.why;
    }
    out.objects.push({ id, scores, why, note: clean(get('why') ?? get('note') ?? '') });
  }
  return out;
}

/** The report as one shape from either form (a parsed JSON object, or the markdown text). */
export function normalizeCriticReport(input) {
  const r = typeof input === 'string' ? parseCriticMarkdown(input) : input && typeof input === 'object' ? input : null;
  if (!r) return null;
  const objects = Array.isArray(r.objects) ? r.objects.map((o) => {
    const scores = {};
    const why = {};
    for (const [k, v] of Object.entries(o?.scores || {})) {
      if (typeof v === 'string') { const p = parseCell(v); scores[k] = p.score; if (p.why) why[k] = p.why; } else scores[k] = v;
    }
    for (const [k, v] of Object.entries(o?.why || {})) if (clean(v)) why[k] = clean(v);
    return { id: clean(o?.id ?? o?.kind), scores, why, note: clean(o?.note ?? '') };
  }) : r.objects;
  return { role: clean(r.role).toLowerCase(), task: clean(r.task), commit: clean(r.commit).toLowerCase(), date: clean(r.date ?? r.at ?? ''), objects };
}

/** A hash of what a report says (role, task, commit, objects): the same report is never recorded twice. */
export function reportHash(rep) {
  return crypto.createHash('sha256').update(JSON.stringify([rep.role, rep.task, rep.commit, rep.objects])).digest('hex').slice(0, 16);
}

/** Checks a normalized critic report against the repo: ctx {taskExists(id), commitOf(c) -> full sha or null,
 * holdsTask(sha, task), today 'YYYY-MM-DD'}. Returns a list of problems (empty: it may be recorded). */
export function checkCriticReport(rep, ctx = {}) {
  if (!rep || typeof rep !== 'object') return ['not a report (markdown with role, task, commit and a table, or JSON)'];
  const bad = [];
  if (!rep.role) bad.push('no role (verifier or critic)');
  else if (!CRITIC_ROLES.includes(rep.role)) bad.push(`role ${rep.role} cannot score: only a verifier or critic report counts (a builder score is a self score, reality.mjs score)`);
  if (!TASK_RE.test(rep.task || '')) bad.push(`no task id (task: P2-155)${rep.task ? `, got ${rep.task}` : ''}`);
  else if (ctx.taskExists && !ctx.taskExists(rep.task)) bad.push(`task ${rep.task} is not in the backlog`);
  if (!COMMIT_RE.test(rep.commit || '')) bad.push(`no snapshot commit (commit: <sha>)${rep.commit ? `, got ${rep.commit}` : ''}`);
  else if (ctx.commitOf) {
    const sha = ctx.commitOf(rep.commit);
    if (!sha) bad.push(`commit ${rep.commit} is not a commit of this repo`);
    else if (TASK_RE.test(rep.task || '') && ctx.holdsTask && !ctx.holdsTask(sha, rep.task)) bad.push(`commit ${rep.commit} does not hold the work of ${rep.task} (no "[${rep.task}] ..." commit in its history)`);
  }
  const today = ctx.today || new Date().toISOString().slice(0, 10);
  if (rep.date) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(rep.date) || Number.isNaN(Date.parse(rep.date.slice(0, 10)))) bad.push(`date ${rep.date} is not YYYY-MM-DD`);
    // one day of slack: the owner's clock is India time, the tools' today is UTC
    else if (rep.date.slice(0, 10) > new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10)) bad.push(`date ${rep.date} is in the future`);
  }
  if (!Array.isArray(rep.objects) || !rep.objects.length) bad.push('no objects (a table row or an objects entry per kind)');
  return bad;
}

/** A counting score of `prev` that a new score of `date` must not replace: a newer one, or the owner's of the same day. */
export function standingScore(prev, date) {
  if (!prev || !counts(prev) || !prev.date) return null;
  if (prev.date > date || (prev.date === date && scorerOf(prev) === 'owner')) return `a newer ${scorerOf(prev)} score (${prev.date}) stands`;
  return null;
}

/** The lines of an object that lack a why (a line under OWN_WHY_BELOW needs its own; others may use the row note). */
export function missingWhy(o) {
  return LINES.filter((l) => !o.why?.[l] && (Number(o.scores[l]) < OWN_WHY_BELOW || !o.note));
}

/** Records a critic report (already checked) as scorer critic. known(id): the kind exists (catalog, scores or asset
 * library). A row with a bad or unknown id, a missing line, a missing why, a repeat or a newer standing score is
 * skipped with its reason, never half recorded. Returns {written, skipped}. */
export function recordCriticScores(data, rep, { rel = null, sha = null, known = () => true, refsOf = () => undefined, viewOf = () => null, today } = {}) {
  if (data.objects !== undefined && !Array.isArray(data.objects)) throw new Error('the scores file has no objects list: nothing written');
  const date = (rep.date || today || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const short = (sha || rep.commit).slice(0, 7);
  const written = [];
  const skipped = [];
  const seen = new Set();
  for (const o of rep.objects) {
    const id = o.id;
    if (!/^[a-z0-9_]+$/.test(id)) { skipped.push({ id, why: 'bad object id' }); continue; }
    if (seen.has(id)) { skipped.push({ id, why: 'listed twice in the report' }); continue; }
    seen.add(id);
    if (!known(id)) { skipped.push({ id, why: 'not a known object kind (reality catalog, scores or asset library)' }); continue; }
    const missing = checkScores(o.scores);
    if (missing.length) { skipped.push({ id, why: `not scored on every line (${missing.join('; ')})` }); continue; }
    const noWhy = missingWhy(o);
    if (noWhy.length) { skipped.push({ id, why: `no why for ${noWhy.map((l) => `${l} (${o.scores[l]})`).join(', ')}` }); continue; }
    const stands = standingScore((data.objects || []).find((x) => x.id === id), date);
    if (stands) { skipped.push({ id, why: stands }); continue; }
    const refs = refsOf(id);
    written.push(applyScore(data, id, o.scores, {
      scorer: 'critic', by: `${rep.role} ${rep.task} ${short}`, date, task: rep.task, commit: short,
      note: o.note || LINES.filter((l) => o.scores[l] < OWN_WHY_BELOW).map((l) => `${l}: ${o.why[l]}`).join('; '),
      why: Object.fromEntries(LINES.map((l) => [l, o.why[l] || o.note])),
      source: { report: rel, role: rep.role, task: rep.task, commit: short },
      // the bar of the kind's view class in the asset library (road 7.5, walk-up 8; owner 2026-11-19)
      view: viewOf(id),
      ...(refs?.length ? { refs } : {}),
    }));
  }
  return { written, skipped };
}

/** The owner's score from the Props page as scorer owner: every line in halves, an optional note in their words. */
export function recordOwnerScore(data, id, scores, { note = '', now = new Date(), view = null } = {}) {
  const s = Object.fromEntries(LINES.map((l) => [l, scores?.[l] === '' || scores?.[l] == null ? undefined : Number(scores[l])]));
  return applyScore(data, id, s, {
    scorer: 'owner', by: 'owner (Props page)', date: now.toISOString().slice(0, 10), task: null,
    note: String(note || '').trim().slice(0, 2000), source: { page: 'props', at: now.toISOString() }, view,
  });
}
