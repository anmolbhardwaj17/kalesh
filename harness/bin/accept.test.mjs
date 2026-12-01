// Tests for the acceptance templates (P2-131): accept_lib.mjs, task.mjs add/add-json/edit --type, apply_templates.mjs,
// accept_check.mjs and the travel budget of the mission template. CLI runs use a scratch root (HARNESS_ROOT,
// HARNESS_STATE=local), so the real state is never touched.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadTemplates, loadRules, guessType, linesFor, missingLines, appendTemplate, typeForNewTask, hardenable, offenders, baseText, pendingTask, templateLines, renderLine, MAX_TEMPLATE_LINES } from './accept_lib.mjs';
import { checkMission, journeyOverflow, budgetOf, checkTasks, DEFAULT_BUDGET } from './travel_budget.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = (n) => path.join(HERE, n);
const tpl = loadTemplates();
const rules = loadRules();
const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });
const ctx = { rules, backlog: { tasks: [] } };

describe('templates file', () => {
  it('has lines for every type, no em dashes, and every rule and task reference resolves', () => {
    for (const ty of tpl.types) expect(Array.isArray(tpl.lines[ty]), ty).toBe(true);
    const all = [...tpl.common, ...Object.values(tpl.lines).flat(), ...tpl.bug_lines];
    const ids = new Set();
    for (const l of all) {
      expect(l.text).not.toContain('—');
      expect(() => new RegExp(l.covers || 'x', 'i')).not.toThrow();
      if (l.rule) expect(rules.rules.some((r) => r.id === l.rule), `${l.id} rule ${l.rule}`).toBe(true);
      if (l.task) expect(l.task).toMatch(/^P\d+-\d+$/);
      expect(ids.has(l.id), `line id ${l.id} twice`).toBe(false);
      ids.add(l.id);
    }
  });
});

describe('type guess and add rules', () => {
  it('guesses the type from agent, kind and title', () => {
    const g = (title, extra) => guessType(task('P2-900', title, extra)).type;
    expect(g('Area pass: ITO with Pragati Maidan')).toBe('area');
    expect(g('M01: Train at 6:10 (Driver)')).toBe('mission');
    expect(g('Reel preflight 1: rhythm')).toBe('reel');
    expect(g('Grey test 2: road heights')).toBe('map');
    expect(g('task.mjs partial state')).toBe('tooling');
    expect(g('Fix a thing', { kind: 'bug' })).toBe('bug');
    expect(g('Plan phase P3', { agent: 'planner' })).toBe('planner');
    expect(g('Golden street props 1 to 15 as real meshes')).toBe('prop');
    expect(g('Vehicles round 3: heavy vehicles detail')).toBe('vehicle');
    expect(g('India Gate and far landmarks: last gaps')).toBe('landmark');
    expect(g('Whatever', { type: 'audit' })).toBe('audit');
  });

  it('refuses a look, area, landmark or prop task without a type; others take the guess; unknown types are refused', () => {
    expect(typeForNewTask(tpl, task('X', 'Area pass: Karol Bagh'), undefined).error).toContain('--type area');
    expect(typeForNewTask(tpl, task('X', 'Golden street props 16 to 30'), undefined).error).toContain('--type prop');
    expect(typeForNewTask(tpl, task('X', 'Night street light follow-up'), '').error).toContain('--type look');
    expect(typeForNewTask(tpl, task('X', 'Area pass: Karol Bagh'), 'area')).toEqual({ type: 'area' });
    expect(typeForNewTask(tpl, task('X', 'task.mjs thing'), undefined)).toEqual({ type: 'tooling' });
    expect(typeForNewTask(tpl, task('X', 'Area pass: A'), 'nonsense').error).toContain('unknown --type');
  });
});

