// Big props on the Blender path (P2-1055, decisions.md 2026-12-08 "Big props on the Blender path"): slots that keep a
// library tiling material (a surface set by its tile UV) beside the unique atlas, and the intake's texel per surface
// class. Pure parts first (the --tiling parse, the slot and set check, the glb stamp, the class judgement), then one
// real bake of the two-class test prop (intake_fixtures.mjs twoClassGlb: a 3 by 1.5 m slab that keeps the paving set,
// a post on the atlas) in headless Blender, about 7 s, skipped when Blender is not installed. Nothing here writes the
// harness state, the reports or game/: the bake goes to a temp folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { planRun, readGlb, writeGlb, bake, blenderPath, parseTiling, tilingJob, stampTiling, TILE_DENSITY } from './blender_bake.mjs';
import { judgeIntake, summarize, tilingOfGlb, texelClasses, classLines, TILE_TOL } from './intake_lib.mjs';
import { surfaceSets } from './intake.mjs';
import { twoClassGlb, TWO_CLASS_RECIPE } from './intake_fixtures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const BOLLARD = path.join(ROOT, 'game', 'assets', 'library', 'bollard_striped', 'bollard_striped.glb');
const yes = () => true;
const SETS = { footpath_slab_concrete: { tile_m: 2, px_per_m: [512, 512], mean_albedo: '#777570' }, coarse: { tile_m: 4, px_per_m: [256, 256], mean_albedo: '#808080' } };

describe('tiling slots: arguments and the slot check', () => {
  it('--tiling parses slot=set pairs over the kind row, and refuses a malformed pair', () => {
    expect(parseTiling(null, 'k', {})).toEqual({});
    expect(parseTiling('a=footpath_slab_concrete, b=coarse', 'k', {})).toEqual({ a: 'footpath_slab_concrete', b: 'coarse' });
    // the command line adds to (and overrides) the kind's TILING row
    expect(parseTiling('b=coarse', 'k', { k: { a: 'x', b: 'y' } })).toEqual({ a: 'x', b: 'coarse' });
    expect(() => parseTiling('a', 'k', {})).toThrow(/--tiling needs slot=surface_set pairs, got "a"/);
    expect(() => parseTiling('a=Bad-Set', 'k', {})).toThrow(/slot=surface_set/);
  });

  it('planRun carries the tiling map into the job; a bare or bad --tiling exits 2', () => {
    const r = planRun(['bollard_striped', '--low', BOLLARD, '--tiling', 'concrete_precast=footpath_slab_concrete'], { exists: yes });
    expect(r.exit).toBeUndefined();
    expect(r.job.tiling).toEqual({ concrete_precast: 'footpath_slab_concrete' });
    expect(planRun(['bollard_striped', '--tiling'], { exists: yes }).exit).toBe(2);
    const bad = planRun(['bollard_striped', '--tiling', 'nope'], { exists: yes });
    expect(bad.exit).toBe(2);
    expect(bad.text).toMatch(/--tiling needs slot=surface_set pairs/);
    expect(planRun(['bollard_striped', '--low', BOLLARD], { exists: yes }).job.tiling).toEqual({});
  });

  it('tilingJob checks each slot against the game mesh and each set against the library', () => {
    const rows = tilingJob({ slab: 'footpath_slab_concrete' }, ['slab', 'post'], SETS);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slot: 'slab', set: 'footpath_slab_concrete', tile_m: 2, px_per_m: 512 });
    // the set's mean albedo in linear light (#77 = 119 -> 0.184)
    expect(rows[0].mean_lin[0]).toBeCloseTo(0.1845, 3);
    expect(tilingJob({}, ['slab'], SETS)).toEqual([]);
    expect(() => tilingJob({ roof: 'footpath_slab_concrete' }, ['slab', 'post'], SETS)).toThrow(/the game mesh has no slot roof \(it has slab, post\)/);
    expect(() => tilingJob({ slab: 'marble' }, ['slab', 'post'], SETS)).toThrow(/no surface set marble in the library/);
    expect(() => tilingJob({ slab: 'footpath_slab_concrete' }, ['slab'], SETS)).toThrow(/every slot is tiling: nothing is left for the unique atlas/);
  });

  it('the real library sets are read with their texel and tile', () => {
    const sets = surfaceSets();
    expect(sets.footpath_slab_concrete.tile_m).toBe(2);
    expect(Math.min(...sets.footpath_slab_concrete.px_per_m)).toBe(512);
    expect(surfaceSets(path.join(os.tmpdir(), 'no-such-surfaces-dir'))).toEqual({});
  });

  it('stampTiling names the slot in the extras, sets the base colour to the set mean and drops the albedo texture', () => {
    const json = { materials: [
      { name: 'slab', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, roughnessFactor: 0.8 }, normalTexture: { index: 1 } },
      { name: 'post', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } },
    ] };
    const rows = tilingJob({ slab: 'footpath_slab_concrete' }, ['slab', 'post'], SETS);
    expect(stampTiling(json, rows)).toEqual(['slab']);
    const [slab, post] = json.materials;
    expect(slab.extras.kalesh_tiling).toEqual({ set: 'footpath_slab_concrete', tile_m: 2, px_per_m: 512, uv: 1 });
    expect(slab.pbrMetallicRoughness.baseColorTexture).toBeUndefined();
    expect(slab.pbrMetallicRoughness.baseColorFactor).toEqual([...rows[0].mean_lin, 1]);
    expect(slab.pbrMetallicRoughness.roughnessFactor).toBe(0.8);
    expect(slab.normalTexture).toEqual({ index: 1 });
    expect(post.pbrMetallicRoughness.baseColorTexture).toEqual({ index: 0 });
    expect(post.extras).toBeUndefined();
    // the intake reads it back from the file
    expect(tilingOfGlb(writeGlb(json, null))).toEqual({ slab: { set: 'footpath_slab_concrete', tile_m: 2 } });
    expect(tilingOfGlb(Buffer.from('not a glb'))).toEqual({});
    expect(tilingOfGlb(fs.readFileSync(BOLLARD))).toEqual({});
  });
});

