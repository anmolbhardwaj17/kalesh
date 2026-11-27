// The car converter's argument, path and judgement rules (P2-566, convert_lib.mjs). No Blender run here.
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { cleanName, expectedSize, judge, kindOf, mayWrite, notes, outPath, parseArgs, pickModel, sizeOf, stemOf, textureArchives, unpackCommands, unpackDir, UsageError } from './convert_lib.mjs';

describe('parseArgs', () => {
  it('reads a file and the flags', () => {
    const o = parseArgs(['r8.fbx', '--length', '4.43', '--textures', 'r8.textures.rar', '--scale', '0.01', '--force', '--dry']);
    expect(o).toMatchObject({ files: ['r8.fbx'], length: 4.43, textures: ['r8.textures.rar'], scale: 0.01, force: true, dry: true });
  });
  it('help needs no file', () => expect(parseArgs(['--help']).help).toBe(true));
  it('refuses a wrong flag, a missing value, no file, two files', () => {
    expect(() => parseArgs(['a.fbx', '--bogus'])).toThrow(/unknown flag --bogus/);
    expect(() => parseArgs(['a.fbx', '--length'])).toThrow(UsageError);
    expect(() => parseArgs(['a.fbx', '--length', '-3'])).toThrow(/positive/);
    expect(() => parseArgs(['a.fbx', '--sheet', '--dry'])).toThrow(/needs a value/);
    expect(() => parseArgs([])).toThrow(/no input file/);
    expect(() => parseArgs(['a.fbx', 'b.fbx'])).toThrow(/one file at a time/);
    expect(() => parseArgs(['a.fbx', '--length', '4', '--sheet', 'x'])).toThrow(/give one/);
    expect(() => parseArgs(['a.fbx', '--sheet', 'Bad-Id'])).toThrow(/not a body id/);
    expect(() => parseArgs(['a.fbx', '--out', 'a.fbx'])).toThrow(/\.glb/);
  });
});

describe('names and paths', () => {
  it('kinds', () => {
    expect(kindOf('x/Mercedes_Benz_560_SEL.blend.zip').kind).toBe('archive');
    expect(kindOf('r8.textures.rar').kind).toBe('archive');
    expect(kindOf('A.FBX').kind).toBe('fbx');
    expect(kindOf('a.obj').kind).toBe('obj');
    expect(kindOf('a.blend').kind).toBe('blend');
    expect(kindOf('a.max').kind).toBe(null);
  });
  it('stems drop archive, model and textures extensions', () => {
    expect(stemOf('/d/Mercedes_Benz_560_SEL.blend.zip')).toBe('Mercedes_Benz_560_SEL');
    expect(stemOf('Audi R8.fbx.zip')).toBe('Audi R8');
    expect(stemOf('r8.textures.rar')).toBe('r8');
    expect(stemOf('MB.W222.AMG.blend')).toBe('MB.W222.AMG');
  });
  it('clean names', () => {
    expect(cleanName('Range_Rover_Sports_2018__.Blend_')).toBe('range_rover_sports_2018_blend');
    expect(cleanName('MB.W222.AMG')).toBe('mb_w222_amg');
    expect(cleanName('---')).toBe('car');
  });
  it('the GLB goes beside the original input, or to --out', () => {
    expect(outPath('/raw/item/Volvo_S90.zip')).toBe('/raw/item/volvo_s90.glb');
    expect(outPath('/raw/r8/r8.fbx')).toBe('/raw/r8/r8.glb');
    expect(outPath('/raw/r8/r8.fbx', { out: '/tmp/x.glb' })).toBe('/tmp/x.glb');
    expect(unpackDir('/raw/a/Texture.zip')).toBe('/raw/a/texture_unpacked');
  });
  it('sibling texture archives match the stem only', () => {
    const sib = ['/d/r8.fbx', '/d/r8.textures.rar', '/d/r8_tex.zip', '/d/r80.zip', '/d/audi.zip', '/d/r8.fbx.zip'];
    expect(textureArchives('/d/r8.fbx', sib)).toEqual(['/d/r8.fbx.zip', '/d/r8.textures.rar', '/d/r8_tex.zip']);
    expect(textureArchives('/d/r8.fbx.zip', sib)).toEqual(['/d/r8.textures.rar', '/d/r8_tex.zip']);
  });
  it('an existing GLB is never overwritten unless this tool wrote it and --force', () => {
    expect(mayWrite('/x.glb', { exists: false }).ok).toBe(true);
    expect(mayWrite('/x.glb', { exists: true, ours: false }, { force: true })).toMatchObject({ ok: false, why: expect.stringMatching(/refuse_overwrite/) });
    expect(mayWrite('/x.glb', { exists: true, ours: true }).ok).toBe(false);
    expect(mayWrite('/x.glb', { exists: true, ours: true }, { force: true }).ok).toBe(true);
  });
  it('unpack tools: unzip for a zip, unar then 7z then unrar then bsdtar for a rar', () => {
    expect(unpackCommands('/a/x.zip', '/a/x_unpacked')[0][0]).toBe('unzip');
    expect(unpackCommands('/a/x.rar', '/a/o').map((c) => c[0])).toEqual(['unar', '7zz', '7z', 'unrar', 'bsdtar']);
  });
});

