import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { validateAdapter, loadAdapter, checkCaptureOptions, capture, METHODS } from '../src/adapter.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const fn = () => null;

describe('adapter contract', () => {
  it('has three methods', () => {
    expect(METHODS.map((m) => m.name)).toEqual(['subjects', 'scout', 'capture']);
  });

  it('names each missing method', () => {
    expect(validateAdapter({ subjects: fn, scout: fn, capture: fn })).toEqual([]);
    expect(validateAdapter({ default: { subjects: fn, scout: fn, capture: fn } })).toEqual([]);
    expect(validateAdapter({ subjects: fn })).toEqual(['adapter: missing method scout(plan, shapes)', 'adapter: missing method capture(plan, { level, shape })']);
    expect(validateAdapter({ subjects: fn, scout: 'no', capture: fn })).toEqual(['adapter: scout must be a function, got string']);
    expect(validateAdapter(null)).toEqual(['adapter: the module exports nothing']);
  });

  it('loads the stub adapter and refuses one without capture', async () => {
    const a = await loadAdapter(path.join(FIX, 'stub', 'adapter.mjs'));
    expect(a.subjects().subjects.length).toBe(2);
    await expect(loadAdapter(path.join(FIX, 'bad', 'adapter_no_capture.mjs'))).rejects.toThrow(/missing method capture/);
  });

  it('checks capture options: level previs or final, shape WxH', async () => {
    expect(checkCaptureOptions({ level: 'previs', shape: '1080x1920' })).toEqual([]);
    expect(checkCaptureOptions({ level: 'draft', shape: '1080' })).toEqual(['capture: level must be previs or final, got "draft"', 'capture: shape must be WxH, got "1080"']);
    const a = await loadAdapter(path.join(FIX, 'stub', 'adapter.mjs'));
    const plan = { shots: [{ id: 's01' }] };
    const out = await capture(a, plan, { level: 'final', shape: '1920x1080' });
    expect(out[0]).toMatchObject({ shot: 's01', level: 'final', shape: '1920x1080' });
    await expect(capture(a, plan, { level: 'final' })).rejects.toThrow(/shape must be WxH/);
  });
});
