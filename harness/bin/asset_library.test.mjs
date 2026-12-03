// P2-148: the asset library. Pure logic of asset_library_lib.mjs (source table, spec check, state rule, refusals) on the
// real catalog and material library, and the asset_library.mjs CLI on a scratch root (HARNESS_ROOT, HARNESS_STATE=local).
// The real harness/data/asset_library.json is only read, never written.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import {
  CLASSES, SOURCES, BUDGETS, AXES, CODE_LICENCE, buildLibrary, validateLibrary, kindProblems, specCheck, deriveState, withState,
  addKind, setKind, measureKind, classify, makeSpec, breakPlan, formatLibrary, summary, scoreOf,
} from './asset_library_lib.mjs';

vi.setConfig({ testTimeout: 30000 });
const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'asset_library.mjs');
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const CATALOG = readJ(path.join(REPO, 'harness', 'data', 'reality_catalog.json'));
const SCORES = readJ(path.join(REPO, 'harness', 'data', 'reality_scores.json'));
const MATS = new Set(Object.keys(readJ(path.join(REPO, 'game', 'data', 'materials.json')).materials));
const VSET = readJ(path.join(REPO, 'game', 'data', 'vehicles', 'vehicle_set.json'));
const MANIFEST = readJ(path.join(REPO, 'public', 'assets', 'manifest.json'));

/** A hard-surface kind built in code, with a measured mesh inside its spec. */
function codeProp(extra = {}) {
  return withState({
    id: 'test_bollard', name: 'Bollard', class: 'hard_surface', origin: 'added', inGame: true, source: 'code_model', licence: CODE_LICENCE,
    sourceUrl: null, files: ['game/world/props/bollard.gd'], spec: makeSpec({ budget: 'small_prop', mats: ['concrete_precast', 'road_kerb'], col: 'capsule', scale: [1, 1] }),
    measured: { tris: [380, 150, 40], texelDensity: 'procedural', materials: ['concrete_precast'], collision: 'capsule' },
    breakable: true, breakPlan: breakPlan('pole'), score: null, ...extra,
  }, MATS);
}
const verifiedPass = { average: 8.4, pass: true, scorer: 'judge (P2-137)', date: '2026-11-20', verified: true };
// P2-950: approved also needs the look-dev record whose reader check holds (tools/assets/lookdev_lock_lib.mjs)
const lookdev = { sheet: 'harness/reports/lookdev/test_bollard/2026-12-03.jpg', date: '2026-12-03', lights: { rig: 'calibrated', ids: ['noon', 'shade', 'dusk', 'lamp'] }, reader: 'harness/reports/lookdev/test_bollard/reader.json', lock: { ok: true, bar: 'common', rows: 0, blocking: 0, checked: '2026-12-03' } };

