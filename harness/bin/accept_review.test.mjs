// Tests for the P2-229 review of the acceptance templates: the line switches of accept_lib.mjs (types, notTypes, when,
// unless, in: title), self-pending and skipped checks, the type guesses the review fixed, the narrowed covers, and
// apply_accept_review.mjs (pure plan and a CLI run on a scratch root: HARNESS_ROOT plus HARNESS_STATE=local, never the real state).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadTemplates, loadRules, guessType, linesFor, lineOn, renderLine, covered, offenders, PLAN_TITLE_RE } from './accept_lib.mjs';
import { planEntry, applyPlans } from './apply_accept_review.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const tpl = loadTemplates();
const rules = loadRules();
const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });
const ids = (type, t) => linesFor(tpl, type, t).map((l) => l.id);
const line = (id) => [...tpl.common, ...Object.values(tpl.lines).flat(), ...tpl.bug_lines].find((l) => l.id === id);

describe('line switches', () => {
  it('types, notTypes, when, unless and in: title', () => {
    const l = { id: 'x', text: 'x', types: ['look'], when: 'lamp', unless: 'polish', in: 'title' };
    expect(lineOn(l, task('P', 'lamp posts'), 'look')).toBe(true);
    expect(lineOn(l, task('P', 'lamp posts'), 'area')).toBe(false);
    expect(lineOn(l, task('P', 'posts', { desc: 'a lamp' }), 'look')).toBe(false);
    expect(lineOn(l, task('P', 'lamp polish'), 'look')).toBe(false);
    expect(lineOn({ id: 'y', text: 'y', notTypes: ['art'] }, task('P', 'a'), 'art')).toBe(false);
    expect(lineOn({ id: 'y', text: 'y', when: 'lamp' }, task('P', 'posts', { desc: 'a lamp' }), 'look')).toBe(true);
  });

  it('green is not asked of content, art, owner, audit and planner tasks', () => {
    for (const ty of ['content', 'art', 'owner', 'audit', 'planner']) expect(ids(ty, task('P', 'x')), ty).not.toContain('green');
    for (const ty of ['tooling', 'map', 'look', 'system', 'mission']) expect(ids(ty, task('P', 'x')), ty).toContain('green');
  });

  it('camera only when the title is about a camera, never for camera paths, reels or audits', () => {
    expect(ids('system', task('P', 'Polish: driving camera framing'))).toContain('camera');
    expect(ids('system', task('P', 'Mouse look while driving'))).toContain('camera');
    expect(ids('system', task('P', 'Faces for the leads', { desc: 'close camera on the face' }))).not.toContain('camera');
    expect(ids('system', task('P', 'Pilot verification: perf on the pilot camera paths'))).not.toContain('camera');
    expect(ids('reel', task('P', 'Reel rig follow mode: camera keys'))).not.toContain('camera');
    expect(ids('audit', task('P', 'Camera audit'))).not.toContain('camera');
  });

  it('map: no bake lines for a page or play copy; long drives and timing lines carry the owner rules', () => {
    const page = ids('map', task('P', 'Grey test 15: the play copy and the owner page'));
    expect(page).not.toContain('map_repro'); expect(page).not.toContain('map_health'); expect(page).not.toContain('map_coord');
    expect(page).toContain('map_shot');
    const drives = ids('map', task('P', 'Grey timed drives 2', { desc: 'every trip timed against drive_times.json' }));
    expect(drives).toContain('map_long'); expect(drives).toContain('map_timing'); expect(drives).toContain('map_repro');
    expect(ids('map', task('P', 'Water network', { desc: 'grey test, drive-through' }))).not.toContain('map_long');
    expect(line('map_timing').text).toMatch(/not a blocker .* only the end to end time by car and the auto 20 percent decision point can fail/);
  });

  it('tooling: the --help line only for a command; doc planner tasks get doc lines, plan tasks the plan lines', () => {
    expect(ids('tooling', task('P', 'Two feeds on the dashboard', { desc: 'a page' }))).not.toContain('tool_cli');
    expect(ids('tooling', task('P', 'Inbox triage', { desc: 'harness/bin/triage.mjs prints' }))).toContain('tool_cli');
    const doc = ids('planner', task('P', 'Agent files rewritten for Kalesh', { agent: 'planner' }));
    expect(doc).toEqual(expect.arrayContaining(['doc_owner', 'doc_one', 'doc_size', 'plan_state']));
    expect(doc).not.toContain('plan_tasks');
    const plan = ids('planner', task('P', 'Plan phase P3', { agent: 'planner' }));
    expect(plan).toContain('plan_tasks'); expect(plan).not.toContain('doc_one');
    expect(line('plan_tasks').when).toBe(PLAN_TITLE_RE.source);
    expect(line('doc_one').unless).toBe(PLAN_TITLE_RE.source);
  });

  it('owner rules: no type appends the rulebook-read line (P2-480), bugs become rules, bug flakecheck only after a failure', () => {
    for (const ty of ['look', 'area', 'landmark', 'prop', 'vehicle', 'system', 'fix']) expect(ids(ty, task('P', 'x')), ty).not.toContain('owner_eye');
    // Flow reset 2026-12-09: a bug keeps its repro and view lines; the flake and rule lines are gone (classes come from the refine register)
    expect(ids('look', task('P', 'Fix', { kind: 'bug' }))).toEqual(expect.arrayContaining(['bug_repro']));
    expect(ids('look', task('P', 'Fix', { kind: 'bug' }))).not.toContain('bug_rule');
    expect(tpl.bug_lines.map((l) => l.id)).toEqual(['bug_repro', 'bug_view']);
    expect(line('prop_scale').rule).toBe('scale');
  });

  it('narrowed covers: a word that means something else no longer counts as the line', () => {
    expect(covered(line('own_ask'), ['Run task.mjs edit for each phase'])).toBe(false);
    expect(covered(line('own_ask'), ['Ask the owner on the dashboard notice'])).toBe(true);
    expect(covered(line('map_health'), ['the start gate accepts it at Kashmere Gate'])).toBe(false);
    expect(covered(line('map_health'), ['maphealth shows no new problem'])).toBe(true);
    expect(covered(line('perf'), ['Travel budget: every leg inside the budget'])).toBe(false);
    expect(covered(line('tool_cli'), ['LOW USAGE MODE flakecheck'])).toBe(false);
    expect(covered(line('sys_drive'), ['Scenario credits_screen: the lines match'])).toBe(false);
    expect(covered(line('sys_drive'), ['the play script presses keys only'])).toBe(true);
  });
});

