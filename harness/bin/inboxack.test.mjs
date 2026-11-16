// P2-221: inbox-ack refuses an id that is not an open inbox message (a typo, or a message already acknowledged), writes
// nothing and prints the open ids. CLI runs use a scratch root (HARNESS_ROOT, HARNESS_STATE=local), never the real state.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

vi.setConfig({ testTimeout: 30000 });
const TASK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'task.mjs');

describe('task.mjs inbox-ack only accepts an open inbox message', () => {
  let root;
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const file = (...p) => path.join(root, 'harness', ...p);
  const ackFile = () => file('state', 'inbox_acks.jsonl');
  const acks = () => (fs.existsSync(ackFile()) ? fs.readFileSync(ackFile(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'inboxack-'));
    for (const d of ['state', 'data', 'reports', 'requests']) fs.mkdirSync(file(d), { recursive: true });
    fs.writeFileSync(file('kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(file('data', 'milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(file('state', 'state.json'), '{}');
    fs.writeFileSync(file('state', 'journal.md'), '');
    fs.writeFileSync(file('state', 'backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'P2', goal: '', exit: [], milestones: [], status: 'active', planned: true, playtest: [] }], tasks: [] }));
    fs.writeFileSync(file('state', 'inbox.jsonl'), ['mmwjg33ru', 'mmwjg4aaa'].map((id) => JSON.stringify({ id, ts: '2026-11-16T00:00:00Z', text: 'hello' })).join('\n') + '\n');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('an unknown id exits non-zero, writes nothing and prints the open ids', () => {
    const r = run('inbox-ack', 'mmwjg3x0n', '--reply', 'ok');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('inbox-ack mmwjg3x0n refused: not an open inbox message');
    expect(r.stderr).toContain('mmwjg33ru, mmwjg4aaa');
    expect(fs.existsSync(ackFile())).toBe(false);
    expect(fs.readFileSync(file('state', 'journal.md'), 'utf8')).toBe('');
  });

  it('an open id is acknowledged once; the same id again is refused and the others stay open', () => {
    const ok = run('inbox-ack', 'mmwjg33ru', '--reply', 'done');
    expect(ok.status, ok.stderr).toBe(0);
    expect(acks().map((a) => a.id)).toEqual(['mmwjg33ru']);
    const again = run('inbox-ack', 'mmwjg33ru', '--reply', 'again');
    expect(again.status).toBe(1);
    expect(again.stderr).toContain('Open ids: mmwjg4aaa');
    expect(acks()).toHaveLength(1);
  });

  it('with nothing open it says so', () => {
    fs.writeFileSync(file('state', 'inbox.jsonl'), '');
    const r = run('inbox-ack', 'x', '--reply', 'ok');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Open ids: (none)');
  });
});
