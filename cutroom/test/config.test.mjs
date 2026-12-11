import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { readConfig, checkConfig, PARTS } from '../src/config.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const DEMO = path.join(FIX, '..', '..', 'fixtures', 'demo');

describe('project config', () => {
  it('resolves every part against the config folder and finds all ok on the demo', async () => {
    const cfg = readConfig(path.join(DEMO, 'cutroom.config.json'));
    expect(cfg.errors).toEqual([]);
    expect(cfg.builtin).toBe('footage');
    expect(cfg.paths.adapter).toBe(path.resolve(FIX, '..', '..', 'adapters', 'footage', 'index.mjs'));
    expect(cfg.paths.rules).toEqual([path.join(DEMO, 'rules', 'house.md')]);
    const rows = await checkConfig(cfg);
    expect(rows.map((r) => r.part)).toEqual(PARTS);
    expect(rows.filter((r) => !r.ok)).toEqual([]);
  });

  it('names each broken part', async () => {
    const rows = await checkConfig(readConfig(path.join(FIX, 'bad', 'cutroom.config.json')));
    expect(Object.fromEntries(rows.map((r) => [r.part, r.ok]))).toEqual({ adapter: false, style: false, pieces: false, output: true, rules: false });
    expect(rows[0].detail).toMatch(/missing method capture/);
  });

  it('refuses a missing file, unknown fields, missing paths and a look that breaks the schema', async () => {
    expect(readConfig(path.join(FIX, 'nope.json')).errors[0]).toMatch(/no file at/);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cutroom-config-'));
    try {
      const f = path.join(tmp, 'cutroom.config.json');
      fs.writeFileSync(f, JSON.stringify({ adapter: './a.mjs', style: './s', pieces: '', colour: 1, rules: 'x' }));
      expect(readConfig(f).errors).toEqual([
        'config: colour is not a known field (fields: adapter, style, pieces, output, rules)',
        'config: pieces is required, a path',
        'config: output is required, a path',
        'config: rules must be a list of paths',
      ]);
      fs.mkdirSync(path.join(tmp, 's', 'looks'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 's', 'looks', 'bad.json'), JSON.stringify({ id: 'bad', grade: { contrast: 9 } }));
      fs.writeFileSync(f, JSON.stringify({ adapter: './a.mjs', style: './s', pieces: './s', output: './o/deep' }));
      const rows = await checkConfig(readConfig(f));
      const style = rows.find((r) => r.part === 'style');
      expect(style.ok).toBe(false);
      expect(style.detail).toMatch(/looks\/bad.json: grade.contrast must be at most 3/);
      expect(rows.find((r) => r.part === 'output')).toMatchObject({ ok: true, detail: 'made on first use' });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
