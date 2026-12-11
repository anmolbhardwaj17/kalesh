// Baked wear states (P2-826): the state switch (flag, area class), the state table, the kind materials, the scan
// pins and the tripwire that keeps procedural noise out of the wear scripts. No Blender run here (a bake with three
// states takes one to three minutes; the proof of a run is node tools/assets/blender_bake.mjs <kind> --wear --preview).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  WEAR_ORDER, WEAR_STATES, WEAR_SCANS, WEAR_KINDS, DEFAULT_MATERIAL, wearStateFor, areaWearState, parseWear, wearMaterials,
  materialTones, noiseHits, ensureScans, wearJob, scanPinKey, WEAR_CURV_M,
  WEAR_PHOTO_SAMPLES, WEAR_CALIBRATION, WEAR_LADDER, DEFAULT_DUST, kindStates, dustTint, paintGains, statsOf,
} from './blender_wear.mjs';
import { coverFrom, fadeFrom, hexToLin, linToHex, veilLine } from './wear_photo.mjs';
import { planRun, inspectLow } from './blender_bake.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const yes = () => true;
const WEAR_SCRIPTS = ['wear_blender.py', 'wear_preview_blender.py', 'bake_recipes/handcart.py'].map((f) => path.join(HERE, f));

describe('wear state switch', () => {
  it('--wear bare or all bakes every state in order; a list keeps the order new, used, old', () => {
    expect(WEAR_ORDER).toEqual(['new', 'used', 'old']);
    expect(parseWear(true)).toEqual(['new', 'used', 'old']);
    expect(parseWear('all')).toEqual(['new', 'used', 'old']);
    expect(parseWear('old')).toEqual(['old']);
    expect(parseWear('old,new')).toEqual(['new', 'old']);
    expect(parseWear(undefined)).toEqual([]);
    expect(() => parseWear('rusty')).toThrow(/--wear takes new, used, old/);
    expect(() => parseWear('')).toThrow(/--wear takes/);
  });

  it('blender_bake.mjs carries the states into the job and refuses a wrong one with the usage', () => {
    expect(planRun(['bollard_striped', '--wear'], { exists: yes }).job.wear).toEqual(['new', 'used', 'old']);
    expect(planRun(['bollard_striped', '--wear', 'used', '--preview'], { exists: yes }).job.wear).toEqual(['used']);
    expect(planRun(['bollard_striped'], { exists: yes }).job.wear).toEqual([]);
    const bad = planRun(['bollard_striped', '--wear', 'shiny'], { exists: yes });
    expect(bad.exit).toBe(2);
    expect(bad.text).toMatch(/--wear takes .*\n\nusage:/);
  });

  it('the area wear number picks the state: CP light, the old city heavy', () => {
    expect(wearStateFor(0)).toBe('new');
    expect(wearStateFor(0.29)).toBe('new');
    expect(wearStateFor(0.3)).toBe('used');
    expect(wearStateFor(0.59)).toBe('used');
    expect(wearStateFor(0.6)).toBe('old');
    expect(wearStateFor(1)).toBe('old');
    expect(() => wearStateFor(1.5)).toThrow(/0 to 1/);
    expect(() => wearStateFor('x')).toThrow(/0 to 1/);
    expect(areaWearState('cp_inner_circle', ROOT)).toBe('new');
    expect(areaWearState('cp_outer_circle', ROOT)).toBe('new');
    expect(areaWearState('ito', ROOT)).toBe('used');
    expect(areaWearState('chandni_chowk_main', ROOT)).toBe('old');
    expect(areaWearState('chandni_chowk_galis', ROOT)).toBe('old');
    expect(() => areaWearState('nowhere', ROOT)).toThrow(/no area profile nowhere/);
    expect(() => areaWearState('../x', ROOT)).toThrow(/no area profile/);
  });

  it('every mask reaches further from new to used to old', () => {
    for (const k of ['edge', 'dirt', 'foot', 'foot_m', 'dirt_strength', 'foot_strength']) {
      expect(WEAR_STATES.new[k]).toBeLessThan(WEAR_STATES.used[k]);
      expect(WEAR_STATES.used[k]).toBeLessThan(WEAR_STATES.old[k]);
    }
    for (const st of WEAR_ORDER) for (const k of ['edge', 'dirt', 'foot']) expect(WEAR_STATES[st][k]).toBeGreaterThan(0);
    expect(WEAR_STATES.new.chip).toBeGreaterThan(WEAR_STATES.used.chip);
    expect(WEAR_STATES.used.chip).toBeGreaterThan(WEAR_STATES.old.chip);
  });
});

