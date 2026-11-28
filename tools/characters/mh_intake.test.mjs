// P2-700: the MakeHuman body intake refuses broken bodies with the reason printed. The pure checks run everywhere; the
// broken FBX copies (a renamed bone, a dropped vertex, a body 5 cm taller) need Blender and the gitignored delivery
// (main checkout only) and are skipped without them.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLENDER, breakCopy, checkBody, checkSet, defaultDir, expectedParent, licenceTable, measure, parseArgs, upsertCredits } from './mh_intake.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TOOL = path.join(ROOT, 'tools/characters/mh_intake.mjs');
const DIR = defaultDir(ROOT);
const HAVE = fs.existsSync(BLENDER) && fs.existsSync(path.join(DIR, 'male.fbx'));

const BONES = ['Root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'neck_01', 'head', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'upperarm_r', 'clavicle_r'];
const manifest = {
  bone_names: BONES,
  face_shape_keys: { names: ['jawOpen', 'eyeBlinkLeft'] },
  files: [{ name: 'a.fbx', vertex_count: 10, triangle_count: 16, height_m: 1.7, bone_count: BONES.length, face_shape_key_count: 2 }],
};
const head = { upperarm_l: [[0.2, 1.4, 0], [0.35, 1.2, 0]], upperarm_r: [[-0.2, 1.4, 0], [-0.35, 1.2, 0]], foot_l: [[0.1, 0.08, 0], [0.1, 0, 0.1]], ball_l: [[0.1, 0.02, 0.12], [0.1, 0, 0.2]] };
function facts(edit = (f) => f) {
  const f = {
    path: '/x/a.fbx', armatures: 1, meshes: 1, vertices: 10, polygons: 8, triangles: 16, shapeKeys: ['jawOpen', 'eyeBlinkLeft'],
    global: { UpAxis: 1, UpAxisSign: 1, UnitScaleFactor: 1 }, meshModelScale: [100, 100, 100],
    bbox: { min: [-0.5, 0, -0.2], max: [0.5, 1.7, 0.1] }, topologyHash: 'abc',
    bones: BONES.map((n) => ({ name: n, parent: expectedParent(n), head: (head[n] || [[0, 1, 0]])[0], tail: (head[n] || [[0, 1, 0], [0, 1.1, 0]])[1] })),
  };
  return edit(f);
}

describe('mh_intake (pure)', () => {
  it('knows the game_engine parents', () => {
    expect(expectedParent('Root')).toBe(null);
    expect(expectedParent('thigh_r')).toBe('pelvis');
    expect(expectedParent('clavicle_l')).toBe('spine_03');
    expect(expectedParent('index_01_l')).toBe('hand_l');
    expect(expectedParent('thumb_03_r')).toBe('thumb_02_r');
    expect(expectedParent('ball_r')).toBe('foot_r');
  });

  it('passes a good body and measures it', () => {
    expect(checkBody(facts(), manifest.files[0], manifest)).toEqual([]);
    const m = measure(facts());
    expect(m.heightM).toBe(1.7);
    expect(m.metresPerUnit).toBe(1);
    expect(m.front).toBe('+Z');
    expect(m.aPoseDeg.l).toBeGreaterThan(40);
  });

  it('refuses a renamed bone, a dropped vertex, a height 5 cm off, a T-pose, centimetres and Z up', () => {
    const e = manifest.files[0];
    const ren = checkBody(facts((f) => { f.bones[1].name = 'pelvis_x'; return f; }), e, manifest);
    expect(ren.join(' ')).toMatch(/bone names differ.*pelvis_x, want pelvis/);
    expect(checkBody(facts((f) => { f.vertices = 9; return f; }), e, manifest).join(' ')).toMatch(/9 vertices, manifest 10/);
    expect(checkBody(facts((f) => { f.bbox.max[1] = 1.75; return f; }), e, manifest).join(' ')).toMatch(/height 1.75 m, manifest 1.7 m/);
    const tpose = facts((f) => { const b = f.bones.find((x) => x.name === 'upperarm_l'); b.tail = [0.45, 1.4, 0]; return f; });
    expect(checkBody(tpose, e, manifest).join(' ')).toMatch(/upperarm_l 0 degrees under the horizontal/);
    expect(checkBody(facts((f) => { f.meshModelScale = [1, 1, 1]; return f; }), e, manifest).join(' ')).toMatch(/0.01 m a unit/);
    expect(checkBody(facts((f) => { f.global.UpAxis = 2; return f; }), e, manifest).join(' ')).toMatch(/want \+Y/);
    expect(checkBody(facts((f) => { f.shapeKeys = ['jawOpen']; return f; }), e, manifest).join(' ')).toMatch(/missing eyeBlinkLeft/);
  });

  it('refuses a body whose topology differs from the set', () => {
    const m2 = { ...manifest, files: [manifest.files[0], { ...manifest.files[0], name: 'b.fbx' }, { ...manifest.files[0], name: 'c.fbx' }] };
    const rows = ['a', 'b', 'c'].map((n) => facts((f) => { f.path = `/x/${n}.fbx`; if (n === 'c') f.topologyHash = 'zzz'; return f; }));
    const set = checkSet(rows, m2, ['a.fbx', 'b.fbx', 'c.fbx']);
    expect(set.pass).toBe(2);
    expect(set.results[2].reasons.join(' ')).toMatch(/topology hash zzz differs/);
  });

  it('lists every pack and credit name, and upserts the credit rows once', () => {
    const packs = { all_credit_names: ['Ann', 'Bo', 'Cy'], packs: [
      { pack: 'p1', zip: 'p1.zip', license: 'CC0', asset_license_counts: { CC0: 1 }, cc_by_authors: [], assets: [{ asset: 'x', license: 'CC0', author: 'Z' }] },
      { pack: 'p2', zip: 'p2.zip', license: 'CC-BY', asset_license_counts: { 'CC-BY': 2 }, cc_by_authors: ['Bo', 'Ann'], assets: [{ asset: 'y', license: 'CC-BY', author: 'Bo', original_author: 'Cy' }, { asset: 'w', license: 'CC-BY', author: 'Ann' }] },
    ] };
    const t = licenceTable(packs, 'src');
    expect(t.counts).toEqual({ packs: 2, cc0: 1, ccBy: 1, creditNames: 3 });
    expect(t.creditNames).toEqual(['Ann', 'Bo', 'Cy']);
    const c = { lines: [{ id: 'ual' }] };
    upsertCredits(upsertCredits(c));
    expect(c.lines.map((l) => l.id)).toEqual(['ual', 'mh_base', 'mpfb']);
  });

  it('a wrong flag prints the usage and exits non-zero', () => {
    expect(parseArgs(['--nope']).error).toMatch(/--nope/);
    const r = spawnSync(process.execPath, [TOOL, '--nope'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^usage: node tools\/characters\/mh_intake.mjs/m);
    const h = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
    expect(h.status).toBe(0);
    expect(h.stdout).toMatch(/^usage:/);
  });
});

describe.skipIf(!HAVE)('mh_intake (broken FBX copies, Blender)', () => {
  it('refuses 3 broken copies in a scratch dir with the reason printed', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-broken-'));
    try {
      // each copy is male.fbx broken one way, saved under the name of a body whose manifest row it is checked against
      breakCopy('rename_bone', path.join(DIR, 'male.fbx'), path.join(tmp, 'male.fbx'));
      breakCopy('drop_vertex', path.join(DIR, 'male.fbx'), path.join(tmp, 'male_heavy.fbx'));
      breakCopy('height', path.join(DIR, 'male.fbx'), path.join(tmp, 'male_thin.fbx'));
      const r = spawnSync(process.execPath, [TOOL, '--dir', tmp, '--manifest', path.join(DIR, 'manifest.json'), '--bodies', 'male,male_heavy,male_thin'], { encoding: 'utf8' });
      expect(r.status).toBe(1);
      expect(r.stdout).toMatch(/FAIL male\.fbx[^\n]*\n\s+bone names differ from the manifest order at 1 \(pelvis_x, want pelvis\)/);
      expect(r.stdout).toMatch(/FAIL male_heavy\.fbx[^\n]*\n\s+13379 vertices, manifest 13380/);
      expect(r.stdout).toMatch(/FAIL male_thin\.fbx[^\n]*\n\s+height 1\.7791 m, manifest 1\.7291 m/);
      expect(r.stdout).toMatch(/0 of 3 pass/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 120000);
});
