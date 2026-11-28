// P2-076 shimmer check: the pure flicker compare and coplanar overlap audit, the dump and tile readers, and the
// command (refusals, jobs, report) on a scratch HARNESS_ROOT copy.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decode, compare, regions, namePairs, slotOf } from './flicker.mjs';
import { soup, addMesh, findCoplanar, groupPairs, overlapArea, clipConvex, readDump, auditDump } from './coplanar.mjs';
import { readKtl, auditTiles } from './scan.mjs';
import { parse, buildJobs, summarize, layerLine, layersIndex, KIT_ENVELOPES, LAYER_SETS } from '../../harness/bin/shimmer.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLI = path.join(ROOT, 'harness', 'bin', 'shimmer.mjs');

// a code frame: slot s (1 based on the wire) drawn as the shader writes it
const px = (slot, inst = 0) => { const n = slot + 1; return [(n & 63) * 4, ((n >> 6) & 63) * 4, (inst & 63) * 4]; };
function frame(w, h, f) {
  const d = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(px(...f(x, y)), (y * w + x) * 3);
  return decode(d, w, h, 3);
}

describe('flicker compare', () => {
  it('decodes the slot and instance and tolerates one step of colour noise', () => {
    const d = new Uint8Array([...px(70, 5)]);
    d[0] += 1;
    d[1] -= 1;
    const c = decode(d, 1, 1);
    expect(slotOf(c[0])).toBe(70);
    expect((c[0] >> 12) & 63).toBe(5);
    expect(slotOf(decode(new Uint8Array([0, 0, 0]), 1, 1)[0])).toBe(-1);
  });
  it('a still frame flips nothing', () => {
    const a = frame(32, 32, (x) => [x < 16 ? 1 : 2]);
    const r = compare([a, a.slice(), a.slice()], 32, 32);
    expect(r.flips).toBe(0);
    expect(r.pixels).toBe(0);
  });
  it('an edge that moves one pixel flips a thin line, which is not a fight', () => {
    const a = frame(32, 32, (x) => [x < 16 ? 1 : 2]);
    const b = frame(32, 32, (x) => [x < 17 ? 1 : 2]);
    const r = compare([a, b], 32, 32);
    expect(r.flips).toBe(32);
    expect(r.loose).toBe(0);
    expect(r.pixels).toBe(0);
  });
  it('an edge where a wall meets a grazing ground slides two pixels: still an edge, not a fight', () => {
    const a = frame(32, 32, (x, y) => [y < 16 + (x % 3 === 0 ? 0 : 1) ? 1 : 2]);
    const b = frame(32, 32, (x, y) => [y < 18 + (x % 3 === 0 ? 0 : 1) ? 1 : 2]);
    const r = compare([a, b], 32, 32);
    expect(r.flips).toBeGreaterThan(0);
    expect(r.loose).toBe(0);
    // three pixels off it is a jump no edge makes
    const c = frame(32, 32, (x, y) => [y < 19 + (x % 3 === 0 ? 0 : 1) ? 1 : 2]);
    expect(compare([a, c], 32, 32).loose).toBeGreaterThan(0);
  });
  it('two surfaces in one plane re-rolling a patch flag its blocks and name both', () => {
    const fight = (seed) => (x, y) => (x >= 8 && x < 24 && y >= 8 && y < 24 ? [((x * 7 + y * 13 + seed) % 3) ? 3 : 4] : [1]);
    const a = frame(32, 32, fight(0));
    const b = frame(32, 32, fight(1));
    const r = compare([a, b], 32, 32);
    expect(r.pixels).toBeGreaterThan(50);
    expect(r.flagged.length).toBeGreaterThanOrEqual(4);
    const g = regions(r);
    expect(g[0]).toMatchObject({ x: 8, y: 8, w: 16, h: 16 });
    const names = namePairs(r.pairs, [{}, {}, {}, { mesh: 'wall#0', material: 'paint' }, { mesh: 'window#0', material: 'glass' }]);
    expect(names[0].a.mesh).toBe('wall#0');
    expect(names[0].b.mesh).toBe('window#0');
  });
  it('a whole patch swapping (a wedge, no speckle) is loose and flags', () => {
    const a = frame(32, 32, (x, y) => [x >= 4 && x < 20 && y >= 4 && y < 20 ? 3 : 1]);
    const b = frame(32, 32, (x, y) => [x >= 4 && x < 20 && y >= 4 && y < 20 ? 4 : 1]);
    const r = compare([a, b], 32, 32);
    expect(r.loose).toBeGreaterThan(100);
    expect(r.pixels).toBe(256);
  });
  it('refuses fewer than two frames and frames of another size', () => {
    const a = frame(8, 8, () => [1]);
    expect(() => compare([a], 8, 8)).toThrow(/two frames/);
    expect(() => compare([a, frame(4, 4, () => [1])], 8, 8)).toThrow(/pixels/);
  });
});

