// P2-124: the rule registry. Coverage, validation and counts on a fixture, then the real registry.
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { norm, ruleLines, anchorFor, coverage, validate, counts, relink, makeResolver, boardRules, dashboardSummary, stringifyRegistry } from './rules_lib.mjs';
import { DEFAULT_ROOT, readTexts, runValidate, loadRegistry } from './rules.mjs';
import { tripwire } from './tripwire.mjs';

const ROOT = DEFAULT_ROOT;
const FIX = 'harness/bin/fixtures/rules/RULES_FIXTURE.md';
const fixture = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/bin/fixtures/rules/rules_fixture.json'), 'utf8'));
const fixText = () => fs.readFileSync(path.join(ROOT, FIX), 'utf8');

describe('rule lines and anchors', () => {
  it('skips headings, blank lines, code, comments and table headers', () => {
    const ls = ruleLines(fixText());
    expect(ls.map((l) => l.line)).toEqual([3, 6, 7, 8, 12, 19]);
    expect(ls.find((l) => l.line === 12).norm).toBe('| ends | every road end is a junction |');
    expect(ls.find((l) => l.line === 19).norm).toBe('a numbered rule with bold words.');
  });
  it('norm drops list markers, bold and code marks', () => {
    expect(norm('  - **Bold** `code`   here')).toBe('bold code here');
    expect(norm('12. Twelve')).toBe('twelve');
  });
  it('an anchor is the shortest unique prefix, cut at a word', () => {
    const others = ['the same start of a long line, then one', 'the same start of a long line, then two'];
    expect(anchorFor(others[0], others, 10)).toBe('the same start of a long line, then one');
    expect(anchorFor('short', ['short', 'other'], 40)).toBe('short');
  });
});

describe('coverage (fixture file)', () => {
  it('prints 0 unmapped lines when every line is a rule or a listed non-rule', () => {
    const reg = fixture();
    const cov = coverage(reg, { [FIX]: fixText() });
    expect(cov.unmapped).toEqual([]);
    expect(cov.stale).toEqual([]);
    expect(cov.ok).toBe(true);
    expect(cov.perFile[0]).toMatchObject({ lines: 6, mapped: 6, unmapped: 0 });
  });
  it('a new line in the rule file is unmapped, with a ready anchor', () => {
    const cov = coverage(fixture(), { [FIX]: fixText() + '- A new owner note nobody registered.\n' });
    expect(cov.ok).toBe(false);
    expect(cov.unmapped).toHaveLength(1);
    expect(cov.unmapped[0].anchor).toBe('a new owner note nobody registered.');
  });
  it('an edited line is unmapped and its old anchor stale', () => {
    const cov = coverage(fixture(), { [FIX]: fixText().replace('Every lamp has a pole', 'Each lamp has a pole') });
    expect(cov.unmapped.map((u) => u.line)).toEqual([6]);
    expect(cov.stale.map((s) => s.id)).toEqual(['lamp_pole']);
  });
  it('lines that moved are drift, and relink fixes them', () => {
    const reg = fixture();
    const moved = fixText().replace('## Rules\n', '## Rules\n\nAn added intro line.\n');
    reg.notRules.push({ file: FIX, line: 7, anchor: 'an added intro line.', why: 'intro' });
    const cov = coverage(reg, { [FIX]: moved });
    expect(cov.ok).toBe(true);
    expect(cov.drift.length).toBeGreaterThan(0);
    expect(relink(reg, { [FIX]: moved })).toBeGreaterThan(0);
    expect(coverage(reg, { [FIX]: moved }).drift).toEqual([]);
    expect(reg.rules.find((r) => r.id === 'lamp_pole').src[0].line).toBe(8);
  });
  it('a partial file never reports unmapped lines, only stale anchors', () => {
    const reg = fixture();
    reg.files[0].full = false;
    reg.rules = reg.rules.slice(0, 1); reg.notRules = [];
    const cov = coverage(reg, { [FIX]: fixText() });
    expect(cov.unmapped).toEqual([]);
    expect(cov.ok).toBe(true);
  });
});

