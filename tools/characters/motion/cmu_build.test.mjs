import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPicks, importFile } from './cmu_build.mjs';

// P2-727: the CMU motion test's pick list and import setting. P2-735: Mixamo is the one library (owner 2026-11-29), so
// no CMU clip is built into the crowd and the motion_compare scenario and its video tool are retired; the converter
// stays parked with the fair CMU round (DEFERRED.md P2-729).
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const test = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/motion_test.json'), 'utf8'));

describe('CMU motion test data (P2-727)', () => {
  it('the picks pass the checks; a bad pick is named', () => {
    expect(checkPicks(test)).toEqual([]);
    const bad = { picks: [{ id: 'Walk', bvh: '143', cut: [3, 1], mode: 'run', fps: 50 }, { id: 'a', bvh: '1_1', cut: [0, 2], mode: 'walk', period: [1, 3] }, { id: 'a', bvh: '1_1', cut: [0, 2], mode: 'stand' }] };
    const e = checkPicks(bad).join('\n');
    for (const w of ['pick Walk: id', 'pick Walk: bvh', 'pick Walk: cut', 'pick Walk: mode', 'pick Walk: fps', 'pick a: a walk needs period', 'pick a: repeated']) expect(e).toContain(w);
  });

  it('the import maps the converted skeleton with the Mixamo bone map', () => {
    const t = importFile('walk.fbx');
    expect(t).toContain('source_file="res://characters/cmu_src/walk.fbx"');
    expect(t).toContain('"PATH:Armature/Skeleton3D"');
    expect(t).toContain('mixamo_bone_map.tres');
  });

});
