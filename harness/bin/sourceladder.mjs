#!/usr/bin/env node
// Source ladder check (E6, P2-948): every open asset task of the blender lane carries the search record line and the mesh
// line, and OWNER_EYE.md "How assets are made" and the BLENDER_TASKS.md header carry both. Seconds, no game run.
// The lines, their match keys, the lanes, asset types, docs and exemptions (each with a reason): harness/data/source_ladder.json.
//   usage: node harness/bin/sourceladder.mjs [--lane blender[,cp-trial]] [--json]
// Prints "<n> open <lane> lane tasks without both lines" and one row per miss; exit 0 when all carry both and the docs
// do, 1 when a task or doc misses a line, 2 on a wrong flag or a bad config (an exemption without a reason, a line
// without keys). Tests: sourceladder.test.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, PATHS, parseArgs, checkCliArgs } from './lib.mjs';

export const USAGE = 'usage: node harness/bin/sourceladder.mjs [--lane blender[,cp-trial]] [--json]';
export const CONFIG_REL = 'harness/data/source_ladder.json';
const CLOSED = new Set(['done', 'skipped']);

/** Lower case, one space between words, so a line wrapped or cased differently still matches its keys. */
export const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ');

/** True when every key of the line is in the text. */
export const hasLine = (text, keys) => { const t = norm(text); return keys.every((k) => t.includes(norm(k))); };

/** Config errors (a refusal): each line needs keys, an exemption needs a reason, lanes and docs must be lists. */
export function configErrors(cfg) {
  const errs = [];
  if (!cfg || typeof cfg !== 'object') return ['config is not an object'];
  const lines = cfg.lines || {};
  for (const name of ['search', 'mesh']) {
    const keys = lines[name]?.keys;
    if (!Array.isArray(keys) || !keys.length || keys.some((k) => !String(k).trim())) errs.push(`line "${name}" has no keys`);
  }
  if (!Array.isArray(cfg.lanes) || !cfg.lanes.length) errs.push('lanes is empty');
  if (!Array.isArray(cfg.assetTypes) || !cfg.assetTypes.length) errs.push('assetTypes is empty');
  if (!Array.isArray(cfg.docs)) errs.push('docs is not a list');
  for (const [id, why] of Object.entries(cfg.exempt || {})) if (!String(why ?? '').trim()) errs.push(`exemption ${id} has no reason`);
  return errs;
}

/** The text a task's lines may sit in: title, description and acceptance (notes are not the spec). */
export const taskText = (t) => [t.title, t.desc, ...(Array.isArray(t.accept) ? t.accept : [t.accept])].filter(Boolean).join('\n');

/** The line names a task lacks ([] when it carries both). */
export function missingLines(task, cfg) {
  const text = taskText(task);
  return Object.entries(cfg.lines).filter(([, l]) => !hasLine(text, l.keys)).map(([n]) => n);
}

/**
 * Audit the backlog: open tasks (not done or skipped) of the lanes whose type is an asset type, minus exemptions.
 * Returns { checked, missing: [{ id, lane, type, title, lines }], exempt: [ids], stale: [ids] }.
 */
export function auditBacklog(tasks, cfg, lanes = cfg.lanes) {
  const exempt = cfg.exempt || {};
  const types = new Set(cfg.assetTypes);
  const inScope = (tasks || []).filter((t) => t && lanes.includes(t.lane) && !CLOSED.has(t.status) && types.has(t.type));
  const out = { checked: 0, missing: [], exempt: [], stale: [] };
  for (const t of inScope) {
    if (Object.hasOwn(exempt, t.id)) { out.exempt.push(t.id); continue; }
    out.checked++;
    const lines = missingLines(t, cfg);
    if (lines.length) out.missing.push({ id: t.id, lane: t.lane, type: t.type, title: t.title, lines });
  }
  const live = new Set(inScope.map((t) => t.id));
  out.stale = Object.keys(exempt).filter((id) => !live.has(id));
  return out;
}

