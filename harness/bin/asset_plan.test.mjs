// P2-154: planned sources of the asset library sets (asset_plan_lib.mjs) and the golden street set PD-01. The test of
// criterion 1: the 30 kinds are in harness/data/asset_library.json with a source, and no planned source is without a
// licence record (a non-code source names a record of harness/data/licence_records.json whose saved licence page is in
// the repo and unchanged). The real files are only read; the CLI runs on a scratch root.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { CODE_LICENCE, makeSpec, withState, addKind, buildLibrary, validateLibrary } from './asset_library_lib.mjs';
import { planProblems, setProblems, recordProblems, unlicensed, currentUnlicensed, applyPlans, CODE_SOURCES } from './asset_plan_lib.mjs';

vi.setConfig({ testTimeout: 60000 });
const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'asset_library.mjs');
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const LIB = readJ(path.join(REPO, 'harness', 'data', 'asset_library.json'));
const REC = readJ(path.join(REPO, 'harness', 'data', 'licence_records.json'));
const RECORDS = new Map(REC.records.map((r) => [r.id, r]));
const CARDS = new Set(readJ(path.join(REPO, 'harness', 'requests', 'assets.json')).requests.map((r) => r.id));
const MATS = new Set(Object.keys(readJ(path.join(REPO, 'game', 'data', 'materials.json')).materials));
const CATALOG = readJ(path.join(REPO, 'harness', 'data', 'reality_catalog.json'));

const ref = { file: 'harness/design/reference/reality/traffic_signal/add_00.jpg', date: '2022-08-30', from: 'Commons' };
const codeKind = (plan = {}) => withState({
  id: 't_bollard', name: 'Bollard', class: 'hard_surface', origin: 'added', inGame: false, source: 'none', licence: null, sourceUrl: null, files: [],
  spec: makeSpec({ budget: 'small_prop', mats: ['concrete_precast'], col: 'capsule', scale: [1, 1] }), measured: null, breakable: false, breakPlan: null, score: null,
  plan: { set: 'T', n: 1, source: 'code_model', licence: CODE_LICENCE, task: 'P2-155', recipe: 'a post', why: 'simple', refs: [ref], ...plan },
}, MATS);
const cc0 = { source: 'cc0_library', licence: 'CC0-1.0', licenceRecord: 'polyhaven_cc0', licenceUrl: 'https://polyhaven.com/license', sourceUrl: 'https://polyhaven.com/a/shrub_04', asset: { library: 'Poly Haven', id: 'shrub_04' }, recipe: null };

describe('the golden street set PD-01 in the committed library', () => {
  const set = LIB.sets?.['PD-01'];
  it('has the 30 kinds, each with a planned source, a task and a dated photo', () => {
    expect(set.size).toBe(30);
    expect(set.kinds.length).toBe(30);
    for (const id of set.kinds) {
      const k = LIB.kinds.find((x) => x.id === id);
      expect(k, id).toBeTruthy();
      expect(['code_parametric', 'code_model', 'cc0_library', 'ai_3d', 'owner_upload']).toContain(k.plan.source);
      expect(['P2-155', 'P2-156']).toContain(k.plan.task);
      expect(k.plan.refs.length).toBeGreaterThan(0);
      expect(k.plan.refs.every((r) => /^\d{4}/.test(r.date))).toBe(true);
    }
    // the owner's rule: code for most, CC0 only for organic kinds, the owner only for vehicles
    const by = (s) => set.kinds.filter((id) => LIB.kinds.find((k) => k.id === id).plan.source === s);
    expect(by('code_model').length + by('code_parametric').length).toBeGreaterThanOrEqual(24);
    expect(by('cc0_library').every((id) => LIB.kinds.find((k) => k.id === id).class === 'organic')).toBe(true);
    expect(by('owner_upload').every((id) => LIB.kinds.find((k) => k.id === id).class === 'vehicle')).toBe(true);
  });
  it('no planned source without a licence record (criterion 1)', () => {
    expect(unlicensed(LIB, 'PD-01', { records: RECORDS })).toEqual([]);
    for (const id of set.kinds) {
      const pl = LIB.kinds.find((k) => k.id === id).plan;
      if (CODE_SOURCES.includes(pl.source)) { expect(pl.licence).toBe(CODE_LICENCE); continue; }
      const rec = RECORDS.get(pl.licenceRecord);
      expect(rec, `${id}: record ${pl.licenceRecord}`).toBeTruthy();
      expect(pl.licence).toBe(rec.licence);
      expect(pl.licenceUrl).toBe(rec.url);
      // the saved licence page is in the repo and unchanged
      const saved = path.join(REPO, rec.saved);
      expect(fs.existsSync(saved)).toBe(true);
      expect(crypto.createHash('sha256').update(fs.readFileSync(saved)).digest('hex')).toBe(rec.sha256);
    }
  });
  it('every plan, record and set validates; the library still validates against the catalog', () => {
    expect(REC.records.flatMap(recordProblems)).toEqual([]);
    expect(LIB.kinds.flatMap((k) => planProblems(k, { records: RECORDS, cards: CARDS }))).toEqual([]);
    expect(setProblems(LIB)).toEqual([]);
    expect(validateLibrary(LIB, { catalog: CATALOG, materialIds: MATS })).toEqual([]);
  });
  it('names the current owner files that still need their licence at intake (P2-150)', () => {
    // (P2-156: the parked moto is a code stand-in with the project's licence until the owner's Splendor file arrives)
    expect(currentUnlicensed(LIB, 'PD-01').map((c) => c.id)).toEqual([]);
  });
  it('plans and sets survive a sync from the catalog', () => {
    const lib = buildLibrary(CATALOG, { previous: LIB, materialIds: MATS });
    expect(lib.sets['PD-01'].kinds).toEqual(LIB.sets['PD-01'].kinds);
    for (const id of LIB.sets['PD-01'].kinds) expect(lib.kinds.find((k) => k.id === id).plan).toEqual(LIB.kinds.find((k) => k.id === id).plan);
  });
});

