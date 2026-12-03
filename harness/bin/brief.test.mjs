// Tests for the generated briefs and the launch check (P2-126). Pure logic runs on the real rule files (read only); every CLI
// run uses a scratch copy of the harness (HARNESS_ROOT plus HARNESS_STATE=local), so the real state is never touched.
// The rule oe_read_look_files (every look brief names the four look files) is checked here.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  validateDigest, renderDigest, digestEntries, buildBrief, checkLaunch, loadContext, extractDigest, parseStamp, digestHash, normDigest,
  modeLines, areaOf, headingsOf, typeOf, roleOf, TYPES, ROLES, LOOK_TYPES,
} from './brief_lib.mjs';

vi.setConfig({ testTimeout: 30000 });

const BIN = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(BIN, '..', '..');
const TASK = path.join(BIN, 'task.mjs');
const CHECK = path.join(BIN, 'briefcheck.mjs');
const NOW = new Date('2026-11-17T10:00:00Z');

const task = (id, title, extra = {}) => ({ id, phase: 'P2', title, desc: '', accept: [], deps: [], agent: 'builder', priority: 3, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });
// Five fixture tasks: a look, an area, a tooling, a map and a reel task.
const FIXTURES = [
  task('P2-901', 'Surface shader: soft natural wear on walls', { type: 'look', accept: ['typecheck, npm test and verify --quick are green'] }),
  task('P2-902', 'Area pass: Chandni Chowk main road and the galis', { type: 'area' }),
  task('P2-903', 'task.mjs brief: a tooling fixture', { type: 'tooling' }),
  task('P2-904', 'Water network: canals and drains by height', { type: 'map' }),
  task('P2-905', 'Reel: India Gate at dusk', { type: 'reel', agent: 'director' }),
];
const realCtx = () => ({ ...loadContext(ROOT), backlog: { tasks: FIXTURES } });
const text = (t) => `TASK ${t.id}  [${t.phase}] ${t.title}\n\nAcceptance criteria:\n${(t.accept || []).map((a, i) => `  ${i + 1}. ${a}`).join('\n')}`;