describe('appending the template', () => {
  it('look: at most 3 template lines, hard ones only; pending lines are dropped, not written', () => {
    const t = task('P2-900', 'Night street light follow-up', { accept: ['One custom line'] });
    const r = appendTemplate(tpl, 'look', t, ctx);
    expect(r.accept[0]).toBe('One custom line');
    expect(r.added.length).toBeLessThanOrEqual(MAX_TEMPLATE_LINES);
    const text = r.accept.join('\n');
    // P2-480: the rulebook-read, target frame and random walk lines are no longer appended
    expect(text).not.toMatch(/OWNER_EYE|target frame comparison/);
    expect(text).toMatch(/Close range shots \(1 to 3 m\)/);
    expect(text).not.toMatch(/pending:/);
    expect(text).not.toMatch(/library score/);
    expect(text).not.toMatch(/Random walk shots/);
    expect(text).not.toMatch(/names the scenario, test, view or shot/);
  });

  it('a line whose check task is done comes back as a plain line', () => {
    const t = task('P2-905', 'Night street light follow-up', { accept: ['One custom line'] });
    const done = { rules, backlog: { tasks: [{ id: 'P2-133', status: 'done' }] } };
    const ids = templateLines(tpl, 'look', t, done).map((l) => l.id);
    expect(templateLines(tpl, 'look', t, ctx).map((l) => l.id)).not.toContain('look_complaint');
    expect(ids).toContain('look_complaint');
    expect(ids.length).toBeLessThanOrEqual(MAX_TEMPLATE_LINES);
    const all = linesFor(tpl, 'look', t).filter((l) => l.task === 'P2-133');
    expect(all.length).toBeGreaterThan(0);
    expect(renderLine(all[0], t, done)).not.toContain('pending');
  });

  it('fix (P2-480): exactly the 3 fix lines, no common line, no bug line, whatever the title or kind', () => {
    const ids = (t) => templateLines(tpl, 'fix', t, ctx).map((l) => l.id);
    expect(ids(task('P2-906', 'Owner fix: awning'))).toEqual(['fix_view', 'fix_read', 'fix_green']);
    expect(ids(task('P2-907', 'Camera framing fix, perf and LOD of the Chowk', { kind: 'bug' }))).toEqual(['fix_view', 'fix_read', 'fix_green']);
    expect(linesFor(tpl, 'fix', task('P2-907', 'Camera framing fix', { kind: 'bug' })).map((l) => l.id)).toEqual(['fix_view', 'fix_read', 'fix_green']);
    // the bug lines still go to a look task of kind bug
    expect(linesFor(tpl, 'look', task('P2-908', 'x', { kind: 'bug' })).map((l) => l.id)).toContain('bug_rule');
    // the three dropped lines are gone from every type; the look and fix types ask for none of them in other words
    // (area_look, a line of its own, still names the target frame comparison: not one of the three)
    for (const ty of tpl.types) expect(linesFor(tpl, ty, task('P2-909', 'Camera perf grey drive timing plan phase', { kind: 'bug' })).map((l) => l.id).filter((id) => /^(owner_eye|look_target|look_walk)$/.test(id)), ty).toEqual([]);
    for (const ty of ['look', 'fix']) for (const l of linesFor(tpl, ty, task('P2-909', 'Camera perf', { kind: 'bug' }))) expect(l.text, `${ty} ${l.id}`).not.toMatch(/are read against harness\/design\/OWNER_EYE|target frame comparison|Random walk/);
  });

  it('area adds the layout study and zone-fit lines, and landmark the same plus a position line', () => {
    const a = linesFor(tpl, 'area', task('P2-901', 'Area pass: X')).map((l) => l.text).join('\n');
    expect(a).toMatch(/layout study/); expect(a).toMatch(/Zone-fit check .* 0 failures/); expect(a).toMatch(/side by side/);
    const l = linesFor(tpl, 'landmark', task('P2-902', 'India Gate')).map((l) => l.text).join('\n');
    expect(l).toMatch(/layout study/); expect(l).toMatch(/registry position/); expect(l).toMatch(/Zone-fit/);
  });

  it('is idempotent, never duplicates a covered line and never changes an existing one', () => {
    const t = task('P2-903', 'Night street light follow-up', { accept: ['typecheck, test:godot and quick green', 'Close shots at 1 to 3 m of a lamp pass'] });
    const r1 = appendTemplate(tpl, 'look', t, ctx);
    expect(r1.accept.slice(0, 2)).toEqual(t.accept);
    expect(r1.accept.filter((a) => /typecheck|quick/.test(a))).toHaveLength(1);
    expect(r1.accept.filter((a) => /1 to 3 ?m/.test(a))).toHaveLength(1);
    const r2 = appendTemplate(tpl, 'look', { ...t, accept: r1.accept }, ctx);
    expect(r2.added).toEqual([]);
    expect(r2.accept).toEqual(r1.accept);
  });

  it('conditional lines: camera and perf only when the task is about them', () => {
    const plain = linesFor(tpl, 'system', task('P', 'Dialogue line player')).map((l) => l.id);
    expect(plain).not.toContain('camera'); expect(plain).not.toContain('perf');
    const cam = linesFor(tpl, 'system', task('P', 'Mouse look camera', { desc: 'orbit camera near walls' })).map((l) => l.id);
    expect(cam).toContain('camera');
    const perf = linesFor(tpl, 'system', task('P', 'LOD rings', { desc: 'frame time per ring' })).map((l) => l.id);
    expect(perf).toContain('perf');
  });

  it('kind bug adds the bug lines to any type', () => {
    expect(linesFor(tpl, 'look', task('P', 'Fix', { kind: 'bug' })).map((l) => l.id)).toContain('bug_repro');
    expect(linesFor(tpl, 'look', task('P', 'Fix')).map((l) => l.id)).not.toContain('bug_repro');
  });

  it('an old pending line is plain when its rule is enforced or its task is done, and dropped otherwise', () => {
    const t = task('P2-904', 'Area pass: X', { type: 'look' });
    const pend = linesFor(tpl, 'look', t).map((l) => renderLine(l, t, ctx)).filter((x) => /\(pending: /.test(x));
    expect(pend.length).toBeGreaterThan(1);
    const tt = { ...t, accept: pend };
    const none = hardenable(tpl, tt, ctx);
    expect(none).toHaveLength(pend.length);
    expect(none.every((h) => h.to === null)).toBe(true);
    const done = { rules, backlog: { tasks: [{ id: 'P2-133', status: 'done' }, { id: 'P2-137', status: 'todo' }] } };
    const h = hardenable(tpl, tt, done);
    const plain = h.filter((x) => x.to !== null);
    expect(plain).toHaveLength(1);
    expect(plain[0].to).toBe(baseText(plain[0].from));
    expect(plain[0].to).toMatch(/complaint view/);
    expect(h.filter((x) => x.to === null)).toHaveLength(pend.length - 1);
    const enforced = { rules: { rules: rules.rules.map((r) => (r.id === 'rm_builder_scores' ? { ...r, status: 'enforced', enforced_by: ['x'] } : r)) }, backlog: { tasks: [] } };
    expect(hardenable(tpl, tt, enforced).filter((x) => x.to !== null).map((x) => x.to).join('|')).toMatch(/library score/);
  });

  it('the acceptance rules of VERIFY.md are enforced lines now (no pending suffix)', () => {
    for (const id of ['ve_accept_checkable', 've_accept_look', 've_accept_perf', 've_accept_camera', 've_accept_milestone', 've_fun_criteria', 've_respect_accept', 've_driving_central', 've_travel_budget', 'sb_structure_side_by_side']) {
      const r = rules.rules.find((x) => x.id === id.replace('ve_accept_perf', 've_accept_perf'));
      if (!r) continue;
      expect(r.status, id).toBe('enforced');
    }
  });
});

describe('mission template and the travel budget', () => {
  it('the mission template holds the fun criteria, driving, respect and the travel budget lines', () => {
    const lines = linesFor(tpl, 'mission', task('P4-900', 'M99: Test mission')).map((l) => renderLine(l, task('P4-900', 'M99'), ctx)).join('\n');
    expect(lines).toMatch(/Fun 1, clear goal/); expect(lines).toMatch(/Fun 2, fair fail/); expect(lines).toMatch(/Fun 3, a reason to retry/); expect(lines).toMatch(/Fun 4, a reward that matters/);
    expect(lines).toMatch(/Driving stays central/); expect(lines).toMatch(/Respect rule/);
    expect(lines).toMatch(/a normal leg 3 min or less/); expect(lines).toMatch(/auto leg never over 5/); expect(lines).toMatch(/any other leg never over 6/); expect(lines).toMatch(/one journey of up to 10 per act/);
    expect(lines).toMatch(/drive_times\.json/);
    // owner 2026-11-17 timing trim: a leg time miss is a note, not a fail (P2-229); no pending task (the driver exists)
    expect(lines).toMatch(/scripted driver of the grey test .* a miss over 10 percent is a note with its cause, not a fail/);
    expect(lines).not.toMatch(/within 10%/);
    expect(lines).not.toMatch(/pending: P2-195/);
    expect(budgetOf(tpl)).toMatchObject({ normalLegMin: 3, autoMaxMin: 5, otherMaxMin: 6, journeyMaxMin: 10 });
  });

  const leg = (mission, n, vehicle, min) => ({ mission, leg: n, vehicle, min, what: 'x' });
  const times = (legs) => ({ missionLegs: legs });

  it('a fixture mission with a 7 minute auto leg fails; 5 minutes passes; a 3.5 minute leg is long but fine', () => {
    const b = budgetOf(tpl);
    const bad = checkMission('M90', times([leg('M90', 1, 'auto', 1.2), leg('M90', 2, 'auto', 7)]), { budget: b });
    expect(bad.ok).toBe(false);
    expect(bad.problems.join(' ')).toMatch(/M90 leg 2 \(auto\): 7 min is over the 5 min auto limit/);
    expect(checkMission('M90', times([leg('M90', 1, 'auto', 5)]), { budget: b }).ok).toBe(true);
    const long = checkMission('M90', times([leg('M90', 1, 'car', 3.5)]), { budget: b });
    expect(long.ok).toBe(true);
    expect(long.long).toEqual([{ leg: 1, vehicle: 'car', min: 3.5, journey: false }]);
    expect(checkMission('M90', times([leg('M90', 1, 'car', 6.5)]), { budget: b }).ok).toBe(false);
    expect(checkMission('M90', times([leg('M90', 1, 'scooter', 6)]), { budget: b }).ok).toBe(true);
  });

  it('a mission whose legs are not in drive_times.json fails', () => {
    const b = budgetOf(tpl);
    expect(checkMission('M91', times([leg('M90', 1, 'auto', 1)]), { budget: b }).problems[0]).toMatch(/no legs timed in drive_times\.json/);
    const r = checkMission('M90', times([leg('M90', 1, 'auto', 1)]), { budget: b, declared: [{ leg: 1 }, { leg: 2 }] });
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual(['M90 leg 2: not in drive_times.json']);
  });

  it('a journey may reach 10 minutes, one per act', () => {
    const b = budgetOf(tpl);
    expect(checkMission('M12', times([leg('M12', 3, 'car', 6.4)]), { budget: b }).ok).toBe(true);
    expect(checkMission('M12', times([leg('M12', 3, 'car', 10.5)]), { budget: b }).ok).toBe(false);
    expect(checkMission('M13', times([leg('M13', 1, 'car', 6.4)]), { budget: b }).ok).toBe(false);
    expect(journeyOverflow(['M12', 'M35', 'M50'], b)).toEqual([]);
    expect(journeyOverflow(['M12', 'M99'], { ...b, journeys: { M12: 2, M99: 2 } })).toEqual([{ act: 2, missions: ['M12', 'M99'] }]);
    expect(DEFAULT_BUDGET.journeysPerAct).toBe(1);
  });

  it('mission tasks of a backlog are checked by their Mxx title', () => {
    const b = budgetOf(tpl);
    const bl = { tasks: [task('P4-901', 'M90: bad', { status: 'todo' }), task('P4-902', 'M91: fine', { status: 'todo' }), task('P4-903', 'M90: done', { status: 'done' })] };
    const out = checkTasks(bl, times([leg('M90', 1, 'auto', 7), leg('M91', 1, 'auto', 2)]), b);
    expect(out.map((o) => o.id)).toEqual(['P4-901']);
  });

  it('the real drive_times.json: M02 passes, M12 passes as a journey, M01 leg 2 (5.6 min auto) fails as the final map says', () => {
    const real = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'design', 'map', 'roads', 'drive_times.json'), 'utf8'));
    const b = budgetOf(tpl);
    expect(checkMission('M02', real, { budget: b }).ok).toBe(true);
    expect(checkMission('M12', real, { budget: b }).ok).toBe(true);
    expect(checkMission('M01', real, { budget: b }).problems.join(' ')).toMatch(/M01 leg 2 \(auto\): 5\.6 min/);
  });

  it('travel_budget.mjs prints FAIL and exits 1 on the fixture file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-'));
    const f = path.join(dir, 'times.json');
    fs.writeFileSync(f, JSON.stringify(times([leg('M90', 1, 'auto', 7)])));
    const r = spawnSync(process.execPath, [BIN('travel_budget.mjs'), 'M90', '--times', f], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('M90: FAIL');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('task.mjs add, add-json, edit --type, apply_templates and accept_check on a scratch root', () => {
  let root;
  const env = () => ({ ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' });
  const run = (script, ...a) => spawnSync(process.execPath, [BIN(script), ...a], { env: env(), encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const backlog = () => JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8'));
  const get = (id) => backlog().tasks.find((t) => t.id === id);
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'accept-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({
      phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', playtest: [], planned: true }],
      tasks: [
        task('P2-001', 'Area pass: Karol Bagh', { accept: ['looks right'] }),
        task('P2-002', 'task.mjs thing', { accept: [] }),
        task('P2-003', 'M90: Test mission', { accept: ['a', 'b', 'c', 'd'] }),
        task('P2-004', 'Old area pass', { status: 'done', accept: ['x'] }),
        task('P2-005', 'Half area pass', { status: 'partial', accept: ['x'] }),
        task('P2-006', 'In progress area pass', { status: 'doing', accept: ['x'] }),
        task('P2-007', 'Skipped area pass', { status: 'skipped', accept: [] }),
        task('P2-008', 'Road widths follow-up', { kind: 'bug', accept: ['one line'] }),
      ],
    }));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('add --type look appends the look lines; a look task without --type is refused; others take the guess', () => {
    const r = run('task.mjs', 'add', '--phase', 'P2', '--title', 'Night street light follow-up', '--desc', 'd', '--accept', 'custom one', '--type', 'look');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('type look');
    const t = backlog().tasks.at(-1);
    expect(t.type).toBe('look');
    expect(t.accept[0]).toBe('custom one');
    expect(t.accept.join('\n')).toMatch(/Close range shots/);
    // P2-480: no rulebook-read, target frame or random walk line, in the task or in what add prints
    expect(t.accept.join('\n')).not.toMatch(/OWNER_EYE|target frame|Random walk/);
    expect(r.stdout).not.toMatch(/OWNER_EYE|target frame|Random walk/);
    expect(t.accept.length).toBeLessThanOrEqual(1 + MAX_TEMPLATE_LINES);
    expect(t.accept.join('\n')).not.toMatch(/pending:/);
    const n = backlog().tasks.length;
    const bad = run('task.mjs', 'add', '--phase', 'P2', '--title', 'Area pass: Sadar Bazar', '--desc', 'd');
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('--type area');
    expect(backlog().tasks.length).toBe(n);
    const ok = run('task.mjs', 'add', '--phase', 'P2', '--title', 'task.mjs gets a thing', '--desc', 'd');
    expect(ok.status, ok.stderr).toBe(0);
    expect(backlog().tasks.at(-1).type).toBe('tooling');
    expect(run('task.mjs', 'add', '--phase', 'P2', '--title', 'x', '--type', 'bogus').status).toBe(2);
  });

  it('add --type fix (P2-480) makes a task with exactly the 3 fix lines, even as a bug kind with camera and perf words', () => {
    const r = run('task.mjs', 'add', '--phase', 'P2', '--title', 'Owner fix: camera clips the awning, perf drop at the Chowk', '--desc', 'owner walk note', '--type', 'fix', '--kind', 'bug');
    expect(r.status, r.stderr).toBe(0);
    const t = backlog().tasks.at(-1);
    expect(t.type).toBe('fix');
    expect(t.accept).toEqual(tpl.lines.fix.map((l) => l.text));
    expect(t.accept).toHaveLength(3);
    expect(t.accept.join('\n')).toMatch(/owner's view: the same camera shot before and after/);
    expect(t.accept.join('\n')).toMatch(/read at about 1600 px/);
    expect(t.accept.join('\n')).toMatch(/0 console errors/);
    // an edit to type fix keeps the task's own lines and adds only what the fix lines lack
    const e = run('task.mjs', 'edit', 'P2-002', '--type', 'fix');
    expect(e.status, e.stderr).toBe(0);
    expect(get('P2-002').accept).toEqual(tpl.lines.fix.map((l) => l.text));    // a wrong flag prints the add usage line and exits 2, adding nothing
    const n = backlog().tasks.length;
    const bad = run('task.mjs', 'add', '--phase', 'P2', '--title', 'x', '--type', 'fix', '--bogus', 'y');
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/unknown flag --bogus/);
    expect(bad.stderr).toMatch(/add --phase P2 --title .*\|fix\]/);
    expect(backlog().tasks.length).toBe(n);
  });

  it('add-json takes type in the JSON and refuses an untyped look item (nothing added)', () => {
    const f = path.join(root, 'in.json');
    fs.writeFileSync(f, JSON.stringify([{ phase: 'P2', title: 'Night street light follow-up', type: 'look', accept: ['a'] }, { phase: 'P2', title: 'task.mjs b' }]));
    const r = run('task.mjs', 'add-json', f);
    expect(r.status, r.stderr).toBe(0);
    const ts = backlog().tasks.slice(-2);
    expect(ts[0].type).toBe('look'); expect(ts[0].accept.length).toBe(1 + templateLines(tpl, 'look', ts[0], { rules, backlog: backlog() }).length);
    expect(ts[1].type).toBe('tooling');
    const n = backlog().tasks.length;
    fs.writeFileSync(f, JSON.stringify([{ phase: 'P2', title: 'task.mjs c' }, { phase: 'P2', title: 'Area pass: Rohini' }]));
    const bad = run('task.mjs', 'add-json', f);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('--type area');
    expect(backlog().tasks.length).toBe(n);
  });

  it('edit --type sets the type and appends the template', () => {
    const r = run('task.mjs', 'edit', 'P2-001', '--type', 'area');
    expect(r.status, r.stderr).toBe(0);
    const t = get('P2-001');
    expect(t.type).toBe('area');
    expect(t.accept[0]).toBe('looks right');
    expect(t.accept.length).toBeLessThanOrEqual(1 + MAX_TEMPLATE_LINES);
    expect(t.accept.join('\n')).not.toMatch(/pending:/);
  });

  it('accept_check lists the offenders; apply_templates --dry writes nothing; the real run leaves 0 offenders and is idempotent', () => {
    const before = run('accept_check.mjs');
    expect(before.status).toBe(1);
    expect(before.stdout).toContain('OFFENDER P2-001 [no type]');
    expect(before.stdout).toContain('OFFENDER P2-008');
    expect(before.stdout).not.toContain('P2-004');
    expect(before.stdout).not.toContain('P2-006');
    const raw = fs.readFileSync(file('state', 'backlog.json'), 'utf8');
    const dry = run('apply_templates.mjs', '--dry');
    expect(dry.status, dry.stderr).toBe(0);
    expect(dry.stdout).toContain('P2-001');
    expect(dry.stdout).toContain('0 offenders');
    expect(dry.stdout).toContain('dry run: nothing written');
    expect(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).toBe(raw);

    const real = run('apply_templates.mjs', '--quiet');
    expect(real.status, real.stderr).toBe(0);
    const after = run('accept_check.mjs');
    expect(after.status, after.stdout).toBe(0);
    expect(after.stdout).toContain('0 offenders');
    expect(get('P2-001').type).toBe('area');
    expect(get('P2-001').accept[0]).toBe('looks right');
    expect(get('P2-003').type).toBe('mission');
    expect(get('P2-003').accept.slice(0, 4)).toEqual(['a', 'b', 'c', 'd']);
    expect(get('P2-003').accept.length).toBe(4 + MAX_TEMPLATE_LINES);
    expect(get('P2-008').type).toBe('bug');
    expect(get('P2-008').accept[0]).toBe('one line');
    // done, partial, doing and skipped tasks are untouched
    for (const id of ['P2-004', 'P2-005', 'P2-006', 'P2-007']) { expect(get(id).type, id).toBeUndefined(); expect(get(id).accept.length, id).toBeLessThanOrEqual(1); }
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('acceptance templates applied');
    const snap = fs.readFileSync(file('state', 'backlog.json'), 'utf8');
    const again = run('apply_templates.mjs', '--quiet');
    expect(again.stdout).toContain('0 lines added');
    expect(JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).tasks.map((t) => t.accept)).toEqual(JSON.parse(snap).tasks.map((t) => t.accept));
  });

  it('--skip leaves named tasks alone; --harden makes a pending line plain when its task is done and drops the others', () => {
    const r = run('apply_templates.mjs', '--quiet', '--skip', 'P2-001');
    expect(r.status, r.stderr).toBe(0);
    expect(get('P2-001').type).toBeUndefined();
    expect(get('P2-001').accept).toEqual(['looks right']);
    run('apply_templates.mjs', '--quiet');
    const walk = (id) => get(id).accept.find((a) => /complaint view/.test(a));
    run('task.mjs', 'edit', 'P2-002', '--type', 'look');
    // an old task that still carries pending lines (written before the cap)
    const b = backlog();
    const t2 = b.tasks.find((x) => x.id === 'P2-002');
    t2.accept.push(...linesFor(tpl, 'look', t2).filter((l) => /complaint view|library score/.test(l.text)).map((l) => renderLine(l, t2, { rules, backlog: { tasks: [] } })));
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify(b));
    expect(walk('P2-002')).toContain('(pending: P2-133)');
    const b2 = backlog();
    b2.tasks.push(task('P2-133', 'Complaint views', { status: 'done' }));
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify(b2));
    const chk = run('accept_check.mjs');
    expect(chk.stdout).toMatch(/ready to harden/);
    const h = run('apply_templates.mjs', '--harden', '--quiet');
    expect(h.status, h.stderr).toBe(0);
    expect(walk('P2-002')).toBeDefined();
    expect(walk('P2-002')).not.toContain('(pending');
    expect(get('P2-002').accept.join('\n')).not.toMatch(/pending:/);
  });
});

describe('offenders on pure data', () => {
  it('flags no type, short acceptance and a missing template line, and ignores closed tasks', () => {
    const bl = { tasks: [task('P2-1', 'a'), task('P2-2', 'b', { type: 'tooling', accept: ['1', '2', '3'] }), task('P2-3', 'c', { status: 'done' }), task('P1-1', 'd', { phase: 'P1' }), task('P2-4', 'e', { type: 'nope', accept: ['1', '2', '3'] })] };
    const o = offenders(tpl, bl, { rules });
    expect(o.map((x) => x.id)).toEqual(['P2-1', 'P2-2', 'P2-4']);
    expect(o[0].problems.join()).toMatch(/no type/);
    expect(o[1].problems.join()).toMatch(/missing template lines/);
    expect(o[2].problems.join()).toMatch(/unknown type/);
    expect(missingLines(tpl, 'tooling', task('P2-2', 'b'), { rules }).length).toBeGreaterThan(2);
  });
});
