import { describe, it, expect } from 'vitest';
import { ruleRow, rulesPayload } from './rulesview.mjs';

const reg = {
  classes: { process: 'A process rule' },
  rules: [
    { id: 'a', text: 'Do a.', class: 'process', status: 'enforced', enforced_by: ['scenario:x', 'test:y'], src: [{ file: 'harness/design/OWNER_EYE.md', line: 15 }, { ref: 'OWNER_EYE The bar' }] },
    { id: 'b', text: 'Do b.', class: 'process', status: 'pending', task: 'P2-1', src: [] },
    { id: 'c', text: 'Do c.', class: 'process', status: 'not_enforced', judged_by: 'verifier', note: 'n' },
  ],
};

describe('rules view', () => {
  it('turns a rule into one compact row', () => {
    const r = ruleRow(reg.rules[0]);
    expect(r).toMatchObject({ id: 'a', status: 'enforced', checks: ['scenario:x', 'test:y'], src: ['OWNER_EYE.md:15', 'OWNER_EYE The bar'], task: null });
  });
  it('fills defaults for missing fields', () => {
    expect(ruleRow(reg.rules[2])).toMatchObject({ checks: [], src: [], judgedBy: 'verifier', note: 'n' });
  });
  it('the payload lists every rule, enforced too, and drops the open list', () => {
    const p = rulesPayload({ total: 3, status: { enforced: 1 }, pendingByTask: {}, open: [{ id: 'b' }] }, reg);
    expect(p.all.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(p.open).toBeUndefined();
    expect(p.classes.process).toBe('A process rule');
    expect(p.total).toBe(3);
  });
});