describe('library from the real catalog', () => {
  const lib = buildLibrary(CATALOG, { scores: SCORES, vehicleSet: VSET, manifest: MANIFEST, materialIds: MATS });
  it('covers every catalog kind, and validates with no problem', () => {
    expect(lib.count).toBe(CATALOG.entries.length);
    expect(lib.catalog.count).toBe(CATALOG.count);
    expect(new Set(lib.kinds.map((k) => k.id))).toEqual(new Set(CATALOG.entries.map((e) => e.id)));
    expect(validateLibrary(lib, { catalog: CATALOG, materialIds: MATS })).toEqual([]);
  });
  it('every kind has a source, a spec and a state; the committed file matches a fresh build', () => {
    for (const k of lib.kinds) {
      expect(SOURCES).toContain(k.source);
      expect(k.spec.axes).toBe(AXES);
      expect(['placeholder', 'candidate', 'approved']).toContain(k.state);
      expect(k.stateReason.length).toBeGreaterThan(0);
    }
    const committed = readJ(path.join(REPO, 'harness', 'data', 'asset_library.json'));
    // the catalog kinds plus the kinds added by hand (P2-154 added the golden street kinds the game does not draw yet)
    expect(committed.count).toBe(committed.kinds.length);
    expect(committed.kinds.filter((k) => k.origin === 'catalog').length).toBe(CATALOG.entries.length);
    expect(validateLibrary(committed, { catalog: CATALOG, materialIds: MATS })).toEqual([]);
  });
  it('a delivered model taken out of the vehicle set stays an owner upload, never code (P2-789: the ambulance after P2-454)', () => {
    expect(Object.values(VSET.models || {}).some((v) => v.kind === 'ambulance')).toBe(false);
    const amb = lib.kinds.find((k) => k.id === 'traffic_ambulance');
    expect(amb.source).toBe('owner_upload');
    expect(amb.files).toEqual(['public/assets/models/model_veh_ambulance.glb']);
  });
  it('a builder score is never verified and never a pass (P2-137); only judge, critic or owner scores are verified', () => {
    const scored = lib.kinds.filter((k) => k.score);
    expect(scored.length).toBeGreaterThan(30);
    expect(scored.filter((k) => k.score.scorer === 'builder').every((k) => k.score.verified === false && k.score.pass === false)).toBe(true);
    expect(scored.filter((k) => k.score.verified).every((k) => ['critic', 'judge', 'owner'].includes(k.score.scorer))).toBe(true);
    // nothing passes a verified score yet, so nothing is approved
    expect(lib.kinds.filter((k) => k.state === 'approved')).toEqual([]);
  });
  it('no placeholder is explained by its source: every reason is a spec, a judge or a missing source', () => {
    for (const k of lib.kinds.filter((x) => x.state === 'placeholder')) for (const r of k.stateReason) expect(r).toMatch(/^(below its spec|below the judge|not in the game yet|no source yet)/);
  });
  it('classes: kerbs, walls, facades and flyovers are parametric; bins and lamps hard surface; trees organic', () => {
    const cls = (id) => lib.kinds.find((k) => k.id === id).class;
    expect(['road_kerb', 'wall_compound', 'kit_window', 'infra_fly_t1_piers'].map(cls)).toEqual(['parametric', 'parametric', 'parametric', 'parametric']);
    expect(['plot_bins', 'lamp_street_pole', 'kit_board'].map(cls)).toEqual(['hard_surface', 'hard_surface', 'hard_surface']);
    expect(['veg_tree_neem', 'traffic_sedan', 'char_bittu', 'lm_india_gate'].map(cls)).toEqual(['organic', 'vehicle', 'hero_character', 'landmark']);
  });
  it('owner models come from the manifest: traffic sedans and the leads are owner uploads, the bus is a code stand-in', () => {
    const k = (id) => lib.kinds.find((x) => x.id === id);
    expect(k('traffic_sedan')).toMatchObject({ source: 'owner_upload' });
    expect(k('traffic_sedan').files).toContain('public/assets/models/model_veh_dzire.glb');
    expect(k('char_bittu').files).toEqual(['public/assets/models/model_lead_bittu.glb']);
    expect(k('traffic_bus').source).toBe('code_model');
    // (P2-156 built the bus stop as a library prop; a kind the game does not draw yet keeps no source)
    expect(k('entrance_steps')).toMatchObject({ source: 'none', state: 'placeholder', inGame: false });
  });
  it('breakable kinds carry a break plan with named parts, collision, mass and strength', () => {
    const br = lib.kinds.filter((k) => k.breakable);
    expect(br.length).toBeGreaterThan(20);
    for (const k of br) for (const p of k.breakPlan.parts) expect(p.name && p.collision !== 'none' && p.massKg > 0 && p.strength > 0).toBeTruthy();
    expect(lib.kinds.find((k) => k.id === 'plot_barricade').breakPlan.family).toBe('barrier');
    expect(lib.kinds.find((k) => k.id === 'kit_window').breakable).toBe(false);
  });
  it('one kind per line in the file, and it parses back to the same library', () => {
    const text = formatLibrary(lib);
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(lib)));
    expect(text.split('\n').filter((l) => l.startsWith('    {"id":')).length).toBe(lib.kinds.length);
  });
});