describe('the digest (harness/data/brief_digest.json over harness/data/rules.json)', () => {
  const ctx = realCtx();
  it('is valid against the registry: every merged and left-out id is a rule row, no line has an em dash', () => {
    expect(validateDigest(ctx.reg, ctx.dg)).toEqual([]);
  });
  it('stays within its cap for every task type and every role (adding a rule means merging or removing one)', () => {
    for (const ty of TYPES) for (const r of ROLES) {
      const d = renderDigest(ctx.reg, ctx.dg, ty, r);
      expect(d.over, `${ty} ${r}: ${d.bytes} bytes`).toBe(false);
      expect(d.bytes).toBeLessThanOrEqual(6144);
    }
  });
  it('flags bad lines: unknown rule, em dash, unknown type, a row both merged and left out, no rules or src', () => {
    const reg = { rules: [{ id: 'a', text: 'A', scope: 'look' }, { id: 'b', text: 'B', scope: 'map' }] };
    const errs = validateDigest(reg, { cap: 100, lines: [
      { id: 'x', for: 'all', text: 'one — two', rules: ['a', 'zz'] },
      { id: 'x', for: ['lookk'], text: 't', rules: ['b'] },
      { id: 'y', for: 'all', text: 't' },
    ], out: { why: ['a', 'nope'] } });
    expect(errs.join('\n')).toMatch(/rule zz is not in rules\.json/);
    expect(errs.join('\n')).toMatch(/em dash/);
    expect(errs.join('\n')).toMatch(/needs a unique id/);
    expect(errs.join('\n')).toMatch(/for must be "all" or a list/);
    expect(errs.join('\n')).toMatch(/needs rules .* or src/);
    expect(errs.join('\n')).toMatch(/rule a is also merged/);
    expect(errs.join('\n')).toMatch(/rule nope is not in rules\.json/);
  });
  it('a role only sees its own lines: the severity line is for verifiers, quick-once for builders', () => {
    const b = digestEntries(ctx.reg, ctx.dg, 'look', 'builder').lines.map((l) => l.id);
    const v = digestEntries(ctx.reg, ctx.dg, 'look', 'verifier').lines.map((l) => l.id);
    expect(b).toContain('st_quick'); expect(b).not.toContain('vf_severity');
    expect(v).toContain('vf_severity'); expect(v).not.toContain('st_quick');
  });
  it('carries the standing rules in every type: long drives once, heavy lock, no Godot window, no Claude in git', () => {
    for (const ty of TYPES) {
      const d = renderDigest(ctx.reg, ctx.dg, ty, 'builder').text;
      expect(d).toMatch(/Long grey drives run once per task/);
      expect(d).toMatch(/heavy lock/);
      expect(d).toMatch(/Never put a Godot window on the owner's screen/);
      expect(d).toMatch(/No Claude or Anthropic in git/);
    }
  });
});

describe('buildBrief over five fixture tasks (look, area, tooling, map, reel)', () => {
  const ctx = realCtx();
  const briefs = Object.fromEntries(FIXTURES.map((t) => [t.type, buildBrief(ctx, t, text(t), { now: NOW })]));
  it('each digest is 6 KB or less and the brief has every section and a stamp', () => {
    for (const [ty, b] of Object.entries(briefs)) {
      expect(b.error, ty).toBeUndefined();
      expect(b.digest.bytes, ty).toBeLessThanOrEqual(6144);
      for (const s of ['## Read first', '## Rule digest', '## Acceptance template', '## Read map', '## Knowledge', '## Modes']) expect(b.text, `${ty} ${s}`).toContain(s);
      expect(b.text.trimEnd().split('\n').pop()).toMatch(new RegExp(`^BRIEF STAMP P2-90\\d role:(builder|director) digest:${b.digest.hash} at:2026-11-17T10:00Z$`));
    }
    console.log('digest bytes', Object.fromEntries(Object.entries(briefs).map(([k, b]) => [k, b.digest.bytes])));
  });
  it('oe_read_look_files: every look-type brief names the four look files and the layout study', () => {
    for (const ty of LOOK_TYPES) {
      const b = buildBrief(ctx, task('P2-990', 'Some look thing', { type: ty }), 'TASK P2-990', { now: NOW });
      expect(b.text).toContain('OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md and FIDELITY_BAR.md');
      expect(b.text).toContain('_layout.md');
    }
    expect(briefs.tooling.text).not.toContain('OWNER_EYE.md, WORLD_LOGIC.md');
  });
  it('picks the rules, area and sections of the type', () => {
    expect(briefs.look.area).toBe('Rendering and look');
    expect(briefs.tooling.area).toBe('Verify scripts and harness tooling');
    expect(briefs.map.area).toBe('World, map data and bake');
    expect(briefs.map.text).toMatch(/No road face more than 5 cm under the ground/);
    expect(briefs.map.text).not.toMatch(/Emptiness is a blocker/);
    expect(briefs.look.text).toMatch(/Emptiness is a blocker/);
    expect(briefs.reel.role).toBe('director');
    expect(briefs.reel.text).toMatch(/hook line by 0\.5 s/);
    expect(briefs.area.text).toMatch(/## Target frames/);
    expect(briefs.area.text).toMatch(/chandni_chowk_main/);
    expect(briefs.tooling.text).not.toMatch(/## Target frames/);
    // The look fixture lacks most template lines: they are listed; the tooling one lacks all three.
    expect(briefs.look.text).toMatch(/Lines of the template this task still lacks/);
    expect(briefs.tooling.text).toMatch(/Unit tests \(vitest\) cover the logic/);
  });
  it('fix (P2-480): the look rules without the rulebook read and the score bar, and only the 3 fix lines to prove', () => {
    const t = task('P2-991', 'Owner fix: awning clips the lamp at the Chowk', { type: 'fix', kind: 'bug', accept: ['The awning clears the lamp'] });
    const b = buildBrief(ctx, t, text(t), { now: NOW });
    expect(b.error).toBeUndefined();
    expect(b.area).toBe('Rendering and look');
    expect(b.text).toMatch(/Emptiness is a blocker/);
    expect(b.text).not.toMatch(/Read OWNER_EYE, WORLD_LOGIC, REALITY_MATCH and FIDELITY_BAR/);
    expect(b.text).not.toContain('OWNER_EYE.md, WORLD_LOGIC.md, REALITY_MATCH.md and FIDELITY_BAR.md in full');
    expect(b.text).not.toMatch(/Score each object you add or change/);
    const tplPart = b.text.split('## Acceptance template (fix)')[1].split('\n## ')[0];
    expect(tplPart.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(3);
    expect(tplPart).toMatch(/owner's view/);
    expect(tplPart).not.toMatch(/OWNER_EYE|target frame|Random walk|wide shot|registry position|class of the bug is a rule/);
    for (const r of ROLES) expect(renderDigest(ctx.reg, ctx.dg, 'fix', r).over).toBe(false);
  });
  it('a rule added to rules.json shows in the next brief of a matching task, and only there', () => {
    const reg = JSON.parse(JSON.stringify(ctx.reg));
    reg.rules.push({ id: 'test_new_rule', text: 'Every awning casts a soft shadow on the pavement below it.', class: 'light_logic', scope: 'look', src: [{ ref: 'test' }], enforced_by: [], status: 'not_enforced', task: null });
    const c2 = { ...ctx, reg };
    const look = buildBrief(c2, FIXTURES[0], text(FIXTURES[0]), { now: NOW });
    expect(look.text).toContain('NEW RULE test_new_rule (not merged into a digest line yet): Every awning casts a soft shadow');
    expect(look.digest.hash).not.toBe(briefs.look.digest.hash);
    expect(buildBrief(c2, FIXTURES[3], text(FIXTURES[3]), { now: NOW }).text).not.toContain('test_new_rule');
  });
  it('refuses a brief whose digest is over the cap, naming the unmerged rows', () => {
    const reg = JSON.parse(JSON.stringify(ctx.reg));
    reg.rules.push({ id: 'test_long_rule', text: 'x '.repeat(1200), class: 'empty', scope: 'look', src: [{ ref: 't' }], enforced_by: [], status: 'not_enforced', task: null });
    const r = buildBrief({ ...ctx, reg }, FIXTURES[0], text(FIXTURES[0]), { now: NOW });
    expect(r.error).toMatch(/over the 6144 byte cap/);
    expect(r.error).toMatch(/test_long_rule/);
  });
});

describe('helpers', () => {
  it('modeLines lists modes on and off and the role lines of modes that are on', () => {
    const md = ['## Modes (switchable)', '', '- **LOW USAGE MODE: ON.** Overrides:', '  - Builder: only named scenarios.', '  - Verifier: six images.',
      '- **LANE 2: OFF.** See below.', '- **ONE AGENT AT A TIME: ON, except the verifier above.** x', '- **MAP LANE: OFF after P1-032 (Anmol: "x").** y', '## Phase 0'].join('\n');
    const b = modeLines(md, 'builder');
    expect(b.on).toEqual(['LOW USAGE MODE', 'ONE AGENT AT A TIME (except the verifier above)']);
    expect(b.off).toEqual(['LANE 2', 'MAP LANE']);
    expect(b.roleLines).toEqual(['LOW USAGE MODE, builder: only named scenarios.']);
    expect(modeLines(md, 'verifier').roleLines).toEqual(['LOW USAGE MODE, verifier: six images.']);
    expect(modeLines('no modes here', 'builder')).toEqual({ on: [], off: [], roleLines: [], labelLines: [] });
  });
  it('areaOf: --area and the area field win, keywords move system work, the type decides the rest', () => {
    const heads = headingsOf(fs.readFileSync(path.join(ROOT, 'docs', 'READ_MAP.md'), 'utf8'));
    expect(areaOf(task('x', 'Cinematic camera toolkit'), 'system', heads)).toBe('Driving and camera');
    expect(areaOf(task('x', 'Faces for the three leads: characters'), 'system', heads)).toBe('Characters, AI and combat');
    expect(areaOf(task('x', 'Dialogue line player'), 'system', heads)).toBe('Story runtime (cutscenes, dialogue, subtitles)');
    expect(areaOf(task('x', 'Map inspector step 3'), 'map', heads)).toBe('Map inspector');
    expect(areaOf(task('x', 'camera check script'), 'tooling', heads)).toBe('Verify scripts and harness tooling');
    expect(areaOf(task('x', 'anything'), 'tooling', heads, 'UI and input')).toBe('UI and input');
    expect(areaOf(task('x', 'anything', { area: 'map inspector' }), 'look', heads)).toBe('Map inspector');
  });
  it('typeOf and roleOf: the type field, else the template guess; the role from --role or a guarded agent', () => {
    expect(typeOf({ type: 'map', title: 'x' })).toBe('map');
    expect(typeOf({ title: 'task.mjs brief thing' })).toBe('tooling');
    expect(roleOf({ agent: 'verifier' })).toBe('verifier');
    expect(roleOf({ agent: 'content-writer' })).toBe('builder');
    expect(roleOf({ agent: 'builder' }, 'editor')).toBe('editor');
  });
  it('the digest block survives CRLF and trailing spaces; parseStamp takes the last stamp', () => {
    const d = '## Rule digest: look task, builder\n- a\n- b\n(2 lines)';
    const prompt = `intro\r\n${d.replace(/\n/g, '  \r\n')}\r\n\r\n## Next\r\nBRIEF STAMP P2-1 role:builder digest:aaaaaaaaaaaa at:2026-11-17T09:00Z\nBRIEF STAMP P2-2 role:verifier digest:${digestHash(d)} at:2026-11-17T09:30Z\n`;
    expect(digestHash(extractDigest(prompt))).toBe(digestHash(d));
    expect(normDigest('\n a  \n\n')).toBe(' a');
    expect(parseStamp(prompt)).toEqual({ id: 'P2-2', role: 'verifier', hash: digestHash(d), at: '2026-11-17T09:30Z' });
    expect(parseStamp('no stamp')).toBeNull();
    expect(extractDigest('no digest')).toBeNull();
  });
});

describe('checkLaunch (pure)', () => {
  const ctx = realCtx();
  const load = () => ctx;
  const brief = buildBrief(ctx, FIXTURES[1], text(FIXTURES[1]), { now: NOW }).text;
  const launch = (agent, prompt, tool = 'Agent') => checkLaunch({ tool_name: tool, tool_input: { subagent_type: agent, prompt } }, load, NOW);
  it('lets a fresh brief through and every other tool or agent type', () => {
    expect(launch('builder', brief).allow).toBe(true);
    expect(launch('builder', `Extra line first\n${brief}\nWork in .worktrees/lane2.`).allow).toBe(true);
    expect(launch('Explore', 'anything').allow).toBe(true);
    expect(launch('planner', 'anything').allow).toBe(true);
    expect(checkLaunch({ tool_name: 'Bash', tool_input: { command: 'ls' } }, load, NOW).allow).toBe(true);
  });
  it('refuses no stamp, a wrong role, an edited digest, an old stamp, an unknown task and a stale digest', () => {
    expect(launch('builder', 'TASK P2-902 do the area pass').why).toMatch(/needs a generated brief/);
    expect(launch('verifier', brief).why).toMatch(/made for role builder/);
    expect(launch('builder', brief.replace('Emptiness is a blocker', 'Emptiness is fine')).why).toMatch(/was edited/);
    expect(launch('builder', brief.replace(/at:2026-11-17T10:00Z/, 'at:2026-11-15T10:00Z')).why).toMatch(/hours old/);
    expect(launch('builder', brief.replace('BRIEF STAMP P2-902', 'BRIEF STAMP P2-999')).why).toMatch(/not a task of the backlog/);
    const reg = JSON.parse(JSON.stringify(ctx.reg));
    reg.rules.push({ id: 'test_stale', text: 'A new look rule.', class: 'empty', scope: 'look', src: [{ ref: 't' }], enforced_by: [], status: 'not_enforced', task: null });
    const r = checkLaunch({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: brief } }, () => ({ ...ctx, reg }), NOW);
    expect(r.allow).toBe(false);
    expect(r.why).toMatch(/the rules changed since this brief was made/);
  });
  it('a check that cannot load the rules lets the launch through', () => {
    const r = checkLaunch({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: brief } }, () => { throw new Error('boom'); }, NOW);
    expect(r).toMatchObject({ allow: true });
    expect(r.why).toMatch(/boom/);
  });
});

describe('task.mjs brief and briefcheck.mjs on a scratch copy', () => {
  let root;
  const env = () => ({ ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' });
  const run = (...a) => spawnSync(process.execPath, [TASK, ...a], { env: env(), encoding: 'utf8' });
  const hook = (input) => spawnSync(process.execPath, [CHECK], { env: env(), encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input) });
  const cp = (rel) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.copyFileSync(path.join(ROOT, rel), path.join(root, rel)); };
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'brief-'));
    for (const d of ['harness/state/knowledge', 'harness/data', 'harness/reports', 'harness/requests', 'docs']) fs.mkdirSync(path.join(root, d), { recursive: true });
    for (const f of ['harness/data/rules.json', 'harness/data/brief_digest.json', 'harness/data/accept_templates.json', 'harness/data/benchmark.json', 'docs/READ_MAP.md', 'CLAUDE.md']) cp(f);
    for (const f of fs.readdirSync(path.join(ROOT, 'harness/state/knowledge'))) cp(`harness/state/knowledge/${f}`);
    fs.writeFileSync(path.join(root, 'harness/kit.config.json'), JSON.stringify({ game: 'T', owner: 'Anmol' }));
    fs.writeFileSync(path.join(root, 'harness/data/milestones.json'), JSON.stringify({ milestones: [] }));
    fs.writeFileSync(path.join(root, 'harness/state/state.json'), '{}');
    fs.writeFileSync(path.join(root, 'harness/state/journal.md'), '');
    fs.writeFileSync(path.join(root, 'harness/state/backlog.json'), JSON.stringify({ phases: [{ id: 'P2', name: 'Phase P2', goal: 'g', exit: ['e'], milestones: [], status: 'active', planned: true }], tasks: FIXTURES }));
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('prints a brief for each fixture task with a digest of 6 KB or less, and writes no state', () => {
    const before = fs.readFileSync(path.join(root, 'harness/state/backlog.json'), 'utf8');
    for (const t of FIXTURES) {
      const r = run('brief', t.id);
      expect(r.status, r.stderr).toBe(0);
      const d = extractDigest(r.stdout);
      expect(Buffer.byteLength(d)).toBeLessThanOrEqual(6144 + 400);
      expect(parseStamp(r.stdout).id).toBe(t.id);
    }
    expect(fs.readFileSync(path.join(root, 'harness/state/backlog.json'), 'utf8')).toBe(before);
    expect(fs.readFileSync(path.join(root, 'harness/state/journal.md'), 'utf8')).toBe('');
  });
  it('a wrong flag, a missing id, a bad role or an unknown task prints the usage and exits non-zero; --help exits 0', () => {
    for (const a of [['brief', 'P2-901', '--bogus', 'x'], ['brief'], ['brief', 'P2-901', '--role', 'boss'], ['brief', '--gate'], ['brief', 'P2-901', 'extra']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/usage: task\.mjs brief/);
    }
    expect(run('brief', 'P2-999').status).toBe(2);
    expect(run('brief', '--gate', 'P9').status).toBe(2);
    const h = run('brief', '--help');
    expect(h.status).toBe(0);
    expect(h.stdout).toMatch(/usage: task\.mjs brief/);
  });
  it('the hook refuses a builder launch without the stamp and lets a fresh brief through', () => {
    const b = run('brief', 'P2-903').stdout;
    expect(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: 'TASK P2-903 please build it' } }).status).toBe(2);
    const ok = hook({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: b } });
    expect(ok.status, ok.stderr).toBe(0);
    const bad = hook({ tool_name: 'Agent', tool_input: { subagent_type: 'editor', prompt: b } });
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/briefcheck: refused: the brief was made for role builder/);
    expect(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', prompt: 'x' } }).status).toBe(0);
    expect(hook('not json').status).toBe(0);
    const g = run('brief', '--gate', 'P2');
    expect(g.status).toBe(0);
    expect(hook({ tool_name: 'Task', tool_input: { subagent_type: 'verifier', prompt: g.stdout } }).status).toBe(0);
  });
  it('a rule added to the scratch rules.json shows in the next brief with no other change, and old briefs go stale', () => {
    const old = run('brief', 'P2-901').stdout;
    const f = path.join(root, 'harness/data/rules.json');
    const reg = JSON.parse(fs.readFileSync(f, 'utf8'));
    reg.rules.push({ id: 'test_cli_rule', text: 'Every shop shutter has a padlock at the bottom.', class: 'empty', scope: 'look', src: [{ ref: 'test' }], enforced_by: [], status: 'not_enforced', task: null });
    fs.writeFileSync(f, JSON.stringify(reg));
    const next = run('brief', 'P2-901');
    expect(next.status).toBe(0);
    expect(next.stdout).toContain('NEW RULE test_cli_rule (not merged into a digest line yet): Every shop shutter has a padlock');
    expect(run('brief', 'P2-904').stdout).not.toContain('test_cli_rule');
    const stale = hook({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: old } });
    expect(stale.status).toBe(2);
    expect(stale.stderr).toMatch(/the rules changed since this brief was made/);
    expect(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'builder', prompt: next.stdout } }).status).toBe(0);
  });
  it('P2-945: the CLI brief of a tooling task carries the pipeline line and the in-force mode block, never an OFF mode', () => {
    fs.writeFileSync(path.join(root, 'CLAUDE.md'), ['# T', '## Modes (switchable)', '- **NEW PLAN: ON (Anmol: "go").** x', '  - **Lanes.** world in the main checkout.',
      '  - **Checks, efficient by design.** machine checks first.', '- **OLD PLAN: OFF since today.** y', '  - **Lanes.** old lanes.', '## Next'].join('\n'));
    for (const role of ['builder', 'verifier']) {
      const r = run('brief', 'P2-903', '--role', role);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toMatch(/How assets are made \(owner 2026-12-03\)/);
      const modes = r.stdout.split('## Modes')[1];
      expect(modes).toContain('In force: NEW PLAN');
      expect(modes).toContain('- NEW PLAN, Lanes: world in the main checkout.');
      expect(modes).toContain('- NEW PLAN, Checks, efficient by design: machine checks first.');
      expect(modes).not.toMatch(/OLD PLAN|old lanes|OFF/);
    }
    cp('CLAUDE.md');
  });
  it('briefcheck by hand: --prompt and --agent, a wrong flag prints the usage and exits 2', () => {
    const p = path.join(root, 'p.txt');
    fs.writeFileSync(p, run('brief', 'P2-904').stdout);
    const ok = spawnSync(process.execPath, [CHECK, '--prompt', p, '--agent', 'builder'], { env: env(), encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/^ok: brief P2-904 for builder is fresh/);
    const bad = spawnSync(process.execPath, [CHECK, '--promt', p], { env: env(), encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/unknown --promt/);
    expect(bad.stdout).toMatch(/usage: node harness\/bin\/briefcheck\.mjs/);
  });
});
