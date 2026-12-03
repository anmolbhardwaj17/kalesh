import { describe, expect, it } from 'vitest';
import { lightCalDelta, markLoad, rowsOf, shareOf, shareText } from './frameline_lib.mjs';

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