describe('source table', () => {
  it('agent code first only for parametric kinds; a sourced or Blender model before code everywhere else (P2-949); owner only for vehicles and hero characters', () => {
    expect(CLASSES.parametric.makers[0]).toBe('code_parametric');
    expect(CLASSES.hard_surface.makers.slice(0, 3)).toEqual(['sourced_model', 'blender_model', 'blender_bake']);
    expect(CLASSES.hard_surface.makers.at(-1)).toBe('code_model');
    expect(CLASSES.organic.makers.slice(0, 3)).toEqual(['sourced_model', 'cc0_library', 'ai_3d']);
    expect(CLASSES.landmark.makers.at(-1)).toBe('code_model');
    expect(CLASSES.vehicle.makers.slice(0, 2)).toEqual(['owner_upload', 'sourced_model']);
    expect(CLASSES.vehicle.makers[0]).toBe('owner_upload');
    expect(CLASSES.hero_character.makers[0]).toBe('owner_upload');
    // organic takes the owner's MakeHuman crowd too (decisions.md 2026-11-28, P2-771), last in its list
    const ownerClasses = Object.entries(CLASSES).filter(([, c]) => c.makers.includes('owner_upload')).map(([id]) => id);
    expect(ownerClasses.sort()).toEqual(['hero_character', 'organic', 'vehicle']);
    expect(CLASSES.organic.makers.at(-1)).toBe('owner_upload');
    expect(Object.entries(CLASSES).filter(([, c]) => c.makers.includes('code_parametric')).map(([id]) => id)).toEqual(['parametric']);
  });
});

describe('the MakeHuman crowd (P2-771)', () => {
  const lib = buildLibrary(CATALOG, { scores: SCORES, vehicleSet: VSET, manifest: MANIFEST, materialIds: MATS });
  const mhKinds = CATALOG.entries.filter((e) => /^crowd_mh_/.test(e.id) || e.kind === 'crowd_hair');
  it('every crowd_mh body and crowd hair kind of the catalog has an entry: organic, with its source, licence and files', () => {
    expect(mhKinds.length).toBeGreaterThanOrEqual(56); // P2-762 dropped hair_f_long and hair_m_slick (no one wears them)
    for (const e of mhKinds) {
      const k = lib.kinds.find((x) => x.id === e.id);
      expect(k, e.id).toBeTruthy();
      expect(k.class, e.id).toBe('organic');
      expect(k.licence, e.id).toBeTruthy();
      for (const f of k.files) expect(fs.existsSync(path.join(REPO, f)), `${e.id}: ${f}`).toBe(true);
    }
  });
  it('bodies and hair styles are the owner\'s packs (CC0 and CC-BY, credited); a hair colour is a tint in code', () => {
    const k = (id) => lib.kinds.find((x) => x.id === id);
    expect(k('crowd_mh_male_o1m')).toMatchObject({ source: 'owner_upload', sourceUrl: 'http://www.makehumancommunity.org/', spec: { budget: 'crowd_member' } });
    expect(k('crowd_mh_male_o1m').licence).toMatch(/CC0-1.0 MakeHuman base mesh.*CC-BY.*credits\.json/);
    expect(k('crowd_mh_male_o1m').files).toContain('game/data/people/wardrobe.json');
    expect(k('hair_m_crop')).toMatchObject({ source: 'owner_upload', spec: { budget: 'crowd_hair', collision: 'none' } });
    expect(k('hair_m_crop').licence).toMatch(/hair\.json licence and author/);
    expect(k('hair_colour_grey')).toMatchObject({ source: 'code_model', licence: CODE_LICENCE, files: ['game/data/people/looks.json'] });
    // not measured yet: placeholder until a measure and the judge, never lifted by the source
    expect(k('crowd_mh_male_o1m').state).toBe('placeholder');
  });
  it('an owner upload of an organic kind without its licence is refused (a vehicle without one stays a warning)', () => {
    const body = lib.kinds.find((x) => x.id === 'crowd_mh_male');
    expect(kindProblems(body, { materialIds: MATS })).toEqual([]);
    expect(kindProblems({ ...body, licence: null }, { materialIds: MATS }).join()).toMatch(/owner upload of an organic kind needs its licence/);
  });
});

