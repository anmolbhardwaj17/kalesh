import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPicks, importFile } from './cmu_build.mjs';
import { caption, framesOf } from '../../../harness/bin/motionsheet.mjs';

// P2-727: the CMU motion test's pick list, the comparison's data and its video frame order.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const test = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/motion_test.json'), 'utf8'));
const bodies = JSON.parse(fs.readFileSync(path.join(ROOT, 'game/data/people/bodies.json'), 'utf8'));
const scen = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/verify/scenarios.json'), 'utf8'));

describe('CMU motion test data (P2-727)', () => {
  it('the picks pass the checks; a bad pick is named', () => {
    expect(checkPicks(test)).toEqual([]);
    const bad = { picks: [{ id: 'Walk', bvh: '143', cut: [3, 1], mode: 'run', fps: 50 }, { id: 'a', bvh: '1_1', cut: [0, 2], mode: 'walk', period: [1, 3] }, { id: 'a', bvh: '1_1', cut: [0, 2], mode: 'stand' }] };
    const e = checkPicks(bad).join('\n');
    for (const w of ['pick Walk: id', 'pick Walk: bvh', 'pick Walk: cut', 'pick Walk: mode', 'pick Walk: fps', 'pick a: a walk needs period', 'pick a: repeated']) expect(e).toContain(w);
  });

  it('every action has a clip or a named gap in each library, and every clip is built on mh_male', () => {
    const mh = bodies.bodies.find((b) => b.id === 'mh_male');
    const known = new Set([...Object.keys(bodies.clips), ...Object.keys(mh.clips)]);
    for (const lib of test.libraries) {
      for (const a of test.actions) {
        expect(lib.clips, `${lib.id} ${a}`).toHaveProperty(a);
        if (lib.clips[a]) expect(known.has(lib.clips[a]), `${lib.id} ${a}: ${lib.clips[a]}`).toBe(true);
      }
      expect(lib.licence && lib.verdict && lib.performers, lib.id).toBeTruthy();
    }
    for (const p of test.picks) expect(mh.clips[`cmu_${p.id}`]?.src).toBe(`cmu:${p.id}`);
  });

  it('the motion_compare scenario mirrors the actions and the clips of motion_test.json', () => {
    const s = scen.scenarios.find((x) => x.name === 'motion_compare');
    expect(s.steps[0].params.test.actions).toEqual(test.actions);
    expect(s.steps[0].params.test.libraries).toEqual(test.libraries.map((l) => ({ id: l.id, clips: l.clips })));
  });

  it('the import maps the converted skeleton with the Mixamo bone map', () => {
    const t = importFile('walk.fbx');
    expect(t).toContain('source_file="res://characters/cmu_src/walk.fbx"');
    expect(t).toContain('"PATH:Armature/Skeleton3D"');
    expect(t).toContain('mixamo_bone_map.tres');
  });

  it('the video frames go by action then frame; a caption names each library and its gaps', () => {
    const files = ['motion_walk_001.png', 'motion_walk_000.png', 'motion_walk_relaxed_000.png', 'motion_sit_000.png', 'other.png'];
    expect(framesOf(files, ['walk', 'walk_relaxed', 'sit'])).toEqual({ walk: ['motion_walk_000.png', 'motion_walk_001.png'], walk_relaxed: ['motion_walk_relaxed_000.png'], sit: ['motion_sit_000.png'] });
    const c = caption({ libraries: [{ id: 'ual', clips: { talk: '' } }, { id: 'cmu', clips: { talk: 'cmu_talk' } }] }, 'talk');
    expect(c).toEqual({ title: 'talk', libs: ['UAL: gap', 'CMU: cmu_talk'] });
  });
});
