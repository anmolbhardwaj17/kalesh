#!/usr/bin/env node
// Harness task CLI: the only writer of harness/state/backlog.json.
// Run with no arguments for help.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { PATHS, ROOT, H, config, readJSON, writeJSON, readJSONL, appendJSONL, appendJournal, nowISO, git, parseArgs, splitList, treeHash, beginStateWrite, endStateWrite } from './lib.mjs';
import { loadMilestones, scriptIds, phaseRequired, requiredMilestones, milestoneReasons } from './milestoneset.mjs';
import { loadStages, stagePanels } from './stages.mjs';
import { PHASE_FLAGS, DESIGN_EXIT, signoffByCommand, statusLines as signoffStatusLines, phaseReasons as signoffPhaseReasons, finalReasons as signoffFinalReasons } from './signoffs.mjs';
import { ensureAllCopy, fullRunReasons, decideRetry, failedItems, changedSince, loadSharedPaths, retryFile } from './gatecheck.mjs';
import { depsRefusal, forceRecord, approachCheck, doneWithOpenDeps, forcedList } from './deps.mjs';
import { addPromise, keepPromise, openList as openPromises, statusLine as promiseStatusLine, ackRefusal, promisesOf, emptyList, splitBy } from './promises.mjs';
import { loadTemplates, loadRules, typeForNewTask, appendTemplate } from './accept_lib.mjs';
import { buildBrief, loadContext, ROLES as BRIEF_ROLES } from './brief_lib.mjs';
import { PARTIAL, LANES, laneOf, isLookWork, checkMark, partialsWaitingOn, debtList, debtLine, gateReason as partialGateReason } from './partials.mjs';
import { phaseIndex, activePhase, computeNext } from './queue.mjs';
import { TRIAGE, KINDS as TRIAGE_KINDS, TRIAGE_FROM, ACK_USAGE, unknownAckFlags, triageRequired, planTriage, emptyReplan, openReplan, closeReplan } from './triage.mjs';
import { stringifyRegistry } from './rules_lib.mjs';
import { studyGate, loadStudyContext } from './studygate.mjs';
import { REFINE_USAGE, refineUsageError, emptyRegister, addRow, closeRow, listRows, parseRowSpec, rowError, statusLine as refineStatusLine, classesText, classesDue, openCounts, rowLine, renderPage, countPageRows, parsePage, importRows, refineSpecsFromArgv, PAGE_REL } from './refine_lib.mjs';

const HELP = `Harness task CLI

  status [--json]                 Compact state: phase, counts, next task, inbox, blocked
  next [--lane ${LANES.join('|')}] Print the next task to work on (of one lane with --lane), or a sentinel:
                                    RESUME <id>                a task was left in progress
                                    PHASE_NEEDS_PLANNING <P>   active phase has no tasks, or its planned flag is false: spawn planner
                                    PHASE_GATE <P>             all tasks done: run the phase gate
                                    STUCK <P>                  only blocked/waiting tasks remain
                                    LANE_WAITING <lane>        --lane: the lane has open tasks, none ready (first held named)
                                    ALL_PHASES_DONE            run: task.mjs gate --final
                                  A wrong flag or lane prints this block and exits 2
  show <id>                       Full task JSON
  brief <id> [--role builder|verifier|director|editor] [--area "<READ_MAP heading>"] [--report <file>]
  brief --gate <P> [--report <file>]
                                  Print the whole agent brief (P2-126): the task, the rule digest of its type and role
                                  (harness/data/brief_digest.json over rules.json, hard cap), the acceptance template lines it
                                  lacks, target frames, READ_MAP and knowledge lines of its area, the mode lines, and a stamp
                                  line. Paste it unchanged as the agent prompt (harness/bin/briefcheck.mjs checks the stamp)
  start <id> [--approach "..."] [--force-deps "reason"] [--zone <ids>] [--force-study "reason"]
                                  Mark doing (attempts += 1). Refused while a dependency is not done, skipped or partial
                                  (P2-130); --force-deps "reason" overrides it (journaled, shown on the dashboard). After a
                                  failed round on a look, area or prop task, --approach "..." is required and must name a
                                  different asset source or technique from the earlier rounds (tooling tasks are not held to it).
                                  P2-147: an area or landmark task (by type) is refused unless each of its zones (--zone, a comma
                                  list of block zone ids like PD-01 or drawn area ids, kept on the task; else the ids in its title)
                                  has a layout study with its facts file, a blueprint and target frames for every light
                                  (node harness/bin/studygate.mjs status shows what each zone lacks); --force-study "reason"
                                  overrides it (recorded, journaled). A wrong flag prints this line and exits 2
  done <id> --summary "..." [--refine "sev|system|where|what"]... [--force-deps "reason"] [--no-reap]
                                  Mark done, journal it (on a partial task: closes the partial). Same dependency rule as start.
                                  Each --refine (may repeat) adds one open row to the refine register with the task id (P2-1078);
                                  "sev|system|class|where|what" also sets the class. A wrong flag prints this line and exits 2
  deps-report                     Tasks closed (done or partial) while a dependency was still open, and tasks forced with --force-deps
  partial <id> --reason "..." --followup <id> [--summary "..."] [--lane ${LANES.join('|')}] [--legacy] [--force]
                                  A task merged below its bar (P2-129): status partial, not done. One counted partial per
                                  lane: while a lane has one, next holds new look, area and prop work of that lane (the
                                  follow-up and non-look tasks still go out). Gates fail while a partial is open. --legacy
                                  (the audit's 13) shows as debt and gates, but does not count against the lane limit.
                                  A second counted partial in a lane is refused unless it continues the first one's
                                  follow-up chain, or --force (recorded)
  partials [--all]                Open partials (debt) with their follow-up chains; --all adds closed ones
  tag <id> [--lane ${LANES.join('|')}|auto] [--look yes|no|auto]   Set a task's lane or look-work flag (else inferred from the title;
                                  lanes cars and prep only by tag). A wrong flag prints this line and exits 2
  fail <id> --reason "..."        Back to todo with the reason (3rd failure => blocked)
  block <id> --reason "..."       Mark blocked
  unblock <id> [--note "..."]     Back to todo, attempts reset
  skip <id> --reason "..."        Mark skipped (counts as done for deps and gates)
  note <id> "text"                Append a note to a task
  edit <id> [--title "..."] [--desc "..."] [--desc-append "..."] [--accept "a|b"] [--accept-add "a|b"]
                                  Change an open task's text (planner REPLAN); journals the change
  deps <id> [--add a,b] [--remove c]  Add or remove dependencies of an existing task
  move <id> --phase P7 [--priority 4]  Move an open task to another phase (id kept)
  order <id,id,...>               Explicit order among tasks of the same phase and priority
  planned <P>                     Mark a phase as planned (end of PLAN_PHASE); until then next prints PHASE_NEEDS_PLANNING
  add --phase P2 --title "..." --desc "..." [--accept "a|b|c"] [--deps P2-001,P2-002] [--type look|area|landmark|prop|vehicle|map|tooling|reel|bug|content|planner|mission|art|system|audit|owner|fix]
      [--agent builder|planner|content-writer|art-director] [--priority 1-5] [--kind feature|bug|polish|mentor|art|content] [--model fable]
                                  Appends the acceptance lines of the task type (harness/data/accept_templates.json, P2-131); lines whose
                                  check is not built end in (pending: <task id>). A task that looks like look, area, landmark or prop work
                                  is refused without --type; any other task takes the type guessed from its agent, kind and title.
                                  --type fix (P2-480): an owner fix that passes on the complaint, exactly 3 lines. A wrong flag exits 2
  add-json <file>                 Add many tasks: [{phase,title,desc,accept[],deps[],agent,priority,kind,type,model?}] (same type rule)
  phase-add --id P8 --name "..." --goal "..." [--exit "a|b"] [--milestones L05,L06] [--after P7]
  phase-edit <P> [--name "..."] [--goal "..."] [--exit "a|b"] [--exit-add "a|b"] [--planned false|true]
                                  Change a phase that is not done (planner REPLAN); journals the change. --exit replaces the
                                  exit list, --exit-add appends; both may repeat. --planned false makes next print
                                  PHASE_NEEDS_PLANNING for it once active, even with seed tasks, until task.mjs planned <P>
  phase-done <P>                  Close a phase (all tasks done/skipped) and activate the next
  playtest <P> "item|item|..."    Set the playtest checklist the owner sees for a phase
  inbox [--all]                   Unacknowledged mentor messages (all with --all)
  inbox-add "text" [--source terminal]   Record a mentor message typed in the terminal
  inbox-ack <id> --reply "..." --triage broken|known|newclass|direction|answer [kind flags] [--tasks P2-010,P2-011]
            [--promise PR-1,PR-2 | --no-promise "why"]
                                  P2-134: where the note lands (inbox-ack --help lists each kind's flags): broken = a priority 1 bug
                                  task; known = evidence on its complaint ledger class, no task; newclass = a pending rule row and a
                                  check task, then the fix with a dep on the check; direction = a replan item (REPLAN at the next
                                  task boundary); answer = the reply only. Refused without --triage for notes from inboxTriageFrom
                                  (kit.config.json) on. A reply that promises a standing behaviour ('from now on', 'always')
                                  is refused unless --promise names entries of the promises list (P2-132), or --no-promise gives a reason
  replan [list [--all]] | replan done <RP-n> --note "..." [--tasks ids]
                                  Replan items from notes triaged direction; the planner closes each one (P2-134)
  promise add "text" --by <rule id or task id,...> [--msg <inbox id>] [--at <date made>]   Track a promise made to the owner until it is true (id PR-n)
  promise list [--all]            Promises not yet true, with age and the tasks that make them true (--all adds kept ones)
  promise kept <id> [--note "..."] [--force]   Mark a promise true; refused while a task in --by is still open unless --force
  milestone <ID> <planned|building|playable|polished> [--note "..."]   (alias: mission)
  signoff "<the owner's exact words>"   Phase 0: record the owner's style sign-off (needed by gate P0)
  archsignoff "<the owner's exact words>"   Phase 0: record the owner's architecture sign-off (needed by gate P0)
  designsignoff "<the owner's exact words>"   Phase 0: record the owner's game design sign-off (needed by gate P0 and the final gate)
  stagesignoff <stage id> "<the owner's exact words>"   Record the sign-off of a stage in harness/data/stages.json (grey = the final map). A stage panel leaves Overview once its tasks are done and this is recorded
  stages                          Each dashboard stage (harness/data/stages.json): open, awaiting sign-off or retired, with open task counts
  phase-flag <P> <signoff|archSignoff|designSignoff> [off] [--exit-add "text"]   Ask a phase for a sign-off (the gate then needs it); --exit-add appends an exit line once
  gate <P>                        Check a phase gate (tasks + the phase's full verify report, or a retry of what it failed:
                                    harness/bin/gatecheck.mjs, gateretry.mjs). Milestones counted: the required ones
                                    of this phase and every earlier phase, plus optional ones with a play script (milestoneset.mjs)
  gate --final                    Prints ALL GATES PASSED when the whole game is done (every phase, every counted milestone)
  model <id> <fable|opus|sonnet|none>   Tag a task with its model tier (shown as MODEL <name> in show and next)
${REFINE_USAGE}
  log "text"                      Append a line to the journal
`;

