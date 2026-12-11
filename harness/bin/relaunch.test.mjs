// P2-1141: the relaunch step's logic (relaunch_lib.mjs), its refusals in the driver (godotdriver.mjs runStep, no game
// needed), the milestone helper path of __runScript, and the command (relaunch.mjs). No harness state is touched: the
// save folders and scenario files live in a temp folder.
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_TIMEOUT_MS, checkScenarios, digestDiff, harnessSlots, nextQuery, parseRelaunchStep, progressDigest, projectName,
  quitReplyProblem, relaunchLine, relaunchRefusal, removeSlot, stripSaveArgs, userDataDir,
} from './relaunch_lib.mjs';
import { runStep, nestedScriptPath } from './godotdriver.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmps = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'relaunch-test-')); tmps.push(d); return d; };
afterEach(() => { while (tmps.length) fs.rmSync(tmps.pop(), { recursive: true, force: true }); });

const progress = (o = {}) => ({
  started: true, seq: 4, lead: 'driver', flagsSet: ['m01_bag', 'm01_done'],
  leads: { driver: { money: 750 }, cop: { money: 1200 }, fixer: { money: 500 } },
  missions: { M01: { passes: 1, bestS: 580, medal: 'silver' } },
  lastSave: { kind: 'autosave', reason: 'quit', ok: true, seq: 4 }, ...o,
});
const reply = (o = {}) => ({ window: true, progress: progress(), dir: '/x/saves_harness/4821/', slot: '4821', kept: true, ...o });

describe('parseRelaunchStep', () => {
  it('true keeps the scenario query and the default budget', () => {
    expect(parseRelaunchStep({ relaunch: true })).toEqual({ ok: true, query: null, timeoutMs: DEFAULT_TIMEOUT_MS });
  });
  it('an object may name the next query and the step a timeout', () => {
    expect(parseRelaunchStep({ relaunch: { query: 'time=19.5&spawn=cp_auto_stand' }, timeout: 90000 })).toEqual({ ok: true, query: 'time=19.5&spawn=cp_auto_stand', timeoutMs: 90000 });
    expect(parseRelaunchStep({ relaunch: {} }).query).toBe(null);
  });
  it('refuses unknown keys, bad values and a save fixture in the query', () => {
    expect(parseRelaunchStep({ relaunch: true, wait: 10 }).error).toMatch(/unknown key\(s\) wait/);
    expect(parseRelaunchStep({ relaunch: { query: 'a', fixture: 'm01' } }).error).toMatch(/unknown option\(s\) fixture/);
    expect(parseRelaunchStep({ relaunch: 'yes' }).error).toMatch(/must be true or \{query\}/);
    expect(parseRelaunchStep({ relaunch: false }).ok).toBe(false);
    expect(parseRelaunchStep({ relaunch: [1] }).ok).toBe(false);
    expect(parseRelaunchStep({ relaunch: { query: 3 } }).error).toMatch(/query must be a string/);
    expect(parseRelaunchStep({ relaunch: true, timeout: 500 }).error).toMatch(/10000 or more/);
    expect(parseRelaunchStep({ relaunch: true, timeout: 'x' }).ok).toBe(false);
    expect(parseRelaunchStep({ relaunch: { query: 'spawn=a&save-fixture=m01' } }).error).toMatch(/save fixture/);
    expect(parseRelaunchStep({ relaunch: { query: 'save-continue=9' } }).ok).toBe(false);
    expect(parseRelaunchStep({ shot: 'x' }).ok).toBe(false);
  });
});

describe('the next run args', () => {
  it('drops the save fixture and an older slot from args and queries, keeps the rest', () => {
    expect(stripSaveArgs(['--quality=low', '--save-fixture=m01', '--spawn=a', '--save-continue=12', '--save-fixtures-x'])).toEqual(['--quality=low', '--spawn=a', '--save-fixtures-x']);
    expect(stripSaveArgs(undefined)).toEqual([]);
    expect(nextQuery('time=19.5&spawn=cp_auto_stand&givers=on&save-fixture=m01', null)).toBe('time=19.5&spawn=cp_auto_stand&givers=on');
    expect(nextQuery('?save-fixture=m01', null)).toBe('');
    expect(nextQuery('time=16.5&spawn=pd01_auto_stand', 'time=19.5&spawn=cp_auto_stand')).toBe('time=19.5&spawn=cp_auto_stand');
    expect(nextQuery(undefined, undefined)).toBe('');
  });
});

