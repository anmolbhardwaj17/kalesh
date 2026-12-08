// Tests for the RP-172 lanes (P2-944, flow audit E7): cp-trial, blender, world and people in partials.mjs LANES, task.mjs
// next --lane and tag, the LANE_WAITING sentinel, the lane order before bug-first, and harness/bin/lane_tag_rp172.mjs.
// Runs on a scratch copy (HARNESS_ROOT, HARNESS_STATE=local); about 20 short node spawns, well under 5 s.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LANES, partialLane, laneOf } from './partials.mjs';
import { computeNext } from './queue.mjs';
import { laneLists, tagPlan, tagLine } from './lane_tag_rp172.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NEW = ['cp-trial', 'blender', 'world', 'people'];
const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 2, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });

const PLAN = { rp172: { lanes: {
  world: ['P2-824', 'P2-944', 'P2-945', 'P2-573', 'P2-475'],
  blender: ['P2-826', 'P2-830'],
  'cp-trial': ['P2-825', 'P2-831'],
  people: ['P2-806', 'P2-807'],
  _checkouts: { world: 'main checkout' },
} } };
const BACKLOG = () => ({
  phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }],
  tasks: [
    task('P2-824', 'People cost now', { status: 'done', order: 10 }),
    task('P2-944', 'Lanes in the task tool', { order: 40 }),
    task('P2-945', 'Brief digest carries the asset pipeline', { order: 70 }),
    task('P2-573', 'Undrawn wheel contacts on city_far_drive', { kind: 'bug', order: 1270 }), // a bug at the lane's tail
    task('P2-475', 'Plain building masses on every frame tile', { lane: 'map', order: 580 }),
    task('P2-826', 'Wear from baked maps (A2)', { order: 20 }),
    task('P2-830', 'Bevel and weld pass (A3)', { order: 50, deps: ['P2-826', 'P2-825'] }),
    task('P2-825', 'Look-dev stage: a neutral scene', { order: 30 }),
    task('P2-831', 'Light calibration on the stage', { order: 60, deps: ['P2-825'] }),
    task('P2-863', 'Plan the move to Chandni Chowk', { order: 600 }),
    task('P2-806', 'Skin, neck and face of the people bench', { order: 1350, deps: ['P2-863'] }),
    task('P2-807', 'Bodies and poses of the people bench', { order: 1360, deps: ['P2-863'] }),
    task('P2-700', 'Golden street shop fronts follow-up', { status: 'partial', partial: { followup: 'P2-945', lane: 'main', reason: 'r' } }),
  ],
});

