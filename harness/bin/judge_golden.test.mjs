// Tests for the judge's golden packet (P2-429, harness/bin/judge.mjs) on a scratch copy of the harness (HARNESS_ROOT,
// HARNESS_STATE=local; the real state, zones and reports are never touched): the area pick (a golden zone's fixed views
// join the packet whatever their area), the corridor rectangles and the walk run of the scope (--scope golden), the
// unbaked neighbour ('neighbour not baked', blocksFinal false under the golden scope and true zone-wide), the life lines
// of the job log and the usage on a wrong scope.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';

const HERE = import.meta.dirname;
const REPO = path.resolve(HERE, '..', '..');
const CLI = path.join(HERE, 'judge.mjs');

/** A KTL1 tile with flat quads in tile metres at `origin`. */
function ktl(origin, meshes) {
  const parts = [];
  let at = 0;
  const head = { format: 'KTL1', origin, meshes: [] };
  for (const m of meshes) {
    const pos = Buffer.from(new Float32Array(m.pos).buffer);
    const idx = Buffer.from(new Uint32Array(m.idx).buffer);
    head.meshes.push({ name: m.material, material: m.material, vertices: m.pos.length / 3, indices: m.idx.length, pos: at, idx: at + pos.length });
    parts.push(pos, idx);
    at += pos.length + idx.length;
  }
  const hj = Buffer.from(JSON.stringify(head));
  const pre = Buffer.alloc(12);
  pre.write('KTL1', 0, 'ascii');
  pre.writeUInt32LE(1, 4);
  pre.writeUInt32LE(hj.length, 8);
  return Buffer.concat([pre, hj, ...parts]);
}
const q = (material, x0, z0, x1, z1) => ({ material, pos: [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], idx: [0, 1, 2, 0, 2, 3] });