/** A measurement like intake.gd prints for a two-class prop: a unique post (atlas `tex`, uvArea over 0.5 m2) and a
 * tiling slab (10 m2, its tile UV area uv2). */
function twoClass({ tex = 1024, uvArea = 0.13, uv2 = 2.5, set = 'footpath_slab_concrete', slabTex = [] } = {}) {
  const surf = (material, worldArea, uv, u2, t) => ({ material, tris: 12, worldArea, uvArea: uv, uv2Area: u2, hasUv: true, tex: t, colour: null });
  return {
    meshes: [
      { name: 'slab_LOD0', tris: 12, det: 1, min: [-1.5, 0, -0.75], max: [1.5, 0.12, 0.75], surfaces: [surf('paving_footpath', 10, 0.1, uv2, slabTex)] },
      { name: 'post_LOD0', tris: 12, det: 1, min: [1.15, 0.12, -0.05], max: [1.25, 1.32, 0.05], surfaces: [surf('metal_painted', 0.5, uvArea, 6, [tex, tex])] },
    ],
    shapes: [], markers: [],
    tiling: { paving_footpath: { set, tile_m: 2 } },
  };
}
const KIND = { id: 'two_class_test', class: 'small_prop', spec: { texelDensity: 512 } };
const judgeTwo = (m) => judgeIntake(KIND, m, { meta: { source: 'blender_bake', licence: 'own work (project)' }, surfaceSets: SETS });
const row = (v, check) => v.checks.find((c) => c.check === check);

