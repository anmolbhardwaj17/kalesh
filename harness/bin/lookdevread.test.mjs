// Tests for the look-dev reader check (P2-946, enforcement E5; rules ve_lookdev_reader and ve_lookdev_blocks_lock).
// Pure logic on in-memory lists; every file and CLI run uses a scratch HARNESS_ROOT (HARNESS_STATE=local), never the
// real harness/reports/lookdev.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkReader, checkAsset, makeBatches, unreadSheets, findSheet, main, USAGE, BATCH_MAX, MINUTES_CAP } from './lookdevread.mjs';

const BIN = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(BIN, 'lookdevread.mjs');

const good = (extra = {}) => ({
  asset: 'road_bollard', sheet: 'sheet.png', photo: 'harness/references/props/bollard_2025-03.jpg',
  maker: 'P2-835 builder', reader: 'P2-835 verifier', model: 'sonnet', batch: ['road_bollard', 'traffic_cone'],
  bar: 'hero', minutes: 11,
  rows: [{ differs: 'the cap is chrome in the photo, painted here', notice: 3 }, { differs: 'one bolt head missing', notice: 0 }],
  ...extra,
});

describe('checkReader (pure)', () => {
  it('blocks a hero asset on a row a player notices at 3 m; the rest goes on the asset list', () => {
    const r = checkReader(good(), { asset: 'road_bollard' });
    expect(r.refused).toEqual([]);
    expect(r.ok).toBe(false);
    expect(r.blocking.map((x) => x.differs)).toEqual(['the cap is chrome in the photo, painted here']);
    expect(r.list.map((x) => x.differs)).toEqual(['one bolt head missing']);
  });
  it('locks the same list on the common level, where only a row noticed at 10 m blocks', () => {
    const r = checkReader(good({ bar: 'common' }), { asset: 'road_bollard' });
    expect(r.ok).toBe(true);
    expect(r.blocking).toEqual([]);
    expect(r.list).toHaveLength(2);
    const r10 = checkReader(good({ bar: 'common', rows: [{ differs: 'reads yellow, the photo is black and yellow bands', notice: 10 }] }), { asset: 'road_bollard' });
    expect(r10.ok).toBe(false);
    expect(r10.blocking).toHaveLength(1);
  });
  it('--bar overrides the list bar (a common asset checked for a hero street)', () => {
    expect(checkReader(good({ bar: 'common' }), { asset: 'road_bollard', bar: 'hero' }).ok).toBe(false);
  });
  it('locks an empty list (nothing differs) and a list of rows nobody would notice', () => {
    expect(checkReader(good({ rows: [] }), { asset: 'road_bollard' }).ok).toBe(true);
    expect(checkReader(good({ rows: [{ differs: 'scratch pattern differs', notice: 0 }] }), { asset: 'road_bollard' }).ok).toBe(true);
  });
  it('refuses a reader who is the maker (case and spaces do not hide it)', () => {
    const r = checkReader(good({ reader: '  p2-835   BUILDER ' }), { asset: 'road_bollard' });
    expect(r.ok).toBe(false);
    expect(r.refused.join('|')).toMatch(/reader is the maker/);
  });
  it('refuses a reader not on Sonnet, and a missing model', () => {
    expect(checkReader(good({ model: 'opus' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not Sonnet/);
    expect(checkReader(good({ model: undefined }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not Sonnet/);
    expect(checkReader(good({ model: 'claude-sonnet-4' }), { asset: 'road_bollard' }).refused).toEqual([]);
  });
  it(`refuses a batch over ${BATCH_MAX} sheets, an empty batch and a batch without the asset`, () => {
    expect(checkReader(good({ batch: ['road_bollard', 'a', 'b', 'c'] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/batch of 4/);
    expect(checkReader(good({ batch: ['road_bollard', 'a', 'b'] }), { asset: 'road_bollard' }).refused).toEqual([]);
    expect(checkReader(good({ batch: [] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no batch/);
    expect(checkReader(good({ batch: ['a'] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/does not hold road_bollard/);
  });
  it('refuses a score anywhere: top level or in a row', () => {
    expect(checkReader(good({ score: 7.5 }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no score/);
    expect(checkReader(good({ rating: 'B' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no score/);
    const rows = [{ differs: 'x', notice: 3, critic_score: 6 }];
    expect(checkReader(good({ rows }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/row 1 has a score/);
  });
  it(`warns, never refuses, a read over the ${MINUTES_CAP} minute cap; refuses no time at all`, () => {
    const over = checkReader(good({ minutes: 22 }), { asset: 'road_bollard', bar: 'common' });
    expect(over.refused).toEqual([]);
    expect(over.warnings.join('|')).toMatch(/over the 15 minute cap/);
    expect(checkReader(good({ minutes: 15 }), { asset: 'road_bollard' }).warnings).toEqual([]);
    expect(checkReader(good({ minutes: undefined }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no reading time/);
    expect(checkReader(good({ minutes: 'ten' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no reading time/);
  });
  it('refuses bad rows: no text, a notice outside 10, 3 or 0, rows not a list', () => {
    expect(checkReader(good({ rows: [{ differs: '', notice: 3 }] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/says nothing/);
    expect(checkReader(good({ rows: [{ differs: 'x', notice: 5 }] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not 10, 3 or 0/);
    expect(checkReader(good({ rows: [{ differs: 'x', notice: '3' }] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not 10, 3 or 0/);
    expect(checkReader(good({ rows: 'none' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/rows must be a list/);
    expect(checkReader(good({ rows: [null] }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not an object/);
  });
  it('refuses no list, no sheet, no photo, no bar, and a list written for another asset', () => {
    expect(checkReader(null, { asset: 'road_bollard' }).refused.join('|')).toMatch(/no reader list/);
    expect(checkReader(good(), { asset: 'road_bollard', sheetFound: false }).refused.join('|')).toMatch(/no look-dev sheet/);
    expect(checkReader(good({ photo: '' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/no dated photo/);
    expect(checkReader(good({ bar: undefined }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not hero or common/);
    expect(checkReader(good({ bar: 'golden' }), { asset: 'road_bollard' }).refused.join('|')).toMatch(/not hero or common/);
    expect(checkReader(good(), { asset: 'traffic_cone' }).refused.join('|')).toMatch(/list is for road_bollard/);
  });
});

describe('makeBatches', () => {
  it('splits into batches of up to three, in order', () => {
    expect(makeBatches(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toEqual([['a', 'b', 'c'], ['d', 'e', 'f'], ['g']]);
    expect(makeBatches([])).toEqual([]);
  });
});

describe('files and the CLI on a scratch HARNESS_ROOT', () => {
  let root;
  const dir = (a) => path.join(root, 'harness', 'reports', 'lookdev', a);
  const put = (a, { sheet = 'sheet.png', reader } = {}) => {
    fs.mkdirSync(dir(a), { recursive: true });
    if (sheet) fs.writeFileSync(path.join(dir(a), sheet), 'png');
    if (reader !== undefined) fs.writeFileSync(path.join(dir(a), 'reader.json'), typeof reader === 'string' ? reader : JSON.stringify(reader));
  };
  const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
  const run = (...a) => { const lines = []; const code = main(a, { root, log: (s) => lines.push(s) }); return { code, out: lines.join('\n') }; };
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'lookdevread-')); });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

  it('finds the sheet beside the list, by name or as sheet.<ext>', () => {
    put('a', { sheet: 'sheet.jpg' });
    expect(path.basename(findSheet(dir('a')))).toBe('sheet.jpg');
    expect(findSheet(dir('a'), 'other.png')).toBe(null);
    expect(findSheet(dir('nope'))).toBe(null);
  });
  it('check: LOCK BLOCKED exits 1 with the blocking row; LOCK OK exits 0 and prints the asset list', () => {
    put('road_bollard', { reader: good() });
    const b = run('check', 'road_bollard');
    expect(b.code).toBe(1);
    expect(b.out).toMatch(/LOCK BLOCKED road_bollard \(bar hero\)/);
    expect(b.out).toMatch(/chrome in the photo/);
    const ok = run('check', 'road_bollard', '--bar', 'common');
    expect(ok.code).toBe(0);
    expect(ok.out).toMatch(/LOCK OK road_bollard \(bar common\)/);
    expect(ok.out).toMatch(/asset list \(2 row/);
  });
  it('check: refuses a missing list, a missing sheet, a list that does not parse and a path in the id', () => {
    put('no_list');
    expect(run('check', 'no_list').out).toMatch(/REFUSED no_list:[\s\S]*no reader list/);
    put('no_sheet', { sheet: null, reader: good({ asset: 'no_sheet', batch: ['no_sheet'] }) });
    expect(run('check', 'no_sheet').out).toMatch(/no look-dev sheet/);
    put('broken', { reader: '{not json' });
    const br = run('check', 'broken');
    expect(br.code).toBe(1);
    expect(br.out).toMatch(/does not parse/);
    expect(checkAsset('../state', { root }).refused.join('|')).toMatch(/not a plain id/);
  });
  it('batches: every sheet with no reader.json yet, in threes; files at the top of lookdev are skipped', () => {
    for (const a of ['a1', 'a2', 'a3', 'a4']) put(a);
    put('done', { reader: good() });
    put('no_sheet_here', { sheet: null });
    fs.writeFileSync(path.join(root, 'harness', 'reports', 'lookdev', 'base_colour_audit.json'), '{}');
    expect(unreadSheets(root)).toEqual(['a1', 'a2', 'a3', 'a4']);
    const r = run('batches', '--json');
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({ batches: [['a1', 'a2', 'a3'], ['a4']], missing: [] });
    const named = run('batches', 'a1', 'ghost');
    expect(named.code).toBe(1);
    expect(named.out).toMatch(/NO SHEET ghost/);
  });
  it('batches with no lookdev folder at all says so and exits 0', () => {
    const r = run('batches');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/no unread look-dev sheets/);
  });
  it('the real CLI honours HARNESS_ROOT and --help; a wrong flag or command prints the usage and exits 2', () => {
    put('road_bollard', { reader: good({ bar: 'common' }) });
    const ok = cli('check', 'road_bollard');
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/LOCK OK road_bollard/);
    const help = cli('--help');
    expect(help.status).toBe(0);
    expect(help.stdout).toContain(USAGE.split('\n')[0]);
    for (const bad of [['check', 'road_bollard', '--barr', 'hero'], ['check', 'road_bollard', '--bar', 'golden'], ['check'], ['lock', 'x'], [], ['batches', '--bar', 'hero']]) {
      const r = cli(...bad);
      expect(r.status, bad.join(' ')).toBe(2);
      expect(r.stdout, bad.join(' ')).toContain('usage: node harness/bin/lookdevread.mjs');
    }
  });
});