// a quad (two triangles) at height y over [x0, x1] x [z0, z1], facing up
const quad = (x0, x1, z0, z1, y = 0) => [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0];

describe('coplanar overlap audit', () => {
  it('clips and measures overlaps in a plane', () => {
    const sq = [[0, 0], [1, 0], [1, 1], [0, 1]];
    expect(clipConvex([[0.5, 0.5], [2, 0.5], [2, 2], [0.5, 2]], sq).length).toBeGreaterThanOrEqual(3);
    const a = [[0, 0, 0], [1, 0, 0], [0, 0, 1]];
    expect(overlapArea(a, a, [0, 1, 0])).toBeCloseTo(0.5, 6);
  });
  it('finds two overlapping quads in one plane and names the pair once', () => {
    const s = soup();
    addMesh(s, quad(0, 2, 0, 2), null, 0);
    addMesh(s, quad(1, 3, 1, 3, 0.0004), null, 1);
    const g = groupPairs(findCoplanar(s), (i) => ['paint', 'window'][i]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ a: 'paint', b: 'window', self: false, back: false });
    expect(g[0].area).toBeCloseTo(1, 3);
  });
  it('a layer 4 mm off its wall, a quad beside another and a corner are not overlaps', () => {
    const s = soup();
    addMesh(s, quad(0, 2, 0, 2), null, 0);
    addMesh(s, quad(0.5, 1.5, 0.5, 1.5, 0.004), null, 1);
    addMesh(s, quad(2, 4, 0, 2), null, 2);
    // a wall standing on the floor edge (90 degrees)
    addMesh(s, [0, 0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 0, 0, 1, 2, 0, 0, 2], null, 3);
    expect(findCoplanar(s)).toEqual([]);
  });
  it('a duplicate face inside one mesh counts, unless same-source pairs are dropped', () => {
    const s = soup();
    addMesh(s, [...quad(0, 1, 0, 1), ...quad(0, 1, 0, 1)], null, 0);
    expect(findCoplanar(s).length).toBeGreaterThan(0);
    expect(findCoplanar(s, { sameSource: false })).toEqual([]);
  });
  it('back to back faces are marked, and a sliver under the area floor is ignored', () => {
    const s = soup();
    addMesh(s, quad(0, 1, 0, 1), null, 0);
    // the same quad wound the other way (faces down)
    addMesh(s, [0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1], null, 1);
    expect(findCoplanar(s).every((p) => p.back)).toBe(true);
    expect(findCoplanar(s, { backToBack: false })).toEqual([]);
    const t = soup();
    addMesh(t, quad(0, 1, 0, 1), null, 0);
    addMesh(t, quad(0.99995, 2, 0, 1), null, 1);
    expect(findCoplanar(t)).toEqual([]);
  });
  it('two faces that meet at an edge with float noise (a 0.1 mm strip 2 m long) are an abutment, not an overlap', () => {
    const s = soup();
    addMesh(s, quad(0, 1, 0, 2), null, 0);
    addMesh(s, quad(0.9999, 2, 0, 2), null, 1);
    expect(findCoplanar(s)).toEqual([]);
    expect(findCoplanar(s, { minWidth: 0 }).length).toBeGreaterThan(0);
  });
  it('keeps millimetres 4 km from the origin by working round a centre', () => {
    const s = soup();
    const at = [4000, 210, -4300];
    const shift = (q) => q.map((v, i) => v + at[i % 3]);
    addMesh(s, Float32Array.from(shift(quad(0, 2, 0, 2))), null, 0, at);
    addMesh(s, Float32Array.from(shift(quad(0.5, 1.5, 0.5, 1.5, 0.006))), null, 1, at);
    expect(findCoplanar(s)).toEqual([]);
  });
});

