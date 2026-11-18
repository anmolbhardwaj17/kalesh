// P2-223: stage panels retire by themselves. Pure logic of stages.mjs, the real stages.json rows, the task.mjs commands on a
// scratch root (HARNESS_ROOT, HARNESS_STATE=local) and the real dashboard page on a scratch root in Chromium (skips when
// Chromium is missing). The real state is never touched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadStages, stageState, stagePanels, stageTasks } from './stages.mjs';
import { launch } from './browser.mjs';
import { freePort } from './godotclient.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = import.meta.dirname;
const TASK = path.join(HERE, 'task.mjs');
const REAL_STAGES = path.resolve(HERE, '..', 'data', 'stages.json');

const t = (id, status, title = `task ${id}`) => ({ id, title, status });
const grey = { id: 'grey', label: 'Grey test', panel: 'grey', tasks: ['G1', 'G2'], openTitle: '^grey (test|edges)\\b', signoff: 'mapSignoff', signoffWords: 'the final map' };
const golden = { id: 'golden', label: 'Golden street', tasks: ['S1'], signoff: 'goldenSignoff' };
const signed = (key) => ({ [key]: { at: '2026-11-20T10:00:00.000Z', quote: 'yes, the map is final' } });

describe('stageState', () => {
  it('open while one task is open, even when the sign-off is recorded', () => {
    const s = stageState(grey, [t('G1', 'done'), t('G2', 'doing')], signed('mapSignoff'));
    expect(s).toMatchObject({ state: 'open', open: 1, total: 2, line: null });
  });
  it('partial and blocked tasks count as open; skipped counts as closed', () => {
    expect(stageState(grey, [t('G1', 'partial'), t('G2', 'skipped')], signed('mapSignoff')).state).toBe('open');
    expect(stageState(grey, [t('G1', 'blocked'), t('G2', 'done')], signed('mapSignoff')).state).toBe('open');
    expect(stageState(grey, [t('G1', 'skipped'), t('G2', 'done')], signed('mapSignoff')).state).toBe('retired');
  });
  it('all done without the sign-off waits for it; with it the stage retires to one line', () => {
    const tasks = [t('G1', 'done'), t('G2', 'done')];
    expect(stageState(grey, tasks, {})).toMatchObject({ state: 'awaiting_signoff', allDone: true, signed: false, line: null });
    const s = stageState(grey, tasks, signed('mapSignoff'));
    expect(s).toMatchObject({ state: 'retired', signed: true, line: 'Grey test: passed, signed 2026-11-20', quote: 'yes, the map is final' });
  });
  it('a stage with no sign-off key retires when its tasks are done', () => {
    expect(stageState({ id: 'x', label: 'X', tasks: ['A'] }, [t('A', 'done')], {})).toMatchObject({ state: 'retired', line: 'X: passed' });
  });
  it('a missing task id or no tasks at all keeps the stage open', () => {
    expect(stageState(grey, [t('G1', 'done')], signed('mapSignoff'))).toMatchObject({ state: 'open', missing: ['G2'] });
    expect(stageState(grey, [], signed('mapSignoff')).state).toBe('open');
  });
  it('an open task whose title matches openTitle joins the stage; a closed one does not', () => {
    const tasks = [t('G1', 'done'), t('G2', 'done'), t('Z9', 'todo', 'Grey edges: new arm'), t('Z8', 'done', 'Grey test: old')];
    expect(stageTasks(grey, tasks).list.map((x) => x.id)).toEqual(['G1', 'G2', 'Z9']);
    expect(stageState(grey, tasks, signed('mapSignoff')).state).toBe('open');
  });
});

describe('stagePanels', () => {
  const stages = [grey, golden];
  it('with one grey task open the grey panel is the Overview panel and golden waits', () => {
    const p = stagePanels(stages, [t('G1', 'done'), t('G2', 'todo'), t('S1', 'todo')], signed('mapSignoff'));
    expect(p.current.id).toBe('grey');
    expect(p.queued.map((s) => s.id)).toEqual(['golden']);
    expect(p.retired).toEqual([]);
  });
  it('with all grey tasks done and the sign-off recorded grey folds and golden takes its place', () => {
    const p = stagePanels(stages, [t('G1', 'done'), t('G2', 'skipped'), t('S1', 'todo')], signed('mapSignoff'));
    expect(p.current.id).toBe('golden');
    expect(p.retired.map((s) => s.line)).toEqual(['Grey test: passed, signed 2026-11-20']);
    expect(p.queued).toEqual([]);
  });
  it('all done but unsigned keeps the stage on Overview, waiting', () => {
    const p = stagePanels(stages, [t('G1', 'done'), t('G2', 'done'), t('S1', 'todo')], {});
    expect(p.current).toMatchObject({ id: 'grey', state: 'awaiting_signoff' });
    expect(p.retired).toEqual([]);
  });
  it('every stage retired leaves no Overview panel', () => {
    const p = stagePanels(stages, [t('G1', 'done'), t('G2', 'done'), t('S1', 'done')], { ...signed('mapSignoff'), ...signed('goldenSignoff') });
    expect(p.current).toBeNull();
    expect(p.retired).toHaveLength(2);
  });
  it('adding a stage is one data row: a third stage queues behind the others', () => {
    const p = stagePanels([...stages, { id: 'next', label: 'Next', tasks: ['N1'] }], [t('G1', 'todo'), t('G2', 'todo'), t('S1', 'todo'), t('N1', 'todo')], {});
    expect(p.queued.map((s) => s.id)).toEqual(['golden', 'next']);
  });
});

