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
export const STATUSES = ['ok', 'redo', 'in_progress', 'not_scored', 'missing'];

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
 * `history`. meta: {task, by, date, commit, sheet, refs, note}. Returns the new record. */
export function applyScore(data, id, scores, meta = {}) {
  const bad = checkScores(scores);
  if (bad.length) throw new Error(`score ${id}: ${bad.join('; ')}`);
  data.objects ||= [];
  const i = data.objects.findIndex((o) => o.id === id);
  const prev = i >= 0 ? data.objects[i] : null;
  const j = judge(scores);
  const rec = {
    id,
    task: meta.task ?? prev?.task ?? null,
    date: meta.date ?? new Date().toISOString().slice(0, 10),
    by: meta.by ?? 'builder (self score)',
    ...(meta.commit ? { commit: meta.commit } : {}),
    sheet: meta.sheet ?? prev?.sheet ?? `harness/reports/reality/${id}.jpg`,
    refs: meta.refs ?? prev?.refs ?? [],
    scores: Object.fromEntries(LINES.map((l) => [l, Number(scores[l])])),
    average: j.average,
    pass: j.pass,
    notes: meta.note ?? prev?.notes ?? '',
    // a new score ends a fix round: in_progress drops; redo stays only while it does not pass
    status: j.pass ? 'ok' : 'redo',
    round: prev ? (prev.round || 1) + (prev.pass ? 0 : 1) : 1,
    history: [...(prev?.history || []), ...(prev ? [{ date: prev.date, by: prev.by, average: prev.average, pass: prev.pass, scores: prev.scores }] : [])].slice(-6),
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

/** The status of a catalog entry: missing (the game does not draw it), in_progress, redo (failed, or the owner asked
 * for a redo after its last score), ok, not_scored. */
export function statusOf(entry, rec, redoReqs = []) {
  if (entry?.status === 'missing') return 'missing';
  const asked = redoReqs.filter((r) => r.id === (entry?.id ?? rec?.id) && !r.done);
  if (rec?.status === 'in_progress') return 'in_progress';
  if (asked.some((r) => !rec?.date || r.ts.slice(0, 10) >= rec.date)) return 'redo';
  if (!rec || rec.average == null) return rec?.status === 'redo' ? 'redo' : 'not_scored';
  if (rec.status === 'redo' || !rec.pass) return 'redo';
  return 'ok';
}

/** Rows for the list: every catalog entry with its score and status, worst first (scored by average, then the
 * unscored by visibility, missing last). */
export function rows(catalog, data, redoReqs = []) {
  const byId = new Map((data.objects || []).map((o) => [o.id, o]));
  const out = (catalog.entries || []).map((e) => {
    const rec = byId.get(e.id) || null;
    return { id: e.id, name: e.name, kind: e.kind, status: statusOf(e, rec, redoReqs), average: rec?.average ?? null, min: rec?.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, usage: e.usage?.count ?? null, visibility: e.visibility ?? 0, note: rec?.notes || e.note || '', sheet: rec?.sheet || null };
  });
  // scored objects that are not (or no longer) in the catalog still show (tunnel and road surface scores)
  for (const rec of data.objects || []) if (!out.some((r) => r.id === rec.id)) out.push({ id: rec.id, name: rec.id.replace(/_/g, ' '), kind: 'surface', status: statusOf(null, rec, redoReqs), average: rec.average ?? null, min: rec.scores ? Math.min(...LINES.map((l) => rec.scores[l])) : null, usage: null, visibility: 0, note: rec.notes || '', sheet: rec.sheet || null });
  const rank = (r) => (r.status === 'missing' ? 3 : r.average == null ? 2 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || (a.average ?? 0) - (b.average ?? 0) || (a.min ?? 0) - (b.min ?? 0) || b.visibility - a.visibility);
}

/** Coverage: how many catalog entries are scored, pass, fail, missing; and the share of the sweep that is scored. */
export function coverage(catalog, data, redoReqs = []) {
  const r = rows(catalog, data, redoReqs).filter((x) => x.kind !== 'surface');
  const c = { total: r.length, scored: 0, ok: 0, redo: 0, in_progress: 0, not_scored: 0, missing: 0 };
  for (const x of r) { c[x.status]++; if (x.average != null) c.scored++; }
  const present = c.total - c.missing;
  c.scoredShare = present ? Math.round((c.scored / present) * 1000) / 10 : 0;
  return c;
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
