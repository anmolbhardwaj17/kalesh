// Reality match scores (P2-069, harness/design/REALITY_MATCH.md "For each object"): the 8 lines, the pass rule, the
// status of a catalog entry and the owner's redo requests. Pure except readJSONL/appendJSONL helpers at the end.
import fs from 'node:fs';

export const LINES = ['shape', 'size', 'material', 'wear', 'detail', 'mounting', 'light', 'game'];
export const LINE_TEXT = {
  shape: 'Shape and proportion', size: 'Real size', material: 'Material and colour', wear: 'Wear and age',
  detail: 'Detail at play distance', mounting: 'Mounting and context', light: 'Light response', game: 'Game language',
};
/** Pass: average 8 or more and no line under 6. */
export const PASS_AVG = 8;
export const PASS_MIN = 6;
/** The bar by how close the player gets to a kind (owner 2026-11-19, decisions.md "Prop bar by how close the player
 * gets"): a kind seen mostly from the road passes at an average of 7.5, a walk-up kind keeps 8; no line under 6 for
 * both. The class is the kind's `view` in the asset library (harness/data/asset_library.json), never chosen per score;
 * a kind with no class keeps the walk-up bar. */
export const VIEW_CLASSES = ['road', 'walkup'];
export const VIEW_BARS = { road: { average: 7.5, min: PASS_MIN }, walkup: { average: 7.5, min: PASS_MIN } };
export const barOf = (view) => VIEW_BARS[view] || VIEW_BARS.walkup;
/** id -> view class from the asset library data ({kinds: [{id, view}]}); kinds with no class are left out. */
export function viewClasses(lib) {
  return new Map((lib?.kinds || []).filter((k) => VIEW_CLASSES.includes(k.view)).map((k) => [k.id, k.view]));
}
/** The view class of a record: the one given (from the library), else none (the walk-up bar). */
const viewOf = (rec, view) => (VIEW_CLASSES.includes(view) ? view : null);
export const STATUSES = ['ok', 'unverified', 'redo', 'in_progress', 'not_scored', 'missing'];

/** P2-137 (system audit S8, S17): who gave a score. Only an independent scorer counts for pass and for placement: the
 * board or reality critic (a verifier rescore is a critic score), the look judge (judge.mjs record) and the owner. A
 * builder score is a self score: it shows, marked unverified, and never passes an object. */
export const SCORERS = ['builder', 'critic', 'judge', 'owner'];
export const COUNTING = new Set(['critic', 'judge', 'owner']);

/** The scorer of a record: its `scorer` field, else read from the free text `by` of the scores written before P2-137
 * (none of those came from an independent scorer, so anything unclear is a builder self score). */
export function scorerOf(rec) {
  if (!rec) return null;
  if (SCORERS.includes(rec.scorer)) return rec.scorer;
  const by = String(rec.by || '').toLowerCase();
  if (/\bself\b|builder/.test(by) || !by) return 'builder';
  if (/^look judge\b/.test(by)) return 'judge';
  return 'builder';
}
/** True when the record's scorer is one whose score counts (critic, judge, owner). */
export const counts = (rec) => COUNTING.has(scorerOf(rec));
/** The numbers meet the bar of the kind's view class (`view`: road 7.5, walk-up or none 8; no line under 6), whoever
 * gave them. A full score set is always judged again under the class (a stored `meets` is only read for records
 * without one), so a class change re-reads every score. */
export function meetsBar(rec, view = null) {
  if (!rec) return false;
  if (rec.scores && LINES.every((l) => typeof rec.scores[l] === 'number')) return judge(rec.scores, viewOf(rec, view)).pass;
  if (typeof rec.meets === 'boolean') return rec.meets;
  return !!rec.pass;
}
/** A pass that counts: the bar of its view class is met and the scorer is independent. */
export const countedPass = (rec, view = null) => meetsBar(rec, view) && counts(rec);
/** The one round rule (owner 2026-11-24, decisions.md "Look tasks merge after one round at critic 7.0"): a look task
 * whose critic score is 7.0 or more with no line under 6 merges after round 1 as done, the bar for the golden street.
 * Only a critic score given on or after the rule's day counts: a critic REDO from before it was a redo under the old
 * rounds. The stored record is never changed: its `pass` stays the prop bar (7.5). */
