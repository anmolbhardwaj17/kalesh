// cutroom check: the picture preflight of a piece, and its calibration set.
// Rule: no check without a case. The project's calibration folder (config: calibration) holds cases.json:
//   { "checks": { <check id>: <case id> },      the real draft each check was tuned on
//     "cases": [ { id, title, verdict: rejected | draft | approved, format, facts, video,
//                  words: [ { text, from, checks: [<check id>] } ] } ] }   the owner's words, and the checks that say them
// A check the calibration set names no case for refuses the whole run. A rejected case passes calibration when at
// least one of its failed checks is a check its owner words name; an approved case must pass every check.
//   readCalibration(dir)                   { file, dir, checks, cases, errors }
//   missingCases(cal, ids)                 the check ids with no case (or a case that is not in the set)
//   readFacts(file)                        the facts, checked against schemas/facts.schema.json; throws with the errors
//   checkCut({ facts, video, row, rules, cal })   { verdict, checks: [{ ..., case }], measure, ms }
//   calibrate({ cal, rows, rules })        [{ case, result, failed, matched: [{ check, words }], ok }]
//   reportLines(result) / calibrationLines(rows)   the printed report
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSchema } from '../schema.mjs';
import { runPicture, PICTURE_CHECKS } from './picture.mjs';
import { measureVideo } from './measure.mjs';

const FACTS_SCHEMA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'schemas', 'facts.schema.json');
export const CASES_FILE = 'cases.json';
export const VERDICTS = ['rejected', 'draft', 'approved'];

/** The calibration set of a project: cases.json in dir, its paths resolved against dir. */
export function readCalibration(dir) {
  const file = path.join(dir, CASES_FILE);
  const out = { file, dir, checks: {}, cases: [], errors: [] };
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    out.errors.push(e.code === 'ENOENT' ? `no calibration set at ${file}` : `${file} does not parse: ${e.message.split('\n')[0]}`);
    return out;
  }
  out.checks = raw.checks || {};
  for (const [i, c] of (raw.cases || []).entries()) {
    if (!c.id || !c.facts) { out.errors.push(`cases[${i}] needs an id and a facts file`); continue; }
    if (!VERDICTS.includes(c.verdict)) out.errors.push(`case ${c.id}: verdict must be one of ${VERDICTS.join(', ')}, got ${c.verdict}`);
    if (c.verdict === 'rejected' && !(c.words || []).length) out.errors.push(`case ${c.id}: a rejected case carries the owner's words`);
    for (const w of c.words || []) for (const k of w.checks || []) if (!PICTURE_CHECKS.includes(k)) out.errors.push(`case ${c.id}: words "${w.text}" name ${k}, which is no check`);
    out.cases.push({ ...c, facts: path.resolve(dir, c.facts), video: c.video ? path.resolve(dir, c.video) : null });
  }
  return out;
}

/** Check ids the set names no case for, or names a case it does not hold. */
export function missingCases(cal, ids = PICTURE_CHECKS) {
  const have = new Set(cal.cases.map((c) => c.id));
  return ids.filter((id) => !cal.checks[id] || !have.has(cal.checks[id]));
}

/** Reads and checks a facts file; throws naming each error. */
export function readFacts(file) {
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = validateSchema(JSON.parse(fs.readFileSync(FACTS_SCHEMA, 'utf8')), doc);
  if (errors.length) throw new Error(`${file}: ${errors.map((e) => `${e.path || '(root)'} ${e.message}`).join('; ')}`);
  return doc;
}

/** Every picture check on one cut, each naming its case. Refuses (throws) when a check has no case. */
export async function checkCut({ facts, video = null, row, rules, cal }) {
  const missing = missingCases(cal);
  if (missing.length) throw new Error(`no check without a case: ${missing.join(', ')} ${missing.length === 1 ? 'names' : 'name'} no case in ${cal.file} (name the real draft each was tuned on under "checks")`);
  const t = Date.now();
  const measure = video ? await measureVideo(video, { width: rules.repeated_frames.width }) : null;
  const checks = runPicture({ facts, measure, row, rules }).map((c) => ({ ...c, case: cal.checks[c.id] }));
  return { verdict: checks.every((c) => c.pass) ? 'pass' : 'fail', checks, measure, ms: Date.now() - t };
}

/** Runs every case of the set; a rejected case is ok when a failed check is one its owner words name. */
export async function calibrate({ cal, rows, rules }) {
  const out = [];
  for (const c of cal.cases) {
    const row = rows.get(c.format);
    if (!row) throw new Error(`case ${c.id}: format ${c.format} names no row`);
    const result = await checkCut({ facts: readFacts(c.facts), video: c.video, row, rules, cal });
    const failed = result.checks.filter((x) => !x.pass);
    const matched = [];
    for (const w of c.words || []) for (const k of w.checks || []) if (failed.some((f) => f.id === k)) matched.push({ check: k, words: w });
    const ok = c.verdict === 'rejected' ? matched.length > 0 : c.verdict === 'approved' ? result.verdict === 'pass' : true;
    out.push({ case: c, result, failed, matched, ok });
  }
  return out;
}

const val = (v) => (v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** The report of one cut, check by check. */
export function reportLines(result) {
  const w = Math.max(...result.checks.map((c) => c.id.length));
  const lines = result.checks.map((c) => `  ${c.pass ? 'ok  ' : 'FAIL'}  ${c.id.padEnd(w)}  ${val(c.value).padEnd(10)}  case ${c.case}  ${c.note}`);
  const bad = result.checks.filter((c) => !c.pass).length;
  lines.push(`verdict: ${result.verdict} (${result.checks.length - bad} of ${result.checks.length} checks pass; ${result.checks.filter((c) => !c.case).length} without a case)`);
  return lines;
}

/** The calibration report: each case, its failed checks, and the reasons beside the owner's words. */
export function calibrationLines(rows) {
  const lines = [];
  for (const r of rows) {
    const c = r.case;
    lines.push(`${c.id} (${c.verdict}): ${c.title}`);
    lines.push(...reportLines(r.result).map((l) => `  ${l}`));
    if (c.verdict === 'rejected') {
      lines.push('    reason beside the owner\'s words:');
      for (const m of r.matched) {
        const f = r.failed.find((x) => x.id === m.check);
        lines.push(`      ${m.check}: ${f.note}`);
        lines.push(`        owner: "${m.words.text}" (${m.words.from})`);
      }
      if (!r.matched.length) lines.push('      none: no failed check matches the owner\'s words');
    }
    lines.push(`  calibration: ${r.ok ? 'ok' : 'FAIL'}${c.verdict === 'rejected' ? ` (${new Set(r.matched.map((m) => m.check)).size} of its failed checks say the owner's reason)` : c.verdict === 'approved' ? ' (an approved cut passes every check)' : ' (a draft: printed, not judged)'}`);
  }
  const rej = rows.filter((r) => r.case.verdict === 'rejected');
  lines.push(`calibration: ${rej.filter((r) => r.ok).length} of ${rej.length} rejected cuts fail for the owner's reason; ${rows.filter((r) => !r.ok).length ? 'NOT CALIBRATED' : 'calibrated'}`);
  return lines;
}
