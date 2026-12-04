// P2-701: the MakeHuman import setting and delivery folder of tools/characters/crowd_build.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CROWD_BUDGET_BYTES, MH_REL, checkClipFiles, clipSources, crowdHomes, crowdSize, deliveryDir, mhImport, misplaced, sourceFiles } from './crowd_build.mjs';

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

// P2-735: Mixamo is the one motion library (owner 2026-11-29): no row of bodies.json bakes a clip of another library,
// and the --clips check names a built clip that is not Mixamo's.
describe('crowd_build Mixamo-only clips', () => {
  const data = JSON.parse(fs.readFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../game/data/people/bodies.json'), 'utf8'));

  it('every row of bodies.json bakes Mixamo clips only', () => {
    for (const row of data.bodies) {
      const src = clipSources(data, row);
      const foreign = Object.entries(src).filter(([, s]) => !s.startsWith('mx:'));
      expect(foreign, row.id).toEqual([]);
      expect(Object.keys(src).length, row.id).toBeGreaterThan(10);
    }
    expect(clipSources(data, data.bodies.find((b) => b.id === 'mh_male')).jog).toBe('mx:jogging');
  });

  it('a mixamo row drops the shared clips of other libraries; a row\'s own clips go over the table', () => {
    const d = { clips: { w: { src: 'loco:Walk' }, i: { src: 'mx:idle' } }, mhClips: { jog: { src: 'mx:jogging' } } };
    expect(clipSources(d, { id: 'a' })).toEqual({ w: 'loco:Walk', i: 'mx:idle' });
    expect(clipSources(d, { id: 'b', mixamo: true })).toEqual({ i: 'mx:idle', jog: 'mx:jogging' });
    expect(clipSources(d, { id: 'c', mixamo: true, clips: { i: { src: 'cmu:idle' } } }).i).toBe('cmu:idle');
  });

  it('names a built clip that is not Mixamo\'s, a stale clip the table lost, and finds the row of a clip file', () => {
    const d = { clips: { walk_b: { src: 'mx:walking' }, sit_b: { src: 'ual:Sit' } }, bodies: [{ id: 'man_a' }, { id: 'mh_x', mixamo: true }] };
    const files = [
      { file: 'man_a.res', id: 'man_a', body: 'man_a', clips: ['sit_b', 'walk_b'] },
      { file: 'mh_x.res', id: 'mh_x', body: 'mh_x', clipsFile: 'mh_x_clips.res', clips: [] },
      { file: 'mh_x_clips.res', id: '', body: 'mh_x', clips: ['walk_a', 'walk_b'] },
    ];
    const r = checkClipFiles(files, d);
    expect(r.map((x) => x.file)).toEqual(['man_a.res', 'mh_x_clips.res']);
    expect(r[0].foreign).toEqual(['sit_b']);
    expect(r[1]).toMatchObject({ row: 'mh_x', foreign: ['walk_a'], src: { walk_a: '?', walk_b: 'mx:walking' } });
  });

  // P2-943: rig/crowd holds what the street loads; a weight 0 row and a body only such rows use live in rig/crowd_bench
  it('puts a weight 0 row and the clip file of a body no street row wears on the bench', () => {
    const d = { bodies: [{ id: 'plain', weight: 0 }, { id: 'plain_o1', body: 'plain' }, { id: 'lone', weight: 0 }, { id: 'lone_o1', body: 'lone', weight: 0 }, { id: 'old' }] };
    expect(crowdHomes(d)).toEqual({
      'plain.res': 'bench', 'plain_clips.res': 'out', 'plain_o1.res': 'out', 'lone.res': 'bench', 'lone_clips.res': 'bench', 'lone_o1.res': 'bench',
      'old.res': 'out', 'old_clips.res': 'out',
    });
    expect(misplaced(d, { out: ['plain_o1.res', 'plain_clips.res', 'lone.res'], bench: ['plain.res', 'ghost.res'] }))
      .toEqual(['out/lone.res (belongs in bench)', 'bench/ghost.res (no row)']);
    expect(CROWD_BUDGET_BYTES).toBe(50e6);
  });

  it('keeps every built file of the repo in its folder and rig/crowd within its budget', () => {
    const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
    const data = JSON.parse(fs.readFileSync(path.join(root, 'game/data/people/bodies.json'), 'utf8'));
    const ls = (d) => fs.readdirSync(path.join(root, d)).filter((x) => x.endsWith('.res'));
    expect(misplaced(data, { out: ls('game/characters/rig/crowd'), bench: ls('game/characters/rig/crowd_bench') })).toEqual([]);
    expect(crowdSize(path.join(root, 'game/characters/rig/crowd')).total).toBeLessThanOrEqual(CROWD_BUDGET_BYTES);
  });
});
