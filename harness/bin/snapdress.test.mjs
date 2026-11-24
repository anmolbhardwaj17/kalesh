import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { dressState, provideDress } from './snapdress.mjs';

// P2-315: a verify snapshot carries the dress the builder regenerated in the main checkout (dress.json, dress/), only when
// it is consistent and made for the snapshot's tiles. Scratch folders only, no git, no real tiles.

const SCRIPT = path.join(path.dirname(new URL(import.meta.url).pathname), 'snapdress.mjs');
const HASH = 'abc123';
let main, snap;
const put = (root, f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const has = (root, f) => fs.existsSync(path.join(root, f));
const T = 'game/world/tiles';

/** A checkout with tiles.hash and a dress: tiles = {id: [props, life]}, files written to match unless `files` says otherwise. */
function dress(root, tiles, { bakeHash = HASH, files = tiles } = {}) {
  put(root, `${T}/dress.json`, JSON.stringify({ version: 1, bakeHash, tiles }));
  fs.rmSync(path.join(root, T, 'dress'), { recursive: true, force: true });
  fs.mkdirSync(path.join(root, T, 'dress'), { recursive: true });
  for (const [id, [d, l]] of Object.entries(files)) {
    put(root, `${T}/dress/${id}.json`, JSON.stringify({ d: Array.from({ length: d }, (_, i) => ['barricade', i]), life: Array.from({ length: l }, () => ['person']) }));
  }
}

beforeEach(() => {
  main = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-snapdress-main-'));
  snap = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-snapdress-snap-'));
  put(snap, 'game/world/tiles.hash', JSON.stringify({ bakeHash: HASH }));
});
afterEach(() => { fs.rmSync(main, { recursive: true, force: true }); fs.rmSync(snap, { recursive: true, force: true }); });

describe('dressState', () => {
  it('is ok for a consistent dress and the digest follows the content', () => {
    dress(main, { '1_2': [3, 1], '1_3': [0, 2] });
    const a = dressState(main);
    expect(a).toMatchObject({ present: true, ok: true, tiles: 2, bakeHash: HASH });
    expect(a.digest).toMatch(/^[0-9a-f]{12}$/);
    dress(snap, { '1_2': [3, 1], '1_3': [0, 2] });
    expect(dressState(snap).digest).toBe(a.digest);
    dress(snap, { '1_2': [4, 1], '1_3': [0, 2] });
    expect(dressState(snap).digest).not.toBe(a.digest);
  });

  it('names each way a dress is inconsistent', () => {
    expect(dressState(main)).toMatchObject({ present: false, ok: false });
    dress(main, { '1_2': [3, 1] }, { files: {} });
    expect(dressState(main).reason).toMatch(/1_2 is in dress\.json but .* missing/);
    dress(main, { '1_2': [3, 1] }, { files: { '1_2': [2, 1] } });
    expect(dressState(main).reason).toMatch(/tile 1_2 disagrees/);
    dress(main, { '1_2': [3, 1] }, { files: { '1_2': [3, 1], '9_9': [1, 0] } });
    expect(dressState(main).reason).toMatch(/does not list \(9_9\.json\)/);
    put(main, `${T}/dress.json`, 'not json');
    expect(dressState(main)).toMatchObject({ present: true, ok: false });
    fs.rmSync(path.join(main, T, 'dress'), { recursive: true });
    dress(main, { '1_2': [1, 0] });
    fs.rmSync(path.join(main, T, 'dress'), { recursive: true });
    expect(dressState(main).reason).toMatch(/no game\/world\/tiles\/dress folder/);
  });
});

describe('provideDress', () => {
  it('copies the main checkout dress over an older one and removes tiles it no longer has', () => {
    dress(snap, { '1_2': [1, 0], '7_7': [2, 2] });
    dress(main, { '1_2': [5, 1], '1_3': [2, 0] });
    const r = provideDress(snap, main);
    expect(r.status).toBe('copied');
    expect(dressState(snap).digest).toBe(dressState(main).digest);
    expect(has(snap, `${T}/dress/7_7.json`)).toBe(false);
    expect(read(snap, `${T}/dress/1_2.json`)).toBe(read(main, `${T}/dress/1_2.json`));
    // a copy: a write in the snapshot never reaches the main checkout
    fs.writeFileSync(path.join(snap, T, 'dress/1_3.json'), 'x');
    expect(JSON.parse(read(main, `${T}/dress/1_3.json`)).d).toHaveLength(2);
  });

  it('copies into a snapshot that has no dress and keeps an equal one', () => {
    dress(main, { '1_2': [5, 1] });
    expect(provideDress(snap, main).status).toBe('copied');
    expect(provideDress(snap, main)).toMatchObject({ status: 'kept', digest: dressState(main).digest });
  });

  it('refuses a dress made for other tiles, an inconsistent one, and leaves the snapshot as it was', () => {
    dress(snap, { '1_2': [1, 0] });
    const before = dressState(snap).digest;
    dress(main, { '1_2': [5, 1] }, { bakeHash: 'other' });
    expect(provideDress(snap, main)).toMatchObject({ status: 'refused', reason: expect.stringMatching(/for bake hash other.*names abc123/) });
    dress(main, { '1_2': [5, 1] }, { files: { '1_2': [4, 1] } });
    expect(provideDress(snap, main)).toMatchObject({ status: 'refused', reason: expect.stringMatching(/inconsistent/) });
    expect(dressState(snap).digest).toBe(before);
  });

  it('says missing when the main checkout has no dress, none when the commit expects no tiles, and never runs on itself', () => {
    expect(provideDress(snap, main).status).toBe('missing');
    fs.rmSync(path.join(snap, 'game/world/tiles.hash'));
    dress(main, { '1_2': [5, 1] });
    expect(provideDress(snap, main).status).toBe('none');
    expect(has(snap, `${T}/dress.json`)).toBe(false);
    expect(() => provideDress(main, main)).toThrow(/main checkout/);
  });
});

describe('snapdress.mjs usage', () => {
  it('check reports a checkout, --help prints the usage, a wrong flag prints it and exits non-zero', () => {
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    dress(main, { '1_2': [5, 1] });
    expect(run('check', main)).toMatchObject({ status: 0, stdout: expect.stringMatching(/^OK dress 1 tiles/) });
    dress(main, { '1_2': [5, 1] }, { files: {} });
    expect(run('check', main).status).toBe(1);
    expect(run('--help')).toMatchObject({ status: 0, stdout: expect.stringMatching(/^Usage: node harness\/bin\/snapdress\.mjs/) });
    for (const a of [[], ['--bogus'], ['check', '--bogus'], ['check', main, 'extra']]) {
      const r = run(...a);
      expect(r.status, a.join(' ')).toBe(2);
      expect(r.stderr).toMatch(/Usage: node harness\/bin\/snapdress\.mjs/);
    }
  });
});
