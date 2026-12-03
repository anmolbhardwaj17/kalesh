// The world status sheet (P2-956): buildStatus on a plain fixture, the judged-check cap, the Markdown, and the CLI on a
// scratch repo (loadInputs reads every input file; nothing of the real repo is read or written).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINES, blockSamples, buildStatus, statusMarkdown, worldTile } from './worldstatus_lib.mjs';
import { main } from './worldstatus.mjs';
import { worldData } from './worldapi.mjs';

const OFFSET = [621.6, 467.2];
const ALL = ['road', 'kerb', 'footpath', 'marking'];

function fixture(over = {}) {
  return {
    tileSize: 250, offset: OFFSET,
    blocks: [
      { id: 'AA-01', district: 'AA', name: 'The lanes', reach: 'A', tiles: ['0_0'], anchor: 'a clock tower', interiors: 'a tea shop', uses: 'M01, M02. Chain 1.' },
      { id: 'BB-01', district: 'BB', name: 'The park', reach: 'B', tiles: ['4_0'], anchor: '', interiors: '', uses: '' },
    ],
    districts: { AA: 'Alpha', BB: 'Beta' },
    blockFamily: { 'AA-01': 'K1', 'BB-01': 'open' },
    families: { K1: { name: 'Shop house', kit: { state: 'blockout' }, roof: { type: 'parapet_terrace', parts: ['tank'] }, pieces: [{ slot: 'gf_shop', id: 'k1_shop' }, { slot: 'parapet', id: 'k1_parapet' }], sub_kits_later: ['the clock lanes (AA-01)', 'elsewhere (ZZ-09)'] } },
    zoneState: { 'AA-01': 'blockout' },
    // block 0_0 covers world x 621.6 to 871.6 and z 467.2 to 717.2: world tiles 2_1 (3 samples), 3_1 (2), 2_2 (12), 3_2 (8)
    tiles: {
      '2_1': { set: 'frame', buildings: 0, lanes: 0, materials: [] },
      '3_1': { set: 'frame', buildings: 0, lanes: 0, materials: [] },
      '2_2': { set: 'pilot', buildings: 12, lanes: 4, materials: ['ground', ...ALL] },
      '3_2': { set: 'rim', buildings: 3, lanes: 2, materials: ['ground', 'road', 'kerb'] },
      '6_1': { set: 'frame', buildings: 0, lanes: 0, materials: [] },
    },
    props: {
      '2_2': [{ kind: 'bin_code', x: 700, z: 600, src: 'dress' }, { kind: 'bench_ok', x: 710, z: 600, src: 'dress' }, { kind: 'hatch', x: 720, z: 610, src: 'plots' }],
      '3_2': [{ kind: 'bin_code', x: 2000, z: 600, src: 'dress' }],
    },
    layers: ['2_2'],
    traffic: [{ centre_km: [0.125, -0.125], radius: 400 }],
    people: [{ bounds_km: [[0, -0.25], [0.1, 0]] }],
    fixedViews: [{ zone: 'AA-01', name: 'aa_eye', x: 705, z: 605, h: 1.7 }, { zone: 'AA-01', name: 'aa_top', x: 705, z: 605, h: 300 }],
    views: { 'AA-01': 2 },
    library: {
      kinds: { bin_code: { maker: 'code_model', locked: false }, bench_ok: { maker: 'blender_model', locked: true }, k1_shop: { maker: 'blender_model', locked: true } },
      lockedCount: 2, beforeCount: 0, total: 3, byMaker: { code_model: 1, blender_model: 2 },
    },
    checks: { districts: {} },
    ...over,
  };
}