describe('relaunchRefusal', () => {
  const live = { kind: 'godot', run: {}, client: {} };
  it('lets a live godot run through', () => expect(relaunchRefusal(live)).toBe(null));
  it('refuses a warm game, a closed or dead run, the web target and no page', () => {
    expect(relaunchRefusal({ ...live, warm: { port: 1 } })).toMatch(/warm game/);
    expect(relaunchRefusal({ ...live, closed: true })).toMatch(/closed/);
    expect(relaunchRefusal({ ...live, exited: true })).toMatch(/not running/);
    expect(relaunchRefusal({ kind: 'godot', run: null, client: null })).toMatch(/not running/);
    expect(relaunchRefusal({ kind: 'web' })).toMatch(/web target/);
    expect(relaunchRefusal(null)).toMatch(/no page/);
  });
});

describe('quitReplyProblem', () => {
  it('accepts the window path with the quit autosave and a kept plain slot', () => expect(quitReplyProblem(reply())).toBe(null));
  it('names each way the quit can fall short', () => {
    expect(quitReplyProblem(true)).toMatch(/window close path/);
    expect(quitReplyProblem(null)).toMatch(/window close path/);
    expect(quitReplyProblem(reply({ progress: null }))).toMatch(/no SaveGame/);
    expect(quitReplyProblem(reply({ progress: progress({ started: false }) }))).toMatch(/never started/);
    expect(quitReplyProblem(reply({ progress: progress({ lastSave: { reason: 'vehicle_exit', ok: true } }) }))).toMatch(/quit autosave did not write/);
    expect(quitReplyProblem(reply({ progress: progress({ lastSave: { reason: 'quit', ok: false } }) }))).toMatch(/quit autosave did not write/);
    expect(quitReplyProblem(reply({ progress: progress({ lastSave: null }) }))).toMatch(/quit autosave did not write/);
    expect(quitReplyProblem(reply({ kept: false }))).toMatch(/did not keep/);
    expect(quitReplyProblem(reply({ slot: '../saves' }))).toMatch(/plain slot/);
    expect(quitReplyProblem(reply({ slot: '' }))).toMatch(/plain slot/);
  });
});

describe('the save digest', () => {
  it('is equal for the same save, whatever the key order', () => {
    const a = progressDigest(progress());
    const b = progressDigest(progress({ flagsSet: ['m01_done', 'm01_bag'], leads: { fixer: { money: 500 }, driver: { money: 750 }, cop: { money: 1200 } } }));
    expect(a).toEqual({ seq: 4, lead: 'driver', money: { cop: 1200, driver: 750, fixer: 500 }, flags: ['m01_bag', 'm01_done'], missions: { M01: { passes: 1, bestS: 580, medal: 'silver' } } });
    expect(digestDiff(a, b)).toEqual([]);
  });
  it('names every change: seq, lead, money, flags, missions', () => {
    const a = progressDigest(progress());
    const b = progressDigest(progress({ seq: 0, lead: 'cop', flagsSet: [], leads: { driver: { money: 300 }, cop: { money: 1200 }, fixer: { money: 500 } }, missions: {} }));
    const d = digestDiff(a, b);
    expect(d).toHaveLength(5);
    expect(d.join(' | ')).toMatch(/seq 4 -> 0 \| lead driver -> cop \| driver money 750 -> 300 \| flags \[m01_bag,m01_done\] -> \[\] \| missions/);
    expect(digestDiff(a, null)).toEqual(['no after digest']);
    expect(progressDigest(null)).toBe(null);
    expect(progressDigest({}).flags).toEqual([]);
  });
  it('the printed line carries the times, the load and both digests', () => {
    const d = progressDigest(progress());
    const line = relaunchLine({ quitMs: 1234, readyMs: 15000, controlMs: 17890, load: { avg1: 6.2, cores: 10, perCore: 0.62 }, slot: '4821', before: d, after: d, diff: [] });
    expect(line).toMatch(/quit 1\.2 s, ready 15\.0 s, quit to control back 17\.9 s \(load 6\.2 on 10 cores, 0\.62 per core\); slot 4821/);
    expect(line).toMatch(/before: seq 4, money .*"driver":750.*flags \[m01_bag m01_done\], missions M01/);
    expect(line).not.toMatch(/DIFF/);
    expect(relaunchLine({ before: null, after: d, diff: ['no before digest'] })).toMatch(/before: none[\s\S]*DIFF: no before digest/);
  });
});