describe('state rule', () => {
  it('a code-built kind that passes its spec is a candidate, and approved with a verified passing score', () => {
    expect(codeProp().state).toBe('candidate');
    expect(codeProp({ score: verifiedPass, lookdev }).state).toBe('approved');
    expect(kindProblems(codeProp({ score: verifiedPass, lookdev }), { materialIds: MATS })).toEqual([]);
    // P2-950: without its look-dev record the judge pass leaves it a candidate
    expect(codeProp({ score: verifiedPass }).state).toBe('candidate');
  });
  it('an unverified passing score keeps it a candidate; a failing score of any scorer makes it a placeholder', () => {
    expect(codeProp({ score: { ...verifiedPass, verified: false, scorer: 'builder (self score)' } }).state).toBe('candidate');
    const low = codeProp({ score: { average: 5.1, pass: false, scorer: 'builder (self score)', verified: false } });
    expect(low.state).toBe('placeholder');
    expect(low.stateReason[0]).toMatch(/^below the judge: 5.1/);
  });
  it('P2-137: a builder score from reality_scores.json that meets the bar keeps a candidate; a judge pass approves', () => {
    const rec = (scorer, v) => ({ id: 'plot_bins', by: scorer === 'builder' ? 'builder (self score)' : 'look judge RL-01 2026-11-18', scorer, date: '2026-11-18', scores: { shape: v, size: v, material: v, wear: v, detail: v, mounting: v, light: v, game: v }, average: v, pass: true });
    const self = scoreOf(rec('builder', 9));
    expect(self).toMatchObject({ scorer: 'builder', verified: false, meets: true, pass: false });
    expect(codeProp({ score: self }).state).toBe('candidate');
    expect(scoreOf({ ...rec('builder', 9), scorer: undefined })).toMatchObject({ scorer: 'builder', verified: false, pass: false });
    const j = scoreOf(rec('judge', 9));
    expect(j).toMatchObject({ scorer: 'judge', verified: true, pass: true });
    expect(codeProp({ score: j, lookdev }).state).toBe('approved');
    expect(codeProp({ score: scoreOf(rec('judge', 5)) }).state).toBe('placeholder');
  });
  it('unmeasured, over budget, too few LODs, low texel density, unknown or too many materials, no collision: placeholder', () => {
    const bad = (m) => deriveState(codeProp({ measured: { ...codeProp().measured, ...m } }), MATS);
    expect(deriveState(codeProp({ measured: null }), MATS)).toMatchObject({ state: 'placeholder', reasons: ['below its spec: not measured against its spec yet'] });
    expect(bad({ tris: [380, 200, 40] }).reasons[0]).toMatch(/LOD1 200 triangles over 160/);
    expect(bad({ tris: [380, 150] }).reasons[0]).toMatch(/2 LOD levels, spec wants 3/);
    expect(bad({ texelDensity: 256 }).reasons[0]).toMatch(/texel density 256/);
    expect(bad({ materials: ['gold_leaf'] }).reasons[0]).toMatch(/gold_leaf is not in the material library/);
    expect(bad({ materials: ['concrete_precast', 'road_kerb', 'metal_painted'] }).reasons[0]).toMatch(/3 materials, spec allows 2/);
    expect(bad({ collision: 'none' }).reasons[0]).toMatch(/no collision/);
    expect(bad({ scale: 1.4 }).reasons[0]).toMatch(/scale 1.4 outside/);
    expect(bad({ texelDensity: 470 }).state).toBe('candidate');
  });
  it('a parametric kind has no per piece triangle budget; its other spec lines still count', () => {
    const k = withState({ ...codeProp(), class: 'parametric', source: 'code_parametric', spec: makeSpec({ budget: 'parametric', mats: ['road_kerb'], col: 'box' }), breakable: false, breakPlan: null, measured: { tris: [99999], texelDensity: 512, materials: ['road_kerb'], collision: 'box' } }, MATS);
    expect(k.state).toBe('candidate');
    expect(specCheck({ ...k, measured: { ...k.measured, collision: 'none' } }).ok).toBe(false);
  });
  it('a kind with no source is a placeholder even with a measurement', () => {
    expect(deriveState(codeProp({ source: 'none', inGame: false }), MATS)).toMatchObject({ state: 'placeholder', reasons: ['not in the game yet'] });
  });
});

