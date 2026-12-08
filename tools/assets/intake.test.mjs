// P2-150: the asset intake gate. Pure judgement (intake_lib.mjs) on measurements, then the real path: test models
// written by code (intake_fixtures.mjs) imported through the pinned Godot engine by tools/assets/intake.mjs on a scratch
// HARNESS_ROOT (HARNESS_STATE=local). The real asset library, reports and game/assets are never written.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { findGodot } from '../../harness/bin/godot.mjs';
import { specCheck, kindProblems, withState, deriveState, MADE_LICENCE } from '../../harness/bin/asset_library_lib.mjs';
import { judgeIntake, summarize, collisionOfName, lodOfName, parseMap, sizeRangeFor, licenceCheck, intakeRecord, recordIntake, creditFor, isCcBy, makerCounts, makerOf, isBlockout, CEILING_PIVOT } from './intake_lib.mjs';
import { bollardGlb } from './intake_fixtures.mjs';
import { copyToScratch } from './scratch_root.mjs';

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'intake.mjs');
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const LIB = readJ(path.join(REPO, 'harness', 'data', 'asset_library.json'));
const SIZES = readJ(path.join(REPO, 'harness', 'data', 'asset_sizes.json'));
const MATS = new Set(Object.keys(readJ(path.join(REPO, 'game', 'data', 'materials.json')).materials));
const kindOf = (id) => LIB.kinds.find((k) => k.id === id);
const BOLLARD = kindOf('road_bollard');
const CC0 = { licence: 'CC0-1.0', url: 'https://example.org/cc0/bollard' };

/** A measurement like intake.gd prints: a cylinder bollard per LOD (r 0.1 m, h 0.9 m), 512 px texture. */
function meas({ lods = [64, 40, 24], h = 0.9, scale = 1, material = 'concrete_precast', collision = true, det = 1, front = [0, 0.5, -0.1], y0 = 0, x0 = 0, tex = [512, 512], uvArea = 2.5 } = {}) {
  const mesh = (name, tris) => ({ name, tris, det, min: [(-0.1 + x0) * scale, y0 * scale, -0.1 * scale], max: [(0.1 + x0) * scale, (h + y0) * scale, 0.1 * scale], surfaces: [{ material, tris, worldArea: 0.62 * scale * scale, uvArea, hasUv: true, tex }] });
  return {
    meshes: [...lods.map((t, i) => mesh(`bollard_LOD${i}`, t)), ...(collision ? [mesh('bollard-colonly', 24)] : [])],
    shapes: [], markers: front ? [{ name: 'front', pos: front }] : [],
  };
}
const judge = (m, o = {}) => judgeIntake(o.kind || BOLLARD, m, { meta: o.meta ?? CC0, map: o.map || {}, materialIds: MATS, sizes: SIZES, credits: o.credits ?? null });
const failed = (v) => v.checks.filter((c) => !c.ok).map((c) => c.check);

