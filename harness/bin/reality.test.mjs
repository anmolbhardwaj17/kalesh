// P2-137: the reality.mjs command line on a scratch copy of the harness (HARNESS_ROOT plus HARNESS_STATE=local, never
// the real state): usage and wrong flags, the refused counting score, the judge import and the scorer counts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { LINES } from '../../tools/reality/scores.mjs';

const CLI = path.join(import.meta.dirname, 'reality.mjs');
const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));

describe('reality.mjs CLI on a scratch root', () => {
  let root;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), JSON.stringify(data)); };
  const J = (rel) => JSON.parse(fs.readFileSync(f(rel), 'utf8'));
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const report = { _doc: 'Look judge report (P2-136)', zone: 'RL-01', at: '2026-11-18T07:12:14.332Z', verdict: 'not_final', packet: 'harness/reports/judge/RL-01/2026-11-18_1', judge: { '.claude/agents/look-judge.md': 'abc' }, objects: [
    { id: 'plot_bench', view: 'v15', scores: { ...all(5), consistency: 6 }, note: 'one block' },
    { id: 'plot_lamp', view: 'v16', scores: { ...all(9), consistency: 9 }, note: 'reads as the real one' },
    { id: 'wall_chain', scores: { shape: 4 } },
  ] };

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'reality-'));
    put('harness/kit.config.json', { game: 'T' });
    put('harness/data/reality_catalog.json', { entries: [{ id: 'plot_bench', name: 'Bench', kind: 'street_prop' }, { id: 'plot_lamp', name: 'Lamp', kind: 'street_light' }, { id: 'plot_bins', name: 'Bins', kind: 'street_prop' }] });
    put('harness/data/reality_scores.json', { _doc: 'scores', objects: [
      { id: 'plot_bench', date: '2026-11-15', by: 'builder (P2-069 first sweep, self score)', scores: all(8.5), average: 8.5, pass: true },
      { id: 'plot_bins', date: '2026-11-15', by: 'builder', scores: all(3.5), average: 3.5, pass: false },
    ] });
    put('harness/data/judge/RL-01/2026-11-18.json', report);
    put('harness/data/not_a_report.json', report);
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('--help prints the usage; a wrong command, flag or stray word prints it and exits 2', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toMatch(/^usage: node harness\/bin\/reality.mjs <command>/);
    expect(h.stdout).toContain('judge <harness/data/judge/<zone>/<date>.json>');
    expect(h.stdout).not.toContain('import ');
    for (const a of [[], ['nope'], ['list', '--bogus'], ['coverage', 'extra'], ['scorers', '--wirte'], ['judge', 'a.json', '--force']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout, a.join(' ')).toContain('usage: node harness/bin/reality.mjs');
    }
  });
  it('a builder cannot write a counting score: --scorer judge, critic or owner is refused and nothing is written', () => {
    const before = fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8');
    for (const s of ['judge', 'critic', 'owner', 'verifier']) {
      const r = run('score', 'plot_bins', '--scorer', s, ...LINES.flatMap((l) => [`--${l}`, '9']), '--sheet', 'no');
      expect(r.status, s).toBe(2);
      expect(r.stdout, s).toMatch(/score refused: this command writes builder self scores only/);
    }
    expect(fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8')).toBe(before);
  });
  it('a builder self score that meets the bar is recorded unverified, never a pass', () => {
    const r = run('score', 'plot_bins', ...LINES.flatMap((l) => [`--${l}`, '9']), '--note', 'new bins', '--sheet', 'no');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toContain('UNVERIFIED');
    const rec = J('harness/data/reality_scores.json').objects.find((o) => o.id === 'plot_bins');
    expect(rec).toMatchObject({ scorer: 'builder', verified: false, meets: true, pass: false, status: 'unverified', by: 'builder (self score)' });
    expect(run('list', '--scorer', 'builder').stdout).toMatch(/9\.00 {2}unverified {2}builder unverified +plot_bins/);
  });
  it('judge --check writes nothing; judge records the report as scorer judge; a file outside harness/data/judge is refused', () => {
    const before = fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8');
    const c = run('judge', 'harness/data/judge/RL-01/2026-11-18.json', '--check');
    expect(c.status, c.stdout).toBe(0);
    expect(c.stdout).toContain('would record 2 judge scores');
    expect(fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8')).toBe(before);
    const no = run('judge', 'harness/data/not_a_report.json');
    expect(no.status).toBe(1);
    expect(no.stdout).toMatch(/judge report refused: harness\/data\/not_a_report.json is not a judge report/);
    const r = run('judge', 'harness/data/judge/RL-01/2026-11-18.json');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/recorded 2 judge scores .*plot_bench 5 REDO, plot_lamp 9 PASS/);
    expect(r.stdout).toMatch(/skipped wall_chain: not scored on every line/);
    const objs = J('harness/data/reality_scores.json').objects;
    expect(objs.find((o) => o.id === 'plot_lamp')).toMatchObject({ scorer: 'judge', verified: true, pass: true, status: 'ok', extra: { consistency: 9 } });
    expect(objs.find((o) => o.id === 'plot_bench')).toMatchObject({ scorer: 'judge', pass: false, history: [{ scorer: 'builder', average: 8.5, pass: false }] });
  });
  it('scorers counts per scorer and --write fills the scorer fields of old rows; coverage shows the counts', () => {
    put('harness/data/reality_scores.json', { objects: [...J('harness/data/reality_scores.json').objects, { id: 'tunnel_wall', by: 'builder (self score)', scores: all(8.5), average: 8.5, pass: true }] });
    expect(run('scorers').stdout).toContain('reality scores: 4 scored entries; builder 2, critic 0, judge 2, owner 0; counting (critic, judge, owner) 2, unverified 2');
    expect(run('scorers', '--write').status).toBe(0);
    expect(J('harness/data/reality_scores.json').objects.find((o) => o.id === 'tunnel_wall')).toMatchObject({ scorer: 'builder', verified: false, meets: true, pass: false });
    const cov = run('coverage').stdout;
    expect(cov).toContain('ok 1, unverified 1, redo 1');
    expect(cov).toContain('scores by scorer: builder 2, critic 0, judge 2, owner 0; 2 count, 2 unverified');
  });
});