describe('refusals', () => {
  const probs = (extra) => kindProblems({ ...codeProp(), ...extra }, { materialIds: MATS }).join('\n');
  it('a stored state the evidence does not give', () => {
    expect(probs({ state: 'approved' })).toMatch(/state approved but the evidence gives candidate/);
    expect(probs({ state: 'candidate', measured: null })).toMatch(/evidence gives placeholder/);
    expect(probs({ state: 'placeholder' })).toMatch(/evidence gives candidate/);
  });
  it('sources a class does not allow, and licences', () => {
    expect(probs({ source: 'owner_upload' })).toMatch(/owner_upload is not allowed for class hard_surface/);
    expect(probs({ class: 'organic', source: 'code_parametric' })).toMatch(/code_parametric is not allowed for class organic/);
    expect(probs({ source: 'cc0_library', licence: null })).toMatch(/needs licence CC0-1.0[\s\S]*needs its source URL/);
    expect(probs({ source: 'ai_3d', licence: null, sourceUrl: null })).toMatch(/AI 3D mesh needs the licence[\s\S]*approved picture/);
    expect(probs({ licence: 'MIT' })).toMatch(/code needs licence/);
    expect(probs({ files: [] })).toMatch(/needs its files/);
    expect(probs({ source: 'magic' })).toMatch(/unknown source magic/);
  });
  it('spec, break plan, score and id', () => {
    expect(probs({ spec: { ...codeProp().spec, materialSlots: ['gold_leaf'] } })).toMatch(/material slot gold_leaf/);
    expect(probs({ spec: { ...codeProp().spec, tris: null } })).toMatch(/only a parametric kind/);
    expect(probs({ spec: { ...codeProp().spec, axes: '-X east' } })).toMatch(/one coordinate system/);
    expect(probs({ spec: { ...codeProp().spec, scaleRange: [1.2, 0.8] } })).toMatch(/scaleRange/);
    expect(probs({ breakPlan: null })).toMatch(/breakable without a break plan/);
    expect(probs({ breakPlan: { parts: [{ name: 'pole', collision: 'none', massKg: 0, strength: 1 }] } })).toMatch(/break part pole/);
    expect(probs({ score: { average: 9, pass: true, scorer: 'builder (self score)', verified: true } })).toMatch(/self score cannot be verified/);
    expect(probs({ score: { average: 9, pass: true, scorer: 'builder', verified: true } })).toMatch(/self score cannot be verified/);
    expect(probs({ score: { average: 9, pass: true, scorer: 'builder', verified: false } })).toMatch(/an unverified score cannot pass/);
    expect(probs({ id: 'Bad-Id' })).toMatch(/id must be/);
  });
  it('duplicates and catalog kinds missing from the library', () => {
    const lib = { count: 2, kinds: [codeProp(), codeProp()] };
    const p = validateLibrary(lib, { catalog: { entries: [{ id: 'plot_bins' }] }, materialIds: MATS }).join('\n');
    expect(p).toMatch(/test_bollard: duplicate id/);
    expect(p).toMatch(/plot_bins: catalog kind missing from the library/);
  });
});