describe('RP-172 lanes (P2-944)', () => {
  let root;
  const env = () => ({ ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' });
  const node = (script, ...a) => spawnSync(process.execPath, [path.join(HERE, script), ...a], { env: env(), encoding: 'utf8' });
  const run = (...a) => node('task.mjs', ...a);
  const first = (...a) => run(...a).stdout.split('\n')[0];
  const backlogFile = () => path.join(root, 'harness', 'state', 'backlog.json');
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'lanes-rp172-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(path.join(root, 'harness', d), { recursive: true });
    fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(path.join(root, 'harness', 'state', 'state.json'), '{}');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'journal.md'), '');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'plan_RP168.json'), JSON.stringify(PLAN));
    fs.writeFileSync(backlogFile(), JSON.stringify(BACKLOG()));
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('the four new lanes are known; laneOf never infers them from a title', () => {
    for (const l of NEW) expect(LANES).toContain(l);
    expect(laneOf({ title: 'Blender wear pass for the world people' })).toBe('main');
    expect(laneOf({ title: 'x', lane: 'cp-trial' })).toBe('cp-trial');
  });

  it('laneLists and tagPlan: open tasks only, notes skipped, missing reported, unknown lane and double ids refused', () => {
    expect(Object.keys(laneLists(PLAN))).toEqual(['world', 'blender', 'cp-trial', 'people']);
    const r = tagPlan({ rp172: { lanes: { ...PLAN.rp172.lanes, people: [...PLAN.rp172.lanes.people, 'P2-999'] } } }, BACKLOG());
    expect(r.missing).toEqual(['P2-999']);
    expect(r.open).toBe(10); // P2-824 is done
    expect(r.tags.find((x) => x.id === 'P2-475')).toEqual({ id: 'P2-475', lane: 'world', from: 'map' });
    expect(r.tags.some((x) => x.id === 'P2-824')).toBe(false);
    expect(tagLine(r.tags[0])).toBe('node harness/bin/task.mjs tag P2-944 --lane world');
    expect(() => laneLists({ rp172: { lanes: { moon: ['P2-1'] } } })).toThrow(/lane moon/);
    expect(() => laneLists({ rp172: { lanes: { world: ['P2-1'], blender: ['P2-1'] } } })).toThrow(/two lanes/);
    expect(() => laneLists({})).toThrow(/no rp172.lanes/);
  });

  it('untagged, the lanes hand out nothing; after one tag loop each lane prints its first task, people waits', () => {
    expect(first('next', '--lane', 'blender')).toMatch(/^STUCK/);
    const printed = node('lane_tag_rp172.mjs');
    expect(printed.stdout).toContain('node harness/bin/task.mjs tag P2-826 --lane blender');
    expect(printed.stdout).toContain('# 10 to tag (of 10 open tasks in rp172.lanes)');
    expect(fs.readFileSync(backlogFile(), 'utf8')).toBe(JSON.stringify(BACKLOG())); // print mode writes nothing
    expect(node('lane_tag_rp172.mjs', '--check')).toMatchObject({ status: 1 });
    const ran = node('lane_tag_rp172.mjs', '--run');
    expect(ran.status, ran.stderr).toBe(0);
    expect(ran.stdout).toContain('tagged 10');
    expect(node('lane_tag_rp172.mjs', '--check')).toMatchObject({ status: 0, stdout: '0 untagged (of 10 open tasks in rp172.lanes)\n' });
    expect(first('next', '--lane', 'world')).toBe('TASK P2-944  [P2] Lanes in the task tool');
    expect(first('next', '--lane', 'blender')).toBe('TASK P2-826  [P2] Wear from baked maps (A2)');
    expect(first('next', '--lane', 'cp-trial')).toBe('TASK P2-825  [P2] Look-dev stage: a neutral scene');
    const people = run('next', '--lane', 'people').stdout;
    expect(people.split('\n')[0]).toBe('LANE_WAITING people');
    expect(people).toContain('First held: P2-806 (after P2-863)');
    expect(first('next', '--lane', 'main')).toBe('TASK P2-863  [P2] Plan the move to Chandni Chowk'); // untagged stays main
  });

  it('inside a lane the plan order goes before bug-first; a partial keeps the lane it was opened in', () => {
    const b = JSON.parse(fs.readFileSync(backlogFile(), 'utf8'));
    b.tasks.find((t) => t.id === 'P2-944').status = 'done';
    expect(computeNext(b, 'world').task.id).toBe('P2-945');
    expect(computeNext(b, null).task.id).toBe('P2-573'); // no lane: the old bug-first order
    const p = b.tasks.find((t) => t.id === 'P2-700');
    p.lane = 'world';
    expect(partialLane(p)).toBe('main');
    expect(computeNext(b, 'world', { replan: [{ id: 'RP-1' }] }).sentinel).toBe('REPLAN');
    expect(computeNext(b, 'blender', { replan: [{ id: 'RP-1' }] }).sentinel).not.toBe('REPLAN');
  });

  it('a wrong lane or flag still exits 2 with the usage', () => {
    const before = fs.readFileSync(backlogFile(), 'utf8');
    for (const a of [['next', '--lane', 'moon'], ['next', '--lane', 'Blender'], ['tag', 'P2-944', '--lane', 'moon'], ['next', '--lanes', 'world']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr, a.join(' ')).toMatch(/^ {2}(next|tag) /m);
    }
    expect(run('tag', '--help').stdout).toContain('--lane main|map|reel|cars|prep|cp-trial|blender|world|people|gameplay|auto');
    const bad = node('lane_tag_rp172.mjs', '--bogus');
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain('usage: node harness/bin/lane_tag_rp172.mjs');
    expect(fs.readFileSync(backlogFile(), 'utf8')).toBe(before);
  });
});
