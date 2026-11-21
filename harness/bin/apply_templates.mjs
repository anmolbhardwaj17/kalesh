#!/usr/bin/env node
// Apply the acceptance templates to every open task (P2-131, system audit S6). Appends at most 3 template lines beyond a task's own, hard ones only (pending ones are dropped): a task gets its type and the
// template lines it lacks; no existing line is changed or removed, nothing is duplicated (accept_lib.mjs covers()).
//   node harness/bin/apply_templates.mjs --dry                 print per task the type, how it was found and the lines added; writes nothing
//   node harness/bin/apply_templates.mjs                       write them through the state path (one state write, committed and pushed to main)
//   node harness/bin/apply_templates.mjs --harden              only clean the (pending: <task>) lines: plain line when the check is built now (rule enforced or task done), dropped when its task is skipped, parked or unbuilt
//   --skip P2-193,P2-217      leave these tasks alone (tasks in progress are always left alone)
//   --types '{"P2-001":"look"}'  force the type of a task over the guess
// Open means todo or blocked, phase P2 or later. Done, partial, skipped and doing tasks are never touched.
// HARNESS_ROOT=<scratch copy> HARNESS_STATE=local points the whole run at a copy (tests, rehearsal).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATHS, readJSON, writeJSON, appendJournal, nowISO, parseArgs, stateWrite } from './lib.mjs';
import { loadTemplates, loadRules, guessType, isOpenTask, missingLines, hardenable, offenders, withoutPillar } from './accept_lib.mjs';

export function plan(backlog, tpl, rules, { skip = new Set(), force = {}, harden = false } = {}) {
  const ctx = { rules, backlog };
  const rows = [];
  for (const t of backlog.tasks || []) {
    if (!isOpenTask(t) || skip.has(t.id)) continue;
    if (harden) {
      const h = hardenable(tpl, t, ctx);
      if (h.length) rows.push({ id: t.id, title: t.title, type: t.type, how: 'harden', added: [], hardened: h });
      continue;
    }
    const g = force[t.id] ? { type: force[t.id], why: 'forced' } : guessType(t);
    const type = g.type;
    const added = missingLines(tpl, type, { ...t, type }, ctx);
    rows.push({ id: t.id, title: t.title, type, how: t.type ? 'kept' : g.why, was: t.type || null, before: (t.accept || []).length, added, hardened: [] });
  }
  return rows;
}

export function applyPlan(backlog, rows) {
  for (const r of rows) {
    const t = backlog.tasks.find((x) => x.id === r.id);
    if (r.how === 'harden') {
      for (const h of r.hardened) t.accept[h.index] = h.to;
      t.accept = t.accept.filter((x) => x !== null);
      continue;
    }
    t.type = r.type;
    t.accept = [...(t.accept || []), ...r.added.map((a) => a.text)];
  }
  return backlog;
}

function summary(rows, backlog, tpl, rules, harden) {
  const by = {};
  let lines = 0;
  for (const r of rows) { by[r.type] = (by[r.type] || 0) + 1; lines += r.added.length + r.hardened.length; }
  const typed = rows.filter((r) => r.added.length || r.hardened.length || !r.was).length;
  console.log(`${rows.length} open tasks looked at, ${typed} changed, ${lines} ${harden ? 'pending lines hardened or dropped' : 'lines added'}`);
  console.log('by type: ' + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  if (!harden) {
    const after = applyPlan(JSON.parse(JSON.stringify(backlog)), rows);
    const off = offenders(tpl, after, { rules });
    console.log(`after applying: ${off.length} offenders (open tasks with no type, under ${tpl.minLines} lines or a missing template line)`);
    const hist = {};
    for (const t of after.tasks) if (isOpenTask(t)) hist[(t.accept || []).length] = (hist[(t.accept || []).length] || 0) + 1;
    console.log('acceptance lines per open task after: ' + Object.entries(hist).map(([k, v]) => `${k}:${v}`).join(' '));
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2), { booleans: ['dry', 'harden', 'quiet'] });
  const tpl = loadTemplates(); const rules = loadRules();
  const skip = new Set(String(args.skip && args.skip !== true ? args.skip : '').split(',').filter(Boolean));
  const force = args.types && args.types !== true ? JSON.parse(args.types) : {};
  const opts = { skip, force, harden: !!args.harden };
  const run = (backlog) => {
    const rows = plan(backlog, tpl, rules, opts);
    if (!args.quiet) {
      for (const r of rows) {
        if (r.how === 'harden') console.log(`${r.id.padEnd(8)} ${String(r.type).padEnd(9)} harden ${r.hardened.length}: ${r.title.slice(0, 70)}`);
        else console.log(`${r.id.padEnd(8)} ${r.type.padEnd(9)} ${r.how.padEnd(18)} ${String(r.before).padStart(2)} lines +${r.added.length}  ${r.title.slice(0, 70)}`);
      }
    }
    return rows;
  };
  if (args.dry) {
    const backlog = readJSON(PATHS.backlog);
    const rows = run(backlog);
    summary(rows, backlog, tpl, rules, opts.harden);
    const np = withoutPillar(backlog);
    console.log(`warning: ${np.length} open tasks have no "Pillar:" line in their desc (the planner names it; not guessed here)`);
    console.log('dry run: nothing written');
    return;
  }
  stateWrite(`state: ${opts.harden ? 'harden' : 'apply'} acceptance templates`, () => {
    const backlog = readJSON(PATHS.backlog);
    const rows = run(backlog);
    applyPlan(backlog, rows);
    backlog.updated = nowISO();
    writeJSON(PATHS.backlog, backlog);
    appendJournal(`acceptance templates ${opts.harden ? 'hardened' : 'applied'} to ${rows.filter((r) => r.added.length || r.hardened.length || !r.was).length} open tasks (P2-131)`);
    summary(rows, backlog, tpl, rules, opts.harden);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
