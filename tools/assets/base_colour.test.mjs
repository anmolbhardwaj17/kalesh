// P2-827: the base colour range check of the asset intake. Pure judgement (base_colour_lib.mjs, intake_lib.mjs
// judgeIntake's base_colour row) on measurements like intake.gd prints, the library audit on a fake measurer, then the
// real path: a test model at 20 sRGB imported through the pinned Godot engine by tools/assets/intake.mjs on a scratch
// HARNESS_ROOT (HARNESS_STATE=local), refused, then passed once the exceptions file lists it. Nothing real is written.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { findGodot } from '../../harness/bin/godot.mjs';
import { judgeIntake } from './intake_lib.mjs';
import { RANGE, CHECK_FROM, lumaLevel, toLinear, hexRgb, texturePixels, slotRange, measureRanges, rangeProblems, judgeBaseColour, colourMode, exceptionFor, exceptionsProblems, materialToneRows, rangeLine } from './base_colour_lib.mjs';
import { auditLibrary, auditText } from './base_colour_audit.mjs';
import { bollardGlb } from './intake_fixtures.mjs';
import { copyToScratch } from './scratch_root.mjs';

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'intake.mjs');
const readJ = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const LIB = readJ(path.join(REPO, 'harness', 'data', 'asset_library.json'));
const SIZES = readJ(path.join(REPO, 'harness', 'data', 'asset_sizes.json'));
const MATERIALS = readJ(path.join(REPO, 'game', 'data', 'materials.json')).materials;
const MATS = new Set(Object.keys(MATERIALS));
const BOLLARD = LIB.kinds.find((k) => k.id === 'road_bollard');
const CC0 = { licence: 'CC0-1.0', url: 'https://example.org/cc0/bollard' };
const grey = (level) => [level / 255, level / 255, level / 255];
const hex2 = (n) => n.toString(16).padStart(2, '0');

/** One surface's colour as intake.gd prints it. */
const colour = ({ albedo = [1, 1, 1], vc = [], vcAlbedo = false, tex = '', metallic = 0 } = {}) => ({ albedo, metallic, vcAlbedo, vc, vcCount: vc.reduce((a, [, n]) => a + n, 0), tex, texSide: [] });
/** A bollard measurement (as intake.test.mjs builds it) whose surfaces carry `col` on material `material`. */
function meas(material, col) {
  const mesh = (name, tris) => ({ name, tris, det: 1, min: [-0.1, 0, -0.1], max: [0.1, 0.9, 0.1], surfaces: [{ material, tris, worldArea: 0.62, uvArea: 2.5, hasUv: true, tex: [512, 512], colour: col }] });
  return { meshes: [mesh('bollard_LOD0', 64), mesh('bollard_LOD1', 40), mesh('bollard_LOD2', 24), mesh('bollard-colonly', 24)], shapes: [], markers: [{ name: 'front', pos: [0, 0.5, -0.1] }] };
}
const judge = (m, o = {}) => judgeIntake(o.kind || BOLLARD, m, { meta: o.meta ?? CC0, materialIds: MATS, sizes: SIZES, materials: MATERIALS, exceptions: o.exceptions || [] });
const NEW_KIND = { ...BOLLARD, intake: undefined };