describe('harness/data/stages.json', () => {
  it('holds the grey test (signed with the final map) and the golden street, each with task ids', () => {
    const rows = loadStages(REAL_STAGES);
    expect(rows.map((r) => r.id)).toEqual(['grey', 'golden']);
    expect(rows[0]).toMatchObject({ label: 'Grey test', panel: 'grey', signoff: 'mapSignoff' });
    // P2-263: the grey partials are carried by P2-234, not listed (owner signed the grey stage off 2026-11-19).
    expect(rows[0].tasks).toEqual(expect.arrayContaining(['P2-206']));
    expect(rows[0].carried).toMatchObject({ by: 'P2-234', tasks: expect.arrayContaining(['P2-192', 'P2-218']) });
    expect(rows[1]).toMatchObject({ label: 'Golden street', signoff: 'goldenStreetSignoff' });
    expect(rows[1].tasks).toEqual(expect.arrayContaining(['P2-158', 'P2-165']));
  });
  it('a missing or broken file is no stages', () => {
    expect(loadStages(path.join(os.tmpdir(), 'no-such-stages.json'))).toEqual([]);
  });
});

// A scratch root: backlog, state, stages and a copy of the page.
function scratch(stages, tasks, state = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stages-'));
  const file = (...p) => path.join(root, 'harness', ...p);
  for (const d of ['state', 'data', 'reports', 'requests', 'dashboard']) fs.mkdirSync(file(d), { recursive: true });
  fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
  fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
  fs.writeFileSync(file('data', 'stages.json'), JSON.stringify({ stages }));
  fs.writeFileSync(file('state', 'state.json'), JSON.stringify(state));
  fs.writeFileSync(file('state', 'journal.md'), '');
  fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: tasks.map((x) => ({ phase: 'P2', desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', attempts: 0, notes: [], ...x })) }));
  fs.cpSync(path.join(HERE, '..', 'dashboard'), file('dashboard'), { recursive: true });
  const header = path.join(HERE, '..', '..', 'public', 'assets', 'keyart', 'dash_header.jpg'); // the page's header picture (a 404 would be a console error)
  if (fs.existsSync(header)) { fs.mkdirSync(path.join(root, 'public', 'assets', 'keyart'), { recursive: true }); fs.copyFileSync(header, path.join(root, 'public', 'assets', 'keyart', 'dash_header.jpg')); }
  return { root, file };
}

describe('task.mjs stages and stagesignoff', () => {
  let s;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: s.root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const state = () => JSON.parse(fs.readFileSync(s.file('state', 'state.json'), 'utf8'));
  beforeEach(() => { s = scratch([grey, golden], [t('G1', 'done'), t('G2', 'done'), t('S1', 'todo')]); });
  afterEach(() => fs.rmSync(s.root, { recursive: true, force: true }));

  it('stages lists each stage with its state', () => {
    const r = run('stages');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('grey: awaiting_signoff (Overview panel), 0 of 2 tasks open, sign-off not yet');
    expect(r.stdout).toContain('golden: open, 1 of 1 tasks open');
  });
  it('stagesignoff records the words under the stage key; the stage then retires and golden takes over', () => {
    const r = run('stagesignoff', 'grey', 'yes,', 'the', 'map', 'is', 'final');
    expect(r.status, r.stderr).toBe(0);
    expect(state().mapSignoff).toMatchObject({ quote: 'yes, the map is final' });
    expect(fs.readFileSync(s.file('state', 'decisions.md'), 'utf8')).toContain('Grey test signed off by Anmol');
    const l = run('stages').stdout;
    expect(l).toContain('grey: retired, 0 of 2 tasks open, sign-off recorded');
    expect(l).toContain('golden: open (Overview panel)');
  });
  it('a wrong call prints the usage and exits non-zero without writing', () => {
    for (const args of [['stagesignoff'], ['stagesignoff', 'grey'], ['stagesignoff', 'nope', 'words'], ['stagesignoff', 'grey', '']]) {
      const r = run(...args);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('stagesignoff <stage id: grey | golden>');
    }
    expect(state().mapSignoff).toBeUndefined();
  });
});

describe('dashboard: the grey panel leaves Overview after the final map sign-off', () => {
  let proc = null, browser = null, url = '', skip = '', s;
  const write = (tasks, state) => {
    fs.writeFileSync(s.file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: tasks.map((x) => ({ phase: 'P2', desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', attempts: 0, notes: [], ...x })) }));
    fs.writeFileSync(s.file('state', 'state.json'), JSON.stringify(state));
  };
  beforeAll(async () => {
    try { ({ browser } = await launch()); } catch (e) { skip = `no Chromium (${String(e.message).split('\n')[0]})`; return; }
    s = scratch([grey, golden], [t('G1', 'done'), t('G2', 'todo'), t('S1', 'todo')]);
    const port = await freePort();
    url = `http://localhost:${port}`;
    proc = spawn(process.execPath, [path.join(HERE, 'dashboard.mjs')], { env: { ...process.env, HARNESS_ROOT: s.root, HARNESS_STATE: 'local', HARNESS_DASHBOARD_PORT: String(port) }, stdio: 'ignore' });
    for (let n = 0; n < 50; n++) {
      try { if ((await fetch(`${url}/api/ping`)).ok) return; } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    skip = 'the dashboard did not start';
  }, 30000);
  afterAll(async () => { await browser?.close(); proc?.kill(); if (s) fs.rmSync(s.root, { recursive: true, force: true }); });

  it('one grey task open: the panel shows on Overview and Map health; all done and signed: Overview has no grey panel, Map health has the one line', async (ctx) => {
    if (skip) return ctx.skip(skip);
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    // Case 1: a grey task is open.
    await page.goto(url);
    await page.waitForSelector('#p-overview #greyPanel');
    expect(await page.locator('#p-overview [data-stage-retired]').count()).toBe(0);
    await page.click('[data-tab="map"]');
    await page.waitForSelector('#p-map #greyPanel');
    expect(await page.locator('#p-map [data-stage-retired]').count()).toBe(0);
    expect(await page.locator('#p-map [data-stage-queued="golden"]').count()).toBe(1);
    // Case 2: all grey tasks done, no sign-off yet: still on Overview, waiting.
    write([t('G1', 'done'), t('G2', 'done'), t('S1', 'todo')], {});
    await page.reload();
    await page.waitForSelector('#p-overview #greyPanel');
    expect(await page.locator('#p-overview [data-stage-wait="grey"]').innerText()).toContain('Waiting for your sign-off on the final map');
    // Case 3: signed. The grey panel leaves Overview, golden takes its place, Map health folds grey to one line.
    write([t('G1', 'done'), t('G2', 'done'), t('S1', 'todo')], signed('mapSignoff'));
    await page.reload();
    await page.waitForSelector('#p-overview [data-stage="golden"]');
    expect(await page.locator('#p-overview #greyPanel').count()).toBe(0);
    await page.click('[data-tab="map"]');
    const fold = page.locator('#p-map [data-stage-retired="grey"]');
    expect(await fold.count()).toBe(1);
    expect(await fold.locator('summary').innerText()).toBe('Grey test: passed, signed 2026-11-20');
    expect(await page.locator('#p-map #greyPanel').isVisible()).toBe(false); // folded until clicked
    await fold.locator('summary').click();
    expect(await page.locator('#p-map #greyPanel').isVisible()).toBe(true);
    expect(await fold.innerText()).toContain('yes, the map is final');
    // Case 4: every stage retired: Overview has no stage panel at all.
    write([t('G1', 'done'), t('G2', 'done'), t('S1', 'done')], { ...signed('mapSignoff'), ...signed('goldenSignoff') });
    await page.reload();
    await page.waitForSelector('#p-overview');
    await page.waitForFunction(() => !document.querySelector('#p-overview [data-stage]') && !document.querySelector('#p-overview #greyPanel') && document.querySelector('#p-overview h2'));
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);
});

describe('P2-263: carried tasks', () => {
  it('a carried id is not in the stage even when it matches openTitle', () => {
    const stage = { id: 'grey', tasks: ['A-1'], openTitle: '^grey test', carried: { tasks: ['A-2'], by: 'A-9' } };
    const tasks = [
      { id: 'A-1', title: 'Grey test 1', status: 'done' },
      { id: 'A-2', title: 'Grey test 2', status: 'partial' },
      { id: 'A-3', title: 'Grey test 3', status: 'todo' },
    ];
    const ids = stageTasks(stage, tasks).list.map((t) => t.id);
    expect(ids).toEqual(['A-1', 'A-3']);
  });
  it('the real grey stage retires once signed, with its partials carried', () => {
    const real = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'harness/data/stages.json'), 'utf8')).stages.find((s) => s.id === 'grey');
    const tasks = [...real.tasks.map((id) => ({ id, title: 'x', status: 'done' })), ...real.carried.tasks.map((id) => ({ id, title: 'Grey test n', status: 'partial' }))];
    const st = stageState(real, tasks, { [real.signoff]: { at: '2026-11-19', words: 'I sign the final map' } });
    expect(st.state).toBe('retired');
  });
});
