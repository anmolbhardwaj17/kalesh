// P2-1029: the boot stores warm-up's pure parts (harness/bin/warmstores.mjs) and its hooks in snapshot.mjs and playcopy.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SPECS, settled, warmLine, warmSpecs, writes } from './warmstores.mjs';

const here = (f) => path.join(path.dirname(new URL(import.meta.url).pathname), f);

describe('warmstores', () => {
  it('warms the plain start and the Chandni start unless told otherwise', () => {
    expect(warmSpecs(undefined, {})).toEqual(DEFAULT_SPECS);
    expect(DEFAULT_SPECS).toEqual(['', 'spawn=chandni_chowk_east']);
    expect(warmSpecs(undefined, { warmStores: { specs: ['spawn=ito'] } })).toEqual(['spawn=ito']);
    expect(warmSpecs('|spawn=chandni_chowk_east')).toEqual(['', 'spawn=chandni_chowk_east']);
  });

  it('holds a boot until the stream queue and the wear marks have settled', () => {
    expect(settled(null)).toBe(false);
    expect(settled({ booted: false, queue: {}, buildings: { wear: { waiting: 0 } } })).toBe(false);
    expect(settled({ booted: true, queue: { attach: 0, reading: 0, waiting: 0 }, buildings: { wear: { waiting: 1 } } })).toBe(false);
    expect(settled({ booted: true, queue: { attach: 0, reading: 2, waiting: 0 }, buildings: { wear: { waiting: 0 } } })).toBe(false);
    expect(settled({ booted: true, queue: { attach: 0, reading: 0, waiting: 0 }, buildings: { wear: { waiting: 0 } } })).toBe(true);
    expect(settled({ booted: true })).toBe(true);
  });

  it('reports the libraries a boot wrote', () => {
    expect(writes({ on: true, kits: { hit: 8 }, wear_world: { miss: 2, wrote: 2 }, plots_tiles: { hit: 14, wrote: 0 } })).toEqual({ wear_world: 2 });
    expect(writes(null)).toEqual({});
    const line = warmLine([{ spec: '', ok: true, readyMs: 9000, settledMs: 500, wrote: {} }, { spec: 'spawn=chandni_chowk_east', ok: true, readyMs: 11000, settledMs: 2000, wrote: { wear_world: 2 } }], 25000);
    expect(line).toBe('WARM ok in 25 s: plain ready 9000 ms, settled 500 ms, wrote nothing | spawn=chandni_chowk_east ready 11000 ms, settled 2000 ms, wrote wear_world 2');
    expect(warmLine([{ spec: '', ok: false, reason: 'boot hung' }], 1000)).toBe('WARM PARTIAL in 1 s: plain FAILED (boot hung)');
  });

  it('runs in a snapshot and on a new play copy, with --no-warm to skip it', () => {
    for (const f of ['snapshot.mjs', 'playcopy.mjs']) {
      const src = fs.readFileSync(here(f), 'utf8');
      expect(src, f).toMatch(/import\('\.\/warmstores\.mjs'\)\)\.warmStores\(/);
      expect(src, f).toMatch(/--no-warm/);
    }
  });
});
