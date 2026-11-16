#!/usr/bin/env node
// Check script of the acceptance templates (P2-131, system audit S6): every open task (todo or blocked, P2 and later) has a
// known type, at least 3 acceptance lines and every line of its type's template (accept_templates.json).
//   node harness/bin/accept_check.mjs [--json] [--travel] [--pillars]
// Prints the offenders and exits 1 when there is one. --travel also checks the mission tasks against drive_times.json
// (travel_budget.mjs); a failing mission is printed as a map problem and does not count as an offender. --pillars lists the
// open tasks without a `Pillar:` line (a warning). Lines whose check is built now (rule enforced, task done) but still carry
// (pending: ...) are counted as "ready to harden": run apply_templates.mjs --harden.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATHS, readJSON, parseArgs } from './lib.mjs';
import { loadTemplates, loadRules, offenders, hardenable, isOpenTask, withoutPillar } from './accept_lib.mjs';
import { budgetOf, checkTasks, loadTimes } from './travel_budget.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'); // the repo of this script (design data), not the scratch HARNESS_ROOT

function main() {
  const args = parseArgs(process.argv.slice(2), { booleans: ['json', 'travel', 'pillars'] });
  const tpl = loadTemplates(); const rules = loadRules();
  const backlog = readJSON(PATHS.backlog);
  const ctx = { rules, backlog };
  const off = offenders(tpl, backlog, ctx);
  const open = backlog.tasks.filter(isOpenTask);
  const harden = open.filter((t) => hardenable(tpl, t, ctx).length).map((t) => t.id);
  const out = { open: open.length, offenders: off, readyToHarden: harden };
  if (args.travel) {
    const times = loadTimes(path.join(REPO, tpl.travel_budget.driveTimes));
    out.travel = checkTasks(backlog, times, budgetOf(tpl));
  }
  if (args.pillars) out.noPillar = withoutPillar(backlog);
  if (args.json) { console.log(JSON.stringify(out, null, 1)); return off.length ? 1 : 0; }
  for (const o of off) console.log(`OFFENDER ${o.id} [${o.type || 'no type'}] ${o.title.slice(0, 60)}: ${o.problems.join('; ')}`);
  for (const t of out.travel || []) console.log(`MAP ${t.id} ${t.mission}: ${t.problems.join('; ')}`);
  if (out.noPillar) console.log(`no Pillar: line: ${out.noPillar.length} open tasks`);
  if (harden.length) console.log(`ready to harden (check built): ${harden.length} tasks, run apply_templates.mjs --harden`);
  console.log(`${open.length} open tasks, ${off.length} offenders`);
  return off.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
