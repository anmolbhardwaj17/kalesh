// The complaint ledger command (P2-133) on a scratch copy of the harness (HARNESS_ROOT plus HARNESS_STATE=local), never
// on the real state: a new complaint in a class with an enforced check opens a priority 1 bug on that check through
// task.mjs add; one with no enforced check opens none; refusals and wrong flags exit non-zero with the usage line.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './ledger.mjs';

vi.setConfig({ testTimeout: 60000 });
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL = path.resolve(HERE, '..', '..');
const LEDGER = path.join(HERE, 'ledger.mjs');

describe('ledger.mjs arguments', () => {
  it('knows its commands and flags', () => {
    expect(parseArgs(['coverage', '--inbox', 'x.jsonl'])).toEqual({ cmd: 'coverage', o: { inbox: 'x.jsonl' }, bad: null });
    expect(parseArgs(['add', '--dry']).o).toEqual({ dry: true });
    expect(parseArgs([]).cmd).toBe('help');
    expect(parseArgs(['status', '--help']).cmd).toBe('help');
    expect(parseArgs(['nonsense']).bad).toBe('unknown command nonsense');
    expect(parseArgs(['coverage', '--bogus']).bad).toBe('unknown flag --bogus for coverage');
    expect(parseArgs(['check', 'stray']).bad).toBe('unexpected argument stray');
  });
});

describe('ledger.mjs on a scratch root', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [LEDGER, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const backlog = () => JSON.parse(fs.readFileSync(path.join(root, 'harness', 'state', 'backlog.json'), 'utf8'));
  const ledger = () => JSON.parse(fs.readFileSync(path.join(root, 'harness', 'data', 'benchmark_complaints.json'), 'utf8'));
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(path.join(root, 'harness', d), { recursive: true });
    fs.writeFileSync(path.join(root, 'harness', 'kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    for (const f of ['benchmark.json', 'rules.json', 'reality_jobs.json']) fs.copyFileSync(path.join(REAL, 'harness', 'data', f), path.join(root, 'harness', 'data', f));
    const real = JSON.parse(fs.readFileSync(path.join(REAL, 'harness', 'data', 'benchmark_complaints.json'), 'utf8'));
    fs.writeFileSync(path.join(root, 'harness', 'data', 'benchmark_complaints.json'), JSON.stringify({ ledger: real.ledger, complaints: real.complaints.slice(0, 3), notViews: [], triage: { mmtriage01: 'process' }, held: {} }));
    fs.writeFileSync(path.join(root, 'harness', 'state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'Pilot', goal: '', exit: ['x'], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [] }));
    fs.writeFileSync(path.join(root, 'harness', 'state', 'state.json'), '{}');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'decisions.md'), '# Decisions\n');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'journal.md'), '');
    fs.writeFileSync(path.join(root, 'harness', 'state', 'inbox.jsonl'), [
      { id: 'mmwg9fjb8', ts: '2026-11-14T10:25:00Z', text: 'tube light', source: 'terminal' },
      { id: 'mmtriage01', ts: '2026-11-14T11:00:00Z', text: 'what is running', source: 'terminal' },
      { id: 'mmuncover1', ts: '2026-11-14T12:00:00Z', text: 'this wall looks fake', source: 'terminal' },
    ].map((m) => JSON.stringify(m)).join('\n') + '\n');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('a new complaint in a class with an enforced check creates a priority 1 bug on that check', () => {
    const r = run('add', '--id', 'c_new_glow', '--date', '2026-11-18', '--said', 'the lamp glow is a blob again', '--class', 'light_logic', '--rule', 'glow_natural', '--views', 'lamps_ito_night_d60', '--inbox', 'mmnew00001');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('bug on the check: added P2-001');
    const t = backlog().tasks;
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ priority: 1, kind: 'bug', type: 'bug', status: 'todo' });
    expect(t[0].title).toBe('Check missed a light_logic complaint: critic:glow_natural (c_new_glow)');
    expect(t[0].desc).toContain('the lamp glow is a blob again');
    expect(t[0].accept.length).toBeGreaterThanOrEqual(3);
    expect(ledger().complaints.map((c) => c.id)).toContain('c_new_glow');
  });
  it('a complaint with no enforced judging check is filed with no bug', () => {
    const r = run('add', '--id', 'r_new', '--said', 'too many transitions again', '--class', 'reel', '--rule', 'ci_few_transitions', '--reel', 'reel of 18 Nov');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('no enforced check in class reel: no bug');
    expect(backlog().tasks).toHaveLength(0);
  });
  it('--dry prints the task.mjs command and writes nothing', () => {
    const r = run('add', '--id', 'c_dry', '--said', 'x', '--class', 'light_logic', '--rule', 'night_colour', '--views', 'lamps_cp_night_d15', '--dry');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('DRY task.mjs add --phase P2');
    expect(r.stdout).toContain('--priority 1 --kind bug');
    expect(backlog().tasks).toHaveLength(0);
    expect(ledger().complaints.map((c) => c.id)).not.toContain('c_dry');
  });
  it('refuses a complaint with no view, an unknown class or a duplicate id, and files nothing', () => {
    expect(run('add', '--id', 'c_x', '--said', 'x', '--class', 'light_logic', '--rule', 'glow_natural').status).toBe(2);
    expect(run('add', '--id', 'c_x', '--said', 'x', '--class', 'pretty', '--rule', 'glow_natural', '--views', 'lamps_cp_night_d15').status).toBe(2);
    const dup = run('add', '--id', ledger().complaints[0].id, '--said', 'x', '--class', 'light_logic', '--rule', 'glow_natural', '--views', 'lamps_cp_night_d15');
    expect(dup.status).toBe(2);
    expect(dup.stdout).toContain('duplicate id');
    expect(run('add', '--said', 'x').status).toBe(2);
    expect(backlog().tasks).toHaveLength(0);
  });
  it('coverage names the inbox message no complaint or triage covers, and exits 1', () => {
    const r = run('coverage');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('3 inbox messages');
    expect(r.stdout).toContain('missing: mmuncover1');
  });
  it('a wrong flag or command prints the usage line and exits non-zero', () => {
    const a = run('coverage', '--bogus');
    expect(a.status).toBe(2);
    expect(a.stdout).toContain('unknown flag --bogus');
    expect(a.stdout).toContain('Usage: node harness/bin/ledger.mjs');
    expect(run('frobnicate').status).toBe(2);
    expect(run('--help').stdout).toContain('Usage: node harness/bin/ledger.mjs');
  });
});
