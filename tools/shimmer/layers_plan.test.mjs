// P2-511: the incremental placement pass plan (tools/shimmer/layers_plan.mjs) and the folder helpers of its driver
// (tools/shimmer/layers_pass.mjs). The engine side runs in `node harness/bin/shimmer.mjs layers`; these are its pure
// decisions: which tile reruns and why, the refusals, the restamp of a kept file, the folder digest.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adoptable, entryOf, kitsLine, manifestOf, planLine, planOf, restamp, shards, staleTiles, MANIFEST, UNKNOWN } from './layers_plan.mjs';
import { folderDigest, tileFiles } from './layers_pass.mjs';
import { parse } from '../../harness/bin/shimmer.mjs';

const plan = (kits = {}, global = 'g1') => ({ global, lib: 'lib1', bakeHash: 'b1', kits: { bazaar: 'kb', gali: 'kg', office: 'ko', [UNKNOWN]: 'ku', ...kits } });
const tiles = [{ id: '0_0', hash: 'h00' }, { id: '1_0', hash: 'h10' }, { id: '2_0', hash: 'h20' }];
const fresh = (p = plan()) => ({
  tiles: {
    '0_0': entryOf(p, 'h00', ['bazaar', 'office']),
    '1_0': entryOf(p, 'h10', ['gali']),
    '2_0': entryOf(p, 'h20', []),
  },
});
const all = new Set(['0_0', '1_0', '2_0']);

describe('planOf and kitsLine read the engine lines', () => {
  it('finds the plan line among the boot lines', () => {
    const p = planOf('Godot Engine v4\nstyle: x\nlayers-plan {"global":"g","kits":{"a":"1"},"lib":"l","bakeHash":"b"}\n');
    expect(p).toEqual({ global: 'g', kits: { a: '1' }, lib: 'l', bakeHash: 'b' });
    expect(planOf('no plan here\n')).toBe(null);
  });
  it('refuses a plan line without its keys', () => {
    expect(() => planOf('layers-plan {"kits":{}}')).toThrow(/without global/);
  });
  it('reads a tile kits line, an empty one and nothing else', () => {
    expect(kitsLine('layers-kits -3_-6 office,bazaar,gali')).toEqual({ id: '-3_-6', kits: ['bazaar', 'gali', 'office'] });
    expect(kitsLine('layers-kits 9_-5 ')).toEqual({ id: '9_-5', kits: [] });
    expect(kitsLine('layers 9_-5 1 2 3 4 5 6')).toBe(null);
    expect(kitsLine('layers done b l')).toBe(null);
  });
});

describe('staleTiles reruns only what changed', () => {
  it('a no-change run keeps every tile', () => {
    const r = staleTiles({ plan: plan(), tiles, manifest: fresh(), have: all });
    expect(r.stale).toEqual([]);
    expect(r.keep).toEqual(['0_0', '1_0', '2_0']);
    expect(planLine(r, 3)).toBe('0 of 3 tiles stale, 3 kept');
  });
  it('a kit change reruns only the tiles that place that kit', () => {
    const r = staleTiles({ plan: plan({ bazaar: 'kb2' }), tiles, manifest: fresh(), have: all });
    expect(r.stale).toEqual([{ id: '0_0', why: 'kit', kits: ['bazaar'] }]);
    expect(r.keep).toEqual(['1_0', '2_0']);
    expect(r.byKit).toEqual({ bazaar: 1 });
    expect(planLine(r, 3)).toBe('1 of 3 tiles stale (kit 1; by kit: bazaar 1), 2 kept');
  });
  it('a tile with no kits never reruns for a kit change; one that placed an unknown module reruns when the library ids change', () => {
    const m = fresh();
    m.tiles['2_0'] = entryOf(plan(), 'h20', [UNKNOWN]);
    const r = staleTiles({ plan: plan({ office: 'x', gali: 'y', bazaar: 'z' }), tiles, manifest: m, have: all });
    expect(r.keep).toEqual(['2_0']);
    const u = staleTiles({ plan: plan({ [UNKNOWN]: 'ku2' }), tiles, manifest: m, have: all });
    expect(u.stale.map((s) => s.id)).toEqual(['2_0']);
  });
  it('a kit that disappears from the library reruns its tiles', () => {
    const p = plan();
    delete p.kits.gali;
    const r = staleTiles({ plan: p, tiles, manifest: fresh(), have: all });
    expect(r.stale).toEqual([{ id: '1_0', why: 'kit', kits: ['gali'] }]);
  });
  it('the tile bytes, the global key, a missing file or entry each rerun the tile, with its reason', () => {
    const t2 = tiles.map((t) => (t.id === '1_0' ? { ...t, hash: 'new' } : t));
    expect(staleTiles({ plan: plan(), tiles: t2, manifest: fresh(), have: all }).stale).toEqual([{ id: '1_0', why: 'tile' }]);
    expect(staleTiles({ plan: plan({}, 'g2'), tiles, manifest: fresh(), have: all }).why).toEqual({ global: 3 });
    expect(staleTiles({ plan: plan(), tiles, manifest: fresh(), have: new Set(['0_0', '1_0']) }).stale).toEqual([{ id: '2_0', why: 'file' }]);
    expect(staleTiles({ plan: plan(), tiles, manifest: null, have: all }).why).toEqual({ new: 3 });
  });
  it('--tiles forces those, --full runs every tile', () => {
    expect(staleTiles({ plan: plan(), tiles, manifest: fresh(), have: all, force: ['2_0'] }).stale).toEqual([{ id: '2_0', why: 'forced' }]);
    expect(staleTiles({ plan: plan(), tiles, manifest: fresh(), have: all, full: true }).why).toEqual({ full: 3 });
  });
  it('lists files and entries of tiles the bake no longer has', () => {
    const m = fresh();
    m.tiles['9_9'] = entryOf(plan(), 'h99', []);
    const r = staleTiles({ plan: plan(), tiles, manifest: m, have: new Set([...all, '8_8']) });
    expect(r.gone).toEqual(['8_8', '9_9']);
    expect(planLine(r, 3)).toMatch(/2 gone$/);
  });
  it('refuses a missing plan, a tile without a hash, a repeated tile and a forced tile that is not there', () => {
    expect(() => staleTiles({ plan: null, tiles, manifest: null, have: all })).toThrow(/no plan/);
    expect(() => staleTiles({ plan: plan(), tiles: [{ id: '0_0' }], manifest: null, have: all })).toThrow(/without id or hash/);
    expect(() => staleTiles({ plan: plan(), tiles: [tiles[0], tiles[0]], manifest: null, have: all })).toThrow(/listed twice/);
    expect(() => staleTiles({ plan: plan(), tiles, manifest: null, have: all, force: ['5_5'] })).toThrow(/no tile 5_5/);
  });
});

