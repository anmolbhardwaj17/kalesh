// Source ladder check (P2-948). The first block checks the real docs and config (read only); the rest prove the logic on
// fixtures and, for the CLI, on a scratch copy in the OS temp folder (HARNESS_ROOT plus HARNESS_STATE=local), never on
// the real backlog or state.
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CONFIG_REL, USAGE, norm, hasLine, configErrors, taskText, missingLines, auditBacklog, sectionText, auditDocs } from './sourceladder.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(REPO, 'harness', 'bin', 'sourceladder.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(REPO, CONFIG_REL), 'utf8'));
const SEARCH = CFG.lines.search.text;
const MESH = CFG.lines.mesh.text;
const tmps = [];
afterAll(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true }); });
const write = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const task = (id, over = {}) => ({ id, title: `task ${id}`, desc: '', accept: [SEARCH, MESH], lane: 'blender', type: 'prop', status: 'todo', ...over });

describe('real docs and config', () => {
  it('the config is well formed and its own line texts match their keys', () => {
    expect(configErrors(CFG)).toEqual([]);
    expect(hasLine(SEARCH, CFG.lines.search.keys)).toBe(true);
    expect(hasLine(MESH, CFG.lines.mesh.keys)).toBe(true);
  });
  it('OWNER_EYE.md "How assets are made" and the BLENDER_TASKS.md header carry both lines', () => {
    expect(auditDocs(REPO, CFG)).toEqual([]);
  });
});

describe('matching', () => {
  it('ignores case, wrapping and extra spaces', () => {
    expect(norm('Search\n  RECORD')).toBe('search record');
    expect(hasLine('a SEARCH record over three\nlibraries, used or why not', CFG.lines.search.keys)).toBe(true);
  });
  it('needs every key: a search line without "three libraries" fails', () => {
    expect(hasLine('Search record: what was found, used or why not', CFG.lines.search.keys)).toBe(false);
  });
  it('reads title, description and acceptance, not notes', () => {
    expect(missingLines(task('A', { accept: [], desc: `${SEARCH}. ${MESH}` }), CFG)).toEqual([]);
    expect(missingLines(task('B', { accept: [], notes: [SEARCH, MESH] }), CFG)).toEqual(['search', 'mesh']);
    expect(missingLines(task('C', { accept: SEARCH }), CFG)).toEqual(['mesh']);
    expect(taskText({ title: 'x' })).toBe('x');
  });
});

describe('auditBacklog', () => {
  const tasks = [
    task('OK'),
    task('NOSEARCH', { accept: [MESH] }),
    task('NOMESH', { accept: [SEARCH] }),
    task('DONE', { status: 'done', accept: [] }),
    task('SKIP', { status: 'skipped', accept: [] }),
    task('PART', { status: 'partial', accept: [] }),
    task('TOOL', { type: 'tooling', accept: [] }),
    task('OTHERLANE', { lane: 'world', accept: [] }),
    task('EX', { type: 'vehicle', accept: [] }),
  ];
  const cfg = { ...CFG, exempt: { EX: 'already sourced', GONE: 'old row' } };
  it('counts open asset tasks of the lane missing a line, partial counts as open', () => {
    const a = auditBacklog(tasks, cfg);
    expect(a.missing.map((m) => [m.id, m.lines])).toEqual([['NOSEARCH', ['search']], ['NOMESH', ['mesh']], ['PART', ['search', 'mesh']]]);
    expect(a.checked).toBe(4);
  });
  it('skips closed, tooling and other lane tasks; exemptions are listed, a gone one is stale', () => {
    const a = auditBacklog(tasks, cfg);
    expect(a.exempt).toEqual(['EX']);
    expect(a.stale).toEqual(['GONE']);
  });
  it('another lane list widens the scope', () => {
    expect(auditBacklog(tasks, cfg, ['blender', 'world']).missing.map((m) => m.id)).toContain('OTHERLANE');
  });
  it('an empty or missing task list checks nothing', () => {
    expect(auditBacklog(undefined, cfg).checked).toBe(0);
    expect(auditBacklog([null], cfg).missing).toEqual([]);
  });
});