describe('plan refusals', () => {
  it('a code plan needs the project licence and its recipe', () => {
    expect(planProblems(codeKind())).toEqual([]);
    expect(planProblems(codeKind({ licence: 'MIT' })).join()).toMatch(/code needs licence/);
    expect(planProblems(codeKind({ recipe: '' })).join()).toMatch(/needs its recipe/);
  });
  it('a CC0 plan without a licence record, or with a record that does not match, is refused', () => {
    const organic = (p) => ({ ...codeKind(), class: 'organic', plan: { ...codeKind().plan, ...cc0, ...p } });
    expect(planProblems(organic({}), { records: RECORDS })).toEqual([]);
    expect(planProblems(organic({ licenceRecord: undefined }), { records: RECORDS }).join()).toMatch(/needs a licence record/);
    expect(planProblems(organic({ licenceRecord: 'nope' }), { records: RECORDS }).join()).toMatch(/is not in harness\/data\/licence_records.json/);
    expect(planProblems(organic({ licence: 'CC-BY-4.0' }), { records: RECORDS }).join()).toMatch(/differs from its record/);
    expect(planProblems(organic({ licenceUrl: 'https://example.org' }), { records: RECORDS }).join()).toMatch(/licenceUrl must be/);
    expect(planProblems(organic({ sourceUrl: null }), { records: RECORDS }).join()).toMatch(/page of the asset/);
  });
  it('an owner plan needs a card that exists and is only allowed where the owner makes the class', () => {
    const veh = (p) => ({ ...codeKind(), class: 'vehicle', plan: { ...codeKind().plan, source: 'owner_upload', licence: RECORDS.get('owner_card_vehicles').licence, licenceRecord: 'owner_card_vehicles', licenceUrl: 'harness/requests/assets.json', card: 'model_veh_splendor', recipe: null, ...p } });
    expect(planProblems(veh({}), { records: RECORDS, cards: CARDS })).toEqual([]);
    expect(planProblems(veh({ card: undefined }), { records: RECORDS, cards: CARDS }).join()).toMatch(/needs its dashboard card/);
    expect(planProblems(veh({ card: 'model_nope' }), { records: RECORDS, cards: CARDS }).join()).toMatch(/is not in harness\/requests/);
    expect(planProblems({ ...veh({}), class: 'hard_surface' }, { records: RECORDS, cards: CARDS }).join()).toMatch(/not allowed for class hard_surface/);
  });
  it('a plan needs a dated photo; a record needs its saved copy and hash', () => {
    expect(planProblems(codeKind({ refs: [] })).join()).toMatch(/at least one dated photo/);
    expect(planProblems(codeKind({ refs: [{ ...ref, date: 'recent' }] })).join()).toMatch(/date must be/);
    expect(planProblems(codeKind({ refs: [{ ...ref, crop: [0.5, 0, 0.2, 1] }] })).join()).toMatch(/crop must be/);
    expect(recordProblems({ ...REC.records[0], sha256: 'x' }).join()).toMatch(/sha256/);
    expect(recordProblems({ ...REC.records[0], sources: ['code_model'] }).join()).toMatch(/non-code sources/);
  });
  it('applyPlans adds new kinds, numbers the set and refuses as a whole without touching the library', () => {
    const lib = { kinds: [], count: 0 };
    const input = { set: 'T', kinds: [{ id: 't_post', add: { class: 'hard_surface', budget: 'small_prop', materials: ['concrete_precast'], collision: 'capsule' }, plan: codeKind().plan }] };
    const next = applyPlans(lib, input, { addKind, records: RECORDS, materialIds: MATS, today: '2026-11-18' });
    expect(next.sets.T).toMatchObject({ size: 1, kinds: ['t_post'] });
    expect(next.kinds[0].plan).toMatchObject({ set: 'T', n: 1, source: 'code_model' });
    expect(lib.kinds.length).toBe(0);
    const bad = { set: 'T', kinds: [{ ...input.kinds[0], plan: { ...cc0, licenceRecord: undefined, task: 'P2-155', why: 'x', refs: [ref] } }] };
    expect(() => applyPlans(lib, bad, { addKind, records: RECORDS, materialIds: MATS })).toThrow(/needs a licence record/);
    expect(lib.kinds.length).toBe(0);
    expect(() => applyPlans(lib, { set: 'T', kinds: [{ id: 'unknown_kind', plan: codeKind().plan }] }, { addKind })).toThrow(/give it an add block/);
  });
  it('setProblems finds a missing kind, a wrong number and a kind outside its set', () => {
    const k = codeKind();
    expect(setProblems({ kinds: [k], sets: { T: { size: 1, kinds: ['t_bollard'] } } })).toEqual([]);
    expect(setProblems({ kinds: [k], sets: { T: { size: 2, kinds: ['t_bollard', 'gone'] } } }).join()).toMatch(/gone is not in the library/);
    expect(setProblems({ kinds: [{ ...k, plan: { ...k.plan, n: 3 } }], sets: { T: { size: 1, kinds: ['t_bollard'] } } }).join()).toMatch(/plan.n 3/);
    expect(setProblems({ kinds: [k], sets: { T: { size: 0, kinds: [] } } }).join()).toMatch(/plans for the set but is not listed/);
  });
});