export const ONE_ROUND = { average: 7, min: PASS_MIN, from: '2026-11-24' };
export function oneRoundPass(rec) {
  if (!rec || scorerOf(rec) !== 'critic' || String(rec.date || '') < ONE_ROUND.from) return false;
  if (!rec.scores || !LINES.every((l) => typeof rec.scores[l] === 'number')) return false;
  const j = judge(rec.scores);
  return j.average >= ONE_ROUND.average && j.min >= ONE_ROUND.min;
}
/** The kinds that may stand on the street (P2-160, P2-351): the latest counting score of each object (critic, judge or
 * owner; its history included; a builder self score never passes a kind nor takes a pass away) is a counted pass of
 * the prop bar (its stored `pass`) or passes the one round rule (read from its lines). `objects` the reality_scores.json
 * list. Returns id -> {pass, oneRound, rec, why, oneWhy}. */
export function streetStanding(objects) {
  const out = new Map();
  for (const o of objects || []) {
    const rows = [...(o.history || []), o].filter((r) => COUNTING.has(r.scorer));
    const last = rows[rows.length - 1];
    if (!last) continue;
    const bar = !!last.pass;
    const one = oneRoundPass(last);
    const oneWhy = one ? `one round rule (critic ${judge(last.scores).average} on ${last.date}, no line under ${ONE_ROUND.min})` : null;
    out.set(o.id, { pass: bar || one, oneRound: one, rec: last, why: bar ? 'prop bar' : oneWhy || 'under the bar', oneWhy });
  }
  return out;
}

/** Writes scorer, verified, view, meets and the counted pass on a record under its view class (old records gain them;
 * idempotent). */
export function normalizeRecord(rec, view = null) {
  if (!rec || rec.average == null) return rec;
  const v = viewOf(rec, view);
  const meets = meetsBar(rec, v);
  rec.scorer = scorerOf(rec);
  rec.verified = COUNTING.has(rec.scorer);
  if (v) rec.view = v; else delete rec.view;
  rec.meets = meets;
  rec.pass = meets && rec.verified;
  // a status the score set (not one set by hand with setStatus) follows the bar of its class
  if (!rec.statusByHand && ['redo', 'ok', 'unverified'].includes(rec.status)) rec.status = !meets ? 'redo' : rec.verified ? 'ok' : 'unverified';
  return rec;
}

/** Checks a score set: every line present, a whole or half number 0 to 10. Returns a list of problems. */
export function checkScores(scores) {
  const bad = [];
  for (const l of LINES) {
    const v = scores?.[l];
    if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(`${l}: missing`);
    else if (v < 0 || v > 10 || Math.round(v * 2) !== v * 2) bad.push(`${l}: ${v} is not 0 to 10 in halves`);
  }
  return bad;
}

/** Average (two decimals), the lowest line and pass under the bar of the view class (none: the walk-up bar, 8). */
export function judge(scores, view = null) {
  const bar = barOf(view);
  const vals = LINES.map((l) => Number(scores[l]));
  const average = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  const min = Math.min(...vals);
  const low = LINES.filter((l) => Number(scores[l]) < bar.min);
  return { average, min, low, bar: bar.average, pass: average >= bar.average && min >= bar.min };
}

/** Adds or replaces the score of one object in the scores file data ({objects: [...]}); the previous score goes to
 * `history`. meta: {scorer, task, by, date, commit, sheet, refs, note, extra, source, why (a critic's why per line)}. scorer is one of SCORERS
 * (builder by default); `pass` is true only when the bar is met and the scorer counts, `meets` says the bar alone.
 * Returns the new record. */