describe('validate', () => {
  const resolve = makeResolver(ROOT, { rules: [{ id: 'empty', board: { by: 'critic', line: 'detail' } }] });
  const taskExists = (id) => ['P2-064', 'P2-193'].includes(id);
  it('the fixture is valid: every check id resolves', () => {
    expect(validate(fixture(), { resolve, taskExists })).toEqual([]);
  });
  it('a bad check id fails', () => {
    const reg = fixture();
    reg.rules[0].enforced_by = ['scenario:no_such_scenario_anywhere'];
    reg.rules[2].enforced_by = ['gate:MESH-99.made_up'];
    const errs = validate(reg, { resolve, taskExists });
    expect(errs.some((e) => /lamp_pole: check scenario:no_such_scenario_anywhere does not resolve/.test(e))).toBe(true);
    expect(errs.some((e) => /road_ends: check gate:MESH-99.made_up does not resolve/.test(e))).toBe(true);
  });
  it('every kind of check id resolves only against the real thing', () => {
    expect(resolve('scenario:hooks_contract').ok).toBe(true);
    expect(resolve('script:harness/bin/perfgate.mjs#drawCalls').ok).toBe(true);
    expect(resolve('script:harness/bin/perfgate.mjs#no_such_text_here').ok).toBe(false);
    expect(resolve('script:harness/bin/missing.mjs').ok).toBe(false);
    expect(resolve('test:harness/bin/perfgate.mjs').ok).toBe(false);
    expect(resolve('test:harness/bin/perfgate.test.mjs').ok).toBe(true);
    expect(resolve('gate:MESH-07.stacked_roads').ok).toBe(true);
    expect(resolve('auto:flat').ok).toBe(true);
    expect(resolve('auto:sparkle').ok).toBe(false);
    expect(resolve('critic:empty').ok).toBe(true);
    expect(resolve('critic:nobody').ok).toBe(false);
    expect(resolve('agent:verifier').ok).toBe(false);
    expect(resolve('no kind').ok).toBe(false);
  });
  it('status rules: enforced needs a check, pending a real task, not_enforced no check', () => {
    const reg = fixture();
    reg.rules[0].enforced_by = [];
    reg.rules[1].task = 'P9-999';
    reg.rules[3].enforced_by = ['scenario:hooks_contract'];
    const errs = validate(reg, { resolve, taskExists });
    expect(errs.some((e) => /lamp_pole: enforced with no check/.test(e))).toBe(true);
    expect(errs.some((e) => /no_float: task P9-999 is not in the backlog/.test(e))).toBe(true);
    expect(errs.some((e) => /numbered: not_enforced but has checks/.test(e))).toBe(true);
  });
  it('rows need a known class, a status, a src and unique ids', () => {
    const reg = fixture();
    reg.rules[0].class = 'nonsense';
    reg.rules[1].status = 'maybe';
    reg.rules[2].src = [];
    reg.rules[3].id = 'lamp_pole';
    const errs = validate(reg, { resolve, taskExists });
    for (const re of [/class nonsense/, /status maybe/, /road_ends: no src/, /id used twice/]) expect(errs.some((e) => re.test(e)), String(re)).toBe(true);
  });
});

describe('counts and the dashboard list', () => {
  it('counts by status and class', () => {
    const c = counts(fixture());
    expect(c.status).toEqual({ enforced: 2, pending: 1, not_enforced: 1 });
    expect(c.byClass.floating).toBe(2);
  });
  it('the dashboard lists not enforced first, then pending with its task', () => {
    const d = dashboardSummary(fixture());
    expect(d.open.map((r) => [r.id, r.status, r.task])).toEqual([['numbered', 'not_enforced', null], ['no_float', 'pending', 'P2-064']]);
    expect(d.pendingByTask).toEqual({ 'P2-064': 1 });
    expect(d.open[1].src).toBe('RULES_FIXTURE.md:7');
  });
  it('the file layout keeps one rule per line and reads back the same', () => {
    const reg = fixture();
    const s = stringifyRegistry(reg);
    expect(JSON.parse(s)).toEqual(reg);
    expect(s.split('\n').filter((l) => l.includes('"id":"')).length).toBe(4);
  });
});

