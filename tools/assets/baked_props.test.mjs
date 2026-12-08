// P2-1004: a Blender-made model is judged on its baked textures (base_colour_lib), its untinted slots bake with the
// library tone the game draws (blender_wear libraryTones), and the look-dev stage names a library kind in a wear state.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';
import { fillAtlas, capGlbImages, readGlb, writeGlb } from './atlas_fill.mjs';
import { bakedArg } from '../../harness/bin/trial.mjs';
import { measureRanges, textureRange, judgeBaseColour, OWN_MAKERS } from './base_colour_lib.mjs';
import { libraryTones } from './blender_wear.mjs';
import { kindOf, bakeOf } from '../look/lookdev_lib.mjs';
import { kindBar, BY_LOCK } from './lookdev_lock_lib.mjs';

const px = (...rgba) => Buffer.from(rgba.flat());
const materials = { kit_paint: { surface: { kind: 4, tone: '#ffffff', use_color: 1 } }, concrete_precast: { surface: { kind: 0, tone: '#73716c' } }, emit_glow: { exempt: 'light' } };

describe('baked props', () => {
  it('judges a Blender-made slot on its baked texture, a code slot on the library tone', () => {
    const tex = 'c8c8c8ff' + '404040ff' + '00000000';
    const measure = { meshes: [{ name: 'x_LOD0', surfaces: [{ material: 'kit_paint', colour: { albedo: [1, 1, 1], vc: [], tex } }] }] };
    const code = measureRanges(measure, { materials });
    expect(code[0].from).toBe('tone');
    expect(code[0].high).toBe(255);
    const own = measureRanges(measure, { materials, own: true });
    expect(own[0].from).toBe('baked');
    expect(own[0].texture).toBe(true);
    expect(own[0].high).toBe(200);
    expect(own[0].low).toBe(64);
    expect(judgeBaseColour('k', own).ok).toBe(true);
    expect(OWN_MAKERS).toEqual(['blender_bake', 'blender_model']);
  });

  it('keeps emitters exempt on a Blender-made model', () => {
    const measure = { meshes: [{ name: 'x_LOD0', surfaces: [{ material: 'emit_glow', colour: { tex: 'ffffffff' } }] }] };
    expect(measureRanges(measure, { materials, own: true })[0].from).toBe('exempt');
  });

  it('judges a wear state only where the mask is opaque (the atlas space off the model is skipped)', () => {
    const rgba = px([250, 250, 250, 255], [100, 100, 100, 255], [0, 0, 0, 255]);
    const mask = px([0, 0, 0, 0], [0, 0, 0, 255], [0, 0, 0, 0]);
    const r = textureRange('wear old', rgba, mask);
    expect(r.samples).toBe(1);
    expect(r.low).toBe(100);
    expect(r.high).toBe(100);
    expect(textureRange('wear old', rgba, null).samples).toBe(3);
    expect(textureRange('none', px([1, 1, 1, 0]), null)).toBe(null);
  });

  it('bakes an untinted slot with its library tone, leaves a tinted one to the vertex colour', () => {
    const t = libraryTones(materials, ['kit_paint', 'concrete_precast', 'unknown']);
    expect(Object.keys(t)).toEqual(['concrete_precast']);
    expect(t.concrete_precast).toEqual([0.451, 0.4431, 0.4235]);
  });

  it('names a library kind in a wear state on the look-dev stage', () => {
    expect(kindOf('bollard_striped__wear_old')).toBe('bollard_striped');
    expect(bakeOf('bollard_striped__wear_old')).toBe(null);
    expect(kindOf('handcart__bake_used')).toBe('handcart');
    expect(kindOf('handcart')).toBe('handcart');
  });

  it('lists in the street only approved kinds with a baked model (the look-dev lock gates the street)', () => {
    const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'props_baked.json'), 'utf8'));
    const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8'));
    expect(Array.isArray(list.street)).toBe(true);
    for (const id of list.street) {
      const k = lib.kinds.find((x) => x.id === id);
      expect(k?.state, `${id} must be approved before the street draws its bake`).toBe('approved');
      expect(fs.existsSync(path.join(ROOT, 'game', 'assets', 'library', id, `${id}_baked.glb`)), `${id} has no baked model`).toBe(true);
    }
    // P2-1012: the two Blender-made kinds the look-dev lock approved (no judge pass under the plan) are listed
    for (const id of ['handcart', 'lamp_street_pole']) {
      expect(list.street).toContain(id);
      expect(lib.kinds.find((x) => x.id === id)?.approvedBy).toBe(BY_LOCK);
    }
  });

  it('keeps the golden street rule: a kind that stands only on hero streets is listed only with the owner\'s yes (P2-1012)', () => {
    const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'game', 'data', 'props_baked.json'), 'utf8'));
    const yes = list.ownerYes || {};
    for (const id of list.street) {
      if (kindBar(id) !== 'hero') continue;
      expect(String(yes[id] || ''), `${id} stands on hero streets: list it only with the owner's yes on the CP side by side (ownerYes: his words and date)`).toMatch(/\d{4}-\d{2}-\d{2}/);
    }
    for (const id of Object.keys(list.heroHeld || {})) {
      // (P2-1041) a common kind that also stands on the golden street (the wire mass's pole and cable bay) is held too,
      // its reason naming the golden street
      expect(kindBar(id) === 'hero' || /golden street/.test(String(list.heroHeld[id])), `${id} in heroHeld is neither a hero street kind nor held for the golden street`).toBe(true);
      expect(list.street, `${id} is held for the owner's yes, so it is not in the street list`).not.toContain(id);
    }
    // the heritage lamp of the golden corridor waits (its reader list blocks at 3 m)
    expect(list.street).not.toContain('cc_lamp_heritage');
    expect(list.heroHeld.cc_lamp_heritage).toMatch(/owner's yes/);
    // (P2-1041) the wire mass's pole and cable bay stand on the golden street: their Blender models wait for his yes
    for (const id of ['electric_pole', 'kit_cables']) expect(list.street).not.toContain(id);
  });

  it('passes the trial\'s request for baked props to the game', () => {
    expect(bakedArg({ 'props-baked': 'handcart,bollard_striped' }, {})).toBe('&props-baked=handcart,bollard_striped');
    expect(bakedArg({}, { bakedProps: ['handcart'] })).toBe('&props-baked=handcart');
    expect(bakedArg({}, {})).toBe('');
    expect(bakedArg({ 'props-baked': 'x&y=1' }, {})).toBe('');
  });

  it('fills the empty atlas from the islands so no black reaches the far mips', () => {
    // 4 x 1: an island of red at x 0, empty black elsewhere
    const data = Uint8Array.from([200, 10, 10, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const out = fillAtlas(data, 4, 1, 4, Uint8Array.from([1, 0, 0, 0]));
    for (let x = 0; x < 4; x++) expect([out[x * 4], out[x * 4 + 1], out[x * 4 + 2]]).toEqual([200, 10, 10]);
    expect(out[7]).toBe(0);
    // two islands: each empty pixel takes a mix of island colours, never black
    const two = fillAtlas(Uint8Array.from([100, 100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 200, 200, 200]), 6, 1, 3, Uint8Array.from([1, 0, 0, 0, 0, 1]));
    for (let x = 0; x < 6; x++) expect(two[x * 3]).toBeGreaterThanOrEqual(100);
  });

  it('caps a glb\'s embedded images and keeps the rest of the file', async () => {
    const img = await sharp({ create: { width: 64, height: 32, channels: 4, background: { r: 200, g: 50, b: 40, alpha: 1 } } }).png().toBuffer();
    const mesh = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
    const bin = Buffer.concat([mesh, img, Buffer.alloc((4 - (img.length % 4)) % 4)]);
    const json = {
      asset: { version: '2.0', extras: { kalesh_maker: 'blender_bake' } }, buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: mesh.length }, { buffer: 0, byteOffset: mesh.length, byteLength: img.length }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
      images: [{ name: 'k_albedo', bufferView: 1, mimeType: 'image/png' }], textures: [{ source: 0 }],
      materials: [{ name: 'kit_paint', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    };
    const r = await capGlbImages(writeGlb(json, bin), 16);
    expect(r.images).toEqual([{ name: 'k_albedo', from: [64, 32], to: [16, 8] }]);
    const back = readGlb(r.buf);
    expect(back.json.asset.extras.kalesh_maker).toBe('blender_bake');
    expect(Buffer.from(back.bin.subarray(0, mesh.length)).equals(mesh)).toBe(true);
    const v = back.json.bufferViews[1];
    const meta = await sharp(back.bin.subarray(v.byteOffset, v.byteOffset + v.byteLength)).metadata();
    expect([meta.width, meta.height]).toEqual([16, 8]);
  });
});
