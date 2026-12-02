// P2-155, P2-156: the golden street props 1 to 30 through the intake. Pure parts of the build (props_build.mjs, the import
// settings, the printed faces, the CC0 plant thinning, the test street jobs) and the intake's parametric bay rule; the
// models in the library are checked against their spec here, and against their builds in game/tests/test_props.gd.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Document } from '@gltf-transform/core';
import sharp from 'sharp';
import { parseExport, sourceFor, LICENCE, LICENCES } from './props_build.mjs';
import { importSettings } from './library_import.mjs';
import { roadSignSvg, barricadeSvg, FACES } from './prop_faces.mjs';
import { STREET_FACES } from './prop_faces_street.mjs';
import { components, thinLeaves, packGlb } from './polyhaven_plants.mjs';
import { buildJobs } from './props_jobs.mjs';
import { judgeIntake } from './intake_lib.mjs';
import { specCheck } from '../../harness/bin/asset_library_lib.mjs';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const readJ = (f) => JSON.parse(fs.readFileSync(path.join(REPO, f), 'utf8'));
const LIB = readJ('harness/data/asset_library.json');
const SIZES = readJ('harness/data/asset_sizes.json');
const MATS = new Set(Object.keys(readJ('game/data/materials.json').materials));
const IDS = ['cc_bollard_octagonal', 'cc_jaali_screen', 'cc_planter_terracotta', 'veg_planter_sapling', 'cc_median_fence', 'veg_median_shrub', 'cc_lamp_heritage', 'cc_kiosk_sandstone', 'bollard_striped', 'road_bollard', 'plot_barricade', 'barricade_water_red', 'lamp_street_pole', 'wall_railing', 'road_sign',
  // P2-156: kinds 16 to 30
  'sign_post', 'billboard_scaffold', 'traffic_signal', 'electric_pole', 'electric_box', 'kit_cables', 'stall_tarp', 'tea_stall', 'handcart',
  'dustbin_street', 'traffic_cone', 'police_booth', 'bus_stop', 'plot_bench', 'parked_moto'];

describe('props build (pure)', () => {
  it('reads the exporter lines and picks the source by class', () => {
    const rows = parseExport('noise\nEXPORT cc_jaali_screen /tmp/x/cc_jaali_screen.glb [1392,656,80]\nEXPORT_DONE 1\n');
    expect(rows).toEqual([{ id: 'cc_jaali_screen', file: '/tmp/x/cc_jaali_screen.glb', tris: [1392, 656, 80] }]);
    expect(parseExport('EXPORT broken line')).toEqual([]);
    expect(sourceFor({ class: 'parametric' })).toBe('code_parametric');
    expect(sourceFor({ class: 'hard_surface' })).toBe('code_model');
    expect(LICENCE).toBe('own code (project)');
    expect(LICENCES.veg_median_shrub).toMatch(/CC0-1\.0/);
  });
  it('import settings: no automatic LODs and no light baking, the rest of the file kept', () => {
    const fresh = importSettings('');
    expect(fresh).toMatch(/importer="scene"/);
    expect(fresh).toMatch(/meshes\/generate_lods=false/);
    const godot = '[remap]\n\nimporter="scene"\nuid="uid://x"\n\n[params]\n\nmeshes/generate_lods=true\nmeshes/light_baking=1\nmeshes/ensure_tangents=true\n';
    const out = importSettings(godot);
    expect(out).toMatch(/uid="uid:\/\/x"/);
    expect(out).toMatch(/meshes\/generate_lods=false/);
    expect(out).toMatch(/meshes\/light_baking=0/);
    expect(out).toMatch(/meshes\/ensure_tangents=true/);
    expect(importSettings(out)).toBe(out);
  });
  it('the printed faces are pictures of their real sizes (512 px a metre or more)', async () => {
    const sign = await sharp(Buffer.from(roadSignSvg())).metadata();
    expect([sign.width, sign.height]).toEqual([1024, 512]);
    expect(sign.width / 1.8).toBeGreaterThanOrEqual(512);
    const plate = await sharp(Buffer.from(barricadeSvg())).metadata();
    expect(plate.width / 1.88).toBeGreaterThanOrEqual(512);
    // the four scripts of the name board are drawn as shaped glyph paths, not system text
    const svg = roadSignSvg();
    expect(svg).not.toMatch(/<text/);
    expect((svg.match(/<path /g) || []).length).toBeGreaterThan(40);
  });
  it('P2-156: the faces of kinds 16 to 30 are in the faces folder list and sized for their boards (512 px a metre or more)', async () => {
    // [face, the width in metres its picture (or one panel of it) covers, the px across that width]
    const real = { 'sign_post_face.png': [0.6, 512], 'electric_pole_posters.png': [0.24, 256], 'electric_box_face.png': [0.2, 256],
      'dustbin_labels.png': [0.3, 512], 'tea_stall_board.png': [1.0, 1024], 'stall_tarp_goods.png': [0.5, 512], 'police_booth_face.png': [1.48, 1024], 'bus_stop_face.png': [2.2, 2048],
      'billboard_flex.png': [4.1, 2112],
      // (P2-348) the kiosk's stock: a box front of 128 px over about 0.15 m
      'kiosk_stock.png': [0.15, 128],
      // (P2-430 round 2) the road mast's feeder box door, 0.144 m across
      'mast_door.png': [0.144, 256],
      // (P2-774) the TSR stand board on sign_post's sheet, and the subway shed's board, 2.16 m across
      'auto_stand_board_face.png': [0.6, 512], 'subway_entry_face.png': [2.16, 1536] };
    for (const [name, make] of Object.entries(STREET_FACES)) {
      expect(FACES[name], name).toBe(make);
      const svg = make();
      expect(svg, name).not.toMatch(/<text/);
      const m = await sharp(Buffer.from(svg)).metadata();
      const [w, px] = real[name];
      expect(m.width, name).toBeGreaterThanOrEqual(px);
      expect(px / w, name).toBeGreaterThanOrEqual(512);
    }
  });
});