describe('asset_library.mjs plan, plans, check and sheet on a scratch root', () => {
  function scratch() {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'assetplan-'));
    for (const rel of ['harness/data/asset_library.json', 'harness/data/reality_catalog.json', 'harness/data/licence_records.json', 'harness/data/licences/polyhaven_license.txt', 'harness/data/licences/owner_card_vehicles.txt', 'harness/data/licences/cc0_1_0_legalcode.txt', 'harness/data/licences/ambientcg_license.txt', 'harness/requests/assets.json', 'game/data/materials.json', 'harness/design/reference/reality/traffic_signal/add_00.jpg']) {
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
  it('check passes and reports 0 planned sources without a licence record; a changed licence copy fails it', () => {
    const root = scratch();
    let r = run(root, 'check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/set PD-01: 30 kinds, 0 planned sources without a licence record/);
    r = run(root, 'plans', 'PD-01');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/30 kinds: \d+ code_model/);
    fs.appendFileSync(path.join(root, 'harness/data/licences/polyhaven_license.txt'), 'edited\n');
    r = run(root, 'check');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/saved copy harness\/data\/licences\/polyhaven_license.txt changed/);
  });
  it('plan --from adds a set and refuses a CC0 plan with no record; sheet writes a page', () => {
    const root = scratch();
    const f = path.join(root, 'in.json');
    fs.writeFileSync(f, JSON.stringify({ set: 'T1', title: 'test', kinds: [{ id: 't_post', add: { class: 'hard_surface', budget: 'small_prop', materials: ['concrete_precast'], collision: 'capsule' }, plan: { source: 'code_model', licence: CODE_LICENCE, task: 'P2-155', recipe: 'a post', why: 'simple', refs: [{ ...ref, crop: [0.3, 0, 0.7, 0.9] }] } }] }));
    let r = run(root, 'plan', '--from', f, '--by', 'P2-154');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/set T1: 1 kinds planned; 0 planned sources without a licence record/);
    r = run(root, 'sheet', 'T1');
    expect(r.code).toBe(0);
    expect(fs.existsSync(path.join(root, 'harness', 'reports', 'assets', 'T1_sources_1.jpg'))).toBe(true);
    fs.writeFileSync(f, JSON.stringify({ set: 'T2', kinds: [{ id: 't_shrub', add: { class: 'organic', budget: 'shrub', materials: ['foliage'], collision: 'none' }, plan: { ...cc0, licenceRecord: undefined, task: 'P2-155', why: 'organic', refs: [ref] } }] }));
    r = run(root, 'plan', '--from', f);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/refused: .*needs a licence record/);
    expect(readJ(path.join(root, 'harness', 'data', 'asset_library.json')).kinds.some((k) => k.id === 't_shrub')).toBe(false);
  });
});