const args = parseArgs(process.argv.slice(2), { repeat: ['accept', 'accept-add', 'exit', 'exit-add'], booleans: ['legacy', 'force'] });
const cmd = args._[0];

// P2-147: the flags `start` reads; any other flag prints the start usage and exits 2 before the state is opened.
const START_FLAGS = ['approach', 'force-deps', 'zone', 'force-study'];
const startUsage = () => { const l = HELP.split('\n'); const s = l.findIndex((x) => x.startsWith('  start ')); let e = s + 1; while (e < l.length && !/^  \S/.test(l[e])) e++; return l.slice(s, e).join('\n'); };
const startUsageError = () => {
  if (cmd !== 'start') return null;
  const bad = [...Object.keys(args).filter((k) => k !== '_' && k !== 'help' && !START_FLAGS.includes(k)).map((k) => `--${k}`), ...args._.slice(2).map(String)];
  if (bad.length) return { exit: 2, text: `start: unknown ${bad.join(' ')}\n${startUsage()}` };
  if (args.help !== undefined) return { exit: 0, text: startUsage() };
  if (args._[1] === undefined) return { exit: 2, text: `start: which task?\n${startUsage()}` };
  return null;
};
// P2-578: next and tag take only their own flags; a wrong flag (or --lane with no value) prints the command's help lines and
// exits 2 before the state is opened. --help prints them and exits 0.
const CMD_FLAGS = { next: ['lane'], tag: ['lane', 'look'], done: ['summary', 'refine', 'force-deps', 'no-reap'] };
const cmdUsage = (c) => { const l = HELP.split('\n'); const s = l.findIndex((x) => x.startsWith(`  ${c} `)); let e = s + 1; while (e < l.length && /^ {4,}/.test(l[e])) e++; return l.slice(s, e).join('\n'); };
const cmdUsageError = () => {
  if (!CMD_FLAGS[cmd]) return null;
  const bad = Object.keys(args).filter((k) => k !== '_' && k !== 'help' && !CMD_FLAGS[cmd].includes(k)).map((k) => `--${k}`);
  const extra = args._.slice(cmd === 'tag' || cmd === 'done' ? 2 : 1).map(String);
  if (bad.length || extra.length) return { exit: 2, text: `${cmd}: unknown ${[...bad, ...extra].join(' ')}\n${cmdUsage(cmd)}` };
  if (args.help !== undefined) return { exit: 0, text: cmdUsage(cmd) };
  if (args.lane === true) return { exit: 2, text: `${cmd}: --lane needs a value\n${cmdUsage(cmd)}` };
  if (cmd === 'tag' && args._[1] === undefined) return { exit: 2, text: `tag: which task?\n${cmdUsage(cmd)}` };
  if (cmd === 'done') {
    if (args._[1] === undefined) return { exit: 2, text: `done: which task?\n${cmdUsage(cmd)}` };
    // P2-1078: every --refine row is checked before the state is opened, so a bad row marks nothing done.
    const rs = refineSpecsFromArgv(process.argv.slice(2));
    if (rs.error) return { exit: 2, text: `done: ${rs.error}\n${cmdUsage(cmd)}` };
    for (const spec of rs.specs) {
      const f = parseRowSpec(spec);
      const err = f.error || rowError({ ...f, source: 'self' });
      if (err) return { exit: 2, text: `done: ${err}\n${cmdUsage(cmd)}` };
    }
    return null;
  }
  const lane = args.lane === undefined ? null : String(args.lane);
  if (lane && !LANES.includes(lane) && !(cmd === 'tag' && lane === 'auto')) return { exit: 2, text: `${cmd}: unknown lane ${lane} (lanes: ${LANES.join(', ')}${cmd === 'tag' ? ', auto' : ''})\n${cmdUsage(cmd)}` };
  if (cmd === 'tag' && !lane && (args.look === undefined || args.look === true)) return { exit: 2, text: `tag: which lane or look?\n${cmdUsage(cmd)}` };
  if (cmd === 'tag' && args.look !== undefined && !['yes', 'no', 'auto'].includes(String(args.look))) return { exit: 2, text: `tag: --look yes|no|auto\n${cmdUsage(cmd)}` };
  return null;
};
// P2-114: every command that writes state runs as one state write: lock the state tree, sync it to main, change the files
// there and, when the command ends well, commit "state: ..." and push it to main (harness/bin/statestore.mjs). The files are
// the same from every checkout and no task branch carries them. `done` lands its state early (before the slow process reap).
const READ_ONLY = new Set([undefined, 'help', '--help', 'status', 'next', 'show', 'inbox', 'gate', 'partials', 'deps-report', 'stages', 'brief']);
const readOnlyCmd = () => READ_ONLY.has(cmd) || ((cmd === 'promise' || cmd === 'replan') && (args._[1] === undefined || args._[1] === 'list')) || (cmd === 'refine' && (refineUsageError(args) !== null || ['list', 'classes'].includes(args._[1]))) || (cmd === 'inbox-ack' && (args.help === true || args._[1] === '--help' || unknownAckFlags(args).length > 0)) || startUsageError() !== null || cmdUsageError() !== null;
let stateOpen = false;
function landState(ok = true) {
  if (!stateOpen) return;
  stateOpen = false;
  const what = [cmd, args._[1]].filter((x) => x && x !== true).join(' ').replace(/[^\w .:+-]/g, '').slice(0, 60);
  try { endStateWrite({ ok, message: `state: ${what}` }); } catch (e) { process.stderr.write(`state: ${e.message}\n`); }
}
if (!readOnlyCmd()) {
  beginStateWrite(); stateOpen = true;
  process.on('exit', (code) => landState(code === 0));
}

function loadBacklog() { return readJSON(PATHS.backlog); }
function saveBacklog(b) { b.updated = nowISO(); writeJSON(PATHS.backlog, b); }
function loadPromises() { return readJSON(PATHS.promises, emptyList()); }
function savePromises(d) { writeJSON(PATHS.promises, d); }
function loadReplan() { return readJSON(PATHS.replan, emptyReplan()); }
function loadRefine() { return readJSON(PATHS.refine, emptyRegister()); }
// P2-1078: the register and its page are written together (both state tree files); prints the row count of both.
function saveRefine(d) {
  writeJSON(PATHS.refine, d);
  const md = renderPage(d);
  fs.mkdirSync(path.dirname(PATHS.refinePage), { recursive: true });
  fs.writeFileSync(PATHS.refinePage, md);
  const pc = countPageRows(md);
  return `refine.json: ${d.rows.length} rows (${d.rows.filter((r) => r.state === 'open').length} open); ${PAGE_REL}: ${pc.total} rows (${pc.open} open)`;
}
function loadState() { return readJSON(PATHS.state, {}); }
function saveState(patch) { const s = { ...loadState(), ...patch, updated: nowISO() }; writeJSON(PATHS.state, s); return s; }