describe('CC0 plants (pure)', () => {
  /** A document of one primitive: `leaves` leaf quads (2 triangles each) and one stem of `stem` triangles. */
  function plant(leaves, stem) {
    const doc = new Document();
    const buf = doc.createBuffer();
    const pos = [];
    const idx = [];
    for (let i = 0; i < leaves; i++) {
      const b = pos.length / 3;
      const x = i * 0.1;
      pos.push(x, 1, 0, x + 0.05, 1, 0, x + 0.05, 1.05, 0, x, 1.05, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const s0 = pos.length / 3;
    for (let k = 0; k <= stem; k++) pos.push(0, k * 0.01, 0, 0.01, k * 0.01, 0);
    for (let k = 0; k < stem / 2; k++) { const b = s0 + k * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx)).setBuffer(buf));
    doc.createMesh('m').addPrimitive(prim);
    return { doc, prim };
  }
  it('finds the connected pieces of a mesh', () => {
    const { prim } = plant(5, 120);
    const c = components(prim.getIndices().getArray(), prim.getAttribute('POSITION').getCount());
    expect(c.length).toBe(6);
    expect(c.map((x) => x.tris.length).sort((a, b) => a - b)).toEqual([2, 2, 2, 2, 2, 120]);
  });
  it('thins the leaves to the budget, keeps the stem whole and grows the kept leaves', () => {
    const { doc, prim } = plant(200, 120);
    const left = thinLeaves(doc, 320);
    expect(left).toBeLessThanOrEqual(320);
    expect(left).toBeGreaterThan(280);
    const c = components(prim.getIndices().getArray(), prim.getAttribute('POSITION').getCount());
    expect(c.some((x) => x.tris.length === 120)).toBe(true);
    // a kept leaf is larger than the 5 cm it was
    const pos = prim.getAttribute('POSITION').getArray();
    const leaf = c.find((x) => x.tris.length === 2);
    const xs = [...leaf.verts].map((v) => pos[v * 3]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.06);
    // under the budget already: nothing changes
    const small = plant(10, 20);
    expect(thinLeaves(small.doc, 1000)).toBe(40);
  });
  it('packs a binary glTF with its JSON and buffer chunks', () => {
    const glb = packGlb({ asset: { version: '2.0' } }, new Uint8Array([1, 2, 3]));
    expect(glb.readUInt32LE(0)).toBe(0x46546c67);
    expect(glb.readUInt32LE(8)).toBe(glb.length);
    const jl = glb.readUInt32LE(12);
    expect(JSON.parse(glb.toString('utf8', 20, 20 + jl).trim()).asset.version).toBe('2.0');
    expect(glb.readUInt32LE(20 + jl + 4)).toBe(0x004e4942);
  });
});

