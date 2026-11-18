// P2-260: the counting write paths of reality.mjs on a scratch copy of the harness (HARNESS_ROOT plus HARNESS_STATE=local,
// a scratch git repo, never the real state): a verifier or critic report file is recorded as scorer critic through
// `reality.mjs critic <file>`, with its guards; a builder still cannot write a counting score.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { LINES } from '../../tools/reality/scores.mjs';

const CLI = path.join(import.meta.dirname, 'reality.mjs');
const row = (id, v, why = (l) => `${l} looks like the photo`) => `| ${id} | ${LINES.map((l) => `${v}: ${why(l)}`).join(' | ')} | reads as the real one |`;
const md = ({ role = 'verifier', task = 'P2-155', commit, date = '2026-11-12', rows }) => [
  '# Critic report', '', `role: ${role}`, `task: ${task}`, `commit: ${commit}`, `date: ${date}`, '',
  `| kind | ${LINES.join(' | ')} | why |`, `|${'---|'.repeat(LINES.length + 2)}`, ...rows, '',
].join('\n');

describe('reality.mjs critic on a scratch root', () => {
  let root;
  let sha;
  let other;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), typeof data === 'string' ? data : JSON.stringify(data)); };
  const J = (rel) => JSON.parse(fs.readFileSync(f(rel), 'utf8'));
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).stdout.trim();
  const scoresText = () => fs.readFileSync(f('harness/data/reality_scores.json'), 'utf8');

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'reality-critic-'));
    put('harness/kit.config.json', { game: 'T' });
    put('harness/state/backlog.json', { tasks: [{ id: 'P2-155', title: 'props' }, { id: 'P2-154', title: 'kinds' }] });
    put('harness/data/reality_catalog.json', { entries: [{ id: 'plot_bench', name: 'Bench', kind: 'street_prop' }, { id: 'plot_lamp', name: 'Lamp', kind: 'street_light' }] });
    put('harness/data/asset_library.json', { kinds: [{ id: 'bollard_steel', name: 'Bollard' }] });
    put('harness/data/reality_scores.json', { _doc: 'scores', objects: [
      { id: 'plot_bench', date: '2026-11-15', scorer: 'builder', by: 'builder (self score)', scores: Object.fromEntries(LINES.map((l) => [l, 9])), average: 9, pass: false, meets: true },
      { id: 'plot_lamp', date: '2026-11-25', scorer: 'owner', by: 'owner (Props page)', scores: Object.fromEntries(LINES.map((l) => [l, 9])), average: 9, pass: true, meets: true },
    ] });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-q', '-m', 'base');
    other = git('rev-parse', '--short', 'HEAD');
    put('w.txt', 'work');
    git('add', '-A');
    git('commit', '-q', '-m', '[P2-155] Golden street props 1 to 15 (verifying)');
    sha = git('rev-parse', '--short', 'HEAD');
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('the usage names the critic command and its file format; a wrong flag prints it and exits 2', () => {
    const h = run('--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toContain('critic <report.md|report.json> [--check]');
    const r = run('critic', 'x.md', '--force');
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('usage: node harness/bin/reality.mjs');
  });

  it('a verifier rescore counts: the markdown table is recorded as scorer critic and kept under harness/data/critic', () => {
    put('rep.md', md({ commit: sha, rows: [row('plot_bench', 8.5), row('bollard_steel', 6, (l) => `${l}: too clean`)] }));
    const c = run('critic', 'rep.md', '--check');
    expect(c.status, c.stdout).toBe(0);
    expect(c.stdout).toContain('would record 2 critic scores');
    expect(fs.existsSync(f('harness/data/critic'))).toBe(false);
    const r = run('critic', 'rep.md');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/recorded 2 critic scores \(verifier P2-155 at [0-9a-f]{7}\).*plot_bench 8\.5 PASS, bollard_steel 6 REDO/);
    const objs = J('harness/data/reality_scores.json').objects;
    const bench = objs.find((o) => o.id === 'plot_bench');
    expect(bench).toMatchObject({ scorer: 'critic', verified: true, meets: true, pass: true, status: 'ok', task: 'P2-155', date: '2026-11-12', notes: 'reads as the real one' });
    expect(bench.by).toMatch(/^verifier P2-155 [0-9a-f]{7}$/);
    expect(bench.why.shape).toBe('shape looks like the photo');
    expect(bench.history[0]).toMatchObject({ scorer: 'builder', average: 9, pass: false });
    expect(objs.find((o) => o.id === 'bollard_steel')).toMatchObject({ scorer: 'critic', pass: false, status: 'redo' });
    const kept = fs.readdirSync(f('harness/data/critic/P2-155'));
    expect(kept).toEqual(['2026-11-12.json']);
    expect(bench.source.report).toBe('harness/data/critic/P2-155/2026-11-12.json');
    expect(J('harness/data/critic/P2-155/2026-11-12.json')).toMatchObject({ role: 'verifier', task: 'P2-155', objects: [{ id: 'plot_bench' }, { id: 'bollard_steel' }] });
    expect(run('coverage').stdout).toMatch(/critic 2/);
  });

  it('the same report is not recorded twice', () => {
    const before = scoresText();
    const r = run('critic', 'rep.md');
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/already recorded in harness\/data\/critic\/P2-155\/2026-11-12.json/);
    expect(scoresText()).toBe(before);
  });

  it('refuses a builder report, an unknown task, a commit without the task and a future date; nothing is written', () => {
    const before = scoresText();
    const cases = [
      [md({ role: 'builder', commit: sha, rows: [row('plot_bench', 9)] }), /role builder cannot score/],
      [md({ role: '', commit: sha, rows: [row('plot_bench', 9)] }), /no role/],
      [md({ task: 'P2-999', commit: sha, rows: [row('plot_bench', 9)] }), /task P2-999 is not in the backlog/],
      [md({ commit: 'deadbeef', rows: [row('plot_bench', 9)] }), /commit deadbeef is not a commit of this repo/],
      [md({ commit: other, rows: [row('plot_bench', 9)] }), /does not hold the work of P2-155/],
      [md({ commit: sha, date: '2031-01-01', rows: [row('plot_bench', 9)] }), /in the future/],
      [md({ commit: sha, rows: [] }), /no objects/],
    ];
    for (const [text, re] of cases) {
      put('bad.md', text);
      const r = run('critic', 'bad.md');
      expect(r.status, r.stdout).toBe(1);
      expect(r.stdout).toMatch(/critic report refused/);
      expect(r.stdout).toMatch(re);
    }
    expect(scoresText()).toBe(before);
  });

  it('skips rows with a missing line, a missing why under 8, an unknown kind or a newer owner score', () => {
    const noWhy = `| plot_bench | ${LINES.map((l) => (l === 'wear' ? '5' : '9')).join(' | ')} | fine overall |`;
    const short = `| plot_bench | ${LINES.slice(0, 7).map(() => '9: fine').join(' | ')} |  | ok |`;
    put('skip.md', md({ commit: sha, date: '2026-11-13', rows: [noWhy, row('no_such_kind', 9), row('plot_lamp', 4)] }));
    const r = run('critic', 'skip.md');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toContain('recorded 0 critic scores');
    expect(r.stdout).toMatch(/skipped plot_bench: no why for wear \(5\)/);
    expect(r.stdout).toMatch(/skipped no_such_kind: not a known object kind/);
    expect(r.stdout).toMatch(/skipped plot_lamp: a newer owner score \(2026-11-25\) stands/);
    put('short.md', md({ commit: sha, date: '2026-11-14', rows: [short] }));
    expect(run('critic', 'short.md').stdout).toMatch(/skipped plot_bench: not scored on every line \(game: missing\)/);
    expect(fs.readdirSync(f('harness/data/critic/P2-155'))).toEqual(['2026-11-12.json']);
  });

  it('reads the JSON form too (kind or id, a why per line)', () => {
    const all = (v) => Object.fromEntries(LINES.map((l) => [l, v]));
    put('rep.json', { role: 'critic', task: 'P2-155', commit: sha, date: '2026-11-15', objects: [{ kind: 'plot_bench', scores: all(7), why: Object.fromEntries(LINES.map((l) => [l, `${l} is off`])) }] });
    const r = run('critic', 'rep.json');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/recorded 1 critic scores \(critic P2-155/);
    expect(J('harness/data/reality_scores.json').objects.find((o) => o.id === 'plot_bench')).toMatchObject({ scorer: 'critic', average: 7, status: 'redo', source: { report: 'harness/data/critic/P2-155/2026-11-15.json', role: 'critic' } });
  });

  it('a builder still cannot write a counting score through score', () => {
    const before = scoresText();
    for (const s of ['critic', 'owner', 'judge', 'verifier']) {
      const r = run('score', 'plot_bench', '--scorer', s, ...LINES.flatMap((l) => [`--${l}`, '9']), '--sheet', 'no');
      expect(r.status, s).toBe(2);
      expect(r.stdout).toMatch(/score refused/);
    }
    // --by verifier (the old verifier step) stays a builder self score, never a pass
    const v = run('score', 'plot_bench', ...LINES.flatMap((l) => [`--${l}`, '9']), '--by', 'verifier', '--sheet', 'no');
    expect(v.status).toBe(0);
    expect(J('harness/data/reality_scores.json').objects.find((o) => o.id === 'plot_bench')).toMatchObject({ scorer: 'builder', pass: false, status: 'unverified' });
    expect(scoresText()).not.toBe(before);
  });
});