export function applyScore(data, id, scores, meta = {}) {
  const scorer = meta.scorer ?? 'builder';
  if (!SCORERS.includes(scorer)) throw new Error(`score ${id}: scorer ${scorer} is not one of ${SCORERS.join(', ')}`);
  if (!/^[a-z0-9_]+$/.test(String(id))) throw new Error(`score: bad object id ${id}`);
  const bad = checkScores(scores);
  if (bad.length) throw new Error(`score ${id}: ${bad.join('; ')}`);
  data.objects ||= [];
  const i = data.objects.findIndex((o) => o.id === id);
  const prev = i >= 0 ? data.objects[i] : null;
  const view = viewOf(null, meta.view);
  const j = judge(scores, view);
  const verified = COUNTING.has(scorer);
  const rec = {
    id,
    task: ('task' in meta ? meta.task : prev?.task) ?? null,
    date: meta.date ?? new Date().toISOString().slice(0, 10),
    scorer,
    verified,
    by: meta.by ?? (scorer === 'builder' ? 'builder (self score)' : scorer),
    ...(meta.commit ? { commit: meta.commit } : {}),
    ...(meta.source ? { source: meta.source } : {}),
    sheet: meta.sheet ?? prev?.sheet ?? `harness/reports/reality/${id}.jpg`,
    refs: meta.refs ?? prev?.refs ?? [],
    scores: Object.fromEntries(LINES.map((l) => [l, Number(scores[l])])),
    ...(view ? { view } : {}),
    ...(meta.extra ? { extra: meta.extra } : {}),
    ...(meta.why ? { why: meta.why } : {}),
    average: j.average,
    meets: j.pass,
    pass: j.pass && verified,
    notes: meta.note ?? prev?.notes ?? '',
    // a new score ends a fix round: in_progress drops; redo stays only while it does not meet the bar; a self score
    // that meets it waits for an independent scorer (unverified)
    status: !j.pass ? 'redo' : verified ? 'ok' : 'unverified',
    round: prev ? (prev.round || 1) + (prev.average == null || meetsBar(prev, view) ? 0 : 1) : 1,
    history: [...(prev?.history || []), ...(prev && prev.average != null ? [{ date: prev.date, scorer: scorerOf(prev), by: prev.by, average: prev.average, pass: countedPass(prev, view), scores: prev.scores }] : [])].slice(-6),
  };
  if (i >= 0) data.objects[i] = rec; else data.objects.push(rec);
  return rec;
}

/** Sets the work status of a scored or unscored object (in_progress while a builder fixes it, redo by hand). */
export function setStatus(data, id, status, note) {
  if (!['redo', 'in_progress', 'ok'].includes(status)) throw new Error(`status ${status}: use redo, in_progress or ok`);
  data.objects ||= [];
  let rec = data.objects.find((o) => o.id === id);
  if (!rec) { rec = { id, scores: null, average: null, pass: null }; data.objects.push(rec); }
  rec.status = status;
  rec.statusByHand = true;
  if (note) rec.notes = note;
  return rec;
}

/** The status of a catalog entry: missing (the game does not draw it), in_progress, redo (below the bar, or the owner
 * asked for a redo after its last score), unverified (a self score meets the bar; no independent scorer yet), ok (an
 * independent scorer passed it), not_scored. */
export function statusOf(entry, rec, redoReqs = [], view = null) {
  if (entry?.status === 'missing') return 'missing';
  const asked = redoReqs.filter((r) => r.id === (entry?.id ?? rec?.id) && !r.done);
  if (rec?.status === 'in_progress') return 'in_progress';
  if (asked.some((r) => !rec?.date || r.ts.slice(0, 10) >= rec.date)) return 'redo';
  if (!rec || rec.average == null) return rec?.status === 'redo' ? 'redo' : 'not_scored';
  const meets = meetsBar(rec, view);
  // a redo the score set lapses when the class's bar is met (a class read after the score); a redo by hand stays
  if ((rec.status === 'redo' && rec.statusByHand) || !meets) return 'redo';
  return counts(rec) ? 'ok' : 'unverified';
}