describe('intake judgement (pure)', () => {
  it('accepts a CC0 bollard inside its spec, and the library spec rule agrees', () => {
    const v = judge(meas());
    expect(v.reasons).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.source).toBe('cc0_library');
    expect(v.checks.map((c) => c.check)).toEqual(['licence', 'lods', 'triangles', 'texel', 'materials', 'collision', 'scale', 'pivot', 'axes', 'base_colour']);
    expect(specCheck({ spec: BOLLARD.spec, measured: v.measured }, MATS).ok).toBe(true);
  });
  it('refuses an over-budget mesh (small prop LOD0 budget 400)', () => {
    const v = judge(meas({ lods: [480, 40, 24] }));
    expect(failed(v)).toEqual(['triangles']);
    expect(v.reasons[0]).toMatch(/LOD0 has 480 triangles, the small_prop budget is 400/);
  });
  it('refuses a wrong scale and names centimetres, 100 times too small and +Z up', () => {
    expect(judge(meas({ scale: 100 })).reasons.join()).toMatch(/height 90 m is outside 0.4 to 1.3 m: it looks authored in centimetres/);
    expect(judge(meas({ scale: 0.01 })).reasons.join()).toMatch(/100 times too small/);
    const zup = meas();
    for (const m of zup.meshes) { m.min = [-0.1, 0, -0.9]; m.max = [0.1, 0.2, 0]; }
    const v = judge(zup);
    expect(v.reasons.join()).toMatch(/looks \+Z up/);
  });
  it('refuses a missing LOD, a gap between levels and a level heavier than the one before', () => {
    expect(judge(meas({ lods: [64] })).reasons.join()).toMatch(/1 LOD level, the spec wants 3/);
    const gap = meas();
    gap.meshes[1].name = 'bollard_LOD2';
    gap.meshes[2].name = 'bollard_LOD3';
    expect(judge(gap).reasons.join()).toMatch(/level 1 is missing/);
    expect(judge(meas({ lods: [64, 80, 24] })).reasons.join()).toMatch(/LOD1 \(80 triangles\) is heavier than LOD0/);
  });
  it('counts a `far` node as the level after the last numbered one, and an unleveled mesh as level 0', () => {
    const m = meas({ lods: [64, 40] });
    m.meshes.push({ ...m.meshes[0], name: 'far', tris: 12 });
    expect(summarize(m).tris).toEqual([64, 40, 12]);
    expect(judge(m).ok).toBe(true);
    expect(lodOfName('body')).toBe(null);
    expect(lodOfName('Body_LOD2')).toBe(2);
  });
  it('refuses a missing licence, a CC0 mesh without its page and a source the class does not allow', () => {
    expect(judge(meas(), { meta: {} }).reasons.join()).toMatch(/licence: no licence recorded/);
    expect(judge(meas(), { meta: { licence: 'CC0-1.0' } }).reasons.join()).toMatch(/needs its source page/);
    expect(licenceCheck(BOLLARD, { licence: 'mine', source: 'owner_upload' }).problems.join()).toMatch(/owner_upload is not allowed for class hard_surface/);
    expect(licenceCheck(kindOf('traffic_hatch'), { licence: 'owner, made in Meshy, commercial use', source: 'owner_upload' }).problems).toEqual([]);
    expect(licenceCheck(BOLLARD, { licence: 'CC-BY-4.0', source: 'cc0_library', url: 'https://x' }).problems.join()).toMatch(/needs licence CC0-1.0/);
  });
  it('maps material slots to library materials, by name or --map, and refuses the rest', () => {
    const v = judge(meas({ material: 'Concrete.001' }));
    expect(v.reasons.join()).toMatch(/material slot "Concrete.001" maps to no library material/);
    expect(judge(meas({ material: 'Concrete.001' }), { map: { 'Concrete.001': 'concrete_precast' } }).ok).toBe(true);
    expect(judge(meas({ material: 'Concrete.001' }), { map: { 'Concrete.001': 'marble_fake' } }).reasons.join()).toMatch(/--map gave marble_fake/);
    expect(judge(meas({ material: '' })).reasons.join()).toMatch(/has no material/);
    expect(() => parseMap('a=b,broken')).toThrow(/slot=library_id/);
    expect(parseMap('Stone=stone_sandstone_red, Metal=metal_painted')).toEqual({ Stone: 'stone_sandstone_red', Metal: 'metal_painted' });
  });
  it('refuses no collision, low texel density, an off-centre pivot, a floating base and a mirrored node', () => {
    expect(failed(judge(meas({ collision: false })))).toEqual(['collision']);
    expect(judge(meas({ tex: [64, 64] })).reasons.join()).toMatch(/texel density \d+ px\/m over level 0, the spec wants 512/);
    expect(judge(meas({ x0: 0.5 })).reasons.join()).toMatch(/pivot: the centre is at x 0.5/);
    expect(judge(meas({ y0: 0.3 })).reasons.join()).toMatch(/pivot: the base is at y 0.3/);
    expect(judge(meas({ det: -1 })).reasons.join()).toMatch(/axes: mirrored/);
    expect(judge(meas({ front: [0, 0.5, 0.1] })).reasons.join()).toMatch(/front faces -Z/);
    expect(judge(meas({ front: null })).warnings.join()).toMatch(/no `front` marker/);
  });
  it('(P2-1011) a ceiling fitting hangs from its mount: top at y 0, centred, the body below', () => {
    const ceil = { ...BOLLARD, spec: { ...BOLLARD.spec, pivot: CEILING_PIVOT } };
    expect(kindOf('cp_colonnade_lamp').spec.pivot).toBe(CEILING_PIVOT);
    const pv = (m) => judge(m, { kind: ceil }).checks.find((c) => c.check === 'pivot');
    expect(pv(meas({ y0: -0.9 })).ok).toBe(true);
    expect(pv(meas()).ok).toBe(false);
    expect(judge(meas(), { kind: ceil }).reasons.join()).toMatch(/pivot: the top is at y 0.9 m, a ceiling fitting/);
    expect(judge(meas({ y0: -0.9, x0: 0.5 }), { kind: ceil }).reasons.join()).toMatch(/the mount's centre/);
  });
  it('reads collision hints and shapes; a texture-less model is procedural', () => {
    expect([collisionOfName('a-colonly'), collisionOfName('a-convcolonly'), collisionOfName('UCX_a'), collisionOfName('COL_b'), collisionOfName('body')]).toEqual(['trimesh', 'convex', 'convex', 'trimesh', null]);
    const m = meas({ collision: false, tex: [] });
    m.shapes.push({ name: 'shape', shape: 'CapsuleShape3D' });
    const v = judge(m);
    expect(v.ok).toBe(true);
    expect(v.measured.collision).toBe('capsule');
    expect(v.measured.texelDensity).toBe('procedural');
  });
  it('never imports a parametric kind; vehicles say the parts spec (P2-115) is not checked yet; leads collide by body', () => {
    const p = judge(meas(), { kind: kindOf('road_kerb') });
    expect(p.ok).toBe(false);
    expect(p.reasons[0]).toMatch(/class: a parametric kind is built from the map data/);
    const car = meas({ lods: [6000, 2000, 500], h: 1.5, material: 'vehicle_body' });
    for (const m of car.meshes) { m.min = [-0.85, 0, -1.8]; m.max = [0.85, 1.5, 1.8]; }
    const v = judge(car, { kind: kindOf('parked_hatch'), meta: { licence: 'owner', source: 'owner_upload' } });
    expect(v.ok).toBe(true);
    expect(v.warnings.join()).toMatch(/parts spec \(P2-115\) has not landed/);
    const lead = meas({ lods: [20000], h: 1.75, material: 'character_lead', collision: false });
    for (const m of lead.meshes) { m.min = [-0.8, 0, -0.15]; m.max = [0.8, 1.75, 0.15]; }
    const lv = judge(lead, { kind: kindOf('char_bittu'), meta: { licence: 'owner', source: 'owner_upload' } });
    expect(failed(lv)).toEqual([]);
  });
  it('size rows: a specific row first, else the loose class row with a warning; none for a parametric kind', () => {
    expect(sizeRangeFor(BOLLARD, SIZES)).toMatchObject({ height: [0.4, 1.3], loose: false });
    expect(sizeRangeFor({ id: 'new_thing', class: 'hard_surface' }, SIZES)).toMatchObject({ loose: true, row: 'class hard_surface' });
    expect(sizeRangeFor({ id: 'x', class: 'parametric' }, SIZES)).toBe(null);
    for (const k of LIB.kinds.filter((x) => x.class !== 'parametric')) expect(sizeRangeFor(k, SIZES)?.loose, k.id).toBe(false);
  });
  it('the intake record passes the library validator; a bad one is refused', () => {
    const v = judge(meas());
    const rec = intakeRecord({ verdict: v, meta: CC0, files: ['game/assets/library/road_bollard/road_bollard.glb'], sha256: 'x', date: '2026-11-18', report: 'harness/reports/intake/road_bollard.json' });
    const lib = { kinds: [structuredClone(BOLLARD)] };
    const k = recordIntake(lib, 'road_bollard', rec);
    expect(k.intake.state).toBe('candidate');
    expect(kindProblems(withState(k, MATS), { materialIds: MATS })).toEqual([]);
    expect(kindProblems(withState({ ...k, intake: { ...rec, state: 'approved_by_me', licence: null } }, MATS), { materialIds: MATS }).join()).toMatch(/intake state approved_by_me.*no licence/);
    expect(() => recordIntake(lib, 'nope', rec)).toThrow(/not in the asset library/);
  });
});

