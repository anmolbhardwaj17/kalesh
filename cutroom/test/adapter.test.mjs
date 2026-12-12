import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { validateAdapter, loadAdapter, checkCaptureOptions, capture, METHODS, pickSubjects, scoutClips } from '../src/adapter.mjs';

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

  it('picks a piece\'s scout subjects from its brief: the list wins, else whole words of its text, never its never list', () => {
    const list = { subjects: [{ id: 'pd01_top' }, { id: 'pd01_market_fp_n' }, { id: 'pd01_market_fp_s' }, { id: 'pd01_stand' }], banned: [{ id: 'pd01_south_drive', why: 'outside' }] };
    const brief = { id: 'b', idea: 'from pd01_top down', structure: [{ what: 'through pd01_stand into pd01_market_fp_n' }], never: ['never pd01_market_fp_s'] };
    // the adapter's order, not the brief's; pd01_market_fp_s only in never; pd01_top_x would not match pd01_top
    expect(pickSubjects(brief, list)).toEqual({ ids: ['pd01_top', 'pd01_market_fp_n', 'pd01_stand'], by: 'text', errors: [] });
    expect(pickSubjects({ id: 'b', idea: 'pd01_top_x and xpd01_stand' }, list).ids).toEqual([]);
    expect(pickSubjects({ ...brief, subjects: ['pd01_market_fp_s'] }, list)).toEqual({ ids: ['pd01_market_fp_s'], by: 'subjects', errors: [] });
    expect(pickSubjects({ id: 'b', subjects: ['pd01_south_drive', 'zz'] }, list).errors).toEqual([
      'brief b: subject pd01_south_drive is banned (outside)',
      'brief b: subject zz is not a subject of the adapter (pd01_top, pd01_market_fp_n, pd01_market_fp_s, pd01_stand)',
    ]);
    expect(pickSubjects({ id: 'b', idea: 'a street' }, list).errors).toEqual([expect.stringMatching(/^brief b names no subject of the adapter/)]);
  });

  it('names a scout\'s clips: its clips, else the shots of its stills, once each', () => {
    expect(scoutClips({ clips: [{ id: 'a' }, { id: 'b' }, { id: 'a' }] })).toEqual(['a', 'b']);
    expect(scoutClips({ stills: [{ shot: 'pd01_top' }, { shot: 'pd01_top' }, { shot: 'pd01_stand' }] })).toEqual(['pd01_top', 'pd01_stand']);
    expect(scoutClips({ log: 'x', stills: [] })).toEqual([]);
    expect(scoutClips(null)).toEqual([]);
  });
});