describe('pending checks', () => {
  it('a line pending on the task itself is hard; a pending line on a skipped task is flagged to drop', () => {
    const pre = line('reel_pre');
    const ctx = { rules, backlog: { tasks: [] } };
    expect(renderLine(pre, task('P2-498', 'Reel preflight 2'), ctx)).not.toContain('pending');
    expect(renderLine(pre, task('P2-488', 'Reel engine cleanup'), ctx)).toContain('(pending: P2-498)');
    const fake = { ...tpl, lines: { ...tpl.lines, tooling: [...tpl.lines.tooling, { id: 'zz', text: 'zz check', covers: 'zz', task: 'P2-901' }] } };
    const bl = { tasks: [task('P2-901', 'gone', { status: 'skipped' }), task('P2-902', 'task.mjs x', { type: 'tooling', accept: ['a', 'b', 'c'] })] };
    const t = bl.tasks[1];
    t.accept = [...t.accept, ...linesFor(fake, 'tooling', t).map((l) => renderLine(l, t, { rules, backlog: bl }))];
    expect(t.accept.find((a) => a.startsWith('zz'))).toBe('zz check (pending: P2-901)');
    const o = offenders(fake, bl, { rules });
    expect(o.map((x) => x.id)).toEqual(['P2-902']);
    expect(o[0].problems.join()).toMatch(/to drop or harden/);
  });
});

describe('type guesses fixed by the review', () => {
  const g = (title, extra) => guessType(task('P2-900', title, extra)).type;
  it('names the right type', () => {
    expect(g('Pilot verification: perf on the pilot camera paths')).toBe('system');
    expect(g('Fold the old style switches into stylised B')).toBe('system');
    expect(g('Large-world precision before the far blocks: floating origin')).toBe('system');
    expect(g('Moving trains on the final rail layer')).toBe('system');
    expect(g('Credits: OSM attribution')).toBe('system');
    expect(g('Vehicle parts spec and intake check')).toBe('tooling');
    expect(g('Asset library: one entry per visible object kind')).toBe('tooling');
    expect(g('Asset library batch 2: the rest of the prop redo list')).toBe('prop');
    expect(g('Rules: merge duplicates')).toBe('tooling');
    expect(g('Grey test 15: the play copy with the grey map')).toBe('tooling');
    expect(g('Real Indian national flag that waves (CP Central Park)')).toBe('prop');
    expect(g('Road medians to Delhi standard')).toBe('look');
    expect(g('Tunnel polish: decal edges')).toBe('look');
    expect(g('Road surfaces follow-up: old city')).toBe('look');
    expect(g('Small motion: wind on trees')).toBe('look');
    expect(g('Grey test 2: road heights')).toBe('map');
    expect(g('CP Central Park: remove stray railings')).toBe('area');
  });
});

