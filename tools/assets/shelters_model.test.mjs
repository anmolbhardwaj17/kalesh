// The DTC bus shelter built in Blender (P2-846): the kind list and script, the recipe and wear tables, the faces printed
// into the albedo from the code kind's atlas (each plate's aspect equal to its atlas cell's, on the plane the reader
// faces, the reader's right along u), the tripwire on the Blender scripts (no procedural noise), and one Blender build of
// the low when Blender is on the machine (about 1 s). The bake is proved by its command:
// node tools/assets/shelters_model.mjs bus_stop --wear all --preview --lookdev used --light-cal --photo <photo>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { SHELTER_KINDS, SHELTER_SCRIPT, buildShelterLow } from './shelters_model.mjs';
import { readGlb, blenderPath, PRINTS, ISLAND_MAX_M, TILING } from './blender_bake.mjs';
import { noiseHits, WEAR_CURV_M, WEAR_KINDS, WEAR_CALIBRATION, WEAR_FOOT, kindStates } from './blender_wear.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const codeGlb = (kind) => path.join(ROOT, 'game', 'assets', 'library', kind, `${kind}.glb`);
const pngSize = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const len = (v) => Math.hypot(...v);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe('shelters_model (P2-846)', () => {
  it('builds bus_stop with its recipe, wear table, curvature reach and island limit', () => {
    expect(SHELTER_KINDS).toEqual(['bus_stop']);
    expect(path.basename(SHELTER_SCRIPT)).toBe('shelters_blender.py');
    expect(fs.existsSync(path.join(HERE, 'bake_recipes', 'bus_stop.py'))).toBe(true);
    expect(WEAR_CURV_M.bus_stop).toBeGreaterThan(0);
    // a 6.2 m roof unwrapped whole sets the atlas scale on its own (P2-842): its strips are cut into rows
    expect(ISLAND_MAX_M.bus_stop).toBeLessThanOrEqual(1.2);
    for (const slot of ['metal_painted', 'metal_galvanised', 'concrete_precast', 'print_sign']) expect(WEAR_KINDS.bus_stop[slot], slot).toBeTruthy();
    // no dated photo shows the shelter's feet close enough to measure: the default states, never guessed numbers
    expect(WEAR_CALIBRATION.bus_stop).toBeUndefined();
    // (round 2) the platform is where people stand, swept by their feet: a light foot band on the ladder (old the
    // lightest of the default's), the floor's dust a patchwork layer of the concrete, never one even tan
    expect(WEAR_FOOT.bus_stop.foot_strength).toBeLessThanOrEqual(0.35);
    const st = kindStates('bus_stop');
    expect(st.old.foot_strength).toBeCloseTo(WEAR_FOOT.bus_stop.foot_strength, 5);
    expect(st.new.foot_strength).toBeLessThan(st.used.foot_strength);
    expect(st.used.foot_strength).toBeLessThan(st.old.foot_strength);
    expect(WEAR_KINDS.bus_stop.concrete_precast.patches.length).toBeGreaterThanOrEqual(2);
    // every region of the wear has a cause on the model: inside the shelter's 6.4 m and its 2.94 m height
    for (const [slot, m] of Object.entries(WEAR_KINDS.bus_stop)) {
      for (const r of m.regions || []) {
        expect(Math.min(...r.x), slot).toBeGreaterThanOrEqual(-3.2);
        expect(Math.max(...r.x), slot).toBeLessThanOrEqual(3.2);
        expect(Math.max(...r.z), slot).toBeLessThanOrEqual(2.94);
      }
    }
  });

  it('prints the name board, both faces of both lightboxes and the route list from the code kind\'s atlas, aspect kept', () => {
    // (P2-1056) each face twice: in its reveal (LOD0) and flush with its frame (LOD1, LOD2); the route list once
    const prs = PRINTS.bus_stop;
    expect(prs).toHaveLength(11);
    const image = path.join(ROOT, prs[0].image);
    const [iw, ih] = pngSize(image);
    for (const p of prs) {
      expect(p.slot).toBe('print_sign');
      expect(p.image).toBe('game/assets/library/bus_stop/bus_stop_print_sign_albedo.png');
      const [x0, y0, x1, y1] = p.crop;
      const cell = ((x1 - x0) * iw) / ((y1 - y0) * ih);
      expect(len(p.u) / len(p.v)).toBeCloseTo(cell, 1);
      // v runs down; u runs to the reader's right: u x v points back into the face (the reader looks along -normal)
      expect(p.v[2]).toBeLessThan(0);
      const n = cross(p.u, p.v).map((c) => c / (len(p.u) * len(p.v)));
      expect(n[0] * p.normal[0] + n[1] * p.normal[1] + n[2] * p.normal[2]).toBeCloseTo(-1, 5);
    }
    // the board faces the road (+y), each lightbox has one face each way, the route list faces the road
    expect(prs.map((p) => p.normal.join(','))).toEqual(['0,1,0', '0,1,0', '-1,0,0', '-1,0,0', '1,0,0', '1,0,0', '1,0,0', '1,0,0', '-1,0,0', '-1,0,0', '0,1,0']);
    // the far levels' copy sits on the frame's face, the near one in the reveal behind it; a flex white about 0.8
    expect(prs[1].origin[1] - prs[0].origin[1]).toBeCloseTo(0.006, 6);
    expect(Math.abs(prs[3].origin[0] - prs[2].origin[0])).toBeCloseTo(0.012, 6);
    for (const p of prs.slice(0, 10)) expect(p.gain).toBe(0.8);
  });

  it('(P2-1056) draws the platform top, its kerb faces and the roof sheet as library tiling sets, the walk-up parts on the atlas', () => {
    expect(TILING.bus_stop).toEqual({ paving_footpath: 'footpath_slab_concrete', concrete_precast: 'cement_patch_render', kit_metal: 'sheet_corrugated' });
    const py = fs.readFileSync(SHELTER_SCRIPT, 'utf8');
    expect(py).toMatch(/def platform[\s\S]*?m\.use\("paving_footpath"\)/);
    expect(py).toMatch(/m\.use\("kit_metal", GREY\)\n\s*roof_sheet/);
    // a tiling slot carries no walk-up part: posts, ribs, bench, lightboxes and boards stay on the unique slots
    for (const fn of ['posts', 'rib', 'bench', 'ad_box', 'route_board', 'name_board', 'gutter_and_flash', 'purlins', 'back_rail']) {
      const body = new RegExp(`def ${fn}\\([\\s\\S]*?(?=\\ndef )`).exec(py)[0];
      expect(body, fn).not.toMatch(/paving_footpath|kit_metal|concrete_precast/);
    }
  });

  it('paints the frame the photos\' grey steel and keeps DTC green only on the name board (round 2)', () => {
    const py = fs.readFileSync(SHELTER_SCRIPT, 'utf8');
    const hex = (n) => new RegExp(`^${n} = "#([0-9a-f]{6})"`, 'm').exec(py)[1];
    const sat = (h) => { const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (Math.max(...c) - Math.min(...c)) / Math.max(...c); };
    expect(sat(hex('STEEL'))).toBeLessThan(0.08);
    expect(sat(hex('CASE'))).toBeLessThan(0.08);
    const greens = py.split('\n').filter((l) => /m\.use\("metal_painted", GREEN\)/.test(l));
    expect(greens).toHaveLength(1);
    expect(py).toMatch(/def name_board[\s\S]*?m\.use\("metal_painted", GREEN\)/);
  });

  it('the Blender scripts carry no procedural noise (the relief is modelled; wear comes from the baked maps)', () => {
    for (const f of ['shelters_blender.py', path.join('bake_recipes', 'bus_stop.py')]) {
      expect(noiseHits(fs.readFileSync(path.join(HERE, f), 'utf8')), f).toEqual([]);
    }
  });

  it.skipIf(!fs.existsSync(blenderPath()))('builds the low in Blender inside the library budget, its collision carried', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-shelter-'));
    try {
      const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'asset_library.json'), 'utf8')).kinds;
      for (const kind of SHELTER_KINDS) {
        fs.mkdirSync(path.join(root, 'game', 'assets', 'library', kind), { recursive: true });
        fs.copyFileSync(codeGlb(kind), path.join(root, 'game', 'assets', 'library', kind, `${kind}.glb`));
        const r = buildShelterLow(kind, { root });
        const spec = lib.find((k) => k.id === kind).spec;
        expect(r.tris, kind).toHaveLength(3);
        r.tris.forEach((n, i) => expect(n, `${kind} LOD${i}`).toBeLessThanOrEqual(spec.tris[i]));
        expect(r.tris[0]).toBeGreaterThan(r.tris[1]);
        expect(r.tris[1]).toBeGreaterThan(r.tris[2]);
        expect(r.copied, kind).toBe(2);
        const g = readGlb(fs.readFileSync(r.glb)).json;
        expect(g.extensions.OMI_physics_shape.shapes[0].type, kind).toBe('box');
        expect(g.asset.extras.kalesh_maker).toBe('blender_model');
        expect(g.materials.map((m) => m.name).sort(), kind).toEqual([...spec.materialSlots].sort());
        // the shelter stands on the ground at real scale: 6.4 by 2.3 m, its roof 2.9 m up (glTF y up)
        const pos = g.meshes.flatMap((m) => m.primitives.map((p) => g.accessors[p.attributes.POSITION]));
        const lo = [0, 1, 2].map((k) => Math.min(...pos.map((a) => a.min[k])));
        const hi = [0, 1, 2].map((k) => Math.max(...pos.map((a) => a.max[k])));
        expect(lo[1]).toBeCloseTo(0, 3);
        expect(hi[1]).toBeGreaterThan(2.85);
        expect(hi[1]).toBeLessThan(3.0);
        expect(hi[0] - lo[0]).toBeCloseTo(6.4, 2);
        expect(hi[2] - lo[2]).toBeGreaterThan(2.29);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