// P2-949 (enforcement E2): the maker classes, the CC-BY credits line and code as blockout only. Pure, well under 5 s.
describe('maker classes (P2-949)', () => {
  const PAGE = 'https://sketchfab.com/3d-models/street-bollard-0123';
  const CREDITS = { lines: [{ id: 'prop_bollard', text: 'Bollard by Someone', licence: 'CC BY 4.0', source: `${PAGE}, https://example.org/other` }] };
  const CCBY = { licence: 'CC-BY-4.0', url: PAGE, author: 'Someone' };
  const verifiedPass = { average: 9, bar: 7.5, pass: true, meets: true, scorer: 'critic', verified: true };

  it('a CC-BY model with its page and a credits.json line passes as sourced_model; without the line it is refused', () => {
    const v = judge(meas(), { meta: CCBY, credits: CREDITS });
    expect(v.reasons).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.source).toBe('sourced_model');
    expect(v.credit).toBe('prop_bollard');
    // the page with a trailing slash still finds its line
    expect(creditFor(`${PAGE}/`, CREDITS)?.id).toBe('prop_bollard');
    const none = judge(meas(), { meta: CCBY, credits: { lines: [] } });
    expect(none.ok).toBe(false);
    expect(none.reasons.join()).toMatch(/licence: a CC-BY model needs its credits line: add a line to game\/data\/credits.json whose source names https:\/\/sketchfab.com/);
    expect(judge(meas(), { meta: CCBY }).ok).toBe(false); // no credits file read: refused
    expect(judge(meas(), { meta: { licence: 'CC-BY-4.0' }, credits: CREDITS }).reasons.join()).toMatch(/needs its source page/);
    // CC-BY-SA and NC are not taken; a CC-BY high baked in Blender needs its line too
    expect(isCcBy('CC-BY-SA-4.0')).toBe(false);
    expect(judge(meas(), { meta: { licence: 'CC-BY-SA-4.0', source: 'sourced_model', url: PAGE }, credits: CREDITS }).reasons.join()).toMatch(/sourced model needs licence CC0-1.0 or CC-BY-4.0/);
    expect(licenceCheck(BOLLARD, { licence: 'CC-BY-4.0', source: 'blender_bake', url: 'https://example.org/scan' }, { credits: CREDITS }).problems.join()).toMatch(/needs its credits line/);
  });

  it('a recipe bake is blender_bake and a Blender mesh blender_model, both the project\'s own work, in the verdict and the library record', () => {
    for (const source of ['blender_bake', 'blender_model']) {
      const meta = { licence: MADE_LICENCE, source };
      const v = judge(meas(), { meta });
      expect(v.reasons).toEqual([]);
      expect(v.source).toBe(source);
      const rec = intakeRecord({ verdict: v, meta, files: ['game/assets/library/road_bollard/road_bollard.glb'], sha256: 'x', date: '2026-12-03', report: 'r.json' });
      const k = recordIntake({ kinds: [structuredClone(BOLLARD)] }, 'road_bollard', rec);
      expect(k.intake).toMatchObject({ source, licence: MADE_LICENCE, state: 'candidate' });
      expect(makerOf(k)).toBe(source);
      expect(kindProblems(withState(k, MATS), { materialIds: MATS })).toEqual([]);
    }
    expect(licenceCheck(BOLLARD, { licence: 'mine', source: 'blender_model' }).problems.join()).toMatch(/carries "own work \(project\)"/);
    // a hero character never takes a Blender bake (owner or AI 3D only)
    expect(licenceCheck({ class: 'hero_character' }, { licence: MADE_LICENCE, source: 'blender_bake' }).problems.join()).toMatch(/not allowed for class hero_character/);
  });

  it('code_model comes in only with --blockout and never reaches approved', () => {
    const code = { licence: 'own code (project)', source: 'code_model' };
    const refused = judge(meas(), { meta: code });
    expect(refused.ok).toBe(false);
    expect(refused.reasons.join()).toMatch(/code_model is blockout only .*pass --blockout/);
    const v = judge(meas(), { meta: { ...code, blockout: true } });
    expect(v.ok).toBe(true);
    expect(v.blockout).toBe(true);
    expect(judge(meas(), { meta: { ...CC0, blockout: true } }).reasons.join()).toMatch(/--blockout is for code models only/);
    const rec = intakeRecord({ verdict: v, meta: { ...code, blockout: true }, files: ['f.glb'], sha256: 'x', date: '2026-12-03', report: 'r.json' });
    expect(rec).toMatchObject({ source: 'code_model', blockout: true, state: 'candidate' });
    const k = recordIntake({ kinds: [structuredClone(BOLLARD)] }, 'road_bollard', rec);
    expect(isBlockout(k)).toBe(true);
    // a verified passing score from the critic still leaves it a candidate
    const scored = { ...k, score: verifiedPass };
    expect(deriveState(scored, MATS).state).toBe('candidate');
    expect(deriveState(scored, MATS).reasons.join()).toMatch(/code_model blockout .* never approved/);
    expect(withState(scored, MATS).state).toBe('candidate');
    expect(kindProblems(withState(scored, MATS), { materialIds: MATS })).toEqual([]);
    // the same score on a blender_bake intake with its look-dev record (P2-950) approves it: the rule is the maker, not the score
    const lookdev = { sheet: 'harness/reports/lookdev/road_bollard__bake/2026-12-03.jpg', date: '2026-12-03', lights: { rig: 'calibrated', ids: ['noon', 'shade', 'dusk', 'lamp'] }, reader: 'harness/reports/lookdev/road_bollard__bake/reader.json', lock: { ok: true, bar: 'common', rows: 0, blocking: 0, checked: '2026-12-03' } };
    const baked = { ...recordIntake({ kinds: [structuredClone(BOLLARD)] }, 'road_bollard', { ...rec, source: 'blender_bake', licence: MADE_LICENCE, blockout: undefined }), score: verifiedPass };
    expect(deriveState({ ...baked, lookdev }, MATS).state).toBe('approved');
    expect(deriveState(baked, MATS).reasons.join()).toMatch(/no look-dev record/);
    // a hand-written approved code_model record or a stored approved state is refused by the validator
    expect(kindProblems({ ...withState(scored, MATS), intake: { ...rec, state: 'approved' } }, { materialIds: MATS }).join()).toMatch(/code_model is blockout only and can never be approved/);
    expect(kindProblems({ ...withState(scored, MATS), state: 'approved' }, { materialIds: MATS }).join()).toMatch(/state approved but the evidence gives candidate/);
  });

  it('counts the kinds by maker class, the intake\'s source first', () => {
    const lib = { kinds: [
      { id: 'a', source: 'code_model' },
      { id: 'b', source: 'code_model', intake: { source: 'blender_bake' } },
      { id: 'c', source: 'none', intake: { source: 'sourced_model' } },
      { id: 'd', source: 'code_model', intake: { source: 'code_model', blockout: true } },
      { id: 'e', source: 'code_parametric' },
    ] };
    const c = makerCounts(lib);
    expect(c.total).toBe(5);
    expect(c.byMaker).toMatchObject({ code_model: 2, blender_bake: 1, sourced_model: 1, blender_model: 0, code_parametric: 1 });
    expect(c.blockout).toBe(1);
    expect(c.new).toBe(2);
    // the real library: every kind counted once
    const real = makerCounts(LIB);
    expect(Object.values(real.byMaker).reduce((a, n) => a + n, 0)).toBe(LIB.kinds.length);
  });

  it('intake.mjs counts prints the count by maker class; a wrong flag prints the usage and exits 2', () => {
    const r = spawnSync(process.execPath, [CLI, 'counts', '--json'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    const c = JSON.parse(r.stdout);
    expect(c.total).toBe(LIB.kinds.length);
    expect(Object.keys(c.byMaker)).toEqual(expect.arrayContaining(['sourced_model', 'blender_model', 'blender_bake', 'code_model']));
    const text = spawnSync(process.execPath, [CLI, 'counts'], { encoding: 'utf8' });
    expect(text.stdout).toMatch(/maker classes over \d+ kinds[\s\S]*blender_bake\s+\d+[\s\S]*blockout\s+\d+/);
    const bad = spawnSync(process.execPath, [CLI, 'counts', '--jsn'], { encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/unknown --jsn[\s\S]*usage: node tools\/assets\/intake.mjs/);
  });
});

const haveGodot = !!findGodot().path;

describe.skipIf(!haveGodot)('intake.mjs through Godot on a scratch root', () => {
  let root;
  let dir;
  const realLib = path.join(REPO, 'harness', 'data', 'asset_library.json');
  const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const before = hash(realLib);
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8', timeout: 120000 });
  const model = async (name, opts) => { const f = path.join(dir, name); fs.writeFileSync(f, await bollardGlb(opts)); return f; };
  const report = (id) => readJ(path.join(root, 'harness', 'reports', 'intake', `${id}.json`));
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-intake-root-'));
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-intake-models-'));
    // P2-154: asset_library.mjs check also reads the licence records, their saved pages and the cards
    copyToScratch(REPO, root, ['harness/data/asset_library.json', 'harness/data/asset_sizes.json', 'game/data/materials.json', 'harness/kit.config.json', 'harness/data/licence_records.json', 'harness/data/licences/polyhaven_license.txt', 'harness/data/licences/cc0_1_0_legalcode.txt', 'harness/data/licences/owner_card_vehicles.txt', 'harness/data/licences/ambientcg_license.txt', 'harness/requests/assets.json']); // P2-1007: also the look-dev files the library points at
  });
  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
    expect(hash(realLib)).toBe(before);
  });

  it('accepts the CC0 test bollard: copies it as a candidate, records it in the library, writes the report', async () => {
    const r = run(await model('bollard.glb'), '--kind', 'road_bollard', '--licence', CC0.licence, '--url', CC0.url);
    expect(r.stdout).toMatch(/PASS road_bollard: candidate/);
    expect(r.status).toBe(0);
    const rep = report('road_bollard');
    expect(rep).toMatchObject({ ok: true, state: 'candidate', licence: 'CC0-1.0', source: 'cc0_library' });
    expect(rep.measured.tris).toEqual([64, 40, 24]);
    expect(rep.measured.texelDensity).toBeGreaterThan(900);
    expect(rep.summary.size.height).toBeCloseTo(0.9, 3);
    const out = path.join(root, 'game', 'assets', 'library', 'road_bollard');
    expect(fs.existsSync(path.join(out, 'road_bollard.glb'))).toBe(true);
    expect(readJ(path.join(out, 'asset.json'))).toMatchObject({ kind: 'road_bollard', state: 'candidate', licence: 'CC0-1.0' });
    const k = readJ(path.join(root, 'harness', 'data', 'asset_library.json')).kinds.find((x) => x.id === 'road_bollard');
    expect(k.intake).toMatchObject({ state: 'candidate', source: 'cc0_library' });
    // the library is still valid; the kind's own state is not lifted by the intake (approved only when judged in place),
    // and a new model loses "approved before look-dev" (P2-950): it waits at candidate for its look-dev sheet
    const chk = spawnSync(process.execPath, [path.join(REPO, 'harness', 'bin', 'asset_library.mjs'), 'check'], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
    expect(chk.stdout).toMatch(/\nok\n?$/);
    expect(k.state).toBe('candidate');
    expect(k.stateReason.join()).toMatch(/no look-dev record/);
  });
  it('refuses an over-budget mesh, a wrong scale, a missing LOD and a missing licence, each with its reason', async () => {
    const cases = [
      [await model('heavy.glb', { lod0: 120 }), ['--licence', CC0.licence, '--url', CC0.url], /triangles: LOD0 has 480 triangles, the small_prop budget is 400/],
      [await model('cm.glb', { scale: 100 }), ['--licence', CC0.licence, '--url', CC0.url], /scale: height 90 m is outside 0.4 to 1.3 m: it looks authored in centimetres/],
      [await model('onelod.glb', { lods: 1 }), ['--licence', CC0.licence, '--url', CC0.url], /lods: 1 LOD level, the spec wants 3/],
      [await model('nolic.glb'), [], /licence: no licence recorded/],
    ];
    for (const [file, flags, why] of cases) {
      const r = run(file, '--kind', 'road_bollard', ...flags, '--dry');
      expect(r.status, r.stdout).toBe(1);
      expect(r.stdout).toMatch(/REFUSED road_bollard/);
      const rep = report('road_bollard');
      expect(rep.ok).toBe(false);
      expect(rep.reasons.join('\n')).toMatch(why);
      expect(rep.wrote).toBe(null);
    }
  });
  it('the Props page shows the last intake report and the kept candidate', async () => {
    const { propsData } = await import('../../harness/bin/propsapi.mjs');
    const d = propsData(root);
    const row = d.rows.find((x) => x.id === 'road_bollard');
    expect(row.intake.ok).toBe(false); // the last run was the refused licence case
    expect(row.intake.reasons.join()).toMatch(/no licence recorded/);
    expect(row.intake.candidate.files[0]).toBe('game/assets/library/road_bollard/road_bollard.glb');
    // (P2-155: the library now holds the golden street candidates too, so the counts are at least these)
    expect(d.intake.reports).toBeGreaterThanOrEqual(1);
    expect(d.intake.refused).toBeGreaterThanOrEqual(1);
    expect(d.intake.candidates).toBeGreaterThanOrEqual(1);
  });
  it('P2-949: a CC-BY model passes with its credits.json line and is refused without it; code_model needs --blockout', async () => {
    const page = 'https://sketchfab.com/3d-models/test-bollard-p2949';
    const credits = path.join(root, 'game', 'data', 'credits.json');
    fs.mkdirSync(path.dirname(credits), { recursive: true });
    fs.writeFileSync(credits, JSON.stringify({ lines: [] }));
    const f = await model('ccby.glb');
    const no = run(f, '--kind', 'road_bollard', '--licence', 'CC-BY-4.0', '--url', page, '--dry');
    expect(no.status, no.stdout).toBe(1);
    expect(report('road_bollard').reasons.join()).toMatch(/needs its credits line/);
    fs.writeFileSync(credits, JSON.stringify({ lines: [{ id: 'test_bollard', text: 'Bollard by Someone', licence: 'CC BY 4.0', source: page }] }));
    const yes = run(f, '--kind', 'road_bollard', '--licence', 'CC-BY-4.0', '--url', page, '--dry');
    expect(yes.status, yes.stdout).toBe(0);
    expect(report('road_bollard')).toMatchObject({ ok: true, source: 'sourced_model', credit: 'test_bollard' });
    const code = run(f, '--kind', 'road_bollard', '--licence', 'own code (project)', '--source', 'code_model', '--dry');
    expect(code.status).toBe(1);
    expect(code.stdout).toMatch(/code_model is blockout only/);
    const block = run(f, '--kind', 'road_bollard', '--licence', 'own code (project)', '--source', 'code_model', '--blockout');
    expect(block.status, block.stdout).toBe(0);
    const k = readJ(path.join(root, 'harness', 'data', 'asset_library.json')).kinds.find((x) => x.id === 'road_bollard');
    expect(k.intake).toMatchObject({ source: 'code_model', blockout: true, state: 'candidate' });
    // the kind was approved by a critic score; a blockout record takes it back to candidate at once
    expect(k.state).toBe('candidate');
    const chk = spawnSync(process.execPath, [path.join(REPO, 'harness', 'bin', 'asset_library.mjs'), 'check'], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
    expect(chk.stdout).toMatch(/\nok\n?$/);
  });
  it('a wrong flag prints the usage and exits 2; --help exits 0; an unknown kind or a missing file is refused', async () => {
    const f = await model('b2.glb');
    const bad = run(f, '--kind', 'road_bollard', '--licnce', 'CC0-1.0');
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/unknown --licnce[\s\S]*usage: node tools\/assets\/intake.mjs/);
    expect(run('--help').status).toBe(0);
    expect(run(f).stdout).toMatch(/--kind is required/);
    expect(run(f, '--kind', 'no_such_kind', '--licence', 'CC0-1.0').status).toBe(1);
    expect(run(path.join(dir, 'missing.glb'), '--kind', 'road_bollard').status).toBe(2);
  });
});