describe('the props test street', () => {
  const layout = readJ('game/data/props_street.json');
  it('places one of each of the 30 kinds, in the plan order, on the walk (and the trim sheet test bay, P2-746)', () => {
    expect(layout.items.map((i) => i.id)).toEqual([...IDS, 'trim_test_bay']);
    const xs = layout.items.map((i) => i.at[0]);
    for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1], layout.items[k].id).toBeGreaterThanOrEqual(5);
    for (const it of layout.items) expect(it.at[1] > layout.walk.z[0] && it.at[1] < layout.walk.z[1]).toBe(true);
  });
  it('the jobs frame every prop: six views, the close view 1 to 3 m from it', () => {
    const jobs = buildJobs(layout);
    expect(jobs.jobs.length).toBe(31);
    for (const j of jobs.jobs) {
      // a lamp or a signal (an item with a `head`) has its head's close view too
      const lamp = typeof layout.items.find((x) => x.id === j.id)?.head === 'number';
      expect(Object.keys(j.views).sort(), j.id).toEqual(lamp ? ['close', 'close_head', 'd15', 'd2', 'd60', 'front', 'q3'] : ['close', 'd15', 'd2', 'd60', 'front', 'q3']);
      const c = j.views.close;
      // (round 2) a close view slid along its item (`closeX`) is 1 to 3 m from its own target's foot
      const slid = typeof layout.items.find((x) => x.id === j.id)?.closeX === 'number';
      const d = slid ? Math.hypot(c.pos[0] - c.target[0], c.pos[2] - c.target[2]) : Math.hypot(c.pos[0] - j.at[0], c.pos[2] - j.at[2]);
      expect(d, j.id).toBeGreaterThanOrEqual(0.9);
      expect(d, j.id).toBeLessThanOrEqual(3.0);
      if (lamp) {
        // round 3: the lamp's close boards frame its foot (looking at the base, under 1 m) and its head (at its height)
        const it = layout.items.find((x) => x.id === j.id);
        expect(c.target[1] - j.at[1], j.id).toBeLessThan(1.0);
        const h = j.views.close_head;
        expect(h.target[1] - j.at[1], j.id).toBeCloseTo(it.head, 1);
        expect(Math.hypot(h.pos[0] - j.at[0], h.pos[1] - h.target[1], h.pos[2] - j.at[2]), j.id).toBeLessThanOrEqual(3.0);
      }
    }
    expect(jobs.dayViews).toContain('close_head');
    expect(`${JSON.stringify(jobs, null, 1)}\n`).toBe(fs.readFileSync(path.join(REPO, 'harness/data/props_street_jobs.json'), 'utf8'));
  });
});

describe('the 30 kinds in the library', () => {
  it('each passed the intake: a candidate model in game/assets/library with its report, inside its spec', () => {
    for (const id of IDS) {
      const k = LIB.kinds.find((x) => x.id === id);
      expect(k?.intake?.state, id).toBe('candidate');
      expect(fs.existsSync(path.join(REPO, 'game', 'assets', 'library', id, `${id}.glb`)), id).toBe(true);
      const asset = readJ(`game/assets/library/${id}/asset.json`);
      expect(asset.kind).toBe(id);
      expect(specCheck({ spec: k.spec, measured: asset.measured }, MATS).problems, id).toEqual([]);
      expect(k.intake.measured.tris.length, id).toBe(3);
    }
  });
  it('a parametric kind comes in as its bay module only: refused without spec.bay, judged as a prop with it', () => {
    const rail = LIB.kinds.find((x) => x.id === 'wall_railing');
    const m = { meshes: [0, 1, 2].map((i) => ({ name: `bay_LOD${i}`, tris: [300, 40, 20][i], det: 1, min: [-1.2, 0, -0.17], max: [1.2, 1.65, 0.17], surfaces: [{ material: 'metal_painted', tris: 10, worldArea: 1, uvArea: 1, hasUv: true, tex: [] }] })), shapes: [{ name: 's', shape: 'BoxShape3D' }], markers: [{ name: 'front', pos: [0, 0.8, -0.3] }] };
    const meta = { licence: 'own code (project)', source: 'code_parametric' };
    expect(judgeIntake(rail, m, { meta, materialIds: MATS, sizes: SIZES }).ok).toBe(true);
    const noBay = { ...rail, spec: { ...rail.spec, bay: undefined } };
    const v = judgeIntake(noBay, m, { meta, materialIds: MATS, sizes: SIZES });
    expect(v.ok).toBe(false);
    expect(v.reasons[0]).toMatch(/only its bay module/);
  });
});
