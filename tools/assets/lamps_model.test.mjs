// The street lamps built in Blender (P2-842): the low's finish (collision carried from the code model by node name,
// the maker stamped blender_model, refused without its nodes), the kind list, and the tripwires on the two Blender
// scripts (no procedural noise: the relief is modelled, the wear comes from the baked maps). One Blender build of the
// low runs when Blender is on the machine (about 3 s); the bake itself is proved by its command:
// node tools/assets/lamps_model.mjs lamp_street_pole --wear all --preview --lookdev old --light-cal
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { finishLow, LAMP_KINDS, buildLow } from './lamps_model.mjs';
import { readGlb, bakeSource, blenderPath } from './blender_bake.mjs';
import { noiseHits } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const KIND = 'lamp_street_pole';
const codeJson = () => readGlb(fs.readFileSync(path.join(ROOT, 'game', 'assets', 'library', KIND, `${KIND}.glb`))).json;
const lowJson = (drop = null) => ({
  asset: { version: '2.0', generator: 'Khronos glTF Blender I/O v5.0.21' },
  nodes: [`${KIND}_LOD0`, `${KIND}_LOD1`, `${KIND}_LOD2`, `${KIND}_body`, `${KIND}_shape`, 'front', KIND].filter((n) => n !== drop).map((name) => ({ name })),
});

describe('lamps_model (P2-842)', () => {
  it('builds lamp_street_pole first: the common road lamp', () => {
    expect(LAMP_KINDS[0]).toBe(KIND);
  });

  it('carries the code model\'s capsule onto the Blender low and stamps it blender_model', () => {
    const low = lowJson();
    const { copied } = finishLow(codeJson(), low, KIND);
    expect(copied).toBe(2);
    expect(low.asset.extras.kalesh_maker).toBe('blender_model');
    const body = low.nodes.find((n) => n.name === `${KIND}_body`);
    expect(body.extensions.OMI_physics_body.motion.type).toBe('static');
    expect(low.extensions.OMI_physics_shape.shapes[0].type).toBe('capsule');
    expect(bakeSource({ lowJson: low }).source).toBe('blender_model');
  });

  it('refuses a low without its LOD0, collision nodes or front marker', () => {
    for (const drop of [`${KIND}_LOD0`, `${KIND}_body`, `${KIND}_shape`, 'front']) {
      expect(() => finishLow(codeJson(), lowJson(drop), KIND)).toThrow(new RegExp(`has no node ${drop}`));
    }
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['lamps_blender.py', ...LAMP_KINDS.map((k) => path.join('bake_recipes', `${k}.py`))]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath())).each([
    [KIND, [600, 200, 40]],
    ['cc_lamp_heritage', [2000, 800, 200]],
  ])('builds the low of %s in Blender inside its budget %j', (kind, budget) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-lamps-'));
    try {
      fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
      const r = buildLow(kind, { root });
      expect(r.tris.length).toBe(3);
      budget.forEach((max, i) => expect(r.tris[i]).toBeLessThanOrEqual(max));
      // the budgets the asset library sets for the kind
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds.find((k) => k.id === kind);
      expect(lib.spec.tris).toEqual(budget);
      expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
      expect(r.copied).toBe(2);
      const front = readGlb(fs.readFileSync(r.glb)).json.nodes.find((n) => n.name === 'front');
      // the model's front is -Z (north) in the game's axes, the lamp's road face (the feeder box) is +Z
      expect(front.translation[2]).toBeLessThan(0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
