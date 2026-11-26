import { describe, expect, it } from 'vitest';
import { rowsOf, viewCheck } from './identical_rows.mjs';

// a police line along z at x 10, members end to end (P2-432): Y a yellow steel barricade 2 m long, R a red water barrier
const line = (seq) => {
  const out = [];
  let z = 0;
  seq.forEach((k, i) => {
    const reach = k === 'Y' ? 1.0 : 0.53;
    if (i > 0) z -= (out[i - 1].reach + reach + 0.1);
    out.push({ id: `b${i}`, kind: k, x: 10, y: 0, z, reach });
  });
  return out;
};
const pose = { cam: [0, 1.7, -8], target: [40, 2.2, -8] };

describe('identical rows (P2-432)', () => {
  it('flags the old closure: nine yellow steel barricades end to end', () => {
    const r = viewCheck(line(['R', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'R']), pose);
    expect(r.longest).toBe(9);
    expect(r.flags.length).toBe(1);
  });
  it('passes the mixed closure: never three of one kind in a row', () => {
    const r = viewCheck(line(['R', 'Y', 'Y', 'R', 'Y', 'R', 'Y', 'Y', 'R', 'Y', 'Y', 'R', 'Y']), pose);
    expect(r.longest).toBe(2);
    expect(r.flags).toEqual([]);
  });
  it('splits rows at a gap wider than the link, and keeps the order along the line', () => {
    const a = line(['Y', 'Y']);
    const b = line(['Y', 'Y']).map((it, i) => ({ ...it, id: `c${i}`, z: it.z - 10 }));
    const rows = rowsOf([...a, ...b], 1.5);
    expect(rows.length).toBe(2);
    expect(rows.every((r) => r.run === 2)).toBe(true);
  });
  it('leaves rows off screen out', () => {
    const behind = line(['Y', 'Y', 'Y']).map((it) => ({ ...it, x: -30 }));
    expect(viewCheck(behind, pose).rows).toBe(0);
  });
});