describe('pickModel', () => {
  const f = (p, size) => ({ path: p, size });
  it('prefers blend, then fbx, gltf, obj; skips mac forks and blend backups', () => {
    expect(pickModel([f('/u/a.obj', 9), f('/u/a.fbx', 5), f('/u/a.blend', 1)])).toBe('/u/a.blend');
    expect(pickModel([f('/u/a.obj', 9), f('/u/__MACOSX/a.fbx', 5)])).toBe('/u/a.obj');
    expect(pickModel([f('/u/a.blend1', 9), f('/u/a.fbx', 5)])).toBe('/u/a.fbx');
  });
  it('the largest of a kind, or --pick', () => {
    expect(pickModel([f('/u/lo.fbx', 1), f('/u/hi.fbx', 9)])).toBe('/u/hi.fbx');
    expect(pickModel([f('/u/lo.fbx', 1), f('/u/hi.fbx', 9)], { pick: 'lo.fbx' })).toBe('/u/lo.fbx');
    expect(() => pickModel([f('/u/a.fbx', 1)], { pick: 'b.fbx' })).toThrow(/pick_not_found:b.fbx/);
  });
  it('no model is a named failure (a .max or .3ds alone)', () => {
    expect(() => pickModel([f('/u/a.max', 1), f('/u/a.3DS', 1), f('/u/t.jpg', 1)])).toThrow(/no_model_in_archive/);
  });
});

describe('judge', () => {
  const box = (l, w, h) => [[0, 0, 0], [l, w, h]];
  it('sizes: length the longer ground axis', () => {
    expect(sizeOf(box(1.8, 4.5, 1.5))).toMatchObject({ length: 4.5, width: 1.8, height: 1.5, along: 'y' });
  });
  it('names each missing texture with its materials', () => {
    const p = judge({ bounds: box(4, 1.8, 1.5), images: { missing: [{ image: 'Tyre', file: 'RR_tyre.png', materials: ['tyre', 'rim'] }] } }, null);
    expect(p).toEqual(['missing texture: RR_tyre.png (image Tyre; materials tyre, rim)']);
  });
  it('a centimetre file is a wrong scale with the factor, not rescaled', () => {
    const p = judge({ bounds: box(443, 194, 124), images: {} }, null);
    expect(p[0]).toMatch(/wrong scale: length 443 m is not a car.*--scale 0.01 gives 4.43 m/);
  });
  it('off the sheet by more than 8% is a wrong scale; within passes', () => {
    expect(judge({ bounds: box(4.43, 1.9, 1.24), images: {} }, { length: 4.426, from: '--length' })).toEqual([]);
    const p = judge({ bounds: box(4.9, 1.9, 1.24), images: {} }, { length: 4.426, from: 'sheet x' });
    expect(p[0]).toMatch(/wrong scale: length 4.9 m, sheet x says 4.426 m \(x1.11\); rerun with --scale 0.9033/);
  });
  it('a tall model and an empty one are named', () => {
    expect(judge({ bounds: box(1.5, 1.4, 4.4), images: {} }, null).join()).toMatch(/up axis/);
    expect(judge({ bounds: null, images: {} }, null)).toEqual(['no meshes: the file has no visible mesh objects']);
  });
  it('sheet block to the expected size', () => {
    const s = { length_m: { value: 3.99 }, width_m: { value: 1.745 }, height_m: { value: 1.5 } };
    expect(expectedSize({ sheet: 'hatch_balloono' }, s)).toMatchObject({ length: 3.99, height: 1.5 });
    expect(() => expectedSize({ sheet: 'x' }, {})).toThrow(/sheet_no_length:x/);
    expect(expectedSize({}, null)).toBe(null);
  });
  it('relinks are listed per folder, never silent', () => {
    const n = notes({ images: { relinked: [{ image: 'a', now: path.join('/t', 'a.png'), by: 'name', choices: 1 }, { image: 'b', now: '/t/b.jpg', was: 'C:\\x\\b.tga', by: 'stem', choices: 2 }] } });
    expect(n).toEqual(['2 texture(s) found by file name in /t: a.png, b.jpg (for b.tga) (2 candidates)']);
  });
});

describe('unit slips and file kinds', () => {
  it('the power of ten nearest a car', async () => {
    const { tenGuess } = await import('./convert_lib.mjs');
    expect(tenGuess(443)).toBe(0.01);
    expect(tenGuess(32.374)).toBe(0.1);
    expect(tenGuess(125883.9)).toBe(0.0001);
    expect(tenGuess(0.045)).toBe(100);
    expect(tenGuess(4.4)).toBe(1);
  });
  it('a car wider than 3.2 m names its largest objects', () => {
    const p = judge({ bounds: [[0, 0, 0], [11.6, 8.87, 4.37]], biggest: [{ name: 'Plane', size: [11.6, 8.87, 0] }], images: {} }, null);
    expect(p[0]).toMatch(/not a car's shape.*largest: Plane 11.6 x 8.87 x 0 m/);
  });
  it('ASCII FBX is told apart from binary', async () => {
    const { fbxIsAscii } = await import('./convert_lib.mjs');
    expect(fbxIsAscii(Buffer.from('Kaydara FBX Binary  \0\x1a\0'))).toBe(false);
    expect(fbxIsAscii(Buffer.from('; FBX 7.3.0 project file'))).toBe(true);
  });
});

describe('--drop', () => {
  it('takes a regex, refuses a bad one, and the report names what went', () => {
    expect(parseArgs(['a.blend', '--drop', '^Plane$']).drop).toBe('^Plane$');
    expect(() => parseArgs(['a.blend', '--drop', '(['])).toThrow(/not a regular expression/);
    expect(notes({ dropped: ['Plane'] })).toEqual(['dropped 1 objects (--drop): Plane']);
  });
});

describe('plain shaders', () => {
  it('are named, not changed', () => {
    expect(notes({ plain_shaders: [{ material: 'Glass', shader: 'BSDF_GLASS' }] })[0]).toMatch(/1 material\(s\) not on a Principled BSDF.*Glass \(BSDF_GLASS\)/);
  });
});