describe('base colour levels (pure)', () => {
  it('a grey keeps its sRGB level; luminance weights green over blue', () => {
    for (const v of [0, 20, 30, 128, 240, 255]) expect(lumaLevel(toLinear(grey(v)))).toBeCloseTo(v, 0);
    expect(lumaLevel(toLinear(hexRgb('#00ff00')))).toBeGreaterThan(lumaLevel(toLinear(hexRgb('#0000ff'))));
    expect(hexRgb(0x1e1e1e)).toEqual(grey(30));
  });
  it('texture pixels skip cut-out alpha and the judge takes the 1st to 99th percentile', () => {
    const px = (lv, a = 255) => `${hex2(lv).repeat(3)}${hex2(a)}`;
    expect(texturePixels(px(100) + px(0, 0)).length).toBe(1);
    // 198 pixels at 120 plus one at 5 and one at 252: min and max are named, the judged ends are the percentiles
    const tex = px(5) + px(120).repeat(198) + px(252);
    const r = slotRange('print_sign', 'print_sign', [{ colour: colour({ tex }) }], MATERIALS.print_sign);
    expect(r).toMatchObject({ from: 'file', texture: true, low: 120, high: 120 });
    expect(r.min).toBeCloseTo(5, 0);
    expect(r.max).toBeCloseTo(252, 0);
    expect(rangeProblems(r)).toEqual([]);
  });
  it('a library surface slot is judged on its tone times the vertex colour; tone2 times it only where it is the same stuff', () => {
    // metal_painted: tone white with use_color, tone2 the primer (painted metal: not tinted)
    const paint = slotRange('metal_painted', 'metal_painted', [{ colour: colour({ vc: [[0x141414, 10], [0x808080, 5]], vcAlbedo: true }) }], MATERIALS.metal_painted);
    expect(paint.from).toBe('tone');
    expect(paint.low).toBeCloseTo(20, 0);
    expect(rangeProblems(paint).join()).toMatch(/darkest 20 sRGB is under 30/);
    // concrete_precast has no use_color: its tones decide, whatever the vertex colour
    const conc = slotRange('concrete_precast', 'concrete_precast', [{ colour: colour({ vc: [[0x000000, 4]] }) }], MATERIALS.concrete_precast);
    expect(conc.low).toBeGreaterThan(90);
    expect(rangeProblems(conc)).toEqual([]);
  });
  it('emitters and glass are not judged; bare metal only on its low end', () => {
    expect(slotRange('emit_glow', 'emit_glow', [{ colour: colour() }], MATERIALS.emit_glow).from).toBe('exempt');
    expect(slotRange('kit_glass', 'kit_glass', [{ colour: colour() }], MATERIALS.kit_glass).from).toBe('exempt');
    const chrome = slotRange('own_chrome', 'own_chrome', [{ colour: colour({ albedo: grey(250), metallic: 1 }) }], null);
    expect(chrome.metal).toBe(true);
    expect(rangeProblems(chrome)).toEqual([]);
    expect(rangeProblems(slotRange('own_white', 'own_white', [{ colour: colour({ albedo: grey(250) }) }], null)).join()).toMatch(/brightest 250 sRGB is over 240/);
  });
  it('collision meshes are left out; --map names the library id of a slot', () => {
    const m = meas('Paint', colour({ albedo: grey(20) }));
    const r = measureRanges(m, { map: { Paint: 'print_sign' }, materials: MATERIALS });
    expect(r.length).toBe(1);
    expect(r[0]).toMatchObject({ slot: 'Paint', id: 'print_sign' });
    expect(rangeLine(r[0])).toMatch(/^Paint\s+20 to 20 sRGB/);
  });
});