describe('add, set, measure', () => {
  const base = () => ({ count: 1, kinds: [codeProp()] });
  it('add takes the class defaults and starts as a placeholder with no source', () => {
    const lib = base();
    const k = addKind(lib, { id: 'jersey_barrier', class: 'hard_surface', name: 'Jersey barrier', breakable: 'barrier', task: 'P2-154' }, { materialIds: MATS, today: '2026-11-17' });
    expect(k).toMatchObject({ origin: 'added', source: 'none', state: 'placeholder', manual: true, breakable: true, added: { date: '2026-11-17', task: 'P2-154' } });
    expect(k.spec.budget).toBe('medium_prop');
    expect(lib.count).toBe(2);
    const tree = addKind(lib, { id: 'veg_tree_banyan', class: 'organic' }, { materialIds: MATS });
    expect(tree.spec).toMatchObject({ budget: 'tree', materialSlots: ['foliage'] });
    const wall = addKind(lib, { id: 'wall_jaali', class: 'parametric' }, { materialIds: MATS });
    expect(wall.spec.tris).toBe(null);
    expect(validateLibrary(lib, { materialIds: MATS })).toEqual([]);
  });
  it('add refuses a duplicate, a bad id, an unknown class, budget, material, collision, break family and a source the class does not allow', () => {
    const lib = base();
    expect(() => addKind(lib, { id: 'test_bollard', class: 'hard_surface' })).toThrow(/already in the library/);
    expect(() => addKind(lib, { id: 'Bus Stop', class: 'hard_surface' })).toThrow(/bad id/);
    expect(() => addKind(lib, { id: 'x', class: 'furniture' })).toThrow(/unknown class furniture/);
    expect(() => addKind(lib, { id: 'x', class: 'hard_surface', budget: 'huge' })).toThrow(/unknown budget tier huge/);
    expect(() => addKind(lib, { id: 'x', class: 'hard_surface', materials: ['gold_leaf'] }, { materialIds: MATS })).toThrow(/gold_leaf/);
    expect(() => addKind(lib, { id: 'x', class: 'hard_surface', collision: 'sphere' })).toThrow(/unknown collision/);
    expect(() => addKind(lib, { id: 'x', class: 'hard_surface', breakable: 'glass' })).toThrow(/unknown break family/);
    expect(() => addKind(lib, { id: 'x', class: 'hard_surface', source: 'owner_upload' })).toThrow(/not allowed for class hard_surface/);
    expect(() => addKind(lib, { id: 'x', class: 'organic', source: 'cc0_library' })).toThrow(/CC0-1.0/);
    expect(lib.kinds).toHaveLength(1);
  });
  it('a CC0 mesh with its licence, URL and files is accepted', () => {
    const lib = base();
    const k = addKind(lib, { id: 'veg_tree_banyan', class: 'organic', source: 'cc0_library', licence: 'CC0-1.0', url: 'https://polyhaven.com/a/tree', files: ['public/assets/models/tree.glb'] }, { materialIds: MATS });
    expect(k.state).toBe('placeholder');
    expect(k.stateReason[0]).toMatch(/not measured/);
  });
  it('measure moves a kind to candidate when it fits, set changes the source and keeps it manual', () => {
    const lib = base();
    lib.kinds[0] = withState({ ...lib.kinds[0], measured: null }, MATS);
    expect(lib.kinds[0].state).toBe('placeholder');
    expect(measureKind(lib, 'test_bollard', { tris: [300, 120, 30], texelDensity: 512, materials: ['concrete_precast'], collision: 'capsule' }, { materialIds: MATS }).state).toBe('candidate');
    expect(measureKind(lib, 'test_bollard', { tris: [900, 120, 30], texelDensity: 512, materials: ['concrete_precast'], collision: 'capsule' }, { materialIds: MATS }).state).toBe('placeholder');
    expect(() => measureKind(lib, 'test_bollard', { tris: [], texelDensity: 512, materials: ['a'] })).toThrow(/--tris/);
    expect(() => measureKind(lib, 'nope', { tris: [1], texelDensity: 512, materials: ['a'] })).toThrow(/not in the library/);
    expect(() => setKind(lib, 'test_bollard', { source: 'owner_upload' }, { materialIds: MATS })).toThrow(/not allowed/);
    const k = setKind(lib, 'test_bollard', { source: 'cc0_library', licence: 'CC0-1.0', url: 'https://ambientcg.com/x', files: ['public/assets/models/bollard.glb'] }, { materialIds: MATS });
    expect(k).toMatchObject({ source: 'cc0_library', manual: true });
  });
  it('the view class (road or walkup) is set by hand, refused when unknown, kept by a sync and sets the bar of the score', () => {
    const lib = base();
    expect(() => setKind(lib, 'test_bollard', { view: 'far' }, { materialIds: MATS })).toThrow(/view class far/);
    const sc = { objects: [{ id: 'test_bollard', scorer: 'critic', scores: { shape: 7.5, size: 7.5, material: 7.5, wear: 7.5, detail: 7.5, mounting: 7.5, light: 7.5, game: 7.5 }, average: 7.5, meets: false, pass: false }] };
    const road = setKind(lib, 'test_bollard', { view: 'road', scores: sc }, { materialIds: MATS });
    expect(road).toMatchObject({ view: 'road', score: { bar: 7.5, pass: true, meets: true } });
    const walk = setKind(lib, 'test_bollard', { view: 'walkup', scores: sc }, { materialIds: MATS });
    expect(walk).toMatchObject({ view: 'walkup', score: { bar: 7.5, pass: true, meets: true } });
    expect(scoreOf(sc.objects[0], 'road')).toMatchObject({ pass: true, bar: 7.5 });
    expect(scoreOf(sc.objects[0])).toMatchObject({ pass: true, bar: 7.5 });
    const cat = { generated: '2026-11-19', entries: [{ id: 'plot_bins', name: 'Bins', kind: 'street_prop', status: 'present', defs: [{ file: 'game/world/plots/plot_kit.gd', line: 391 }] }] };
    const prev = buildLibrary(cat, { materialIds: MATS });
    setKind(prev, 'plot_bins', { view: 'road' }, { materialIds: MATS });
    const again = buildLibrary(cat, { previous: prev, materialIds: MATS, scores: { objects: [{ ...sc.objects[0], id: 'plot_bins' }] } });
    expect(again.kinds[0]).toMatchObject({ view: 'road', score: { pass: true, bar: 7.5 } });
  });
  it('sync keeps added kinds, hand-set sources and measurements; it recomputes scores and states', () => {
    const cat = { generated: '2026-11-17', entries: [{ id: 'plot_bins', name: 'Bins', kind: 'street_prop', status: 'present', defs: [{ file: 'game/world/plots/plot_kit.gd', line: 391 }] }] };
    let lib = buildLibrary(cat, { materialIds: MATS });
    addKind(lib, { id: 'jersey_barrier', class: 'hard_surface' }, { materialIds: MATS });
    measureKind(lib, 'plot_bins', { tris: [380, 150, 40], texelDensity: 'procedural', materials: ['plastic_moulded'], collision: 'box' }, { materialIds: MATS });
    setKind(lib, 'plot_bins', { source: 'cc0_library', licence: 'CC0-1.0', url: 'https://polyhaven.com/a/bins', files: ['public/assets/models/bins.glb'] }, { materialIds: MATS });
    lib = buildLibrary(cat, { previous: JSON.parse(formatLibrary(lib)), scores: { objects: [{ id: 'plot_bins', average: 8.5, pass: true, by: 'verifier' }] }, materialIds: MATS });
    const bins = lib.kinds.find((k) => k.id === 'plot_bins');
    expect(bins).toMatchObject({ source: 'cc0_library', state: 'candidate', score: { average: 8.5, verified: false } });
    expect(lib.kinds.map((k) => k.id)).toEqual(['plot_bins', 'jersey_barrier']);
    expect(summary(lib)).toMatchObject({ total: 2, catalog: 1 });
    expect(validateLibrary(lib, { catalog: cat, materialIds: MATS })).toEqual([]);
  });
});

