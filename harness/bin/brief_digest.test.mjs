// The digest test of P2-945 (enforcement E1 and the brief line of E8): the asset pipeline line reaches every task that makes or
// places a look asset (tooling, system, content and planner too, not only look types), the score and placeholder lines say the
// signed pipeline (no score gate, code shapes are blockout), every digest stays under its cap, and the brief prints the lanes,
// bars and checks lines of the mode in force and no mode marked OFF. Pure: it reads the real rule files and CLAUDE.md read
// only and never spawns a process or touches harness state, so it runs in well under 5 s (the CLI run on a scratch copy is in
// brief.test.mjs).
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBrief, loadContext, renderDigest, digestEntries, validateDigest, modeLines, TYPES, ROLES } from './brief_lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NOW = new Date('2026-12-03T12:00:00Z');
const T0 = Date.now();
const task = (id, title, type, extra = {}) => ({ id, phase: 'P2', title, type, desc: '', accept: [], deps: [], agent: 'builder', priority: 2, kind: 'feature', status: 'todo', attempts: 0, notes: [], ...extra });
// One tooling, one system and one prop brief (the shapes of P2-826, P2-845 and P2-835).
const FIX = {
  tooling: task('P2-981', 'Wear from baked maps: edge wear and dirt in grooves from scanned grunge', 'tooling'),
  system: task('P2-982', 'CP trial front: 40 m of the Inner Circle face from the CP kit', 'system'),
  prop: task('P2-983', 'Street prop: a dented steel dustbin from a sourced model', 'prop'),
};
const ctx = { ...loadContext(ROOT), backlog: { tasks: Object.values(FIX) } };
const brief = (t, role) => buildBrief(ctx, t, `TASK ${t.id}  [P2] ${t.title}`, { role, now: NOW });
const PIPE = /How assets are made \(owner 2026-12-03\): look-dev stage first/;
const modesPart = (text) => text.split('## Modes')[1].split('\nBRIEF STAMP')[0];

describe('P2-945: the pipeline line reaches every brief that makes or places a look asset', () => {
  it('lk_pipeline is for the look types and tooling, system, content and planner', () => {
    const l = ctx.dg.lines.find((x) => x.id === 'lk_pipeline');
    for (const ty of ['look', 'area', 'landmark', 'prop', 'vehicle', 'fix', 'tooling', 'system', 'content', 'planner']) expect(l.for, ty).toContain(ty);
  });
  for (const [ty, t] of Object.entries(FIX)) {
    it(`the ${ty} brief carries it for builder and verifier, under the cap`, () => {
      for (const role of ['builder', 'verifier']) {
        const b = brief(t, role);
        expect(b.error, `${ty} ${role}`).toBeUndefined();
        expect(b.text, `${ty} ${role}`).toMatch(PIPE);
        expect(b.text).toMatch(/code shapes are blockout only/);
        expect(b.text).not.toMatch(/keep a procedural placeholder/);
        expect(b.digest.bytes).toBeLessThanOrEqual(b.digest.cap);
        expect(b.text).toContain(`${b.digest.bytes} of ${b.digest.cap} bytes`);
      }
    });
  }
  it('the score line has no score gate and no wear recipe; it reaches the prop brief and not the tooling one', () => {
    const prop = brief(FIX.prop, 'builder').text;
    expect(prop).toMatch(/no score gate on trial, Blender and world tasks\. Look-dev sheets: one Sonnet reader/);
    expect(prop).not.toMatch(/7\.5 for every prop kind/);
    expect(prop).not.toMatch(/keep a wear recipe/);
    expect(prop).toMatch(/Builder self scores \(reality\.mjs score --by builder\) are a record; only critic, judge or owner scores count/);
    expect(brief(FIX.tooling, 'builder').text).not.toMatch(/no score gate on trial/);
  });
  it('P2-946 (E5): the verifier brief of a prop task names the reader, the 15 minute cap, the path beside the sheet and what blocks the lock', () => {
    const v = brief(FIX.prop, 'verifier').text;
    expect(v).toMatch(/one Sonnet reader per up to 3, never their maker, 15 min/);
    expect(v).toContain('harness/reports/lookdev/<asset>/reader.json');
    expect(v).toMatch(/notices at 3 m \(hero street\) or 10 m \(common\) blocks the lock, the rest goes on the asset list/);
    expect(v).toMatch(/no score/);
  });
  it('edge: types that make no look asset (map, reel, bug, mission) do not carry the pipeline line', () => {
    for (const ty of ['map', 'reel', 'bug', 'mission']) expect(digestEntries(ctx.reg, ctx.dg, ty, 'builder').lines.map((l) => l.id), ty).not.toContain('lk_pipeline');
  });
  it('every type and role stays within the cap, and the digest validates (modes.labels included)', () => {
    expect(validateDigest(ctx.reg, ctx.dg)).toEqual([]);
    let max = 0;
    for (const ty of TYPES) for (const r of ROLES) { const d = renderDigest(ctx.reg, ctx.dg, ty, r); expect(d.over, `${ty} ${r} ${d.bytes}`).toBe(false); max = Math.max(max, d.bytes); }
    console.log(`largest digest ${max} of ${ctx.dg.cap} bytes`);
  });
  it('refuses a bad modes block: labels must be a list of single words', () => {
    for (const modes of [{}, { labels: 'Lanes' }, { labels: ['Lanes', 'two words'] }, { labels: [3] }]) {
      expect(validateDigest(ctx.reg, { ...ctx.dg, modes }).join('\n')).toMatch(/modes\.labels must be a list of single words/);
    }
  });
});

