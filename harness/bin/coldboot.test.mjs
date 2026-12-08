import { describe, expect, it } from 'vitest';
import { coldBootLine, wantsWarmReboot } from './coldboot.mjs';
import { judgeBudgets, loadBudgets } from './perfbudget.mjs';

const budgets = loadBudgets();
const quiet = { clean: true, reasons: [] };
const judge = (loadMs) => judgeBudgets({ loadMs, budgets, windows: { load: quiet } });

describe('cold first boot (P2-1062)', () => {
  it('the red quick of 33f7f4c49: a cold 10424 ms first boot is rebooted and its warm boot judged', () => {
    const cold = judge(10424);
    expect(cold.fails.length).toBe(1);
    expect(wantsWarmReboot({ readyOk: true, fails: cold.fails })).toBe(true);
    // the same commit's warm boots in one session read 5617 and 5546 ms
    expect(judge(5617).fails).toEqual([]);
  });

  it('a real regression still fails: the warm boot is judged by the same budget', () => {
    expect(judge(10500).fails.length).toBe(1);
  });

  it('reboots only a ready boot that failed on load time alone', () => {
    expect(wantsWarmReboot({ readyOk: false, fails: ['load time 12000 ms is over the fail budget 10000 ms'] })).toBe(false);
    expect(wantsWarmReboot({ readyOk: true, fails: [] })).toBe(false);
    expect(wantsWarmReboot({ readyOk: true, fails: ['load time 12000 ms is over the fail budget 10000 ms', 'draw calls 1200 is over the fail budget 1000'] })).toBe(false);
  });

  it('a loaded window is not judged, so it is not rebooted', () => {
    const r = judgeBudgets({ loadMs: 12074, budgets, windows: { load: { clean: false, loadMax: 8.4, limit: 6, reasons: ['load 8.4 over the quiet limit 6'] } } });
    expect(r.fails).toEqual([]);
    expect(wantsWarmReboot({ readyOk: true, fails: r.fails })).toBe(false);
  });

  it('prints both times and the budget', () => {
    expect(coldBootLine(10424.4, 5617, 10000)).toBe('boot: cold first boot 10424 ms was over the fail budget 10000 ms; booted once more, the warm boot 5617 ms is judged (P2-1062)');
  });
});
