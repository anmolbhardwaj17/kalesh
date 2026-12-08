// The road signs and the crossing signal built in Blender (P2-852): the kind list and scripts, the faces printed into
// the albedo from the code kinds' faces (blender_bake.mjs PRINTS: the whole face, its aspect kept), road_sign's
// collision boxed (its code hull is an unattached mesh), COLOR_0 kept only on the glow slot, the signal's lenses where
// the live head shader reads them, the tripwire on the Blender scripts (no procedural noise), and one Blender build of
// each low when Blender is on the machine (about 1 s each). The bakes are proved by their command:
// node tools/assets/signs_model.mjs <kind> --wear all --preview --lookdev old --light-cal
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { SIGN_KINDS, SIGN_SCRIPT, SIGNAL_SCRIPT, scriptOf, ROAD_SIGN_BOX, boxCollision, buildSignLow } from './signs_model.mjs';
import { readGlb, blenderPath, PRINTS, ISLAND_MAX_M, glowColoursOnly } from './blender_bake.mjs';
import { noiseHits, WEAR_CURV_M, WEAR_KINDS, WEAR_CALIBRATION, kindStates } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const codeGlb = (kind) => path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`);
const pngSize = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

describe('signs_model (P2-852)', () => {
  it('builds road_sign, sign_post and traffic_signal, each with its recipe, wear table and curvature reach', () => {
    expect(SIGN_KINDS).toEqual(['road_sign', 'sign_post', 'traffic_signal']);
    expect(path.basename(SIGN_SCRIPT)).toBe('signs_blender.py');
    expect(path.basename(SIGNAL_SCRIPT)).toBe('signal_blender.py');
    expect(scriptOf('traffic_signal')).toBe(SIGNAL_SCRIPT);
    expect(scriptOf('road_sign')).toBe(SIGN_SCRIPT);
    for (const k of SIGN_KINDS) {
      expect(fs.existsSync(path.join(HERE, 'bake_recipes', `${k}.py`)), k).toBe(true);
      expect(WEAR_CURV_M[k], k).toBeGreaterThan(0);
      expect(WEAR_KINDS[k]?.metal_galvanised, k).toBeTruthy();
      // no photo shows the signs' feet (owner Street View 01 and 02: behind cars and the railing): the default
      // states, never guessed numbers (a calibration row needs its measured photo sample, P2-1000); the signal's foot is
      // measured on the Barakhamba Road median pole (P2-1050, signal_median_add00)
      if (k === 'traffic_signal') expect(WEAR_CALIBRATION[k].photo).toBe('signal_median_add00');
      else expect(WEAR_CALIBRATION[k], k).toBeUndefined();
      // a printed face carries its own sun fade: the ladder adds none (it pushed the white lettering over 240 sRGB)
      if (k !== 'traffic_signal') for (const st of ['new', 'used', 'old']) expect(kindStates(k)[st].fade, `${k} ${st}`).toBe(0);
      // posts and poles 3 to 4.2 m tall are cut into rows (bake_blender.py split_long)
      expect(ISLAND_MAX_M[k], k).toBeLessThanOrEqual(1.0);
    }
  });

  it('prints each sign\'s whole face from its code kind\'s image, on the face plane, its aspect kept', () => {
    for (const [kind, w, h] of [['road_sign', 1.8, 0.9], ['sign_post', 0.6, 0.9]]) {
      const prs = PRINTS[kind];
      expect(prs, kind).toHaveLength(1);
      const p = prs[0];
      expect(p.slot).toBe('print_sign');
      expect(p.image).toBe(`game/assets/library/${kind}/${kind}_print_sign_albedo.png`);
      const [iw, ih] = pngSize(path.join(ROOT, p.image));
      const len = (v) => Math.hypot(...v);
      expect(len(p.u)).toBeCloseTo(w, 5);
      expect(len(p.v)).toBeCloseTo(h, 5);
      expect(len(p.u) / len(p.v)).toBeCloseTo(iw / ih, 1);
      // read from +y (the code kind's -Z): across to the reader's right is Blender -x, down is -z, the top at 2.9 m
      expect(p.normal).toEqual([0, 1, 0]);
      expect(p.u[0]).toBeLessThan(0);
      expect(p.v[2]).toBeLessThan(0);
      expect(p.origin[2]).toBeCloseTo(2.9, 5);
    }
  });

  it('boxes road_sign\'s convex hull and leaves a capsule or box alone', () => {
    const code = readGlb(fs.readFileSync(codeGlb('road_sign'))).json;
    expect(code.extensions.OMI_physics_shape.shapes[0].type).toBe('convex');
    const low = { extensions: JSON.parse(JSON.stringify(code.extensions)), nodes: [{ name: 'road_sign_shape' }] };
    expect(boxCollision(low, 'road_sign')).toBe(true);
    expect(low.extensions.OMI_physics_shape.shapes[0]).toEqual({ type: 'box', box: { size: ROAD_SIGN_BOX.size } });
    expect(low.nodes[0].translation).toEqual(ROAD_SIGN_BOX.centre);
    const post = readGlb(fs.readFileSync(codeGlb('sign_post'))).json;
    expect(boxCollision(post, 'sign_post')).toBe(false);
  });

  it('keeps COLOR_0 only on the emit_ primitives of a bake (glTF multiplies a base colour by it)', () => {
    const json = {
      materials: [{ name: 'metal_painted' }, { name: 'emit_glow' }],
      meshes: [{ primitives: [{ material: 0, attributes: { POSITION: 0, COLOR_0: 1 } }, { material: 1, attributes: { POSITION: 2, COLOR_0: 3 } }] }],
    };
    expect(glowColoursOnly(json)).toBe(1);
    expect(json.meshes[0].primitives[0].attributes.COLOR_0).toBeUndefined();
    expect(json.meshes[0].primitives[1].attributes.COLOR_0).toBe(3);
  });

  it('puts the signal\'s lenses and countdown where the live head shader reads them (prop_glow.gdshader)', () => {
    const glow = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'prop_glow.gdshader'), 'utf8');
    const py = fs.readFileSync(SIGNAL_SCRIPT, 'utf8');
    const uni = (n) => Number(new RegExp(`uniform float ${n} = ([\\d.]+);`).exec(glow)[1]);
    expect(Number(/^HEAD_C = \([\d.-]+, [\d.-]+, ([\d.]+)\)/m.exec(py)[1])).toBeCloseTo(uni('lens_y'), 5);
    expect(Number(/^TIMER_C = \([\d.-]+, [\d.-]+, ([\d.]+)\)/m.exec(py)[1])).toBeCloseTo(uni('timer_y'), 5);
    const asp = /^ASPECTS = \[\(([\d.]+), "#[0-9a-f]+"\), \(0\.0, "#[0-9a-f]+"\), \((-[\d.]+), "#[0-9a-f]+"\)\]/m.exec(py);
    expect(Number(asp[1])).toBeCloseTo(uni('lens_step'), 5);
    expect(Number(asp[2])).toBeCloseTo(-uni('lens_step'), 5);
    // the black of the head and bands bakes over the base colour floor (P2-837: #383735 or lighter)
    expect(parseInt(/^BLACK = "#([0-9a-f]{2})/m.exec(py)[1], 16)).toBeGreaterThanOrEqual(0x38);
  });

  it('paints the signal pole orange-yellow with black bands and stands the head off it on visible brackets (P2-1050)', () => {
    const py = fs.readFileSync(SIGNAL_SCRIPT, 'utf8');
    const hex = (n) => /^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(new RegExp(`^${n} = "#([0-9a-f]{6})"`, 'm').exec(py)[1]).slice(1).map((h) => parseInt(h, 16));
    // the photo pole's hue (Pinakpani 2022-08-30: #c1732b, hue 29), a saturated enamel inside the base colour range
    const [r, g, b] = hex('ORANGE');
    const hue = (60 * (g - b)) / (r - b);
    expect(hue).toBeGreaterThan(25);
    expect(hue).toBeLessThan(40);
    expect(Math.max(r, g, b)).toBeLessThanOrEqual(240);
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(30);
    // black and orange bands up the foot to about 2 m, alternating
    const bands = [...py.match(/^BANDS = \[([\s\S]*?)\]\n/m)[1].matchAll(/\(([\d.]+), ([\d.]+), (BLACK|ORANGE)\)/g)];
    expect(bands.length).toBeGreaterThanOrEqual(6);
    bands.forEach((m, i) => expect(m[3]).toBe(i % 2 ? 'ORANGE' : 'BLACK'));
    expect(Number(bands.at(-1)[2])).toBeGreaterThanOrEqual(1.9);
    // the board's back stands 8 cm or more off the pole's face, so the brackets and the cable read from the side
    const num = (re) => Number(re.exec(py)[1]);
    const gap = num(/^BOARD = \([\d.]+, [\d.]+, ([\d.]+), [\d.]+\)/m) - (num(/^POLE_Y = (-?[\d.]+)/m) + num(/^POLE_R = ([\d.]+)/m));
    expect(gap).toBeGreaterThanOrEqual(0.08);
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['signs_blender.py', 'signal_blender.py', ...SIGN_KINDS.map((k) => path.join('bake_recipes', `${k}.py`))]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath()))('builds each low in Blender inside the library budget, its collision carried', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-signs-'));
    try {
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds;
      for (const kind of SIGN_KINDS) {
        fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
        fs.copyFileSync(codeGlb(kind), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
        const r = buildSignLow(kind, { root });
        const spec = lib.find((k) => k.id === kind).spec;
        expect(r.tris, kind).toHaveLength(3);
        r.tris.forEach((n, i) => expect(n, `${kind} LOD${i}`).toBeLessThanOrEqual(spec.tris[i]));
        expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
        expect(r.tris[1]).toBeGreaterThan(r.tris[2]);
        expect(r.copied, kind).toBe(2);
        const g = readGlb(fs.readFileSync(r.glb)).json;
        const shape = g.extensions.OMI_physics_shape.shapes[0];
        expect(shape.type, kind).toBe(spec.collision === 'convex' ? 'box' : spec.collision);
        expect(g.asset.extras.kalesh_maker).toBe('blender_model');
        expect(g.materials.map((m) => m.name).sort(), kind).toEqual([...spec.materialSlots].sort());
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