describe('the driver step', () => {
  const ctx = (page) => ({ page, shotsDir: tmp(), shots: [] });
  it('refuses a bad step before it touches the game', async () => {
    const r = await runStep(ctx({ kind: 'godot', run: {}, client: {} }), { relaunch: 'now' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/must be true or \{query\}/);
  });
  it('refuses a warm game and a game that is gone', async () => {
    expect((await runStep(ctx({ kind: 'godot', warm: { port: 1 }, run: {}, client: {} }), { relaunch: true })).error).toMatch(/warm game/);
    expect((await runStep(ctx({ kind: 'godot', exited: true, run: {}, client: {} }), { relaunch: true })).error).toMatch(/not running/);
  });
  it('fails, without quitting, when the quit hook does not take the window path (an old game)', async () => {
    let calls = 0;
    const page = { kind: 'godot', run: { exited: new Promise(() => {}) }, client: { call: async () => { calls++; return true; } } };
    const r = await runStep(ctx(page), { relaunch: true });
    expect(calls).toBe(1);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/window close path/);
    expect(page.run.retired).toBeUndefined();
  });
  it('fails when the quit hook throws', async () => {
    const page = { kind: 'godot', run: {}, client: { call: async () => { throw new Error('not connected'); } } };
    expect((await runStep(ctx(page), { relaunch: true })).error).toMatch(/quit hook failed: not connected/);
  });
});

describe('__runScript helper paths', () => {
  it('takes scripts and milestone play scripts, nothing else', () => {
    expect(nestedScriptPath('harness/verify/milestones/M01.js')).toBe(path.join(ROOT, 'harness/verify/milestones/M01.js'));
    expect(nestedScriptPath('harness/verify/scripts/gp_slice_m01_m02.js')).toMatch(/gp_slice_m01_m02\.js$/);
    expect(() => nestedScriptPath('harness/verify/milestones/_TEMPLATE.js.txt')).toThrow(/not a script/);
    expect(() => nestedScriptPath('harness/bin/relaunch.mjs')).toThrow(/not a script/);
    expect(() => nestedScriptPath('harness/verify/milestones/../../bin/x.js')).toThrow(/not a script/);
  });
});

