// P2-701: the MakeHuman import setting and delivery folder of tools/characters/crowd_build.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MH_REL, deliveryDir, mhImport } from './crowd_build.mjs';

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