describe('entries, manifest, restamp, adopt and shards', () => {
  it('an entry keeps the key of each kit the tile placed and refuses a kit the plan lacks', () => {
    expect(entryOf(plan(), 'h', ['gali'])).toEqual({ tile: 'h', global: 'g1', kits: { gali: 'kg' } });
    expect(() => entryOf(plan(), 'h', ['nope'])).toThrow(/no key for/);
  });
  it('the manifest sorts its tiles and names the plan it was made with', () => {
    const m = manifestOf(plan(), { '1_0': { tile: 'a' }, '0_0': { tile: 'b' } });
    expect(Object.keys(m.tiles)).toEqual(['0_0', '1_0']);
    expect(m).toMatchObject({ version: 1, global: 'g1', lib: 'lib1', bakeHash: 'b1' });
    expect(MANIFEST).toBe('inputs.json');
  });
  it('restamps only the bake and library of a kept file, byte for byte otherwise', () => {
    const text = '{"drops":{},"moves":{"a":[1,2,3,4]},"bakeHash":"old","lib":"l0","instances":5,"leftList":[]}';
    expect(restamp(text, { bakeHash: 'new', lib: 'l1' })).toBe('{"drops":{},"moves":{"a":[1,2,3,4]},"bakeHash":"new","lib":"l1","instances":5,"leftList":[]}');
    expect(restamp(text, { bakeHash: 'old', lib: 'l0' })).toBe(text);
    expect(() => restamp('{"moves":{}}', { bakeHash: 'b', lib: 'l' })).toThrow(/without a bakeHash or lib/);
  });
  it('adopts a folder only when its index is for this bake and library', () => {
    expect(adoptable(null, plan()).ok).toBe(false);
    expect(adoptable({ bakeHash: 'b0', lib: 'lib1' }, plan()).reason).toMatch(/bake b0/);
    expect(adoptable({ bakeHash: 'b1', lib: 'l0' }, plan()).reason).toMatch(/library l0/);
    expect(adoptable({ bakeHash: 'b1', lib: 'lib1' }, plan()).ok).toBe(true);
  });
  it('splits ids round robin, never into empty shards', () => {
    expect(shards(['c', 'a', 'b', 'd', 'e'], 2)).toEqual([['a', 'c', 'e'], ['b', 'd']]);
    expect(shards(['a'], 4)).toEqual([['a']]);
    expect(shards([], 4)).toEqual([]);
  });
});

describe('the layers folder on disk (a scratch folder)', () => {
  it('lists tile files without index.json and inputs.json, and its digest ignores the index time and the manifest', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'layers-'));
    try {
      fs.writeFileSync(path.join(dir, '0_0.json'), '{"a":1}');
      fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ at: 't1', tiles: 1 }));
      fs.writeFileSync(path.join(dir, MANIFEST), '{}');
      expect(Object.keys(tileFiles(dir))).toEqual(['0_0']);
      const d1 = folderDigest(dir);
      fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ at: 't2', tiles: 1 }));
      fs.writeFileSync(path.join(dir, MANIFEST), '{"x":1}');
      expect(folderDigest(dir)).toBe(d1);
      fs.writeFileSync(path.join(dir, '0_0.json'), '{"a":2}');
      expect(folderDigest(dir)).not.toBe(d1);
      expect(tileFiles(path.join(dir, 'none'))).toEqual({});
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('shimmer.mjs layers flags', () => {
  it('takes --full, --dry and --adopt one at a time, and refuses --full with --tiles', () => {
    expect(parse(['layers', '--dry', '--set', 'test'])).toMatchObject({ cmd: 'layers', flags: { dry: true, set: 'test' } });
    expect(parse(['layers', '--adopt']).flags).toEqual({ adopt: true });
    expect(parse(['layers', '--full', '--dry']).exit).toBe(2);
    expect(parse(['layers', '--adopt', '--full']).exit).toBe(2);
    expect(parse(['layers', '--full', '--tiles', '0_0']).exit).toBe(2);
    expect(parse(['layers', '--tiles', '0_0,1_0']).flags).toEqual({ tiles: '0_0,1_0' });
  });
});