const DONEISH = new Set(['done', 'skipped']);
function taskById(b, id) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t) { console.error(`No task ${id}`); process.exit(2); }
  return t;
}
// P2-130: start and done refuse open dependencies. --force-deps "reason" overrides: recorded on the task, journaled by the caller,
// shown on the dashboard. Returns the record when forced, else null; exits 1 when refused.
function checkDeps(b, t, verb) {
  const why = depsRefusal(b, t, verb);
  if (!why) return null;
  if (args['force-deps'] === true) { console.error(`--force-deps needs a reason: --force-deps "why this task may ${verb} with open dependencies"`); process.exit(2); }
  const reason = args['force-deps'] ? String(args['force-deps']) : null;
  if (!reason) { console.error(why); process.exit(1); }
  const rec = forceRecord(b, t, verb, reason, nowISO());
  t.forcedDeps = [...(t.forcedDeps || []), rec];
  t.notes = [...(t.notes || []), `${verb} forced over open deps ${rec.deps.join(', ')}: ${reason}`];
  return rec;
}
function nextId(b, phase) {
  // Match by id prefix, not phase: a task moved to another phase keeps its id, so a phase filter reused ids (P7-097 twice, 2026-10-16).
  const nums = b.tasks.filter((t) => t.id.startsWith(phase + '-')).map((t) => parseInt(t.id.slice(phase.length + 1), 10)).filter((n) => !isNaN(n));
  return `${phase}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
}

// computeNext, the queue order and whenWorked live in harness/bin/queue.mjs (P2-134).

/** One new todo task with its type's acceptance lines (P2-131), pushed onto b.tasks: { t, added } or { error } (nothing pushed). */
function makeTask(b, f, typeArg, tpl = loadTemplates(), rules = loadRules()) {
  const t = { id: nextId(b, f.phase), phase: f.phase, title: f.title, desc: f.desc || '', accept: f.accept || [], deps: f.deps || [], agent: f.agent || 'builder', priority: f.priority ?? 3, kind: f.kind || 'feature', status: 'todo', attempts: 0, notes: [], created: nowISO(), ...(f.model ? { model: String(f.model) } : {}) };
  const ty = typeForNewTask(tpl, t, typeArg);
  if (ty.error) return { error: ty.error };
  t.type = ty.type;
  const ap = appendTemplate(tpl, t.type, t, { rules, backlog: b });
  t.accept = ap.accept;
  b.tasks.push(t);
  return { t, added: ap.added };
}

function fmtTask(t, b = null) {
  const lines = [
    `TASK ${t.id}  [${t.phase}] ${t.title}`,
    `agent: ${t.agent || 'builder'}   kind: ${t.kind || 'feature'}   priority: ${t.priority ?? 3}   attempts: ${t.attempts || 0}   status: ${t.status}${t.model ? `   MODEL ${t.model}` : ''}`,
    `deps: ${(t.deps || []).join(', ') || '-'}`,
    '', t.desc || '', '',
    'Acceptance criteria:',
    ...(t.accept || []).map((a, i) => `  ${i + 1}. ${a}`),
  ];
  if (t.notes?.length) lines.push('', 'Notes / previous attempts:', ...t.notes.slice(-6).map((n) => `  - ${n}`));
  if (b) {
    const waiting = partialsWaitingOn(b, t.id);
    if (waiting.length) lines.push('', `Follow-up of partial ${waiting.join(', ')} (merged below the bar): this task brings it to its bar.`);
  }
  if (t.partial && !t.partial.closedAt) lines.push('', `PARTIAL: ${t.partial.reason || ''} (follow-up ${t.partial.followup || '?'}, lane ${t.partial.lane || laneOf(t)}${t.partial.legacy ? ', legacy' : ''})`);
  return lines.join('\n');
}

function unackedInbox() {
  const acked = new Set(readJSONL(PATHS.inboxAcks).map((a) => a.id));
  return readJSONL(PATHS.inbox).filter((m) => !acked.has(m.id));
}

function latestReport() { return readJSON(PATHS.reportLatest, null); }

function srcCommitTime() {
  const t = git(`log -1 --format=%ct -- ${config().srcDir || 'src'}`);
  return t ? parseInt(t, 10) * 1000 : 0;
}

// Gates count the required milestones of the phase and every earlier phase, plus optional ones with a play script
// (harness/bin/milestoneset.mjs).
function milestoneIdsInPhase(b, phase) { return phaseRequired(b.phases, phase.id, loadMilestones(), scriptIds()); }

function checkReport(missionIds, label) {
  const reasons = [];
  const rep = latestReport();
  if (!rep) { reasons.push('No verify report yet: run node harness/bin/verify.mjs --all'); return reasons; }
  if (rep.mode !== 'all') reasons.push(`Latest report is mode "${rep.mode}", the gate needs a full run (verify.mjs --all)`);
  if (!rep.ok) reasons.push(`Latest report is not ok: ${rep.failReason || 'see harness/reports/latest.json'}`);
  if ((rep.consoleErrors || []).length) reasons.push(`${rep.consoleErrors.length} console error(s) in the latest report`);
  const repTime = Date.parse(rep.finishedAt || rep.startedAt || 0);
  const srcT = srcCommitTime();
  if (srcT && repTime < srcT) reasons.push('Latest report is older than the last commit touching src/: re-run verify.mjs --all');
  reasons.push(...milestoneReasons(missionIds, rep.milestones || {}, label, scriptIds()));
  return reasons;
}

// Phase gate paths (P4-101): the saved --all report for the phase passes on its own, or a retry of what it failed passes
// when the fix touches no shared-system path (harness/bin/gatecheck.mjs). Prints which path it used and why.
function gatePath(pid, missionIds) {
  const { rep: all, file, saved } = ensureAllCopy(pid);
  const mr = (res) => milestoneReasons(missionIds, res, pid, scriptIds());
  const rel = (f) => path.relative(ROOT, f);
  const info = [];
  if (!all) return { reasons: ['No full verify report for this phase: run node harness/bin/verify.mjs --all'], info: ['  path: none (no --all report in latest.json or reports/history)'], via: '' };
  info.push(`  full run: ${rel(file)}${saved ? ' (saved now)' : ''}, commit ${all.commit}, ${all.startedAt}, ${all.ok ? 'OK' : 'FAIL'}`);
  const full = fullRunReasons(all, { srcCommitMs: srcCommitTime(), missionReasonsFn: mr });
  if (!full.length) { info.push('  path: full run (it passed and is newer than the last src/ commit)'); return { reasons: [], info, via: 'via the full run' }; }
  const { items } = failedItems(all);
  info.push(`  full run failed on: ${items.length ? items.map((i) => i.id).join(', ') : 'nothing named'}`);
  const retry = readJSON(retryFile(pid), null);
  const changed = changedSince(all.commit);
  const dec = decideRetry({ all, retry, changed: changed ?? [], shared: loadSharedPaths(), tree: retry ? treeHash() : null, missionReasonsFn: mr, phase: pid });
  if (changed === null) { dec.ok = false; dec.reasons.unshift(`(c) cannot diff from the full run's commit ${all.commit}: run verify --all`); }
  if (dec.ok) {
    info.push(`  path: retry (${rel(retryFile(pid))}, commit ${retry.commit}): ${changed.length} file(s) changed since ${all.commit}, none shared`);
    for (const l of dec.retried) info.push(`    retried ${l}`);
    info.push(`    verify --quick ok; ${Object.keys((retry.milestones ?? retry.missions)?.results ?? {}).length} milestones ok`);
    return { reasons: [], info, via: 'via the retry' };
  }
  info.push(dec.sharedFiles.length
    ? `  path: full run needed: the fix touches shared files: ${dec.sharedFiles.join(', ')}`
    : `  path: retry not proven yet (${changed ? `${changed.length} file(s) changed since ${all.commit}, none shared` : 'no diff'})`);
  return { reasons: [...full.map((r) => `full run: ${r}`), ...dec.reasons.map((r) => `retry: ${r}`)], info, via: '' };
}

// The orchestrator's Claude Code log: every turn resends it, so a big one burns usage (a 59 MB one froze the
// terminal on 2026-10-13). Past 15 MB, suggest a fresh session; all state lives in files.
function sessionLogHint(limitMB = 15) {
  if (!limitMB) return [];  // 0 turns the hint off (Anmol 2026-12-10: no fresh session rule)
  try {
    const dir = path.join(os.homedir(), '.claude', 'projects', ROOT.replace(/[^A-Za-z0-9]/g, '-'));
    const logs = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => fs.statSync(path.join(dir, f)));
    const newest = logs.sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
    const mb = newest ? newest.size / 1024 / 1024 : 0;
    return mb > limitMB ? [`session log: ${mb.toFixed(0)} MB, over ${limitMB} MB: finish the current task, then start a fresh session (/clear, then /goal again)`] : [];
  } catch { return []; }
}

function print(s) { process.stdout.write(s.endsWith('\n') ? s : s + '\n'); }