/** Rows for the list: every catalog entry with its score and status, worst first (scored by average, then the
 * unscored by visibility, missing last). */
export function rows(catalog, data, redoReqs = [], views = new Map()) {
  const byId = new Map((data.objects || []).map((o) => [o.id, o]));
  const out = (catalog.entries || []).map((e) => {
    const rec = byId.get(e.id) || null;
    return { id: e.id, name: e.name, kind: e.kind, status: statusOf(e, rec, redoReqs, views.get(e.id)), view: views.get(e.id) || null, bar: barOf(views.get(e.id)).average, average: rec?.average ?? null, min: rec?.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, ...scorerFields(rec), usage: e.usage?.count ?? null, visibility: e.visibility ?? 0, note: rec?.notes || e.note || '', sheet: rec?.sheet || null };
  });
  // scored objects that are not (or no longer) in the catalog still show (tunnel and road surface scores)
  for (const rec of data.objects || []) if (!out.some((r) => r.id === rec.id)) out.push({ id: rec.id, name: rec.id.replace(/_/g, ' '), kind: 'surface', status: statusOf(null, rec, redoReqs, views.get(rec.id)), view: views.get(rec.id) || null, bar: barOf(views.get(rec.id)).average, average: rec.average ?? null, min: rec.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, ...scorerFields(rec), usage: null, visibility: 0, note: rec.notes || '', sheet: rec.sheet || null });
  const rank = (r) => (r.status === 'missing' ? 3 : r.average == null ? 2 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || (a.average ?? 0) - (b.average ?? 0) || (a.min ?? 0) - (b.min ?? 0) || b.visibility - a.visibility);
}

/** The scorer columns of a row: scorer (null when not scored) and verified (the score counts). */
function scorerFields(rec) {
  if (!rec || rec.average == null) return { scorer: null, verified: false };
  return { scorer: scorerOf(rec), verified: counts(rec) };
}

/** Coverage: how many catalog entries are scored, pass, fail, missing; the share of the sweep that is scored; and the
 * scores per scorer (all scores, surfaces too) with how many of them count. */
export function coverage(catalog, data, redoReqs = [], views = new Map()) {
  const all = rows(catalog, data, redoReqs, views);
  const r = all.filter((x) => x.kind !== 'surface');
  const c = { total: r.length, scored: 0, ok: 0, unverified: 0, redo: 0, in_progress: 0, not_scored: 0, missing: 0 };
  for (const x of r) { c[x.status]++; if (x.average != null) c.scored++; }
  c.byScorer = Object.fromEntries(SCORERS.map((s) => [s, all.filter((x) => x.scorer === s).length]));
  c.verifiedScores = all.filter((x) => x.verified).length;
  c.unverifiedScores = all.filter((x) => x.scorer && !x.verified).length;
  const present = c.total - c.missing;
  c.scoredShare = present ? Math.round((c.scored / present) * 1000) / 10 : 0;
  return c;
}

/** Where a judge report lives (judge.mjs record writes it): harness/data/judge/<zone>/<date>[_n].json. */
export const JUDGE_REPORT_RE = /^harness\/data\/judge\/[A-Za-z0-9_-]+\/\d{4}-\d{2}-\d{2}(_\d+)?\.json$/;

/** Checks that `report` is a look judge report (P2-136 makeReport): the zone, the time, the judge's agent hash, the
 * packet and an objects list. rel: its repo path, which must be a judge report path. Returns a list of problems. */