describe('P2-945: the mode block of the brief', () => {
  it('prints the lanes, bars and checks lines of the mode in force and no mode marked OFF (real project rules)', () => {
    const md = modeLines(ctx.claudeMd, 'builder', ctx.dg.modes.labels);
    expect(md.on.length).toBeGreaterThan(0);
    for (const role of ['builder', 'verifier']) {
      const part = modesPart(brief(FIX.system, role).text);
      for (const w of ['Lanes', 'Bars', 'Checks']) expect(part, `${role} ${w}`).toMatch(new RegExp(`^- .+, ${w}\\b.*: \\S`, 'm'));
      expect(part).not.toMatch(/\bOFF\b/);
      for (const name of md.off) expect(part, name).not.toContain(name);
      expect(part).toContain(`${md.off.length} older mode lines are history`);
    }
  });
  const MD = ['## Modes (switchable)',
    '- **NEW PLAN: ON (Anmol 2026-12-03: "go").** The only mode in force.',
    '  - **Phases.** One, two, three.',
    '  - **Lanes.** cp-trial, blender, world.',
    '  - **bars.** Car, air, foot.',
    '  - **Checks, efficient by design.** Machine checks first.',
    '  - **Checks.**',
    '  - Builder: tests only.',
    '- **OLD PLAN: OFF since 2026-12-03 (was ON).** History.',
    '  - **Lanes.** old lanes must never print.',
    '  - Builder: old builder line.',
    '## Phase 0'].join('\n');
  it('modeLines: labels match by first word, any case; Phases is left out; an empty label line is skipped; OFF sub-bullets never', () => {
    const b = modeLines(MD, 'builder', ['Lanes', 'Bars', 'Checks']);
    expect(b.on).toEqual(['NEW PLAN']);
    expect(b.off).toEqual(['OLD PLAN']);
    expect(b.labelLines).toEqual(['NEW PLAN, Lanes: cp-trial, blender, world.', 'NEW PLAN, bars: Car, air, foot.', 'NEW PLAN, Checks, efficient by design: Machine checks first.']);
    expect(b.roleLines).toEqual(['NEW PLAN, builder: tests only.']);
    expect(modeLines(MD, 'verifier', ['Lanes']).roleLines).toEqual([]);
  });
  it('edge: no labels configured prints no labelled line; no Modes heading gives empty lists', () => {
    expect(modeLines(MD, 'builder').labelLines).toEqual([]);
    expect(modeLines('nothing', 'builder', ['Lanes'])).toEqual({ on: [], off: [], roleLines: [], labelLines: [] });
  });
  it('the brief over a fixture rules file prints the in-force block and only counts the OFF mode', () => {
    const part = modesPart(buildBrief({ ...ctx, claudeMd: MD }, FIX.tooling, 'TASK P2-981', { now: NOW }).text);
    expect(part).toMatch(/^In force: NEW PLAN$/m);
    expect(part).toContain('- NEW PLAN, Lanes: cp-trial, blender, world.');
    expect(part).toContain('- NEW PLAN, builder: tests only.');
    expect(part).not.toMatch(/OLD PLAN|old lanes|old builder|Phases/);
    expect(part).toContain('(1 older mode lines are history, not in force and not printed.)');
  });
  it('runs in under 5 s', () => { expect(Date.now() - T0).toBeLessThan(5000); });
});