describe('judge.mjs golden packet on a scratch root (P2-429)', () => {
  let root;
  const f = (...p) => path.join(root, ...p);
  const put = (rel, data) => { fs.mkdirSync(path.dirname(f(rel)), { recursive: true }); fs.writeFileSync(f(rel), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const J = (rel) => JSON.parse(fs.readFileSync(f(rel), 'utf8'));
  const png = (rgb) => sharp({ create: { width: 64, height: 36, channels: 3, background: rgb } }).png().toBuffer();
  const packetOf = (stdout) => /packet (harness\/reports\/judge\/PD-01\/[\w-]+)/.exec(stdout)[1];
  // the golden corridor of the fixture in world metres: x 100 to 300, z 100 to 200 (block km y is north, z south)
  const CORRIDOR = { x: [0.1, 0.3], y: [-0.2, -0.1], chowkMouth: { x: [0.05, 0.12], y: [-0.2, -0.18] } };
  const walk = (name, scope, created, stops) => ({
    zone: 'PD-01', build: null, seed: 5, created, ...(scope ? { scope: { id: scope, rects: null } } : {}), stops: stops.map(([x, z], i) => ({ i, x, z, cls: 'footpath' })),
    shots: stops.map((_, i) => ({ key: `w0${i}_d2_day`, stop: i, d: 2, light: 'day', on: 'footpath', shot: `harness/reports/walk/${name}/shots/w0${i}_d2_day.png`, checks: [] })),
  });
  const BOARD = ['aa_street_d15', 'pd01_market_day', 'pd01_market_dusk', 'pd01_market_night', 'bb_other_d15'];

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-golden-'));
    put('harness/kit.config.json', { game: 'T' });
    const zones = [
      { id: 'PD-01', district: 'PD', name: 'Red Fort crossing', tier: 'walkable', tiles: ['0_0', '1_0'], state: 'blockout', report: null, exam: null, date: null, history: [] },
      { id: 'PD-02', district: 'PD', name: 'West bazaar', tier: 'walkable', tiles: ['-1_0'], state: 'blockout', report: null, exam: null, date: null, history: [] },
      { id: 'KG-S1', district: 'KG', name: 'Purana Yard', tier: 'set', tiles: ['0_-1'], state: 'blockout', report: null, exam: null, date: null, history: [] },
    ];
    put('harness/data/zones.json', { zones });
    put('harness/design/map/block_sheet.json', { blocks: zones.map((z) => ({ id: z.id, district: z.district, name: z.name, reach: { walkable: 'A', set: 'S' }[z.tier], tiles: z.tiles })) });
    for (const rel of ['harness/design/WORLD_LOGIC.md', 'harness/design/map/STAGE2_DISTRICTS.md']) put(rel, fs.readFileSync(path.join(REPO, rel), 'utf8'));
    put('harness/data/rules.json', { rules: [{ id: 'wd2_bar', text: 'Would this frame sit next to a game frame.', class: 'look_style', scope: 'look', board: { line: 'detail', by: 'critic' } }] });
    put('harness/data/brief_digest.json', { cap: 6144, lines: [{ id: 'lk', for: ['look'], text: 'Look rule line.' }] });
    // the bake: the zone and its west neighbour, never KG-S1's tile 0_-1 (z -250 to 0)
    put('game/world/tiles/index.json', { size: 250, offset: [0, 0], tiles: ['-1_0', '0_0', '1_0'].map((id) => ({ id, x: Number(id.split('_')[0]), z: 0, file: `${id}.ktl` })) });
    for (const id of ['-1_0', '0_0', '1_0']) put(`game/world/tiles/${id}.ktl`, ktl([Number(id.split('_')[0]) * 250, 0, 0], [q('lawn', 0, 0, 250, 250), q('footpath', 0, 120, 250, 126), q('road', 60, 0, 68, 250)]));
    put('harness/data/blueprints/aa_street.json', { golden: { zone: 'PD-01', study: 'the study', corridor: CORRIDOR } });
    // one area over everything (the zone's), and board views of another area: three golden fixed views among them
    put('harness/data/areas/areas.geojson', { features: [{ properties: { id: 'aa' }, geometry: { coordinates: [[[76, 28], [78, 28], [78, 29.5], [76, 29.5], [76, 28]]] } }] });
    put('harness/design/areas/current_photos.json', { aa: [1, 2, 3].map((i) => ({ title: `Photo ${i}`, date: `2025-0${i}-01`, url: `https://example.org/${i}` })) });
    put('harness/data/benchmark.json', { views: BOARD.map((id) => ({ id, class: 'roads', tier: 'd15', area: id.startsWith('aa') ? 'aa' : 'bb', time: id.endsWith('night') ? 22 : id.endsWith('dusk') ? 19 : 15, what: id, real: [] })) });
    put('harness/data/reality_catalog.json', { entries: [] });
    put('.claude/agents/look-judge.md', '# look judge (scratch)\n');
    // the judge's board run with life counted per shot, and two walk runs: the corridor walk and a zone-wide one
    for (const id of BOARD) put(`harness/reports/benchmark/judge_PD-01_fx/shots/${id}.png`, await png('#406020'));
    put('harness/reports/benchmark/judge_PD-01_fx/shoot_current.json', { ok: true, scenarios: { benchmark_shots_life: { ok: true, summary: { done: BOARD, life: { pd01_market_day: { vehicles: 2, rolling: 1, people: 5, walking: 3 } } } } } });
    put('harness/reports/walk/judge_PD-01_g/walk.json', walk('judge_PD-01_g', 'golden', '2026-11-25T05:00:00Z', [[120, 150], [200, 123], [290, 190]]));
    put('harness/reports/walk/judge_PD-01_z/walk.json', walk('judge_PD-01_z', null, '2026-11-25T06:00:00Z', [[20, 123], [400, 123], [450, 60]]));
    for (const n of ['judge_PD-01_g', 'judge_PD-01_z']) for (let i = 0; i < 3; i++) put(`harness/reports/walk/${n}/shots/w0${i}_d2_day.png`, await png('#204060'));
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  it('a wrong scope prints the usage and exits 2', () => {
    for (const a of [['PD-01', '--scope', 'street'], ['PD-01', '--scope']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stdout).toContain('usage: node harness/bin/judge.mjs');
    }
    expect(run('--help').stdout).toContain('--scope zone|golden');
  });

  it('--scope golden: the corridor rectangles, the corridor walk, every golden fixed view, the unbaked neighbour not blocking', () => {
    const r = run('PD-01', '--scope', 'golden', '--board-run', 'judge_PD-01_fx');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const dir = packetOf(r.stdout);
    const pk = J(`${dir}/packet.json`);
    expect(pk.judgeScope.id).toBe('golden');
    expect(pk.judgeScope.rects).toEqual([{ id: 'corridor', x0: 100, z0: 100, x1: 300, z1: 200 }, { id: 'chowkMouth', x0: 50, z0: 180, x1: 120, z1: 200 }]);
    // the area pick: the zone's area view and the three golden fixed views of another area, not bb_other_d15
    const board = pk.views.filter((v) => v.kind === 'board');
    expect(board.map((v) => v.what)).toEqual(['aa_street_d15', 'pd01_market_day', 'pd01_market_dusk', 'pd01_market_night']);
    expect(board.filter((v) => v.golden).length).toBe(3);
    expect(r.stdout).toContain('golden fixed views in the packet: 3');
    // the walk: the golden run, all its stops inside
    const key = J(`harness/reports/judge/PD-01/.sealed/${path.basename(dir)}/key.json`);
    expect(key.walkRun).toBe('judge_PD-01_g');
    expect(key.walkIn).toEqual({ stops: 3, inside: 3 });
    expect(r.stdout).toContain('scope golden: 3 of 3 walk stops inside corridor (x 100 to 300, z 100 to 200)');
    // life in the job log per board frame
    expect(r.stdout).toContain('life pd01_market_day: 2 moving vehicles (1 rolling), 5 people (3 walking)');
    // KG-S1 is not baked: the drive and the boundary say so and do not hold a golden verdict back
    const t01 = pk.missing.find((m) => m.what.startsWith('the drive t01'));
    expect(t01).toMatchObject({ what: 'the drive t01 from Purani Dilli to Kashmere Gate', why: 'neighbour not baked: KG-S1 tiles 0_-1', blocksFinal: false });
    expect(pk.transitions.find((t) => t.id === 't01')).toMatchObject({ other: 'KG-S1', notBaked: ['0_-1'], blocksFinal: false });
    expect(pk.boundaries.find((b) => b.neighbour === 'KG-S1')).toMatchObject({ notBaked: ['0_-1'], blocksFinal: false });
    // the baked neighbour has its four poses
    expect(pk.boundaries.find((b) => b.neighbour === 'PD-02').planned).toBe(4);
    expect(fs.readFileSync(f(dir, 'BRIEF.md'), 'utf8')).toContain('Scope golden: the golden corridor of PD-01 only');
  });

  it('zone-wide (the default): the zone walk, the same fixed views, the unbaked neighbour blocks final', () => {
    const r = run('PD-01', '--board-run', 'judge_PD-01_fx');
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const dir = packetOf(r.stdout);
    const pk = J(`${dir}/packet.json`);
    expect(pk.judgeScope).toMatchObject({ id: 'zone', rects: null });
    expect(pk.views.filter((v) => v.kind === 'board' && v.golden).length).toBe(3);
    const key = J(`harness/reports/judge/PD-01/.sealed/${path.basename(dir)}/key.json`);
    expect(key.walkRun).toBe('judge_PD-01_z');
    expect(pk.missing.find((m) => m.what.startsWith('the drive t01'))).toMatchObject({ why: 'neighbour not baked: KG-S1 tiles 0_-1', blocksFinal: true });
    expect(r.stdout).toContain('scope zone: 3 walk stops anywhere in the zone');
  });
});