describe('wear materials and job', () => {
  it('the proven kinds name a bare colour for each of their library materials; others get the default', () => {
    expect(Object.keys(WEAR_KINDS.bollard_striped).sort()).toEqual(['concrete_precast', 'kit_paint']);
    expect(Object.keys(WEAR_KINDS.handcart).sort()).toEqual(['metal_painted', 'metal_painted_dark', 'plastic_moulded', 'wood_plank']);
    const m = wearMaterials('handcart', ['wood_plank', 'mystery']);
    expect(m.wood_plank.bare).toBe('#a1978a');
    expect(m.mystery).toEqual(DEFAULT_MATERIAL);
    for (const k of Object.values(WEAR_KINDS)) for (const v of Object.values(k)) expect(v.bare).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('reads the surface tones of a kind script (the albedo bake multiplies them in)', () => {
    const t = materialTones(fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', 'handcart.gd'), 'utf8'));
    expect(Object.keys(t).sort()).toEqual(['metal_painted_dark', 'wood_plank']);
    expect(t.wood_plank).toEqual([0.498, 0.4157, 0.3137]);
    expect(materialTones('const OPTS := {"a": {"wear": 1}}')).toEqual({});
  });

  it('the job carries the states, the scans with their tile size and the material table', () => {
    const scans = Object.fromEntries(Object.entries(WEAR_SCANS).map(([r, s]) => [r, { file: `/d/${s.asset}.png`, tile_m: s.tile_m, asset: s.asset }]));
    const j = wearJob({ kind: 'bollard_striped', states: ['new', 'old'], scans, materials: ['kit_paint'], py: '/x/wear_blender.py' });
    expect(j.order).toEqual(['new', 'old']);
    expect(Object.keys(j.states)).toEqual(['new', 'old']);
    expect(j.states.old).toEqual(kindStates('bollard_striped').old);
    expect(j.states.old.dust_tint).toBeUndefined();
    const t = wearJob({ kind: 'barricade_water_red', states: ['old'], scans, materials: [], py: '/x', dustMean: hexToLin('#9d8874') });
    expect(t.states.old.dust_tint).toEqual([1, 1, 1]);
    expect(Object.keys(j.scans).sort()).toEqual(['dust', 'edge', 'streak']);
    expect(j.scans.edge).toEqual({ file: '/d/SurfaceImperfections015.png', tile_m: 0.5 });
    expect(j.materials.kit_paint.bare).toBe('#a8a296');
  });

  it('the curvature reach of a kind is a few millimetres to a few centimetres', () => {
    for (const v of Object.values(WEAR_CURV_M)) { expect(v).toBeGreaterThanOrEqual(0.002); expect(v).toBeLessThanOrEqual(0.05); }
    expect(WEAR_CURV_M.handcart).toBe(0.015);
  });

  it('inspectLow lists the library materials of the game mesh', () => {
    const r = inspectLow(fs.readFileSync(path.join(ROOT, 'game', 'assets', 'library', 'handcart', 'handcart.glb')));
    expect(r.ok).toBe(true);
    expect(r.materials).toEqual(['wood_plank', 'metal_painted', 'metal_painted_dark', 'plastic_moulded']);
  });
});

describe('wear strengths from the photos (P2-1000)', () => {
  const sample = (id) => WEAR_PHOTO_SAMPLES.find((x) => x.id === id);

  it('every calibrated kind names its photo sample, and the sample its dated photo, boxes and measured colours', () => {
    for (const [kind, cal] of Object.entries(WEAR_CALIBRATION)) {
      const s = sample(cal.photo);
      expect(s, kind).toBeTruthy();
      expect(s.kind).toBe(kind);
      expect(s.date).toMatch(/^20\d\d-\d\d/);
      for (const k of ['paint', 'foot', 'dust']) {
        expect(s.boxes[k][0]).toHaveLength(4);
        expect(s.measured[k]).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(cal.dust).toBe(s.measured.dust);
    }
  });

  it('the old foot strength is the cover solved from the measured colours (the dustiest sample of the kind)', () => {
    for (const cal of Object.values(WEAR_CALIBRATION)) {
      const m = sample(cal.photo).measured;
      expect(coverFrom(hexToLin(m.paint), hexToLin(m.foot), hexToLin(m.dust))).toBeCloseTo(cal.foot_strength, 1);
    }
    // the bollard and the barrier fade from their red caps and tanks
    expect(fadeFrom('#a3322a', hexToLin(sample('bollard_a_sv03').measured.cap))).toBeCloseTo(0.65, 2);
    // the bake's own chips and grime take part of the fade: the calibrated fade is under the photo's, never over
    for (const cal of Object.values(WEAR_CALIBRATION)) if (cal.fade != null) expect(cal.sat).toBeGreaterThan(0.3);
    expect(WEAR_CALIBRATION.bollard_striped.fade).toBe(0);
    expect(WEAR_CALIBRATION.barricade_water_red.fade).toBeLessThan(0.38);
    expect(fadeFrom('#c4372a', hexToLin(sample('barricade_left_sv03').measured.paint))).toBeCloseTo(0.38, 2);
  });

  it('the states of a kind: old from its photo, new and used on the ladder below, every one rising', () => {
    for (const kind of [...Object.keys(WEAR_CALIBRATION), 'no_such_kind']) {
      const st = kindStates(kind);
      for (const k of ['foot_strength', 'foot_m', 'dirt_strength', 'edge']) {
        expect(st.new[k], `${kind} ${k}`).toBeLessThan(st.used[k]);
        expect(st.used[k], `${kind} ${k}`).toBeLessThan(st.old[k]);
      }
      expect(st.new.fade).toBeLessThanOrEqual(st.used.fade);
      // (P2-1001) the paint ages by its photo colour (tint) or, without one, by the fade
      const age = (x) => (x.tint ?? 0) + x.fade;
      expect(age(st.used)).toBeLessThan(age(st.old));
    }
    expect(kindStates('barricade_water_red').old.foot_strength).toBe(0.37);
    expect(kindStates('barricade_water_red').used.foot_strength).toBeCloseTo(0.37 * WEAR_LADDER.foot_strength.used, 3);
    expect(kindStates('no_such_kind').old.dust).toBe(DEFAULT_DUST);
    expect(kindStates('no_such_kind').old.foot_strength).toBe(WEAR_STATES.old.foot_strength);
  });

  it('the dust tint divides the scan mean out and puts the photo dust in', () => {
    expect(dustTint('#9d8874', hexToLin('#9d8874'))).toEqual([1, 1, 1]);
    const t = dustTint('#808080', [0.5, 0.25, 0.1]);
    expect(t[0]).toBeCloseTo(0.2158 / 0.5, 3);
    expect(t[2]).toBeGreaterThan(t[0]);
  });
});

describe('wear round 2 from the photos (P2-1001)', () => {
  const sample = (id) => WEAR_PHOTO_SAMPLES.find((x) => x.id === id);

  it('the bollard paint lands on the photo cap and the cleanest white; no fade toward light (it read pink)', () => {
    const g = paintGains(WEAR_CALIBRATION.bollard_striped);
    const at = (base, k) => linToHex(hexToLin(base).map((v, i) => v * g[k][i]));
    expect(at('#a12d25', 'red')).toBe('#89524b');
    expect(at('#dcdad3', 'light')).toBe('#bbb2ab');
    expect(kindStates('bollard_striped').old.fade).toBe(0);
    expect(kindStates('bollard_striped').old.tint).toBe(1);
    expect(kindStates('bollard_striped').new.tint).toBe(0);
  });

  it('the bollard veil: grey at 0.16 m as bollards a, b and c, clean at 0.37 m', () => {
    const covers = ['bollard_a_sv03', 'bollard_b_sv03', 'bollard_c_sv03'].map((id) => {
      const m = sample(id); return m.span && m.boxes.clean && m.boxes.grime;
    });
    expect(covers.every(Boolean)).toBe(true);
    const o = kindStates('bollard_striped').old;
    const v = veilLine(0.16, 0.35, 0.37, 0);
    expect(o.veil0).toBeCloseTo(v.veil0, 2);
    expect(o.veil_k).toBeCloseTo(v.veil_k, 2);
    expect(o.veil0 + o.veil_k * 0.37).toBeCloseTo(0, 2);
    // the veil rises from new to used to old at every height under the clean line
    const st = kindStates('bollard_striped');
    for (const h of [0, 0.1, 0.2]) {
      const c = (x) => x.veil0 + x.veil_k * h;
      expect(c(st.new)).toBeLessThan(c(st.used));
      expect(c(st.used)).toBeLessThan(c(st.old));
    }
  });

  it('the barrier: a base veil, the tape its own even film with no fade, scuffs at the measured share', () => {
    const o = kindStates('barricade_water_red').old;
    expect(o.veil0 + o.veil_k * 0.301).toBeCloseTo(0.19, 2);
    expect(o.veil0 + o.veil_k * 0.68).toBeCloseTo(0, 2);
    expect(o.tape.veil).toBe(0.41);
    expect(o.scuff.share).toBe(0.002);
    expect(o.fade).toBeLessThan(WEAR_CALIBRATION.barricade_water_red.fade + 1e-9);
    expect(sample('barricade_left_sv03').boxes.rubber[1]).toBe('rubber');
  });

  it('the thela green: the photo hue at the base luminance, from the dated Old Delhi Bazaar 22 photo', () => {
    const p = WEAR_CALIBRATION.handcart.paint.green;
    expect(sample(p.sample).date).toMatch(/^2026-/);
    expect(p.mode).toBe('hue');
    expect(Object.keys(kindStates('handcart').old.gains)).toEqual(['green']);
  });

  it('the job carries the streak mean and the scuff cut that leaves the share', () => {
    const levels = Array.from({ length: 1000 }, (_, i) => i / 999);
    const st = statsOf(levels);
    expect(st.mean).toBeCloseTo(0.5, 3);
    expect(st.above(0.1)).toBeCloseTo(0.9, 2);
    const scans = Object.fromEntries(Object.keys(WEAR_SCANS).map((r) => [r, { file: `/x/${r}.png`, tile_m: 0.5 }]));
    const j = wearJob({ kind: 'barricade_water_red', states: ['old'], scans, materials: [], py: '/x', streak: st, edge: st });
    expect(j.states.old.streak_mean).toBeCloseTo(0.5, 3);
    expect(j.states.old.scuff.thr).toBeCloseTo(0.998, 2);
  });
});

describe('scans: CC0 from ambientCG, pinned', () => {
  it('every scan is an ambientCG asset with a map and a real size', () => {
    for (const s of Object.values(WEAR_SCANS)) {
      expect(s.asset).toMatch(/^[A-Za-z]+\d+[A-Z]?$/);
      expect(['Opacity', 'Color', 'Roughness', 'AmbientOcclusion']).toContain(s.map);
      expect(s.tile_m).toBeGreaterThan(0.1);
      expect(s.tile_m).toBeLessThan(2);
    }
    const lic = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness', 'data', 'licence_records.json'), 'utf8'));
    expect(JSON.stringify(lic)).toMatch(/ambientcg_cc0/);
  });

  it('offline with no pinned file says what to do', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wear-scan-'));
    fs.mkdirSync(path.join(root, 'data'));
    fs.writeFileSync(path.join(root, 'data', 'SOURCES.json'), JSON.stringify({ files: {} }));
    await expect(ensureScans({ root, offline: true })).rejects.toThrow(/missing or changed \(pinned as wear_SurfaceImperfections015\): run once online/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('a download that differs from its pin is refused', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wear-scan-'));
    fs.mkdirSync(path.join(root, 'data'));
    const key = scanPinKey('SurfaceImperfections015');
    fs.writeFileSync(path.join(root, 'data', 'SOURCES.json'), JSON.stringify({ files: { [key]: { sha256: 'abc' } } }));
    const fake = async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
    await expect(ensureScans({ root, offline: false, fetch: fake })).rejects.toThrow(/differs from its pin/);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe('no procedural noise in the wear masks (OWNER_EYE "How assets are made")', () => {
  it('the tripwire catches the usual words', () => {
    for (const t of ['n = nt.nodes.new("ShaderNodeTexNoise")', 'ShaderNodeTexMusgrave', 'ShaderNodeTexVoronoi', 'v = vnoise(np, p)', 'def fbm(', 'ShaderNodeTexWhiteNoise', 'np.random.rand(4)', 'ShaderNodeTexWave']) {
      expect(noiseHits(t).length, t).toBe(1);
    }
    expect(noiseHits('t = self.node("ShaderNodeTexImage")')).toEqual([]);
  });

  it('the wear scripts and the handcart recipe have none, and the masks read only images and baked maps', () => {
    for (const f of WEAR_SCRIPTS) expect(noiseHits(fs.readFileSync(f, 'utf8')), path.basename(f)).toEqual([]);
    const py = fs.readFileSync(path.join(HERE, 'wear_blender.py'), 'utf8');
    const tex = [...py.matchAll(/ShaderNodeTex[A-Za-z]+/g)].map((m) => m[0]);
    expect(new Set(tex)).toEqual(new Set(['ShaderNodeTexImage', 'ShaderNodeTexCoord']));
  });
});

describe('a facade bay hangs on its building (P2-966)', () => {
  it('k2_window_bay has no foot dust, and its own layers open on the ladder with the state named (P2-1047)', () => {
    const st = kindStates('k2_window_bay');
    for (const s of WEAR_ORDER) {
      expect(st[s].foot).toBe(0);
      expect(st[s].foot_strength).toBe(0);
      expect(st[s].band).toBeUndefined();
      expect(st[s].state).toBe(s);
    }
    expect(st.new.layer_k).toBeLessThan(st.used.layer_k);
    expect(st.used.layer_k).toBeLessThan(st.old.layer_k);
    expect(st.old.layer_k).toBe(1);
    expect(Object.keys(WEAR_KINDS.k2_window_bay).sort()).toEqual(['kit_glass', 'kit_masonry', 'kit_metal', 'kit_paint', 'kit_structure']);
    // a kind with no layers gets neither field
    expect(kindStates('handcart').used.layer_k).toBeUndefined();
  });

  it('the wall carries tone patches across the whole face and no region draws a stripe at a bay end (P2-1047)', () => {
    const k = WEAR_KINDS.k2_window_bay;
    // a patch reads the scan at the bay's own size or a whole fraction of it, so the next bay and storey join it
    for (const p of k.kit_masonry.patches) {
      expect(Math.abs(3.0 / p.tile[0] - Math.round(3.0 / p.tile[0]))).toBeLessThan(1e-9);
      expect(Math.abs(3.2 / p.tile[1] - Math.round(3.2 / p.tile[1]))).toBeLessThan(1e-9);
      expect(p.lo).toBeLessThan(p.hi);
    }
    // the bay is 3 m wide (x -1.5 to 1.5): a region either runs past both ends or keeps 5 cm and more inside them
    // (the AC box variant on the same frame too)
    for (const m of [...Object.values(k), ...Object.values(WEAR_KINDS.k2_window_bay_ac)]) {
      for (const r of m.regions || []) {
        const span = r.mirror ? [-r.x[1], r.x[1]] : r.x;
        const through = r.x[0] < -1.5 && r.x[1] > 1.5;
        expect(through || (span[0] - (r.soft || 0) >= -1.45 && span[1] + (r.soft || 0) <= 1.45), JSON.stringify(r)).toBe(true);
        for (const s of r.states || []) expect(WEAR_ORDER).toContain(s);
      }
    }
  });
});

describe('the K4 government flat bays hang on their building (P2-968)', () => {
  it('no foot dust; their layers open on the ladder; every slot of the model has a table', () => {
    for (const kind of ['k4_window_bay', 'k4_balcony_bay']) {
      const st = kindStates(kind);
      for (const s of WEAR_ORDER) {
        expect(st[s].foot, kind).toBe(0);
        expect(st[s].foot_strength, kind).toBe(0);
      }
      expect(st.new.layer_k).toBeLessThan(st.old.layer_k);
      expect(WEAR_CURV_M[kind]).toBeGreaterThan(0);
    }
    expect(Object.keys(WEAR_KINDS.k4_window_bay).sort()).toEqual(['kit_glass', 'kit_masonry', 'kit_paint', 'kit_satin', 'kit_structure']);
    expect(Object.keys(WEAR_KINDS.k4_balcony_bay).sort()).toEqual(
      ['kit_glass', 'kit_masonry', 'kit_paint', 'kit_satin', 'kit_structure', 'metal_painted']);
  });

  it('wall patches join bay to bay and storey to storey, and no region draws a stripe at a bay end', () => {
    for (const kind of ['k4_window_bay', 'k4_balcony_bay']) {
      const k = WEAR_KINDS[kind];
      for (const p of k.kit_masonry.patches) {
        expect(Math.abs(3.0 / p.tile[0] - Math.round(3.0 / p.tile[0]))).toBeLessThan(1e-9);
        expect(Math.abs(3.2 / p.tile[1] - Math.round(3.2 / p.tile[1]))).toBeLessThan(1e-9);
      }
      for (const m of Object.values(k)) {
        for (const r of m.regions || []) {
          const span = r.mirror ? [-r.x[1], r.x[1]] : r.x;
          const through = r.x[0] < -1.5 && r.x[1] > 1.5;
          expect(through || (span[0] - (r.soft || 0) >= -1.45 && span[1] + (r.soft || 0) <= 1.45), `${kind} ${JSON.stringify(r)}`).toBe(true);
          for (const s of r.states || []) expect(WEAR_ORDER).toContain(s);
        }
      }
    }
  });
});

describe('the K3 office bay hangs on its building (P2-967)', () => {
  it('k3_window_band has no foot dust and its own layers open on the ladder', () => {
    const st = kindStates('k3_window_band');
    for (const s of WEAR_ORDER) {
      expect(st[s].foot).toBe(0);
      expect(st[s].foot_strength).toBe(0);
      expect(st[s].state).toBe(s);
    }
    expect(st.used.layer_k).toBeLessThan(st.old.layer_k);
    expect(Object.keys(WEAR_KINDS.k3_window_band).sort()).toEqual(
      ['kit_glass', 'kit_masonry', 'kit_metal', 'kit_structure', 'metal_painted', 'plastic_moulded']);
  });

  it('patches join across 3.6 m bays and no region draws a stripe at a bay end or a streak on a pier side', () => {
    const k = WEAR_KINDS.k3_window_band;
    for (const m of Object.values(k)) {
      for (const p of m.patches || []) {
        if (m === k.kit_masonry || m === k.kit_structure) {
          expect(Math.abs(3.6 / p.tile[0] - Math.round(3.6 / p.tile[0]))).toBeLessThan(1e-9);
          expect(Math.abs(3.6 / p.tile[1] - Math.round(3.6 / p.tile[1]))).toBeLessThan(1e-9);
        }
        expect(p.lo).toBeLessThan(p.hi);
      }
    }
    // a region's box reaches soft / 2 past its edges (wear_blender.py layer_masks); the piers' sides stand at x
    // -1.25, -1.15, -0.05, 0.05, 1.15, 1.25, where a streak scan in a region reads as a stretched smear (round 1's reader)
    const sides = [-1.25, -1.15, -0.05, 0.05, 1.15, 1.25];
    for (const m of [k.kit_masonry]) {
      for (const r of m.regions) {
        const h = (r.soft || 0) / 2;
        const spans = r.mirror ? [r.x, [-r.x[1], -r.x[0]]] : [r.x];
        const through = r.x[0] < -1.8 && r.x[1] > 1.8;
        for (const [a, b] of spans) {
          expect(through || (a - h >= -1.75 && b + h <= 1.75), JSON.stringify(r)).toBe(true);
          if (r.zs) for (const x of sides) expect(x < a - h || x > b + h, `${JSON.stringify(r)} streaks over a pier side at ${x}`).toBe(true);
        }
        for (const s of r.states || []) expect(WEAR_ORDER).toContain(s);
      }
    }
  });
});

describe('the old city front pieces hang on their building (P2-862)', () => {
  it('facade_window_bay and facade_shutter_box have no foot dust and their own layers on the ladder', () => {
    for (const kind of ['facade_window_bay', 'facade_shutter_box']) {
      const st = kindStates(kind);
      for (const s of WEAR_ORDER) {
        expect(st[s].foot, kind).toBe(0);
        expect(st[s].band, kind).toBeUndefined();
        expect(st[s].state, kind).toBe(s);
      }
      expect(st.new.layer_k).toBeLessThan(st.old.layer_k);
    }
    // the Blender model's slots (the kit materials that take the model's own paint), not the code kind's
    expect(Object.keys(WEAR_KINDS.facade_window_bay).sort()).toEqual(['kit_limewash', 'kit_metal', 'kit_paint', 'kit_stone', 'kit_structure']);
    expect(Object.keys(WEAR_KINDS.facade_shutter_box).sort()).toEqual(['kit_metal', 'kit_paint']);
  });

  it('the old city bay joins its neighbours: patches at the bay size, no region stripe at a bay end', () => {
    const k = WEAR_KINDS.facade_window_bay;
    for (const p of k.kit_limewash.patches) {
      expect(Math.abs(3.0 / p.tile[0] - Math.round(3.0 / p.tile[0]))).toBeLessThan(1e-9);
      expect(Math.abs(3.2 / p.tile[1] - Math.round(3.2 / p.tile[1]))).toBeLessThan(1e-9);
    }
    for (const m of Object.values(k)) {
      for (const r of m.regions || []) {
        const span = r.mirror ? [-r.x[1], r.x[1]] : r.x;
        const through = r.x[0] < -1.5 && r.x[1] > 1.5;
        expect(through || (span[0] - (r.soft || 0) >= -1.45 && span[1] + (r.soft || 0) <= 1.45), JSON.stringify(r)).toBe(true);
      }
    }
    for (const m of [...Object.values(k), ...Object.values(WEAR_KINDS.facade_shutter_box)]) {
      for (const r of m.regions || []) for (const s of r.states || []) expect(WEAR_ORDER).toContain(s);
      // a streak region keeps its scan wide enough (P2-1047: under 1.4 it squeezes into hairlines at 3 m)
      for (const r of m.regions || []) if (r.fall) expect(r.xs ?? 1.4, JSON.stringify(r)).toBeGreaterThanOrEqual(1);
    }
  });

  it('each piece has its model script, its recipe and a kind script that is not a code build where it is new', () => {
    for (const kind of ['facade_window_bay', 'facade_shutter_box']) {
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'blender_models', `${kind}.py`)), kind).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'tools', 'assets', 'bake_recipes', `${kind}.py`)), kind).toBe(true);
    }
    const gd = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', 'facade_shutter_box.gd'), 'utf8');
    expect(gd).toContain('const SOURCE := "blender_model"');
    expect(gd).not.toMatch(/func build\(/);
    // the window bay keeps its code model as the street's fallback until the owner's yes (P2-863)
    const fb = fs.readFileSync(path.join(ROOT, 'game', 'world', 'props', 'kinds', 'facade_window_bay.gd'), 'utf8');
    expect(fb).toMatch(/static func build\(/);
  });
});