describe('checkScenarios', () => {
  it('passes the real scenarios file', () => {
    const r = checkScenarios(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/verify/scenarios.json'), 'utf8')).scenarios);
    expect(r.steps).toBeGreaterThanOrEqual(2);
    expect(r.problems).toEqual([]);
  });
  it('flags a first step relaunch, a headless one and a bad option', () => {
    const r = checkScenarios([
      { name: 'a', steps: [{ relaunch: true }] },
      { name: 'b', headless: true, steps: [{ script: 'x' }, { relaunch: true }] },
      { name: 'c', steps: [{ script: 'x' }, { relaunch: { query: 'save-fixture=m01' } }] },
      { name: 'd', steps: [{ script: 'x' }] },
    ]);
    expect(r.steps).toBe(3);
    expect(r.problems.join('\n')).toMatch(/a step 1: a relaunch as the first step[\s\S]*b: a relaunch scenario must draw[\s\S]*c step 2: .*save fixture/);
  });
});

describe('user data and leftover folders', () => {
  it('finds the project name and the user data folder per platform', () => {
    expect(projectName('[application]\nconfig/name="Kalesh"\n')).toBe('Kalesh');
    expect(projectName('nothing')).toBe(null);
    expect(userDataDir('Kalesh', { platform: 'darwin', home: '/h' })).toBe('/h/Library/Application Support/Godot/app_userdata/Kalesh');
    expect(userDataDir('Kalesh', { platform: 'linux', home: '/h', env: {} })).toBe('/h/.local/share/godot/app_userdata/Kalesh');
    expect(userDataDir('Kalesh', { platform: 'win32', home: 'C:/h', env: { APPDATA: 'C:/a' } })).toBe(path.join('C:/a', 'Godot', 'app_userdata', 'Kalesh'));
  });
  it('lists folders by their newest file and removes only saves_harness folders', () => {
    const dir = path.join(tmp(), 'saves_harness');
    fs.mkdirSync(path.join(dir, '111'), { recursive: true });
    fs.mkdirSync(path.join(dir, '222'), { recursive: true });
    fs.writeFileSync(path.join(dir, '111', 'default.auto.json'), '{}');
    fs.writeFileSync(path.join(dir, 'stray.txt'), 'x');
    const old = (Date.now() - 10 * 3600000) / 1000;
    fs.utimesSync(path.join(dir, '111', 'default.auto.json'), old, old);
    fs.utimesSync(path.join(dir, '111'), old, old);
    const slots = harnessSlots(dir);
    expect(slots.map((s) => [s.name, s.leftover])).toEqual([['111', true], ['222', false]]);
    expect(harnessSlots(path.join(dir, 'missing'))).toEqual([]);
    expect(removeSlot(path.join(dir, '111') + '/')).toBe(true);
    expect(fs.existsSync(path.join(dir, '111'))).toBe(false);
    expect(removeSlot(path.join(dir, '111'))).toBe(false);
    expect(() => removeSlot(path.join(dir, '..'))).toThrow(/refusing/);
    expect(() => removeSlot(tmp())).toThrow(/refusing/);
  });
});

describe('relaunch.mjs', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'harness/bin/relaunch.mjs'), ...a], { encoding: 'utf8' });
  it('prints its usage for --help and exits 0', () => {
    const r = run('--help');
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^usage: node harness\/bin\/relaunch\.mjs/);
  });
  it('a wrong flag or a stray word prints the usage and exits non-zero', () => {
    for (const a of [['--bogus'], ['check'], ['--clean']]) {
      const r = run(...a);
      expect(r.status).toBe(2);
      expect(r.stdout).toMatch(/usage: node harness\/bin\/relaunch\.mjs/);
    }
    expect(run('--leftovers', '--max-age-h', '-1').status).toBe(2);
  });
  it('lints a scenarios file: 0 when clean, 1 with a problem', () => {
    const d = tmp();
    const good = path.join(d, 'good.json');
    const badF = path.join(d, 'bad.json');
    fs.writeFileSync(good, JSON.stringify({ scenarios: [{ name: 'g', steps: [{ script: 'x' }, { relaunch: true }] }] }));
    fs.writeFileSync(badF, JSON.stringify({ scenarios: [{ name: 'b', steps: [{ relaunch: { query: 'save-fixture=m01' } }] }] }));
    expect(run('--scenarios', good).status).toBe(0);
    const r = run('--check', '--scenarios', badF);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/2 problem\(s\)/);
  });
  it('lists and cleans leftovers in a given folder', () => {
    const dir = path.join(tmp(), 'saves_harness');
    fs.mkdirSync(path.join(dir, '333'), { recursive: true });
    const old = (Date.now() - 30 * 3600000) / 1000;
    fs.utimesSync(path.join(dir, '333'), old, old);
    expect(run('--leftovers', '--dir', dir).stdout).toMatch(/1 leftover\(s\)[\s\S]*333 .*leftover/);
    expect(fs.existsSync(path.join(dir, '333'))).toBe(true);
    const r = run('--leftovers', '--clean', '--dir', dir);
    expect(r.stdout).toMatch(/333 .*leftover removed/);
    expect(fs.existsSync(path.join(dir, '333'))).toBe(false);
  });
});
