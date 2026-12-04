import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compareRows, compareText, lightCalDelta, markLoad, rowsOf, shareOf, shareText } from './frameline_lib.mjs';

const res = (tag, hour, lightCal, views) => ({ ok: true, summary: { tag, hour, lightCal, views } });
const v = (gpu, cpu, calls, load, group = 'cp') => ({ group, gpuCostP95Ms: gpu, gpuCostP50Ms: gpu - 1, cpuGameP95Ms: cpu, cpuGameP50Ms: cpu - 1, cpuWithForcedDrawP95Ms: cpu + 10, drawCalls: calls, triangles: 2.5e6, loads: [load, load], loadMax: load, clean: load <= 6 });

describe('frameline rows', () => {
  it('takes the larger of the GPU cost and the game CPU as the frame', () => {
    const rows = rowsOf('frame_line_day', res('day', 15, false, { cp_trial_front_10m: v(9.4, 5.2, 1800, 3.1), pd01_market_fp_n: v(4.0, 5.6, 2100, 3.1, 'golden') }));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ view: 'cp_trial_front_10m', frameP95Ms: 9.4, bound: 'gpu', tag: 'day', hour: 15 });
    expect(rows[1]).toMatchObject({ frameP95Ms: 5.6, bound: 'cpu', group: 'golden' });
  });
  it('marks a row loaded over the compare limit of 4', () => {
    const rows = markLoad(rowsOf('x', res('day', 15, false, { a: v(9, 5, 100, 3.9), b: v(9, 5, 100, 4.1) })));
    expect(rows.map((r) => r.loaded)).toEqual([false, true]);
  });
  it('a missing GPU and CPU leaves no frame', () => {
    const rows = rowsOf('x', res('day', 15, false, { a: { drawCalls: 10 } }));
    expect(rows[0].frameP95Ms).toBeNull();
    expect(shareOf(rows[0]).msLeft.under12ms).toBeNull();
  });
});

describe('frameline share', () => {
  it('prints the ms left under each line and the draw calls left', () => {
    const [row] = markLoad(rowsOf('x', res('day', 15, false, { cp_trial_front_10m: v(9.4, 5.2, 1800, 3.1) })));
    const s = shareOf(row);
    expect(s.msLeft).toEqual({ under10ms: 0.6, under12ms: 2.6, under14ms: 4.6 });
    expect(s.callsLeft).toEqual({ underWarn: 700, underFail: 1700 });
    expect(shareText(s)).toMatch(/2.6 ms under 12ms/);
  });
  it('the light calibration delta pairs the same view and hour', () => {
    const rows = [
      ...rowsOf('a', res('day', 15, false, { cp_trial_front_10m: v(9.4, 5.2, 1800, 3) })),
      ...rowsOf('b', res('cal_day', 15, true, { cp_trial_front_10m: v(9.6, 5.1, 1800, 3) })),
      ...rowsOf('c', res('cal_1930', 19.5, true, { cp_trial_front_10m: v(9.6, 5.1, 1800, 3) })),
    ];
    const d = lightCalDelta(rows);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ view: 'cp_trial_front_10m', hour: 15, gpuP95Ms: 0.2, cpuP95Ms: -0.1, drawCalls: 0 });
  });
});

describe('frameline beside an earlier table (P2-1006)', () => {
  const before = markLoad(rowsOf('frame_line_day', res('day', 15, false, { a: v(12.0, 9.0, 2600, 11.4), gone: v(5, 2, 900, 9) })));
  const now = markLoad(rowsOf('frame_line_day', res('day', 15, false, { a: v(9.5, 4.0, 2650, 3.2), fresh: v(6, 2, 1000, 3.0) })));
  it('pairs rows by view and tag and prints the change now minus before with both loads', () => {
    const c = compareRows(before, now);
    const a = c.find((x) => x.view === 'a');
    expect(a.missing).toBeNull();
    expect(a.change).toMatchObject({ gpuP95Ms: -2.5, cpuP95Ms: -5, frameP95Ms: -2.5, drawCalls: 50, triangles: 0 });
    expect(a.framePct).toBe(-21);
    expect(a.before.loadMax).toBe(11.4);
    expect(a.now.loadMax).toBe(3.2);
    expect(compareText(a)).toContain('frame 12 -> 9.5 ms (-2.5, -21%)');
    expect(compareText(a)).toContain('load 11.4 -> 3.2');
  });
  it('lists a row only in one table instead of dropping it', () => {
    const c = compareRows(before, now);
    expect(c.find((x) => x.view === 'fresh').missing).toBe('before');
    expect(c.find((x) => x.view === 'gone').missing).toBe('now');
    expect(compareText(c.find((x) => x.view === 'gone'))).toContain('not remeasured');
    expect(compareText(c.find((x) => x.view === 'fresh'))).toContain('new row');
  });
  it('the same view at another tag is another row; a missing number leaves no change', () => {
    const night = markLoad(rowsOf('frame_line_1930', res('1930', 19.5, false, { a: { drawCalls: 10, loadMax: 3 } })));
    const c = compareRows(before, night);
    expect(c.filter((x) => x.view === 'a')[0].missing).toBe('before');
    const self = compareRows(night, night)[0];
    expect(self.change.frameP95Ms).toBeNull();
    expect(self.framePct).toBeNull();
    expect(compareRows(undefined, undefined)).toEqual([]);
  });
});

describe('frameline CLI refusals (scratch HARNESS_ROOT)', () => {
  const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), 'frameline.mjs');
  const run = (args) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'frameline-'));
    const rep = path.join(root, 'verify.json');
    fs.writeFileSync(rep, JSON.stringify({ scenarios: { frame_line_day: res('day', 15, false, { a: v(9, 4, 100, 3) }) } }));
    const out = path.join(root, 'out.json');
    const r = spawnSync(process.execPath, [cli, '--from', rep, '--out', out, ...args(root)], { env: { ...process.env, HARNESS_ROOT: root, HARNESS_STATE: 'local' }, encoding: 'utf8' });
    return { ...r, root, out };
  };
  it('a missing --against table prints the usage, exits 2 and writes nothing', () => {
    const r = run((root) => ['--against', path.join(root, 'nope.json')]);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('--against');
    expect(fs.existsSync(r.out)).toBe(false);
  });
  it('a file with no rows is refused the same way', () => {
    const r = run((root) => { const f = path.join(root, 'bad.json'); fs.writeFileSync(f, '{"x":1}'); return ['--against', f]; });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('not a frame line table');
  });
  it('a wrong flag prints the usage and exits non-zero', () => {
    const r = run(() => ['--bogus', '1']);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain('--against <table json>');
  });
  it('a good table is printed beside the new rows and kept under against', () => {
    const r = run((root) => { const f = path.join(root, 'old.json'); fs.writeFileSync(f, JSON.stringify({ rows: markLoad(rowsOf('frame_line_day', res('day', 15, false, { a: v(12, 4, 100, 11) }))) })); return ['--against', f]; });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('frame 12 -> 9 ms');
    expect(JSON.parse(fs.readFileSync(r.out, 'utf8')).against.rows).toHaveLength(1);
  });
});
