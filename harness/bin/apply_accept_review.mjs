#!/usr/bin/env node
// Applies the P2-229 review of the acceptance templates to the open tasks, through task.mjs edit (the only writer of the
// backlog). The changes are data: harness/reports/accept_review/changes.json, one entry per task with the type change, the
// exact lines to remove and the lines to add, each with its reason.
//   node harness/bin/apply_accept_review.mjs --dry                print per task what would change and the offenders after; writes nothing
//   node harness/bin/apply_accept_review.mjs                      apply: one `task.mjs edit <id> --accept=... [--type T]` per task
//   --file <changes.json>   another changes file          --only P2-001,P2-027   only these tasks
// Refusals (the task is left alone, the run exits 1): a task that is not todo or blocked (doing, done, skipped, partial), a
// missing task, a type that is no longer the entry's `from`, a line holding '|' (task.mjs splits --accept on it). A line to
// remove that is no longer there is skipped and named; a line to add that is already there is not added twice.
// Each edit is one state write (commit and push of the state tree). HARNESS_ROOT=<scratch copy> HARNESS_STATE=local points the
// whole run at a copy (tests, rehearsal).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PATHS, readJSON, parseArgs, checkCliArgs, splitList } from './lib.mjs';
import { loadTemplates, loadRules, offenders } from './accept_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_FILE = path.join(HERE, '..', 'reports', 'accept_review', 'changes.json');
const USAGE = `usage: node harness/bin/apply_accept_review.mjs [--dry] [--file <changes.json>] [--only <ids>]
  --dry    print what would change and the accept_check offenders after it; write nothing
  --file   the changes file (default harness/reports/accept_review/changes.json)
  --only   comma-separated task ids to apply (default: every entry)`;
const OPEN = new Set(['todo', 'blocked']);
const text = (x) => (typeof x === 'string' ? x : x?.text);

/**
 * The plan of one entry against the current task: { id, ok, accept, type, removed, notFound, added, already, refused }.
 * Pure: the task is not changed. `refused` holds the reason when the entry must not be applied.
 */
export function planEntry(entry, task) {
  const id = entry?.id;
  const out = { id, ok: false, removed: [], notFound: [], added: [], already: [], type: null, refused: null };
  if (!task) return { ...out, refused: 'no such task' };
  if (!OPEN.has(task.status)) return { ...out, refused: `status ${task.status} (only todo or blocked tasks are edited)` };
  if (entry.type) {
    if ((task.type || null) === entry.type.to) out.type = null;
    else if ((task.type || null) !== (entry.type.from ?? null)) return { ...out, refused: `type is ${task.type || 'none'}, the entry expects ${entry.type.from} (retyped since the review)` };
    else out.type = entry.type.to;
  }
  let accept = [...(task.accept || [])];
  for (const r of entry.remove || []) {
    const s = text(r);
    const i = accept.indexOf(s);
    if (i < 0) { out.notFound.push(s); continue; }
    accept.splice(i, 1); out.removed.push(s);
  }
  for (const a of entry.add || []) {
    const s = text(a);
    if (accept.includes(s)) { out.already.push(s); continue; }
    accept.push(s); out.added.push(s);
  }
  const piped = accept.find((s) => s.includes('|'));
  if (piped) return { ...out, refused: `a line holds '|', which task.mjs edit --accept splits on: ${piped.slice(0, 80)}` };
  if (accept.some((s) => s !== s.trim() || !s)) return { ...out, refused: 'an empty line or one with outer spaces (task.mjs trims them)' };
  return { ...out, ok: true, accept, changed: out.removed.length > 0 || out.added.length > 0 || out.type !== null };
}

/** The backlog after the plans (a deep copy; nothing is written). */
export function applyPlans(backlog, plans) {
  const b = JSON.parse(JSON.stringify(backlog));
  for (const p of plans) {
    if (!p.ok) continue;
    const t = b.tasks.find((x) => x.id === p.id);
    t.accept = p.accept;
    if (p.type) t.type = p.type;
  }
  return b;
}

function main() {
  const args = parseArgs(process.argv.slice(2), { booleans: ['dry', 'help', 'h'] });
  const cli = checkCliArgs(args, ['dry', 'file', 'only', 'help', 'h'], USAGE);
  if (cli.exit !== null) { console.log(cli.text); return cli.exit; }
  const file = args.file && args.file !== true ? path.resolve(String(args.file)) : DEFAULT_FILE;
  if (!fs.existsSync(file)) { console.log(`no changes file ${file}\n\n${USAGE}`); return 2; }
  const data = readJSON(file);
  const only = new Set(splitList(args.only, /,/));
  const entries = (data.tasks || []).filter((e) => !only.size || only.has(e.id));
  const backlog = readJSON(PATHS.backlog);
  const plans = entries.map((e) => planEntry(e, backlog.tasks.find((t) => t.id === e.id)));
  let refused = 0;
  for (const p of plans) {
    if (!p.ok) { refused++; console.log(`REFUSED ${p.id}: ${p.refused}`); continue; }
    const bits = [`-${p.removed.length} +${p.added.length}`];
    if (p.type) bits.push(`type ${p.type}`);
    if (p.notFound.length) bits.push(`${p.notFound.length} line(s) to remove not found`);
    if (p.already.length) bits.push(`${p.already.length} already there`);
    console.log(`${p.id.padEnd(8)} ${p.changed ? '' : '(nothing to do) '}${bits.join(', ')}`);
    for (const s of p.notFound) console.log(`  not found: ${s.slice(0, 110)}`);
  }
  const tpl = loadTemplates(); const rules = loadRules();
  if (args.dry) {
    const after = applyPlans(backlog, plans);
    const off = offenders(tpl, after, { rules });
    for (const o of off) console.log(`OFFENDER after ${o.id}: ${o.problems.join('; ')}`);
    console.log(`${plans.length} entries, ${plans.filter((p) => p.ok && p.changed).length} to apply, ${refused} refused; after applying: ${off.length} offenders`);
    console.log('dry run: nothing written');
    return refused ? 1 : 0;
  }
  let failed = 0; let applied = 0;
  for (const p of plans) {
    if (!p.ok || !p.changed) continue;
    const argv = [path.join(HERE, 'task.mjs'), 'edit', p.id, `--accept=${p.accept.join('|')}`];
    if (p.type) argv.push(`--type=${p.type}`);
    const r = spawnSync(process.execPath, argv, { encoding: 'utf8', env: process.env });
    if (r.status !== 0) { failed++; console.log(`FAILED ${p.id}: ${(r.stderr || r.stdout).trim().slice(0, 200)}`); continue; }
    applied++;
    const extra = /\(\+(\d+) lines\)/.exec(r.stdout || '');
    if (extra && extra[1] !== '0') console.log(`  ${p.id}: task.mjs edit --type appended ${extra[1]} more template line(s)`);
  }
  const off = offenders(tpl, readJSON(PATHS.backlog), { rules });
  console.log(`${applied} tasks edited, ${failed} failed, ${refused} refused; accept_check: ${off.length} offenders`);
  return failed || refused ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