describe('asset_library.mjs on a scratch root', () => {
  function scratch() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'assetlib-'));
    for (const rel of ['harness/data/reality_catalog.json', 'harness/data/reality_scores.json', 'game/data/materials.json', 'game/data/vehicles/vehicle_set.json', 'public/assets/manifest.json']) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.copyFileSync(path.join(REPO, rel), path.join(root, rel));
    }
    fs.mkdirSync(path.join(root, 'harness', 'state'), { recursive: true });
    return root;
  }
  const run = (root, ...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
    return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
  };
  it('sync prints the count equal to the catalog; add is one command; check passes; refusals exit non-zero', () => {
    const root = scratch();
    const lf = path.join(root, 'harness', 'data', 'asset_library.json');
    let r = run(root, 'sync');
    expect(r.code).toBe(0);
    expect(r.out).toContain(`${CATALOG.entries.length} kinds (catalog ${CATALOG.entries.length})`);
    expect(r.out).toContain(`catalog kinds ${CATALOG.entries.length}, covered ${CATALOG.entries.length}`);
    r = run(root, 'add', 'jersey_barrier', '--class', 'hard_surface', '--name', 'Jersey barrier', '--breakable', 'barrier', '--task', 'P2-154');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/added jersey_barrier \(hard_surface, source none, placeholder/);
    expect(readJ(lf).kinds.some((k) => k.id === 'jersey_barrier')).toBe(true);
    expect(readJ(lf).count).toBe(CATALOG.entries.length + 1);
    r = run(root, 'add', 'jersey_barrier', '--class', 'hard_surface');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/refused: jersey_barrier is already in the library/);
    r = run(root, 'add', 'cow', '--class', 'organic', '--source', 'owner_upload');
    expect(r.code).toBe(1);
    r = run(root, 'measure', 'jersey_barrier', '--tris', '1800,700,150', '--texel', '512', '--materials', 'concrete_precast', '--collision', 'box');
    expect(r.out).toMatch(/jersey_barrier: placeholder \(not in the game yet\)/);
    r = run(root, 'check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/ok\s*$/);
    // a hand-broken state fails check
    const lib = readJ(lf);
    lib.kinds[0].state = 'approved';
    fs.writeFileSync(lf, JSON.stringify(lib));
    r = run(root, 'check');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/state approved but the evidence gives placeholder/);
    // the real file is untouched by all of this
    expect(readJ(path.join(REPO, 'harness', 'data', 'asset_library.json')).kinds.some((k) => k.id === 'jersey_barrier')).toBe(false);
  });
  it('--help prints the usage; a wrong flag or command prints it and exits 2', () => {
    const root = scratch();
    let r = run(root, '--help');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^usage: node harness\/bin\/asset_library.mjs/);
    r = run(root, 'sync', '--bogus');
    expect(r.code).toBe(2);
    expect(r.out).toMatch(/unknown --bogus[\s\S]*usage:/);
    r = run(root, 'frobnicate');
    expect(r.code).toBe(2);
    r = run(root, 'add');
    expect(r.code).toBe(2);
    expect(r.out).toMatch(/add needs an id/);
    r = run(root, 'table');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/hard_surface\s+A sourced model \(CC0 or CC-BY\) first/);
  });
});

it('budgets name their source row', () => {
  for (const b of Object.values(BUDGETS)) expect(b.ref).toMatch(/FIDELITY_BAR|est:/);
  expect(classify({ id: 'plot_bins', kind: 'street_prop' }).spec.budget).toBe('small_prop');
});