export function checkJudgeReport(report, rel) {
  const bad = [];
  if (rel !== undefined && !JUDGE_REPORT_RE.test(String(rel).split('\\').join('/'))) bad.push(`${rel} is not a judge report (harness/data/judge/<zone>/<date>.json, written by judge.mjs record)`);
  if (!report || typeof report !== 'object') return [...bad, 'not a JSON object'];
  if (!/^Look judge report/.test(String(report._doc || ''))) bad.push('no look judge report header (_doc)');
  if (!report.zone || typeof report.zone !== 'string') bad.push('no zone');
  if (!report.at || Number.isNaN(Date.parse(report.at))) bad.push('no time (at)');
  if (!report.judge || !Object.keys(report.judge).some((k) => /look-judge\.md$/.test(k))) bad.push('no look judge agent hash (judge)');
  if (!report.packet) bad.push('no packet');
  if (!Array.isArray(report.objects)) bad.push('no objects list');
  if (rel !== undefined && report.zone && !String(rel).split('\\').join('/').startsWith(`harness/data/judge/${report.zone}/`)) bad.push(`the report of zone ${report.zone} is not in harness/data/judge/${report.zone}/`);
  return bad;
}

/** Records the object scores of a look judge report as scorer judge. An object the judge scored on only some lines,
 * or with a bad id, is skipped with its reason (never half recorded); lines beyond the 8 (the board's consistency) are
 * kept as `extra`. A report older than an object's current counting score does not replace it. refsOf(id) gives the
 * kept reference files; sheetOf(view) the repo path of the packet picture the judge scored it on (or null). Returns
 * {written: [records], skipped: [{id, why}]}. */
export function recordJudgeScores(data, report, { rel = null, refsOf = () => undefined, sheetOf = () => null } = {}) {
  const bad = checkJudgeReport(report, rel ?? undefined);
  if (bad.length) throw new Error(`judge report refused: ${bad.join('; ')}`);
  if (data.objects !== undefined && !Array.isArray(data.objects)) throw new Error('the scores file has no objects list: nothing written');
  const date = report.at.slice(0, 10);
  const written = [];
  const skipped = [];
  for (const o of report.objects) {
    const id = String(o?.id || '');
    if (!/^[a-z0-9_]+$/.test(id)) { skipped.push({ id, why: 'bad object id' }); continue; }
    const missing = checkScores(o.scores);
    if (missing.length) { skipped.push({ id, why: `not scored on every line (${missing.join('; ')})` }); continue; }
    const prev = (data.objects || []).find((x) => x.id === id);
    if (prev && counts(prev) && prev.date && prev.date > date) { skipped.push({ id, why: `a newer ${scorerOf(prev)} score (${prev.date}) stands` }); continue; }
    const extra = Object.fromEntries(Object.entries(o.scores).filter(([k]) => !LINES.includes(k)));
    const refs = refsOf(id);
    const sheet = o.view ? sheetOf(o.view) : null;
    written.push(applyScore(data, id, o.scores, {
      ...(sheet ? { sheet } : {}),
      scorer: 'judge', by: `look judge ${report.zone} ${date}`, date, task: null, note: o.note || '',
      source: { report: rel || null, zone: report.zone, at: report.at, view: o.view || null, packet: report.packet },
      ...(Object.keys(extra).length ? { extra } : {}), ...(refs?.length ? { refs } : {}),
    }));
  }
  return { written, skipped };
}

/** A redo request from the owner (dashboard Props page) or the CLI: one line of harness/state/props_redo.jsonl. */
export function redoRequest(id, note, by = 'owner', now = new Date()) {
  const text = String(note || '').trim();
  if (!/^[a-z0-9_]+$/.test(String(id))) throw new Error(`redo: bad object id ${id}`);
  return { rid: `r${now.getTime().toString(36)}`, ts: now.toISOString(), id, note: text, by, done: false };
}

/** The open requests: the last line per rid wins (an ack line {rid, done: true, task} closes it). */
export function openRequests(lines) {
  const by = new Map();
  for (const l of lines) by.set(l.rid, { ...(by.get(l.rid) || {}), ...l });
  return [...by.values()].filter((r) => r.id && !r.done);
}
export function allRequests(lines) {
  const by = new Map();
  for (const l of lines) by.set(l.rid, { ...(by.get(l.rid) || {}), ...l });
  return [...by.values()].filter((r) => r.id);
}

export function readJSONL(file) {
  try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}
export function appendJSONL(file, obj) { fs.appendFileSync(file, JSON.stringify(obj) + '\n'); }
