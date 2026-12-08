// High to low bake tool (P2-823): the argument check, the missing Blender, a bad game mesh refused with a clear message,
// the glb reader and writer and the collision carry-over. No Blender run here (one bake takes about 40 s; the tool's
// own command is the proof of a bake: node tools/assets/blender_bake.mjs bollard_striped).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { planRun, inspectLow, readGlb, writeGlb, carryPhysics, bake, blenderPath, HIGH_LICENCES, bakeSource, stampMaker, PRINTS } from './blender_bake.mjs';
import { glbMakerStamp } from './intake_lib.mjs';
import { MADE_LICENCE } from '../../harness/bin/asset_library_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const TOOL = path.join(HERE, 'blender_bake.mjs');
const BOLLARD = path.join(ROOT, 'game', 'assets', 'library', 'bollard_striped', 'bollard_striped.glb');
const yes = () => true;

/** A small glb: one node per entry of `meshes` ({name, count}), positions only, no binary data needed by the checks. */
function glb(meshes, extra = {}) {
  const json = {
    asset: { version: '2.0' },
    nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
    meshes: meshes.map((m, i) => ({ primitives: [{ attributes: { POSITION: i }, ...(m.mode != null ? { mode: m.mode } : {}) }] })),
    accessors: meshes.map((m) => ({ count: m.count, type: 'VEC3', componentType: 5126 })),
    ...extra,
  };
  return writeGlb(json, Buffer.alloc(8));
}