describe('apply_accept_review plan', () => {
  const t = task('P2-1', 'x', { type: 'tooling', accept: ['a', 'old line', 'b'] });
  it('removes and adds exact lines, changes the type, and is idempotent', () => {
    const e = { id: 'P2-1', type: { from: 'tooling', to: 'system' }, remove: [{ text: 'old line' }], add: [{ text: 'new line' }] };
    const p = planEntry(e, t);
    expect(p.ok).toBe(true);
    expect(p.accept).toEqual(['a', 'b', 'new line']);
    expect(p.type).toBe('system');
    const b = applyPlans({ tasks: [t] }, [p]);
    expect(b.tasks[0]).toMatchObject({ type: 'system', accept: ['a', 'b', 'new line'] });
    expect(t.accept).toEqual(['a', 'old line', 'b']);
    const again = planEntry(e, b.tasks[0]);
    expect(again.ok).toBe(true); expect(again.changed).toBe(false);
    expect(again.notFound).toEqual(['old line']); expect(again.already).toEqual(['new line']);
  });
  it('refuses a task that is not todo or blocked, a missing task, a changed type and a line with a pipe', () => {
    expect(planEntry({ id: 'P2-1' }, { ...t, status: 'doing' }).refused).toMatch(/status doing/);
    expect(planEntry({ id: 'P2-1' }, { ...t, status: 'done' }).refused).toMatch(/status done/);
    expect(planEntry({ id: 'P2-9' }, undefined).refused).toMatch(/no such task/);
    expect(planEntry({ id: 'P2-1', type: { from: 'map', to: 'system' } }, t).refused).toMatch(/retyped since/);
    expect(planEntry({ id: 'P2-1', add: ['a | b'] }, t).refused).toMatch(/'\|'/);
    expect(planEntry({ id: 'P2-1', add: [' padded'] }, t).refused).toMatch(/outer spaces/);
  });
});

describe('apply_accept_review.mjs on a scratch root', () => {
  let root;
  const env = () => ({ ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' });
  const run = (...a) => spawnSync(process.execPath, [path.join(HERE, 'apply_accept_review.mjs'), ...a], { env: env(), encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const backlog = () => JSON.parse(fs.readFileSync(file('state', 'backlog.json'), 'utf8'));
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'review-'));
    for (const d of ['state', 'data']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    const tool = task('P2-001', 'Two feeds on the dashboard', { type: 'tooling', desc: 'a page', accept: ['the page shows two feeds (test on the page data)', 'The command has a --help line or a usage line in its header, and a wrong flag prints it and exits non-zero'] });
    tool.accept.push(...linesFor(tpl, 'tooling', tool).filter((l) => !covered(l, tool.accept)).map((l) => renderLine(l, tool, { rules, backlog: { tasks: [] } })));
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', status: 'active', exit: [], milestones: [], playtest: [] }], tasks: [tool, task('P2-002', 'Busy', { status: 'doing', type: 'tooling', accept: ['x', 'y', 'z'] })] }));
    fs.writeFileSync(path.join(root, 'changes.json'), JSON.stringify({ tasks: [
      { id: 'P2-001', remove: [{ text: 'The command has a --help line or a usage line in its header, and a wrong flag prints it and exits non-zero', why: 'a page' }], add: [] },
      { id: 'P2-002', remove: [{ text: 'x' }], add: [] },
    ] }));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('--dry writes nothing, the real run edits through task.mjs, the doing task is refused, a wrong flag prints the usage', () => {
    const raw = fs.readFileSync(file('state', 'backlog.json'), 'utf8');
    const dry = run('--dry', '--file', path.join(root, 'changes.json'));
    expect(dry.status).toBe(1);
    expect(dry.stdout).toContain('REFUSED P2-002: status doing');
    expect(dry.stdout).toContain('after applying: 0 offenders');
    expect(fs.readFileSync(file('state', 'backlog.json'), 'utf8')).toBe(raw);
    const only = run('--file', path.join(root, 'changes.json'), '--only', 'P2-001');
    expect(only.status, only.stdout + only.stderr).toBe(0);
    expect(only.stdout).toContain('1 tasks edited, 0 failed, 0 refused; accept_check: 0 offenders');
    const t = backlog().tasks.find((x) => x.id === 'P2-001');
    expect(t.accept.some((a) => /--help/.test(a))).toBe(false);
    expect(t.accept[0]).toBe('the page shows two feeds (test on the page data)');
    expect(backlog().tasks.find((x) => x.id === 'P2-002').accept).toEqual(['x', 'y', 'z']);
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toContain('[P2-001] edited: accept');
    const bad = run('--bogus');
    expect(bad.status).toBe(2);
    expect(bad.stdout).toContain('usage: node harness/bin/apply_accept_review.mjs');
    expect(run('--help').status).toBe(0);
  });

  it('the review file itself parses, names a reason for every change and leaves 0 offenders on its own backlog shape', () => {
    const data = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'reports', 'accept_review', 'changes.json'), 'utf8'));
    expect(data.tasks.length).toBeGreaterThan(100);
    for (const e of data.tasks) {
      for (const r of [...(e.remove || []), ...(e.add || [])]) { expect(r.why, e.id).toBeTruthy(); expect(r.text).not.toContain('|'); expect(r.text).not.toContain('—'); }
      if (e.type) expect(e.type.why, e.id).toBeTruthy();
    }
    for (const c of data.templateChanges) expect(c.why).toBeTruthy();
  });
});