describe('config refusal', () => {
  it('refuses an exemption without a reason, a line without keys, empty lanes', () => {
    const bad = { ...CFG, lanes: [], lines: { search: { keys: [] }, mesh: CFG.lines.mesh }, exempt: { X: ' ' } };
    expect(configErrors(bad)).toEqual(['line "search" has no keys', 'lanes is empty', 'exemption X has no reason']);
    expect(configErrors(null)).toEqual(['config is not an object']);
  });
});

describe('docs', () => {
  const doc = `# T\n\nintro ${SEARCH}\n\n## How assets are made\n- ${MESH}\n\n### sub\nmore\n\n## Next\n- ${SEARCH}\n`;
  it('a section runs to the next heading of its level, sub headings included', () => {
    const s = sectionText(doc, '## How assets are made');
    expect(s).toContain('### sub');
    expect(s).not.toContain('## Next');
    expect(sectionText(doc, '## Missing')).toBe(null);
  });
  it('the header is the text before the first ## heading', () => {
    expect(sectionText(doc, null)).toContain('intro');
    expect(sectionText(doc, null)).not.toContain('How assets');
  });
  it('names the missing line, a missing section and a missing file', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sourceladder-')); tmps.push(root);
    write(root, 'a.md', doc);
    const cfg = { ...CFG, docs: [{ file: 'a.md', section: '## How assets are made' }, { file: 'a.md', section: null }, { file: 'a.md', section: '## Gone' }, { file: 'b.md', section: null }] };
    expect(auditDocs(root, cfg)).toEqual([
      { file: 'a.md', section: '## How assets are made', lines: ['search'] },
      { file: 'a.md', section: null, lines: ['mesh'] },
      { file: 'a.md', section: '## Gone', lines: ['section'] },
      { file: 'b.md', section: null, lines: ['file'] },
    ]);
  });
});

describe('CLI on a scratch copy', () => {
  function scratch(tasks, cfgOver = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sourceladder-')); tmps.push(root);
    write(root, CONFIG_REL, JSON.stringify({ ...CFG, exempt: {}, ...cfgOver }));
    for (const d of CFG.docs) write(root, d.file, fs.readFileSync(path.join(REPO, d.file), 'utf8'));
    write(root, 'harness/state/backlog.json', JSON.stringify({ tasks }));
    return root;
  }
  const cli = (root, args = []) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });

  it('prints 0 and exits 0 when every task carries both lines', () => {
    const r = cli(scratch([task('A'), task('T', { type: 'tooling', accept: [] })]));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/^0 open blender lane tasks without both lines \(1 checked, 0 exempt\)/);
    expect(r.stdout).toContain('docs: 2 carry both lines');
  });
  it('lists a task missing a line and exits 1; --json carries the same', () => {
    const root = scratch([task('A'), task('B', { accept: [SEARCH] })]);
    const r = cli(root);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^1 open blender lane tasks/);
    expect(r.stdout).toContain('B prop missing mesh');
    const j = JSON.parse(cli(root, ['--json']).stdout);
    expect(j.missing.map((m) => m.id)).toEqual(['B']);
  });
  it('a doc without the lines fails the run', () => {
    const root = scratch([task('A')]);
    write(root, 'harness/design/BLENDER_TASKS.md', '# Blender tasks\n\n## A\n');
    const r = cli(root);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('BLENDER_TASKS.md header missing search and mesh');
  });
  it('a wrong flag or a stray word prints the usage and exits 2; --help exits 0', () => {
    const root = scratch([task('A')]);
    for (const args of [['--bogus'], ['extra']]) {
      const r = cli(root, args);
      expect(r.status).toBe(2);
      expect(r.stdout).toContain(USAGE);
    }
    expect(cli(root, ['--lane']).status).toBe(2);
    const h = cli(root, ['--help']);
    expect(h.status).toBe(0);
    expect(h.stdout).toContain(USAGE);
  });
  it('refuses an exemption without a reason (exit 2)', () => {
    const r = cli(scratch([task('A')], { exempt: { A: '' } }));
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('exemption A has no reason');
  });
});