function dumpBytes(sources, records, centre = [0, 0, 0], extra = {}) {
  const head = Buffer.from(JSON.stringify({ sources, centre, radiusM: 30, ...extra }));
  const parts = [Buffer.from('KTRI'), Buffer.alloc(8)];
  parts[1].writeUInt32LE(1, 0);
  parts[1].writeUInt32LE(head.length, 4);
  parts.push(head);
  for (const r of records) {
    const h = Buffer.alloc(12);
    h.writeUInt32LE(r.src, 0);
    h.writeUInt32LE(r.pos.length / 3, 4);
    h.writeUInt32LE(r.idx.length, 8);
    parts.push(h, Buffer.from(Float32Array.from(r.pos).buffer), Buffer.from(Uint32Array.from(r.idx).buffer));
  }
  return Buffer.concat(parts);
}

describe('dump and tile readers', () => {
  it('reads a KTRI dump and audits it within the radius', () => {
    const b = dumpBytes([{ mesh: 'wall#0', material: 'paint', node: '/a' }, { mesh: 'window#0', material: 'glass', node: '/b' }, { mesh: 'far#0', material: 'x', node: '/c' }], [
      { src: 0, pos: quad(0, 2, 0, 2), idx: [] },
      { src: 1, pos: quad(1, 3, 1, 3), idx: [] },
      { src: 2, pos: [...quad(100, 101, 0, 1), ...quad(100, 101, 0, 1)], idx: [] },
    ]);
    const d = readDump(b);
    expect(d.records).toHaveLength(3);
    const a = auditDump(d);
    expect(a.groups).toHaveLength(1);
    expect(a.groups[0].a).toContain('paint');
  });
  it('a far LOD level its shader pushes back along the view ray does not count against the level in front', () => {
    const b = dumpBytes([{ mesh: 'l0#0', material: 'stone' }, { mesh: 'l1#0', material: 'haze', push: 0.004 }], [
      { src: 0, pos: quad(0, 2, 0, 2), idx: [] },
      { src: 1, pos: quad(0, 2, 0, 2), idx: [] },
    ]);
    expect(auditDump(readDump(b)).groups).toEqual([]);
  });
  it('refuses a file that is not a dump, a newer version and a cut record', () => {
    expect(() => readDump(Buffer.from('nope nope nope'))).toThrow(/not a KTRI/);
    const b = dumpBytes([{}], [{ src: 0, pos: quad(0, 1, 0, 1), idx: [] }]);
    const v2 = Buffer.from(b);
    v2.writeUInt32LE(2, 4);
    expect(() => readDump(v2)).toThrow(/version 2/);
    expect(() => readDump(b.subarray(0, b.length - 8))).toThrow(/past the end/);
  });
  it('reads a KTL1 tile at any byte offset and audits it, leaving out skipped materials', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shimmer-tiles-'));
    try {
      const meshes = [['road', quad(0, 4, 0, 4)], ['marking', quad(1, 2, 1, 2)], ['railbed', quad(0, 4, 0, 4)]];
      const blobs = [];
      const head = { format: 'KTL1', origin: [100, 0, -200], tile: { x: 0, z: 0, size: 500 }, meshes: [] };
      let off = 0;
      for (const [m, p] of meshes) {
        const pos = Buffer.from(Float32Array.from(p).buffer);
        const idx = Buffer.from(Uint32Array.from([0, 1, 2, 3, 4, 5]).buffer);
        head.meshes.push({ name: m, material: m, vertices: 6, indices: 6, pos: off, nrm: off, idx: off + pos.length });
        blobs.push(pos, idx);
        off += pos.length + idx.length;
      }
      // a header length that is not a multiple of 4 (the inspector's reader needs aligned blocks)
      let hj = JSON.stringify(head);
      if ((12 + hj.length) % 4 === 0) hj += ' ';
      const hb = Buffer.from(hj);
      const pre = Buffer.alloc(12);
      pre.write('KTL1', 0, 'latin1');
      pre.writeUInt32LE(1, 4);
      pre.writeUInt32LE(hb.length, 8);
      fs.writeFileSync(path.join(dir, '0_0.ktl'), Buffer.concat([pre, hb, ...blobs]));
      expect(readKtl(fs.readFileSync(path.join(dir, '0_0.ktl'))).meshes).toHaveLength(3);
      const all = auditTiles(dir);
      expect(all.pairs).toBeGreaterThan(0);
      const r = auditTiles(dir, { skip: ['railbed', 'marking'] });
      expect(r.pairs).toBe(0);
      expect(r.files).toBe(1);
      expect(all.tiles[0].groups[0].at[2]).toBeLessThan(-190);
      expect(KIT_ENVELOPES).toContain('railbed');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('shimmer command', () => {
  it('--help and no words print the usage; a wrong command, flag or list exits 2', () => {
    expect(parse(['--help'])).toMatchObject({ exit: 0 });
    expect(parse([]).text).toContain('usage: node harness/bin/shimmer.mjs');
    expect(parse(['bogus'])).toMatchObject({ exit: 2 });
    expect(parse(['tiles', '--wat']).text).toContain('unknown flag --wat');
    expect(parse(['scan', '--views'])).toMatchObject({ exit: 2 });
    expect(parse(['jobs', 'extra'])).toMatchObject({ exit: 2 });
    expect(parse(['tiles', '--tiles', '0_0,1_1'])).toMatchObject({ cmd: 'tiles', flags: { tiles: '0_0,1_1' } });
    const r = spawnSync(process.execPath, [CLI, 'tiles', '--nope'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('usage:');
  });
  it('jobs keep still views and coverage views, drop moving actors, and refuse a repeated id', () => {
    const board = { views: [
      { id: 'wall', time: 'day', pose: { facade: [0, 0, 0, 1, 0, 2, 0, 0] } },
      { id: 'lead', time: 'day', pose: { lead: { look: 'x' } } },
      { id: 'ride', time: 'day', pose: { ride: { use: 'auto', at: [0, 0] } } },
    ] };
    const cov = { views: [{ id: 'cov_night', time: 'night', pose: { pos: [0, 2, 0], target: [0, 2, -5] } }] };
    const jobs = buildJobs(board, cov);
    expect(jobs.map((j) => j.key)).toEqual(['wall', 'cov_night']);
    expect(jobs[1].coverage).toBe(true);
    expect(() => buildJobs(board, { views: [{ id: 'wall', pose: { pos: [0, 0, 0], target: [1, 0, 0] } }] })).toThrow(/twice/);
  });
  it('summarize passes only a caught fixture with nothing flipping or overlapping', () => {
    const clean = { fixture: { fightPixels: 40, gapPixels: 0 }, totals: {}, views: { a: { pixels: 0 } }, tris: { a: { groups: [] } }, kits: { groups: [] } };
    expect(summarize(clean).ok).toBe(true);
    expect(summarize({ ...clean, fixture: { fightPixels: 0, gapPixels: 0 } }).ok).toBe(false);
    expect(summarize({ ...clean, views: { a: { pixels: 3, pairs: [], regions: [] } } }).flipping).toHaveLength(1);
    expect(summarize({ ...clean, kits: { groups: [{ a: 'x', b: 'x' }] } }).ok).toBe(false);
    expect(summarize(null)).toBe(null);
  });
  it('layers: takes a tile set and a job count, refuses an unknown set or a job count out of 1 to 8', () => {
    expect(parse(['layers'])).toMatchObject({ cmd: 'layers', flags: {} });
    expect(parse(['layers', '--set', 'test', '--jobs', '3', '--tiles', '0_0'])).toMatchObject({ cmd: 'layers', flags: { set: 'test', jobs: '3', tiles: '0_0' } });
    expect(parse(['layers', '--set', 'mars'])).toMatchObject({ exit: 2 });
    expect(parse(['layers', '--set', 'mars']).text).toContain('no tile set mars');
    expect(parse(['layers', '--jobs', '0'])).toMatchObject({ exit: 2 });
    expect(parse(['layers', '--jobs', '9'])).toMatchObject({ exit: 2 });
    expect(parse(['layers', '--jobs', 'x'])).toMatchObject({ exit: 2 });
    expect(parse(['layers', '--set'])).toMatchObject({ exit: 2 });
    expect(parse(['layers', 'extra'])).toMatchObject({ exit: 2 });
    expect(LAYER_SETS).toMatchObject({ full: 'tiles', test: 'test_tiles', grey: 'tiles_frame' });
  });
  it('layers: reads a tile line of the pass and nothing else', () => {
    expect(layerLine('layers 0_-18 18084 2990 0 1808 28 66106')).toEqual({ id: '0_-18', instances: 18084, fights: 2990, left: 0, moves: 1808, drops: 28, ms: 66106 });
    expect(layerLine('  layers -3_-6 1 2 3 4 5 6  ')).toMatchObject({ id: '-3_-6', ms: 6 });
    expect(layerLine('layers done 18752b7a421eb2 85bcad34')).toBe(null);
    expect(layerLine('layers 0_0 1 2 3')).toBe(null);
    expect(layerLine('')).toBe(null);
  });
  it('layers: the index sums the tile files, names the tiles left with fights, refuses mixed bakes or libraries', () => {
    const f = (left, bake = 'b1', lib = 'l1') => ({ bakeHash: bake, lib, instances: 10, fights: 4, left, moves: { 'a.b': [1, 0, 0, 400, 2, 0, 0, 800] }, drops: { 'c.d': [7] } });
    const idx = layersIndex({ '0_0': f(0), '1_0': f(2) }, 'now');
    expect(idx).toMatchObject({ at: 'now', bakeHash: 'b1', lib: 'l1', tiles: 2, instances: 20, fights: 8, left: 2, moves: 4, drops: 2, leftTiles: ['1_0'] });
    expect(() => layersIndex({ '0_0': f(0), '1_0': f(0, 'b2') })).toThrow(/2 bakes/);
    expect(() => layersIndex({ '0_0': f(0), '1_0': f(0, 'b1', 'l2') })).toThrow(/2 module libraries/);
    expect(layersIndex({}, 'now')).toMatchObject({ tiles: 0, bakeHash: null, left: 0 });
  });
  describe('on a scratch harness', () => {
    let root;
    beforeAll(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'shimmer-root-'));
      fs.mkdirSync(path.join(root, 'harness', 'data'), { recursive: true });
      for (const f of ['benchmark.json', 'shimmer_views.json', 'reality_jobs.json']) fs.copyFileSync(path.join(ROOT, 'harness', 'data', f), path.join(root, 'harness', 'data', f));
    });
    afterAll(() => fs.rmSync(root, { recursive: true, force: true }));
    const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' } });
    it('jobs --check says out of date until jobs writes the file', () => {
      expect(run('jobs', '--check').status).toBe(1);
      const w = run('jobs');
      expect(w.status).toBe(0);
      expect(w.stdout).toMatch(/\d+ jobs \(31 coverage views\)/);
      expect(run('jobs', '--check').status).toBe(0);
      expect(fs.existsSync(path.join(ROOT, 'harness', 'data', 'shimmer_jobs.json'))).toBe(true);
    });
    it('report refuses a file with no scan and reads one with a scan', () => {
      const bad = path.join(root, 'r0.json');
      fs.writeFileSync(bad, JSON.stringify({ scenarios: {} }));
      expect(run('report', bad).status).toBe(2);
      const good = path.join(root, 'r1.json');
      fs.writeFileSync(good, JSON.stringify({ scenarios: { shimmer_scan: { summary: { fixture: { fightPixels: 9, gapPixels: 0 }, totals: { views: 1 }, views: { a: { pixels: 0 } }, tris: {}, kits: { groups: [] } } } } }));
      const r = run('report', good);
      expect(r.stdout).toContain('SHIMMER: OK');
      expect(r.status).toBe(0);
      expect(fs.existsSync(path.join(root, 'harness', 'reports', 'shimmer', 'report.json'))).toBe(true);
    });
  });
});