describe('worldstatus', () => {
  it('samples a block tile on a 50 m grid in world metres and game km', () => {
    const s = blockSamples(['0_0'], OFFSET);
    expect(s).toHaveLength(25);
    expect(s[0]).toEqual({ x: 646.6, z: 492.2, km: [0.025, -0.025] });
    const ids = s.map((p) => worldTile(p.x, p.z));
    expect(Object.fromEntries(['2_1', '3_1', '2_2', '3_2'].map((id) => [id, ids.filter((i) => i === id).length]))).toEqual({ '2_1': 3, '3_1': 2, '2_2': 12, '3_2': 8 });
  });

  it('answers the 12 lines per block from the data, with the four numbers', () => {
    const t0 = Date.now();
    const s = buildStatus(fixture());
    const a = s.blocks.find((r) => r.id === 'AA-01');
    expect(a.builtShare).toBe(0.8);
    expect(a.family).toBe('K1');
    const st = (n) => a.lines[n].status;
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(st)).toEqual(['part', 'part', 'part', 'part', 'part', 'yes', 'part', 'check', 'check', 'part', 'check', 'yes']);
    expect(a.lines[2].why).toContain('1 of 1 front pieces locked');
    expect(a.lines[3].why).toContain('0 of 2 roof pieces locked; code roof modules on 1 of 4 tiles');
    expect(a.lines[4].why).toContain('1 of 2 road tiles');
    expect(a.lines[6].why).toContain('1 parked');
    expect(a.refinement.generic.join(' ')).toContain('code shells stand in for the K1 kit');
    expect(a.refinement.exact).toEqual(['anchor: a clock tower', 'interiors: a tea shop', 'missions: M01, M02', 'sub kit: the clock lanes (AA-01)', 'zone study: 2 fixed views']);
    const b = s.blocks.find((r) => r.id === 'BB-01');
    expect([1, 2, 3, 4].map((n) => b.lines[n].status)).toEqual(['na', 'na', 'na', 'na']);
    expect(b.lines[10].status).toBe('no');
    expect(s.districts.map((d) => [d.id, d.name, d.common])).toEqual([['AA', 'Alpha', false], ['BB', 'Beta', false]]);
    // the four step-end numbers: the top view is not a fixed eye view; only the code kind within 30 m counts
    expect(s.numbers).toEqual({ lockedAssets: 2, codeKindsNearViews: 2, tilesWithBuildings: 2, tilesTotal: 5, districtsCommon: 0, districtsTotal: 2 });
    expect(s.detail.codeNear).toEqual([{ kind: 'bin_code', views: 1 }, { kind: 'hatch', views: 1 }]);
    expect(s.numbersLine).toBe('step-end: assets locked on look-dev 2 | code kinds inside 30 m of the fixed views 2 | tiles with buildings 2 of 5 | districts at common level 0 of 2');
    expect(LINES).toHaveLength(12);
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  it('a judged district check answers lines 8, 9 and 11 and caps a data line, never lifts it', () => {
    const checks = { districts: { AA: { date: '2026-12-20', lines: { 8: { status: 'yes', note: 'lit' }, 4: { status: 'yes' }, 1: { status: 'no', note: 'grey boxes seen' } } } } };
    const a = buildStatus(fixture({ checks })).blocks.find((r) => r.id === 'AA-01');
    expect(a.lines[8]).toEqual({ status: 'yes', why: 'checked 2026-12-20: lit' });
    expect(a.lines[4].status).toBe('part');
    expect(a.lines[1].status).toBe('no');
    expect(a.lines[1].why).toContain('grey boxes seen');
  });

  it('a district is at common level only when every block meets every line', () => {
    const lines = Object.fromEntries(LINES.map((l) => [l.n, { status: 'yes' }]));
    const inp = fixture({
      blocks: [{ id: 'BB-01', district: 'BB', name: 'The park', tiles: ['4_0'], anchor: 'a lake' }],
      tiles: { '6_1': { set: 'frame', buildings: 0, lanes: 0, materials: [] }, '6_2': { set: 'frame', buildings: 0, lanes: 0, materials: [] } },
      props: { '6_2': [{ kind: 'bench_ok', x: 1650, z: 600, src: 'plots' }] },
      people: [{ bounds_km: [0.9, -0.3, 1.3, 0.1] }],
      checks: { districts: { BB: { date: '2026-12-21', lines } } },
    });
    const s = buildStatus(inp);
    expect(s.blocks[0].met).toBe(12);
    expect(s.numbers.districtsCommon).toBe(1);
    expect(statusMarkdown(s)).toContain('| BB Beta | 1 | yes |');
  });

  it('the CLI writes status.json and status.md from a scratch repo, and the World page reads them', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'worldstatus-'));
    const put = (rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };
    put('harness/design/map/block_sheet.json', { blocks: fixture().blocks });
    put('harness/data/zones.json', { zones: [{ id: 'AA-01', state: 'blockout' }], districtZones: { 'AA/AA-01': { id: 'AA/AA-01', block: 'AA-01' }, 'BB/BB-01': { id: 'BB/BB-01', block: 'BB-01' } } });
    put('harness/data/areas/families.json', { families: fixture().families, zones: { 'AA/AA-01': 'K1', 'BB/BB-01': 'open' } });
    put('harness/data/districts.json', { bible: { districts: { AA: { name: 'Alpha' }, BB: { name: 'Beta' } } } });
    put('game/world/tiles_city/index.json', { size: 250, offset: OFFSET, tiles: [{ id: '2_2', set: 'pilot' }, { id: '3_2', set: 'frame' }] });
    put('game/world/tiles/index.json', { tiles: [{ id: '2_2', origin: [500, 0, 500], buildings: 7, lanes: 3, materials: ALL }] });
    put('game/world/tiles_frame/index.json', { tiles: [{ id: '2_2', origin: [500, 0, 500], buildings: 7, lanes: 3, materials: ALL }, { id: '3_2', origin: [750, 0, 500], buildings: 0, lanes: 1, materials: ['road'] }] });
    put('game/world/tiles/dress/2_2.json', { d: [['bin_code', 200, 0, 100, 0, 1]] });
    put('game/data/layers/tiles/2_2.json', { instances: 3 });
    put('harness/data/zone_views.json', { _format: 'x', 'AA-01': { views: [['aa_eye', 705, 605, 90, 1.7]] } });
    put('harness/data/asset_library.json', { kinds: [{ id: 'bin_code', source: 'code_model', state: 'approved' }] });
    const out = path.join(root, 'out');
    const logs = [];
    const log = console.log;
    console.log = (m) => logs.push(m);
    try { expect(await main(['--root', root, '--out', out])).toBe(0); } finally { console.log = log; }
    const j = JSON.parse(fs.readFileSync(path.join(out, 'status.json'), 'utf8'));
    expect(j.blocks).toHaveLength(2);
    expect(j.numbers).toMatchObject({ codeKindsNearViews: 1, tilesWithBuildings: 1, tilesTotal: 2, lockedAssets: 0 });
    expect(logs.at(-1)).toBe(j.numbersLine);
    expect(fs.readFileSync(path.join(out, 'status.md'), 'utf8')).toContain('### AA-01 The lanes');
    fs.mkdirSync(path.join(root, 'harness', 'reports'), { recursive: true });
    fs.renameSync(out, path.join(root, 'harness', 'reports', 'world'));
    const w = worldData(root);
    expect(w.ok).toBe(true);
    expect(w.sheet.blocks.map((b) => b.id)).toEqual(['AA-01', 'BB-01']);
    expect(worldData(fs.mkdtempSync(path.join(os.tmpdir(), 'worldstatus-empty-')))).toMatchObject({ ok: false });
  });
});
