// P2-497: the picture preflight's real calibration set. The four cuts the owner rejected on 2026-11-15 each fail
// for a reason his words name, the piece 1 draft is printed check by check, every check names its case, and the
// tracked proxies stay under 2 MB. Reads only this folder and the package; writes nothing (no harness state).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { readCalibration, missingCases, calibrate, readFacts } from '../../../cutroom/src/checks/index.mjs';
import { loadRules, PICTURE_CHECKS } from '../../../cutroom/src/checks/picture.mjs';
import { loadFormats, BUILTIN_FORMATS } from '../../../cutroom/src/formats.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cal = readCalibration(HERE);

describe('calibration set (P2-497)', () => {
  it('holds the four rejected cuts and the piece 1 draft, each with facts that pass the schema and a proxy under 2 MB', () => {
    expect(cal.errors).toEqual([]);
    expect(cal.cases.map((c) => [c.id, c.verdict])).toEqual([['rej_sample1', 'rejected'], ['rej_test', 'rejected'], ['rej_collage', 'rejected'], ['rej_motion', 'rejected'], ['draft_sat_to_street', 'draft']]);
    for (const c of cal.cases) {
      expect(readFacts(c.facts).piece, c.id).toBeTruthy();
      expect(fs.statSync(c.video).size, c.id).toBeLessThan(2 * 1048576);
    }
  });
  it('names a case for every check', () => {
    expect(missingCases(cal)).toEqual([]);
    expect(Object.keys(cal.checks).sort()).toEqual([...PICTURE_CHECKS].sort());
  });
  it('4 of 4 rejected cuts fail with a reason their owner words name; the draft is printed check by check', async () => {
    const rows = await calibrate({ cal, rows: loadFormats([BUILTIN_FORMATS]).rows, rules: loadRules() });
    const rej = rows.filter((r) => r.case.verdict === 'rejected');
    expect(rej.map((r) => [r.case.id, r.ok])).toEqual([['rej_sample1', true], ['rej_test', true], ['rej_collage', true], ['rej_motion', true]]);
    const said = Object.fromEntries(rej.map((r) => [r.case.id, [...new Set(r.matched.map((m) => m.check))].sort()]));
    expect(said.rej_sample1).toEqual(expect.arrayContaining(['transitions', 'stills']));
    expect(said.rej_test).toContain('stills');
    expect(said.rej_collage).toEqual(expect.arrayContaining(['stills', 'same_subject']));
    expect(said.rej_motion).toEqual(expect.arrayContaining(['equal_shots', 'same_subject']));
    const draft = rows.find((r) => r.case.id === 'draft_sat_to_street');
    expect(draft.result.checks.map((c) => c.id)).toEqual(PICTURE_CHECKS);
    expect(draft.result.checks.filter((c) => !c.case)).toEqual([]);
  });
});