/** The text of a doc's section (from its heading to the next heading of that level or higher), or the header before the
 * first "## " heading when section is null. null when the heading is not there. */
export function sectionText(text, section) {
  const rows = String(text).split('\n');
  if (!section) { const end = rows.findIndex((r) => r.startsWith('## ')); return rows.slice(0, end < 0 ? rows.length : end).join('\n'); }
  const start = rows.findIndex((r) => r.trim() === section.trim() || r.startsWith(`${section.trim()} `));
  if (start < 0) return null;
  const level = section.match(/^#+/)?.[0].length ?? 2;
  let end = rows.findIndex((r, i) => i > start && /^#+ /.test(r) && r.match(/^#+/)[0].length <= level);
  if (end < 0) end = rows.length;
  return rows.slice(start, end).join('\n');
}

/** Doc misses: [{ file, section, lines }] where lines names the missing ones ('file' or 'section' when not found). */
export function auditDocs(root, cfg) {
  const out = [];
  for (const d of cfg.docs) {
    const f = path.join(root, d.file);
    if (!fs.existsSync(f)) { out.push({ file: d.file, section: d.section, lines: ['file'] }); continue; }
    const text = sectionText(fs.readFileSync(f, 'utf8'), d.section);
    if (text === null) { out.push({ file: d.file, section: d.section, lines: ['section'] }); continue; }
    const lines = Object.entries(cfg.lines).filter(([, l]) => !hasLine(text, l.keys)).map(([n]) => n);
    if (lines.length) out.push({ file: d.file, section: d.section, lines });
  }
  return out;
}

/** Run the check; returns { code, text }. */
export function run(argv, { root = ROOT, backlogFile = PATHS.backlog } = {}) {
  const args = parseArgs(argv, { booleans: ['json'] });
  const c = checkCliArgs(args, ['lane', 'json'], USAGE);
  if (c.exit !== null) return { code: c.exit, text: c.text };
  if (args.lane === true) return { code: 2, text: `--lane needs a name\n\n${USAGE}` };
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(path.join(root, CONFIG_REL), 'utf8')); } catch (e) { return { code: 2, text: `cannot read ${CONFIG_REL}: ${e.message}` }; }
  const errs = configErrors(cfg);
  if (errs.length) return { code: 2, text: `bad ${CONFIG_REL}:\n${errs.map((e) => `  ${e}`).join('\n')}` };
  const lanes = args.lane ? String(args.lane).split(',').map((s) => s.trim()).filter(Boolean) : cfg.lanes;
  let backlog;
  try { backlog = JSON.parse(fs.readFileSync(backlogFile, 'utf8')); } catch (e) { return { code: 2, text: `cannot read the backlog: ${e.message}` }; }
  const tasks = Array.isArray(backlog) ? backlog : backlog.tasks;
  const audit = auditBacklog(tasks, cfg, lanes);
  const docs = auditDocs(root, cfg);
  const code = audit.missing.length || docs.length ? 1 : 0;
  if (args.json) return { code, text: JSON.stringify({ lanes, ...audit, docs }, null, 2) };
  const out = [`${audit.missing.length} open ${lanes.join(', ')} lane tasks without both lines (${audit.checked} checked, ${audit.exempt.length} exempt)`];
  for (const m of audit.missing) out.push(`  ${m.id} ${m.type} missing ${m.lines.join(' and ')}: ${String(m.title).slice(0, 80)}`);
  for (const id of audit.stale) out.push(`  stale exemption ${id}: not an open asset task of these lanes`);
  out.push(docs.length ? `docs: ${docs.length} missing` : `docs: ${cfg.docs.length} carry both lines`);
  for (const d of docs) out.push(`  ${d.file}${d.section ? ` "${d.section}"` : ' header'} missing ${d.lines.join(' and ')}`);
  return { code, text: out.join('\n') };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = run(process.argv.slice(2));
  console.log(r.text);
  process.exit(r.code);
}
