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
/** The numbers meet the bar (average 8, no line under 6), whoever gave them. */
export function meetsBar(rec) {
  if (!rec) return false;
  if (typeof rec.meets === 'boolean') return rec.meets;
  if (rec.scores && LINES.every((l) => typeof rec.scores[l] === 'number')) return judge(rec.scores).pass;
  return !!rec.pass;
}
/** A pass that counts: the bar is met and the scorer is independent. */
export const countedPass = (rec) => meetsBar(rec) && counts(rec);
/** Writes scorer, verified, meets and the counted pass on a record (old records gain them; idempotent). */
export function normalizeRecord(rec) {
  if (!rec || rec.average == null) return rec;
  const meets = meetsBar(rec);
  rec.scorer = scorerOf(rec);
  rec.verified = COUNTING.has(rec.scorer);
  rec.meets = meets;
  rec.pass = meets && rec.verified;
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

/** Average (one decimal), the lowest line and pass. */
export function judge(scores) {
  const vals = LINES.map((l) => Number(scores[l]));
  const average = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  const min = Math.min(...vals);
  const low = LINES.filter((l) => Number(scores[l]) < PASS_MIN);
  return { average, min, low, pass: average >= PASS_AVG && min >= PASS_MIN };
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
  const j = judge(scores);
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
    ...(meta.extra ? { extra: meta.extra } : {}),
    ...(meta.why ? { why: meta.why } : {}),
    average: j.average,
    meets: j.pass,
    pass: j.pass && verified,
    notes: meta.note ?? prev?.notes ?? '',
    // a new score ends a fix round: in_progress drops; redo stays only while it does not meet the bar; a self score
    // that meets it waits for an independent scorer (unverified)
    status: !j.pass ? 'redo' : verified ? 'ok' : 'unverified',
    round: prev ? (prev.round || 1) + (prev.average == null || meetsBar(prev) ? 0 : 1) : 1,
    history: [...(prev?.history || []), ...(prev && prev.average != null ? [{ date: prev.date, scorer: scorerOf(prev), by: prev.by, average: prev.average, pass: countedPass(prev), scores: prev.scores }] : [])].slice(-6),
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
  if (note) rec.notes = note;
  return rec;
}

/** The status of a catalog entry: missing (the game does not draw it), in_progress, redo (below the bar, or the owner
 * asked for a redo after its last score), unverified (a self score meets the bar; no independent scorer yet), ok (an
 * independent scorer passed it), not_scored. */
export function statusOf(entry, rec, redoReqs = []) {
  if (entry?.status === 'missing') return 'missing';
  const asked = redoReqs.filter((r) => r.id === (entry?.id ?? rec?.id) && !r.done);
  if (rec?.status === 'in_progress') return 'in_progress';
  if (asked.some((r) => !rec?.date || r.ts.slice(0, 10) >= rec.date)) return 'redo';
  if (!rec || rec.average == null) return rec?.status === 'redo' ? 'redo' : 'not_scored';
  if (rec.status === 'redo' || !meetsBar(rec)) return 'redo';
  return counts(rec) ? 'ok' : 'unverified';
}

/** Rows for the list: every catalog entry with its score and status, worst first (scored by average, then the
 * unscored by visibility, missing last). */
export function rows(catalog, data, redoReqs = []) {
  const byId = new Map((data.objects || []).map((o) => [o.id, o]));
  const out = (catalog.entries || []).map((e) => {
    const rec = byId.get(e.id) || null;
    return { id: e.id, name: e.name, kind: e.kind, status: statusOf(e, rec, redoReqs), average: rec?.average ?? null, min: rec?.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, ...scorerFields(rec), usage: e.usage?.count ?? null, visibility: e.visibility ?? 0, note: rec?.notes || e.note || '', sheet: rec?.sheet || null };
  });
  // scored objects that are not (or no longer) in the catalog still show (tunnel and road surface scores)
  for (const rec of data.objects || []) if (!out.some((r) => r.id === rec.id)) out.push({ id: rec.id, name: rec.id.replace(/_/g, ' '), kind: 'surface', status: statusOf(null, rec, redoReqs), average: rec.average ?? null, min: rec.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, ...scorerFields(rec), usage: null, visibility: 0, note: rec.notes || '', sheet: rec.sheet || null });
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
export function coverage(catalog, data, redoReqs = []) {
  const all = rows(catalog, data, redoReqs);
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
