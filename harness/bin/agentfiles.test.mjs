// The agent files in .claude/agents and the one severity rule (P2-125, system audit S10). Reads the real files, writes
// nothing. Rule ve_severity: VERIFY.md "Severity rule", OWNER_EYE.md "Close range counts", its rules.json row and the
// digest line vf_severity say the same thing, the verifier file points at the rule instead of copying it, and the old
// "close-up flaws are polish" wording is gone from all of them.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tripwire } from './tripwire.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const AGENTS = path.join(ROOT, '.claude', 'agents');
// 7.5 KB (was 6 KB; raised 2026-11-21 for the process review rules). P2-481: a tripwire, an agent file over it warns.
const CAP = 7680;
// P2X-013: director.md and editor.md were replaced by the film crew (cutroom-*.md, generated from cutroom/agents/ and
// checked by harness/film/crew.test.mjs, project-agnostic so not held to the Godot lines below).
const EXPECTED = ['art-director', 'art-reviewer', 'builder', 'content-writer', 'planner', 'verifier'];

// The two halves of the rule every copy must carry, and wording of the old rule that must not come back.
const BLOCKER = 'a close range flaw in a view the player can reach is a blocker';
const POLISH = 'polish is only for views the player cannot reach';
const OLD = [/2x or more zoom/i, /close-up only/i, /cosmetic close-up flaws/i, /normal play distance/i, /lean to polish/i];

describe('agent files (.claude/agents)', () => {
  const files = EXPECTED.map((n) => ({ n, t: read(`.claude/agents/${n}.md`) }));
  it('the six files are there', () => {
    const have = fs.readdirSync(AGENTS).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
    for (const n of EXPECTED) expect(have).toContain(n);
  });
  it('each names Godot and task.mjs brief and has no browser-era or em dash text; over 7.5 KB warns', () => {
    tripwire('agent_file_bytes', files.filter(({ t }) => Buffer.byteLength(t) > CAP).map(({ n, t }) => `.claude/agents/${n}.md: ${Buffer.byteLength(t)} bytes, over the ${CAP} byte cap: move detail into a linked doc`));
    for (const { n, t } of files) {
      expect(t, n).toMatch(/Godot/);
      expect(t, n).toMatch(/task\.mjs brief/);
      expect(t, n).not.toMatch(/real browser/i);
      expect(t, n).not.toMatch(/window\.__game/);
      expect(t, n).not.toMatch(/\u2014/);
    }
  });
  it('the planner checks every phase for something new to play and updates the honest ceiling at gates', () => {
    const t = read('.claude/agents/planner.md');
    expect(t).toMatch(/can the owner play something new at the end of it/);
    expect(t).toMatch(/Honest ceiling/);
    expect(t).toMatch(/Honest status page/);
  });
  it('builder and verifier name the four look files, and makers never score their own work', () => {
    for (const n of ['builder', 'verifier']) {
      const t = read(`.claude/agents/${n}.md`);
      for (const f of ['OWNER_EYE.md', 'WORLD_LOGIC.md', 'REALITY_MATCH.md', 'FIDELITY_BAR.md']) expect(t, `${n} ${f}`).toContain(f);
      expect(t, n).toMatch(/Props page/);
      expect(t, n).toMatch(/never scores? (its|their) own work/);
    }
  });
});

describe('ve_severity: one severity rule', () => {
  const reg = JSON.parse(read('harness/data/rules.json'));
  const dg = JSON.parse(read('harness/data/brief_digest.json'));
  const verifyLine = read('harness/design/VERIFY.md').split('\n').find((l) => l.startsWith('**Severity rule:**'));
  const eyeLine = read('harness/design/OWNER_EYE.md').split('\n').find((l) => l.startsWith('- Close range counts: every surface'));
  const row = reg.rules.find((r) => r.id === 've_severity');
  const closeRow = reg.rules.find((r) => r.id === 'close_range');
  const digestLine = dg.lines.find((l) => l.id === 'vf_severity');
  const copies = { 'VERIFY.md': verifyLine, 'OWNER_EYE.md': eyeLine, 'rules.json ve_severity': row?.text, 'rules.json close_range': closeRow?.text, 'digest vf_severity': digestLine?.text };
  it('VERIFY.md, OWNER_EYE.md, the registry rows and the digest line carry the same two halves', () => {
    for (const [where, t] of Object.entries(copies)) {
      expect(t, where).toBeTruthy();
      expect(t.toLowerCase(), where).toContain(BLOCKER);
      expect(t.toLowerCase(), where).toContain(POLISH);
    }
  });
  it('the registry row is the VERIFY.md line word for word and the digest line merges it', () => {
    expect(row.text).toBe(verifyLine.replace(/^\*\*Severity rule:\*\* /, 'Severity rule: '));
    expect(digestLine.rules).toContain('ve_severity');
  });
  it('no copy keeps the old close-up-is-polish wording, and the verifier file points at the rule', () => {
    const v = read('.claude/agents/verifier.md');
    for (const [where, t] of Object.entries({ ...copies, 'verifier.md': v, 'benchmark.mjs': read('harness/bin/benchmark.mjs') })) {
      for (const re of OLD) expect(t, `${where} ${re}`).not.toMatch(re);
    }
    expect(v).toMatch(/VERIFY\.md "Severity rule"/);
  });
});