describe('intake: texel per surface class', () => {
  it('summarize splits the unique atlas from the tiling slot (its area and the tile repeats a metre)', () => {
    const s = summarize(twoClass());
    // unique: sqrt(0.13 * 1024^2 / 0.5) = 522 px/m over the post alone (the slab's 10 m2 is not in it)
    expect(s.texelDensity).toBe(522);
    expect(s.classes.unique).toEqual({ texel: 522, area: 0.5 });
    expect(s.classes.tiling).toEqual([{ slot: 'paving_footpath', set: 'footpath_slab_concrete', tileM: 2, area: 10, repeatsPerM: 0.5 }]);
  });

  it('passes a unique part at spec and a tiling part at its library texel, and prints each class', () => {
    const v = judgeTwo(twoClass());
    expect(row(v, 'texel').ok).toBe(true);
    expect(row(v, 'texel_tiling')).toMatchObject({ ok: true, value: [{ slot: 'paving_footpath', set: 'footpath_slab_concrete', texel: 512, library: 512 }] });
    expect(classLines(v.summary, v.summary.texelClasses)).toEqual([
      'class unique  522 px/m over 0.5 m2 (the atlas, against the kind\'s spec)',
      'class tiling  paving_footpath: footpath_slab_concrete, 512 px/m against the set\'s 512 over 10 m2',
    ]);
  });

  it('refuses a unique part under spec while its tiling part passes at the library texel', () => {
    const v = judgeTwo(twoClass({ tex: 256 }));
    expect(row(v, 'texel').ok).toBe(false);
    expect(v.reasons.join('\n')).toMatch(/texel: texel density 131 px\/m over level 0 \(unique class\), the spec wants 512 \(at least 461\)/);
    expect(row(v, 'texel_tiling').ok).toBe(true);
    expect(v.ok).toBe(false);
  });

  it('a big face is no longer averaged into the atlas: the same slab as a unique surface sinks the whole prop', () => {
    // the old single LOD0 average (P2-846): the slab baked into the atlas beside the post
    const m = twoClass();
    delete m.tiling;
    m.meshes[0].surfaces[0].tex = [1024, 1024];
    const s = summarize(m);
    expect(s.texelDensity).toBeLessThan(200);
    expect(s.classes.tiling).toEqual([]);
    expect(judgeTwo(m).checks.map((c) => c.check)).not.toContain('texel_tiling');
  });

  it('refuses a tiling part stretched or shrunk past the tolerance, with no tile UV, or on a set not in the library', () => {
    // 1.25 m2 of tile UV over 10 m2: 0.354 repeats a metre, 2.83 m a repeat for a 2 m set: 362 px/m
    const under = judgeTwo(twoClass({ uv2: 1.25 }));
    expect(row(under, 'texel_tiling').ok).toBe(false);
    expect(under.reasons.join('\n')).toMatch(/texel_tiling: paving_footpath: footpath_slab_concrete drawn at 362 px\/m, under its own 512 px\/m \(the tile UV stretches it: 2\.828 m a repeat, the set is 2 m\)/);
    const over = judgeTwo(twoClass({ uv2: 10 }));
    expect(over.reasons.join('\n')).toMatch(/drawn at 1024 px\/m, over its own 512 px\/m \(the tile repeats small: 1 m a repeat/);
    // inside the tolerance either way
    const edge = 2.5 * (1 + TILE_TOL * 0.9) ** 2;
    expect(row(judgeTwo(twoClass({ uv2: edge })), 'texel_tiling').ok).toBe(true);
    expect(judgeTwo(twoClass({ uv2: 0 })).reasons.join('\n')).toMatch(/paving_footpath: no tile UV \(UV2\) on the slot/);
    expect(judgeTwo(twoClass({ set: 'marble' })).reasons.join('\n')).toMatch(/the surface set "marble" is not in the library/);
  });

  it('refuses a set whose own texel is under the kind spec, even at its right scale', () => {
    // the coarse set: 256 px/m over a 4 m tile; 0.25 repeats a metre is its own scale
    const v = judgeTwo(twoClass({ set: 'coarse', uv2: 0.625 }));
    const t = row(v, 'texel_tiling');
    expect(t.value[0]).toEqual({ slot: 'paving_footpath', set: 'coarse', texel: 256, library: 256 });
    expect(t.why).toEqual(['paving_footpath: the set coarse holds 256 px/m, the spec wants 512']);
  });

  it('texelClasses on a summary with no classes (a parametric refusal) and classLines on nothing', () => {
    expect(texelClasses({ texelDensity: 'procedural' }, {}, SETS)).toEqual({ unique: [], tiling: [] });
    expect(classLines(null)).toEqual([]);
  });
});

const HAS_BLENDER = fs.existsSync(blenderPath());

describe.skipIf(!HAS_BLENDER)('a two-class prop baked in Blender', () => {
  it('bakes the slab as a tiling slot beside the post on the unique atlas', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'big-props-'));
    try {
      const low = path.join(dir, 'two_class.glb');
      const recipe = path.join(dir, 'two_class.py');
      fs.writeFileSync(low, twoClassGlb());
      fs.writeFileSync(recipe, TWO_CLASS_RECIPE);
      const plan = planRun(['two_class_test', '--low', low, '--recipe', recipe, '--out', path.join(dir, 'out'), '--bevel', 'off', '--samples', '4', '--no-intake', '--tiling', 'paving_footpath=footpath_slab_concrete']);
      expect(plan.exit).toBeUndefined();
      const r = await bake(plan.job);
      expect(r.text).not.toMatch(/refused|failed/);
      expect(r.ok).toBe(true);
      const c = r.result.classes;
      // the unique atlas carries the post at the spec or better; the slab's 10 m2 no longer pulls it down
      expect(c.unique.area).toBeCloseTo(0.5, 3);
      expect(c.unique.texel).toBeGreaterThanOrEqual(512);
      expect(c.tiling).toHaveLength(1);
      expect(c.tiling[0]).toMatchObject({ slot: 'paving_footpath', set: 'footpath_slab_concrete', tile_m: 2, px_per_m: 512 });
      expect(c.tiling[0].area).toBeCloseTo(10.08, 2);
      // its occlusion and normal on the atlas at about TILE_DENSITY of the ppm (the packer's scale may lift it)
      expect(c.tiling[0].texel).toBeGreaterThanOrEqual(512 * TILE_DENSITY * 0.9);
      expect(c.tiling[0].texel).toBeLessThan(c.unique.texel / 3);
      expect(r.text).toMatch(/class tiling {2}paving_footpath: footpath_slab_concrete by its tile UV/);
      // the glb: the slab's material names its set, keeps the baked normal and occlusion, has no albedo texture;
      // the slab's tile UV (TEXCOORD_1) spans its 3 m at 2 m a repeat
      const { json, bin } = readGlb(fs.readFileSync(r.result.glb.startsWith('/') ? r.result.glb : path.join(ROOT, r.result.glb)));
      const slabMat = json.materials.find((m) => m.name === 'paving_footpath');
      expect(slabMat.extras.kalesh_tiling).toMatchObject({ set: 'footpath_slab_concrete', tile_m: 2 });
      expect(slabMat.pbrMetallicRoughness.baseColorTexture).toBeUndefined();
      expect(slabMat.normalTexture).toBeDefined();
      expect(slabMat.occlusionTexture).toBeDefined();
      const postMat = json.materials.find((m) => m.name === 'metal_painted');
      expect(postMat.pbrMetallicRoughness.baseColorTexture).toBeDefined();
      const slab = json.meshes.flatMap((m) => m.primitives).find((p) => json.materials[p.material].name === 'paving_footpath');
      const acc = json.accessors[slab.attributes.TEXCOORD_1];
      const view = json.bufferViews[acc.bufferView];
      const off = bin.byteOffset + (view.byteOffset || 0) + (acc.byteOffset || 0);
      const f = new Float32Array(bin.buffer.slice(off, off + acc.count * 8));
      const us = f.filter((_, i) => i % 2 === 0);
      expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(1.5, 3);
      expect(tilingOfGlb(fs.readFileSync(path.isAbsolute(r.result.glb) ? r.result.glb : path.join(ROOT, r.result.glb)))).toEqual({ paving_footpath: { set: 'footpath_slab_concrete', tile_m: 2 } });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 180000);
});