switch (cmd) {
  case undefined: case 'help': case '--help': print(HELP); break;

  case 'status': {
    // Keep Claude's temp screenshots for this repo under the cap (prints only when it deletes).
    try { spawnSync(process.execPath, [path.join(ROOT, 'harness/bin/tmpclean.mjs'), '--quiet'], { stdio: 'inherit', timeout: 60000 }); } catch {}
    const b = loadBacklog();
    const ap = activePhase(b);
    const count = (st) => b.tasks.filter((t) => t.status === st).length;
    const nx = computeNext(b, null, { replan: openReplan(loadReplan()) });
    const inbox = unackedInbox();
    const blocked = b.tasks.filter((t) => t.status === 'blocked');
    const st = loadState();
    const rep = latestReport();
    const assets = readJSON(PATHS.reqAssets, { requests: [] }).requests || [];
    const intents = assets.filter((a) => !a.prompt).length;
    const sinceArt = st.tasksDoneSinceArtPass || 0;
    // Delivered images whose current file has no review yet (new upload or a replacement after a review).
    const man = readJSON(PATHS.manifest, { images: {} });
    const unreviewed = assets.filter((a) => { const m = man.images?.[a.id]; return m && (!a.review?.ingestedAt || Date.parse(a.review.ingestedAt) < Date.parse(m.ingestedAt || 0)); }).length;
    const out = {
      phase: ap ? `${ap.id} ${ap.name}` : 'ALL DONE',
      // P2-129: partial is its own count, never part of done.
      tasks: { todo: count('todo'), doing: count('doing'), done: count('done'), partial: count(PARTIAL), blocked: count('blocked'), skipped: count('skipped') },
      debt: debtList(b).map((d) => ({ id: d.id, followup: d.followup, chain: d.chain.map((c) => `${c.id}:${c.status}`), lane: d.lane, legacy: d.legacy })),
      next: nx.sentinel ? `${nx.sentinel}${nx.phase ? ' ' + nx.phase.id : ''}${nx.task ? ' ' + nx.task.id : ''}${nx.items ? ' ' + nx.items.map((i) => i.id).join(',') : ''}` : `${nx.task.id} ${nx.task.title}`,
      replan_open: openReplan(loadReplan()).map((i) => i.id),
      promises_open: openPromises(loadPromises(), b).map((p) => ({ id: p.id, ageDays: p.ageDays, by: p.by, ready: p.ready, text: p.text })),
      refine: { open: openCounts(loadRefine()).total, by_sev: openCounts(loadRefine()).bySev, class_fix_due: classesDue(loadRefine()).map((d) => `${d.system}/${d.class}`) },
      inbox_unacked: inbox.length,
      blocked: blocked.map((t) => `${t.id} ${t.title}`),
      last_verify: rep ? `${rep.mode} ${rep.ok ? 'OK' : 'FAIL'} at ${rep.finishedAt}` : 'none',
      art_pass_due: intents >= config().artPass.intents || (sinceArt >= config().artPass.tasksSince && intents > 0),
      art_intents_pending: intents,
      art_review_due: unreviewed > 0,
      art_unreviewed: unreviewed,
      art_fit_pending: assets.filter((a) => man.images?.[a.id] && a.review?.verdict === 'ok' && a.review.fit !== 'ok').length,
    };
    if (args.json) print(JSON.stringify(out, null, 2));
    else print([
      `${config().game} status  |  phase: ${out.phase}`,
      `tasks: ${out.tasks.done} done, ${out.tasks.partial} partial, ${out.tasks.todo} todo, ${out.tasks.doing} doing, ${out.tasks.blocked} blocked, ${out.tasks.skipped} skipped`,
      `debt: ${out.debt.length ? `${out.debt.length} open partial(s), ${out.debt.filter((d) => !d.legacy).length} counted against a lane  -> run: node harness/bin/task.mjs partials` : 'none'}`,
      `next: ${out.next}`,
      promiseStatusLine(openPromises(loadPromises(), b)),
      refineStatusLine(loadRefine()),
      `inbox: ${out.inbox_unacked} unacknowledged mentor message(s)${out.inbox_unacked ? '  -> run: node harness/bin/task.mjs inbox' : ''}`,
      `replan: ${out.replan_open.length ? `${out.replan_open.length} open item(s) ${out.replan_open.join(', ')}  -> the planner takes them at the next task boundary (task.mjs replan)` : 'none'}`,
      `blocked: ${out.blocked.length ? out.blocked.join('; ') : 'none'}`,
      `last verify: ${out.last_verify}`,
      `art pass due: ${out.art_pass_due ? 'YES (' + intents + ' intents waiting for prompts)' : 'no'}`,
      `art review due: ${out.art_review_due ? 'YES (' + unreviewed + ' delivered images not reviewed)' : 'no'}${out.art_fit_pending ? `  (in-game fit not confirmed yet: ${out.art_fit_pending})` : ''}`,
      ...signoffStatusLines(st),
      ...sessionLogHint(config().sessionLogLimitMB),
    ].join('\n'));
    break;
  }

  case 'next': {
    { const ue = cmdUsageError(); if (ue) { (ue.exit ? console.error : print)(ue.text); process.exit(ue.exit); } }
    const b = loadBacklog();
    const lane = args.lane && args.lane !== true ? String(args.lane) : null;
    if (lane && !LANES.includes(lane)) { console.error(`next: unknown lane ${lane}\n${cmdUsage('next')}`); process.exit(2); }
    const nx = computeNext(b, lane, { replan: openReplan(loadReplan()) });
    const heldNote = nx.held?.length ? `\n\nHeld by an open partial (P2-129): ${nx.held.map((h) => h.t.id).join(', ')}\n  ${[...new Set(nx.held.map((h) => h.why))].join('\n  ')}` : '';
    if (nx.sentinel === 'RESUME') print(`RESUME ${nx.task.id}\n(This task was in progress when the last session stopped. Check git status, then continue or restart it.)\n\n${fmtTask(nx.task, b)}`);
    else if (nx.sentinel === 'REPLAN') print(`REPLAN ${nx.items.map((i) => i.id).join(',')}\nOwner notes triaged as direction (P2-134), taken at this task boundary:\n${nx.items.map((i) => `  ${i.id} [note ${i.msg}, ${String(i.at).slice(0, 10)}] ${i.text}`).join('\n')}\n-> Spawn the planner with REPLAN and these items; it closes each with: task.mjs replan done <id> --note "what the plan changed" [--tasks ids]`);
    else if (nx.sentinel === 'PHASE_NEEDS_PLANNING') print(`PHASE_NEEDS_PLANNING ${nx.phase.id}\nPhase: ${nx.phase.name}\nGoal: ${nx.phase.goal}\nExit: ${(nx.phase.exit || []).join(' | ')}\nMilestones: ${(nx.phase.milestones || []).join(', ') || '-'}\n-> Spawn the planner agent for this phase.`);
    else if (nx.sentinel === 'PHASE_GATE') print(`PHASE_GATE ${nx.phase.id}\nAll tasks of ${nx.phase.id} are done. Run: node harness/bin/verify.mjs --all, then node harness/bin/task.mjs gate ${nx.phase.id}\nAfter a failed gate whose fix touches no shared code: node harness/bin/gateretry.mjs ${nx.phase.id} (--dry shows if it applies), then task.mjs gate ${nx.phase.id}`);
    else if (nx.sentinel === 'LANE_WAITING') print(`LANE_WAITING ${nx.lane}\nNothing ready in lane ${nx.lane}: ${nx.waiting.length} open task${nx.waiting.length === 1 ? '' : 's'}, none ready. First held: ${nx.first.t.id} (${nx.first.why})\n${nx.waiting.slice(0, 5).map((w) => `  ${w.t.id} [${w.t.status}] ${w.t.title} (${w.why})`).join('\n')}${nx.waiting.length > 5 ? `\n  ... ${nx.waiting.length - 5} more` : ''}\n-> The lane waits; no replan needed. Its builder takes another lane or stops.`);
    else if (nx.sentinel === 'STUCK') print(`STUCK ${nx.phase.id}\nOnly blocked, waiting or partial tasks remain:\n${nx.open.map((t) => `  ${t.id} [${t.status}] ${t.title} deps: ${(t.deps || []).join(',') || '-'}${t.status === PARTIAL ? ` follow-up: ${t.partial?.followup || '?'}` : ''}`).join('\n')}\n-> Re-plan: add tasks that unblock these, or unblock with a new approach. A partial closes with task.mjs done <id> once its follow-up brought it to the bar. Never wait for the owner (except Phase 0 interviews).${heldNote}`);
    else if (nx.sentinel === 'ALL_PHASES_DONE') print('ALL_PHASES_DONE\nRun: node harness/bin/verify.mjs --all, then node harness/bin/task.mjs gate --final');
    else print(fmtTask(nx.task, b) + heldNote);
    break;
  }

  case 'brief': {
    const usage = 'usage: task.mjs brief <id> [--role builder|verifier|director|editor] [--area "<READ_MAP heading>"] [--report <file>] | brief --gate <P> [--report <file>]';
    const unknown = Object.keys(args).filter((k) => k !== '_' && !['role', 'area', 'report', 'gate', 'help'].includes(k));
    const gate = args.gate && args.gate !== true ? String(args.gate) : null;
    if (args.help) { print(usage); break; }
    if (unknown.length || args._.length > (gate ? 1 : 2) || (!gate && !args._[1]) || args.gate === true) { console.error(`${unknown.length ? `unknown ${unknown.map((k) => `--${k}`).join(' ')}\n` : ''}${usage}`); process.exit(2); }
    if (args.role !== undefined && !BRIEF_ROLES.includes(String(args.role))) { console.error(`--role must be one of ${BRIEF_ROLES.join(', ')}\n${usage}`); process.exit(2); }
    let report = null;
    if (args.report !== undefined) { try { report = fs.readFileSync(String(args.report), 'utf8'); } catch { console.error(`brief: cannot read --report ${args.report}`); process.exit(2); } }
    const b = loadBacklog();
    let t, text;
    if (gate) {
      const ph = b.phases.find((p) => p.id === gate);
      if (!ph) { console.error(`No phase ${gate}`); process.exit(2); }
      t = { id: `GATE-${gate}`, title: `Phase gate ${gate}`, type: 'audit', agent: 'verifier' };
      text = `GATE ${gate}  ${ph.name}\nGoal: ${ph.goal || '-'}\nExit: ${(ph.exit || []).join(' | ') || '-'}\nMilestones: ${(ph.milestones || []).join(', ') || '-'}\nRun: node harness/bin/verify.mjs --all, then node harness/bin/task.mjs gate ${gate} (retry path: harness/bin/gateretry.mjs ${gate} --dry).`;
    } else { t = taskById(b, args._[1]); text = fmtTask(t, b); }
    const ctx = { ...loadContext(ROOT), backlog: b };
    const r = buildBrief(ctx, t, text, { role: args.role ? String(args.role) : (gate ? 'verifier' : undefined), area: args.area, report });
    if (r.error) { console.error(`brief ${t.id} refused: ${r.error}`); process.exit(1); }
    print(r.text);
    break;
  }

  case 'show': { const b = loadBacklog(); const t = taskById(b, args._[1]); print(JSON.stringify({ ...t, lane: t.lane ?? `${laneOf(t)} (inferred)`, look: t.look ?? `${isLookWork(t)} (inferred)` }, null, 2)); break; }

  case 'start': {
    const usageErr = startUsageError();
    if (usageErr) { (usageErr.exit ? console.error : print)(usageErr.text); process.exit(usageErr.exit); }
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const forced = checkDeps(b, t, 'start');
    // P2-130: after a failed round on look, area or prop work the next start names a different approach.
    const ap = approachCheck(t, args.approach);
    if (ap.error) { console.error(ap.error); process.exit(1); }
    // P2-147: an area or landmark task starts only in zones with a layout study (and its facts), a blueprint and target frames.
    const sg = studyGate(t, loadStudyContext(ROOT), { zone: args.zone, force: args['force-study'] });
    if (sg.error) { console.error(sg.error); process.exit(sg.exit); }
    t.status = 'doing'; t.attempts = (t.attempts || 0) + 1; t.started = nowISO();
    if (ap.approach) t.approaches = [...(t.approaches || []), { attempt: t.attempts, approach: ap.approach, at: nowISO() }];
    if (typeof args.zone === 'string') t.zones = sg.gated ? sg.zones : [...new Set(args.zone.split(',').map((x) => x.trim()).filter(Boolean))];
    if (sg.forced) {
      t.forcedStudy = [...(t.forcedStudy || []), { at: nowISO(), attempt: t.attempts, ...sg.forced }];
      t.notes = [...(t.notes || []), `start forced without a complete layout study (${sg.forced.missing.slice(0, 3).join('; ')}): ${sg.forced.reason}`];
    }
    saveBacklog(b); saveState({ currentTask: t.id });
    const studyNote = sg.forced ? ` [FORCED without a complete layout study (${sg.forced.zones.join(', ') || 'no zone'}): ${sg.forced.reason}]` : sg.gated ? ` [zones ${sg.zones.join(', ')}: layout study, blueprint and target frames ready]` : '';
    appendJournal(`[${t.id}] start (attempt ${t.attempts}): ${t.title}${ap.approach ? ` [approach: ${ap.approach}]` : ''}${forced ? ` [FORCED over open deps ${forced.deps.join(', ')}: ${forced.reason}]` : ''}${studyNote}`);
    print(`started ${t.id} (attempt ${t.attempts})${ap.approach ? `, approach: ${ap.approach}` : ''}${forced ? ` (FORCED over open deps: ${forced.deps.join(', ')})` : ''}${sg.forced ? ` (FORCED without a complete layout study: ${sg.forced.missing.length} missing)` : sg.gated ? ` (zones ${sg.zones.join(', ')} ready)` : ''}`); break;
  }

  case 'done': {
    { const ue = cmdUsageError(); if (ue) { (ue.exit ? console.error : print)(ue.text); process.exit(ue.exit); } }
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    if (!args.summary || args.summary === true) { console.error('done needs --summary "what changed and how it was verified"'); process.exit(2); }
    const forced = checkDeps(b, t, 'done');
    const wasPartial = t.status === PARTIAL || (t.partial && !t.partial.closedAt);
    if (wasPartial) { t.partial = { ...t.partial, closedAt: nowISO(), closeSummary: String(args.summary) }; t.closed = nowISO(); }
    else { t.done = nowISO(); t.summary = String(args.summary); t.commit = git('rev-parse --short HEAD') || null; }
    t.status = 'done';
    saveBacklog(b);
    const st = loadState();
    saveState({ currentTask: null, lastTaskDone: t.id, tasksDoneSinceArtPass: (t.agent === 'art-director' ? 0 : (st.tasksDoneSinceArtPass || 0) + 1) });
    appendJournal(`${wasPartial ? `[${t.id}] partial closed: ${args.summary}` : `[${t.id}] done: ${t.summary}`}${forced ? ` [FORCED over open deps ${forced.deps.join(', ')}: ${forced.reason}]` : ''}`);
    print(wasPartial ? `done ${t.id} (partial closed)` : `done ${t.id}`);
    // P2-1078: one refine row per --refine, from this task (checked before the state opened, in cmdUsageError).
    const specs = refineSpecsFromArgv(process.argv.slice(2)).specs;
    if (specs.length) {
      let reg = loadRefine(); const added = [];
      for (const spec of specs) {
        const r = addRow(reg, { ...parseRowSpec(spec), source: 'self', from: t.id }, { at: nowISO() });
        if (r.error) { console.error(`done: ${r.error}`); process.exit(2); }
        reg = r.data; added.push(r.row);
      }
      const counts = saveRefine(reg);
      for (const row of added) { appendJournal(`refine ${row.id} added from ${t.id} [${row.sev}] ${row.system}: ${row.what}`); print(`refine ${row.id} added: ${rowLine(row)}`); }
      print(counts);
    }
    // P2-129: a finished follow-up does not close its partial by itself; the bar is judged, then the partial is closed.
    for (const pid of partialsWaitingOn(b, t.id)) print(`partial ${pid} waits on ${t.id}: if ${t.id} brought it to its bar, run task.mjs done ${pid} --summary "..."; else task.mjs partial ${pid} --reason "..." --followup <new id>`);
    landState();
    // Process registry (P2-142): reap what this task left running (its registered processes and orphan Godot, ffmpeg,
    // Remotion or Chromium runs of its checkout). Only proven leftovers of this task; --no-reap skips it.
    if (!args['no-reap']) {
      try { await (await import('./procs.mjs')).reap({ task: t.id, yes: true, quiet: false, statuses: { [t.id]: 'done' }, log: (l) => print(l) }); }
      catch (e) { print(`reap skipped: ${e.message}`); }
    }
    break;
  }

  case 'fail': {
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const reason = args.reason && args.reason !== true ? String(args.reason) : 'no reason given';
    t.notes = [...(t.notes || []), `attempt ${t.attempts || 1} failed: ${reason}`];
    // A partial that was restarted and failed again goes back to partial: its merged work and its debt stay (P2-129).
    t.status = t.partial && !t.partial.closedAt ? PARTIAL : (t.attempts || 1) >= 3 ? 'blocked' : 'todo';
    saveBacklog(b); saveState({ currentTask: null });
    appendJournal(`[${t.id}] ${t.status === 'blocked' ? 'BLOCKED after 3 attempts' : 'failed attempt ' + t.attempts}: ${reason}`);
    print(t.status === 'blocked' ? `${t.id} is now BLOCKED. Add a follow-up task that takes a different approach, then move on.` : `${t.id} back to ${t.status}`);
    break;
  }

  case 'block': case 'skip': {
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const reason = args.reason && args.reason !== true ? String(args.reason) : 'no reason given';
    t.status = cmd === 'block' ? 'blocked' : 'skipped';
    t.notes = [...(t.notes || []), `${t.status}: ${reason}`];
    saveBacklog(b); if (loadState().currentTask === t.id) saveState({ currentTask: null });
    appendJournal(`[${t.id}] ${t.status}: ${reason}`); print(`${t.id} ${t.status}`); break;
  }

  case 'partial': {
    // P2-129: a task merged below its bar. Status partial, with its reason and the follow-up that brings it to the bar.
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const str = (v) => (v && v !== true ? String(v) : null);
    const reason = str(args.reason);
    if (!reason) { console.error('partial <id> --reason "what is below the bar" --followup <id>'); process.exit(2); }
    const lane = str(args.lane);
    const chk = checkMark(b, t, { followup: str(args.followup), lane, legacy: !!args.legacy });
    if (chk.error) { console.error(chk.error); process.exit(2); }
    if (chk.overLimit.length && !args.force) {
      console.error(`lane ${chk.lane} already has an open partial: ${chk.overLimit.join(', ')}. One per lane: finish its follow-up first. A second one needs --force (recorded on the task).`);
      process.exit(1);
    }
    const was = t.status;
    t.status = PARTIAL;
    t.partial = { at: t.partial?.at && !t.partial.closedAt ? t.partial.at : nowISO(), reason, followup: str(args.followup), lane: chk.lane, ...(args.legacy ? { legacy: true } : {}), ...(chk.overLimit.length ? { forced: true } : {}) };
    if (str(args.summary)) t.summary = str(args.summary);
    if (was === 'doing') { t.done = nowISO(); t.commit = git('rev-parse --short HEAD') || null; }
    if (chk.overLimit.length) t.notes = [...(t.notes || []), `partial over the lane limit (--force), lane ${chk.lane} already had ${chk.overLimit.join(', ')}`];
    saveBacklog(b);
    if (loadState().currentTask === t.id) saveState({ currentTask: null });
    appendJournal(`[${t.id}] partial${args.legacy ? ' (legacy)' : ''}: ${reason} (follow-up ${t.partial.followup}, lane ${chk.lane})`);
    print(`${t.id} partial, follow-up ${t.partial.followup}, lane ${chk.lane}${args.legacy ? ', legacy (shown as debt, gates the phase, not counted against the lane)' : chk.chainOf.length ? `, continues the chain of ${chk.chainOf.join(', ')}` : ''}${chk.overLimit.length ? ' (FORCED over the lane limit)' : ''}`);
    break;
  }

  case 'deps-report': {
    // P2-130: tasks closed while a dependency was open (the P2-021 problem), and tasks forced with --force-deps.
    const b = loadBacklog();
    const rows = doneWithOpenDeps(b);
    print(rows.length ? `Closed with open dependencies: ${rows.length}\n${rows.map((r) => `  ${r.id} [${r.status}${r.closed ? ' ' + r.closed : ''}]${r.forced ? ' FORCED' : ''} ${r.title}\n      open then: ${r.open.map((o) => `${o.id} (${o.why})`).join(', ')}`).join('\n')}` : 'No task was closed with open dependencies.');
    const fl = forcedList(b);
    if (fl.length) print(`Forced with --force-deps: ${fl.length}\n${fl.map((f) => `  ${f.id} ${f.forced.map((x) => `${x.cmd} ${x.at.slice(0, 10)} over ${x.deps.join(', ')}: ${x.reason}`).join('; ')}`).join('\n')}`);
    break;
  }

  case 'partials': {
    const b = loadBacklog();
    const debt = debtList(b);
    print(debt.length ? `Debt: ${debt.length} open partial(s)\n${debt.map((d) => `  ${debtLine(d)}\n      ${d.title}\n      why: ${d.reason}`).join('\n')}` : 'No open partials.');
    if (args.all) {
      const closed = b.tasks.filter((t) => t.partial?.closedAt);
      print(closed.length ? `Closed partials:\n${closed.map((t) => `  ${t.id} closed ${t.partial.closedAt.slice(0, 10)}: ${t.partial.closeSummary || ''}`).join('\n')}` : 'No closed partials.');
    }
    break;
  }

  case 'tag': {
    // Lane and look-work flags for the partial limit (P2-129); without them both are inferred from the title (partials.mjs).
    { const ue = cmdUsageError(); if (ue) { (ue.exit ? console.error : print)(ue.text); process.exit(ue.exit); } }
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const str = (v) => (v && v !== true ? String(v) : null);
    const lane = str(args.lane); const look = str(args.look);
    if (!lane && !look) { console.error(`tag: which lane or look?\n${cmdUsage('tag')}`); process.exit(2); }
    if (lane) {
      if (lane === 'auto') delete t.lane; else if (LANES.includes(lane)) t.lane = lane;
      else { console.error(`unknown lane ${lane} (lanes: ${LANES.join(', ')}, auto)`); process.exit(2); }
    }
    if (look) {
      const v = { yes: true, no: false, auto: null }[look];
      if (v === undefined) { console.error('--look yes|no|auto'); process.exit(2); }
      if (v === null) delete t.look; else t.look = v;
    }
    saveBacklog(b);
    appendJournal(`[${t.id}] tagged: lane ${t.lane ?? 'auto'}, look ${t.look ?? 'auto'}`);
    print(`${t.id}: lane ${laneOf(t)}${t.lane ? '' : ' (inferred)'}, look work ${isLookWork(t) ? 'yes' : 'no'}${typeof t.look === 'boolean' ? '' : ' (inferred)'}`);
    break;
  }

  case 'unblock': {
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    t.status = 'todo'; t.attempts = 0;
    if (args.note && args.note !== true) t.notes = [...(t.notes || []), `unblocked: ${args.note}`];
    saveBacklog(b); appendJournal(`[${t.id}] unblocked${args.note ? ': ' + args.note : ''}`); print(`${t.id} todo`); break;
  }

  case 'model': {
    // Tag a task with the model tier the orchestrator spawns it on (CLAUDE.md "Fable tier"): task.mjs model <id> fable|none
    const b = loadBacklog(); const t = taskById(b, args._[1]); const m = args._[2];
    if (!m) { console.error('model <id> <fable|opus|sonnet|none>'); process.exit(2); }
    if (m === 'none') delete t.model; else t.model = String(m);
    saveBacklog(b); appendJournal(`[${t.id}] model: ${m}`); print(`${t.id} model ${m}`); break;
  }

  case 'note': {
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    t.notes = [...(t.notes || []), args._.slice(2).join(' ')]; saveBacklog(b); print('noted'); break;
  }

  case 'edit': {
    // Planner REPLAN: change an open task's title, desc or acceptance criteria without hand-editing backlog.json.
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    if (t.status === 'done' || t.status === 'skipped') { console.error(`${t.id} is ${t.status}; add a new task instead`); process.exit(2); }
    const str = (v) => (v && v !== true ? String(v) : null);
    const changed = [];
    if (str(args.title)) { t.title = str(args.title); changed.push('title'); }
    if (str(args.desc)) { t.desc = str(args.desc); changed.push('desc'); }
    if (str(args['desc-append'])) { t.desc = `${t.desc || ''}${t.desc ? ' ' : ''}${str(args['desc-append'])}`; changed.push('desc+'); }
    if (str(args.accept)) { t.accept = splitList(args.accept, /\|/); changed.push('accept'); }
    if (str(args['accept-add'])) { t.accept = [...(t.accept || []), ...splitList(args['accept-add'], /\|/)]; changed.push('accept+'); }
    if (str(args.type)) {
      const tpl = loadTemplates();
      if (!tpl.types.includes(str(args.type))) { console.error(`unknown --type ${args.type} (types: ${tpl.types.join(', ')})`); process.exit(2); }
      t.type = str(args.type);
      const r = appendTemplate(tpl, t.type, t, { rules: loadRules(), backlog: b });
      t.accept = r.accept; changed.push(`type ${t.type} (+${r.added.length} lines)`);
    }
    if (!changed.length) { console.error('edit needs --title, --desc, --desc-append, --accept, --accept-add or --type'); process.exit(2); }
    saveBacklog(b); appendJournal(`[${t.id}] edited: ${changed.join(', ')}`); print(`${t.id} edited: ${changed.join(', ')}`); break;
  }

  case 'deps': {
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    const add = splitList(args.add, /,/); const rem = new Set(splitList(args.remove, /,/));
    for (const d of add) { if (d === t.id) { console.error('a task cannot depend on itself'); process.exit(2); } taskById(b, d); }
    t.deps = [...new Set([...(t.deps || []), ...add])].filter((d) => !rem.has(d));
    saveBacklog(b); appendJournal(`[${t.id}] deps now: ${t.deps.join(', ') || '-'}`); print(`${t.id} deps: ${t.deps.join(', ') || '-'}`); break;
  }

  case 'planned': {
    // The planner runs this at the end of PLAN_PHASE <P>.
    const b = loadBacklog(); const ph = b.phases.find((p) => p.id === args._[1]);
    if (!ph) { console.error(`Unknown phase ${args._[1]}`); process.exit(2); }
    ph.planned = true; saveBacklog(b); appendJournal(`phase ${ph.id} planned`); print(`phase ${ph.id} planned`); break;
  }

  case 'order': {
    // Set an explicit order among same-phase, same-priority tasks: task.mjs order P2-101,P2-102,... (lower comes first).
    const b = loadBacklog(); const ids = splitList(args._[1], /,/);
    ids.forEach((id, i) => { taskById(b, id).order = (i + 1) * 10; });
    saveBacklog(b); appendJournal(`order set: ${ids.join(', ')}`); print(`order set for ${ids.length} tasks`); break;
  }

  case 'move': {
    // Move an open task to another phase and/or change its priority; the id stays so deps and notes keep pointing at it.
    const b = loadBacklog(); const t = taskById(b, args._[1]);
    if (t.status === 'done' || t.status === 'skipped') { console.error(`${t.id} is ${t.status}; only open tasks move`); process.exit(2); }
    const ph = args.phase && args.phase !== true ? String(args.phase) : t.phase;
    if (phaseIndex(b, ph) < 0) { console.error(`Unknown phase ${ph}`); process.exit(2); }
    const from = t.phase; t.phase = ph;
    if (args.priority) t.priority = parseInt(args.priority, 10);
    if (t.status === 'doing') t.status = 'todo';
    saveBacklog(b); appendJournal(`[${t.id}] moved ${from} -> ${ph}, priority ${t.priority}`); print(`${t.id} moved ${from} -> ${ph}, priority ${t.priority}`); break;
  }

  case 'add': {
    // P2-480: a wrong flag prints the add usage line and exits 2 (it used to be ignored)
    const ADD_FLAGS = ['_', 'phase', 'title', 'desc', 'accept', 'deps', 'type', 'agent', 'priority', 'kind', 'model'];
    const bad = Object.keys(args).filter((k) => !ADD_FLAGS.includes(k));
    if (bad.length) { console.error(`add: unknown flag --${bad.join(', --')}\n${cmdUsage('add')}`); process.exit(2); }
    const b = loadBacklog();
    const phase = args.phase && args.phase !== true ? String(args.phase) : activePhase(b)?.id;
    if (!phase || phaseIndex(b, phase) < 0) { console.error(`Unknown phase ${phase}`); process.exit(2); }
    if (!args.title || args.title === true) { console.error('add needs --title'); process.exit(2); }
    const r = makeTask(b, {
      phase, title: String(args.title), desc: args.desc && args.desc !== true ? String(args.desc) : '',
      accept: splitList(args.accept, /\|/), deps: splitList(args.deps, /,/), agent: args.agent && args.agent !== true ? String(args.agent) : 'builder',
      priority: args.priority ? parseInt(args.priority, 10) : 3, kind: args.kind && args.kind !== true ? String(args.kind) : 'feature',
      model: args.model && args.model !== true ? String(args.model) : null,
    }, args.type);
    if (r.error) { console.error(r.error); process.exit(2); }
    const t = r.t;
    saveBacklog(b); appendJournal(`[${t.id}] added: ${t.title} (type ${t.type})`); print(`added ${t.id} (type ${t.type}, ${r.added.length} template lines)`); break;
  }

  case 'add-json': {
    const b = loadBacklog();
    const list = readJSON(path.resolve(process.cwd(), args._[1]));
    const items = Array.isArray(list) ? list : list.tasks;
    const added = [];
    const tpl = loadTemplates(); const rules = loadRules();
    const localIds = {}; // allow deps that reference earlier items by "#n" (1-based index in this file)
    items.forEach((it, i) => {
      const phase = it.phase || activePhase(b)?.id;
      if (phaseIndex(b, phase) < 0) { console.error(`Unknown phase ${phase} in item ${i + 1}`); process.exit(2); }
      const deps = (it.deps || []).map((d) => localIds[d] || d);
      const r = makeTask(b, { phase, title: it.title, desc: it.desc, accept: it.accept, deps, agent: it.agent, priority: it.priority, kind: it.kind, model: it.model }, it.type, tpl, rules);
      if (r.error) { console.error(`item ${i + 1} (${it.title}): ${r.error}`); process.exit(2); }
      localIds[`#${i + 1}`] = r.t.id; added.push(r.t.id);
    });
    saveBacklog(b); appendJournal(`added ${added.length} tasks: ${added.join(', ')}`); print(`added ${added.length}: ${added.join(', ')}`); break;
  }

  case 'phase-add': {
    const b = loadBacklog();
    if (!args.id || !args.name) { console.error('phase-add needs --id and --name'); process.exit(2); }
    const p = { id: String(args.id), name: String(args.name), goal: args.goal ? String(args.goal) : '', exit: splitList(args.exit, /\|/), milestones: splitList(args.milestones, /,/), status: 'planned', playtest: [] };
    const after = args.after ? phaseIndex(b, String(args.after)) : b.phases.length - 1;
    b.phases.splice(after + 1, 0, p); saveBacklog(b); appendJournal(`phase added: ${p.id} ${p.name}`); print(`phase ${p.id} added`); break;
  }

  case 'phase-edit': {
    // Planner REPLAN (P2-097): change a phase's name, goal, exit lines or planned flag without hand-editing backlog.json.
    const b = loadBacklog(); const pid = args._[1]; const p = b.phases.find((x) => x.id === pid);
    if (!p) { console.error(`No phase ${pid}`); process.exit(2); }
    if (p.status === 'done') { console.error(`phase ${pid} is done; add a new phase instead`); process.exit(2); }
    const str = (v) => (v && v !== true ? String(v) : null);
    let planned = null;
    if ('planned' in args) {
      planned = args.planned === true ? undefined : { true: true, false: false }[String(args.planned)]; // a bare --planned is refused
      if (planned === undefined) { console.error('phase-edit --planned needs false or true'); process.exit(2); }
    }
    const changed = [];
    if (str(args.name)) { p.name = str(args.name); changed.push('name'); }
    if (str(args.goal)) { p.goal = str(args.goal); changed.push('goal'); }
    if (str(args.exit)) { p.exit = splitList(args.exit, /\|/); changed.push('exit'); }
    if (str(args['exit-add'])) { p.exit = [...(p.exit || []), ...splitList(args['exit-add'], /\|/)]; changed.push('exit+'); }
    if (planned !== null) { p.planned = planned; changed.push(`planned ${planned}`); }
    if (!changed.length) { console.error('phase-edit needs --name, --goal, --exit, --exit-add or --planned'); process.exit(2); }
    saveBacklog(b); appendJournal(`phase ${pid} edited: ${changed.join(', ')}`); print(`phase ${pid} edited: ${changed.join(', ')}`); break;
  }

  case 'phase-done': {
    const b = loadBacklog(); const pid = args._[1]; const p = b.phases.find((x) => x.id === pid);
    if (!p) { console.error(`No phase ${pid}`); process.exit(2); }
    const open = b.tasks.filter((t) => t.phase === pid && !DONEISH.has(t.status));
    if (open.length) { console.error(`Phase ${pid} still has open tasks: ${open.map((t) => `${t.id}${t.status === PARTIAL ? ' (partial)' : ''}`).join(', ')}`); process.exit(1); }
    p.status = 'done'; p.doneAt = nowISO();
    const nxt = b.phases.find((x) => x.status !== 'done'); if (nxt) nxt.status = 'active';
    saveBacklog(b); appendJournal(`PHASE ${pid} DONE: ${p.name}${nxt ? '. Next: ' + nxt.id + ' ' + nxt.name : ''}`);
    print(`phase ${pid} done${nxt ? '; active: ' + nxt.id : '; all phases done'}`); break;
  }

  case 'playtest': {
    const b = loadBacklog(); const p = b.phases.find((x) => x.id === args._[1]);
    if (!p) { console.error('No such phase'); process.exit(2); }
    p.playtest = splitList(args._.slice(2).join(' '), /\|/); saveBacklog(b); print(`playtest checklist set for ${p.id} (${p.playtest.length} items)`); break;
  }

  case 'inbox': {
    const msgs = args.all ? readJSONL(PATHS.inbox) : unackedInbox();
    if (!msgs.length) { print('No unacknowledged mentor messages.'); break; }
    print(msgs.map((m) => `[${m.id}] ${m.ts} (${m.source || 'dashboard'})\n${m.text}`).join('\n\n'));
    print(`\nFor each: triage it (${TRIAGE_KINDS.join(', ')}), act, then: task.mjs inbox-ack <id> --reply "one line" --triage <kind> [kind flags] (task.mjs inbox-ack --help)`);
    break;
  }

  case 'inbox-add': {
    const text = args._.slice(1).join(' ').trim();
    if (!text) { console.error('inbox-add needs text'); process.exit(2); }
    const id = `m${Date.now().toString(36)}`;
    appendJSONL(PATHS.inbox, { id, ts: nowISO(), text, source: args.source && args.source !== true ? String(args.source) : 'terminal' });
    print(`recorded ${id}`); break;
  }

  case 'promise': {
    // P2-132: promises made in replies, tracked until true.
    const sub = args._[1] || 'list';
    const data = loadPromises();
    if (sub === 'add') {
      const r = addPromise(data, { text: args._.slice(2).join(' '), by: args.by, msg: args.msg, since: args.at, at: nowISO() });
      if (r.error) { console.error(r.error); process.exit(2); }
      savePromises(r.data);
      appendJournal(`promise ${r.promise.id} added (by ${r.promise.by.join(', ')}): ${r.promise.text}`);
      print(`${r.promise.id} added, made true by ${r.promise.by.join(', ')}`);
    } else if (sub === 'kept') {
      const id = args._[2];
      if (!id) { console.error('promise kept <id> [--note "..."] [--force]'); process.exit(2); }
      const r = keepPromise(data, loadBacklog(), id, { note: args.note, at: nowISO(), force: !!args.force });
      if (r.error) { console.error(r.error); process.exit(1); }
      savePromises(r.data);
      appendJournal(`promise ${id} kept${r.promise.kept.forced ? ' (FORCED while tasks were open)' : ''}${r.promise.kept.note ? `: ${r.promise.kept.note}` : ''}`);
      print(`${id} kept`);
    } else if (sub === 'list') {
      const b = loadBacklog();
      const open = openPromises(data, b);
      print(open.length ? `Promises not yet true: ${open.length}\n${open.map((p) => `  ${p.id} (${p.ageDays} d) ${p.text}\n      made true by: ${p.tasks.map((t) => `${t.id} ${t.status}`).join(', ')}${p.ready ? '  (every task done: confirm with promise kept)' : ''}${p.msg ? `  [message ${p.msg}]` : ''}`).join('\n')}` : 'No open promises.');
      if (args.all) {
        const kept = promisesOf(data).filter((p) => p.kept);
        print(kept.length ? `Kept:\n${kept.map((p) => `  ${p.id} kept ${p.kept.at.slice(0, 10)}: ${p.text}${p.kept.note ? ` (${p.kept.note})` : ''}`).join('\n')}` : 'None kept yet.');
      }
    } else { console.error(`promise: unknown subcommand ${sub} (add, list, kept)`); process.exit(2); }
    break;
  }

  case 'inbox-ack': {
    // P2-134: every note from inboxTriageFrom on is triaged (harness/bin/triage.mjs): broken, known, newclass, direction or
    // answer. Everything is checked first; the backlog, rules.json, the ledger and replan.json are written only when it passes.
    const id = args._[1];
    if (args.help === true || id === '--help') { print(ACK_USAGE); break; }
    const unknown = unknownAckFlags(args);
    if (unknown.length || args._.length > 2) { console.error(`inbox-ack: unknown ${[...unknown, ...args._.slice(2).map(String)].join(' ')}\n${ACK_USAGE}`); process.exit(2); }
    if (!id || !args.reply || args.reply === true) { console.error(ACK_USAGE); process.exit(2); }
    // P2-221: only an open inbox message can be acknowledged (a typo or an already acked id writes nothing).
    const open = unackedInbox(); const openIds = open.map((m) => m.id);
    if (!openIds.includes(id)) { console.error(`inbox-ack ${id} refused: not an open inbox message. Open ids: ${openIds.length ? openIds.join(', ') : '(none)'}`); process.exit(1); }
    const msg = open.find((m) => m.id === id);
    // P2-132: a reply that promises a standing behaviour must be on the promises list.
    const refusal = ackRefusal(loadPromises(), String(args.reply), { promise: args.promise, noPromise: args['no-promise'] });
    if (refusal) { console.error(`inbox-ack ${id} refused: ${refusal}`); process.exit(1); }
    const b = loadBacklog();
    const ledgerFile = H('data', 'benchmark_complaints.json'); const rulesFile = H('data', 'rules.json');
    const ledger = readJSON(ledgerFile, { complaints: [] }); const rules = readJSON(rulesFile, { rules: [], classes: {} }); const replan = loadReplan();
    const from = config().inboxTriageFrom || TRIAGE_FROM;
    // tools/ may be missing in a scratch copy of harness/bin; only `known` needs the ledger classes.
    const classes = await import('../../tools/benchmark/ledger.mjs').then((m) => m.LEDGER_CLASSES, () => []);
    const plan = planTriage({ kind: args.triage, args, msg, backlog: b, ledger, rules, replan, classes, now: nowISO(), phase: activePhase(b)?.id || 'P2', required: triageRequired(msg, from), from });
    if (plan.error) { console.error(`inbox-ack ${id} refused: ${plan.error}`); process.exit(1); }
    const made = {};
    for (const d of plan.tasks) {
      const r = makeTask(b, { ...d.fields, deps: d.depKeys.map((k) => made[k].id) }, d.type);
      if (r.error) { console.error(`inbox-ack ${id} refused: ${d.key} task: ${r.error}${d.key === 'fix' ? ' (pass --fix-type)' : d.key === 'bug' ? ' (pass --type)' : ''}`); process.exit(1); }
      made[d.key] = r.t;
    }
    const newIds = plan.tasks.map((d) => made[d.key].id);
    const out = [];
    if (newIds.length) { saveBacklog(b); for (const k of Object.keys(made)) { appendJournal(`[${made[k].id}] added from note ${id} (triage ${plan.kind}): ${made[k].title}`); out.push(`added ${made[k].id} (${k}, priority ${made[k].priority}${made[k].deps.length ? `, after ${made[k].deps.join(', ')}` : ''}): ${made[k].title}`); } }
    if (plan.rule) {
      plan.rule.task = made.check.id;
      if (plan.newClass) rules.classes = { ...(rules.classes || {}), [plan.newClass.id]: plan.newClass.text };
      rules.rules.push(plan.rule); rules.updated = nowISO().slice(0, 10);
      fs.writeFileSync(rulesFile, stringifyRegistry(rules));
      out.push(`rule ${plan.rule.id} (pending ${made.check.id}${plan.newClass ? `, new class ${plan.newClass.id}` : ''}) written to harness/data/rules.json: commit it`);
    }
    if (plan.evidence) {
      ledger.evidence = [...(ledger.evidence || []), plan.evidence];
      writeJSON(ledgerFile, ledger);
      out.push(`evidence on ledger class ${plan.evidence.class} written to harness/data/benchmark_complaints.json: commit it`);
    }
    if (plan.replan) {
      replan.items = [...(replan.items || []), plan.replan]; writeJSON(PATHS.replan, replan);
      appendJournal(`replan ${plan.replan.id} from note ${id}: ${plan.replan.status === 'open' ? 'open' : `applied: ${plan.replan.done.note}`}`);
      out.push(plan.replan.status === 'open' ? `replan ${plan.replan.id} open: next prints REPLAN at the next task boundary` : `replan ${plan.replan.id} applied at once`);
    }
    const promises = args.promise && args.promise !== true ? splitBy(args.promise) : [];
    const triage = plan.record ? { ...plan.record, ...(newIds.length ? { tasks: newIds } : {}) } : null;
    appendJSONL(PATHS.inboxAcks, { id, ts: nowISO(), reply: String(args.reply), tasks: [...new Set([...splitList(args.tasks, /,/), ...newIds])], ...(triage ? { triage } : {}), ...(promises.length ? { promises } : {}), ...(args['no-promise'] && args['no-promise'] !== true ? { noPromise: String(args['no-promise']) } : {}) });
    appendJournal(`mentor message ${id} handled${triage ? ` (triage ${triage.kind})` : ' (before triage)'}: ${args.reply}`);
    print([`acknowledged ${id}${triage ? ` as ${triage.kind}: ${TRIAGE[triage.kind]}` : ' (a note from before triage)'}`, ...out].join('\n')); break;
  }

  case 'refine': {
    // P2-1078: the refine register (refine_lib.mjs). Usage errors exit before the state opens (readOnlyCmd).
    { const ue = refineUsageError(args); if (ue) { (ue.exit ? console.error : print)(ue.text); process.exit(ue.exit); } }
    const sub = args._[1];
    const reg = loadRefine();
    const str = (k) => (args[k] === undefined || args[k] === true ? '' : String(args[k]));
    if (sub === 'list') {
      const rows = listRows(reg, { system: str('system'), sev: str('sev'), cls: str('class'), all: !!args.all });
      if (args.json) print(JSON.stringify(rows, null, 2));
      else print(rows.length ? `${rows.length} ${args.all ? '' : 'open '}row${rows.length === 1 ? '' : 's'}\n${rows.map((r) => `  ${rowLine(r)}`).join('\n')}` : 'No rows match.');
    } else if (sub === 'classes') {
      print(args.json ? JSON.stringify(classesDue(reg), null, 2) : classesText(reg));
    } else if (sub === 'add') {
      const spec = args._[2] !== undefined ? parseRowSpec(args._[2]) : { sev: str('sev'), system: str('system'), class: '', where: str('where'), what: str('what') };
      if (spec.error) { console.error(`refine add: ${spec.error}\n${REFINE_USAGE}`); process.exit(2); }
      if (args._[2] !== undefined && ['sev', 'system', 'where', 'what'].some((k) => args[k] !== undefined)) { console.error(`refine add: give the row as "sev|system|where|what" or as flags, not both\n${REFINE_USAGE}`); process.exit(2); }
      const msg = str('msg');
      const r = addRow(reg, { ...spec, class: str('class') || spec.class, source: str('source') || (msg ? 'owner' : 'self'), from: [str('from'), msg].filter(Boolean).join(', ') }, { at: nowISO() });
      if (r.error) { console.error(`refine add: ${r.error}\n${REFINE_USAGE}`); process.exit(2); }
      const counts = saveRefine(r.data);
      appendJournal(`refine ${r.row.id} added [${r.row.sev}] ${r.row.system}: ${r.row.what}${r.row.from ? ` (from ${r.row.from})` : ''}`);
      print(`${r.row.id} added: ${rowLine(r.row)}\n${counts}`);
    } else if (sub === 'close') {
      const r = closeRow(reg, args._[2], { by: str('by'), note: str('note'), at: nowISO() });
      if (r.error) { console.error(`refine close: ${r.error}`); process.exit(r.error.startsWith('no refine row') ? 2 : 1); }
      const counts = saveRefine(r.data);
      appendJournal(`refine ${r.row.id} closed by ${r.row.closed.by}${r.row.closed.note ? `: ${r.row.closed.note}` : ''}`);
      print(`${r.row.id} closed by ${r.row.closed.by}\n${counts}`);
    } else if (sub === 'page') {
      print(saveRefine(reg));
    } else if (sub === 'import') {
      const file = path.resolve(String(args._[2]));
      if (!fs.existsSync(file)) { console.error(`refine import: no file ${args._[2]}`); process.exit(2); }
      const r = importRows(reg, parsePage(fs.readFileSync(file, 'utf8')));
      const counts = saveRefine(r.data);
      if (r.added.length) appendJournal(`refine import from ${path.basename(file)}: ${r.added.map((x) => x.id).join(', ')}`);
      print(`imported ${r.added.length} row${r.added.length === 1 ? '' : 's'}${r.added.length ? ` (${r.added.map((x) => x.id).join(', ')})` : ''}\n${counts}`);
    }
    break;
  }

  case 'replan': {
    // P2-134: replan items, owner notes triaged as direction. The planner closes each one at the task boundary.
    const sub = args._[1] || 'list';
    const data = loadReplan();
    if (sub === 'list') {
      const items = args.all ? data.items || [] : openReplan(data);
      print(items.length ? items.map((i) => `${i.id} [${i.status}] note ${i.msg}, ${String(i.at).slice(0, 10)}: ${i.text}${i.done ? `\n    ${i.done.by} ${String(i.done.at).slice(0, 10)}: ${i.done.note}${i.done.tasks ? ` (${i.done.tasks.join(', ')})` : ''}` : ''}`).join('\n') : (args.all ? 'No replan items.' : 'No open replan items.'));
    } else if (sub === 'done') {
      const r = closeReplan(data, args._[2], { note: args.note && args.note !== true ? String(args.note) : null, tasks: splitList(args.tasks, /,/), at: nowISO() });
      if (r.error) { console.error(r.error); process.exit(r.error.startsWith('no replan') ? 2 : 1); }
      writeJSON(PATHS.replan, r.data); appendJournal(`replan ${r.item.id} done: ${r.item.done.note}`); print(`${r.item.id} done`);
    } else { console.error('replan [list [--all]] | replan done <RP-n> --note "what the plan changed" [--tasks ids]'); process.exit(2); }
    break;
  }

  case 'signoff': case 'archsignoff': case 'designsignoff': {
    // Phase 0 ends only with the owner's explicit sign-offs (style, architecture, game design). Record his words verbatim.
    const so = signoffByCommand(cmd);
    const quote = args._.slice(1).join(' ').trim();
    if (!quote) { console.error(`${cmd} "<the owner's exact words>"`); process.exit(2); }
    saveState({ [so.stateKey]: { at: nowISO(), quote } });
    fs.appendFileSync(PATHS.decisions, `\n## ${nowISO().slice(0, 10)}: ${so.record} by ${config().owner}\nQuote: "${quote}"\nSee ${so.see}\n`);
    appendJournal(`${so.label.toLowerCase()} sign-off recorded: ${quote}`); print(`${so.label.toLowerCase()} sign-off recorded`); break;
  }

  case 'stages': {
    const sp = stagePanels(loadStages(H('data', 'stages.json')), loadBacklog().tasks || [], loadState());
    if (!sp.all.length) { print('No stages (harness/data/stages.json).'); break; }
    for (const s of sp.all) print(`${s.id}: ${s.state}${s === sp.current ? ' (Overview panel)' : ''}, ${s.open} of ${s.total} tasks open${s.missing.length ? `, missing ${s.missing.join(' ')}` : ''}${s.needsSignoff ? `, sign-off ${s.signed ? `recorded ${String(s.signedAt).slice(0, 10)}` : 'not yet'}` : ''}`);
    break;
  }

  case 'stagesignoff': {
    // The owner's sign-off of a stage (P2-223): the grey test is signed with the final map. Recorded under the stage's `signoff` key in state.json.
    const stages = loadStages(H('data', 'stages.json'));
    const id = args._[1]; const quote = args._.slice(2).join(' ').trim();
    const usage = `stagesignoff <stage id: ${stages.filter((s) => s.signoff).map((s) => s.id).join(' | ') || 'none'}> "<the owner's exact words>"`;
    const stage = stages.find((s) => s.id === id);
    if (!id || !quote) { console.error(usage); process.exit(2); }
    if (!stage || !stage.signoff) { console.error(`stagesignoff: ${stage ? `stage ${id} has no sign-off key` : `no stage ${id}`}\n${usage}`); process.exit(2); }
    saveState({ [stage.signoff]: { at: nowISO(), quote } });
    fs.appendFileSync(PATHS.decisions, `\n## ${nowISO().slice(0, 10)}: ${stage.label} signed off by ${config().owner}\nQuote: "${quote}"\nSee harness/data/stages.json (stage ${id}).\n`);
    appendJournal(`${stage.label.toLowerCase()} sign-off recorded: ${quote}`); print(`${stage.label.toLowerCase()} sign-off recorded`); break;
  }

  case 'phase-flag': {
    // Turns a sign-off requirement on (or off) for a phase. backlog.json is written only here, never by hand.
    const b = loadBacklog(); const pid = args._[1]; const flag = args._[2];
    const p = b.phases.find((x) => x.id === pid);
    if (!p) { console.error(`No phase ${pid}`); process.exit(2); }
    if (!PHASE_FLAGS.includes(flag)) { console.error(`phase-flag <P> <${PHASE_FLAGS.join('|')}> [off]`); process.exit(2); }
    const off = args._[3] === 'off';
    if (off) delete p[flag]; else p[flag] = true;
    // The design sign-off flag brings its exit line (once); --exit-add adds any other line for any flag.
    // --exit-add repeats (joined with '|' by parseArgs), so it is split here; each line is added once.
    const lines = args['exit-add'] && args['exit-add'] !== true ? splitList(args['exit-add'], /\|/) : (flag === 'designSignoff' && !off ? [DESIGN_EXIT] : []);
    for (const line of lines) if (!(p.exit || []).includes(line)) p.exit = [...(p.exit || []), line];
    saveBacklog(b); appendJournal(`phase ${pid}: ${flag} ${off ? 'off' : 'on'}`); print(`phase ${pid} ${flag} ${off ? 'off' : 'on'}`); break;
  }

  case 'milestone': case 'mission': {
    const [_, mid, status] = args._;
    const allowed = ['planned', 'building', 'playable', 'polished'];
    if (!mid || !allowed.includes(status)) { console.error(`milestone <ID> <${allowed.join('|')}>`); process.exit(2); }
    const ms = readJSON(PATHS.milestoneStatus, {});
    ms[mid] = { ...(ms[mid] || {}), status, updated: nowISO(), ...(args.note && args.note !== true ? { note: String(args.note) } : {}) };
    writeJSON(PATHS.milestoneStatus, ms); print(`${mid} -> ${status}`); break;
  }

  case 'gate': {
    const b = loadBacklog();
    if (args.final) {
      const reasons = [];
      const notDone = b.phases.filter((p) => p.status !== 'done');
      if (notDone.length) reasons.push(`Phases not done: ${notDone.map((p) => p.id).join(', ')}`);
      const blocked = b.tasks.filter((t) => t.status === 'blocked');
      if (blocked.length) reasons.push(`Blocked tasks: ${blocked.map((t) => t.id).join(', ')}`);
      const open = b.tasks.filter((t) => !DONEISH.has(t.status) && t.status !== PARTIAL);
      if (open.length) reasons.push(`Open tasks: ${open.length}`);
      const pr = partialGateReason(b, b.tasks); if (pr) reasons.push(pr);
      reasons.push(...checkReport(requiredMilestones(loadMilestones(), scriptIds()), 'Final'));
      reasons.push(...signoffFinalReasons(b.phases, loadState()));
      if (reasons.length) { print('GATE NOT PASSED (final)\n' + reasons.map((r) => `  - ${r}`).join('\n')); process.exitCode = 1; }
      else print('ALL GATES PASSED');
      break;
    }
    const pid = args._[1]; const p = b.phases.find((x) => x.id === pid);
    if (!p) { console.error('gate <P> or gate --final'); process.exit(2); }
    const reasons = [];
    const upTo = b.tasks.filter((t) => phaseIndex(b, t.phase) <= phaseIndex(b, pid));
    const open = upTo.filter((t) => !DONEISH.has(t.status) && t.status !== PARTIAL);
    if (open.length) reasons.push(`Open tasks: ${open.map((t) => `${t.id}[${t.status}]`).join(', ')}`);
    // P2-129: a partial is open debt; the gate fails until each is closed.
    const pr = partialGateReason(b, upTo); if (pr) reasons.push(pr);
    reasons.push(...signoffPhaseReasons(p, loadState()));
    const g = gatePath(pid, milestoneIdsInPhase(b, p));
    reasons.push(...g.reasons);
    if (reasons.length) { print(`GATE ${pid} NOT PASSED\n${g.info.join('\n')}\n` + reasons.map((r) => `  - ${r}`).join('\n')); process.exitCode = 1; }
    else print(`GATE ${pid} PASSED ${g.via}\n${g.info.join('\n')}\n-> now: task.mjs playtest ${pid} "..."; task.mjs phase-done ${pid}; git tag phase-${pid}`);
    break;
  }

  case 'log': { appendJournal(args._.slice(1).join(' ')); print('logged'); break; }

  default: console.error(`Unknown command ${cmd}\n`); print(HELP); process.exit(2);
}
