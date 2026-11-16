#!/usr/bin/env node
// Rule registry (P2-124): every rule of the rule files is a row of harness/data/rules.json with the check that
// enforces it; rules nothing enforces are listed (the dashboard Rules tab shows them in red). Logic in rules_lib.mjs.
//   node harness/bin/rules.mjs counts                     rules by status, class and file
//   node harness/bin/rules.mjs list [--status s] [--class c] [--scope s] [--file f] [--task id] [--json]
//   node harness/bin/rules.mjs validate                   every check id resolves, every row is well formed (exit 1 if not)
//   node harness/bin/rules.mjs coverage [--all]           every line of the rule files is a rule row or a listed non-rule;
//                                                         prints the unmapped lines with a ready anchor (exit 1 if any)
//   node harness/bin/rules.mjs relink                     rewrite src line numbers from the anchors after a file moved
//   --registry <file>  --root <dir>                       another registry or repo root (tests, fixtures)
// Adding a rule: write it in its rule file, add a row (id, text, class, scope, src with the anchor coverage prints,
// enforced_by, status, task), then run validate and coverage. When a check is built, put its id in enforced_by and set
// status enforced.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateFile } from './statestore.mjs';
import { coverage, validate, counts, relink, makeResolver, stringifyRegistry } from './rules_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(HERE, '..', '..');
export const REGISTRY = path.join(DEFAULT_ROOT, 'harness', 'data', 'rules.json');

export function loadRegistry(file = REGISTRY) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

export function readTexts(reg, root) {
  const t = {};
  for (const f of reg.files || []) { try { t[f.file] = fs.readFileSync(path.join(root, f.file), 'utf8'); } catch { t[f.file] = null; } }
  return t;
}

export function taskChecker(root) {
  let ids = null;
  return (id) => {
    if (!ids) { try { ids = new Set(JSON.parse(fs.readFileSync(stateFile(root, 'harness/state/backlog.json'), 'utf8')).tasks.map((t) => t.id)); } catch { ids = new Set(); } }
    return ids.has(id);
  };
}

async function scorecardLines(root) {
  try { return (await import(path.join(root, 'tools', 'benchmark', 'board.mjs'))).LINES; } catch { return null; }
}

export async function runValidate(reg, root) {
  return validate(reg, { resolve: makeResolver(root, reg), taskExists: taskChecker(root), lines: await scorecardLines(root) });
}

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }

async function main(argv) {
  const cmd = argv[0] || 'counts';
  const root = path.resolve(arg(argv, '--root') || DEFAULT_ROOT);
  const file = arg(argv, '--registry') ? path.resolve(arg(argv, '--registry')) : path.join(root, 'harness', 'data', 'rules.json');
  const reg = loadRegistry(file);
  if (cmd === 'counts') {
    const c = counts(reg);
    console.log(`${c.total} rules: ${c.status.enforced} enforced, ${c.status.pending} pending, ${c.status.not_enforced} not enforced`);
    console.log('by class: ' + Object.entries(c.byClass).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
    console.log('by file: ' + Object.entries(c.byFile).map(([k, v]) => `${k} ${v}`).join(', '));
    const pend = {}; for (const r of reg.rules) if (r.status === 'pending') pend[r.task] = (pend[r.task] || 0) + 1;
    console.log('pending by task: ' + Object.entries(pend).sort().map(([k, v]) => `${k} ${v}`).join(', '));
    return 0;
  }
  if (cmd === 'list') {
    const f = { status: arg(argv, '--status'), class: arg(argv, '--class'), scope: arg(argv, '--scope'), task: arg(argv, '--task'), file: arg(argv, '--file') };
    const rows = reg.rules.filter((r) => (!f.status || r.status === f.status) && (!f.class || r.class === f.class) && (!f.scope || r.scope === f.scope) && (!f.task || r.task === f.task)
      && (!f.file || (r.src || []).some((s) => s.file && s.file.includes(f.file))));
    if (argv.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); return 0; }
    for (const r of rows) {
      const s = (r.src || []).find((x) => x.file);
      const where = s ? `${path.basename(s.file)}:${s.line}` : (r.src?.[0]?.ref || '');
      const how = r.status === 'enforced' ? r.enforced_by.join(' ') : r.status === 'pending' ? `pending ${r.task}` : 'NOT ENFORCED';
      console.log(`${r.id.padEnd(30)} ${r.class.padEnd(16)} ${how}  [${where}]\n    ${r.text}`);
    }
    console.log(`${rows.length} rules`);
    return 0;
  }
  if (cmd === 'validate') {
    const errs = await runValidate(reg, root);
    for (const e of errs) console.log('  ' + e);
    const c = counts(reg);
    console.log(errs.length ? `${path.basename(file)}: ${errs.length} problems` : `${path.basename(file)} ok: ${c.total} rules (${c.status.enforced} enforced, ${c.status.pending} pending, ${c.status.not_enforced} not enforced), every check id resolves`);
    return errs.length ? 1 : 0;
  }
  if (cmd === 'coverage') {
    const cov = coverage(reg, readTexts(reg, root));
    for (const f of cov.perFile) console.log(`  ${f.file}: ${f.lines} rule lines, ${f.mapped} mapped${f.full ? `, ${f.unmapped} unmapped` : ' (partial: only the checked rules)'}`);
    for (const u of cov.unmapped.slice(0, argv.includes('--all') ? Infinity : 40)) console.log(`  UNMAPPED ${u.file}:${u.line}  anchor "${u.anchor}"\n      ${u.text.slice(0, 160)}`);
    for (const s of cov.stale) console.log(`  STALE ${s.file}${s.line ? ':' + s.line : ''} (${s.id}): ${s.why}${s.anchor ? ` "${s.anchor}"` : ''}`);
    for (const a of cov.ambiguous) console.log(`  AMBIGUOUS ${a.file} (${a.id}): "${a.anchor}" matches lines ${a.lines.join(', ')}`);
    if (cov.drift.length) console.log(`  ${cov.drift.length} src line numbers moved (run: node harness/bin/rules.mjs relink)`);
    console.log(`${cov.unmapped.length} unmapped lines, ${cov.stale.length} stale anchors, ${cov.ambiguous.length} ambiguous anchors`);
    return cov.ok ? 0 : 1;
  }
  if (cmd === 'relink') {
    const n = relink(reg, readTexts(reg, root));
    if (n) fs.writeFileSync(file, stringifyRegistry(reg));
    console.log(`${n} line numbers updated`);
    return 0;
  }
  console.log('usage: node harness/bin/rules.mjs counts | list [--status s] [--class c] [--scope s] [--task id] [--file f] [--json] | validate | coverage [--all] | relink');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e) => { console.log(`rules.mjs: ${e.message}`); process.exit(1); });
}