describe('intake judgement of the base colour (P2-827)', () => {
  it('prints min and max per material in the row, and refuses a new asset at 20 sRGB', () => {
    const v = judge(meas('print_sign', colour({ albedo: grey(20) })), { kind: NEW_KIND });
    expect(v.ok).toBe(false);
    const row = v.checks.find((c) => c.check === 'base_colour');
    expect(row.ok).toBe(false);
    expect(row.value[0]).toMatchObject({ slot: 'print_sign', from: 'file' });
    expect(row.value[0].min).toBeCloseTo(20, 0);
    expect(row.value[0].max).toBeCloseTo(20, 0);
    expect(v.reasons.join()).toMatch(/base_colour: slot print_sign: base colour darkest 20 sRGB is under 30; base colours come from measurement or scans/);
    expect(v.baseColour[0]).toMatchObject({ slot: 'print_sign' });
  });
  it('passes the same asset once the exceptions list names its kind and slot with a reason; a reasonless entry is not honoured', () => {
    const m = meas('print_sign', colour({ albedo: grey(20) }));
    const ok = judge(m, { kind: NEW_KIND, exceptions: [{ kind: 'road_bollard', slot: 'print_sign', reason: 'measured black enamel', by: 'P2-827' }] });
    expect(ok.ok, ok.reasons.join()).toBe(true);
    expect(ok.warnings.join()).toMatch(/excepted: measured black enamel/);
    const star = judge(m, { kind: NEW_KIND, exceptions: [{ kind: 'road_bollard', slot: '*', reason: 'test' }] });
    expect(star.ok).toBe(true);
    expect(judge(m, { kind: NEW_KIND, exceptions: [{ kind: 'road_bollard', slot: 'print_sign', reason: ' ' }] }).ok).toBe(false);
    expect(judge(m, { kind: NEW_KIND, exceptions: [{ kind: 'other_kind', slot: 'print_sign', reason: 'x' }] }).ok).toBe(false);
    expect(exceptionsProblems({ exceptions: [{ kind: 'a', slot: 'b' }] }).join()).toMatch(/no reason, so it is not honoured/);
    expect(exceptionsProblems({})).toEqual(['base_colour_exceptions.json needs an `exceptions` array']);
    expect(exceptionFor('a', { slot: 's', id: 's' }, [{ kind: 'a', slot: 's', reason: 'r' }]).reason).toBe('r');
  });
  it('an existing asset and a code blockout are reported, never refused; a new maker class for an old kind is new', () => {
    const m = meas('print_sign', colour({ albedo: grey(20) }));
    const old = { ...BOLLARD, intake: { source: 'cc0_library', date: '2026-11-20T00:00:00.000Z' } };
    expect(colourMode(old, { source: 'cc0_library' }).refuse).toBe(false);
    const re = judge(m, { kind: old });
    expect(re.ok, re.reasons.join()).toBe(true);
    expect(re.warnings.join()).toMatch(/darkest 20 sRGB is under 30 \(an existing asset/);
    expect(colourMode(old, { source: 'blender_bake' }).refuse).toBe(true);
    expect(colourMode({ ...old, intake: { source: 'cc0_library', date: CHECK_FROM } }, { source: 'cc0_library' }).refuse).toBe(true);
    const block = judge(m, { kind: NEW_KIND, meta: { licence: 'own code (project)', source: 'code_model', blockout: true } });
    expect(block.ok, block.reasons.join()).toBe(true);
    expect(block.warnings.join()).toMatch(/a code blockout: reported/);
    expect(judgeBaseColour('x', [], {}).ok).toBe(true);
  });
  it('a model in range passes; a measurement with no colour is noted, not refused', () => {
    expect(judge(meas('print_sign', colour({ albedo: grey(128) })), { kind: NEW_KIND }).ok).toBe(true);
    const bare = meas('print_sign', undefined);
    const v = judge(bare, { kind: NEW_KIND });
    expect(v.ok).toBe(true);
    expect(v.warnings.join()).toMatch(/base colour: not measured/);
  });
});

describe('library audit (P2-827)', () => {
  it('counts and names the models and material tones outside the range, and never refuses', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-bc-audit-'));
    try {
      for (const id of ['dark_one', 'fine_one', 'no_glb']) fs.mkdirSync(path.join(dir, id));
      fs.writeFileSync(path.join(dir, 'dark_one', 'dark_one.glb'), 'x');
      fs.writeFileSync(path.join(dir, 'fine_one', 'fine_one.glb'), 'x');
      const measure = async (f) => meas('print_sign', colour({ albedo: grey(f.includes('dark_one') ? 12 : 128) }));
      const materials = { ...MATERIALS, test_soot: { class: 'paint', surface: { kind: 4, tone: '#0a0a0a', tone2: '#5a4334' } } };
      const rep = await auditLibrary({ lib: LIB, dir, measure, materials, exceptions: [], date: 'D' });
      expect(rep.range).toEqual(RANGE);
      expect(rep.models).toMatchObject({ count: 2, outside: 1, ids: ['dark_one'] });
      expect(rep.materialTones.ids).toEqual(['test_soot']);
      expect(rep.rows.find((r) => r.id === 'dark_one').outside.join()).toMatch(/darkest 12 sRGB is under 30$/);
      expect(auditText(rep)).toMatch(/1 of 2 library models outside, 1 of \d+ library material tones outside/);
      // the real library tones are all inside today (the audit of 2026-12-03)
      expect(materialToneRows(MATERIALS).filter((t) => t.problems.length)).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

const haveGodot = !!findGodot().path;

describe.skipIf(!haveGodot)('intake.mjs base colour through Godot on a scratch root', () => {
  let root;
  let dir;
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8', timeout: 120000 });
  beforeAll(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-bc-root-'));
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kalesh-bc-models-'));
    copyToScratch(REPO, root, ['harness/data/asset_library.json', 'harness/data/asset_sizes.json', 'game/data/materials.json', 'harness/kit.config.json']); // P2-1007: also the look-dev files the library points at
  });
  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('prints the slot\'s min and max, refuses a test asset at 20 sRGB, and passes it once it is on the exceptions list', async () => {
    const f = path.join(dir, 'dark.glb');
    // a print_sign slot draws the model's own colour: base colour factor 20 sRGB (linear in the file), no texture
    fs.writeFileSync(f, await bollardGlb({ material: 'print_sign', texture: false, color: toLinear(grey(20)) }));
    const no = run(f, '--kind', 'road_bollard', '--licence', CC0.licence, '--url', CC0.url, '--dry');
    expect(no.status, no.stdout).toBe(1);
    expect(no.stdout).toMatch(/FAIL base_colour 1 slot\(s\)\n\s+print_sign\s+20 to 20 sRGB/);
    expect(no.stdout).toMatch(/base colour darkest 20 sRGB is under 30/);
    const rep = readJ(path.join(root, 'harness', 'reports', 'intake', 'road_bollard.json'));
    expect(rep.baseColour).toEqual([{ slot: 'print_sign', min: 20, max: 20, low: 20, high: 20 }]);
    fs.writeFileSync(path.join(root, 'harness', 'data', 'base_colour_exceptions.json'), JSON.stringify({ exceptions: [{ kind: 'road_bollard', slot: 'print_sign', reason: 'test: a measured black enamel', by: 'P2-827', date: '2026-12-03' }] }));
    const yes = run(f, '--kind', 'road_bollard', '--licence', CC0.licence, '--url', CC0.url, '--dry');
    expect(yes.status, yes.stdout).toBe(0);
    expect(yes.stdout).toMatch(/ok {3}base_colour[\s\S]*excepted: test: a measured black enamel/);
  });
  it('audit writes harness/reports/lookdev/base_colour_audit.json with the count and ids outside', async () => {
    const lib = path.join(root, 'game', 'assets', 'library');
    for (const [id, lv] of [['dark_kind', 15], ['fine_kind', 128]]) {
      fs.mkdirSync(path.join(lib, id), { recursive: true });
      fs.writeFileSync(path.join(lib, id, `${id}.glb`), await bollardGlb({ material: 'print_sign', texture: false, color: toLinear(grey(lv)) }));
    }
    const r = run('audit');
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/1 of 2 library models outside/);
    const rep = readJ(path.join(root, 'harness', 'reports', 'lookdev', 'base_colour_audit.json'));
    expect(rep.models).toMatchObject({ count: 2, outside: 1, ids: ['dark_kind'] });
    expect(run('audit', '--bogus').status).toBe(2);
  });
});

describe('(P2-1056) a tiling slot of a Blender-made model', () => {
  it('is judged on its glb base colour (the set mean), not the library tone', () => {
    const measure = { meshes: [{ name: 'k_LOD0', surfaces: [{ material: 'kit_metal', colour: { albedo: [0.17, 0.18, 0.17] } }] }] };
    const materials = { kit_metal: { surface: { kind: 4, tone: '#ffffff', use_color: 1 } } };
    const asTone = measureRanges(measure, { materials, own: true });
    expect(asTone[0].from).toBe('tone');
    expect(asTone[0].high).toBeGreaterThan(240);
    const tiled = measureRanges(measure, { materials, own: true, tiling: { kit_metal: { set: 'sheet_corrugated' } } });
    expect(tiled[0].from).toBe('tiling');
    expect(tiled[0].high).toBeLessThan(240);
    expect(tiled[0].low).toBeGreaterThan(30);
  });
});
