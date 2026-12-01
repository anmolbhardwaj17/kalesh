// P2-701: the MakeHuman import setting and delivery folder of tools/characters/crowd_build.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MH_REL, crowdSize, deliveryDir, mhImport, sourceFiles } from './crowd_build.mjs';

describe('crowd_build MakeHuman sources', () => {
  it('retargets the <file>_rig skeleton through the MakeHuman bone map and keeps the A-pose', () => {
    const t = mhImport('male.fbx');
    expect(t).toContain('source_file="res://characters/mh_src/male.fbx"');
    expect(t).toContain('"PATH:male_rig/Skeleton3D"');
    expect(t).toContain('Resource("res://characters/rig/mh_bone_map.tres")');
    expect(t).toContain('"retarget/rest_fixer/fix_silhouette/enable": false');
    expect(t).toContain('animation/import=false');
    expect(mhImport('female_heavy.fbx')).toContain('"PATH:female_heavy_rig/Skeleton3D"');
  });

  it('finds the delivery in this checkout, or the main checkout from a worktree', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crowdbuild-'));
    const main = path.join(tmp, 'main');
    const wt = path.join(tmp, 'wt');
    fs.mkdirSync(path.join(main, MH_REL), { recursive: true });
    fs.mkdirSync(wt, { recursive: true });
    fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${main}/.git/worktrees/wt\n`);
    expect(deliveryDir(main)).toBe(path.join(main, MH_REL));
    expect(deliveryDir(wt)).toBe(path.join(main, MH_REL));
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

// P2-702: the FBX files a build reads (a row's src, a blend's two sources) and the size of rig/crowd.
describe('crowd_build body set', () => {
  const rows = [
    { id: 'man_a', scene: 'res://characters/rig/mannequin_m.scn' },
    { id: 'mh_male', src: 'male.fbx' },
    { id: 'mh_female', src: 'female.fbx' },
    { id: 'mh_mix', blend: { a: 'male.fbx', b: 'male_heavy.fbx', w: 0.5 } },
  ];
  it('lists every source once, a blend both of its bodies', () => {
    expect(sourceFiles(rows).sort()).toEqual(['female.fbx', 'male.fbx', 'male_heavy.fbx']);
    expect(sourceFiles(rows, ['mh_mix']).sort()).toEqual(['male.fbx', 'male_heavy.fbx']);
    expect(sourceFiles(rows, ['man_a'])).toEqual([]);
  });

  it('counts the clip files apart from the row files', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crowdsize-'));
    fs.writeFileSync(path.join(tmp, 'mh_male.res'), Buffer.alloc(300));
    fs.writeFileSync(path.join(tmp, 'mh_male_clips.res'), Buffer.alloc(500));
    fs.writeFileSync(path.join(tmp, 'notes.txt'), 'x');
    expect(crowdSize(tmp)).toEqual({ files: 2, clipFiles: 1, total: 800, clips: 500 });
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
