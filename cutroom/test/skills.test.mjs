// The house skills: short craft notes the crew loads (skills/<name>/SKILL.md; skills/vendor holds public skills as
// they came and is not checked here). Each one is under 6 KB, names itself, says the house rules win where stricter,
// carries a sources section and exactly 3 eval cases whose verdict sits on its own line, so a reader test can hide it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(PKG, 'skills');
const MAX_BYTES = 6144;

/** The house skill folders (not vendor): names. */
export function houseSkills(dir = DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== 'vendor' && fs.existsSync(path.join(dir, e.name, 'SKILL.md')))
    .map((e) => e.name).sort();
}

/** What is wrong with one skill file's text: a list of plain lines, empty when it is fine. */
export function skillErrors(name, text) {
  const errs = [];
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes >= MAX_BYTES) errs.push(`${name}: ${bytes} bytes, the limit is under ${MAX_BYTES}`);
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!fm) errs.push(`${name}: no front matter`);
  else {
    if (!new RegExp(`^name: ${name}$`, 'm').test(fm[1])) errs.push(`${name}: front matter name is not ${name}`);
    if (!/^description: .{40,}$/m.test(fm[1])) errs.push(`${name}: no description of at least 40 characters`);
  }
  if (!/house rule wins/i.test(text)) errs.push(`${name}: does not say the house rule wins where stricter`);
  if (!/^## Sources$/m.test(text)) errs.push(`${name}: no "## Sources" section`);
  if (text.includes('—')) errs.push(`${name}: has an em dash`);
  const evals = text.split(/^## Eval cases$/m)[1];
  if (evals === undefined) errs.push(`${name}: no "## Eval cases" section`);
  else {
    const cases = evals.split(/^### Case \d+$/m).slice(1);
    if (cases.length !== 3) errs.push(`${name}: ${cases.length} eval cases, want 3`);
    cases.forEach((c, i) => {
      if (!/^Case: .{20,}$/m.test(c)) errs.push(`${name}: case ${i + 1} has no "Case:" line`);
      if (!/^Verdict: (PASS|FAIL)\. .+$/m.test(c)) errs.push(`${name}: case ${i + 1} has no "Verdict: PASS." or "Verdict: FAIL." line`);
    });
  }
  return errs;
}

describe('house skills', () => {
  it('has the picture and finish side skills, each under 6 KB with sources and 3 eval cases', () => {
    const names = houseSkills();
    for (const n of ['trailer-structure', 'beat-sync', 'vertical-hooks', 'sound-pass', 'grade-game-footage', 'titles']) expect(names).toContain(n);
    const errs = [];
    for (const n of names) {
      const text = fs.readFileSync(path.join(DIR, n, 'SKILL.md'), 'utf8');
      console.log(`skill ${n}: ${Buffer.byteLength(text, 'utf8')} bytes`);
      errs.push(...skillErrors(n, text));
    }
    expect(errs).toEqual([]);
  });

  it('names each fault of a bad skill file', () => {
    const bad = `---\nname: other\ndescription: short\n---\n# X\n—\n## Eval cases\n### Case 1\nCase: something long enough to count here\nVerdict: maybe\n`;
    const errs = skillErrors('x', bad + 'y'.repeat(MAX_BYTES));
    for (const re of [/bytes, the limit/, /name is not x/, /no description/, /house rule wins/, /no "## Sources"/, /em dash/, /1 eval cases, want 3/, /case 1 has no "Verdict/]) {
      expect(errs.some((e) => re.test(e)), String(re)).toBe(true);
    }
    expect(skillErrors('x', fs.readFileSync(path.join(DIR, 'beat-sync', 'SKILL.md'), 'utf8').replace(/^name: beat-sync$/m, 'name: x'))).toEqual([]);
  });
});