describe('blender_bake arguments', () => {
  it('--help prints the usage and exits 0', () => {
    const r = planRun(['--help']);
    expect(r.exit).toBe(0);
    expect(r.text).toMatch(/usage: node tools\/assets\/blender_bake\.mjs <kind>/);
  });

  it('a wrong flag or a stray word exits 2 with the usage', () => {
    for (const argv of [['bollard_striped', '--bogus'], ['bollard_striped', 'extra'], ['bollard_striped', '--ppm']]) {
      const r = planRun(argv, { exists: yes });
      expect(r.exit).toBe(2);
      expect(r.text).toMatch(/usage:/);
    }
  });

  it('needs a kind id and a sane density', () => {
    expect(planRun([], { exists: yes }).exit).toBe(2);
    expect(planRun(['Bad Kind'], { exists: yes }).exit).toBe(2);
    const r = planRun(['bollard_striped', '--ppm', '9'], { exists: yes });
    expect(r.exit).toBe(2);
    expect(r.text).toMatch(/--ppm must be a number from 64/);
  });

  it('says where Blender was looked for when it is missing', () => {
    const r = planRun(['bollard_striped'], { exists: (f) => f !== '/nowhere/blender', env: { BLENDER: '/nowhere/blender' } });
    expect(r.exit).toBe(1);
    expect(r.text).toMatch(/no Blender at \/nowhere\/blender: install Blender 4\.2 or newer, or set BLENDER/);
    expect(blenderPath({})).toBe('/opt/homebrew/bin/blender');
  });

  it('a kind with no recipe and no --high is refused with the way out', () => {
    const r = planRun(['some_kind'], { exists: (f) => !f.endsWith('some_kind.py') });
    expect(r.exit).toBe(1);
    expect(r.text).toMatch(/no high source for some_kind: pass --high .* or add tools\/assets\/bake_recipes\/some_kind\.py/);
  });

  it('a high source must be CC0 or CC-BY with its page', () => {
    expect(HIGH_LICENCES).toEqual(['CC0-1.0', 'CC-BY-4.0']);
    const base = ['bollard_striped', '--high', '/x/scan.glb'];
    expect(planRun([...base, '--url', 'https://polyhaven.com/a/x'], { exists: yes }).text).toMatch(/needs --licence CC0-1\.0 or CC-BY-4\.0/);
    expect(planRun([...base, '--licence', 'CC-BY-SA-4.0', '--url', 'https://x'], { exists: yes }).exit).toBe(1);
    expect(planRun([...base, '--licence', 'CC0-1.0'], { exists: yes }).text).toMatch(/needs its page: --url/);
    expect(planRun(['bollard_striped', '--high', '/x/scan.blend', '--licence', 'CC0-1.0', '--url', 'https://x'], { exists: yes }).text).toMatch(/must be \.glb/);
    const ok = planRun([...base, '--licence', 'CC-BY-4.0', '--url', 'https://sketchfab.com/x', '--author', 'Someone'], { exists: yes });
    expect(ok.job.high).toBe('/x/scan.glb');
    expect(ok.job.recipe).toBe(null);
    expect(ok.job.source).toEqual({ source: 'blender_bake', licence: 'CC-BY-4.0', url: 'https://sketchfab.com/x', author: 'Someone', base: 'code mesh', detail: 'scan or sculpt' });
  });

  it('P2-949: a recipe bake onto a code mesh is blender_bake, onto a mesh built in Blender blender_model, and the glb says so', () => {
    // the library bollard is Godot's export of the code kind: a recipe bake onto it is blender_bake, the project's own work
    const r = planRun(['bollard_striped', '--no-intake'], { exists: yes });
    expect(r.job.source).toEqual({ source: 'blender_bake', licence: MADE_LICENCE, url: null, author: null, base: 'code mesh', detail: 'recipe' });
    const godot = { asset: { generator: 'Godot Engine v4.7.2.stable', version: '2.0' } };
    const blender = { asset: { generator: 'Khronos glTF Blender I/O v5.0.21', version: '2.0' } };
    expect(bakeSource({ lowJson: godot }).source).toBe('blender_bake');
    expect(bakeSource({ lowJson: blender })).toMatchObject({ source: 'blender_model', base: 'mesh built in Blender', licence: MADE_LICENCE });
    expect(bakeSource({ lowJson: null }).source).toBe('blender_bake');
    // a re-bake of a baked glb (Blender wrote it) keeps the class its stamp names
    expect(bakeSource({ lowJson: stampMaker(structuredClone(blender), 'blender_bake') }).source).toBe('blender_bake');
    expect(bakeSource({ lowJson: stampMaker(structuredClone(godot), 'blender_model') }).source).toBe('blender_model');
    expect(planRun(['bollard_striped', '--no-intake'], { exists: yes, readLow: () => blender }).job.source.source).toBe('blender_model');
    // the stamp survives the glb writer and the intake reads it as the default --source
    const json = stampMaker({ asset: { version: '2.0' }, nodes: [] }, 'blender_bake');
    expect(json.asset.extras.kalesh_maker).toBe('blender_bake');
    expect(glbMakerStamp(writeGlb(json, null))).toBe('blender_bake');
    expect(glbMakerStamp(writeGlb({ asset: { version: '2.0', extras: { kalesh_maker: 'made_up' } } }, null))).toBe(null);
    expect(glbMakerStamp(Buffer.from('not a glb at all, no magic'))).toBe(null);
  });

  it('defaults: the library model, the kind recipe, the reports folder, 512 px a metre', () => {
    const r = planRun(['bollard_striped', '--no-intake', '--preview'], { exists: yes });
    expect(r.job.low).toBe(BOLLARD);
    expect(r.job.recipe).toBe(path.join(HERE, 'bake_recipes', 'bollard_striped.py'));
    expect(r.job.out).toBe(path.join(ROOT, 'harness', 'reports', 'blender_bake', 'bollard_striped'));
    expect(r.job.ppm).toBe(512);
    expect(r.job.intake).toBe(false);
    expect(r.job.preview).toBe(true);
  });

  it('the command line exits 0 on --help and non-zero on a wrong flag', () => {
    const help = spawnSync(process.execPath, [TOOL, '--help'], { encoding: 'utf8' });
    expect(help.status).toBe(0);
    expect(help.stdout).toMatch(/usage:/);
    const bad = spawnSync(process.execPath, [TOOL, 'bollard_striped', '--nope'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/unknown --nope/);
  });
});

describe('blender_bake game mesh check', () => {
  it('reads the bollard library model: three LODs with triangles', () => {
    const r = inspectLow(fs.readFileSync(BOLLARD));
    expect(r.ok).toBe(true);
    expect(r.lods.map((l) => l.lod)).toEqual([0, 1, 2]);
    expect(r.lods[0].tris).toBeGreaterThan(100);
  });

  it('refuses a file that is not a glb, a glb with no mesh, an empty mesh and LODs with no LOD0', () => {
    expect(inspectLow(Buffer.from('hello world, not a model')).reasons[0]).toMatch(/not a binary glTF/);
    expect(inspectLow(glb([])).reasons).toContain('no visible mesh to bake onto');
    expect(inspectLow(glb([{ name: 'post_LOD0', count: 0 }])).reasons[0]).toMatch(/post_LOD0 has no triangles/);
    expect(inspectLow(glb([{ name: 'post_LOD1', count: 30 }])).reasons).toContain('LOD meshes but no <name>_LOD0');
    expect(inspectLow(glb([{ name: 'post_LOD0', count: 30, mode: 1 }])).reasons[0]).toMatch(/not triangles/);
    expect(inspectLow(glb([{ name: 'post_LOD0', count: 30 }, { name: 'post-colonly', count: 0 }])).ok).toBe(true);
  });

  it('a bad mesh stops the bake before Blender, with the reason', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bake-test-'));
    try {
      const low = path.join(dir, 'bad.glb');
      fs.writeFileSync(low, glb([{ name: 'post_LOD0', count: 0 }]));
      const r = await bake({ kind: 'post', low, out: path.join(dir, 'out'), blender: '/nowhere/blender' });
      expect(r.ok).toBe(false);
      expect(r.text).toMatch(/^refused: .*bad\.glb is not a game mesh the bake can use:\n {2}post_LOD0 has no triangles/);
      expect(fs.existsSync(path.join(dir, 'out'))).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('blender_bake glb', () => {
  it('writes a glb that reads back the same, padded to 4 bytes', () => {
    const json = { asset: { version: '2.0' }, nodes: [{ name: 'é' }] };
    const out = writeGlb(json, Buffer.from([1, 2, 3]));
    expect(out.length % 4).toBe(0);
    expect(out.readUInt32LE(8)).toBe(out.length);
    const back = readGlb(out);
    expect(back.json).toEqual(json);
    expect([...back.bin.subarray(0, 3)]).toEqual([1, 2, 3]);
  });

  it('carries the collision body and shape over by node name (Blender drops them)', () => {
    const src = readGlb(fs.readFileSync(BOLLARD)).json;
    const dst = { nodes: src.nodes.map((n) => ({ name: n.name, ...(n.mesh != null ? { mesh: n.mesh } : {}) })) };
    expect(carryPhysics(src, dst)).toBe(2);
    expect(dst.nodes.find((n) => n.name === 'bollard_striped_body').extensions.OMI_physics_body.motion.type).toBe('static');
    expect(dst.nodes.find((n) => n.name === 'bollard_striped_shape').extensions.OMI_physics_body.collider.shape).toBe(0);
    expect(dst.extensions.OMI_physics_shape.shapes.length).toBeGreaterThan(0);
    expect(dst.extensionsUsed).toEqual(expect.arrayContaining(['OMI_physics_body', 'OMI_physics_shape']));
  });
});

describe('(P2-1011) printed plates baked into the albedo', () => {
  const ROOTDIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  it("the road lamp's door print: its picture exists, fills the code kind's plate and keeps its aspect", () => {
    const [pr] = PRINTS.lamp_street_pole;
    const f = path.join(ROOTDIR, pr.image);
    expect(fs.existsSync(f)).toBe(true);
    const b = fs.readFileSync(f);
    const w = b.readUInt32BE(16);
    const h = b.readUInt32BE(20);
    const len = (v) => Math.hypot(...v);
    // the plate of game/world/props/kinds/lamp_street_pole.gd: 0.144 by 0.4 m on the feeder box's road face (y -0.17)
    expect(len(pr.u)).toBeCloseTo(0.144, 3);
    expect(len(pr.v)).toBeCloseTo(0.4, 3);
    expect(len(pr.u) / len(pr.v)).toBeCloseTo(w / h, 2);
    expect(pr.origin[1]).toBeCloseTo(-0.17, 3);
    expect(pr.normal).toEqual([0, -1, 0]);
    expect(pr.slot).toBe('metal_galvanised');
  });
});

