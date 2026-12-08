// The wire mass look-dev strip (P2-1039): its id, its five cells and its committed fixture.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { kindOf, stripPoses, STRIP_RE } from './lookdev_lib.mjs';
import { strip } from './wire_strip.mjs';

describe('look-dev strip', () => {
  it('names its kind and frames five cells round the middle pole', () => {
    expect(STRIP_RE.test('electric_pole__strip_old')).toBe(true);
    expect(kindOf('electric_pole__strip_used')).toBe('electric_pole');
    const poses = stripPoses([0, 0.15, 0.55]);
    expect(poses.map((p) => p.id)).toEqual(['head', 'shaft', 'bays', 'along', 'far']);
    expect(poses.every((p) => p.pos[1] >= 1.6 && p.pos[2] > 0.55)).toBe(true);
  });
  it('matches the committed fixture (rerun node tools/look/wire_strip.mjs after a change)', () => {
    const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'game', 'data', 'lookdev_wire_strip.json');
    expect(JSON.parse(fs.readFileSync(f, 'utf8'))).toEqual(JSON.parse(JSON.stringify(strip(1039))));
  });
});