describe('the real registry (harness/data/rules.json)', () => {
  const reg = loadRegistry();
  // P2-481: a rule file line with no row, or a row whose line changed, is a tripwire (rule_rows): it warns and the
  // registry catches up in a task of its own (node harness/bin/rules.mjs coverage). Two rows on one line still fail.
  it('covers every rule line of the eight rule files (rules.mjs coverage; unmapped and stale lines warn)', () => {
    const cov = coverage(reg, readTexts(reg, ROOT));
    tripwire('rule_rows', [...cov.unmapped.map((u) => `unmapped ${u.file}:${u.line} anchor "${u.anchor}": add its row to harness/data/rules.json`), ...cov.stale.map((s) => `stale ${s.file} ${s.id} "${s.anchor}": fix its row in harness/data/rules.json`)]);
    expect(cov.ambiguous.map((a) => `ambiguous ${a.file} ${a.id}`).join('\n'), 'Two rows match one rule line: fix them in harness/data/rules.json').toBe('');
    expect(reg.files.filter((f) => f.full).map((f) => path.basename(f.file)).sort()).toEqual(['CINEMATOGRAPHY.md', 'FIDELITY_BAR.md', 'OWNER_EYE.md', 'REALITY_MATCH.md', 'REELS.md', 'STYLE_BIBLE.md', 'VERIFY.md', 'WORLD_LOGIC.md']);
  });
  it('validates: every check id resolves (rules.mjs validate)', async () => {
    expect(await runValidate(reg, ROOT)).toEqual([]);
  });
  it('holds the road and map checks of the grey test with their real ids', () => {
    const by = (id) => reg.rules.find((r) => r.id === id);
    expect(by('rr_no_stacked_roads').enforced_by).toContain('gate:MESH-07.stacked_roads');
    expect(by('rr_walls_clear').enforced_by).toContain('gate:MESH-06.walls_clear');
    expect(by('rr_own_level').enforced_by[0]).toMatch(/roads_stitch\.mjs#levelJunctionsNew$/);
    expect(by('reach_open_world').enforced_by[0]).toMatch(/roads_reach\.mjs#failures$/);
    expect(by('road_end_reason').enforced_by[0]).toMatch(/roads_reach\.mjs#noReason$/);
    // P2-192: the count is a hard gate of the frame bake now
    expect(by('frame_road_under_ground')).toMatchObject({ status: 'enforced', enforced_by: ['gate:FRAME-18.road_under_ground'] });
  });
  it('keeps the board critic register of P2-084', () => {
    const b = boardRules(reg);
    expect(b.length).toBeGreaterThanOrEqual(42);
    for (const id of ['wd2_bar', 'flat_colour', 'zfight', 'perf', 'old_photos']) expect(b.some((r) => r.id === id), id).toBe(true);
  });
});

describe('the command', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'harness/bin/rules.mjs'), ...a], { encoding: 'utf8' });
  const fixFile = path.join(ROOT, 'harness/bin/fixtures/rules/rules_fixture.json');
  it('coverage on the fixture prints 0 unmapped lines and exits 0', () => {
    const r = run('coverage', '--registry', fixFile);
    expect(r.stdout).toMatch(/^0 unmapped lines, 0 stale anchors/m);
    expect(r.status).toBe(0);
  });
  it('validate exits 1 on a bad check id', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
    const bad = fixture(); bad.rules[0].enforced_by = ['scenario:no_such_scenario_anywhere'];
    const f = path.join(dir, 'bad.json'); fs.writeFileSync(f, JSON.stringify(bad));
    const r = run('validate', '--registry', f);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/no_such_scenario_anywhere does not resolve/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
