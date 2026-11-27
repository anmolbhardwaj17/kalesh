import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROW_RATIO_MAX, judgeCost, judgeRatio, parseSessionArgs, pairStats, pairText, perfWindowConfig, refKey, refRatio, waitQuiet, windowText, windowVerdict } from './perfwindow.mjs';

// P2-108: perf only in a quiet window, a same-run reference, the median of 8 pairs with the largest dropped.
describe('perf window (P2-108)', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, sleep: async (ms) => { t += ms; } };
  };

  it('starts at once on a quiet machine and prints the load at start', async () => {
    const c = clock();
    const w = await waitQuiet({ limit: 6, waitMs: 60000, pollMs: 5000, load: () => 2.1, ...c });
    expect(w).toMatchObject({ loadStart: 2.1, load: 2.1, quiet: true, forced: false, waitedMs: 0 });
    expect(windowText(w)).toContain('load 2.1 at start (limit 6, waited 0 s)');
  });

  it('waits for the load to fall under the limit', async () => {
    const c = clock();
    const loads = [9, 8, 7, 5.5, 5];
    const seen = [];
    const w = await waitQuiet({ limit: 6, waitMs: 60000, pollMs: 5000, load: () => loads.shift(), onWait: (l) => seen.push(l), ...c });
    expect(w).toMatchObject({ loadStart: 9, load: 5.5, quiet: true, forced: false, waitedMs: 15000 });
    expect(seen).toEqual([9, 8, 7]);
  });

  it('a run forced above the limit is marked not clean and does not judge the budget', async () => {
    const c = clock();
    const w = await waitQuiet({ limit: 6, waitMs: 30000, pollMs: 5000, load: () => 11, ...c });
    expect(w).toMatchObject({ quiet: false, forced: true, waitedMs: 30000 });
    expect(windowText(w)).toContain('FORCED above the limit');
    const v = windowVerdict({ loads: [w.load, 10.4], limit: 6 });
    expect(v.clean).toBe(false);
    expect(v.reasons[0]).toContain('load 11.0 over the quiet limit 6');
    // over the budget and under it: neither fails nor passes
    expect(judgeCost({ ms: 2.4, budget: 2, clean: v.clean }).level).toBe('not_judged');
    expect(judgeCost({ ms: 1.2, budget: 2, clean: v.clean }).level).toBe('not_judged');
    expect(judgeCost({ ms: 2.4, budget: 2, clean: true }).level).toBe('fail');
    expect(judgeCost({ ms: 1.9, budget: 2, clean: true }).level).toBe('ok');
  });

  it('pairs that spread wider than the budget are not judged, unless every kept pair is over it (P2-155 round 3)', () => {
    // the round 2 verifier read of the props street: 0.44 ms at a spread of 0.61 against 0.3 ms
    const noisy = windowVerdict({ loads: [4.1], limit: 6, spread: 0.61, minMs: 0.14, budget: 0.3 });
    expect(noisy.clean).toBe(false);
    expect(noisy.reasons[0]).toContain('spread 0.61 ms, wider than the budget 0.3 ms');
    expect(windowVerdict({ loads: [3], limit: 6, spread: 0.06, minMs: 0.07, budget: 0.3 }).clean).toBe(true);
    // every kept pair over the budget: a sure fail, judged
    expect(windowVerdict({ loads: [3], limit: 6, spread: 0.9, minMs: 0.5, budget: 0.3 }).clean).toBe(true);
    // no budget given: the spread is printed only
    expect(windowVerdict({ loads: [3], limit: 6, spread: 0.9 }).clean).toBe(true);
  });

  it('a load spike during the measure makes it not clean even after a quiet start', () => {
    expect(windowVerdict({ loads: [2, 3, 6.5], limit: 6 }).clean).toBe(false);
    expect(windowVerdict({ loads: [2, 3, 6], limit: 6 }).clean).toBe(true);
    expect(windowVerdict({ loads: [], limit: 6 }).clean).toBe(false);
  });

  it('judges the reference ratio: a shared GPU is not clean even at a low load', () => {
    expect(refRatio(22, 20)).toBe(1.1);
    expect(refRatio(22, null)).toBe(null);
    const shared = windowVerdict({ loads: [2], limit: 6, refMs: 27, quietRefMs: 20, maxRefRatio: 1.25 });
    expect(shared.clean).toBe(false);
    expect(shared.ratio).toBe(1.35);
    expect(shared.reasons.join(' ')).toContain('GPU is shared');
    const ok = windowVerdict({ loads: [2], limit: 6, refMs: 21, quietRefMs: 20, maxRefRatio: 1.25 });
    expect(ok).toMatchObject({ clean: true, ratio: 1.05 });
    expect(windowText(ok)).toContain('ref 21.00 ms x1.05 of quiet');
    const noRef = windowVerdict({ loads: [2], limit: 6, refMs: 21 });
    expect(noRef.clean).toBe(true);
    expect(noRef.notes[0]).toContain('ratio not judged');
  });

  it('median of 8 pairs drops the single largest and reports the spread', () => {
    // the P2-104 shape: one shared-GPU outlier of 4.7 ms among pairs near 1.9
    const s = pairStats([1.9, 1.85, 4.7, 1.95, 1.8, 2.0, 1.88, 1.92]);
    expect(s).toMatchObject({ ms: 1.9, n: 8, kept: 7, dropped: [4.7], min: 1.8, max: 2.0, spread: 0.2 });
    expect(pairText(s)).toBe('1.900 ms (median of 7 of 8, dropped 4.7, spread 0.20: 1.80 to 2.00)');
    // too few pairs keep them all
    expect(pairStats([1, 2, 3]).dropped).toEqual([]);
    expect(pairStats([1, 2, 3, 9]).ms).toBe(2);
    expect(pairStats([])).toBe(null);
    expect(pairStats([null, NaN, 1.5]).n).toBe(1);
  });

  it('reads the limit from kit.config.json and the quiet reference from perf_budgets.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perfwindow-'));
    fs.mkdirSync(path.join(dir, 'harness', 'verify'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'harness', 'kit.config.json'), JSON.stringify({ perfWindow: { quietLoad: 4, maxRefRatio: 1.2 } }));
    fs.writeFileSync(path.join(dir, 'harness', 'verify', 'perf_budgets.json'), JSON.stringify({ perfReference: { ballastN: 900, quietFrameMs: { 'metal/parked': 18.5 } } }));
    const cfg = perfWindowConfig({ root: dir, env: {} });
    expect(cfg).toMatchObject({ quietLoad: 4, maxRefRatio: 1.2, pairs: 8, reference: { ballastN: 900, quietFrameMs: { 'metal/parked': 18.5 } } });
    expect(perfWindowConfig({ root: dir, env: { HARNESS_QUIET_LOAD: '8', HARNESS_QUIET_WAIT_MS: '0' } })).toMatchObject({ quietLoad: 8, waitMs: 0 });
    expect(perfWindowConfig({ root: path.join(dir, 'none'), env: {} })).toMatchObject({ quietLoad: 6, reference: { ballastN: 1200 } });
    fs.rmSync(dir, { recursive: true, force: true });
    expect(refKey('Metal', false)).toBe('metal/parked');
    expect(refKey('vulkan', true)).toBe('vulkan/shown');
  });

  it('the repo config sets the quiet limit to 6 on this machine', () => {
    expect(perfWindowConfig({ env: {} }).quietLoad).toBe(6);
  });
});

describe('row cost against the mule row (P2-464)', () => {
  const mule = 0.5;
  it('ratio 1.33 is ok, 1.40 fails, at the 1.35 line', () => {
    expect(ROW_RATIO_MAX).toBe(1.35);
    const ok = judgeRatio({ ms: 0.665, refMs: mule, loadMax: 2 });
    expect(ok.level).toBe('ok');
    expect(ok.ratio).toBeCloseTo(1.33, 3);
    const bad = judgeRatio({ ms: 0.7, refMs: mule, loadMax: 2 });
    expect(bad.level).toBe('fail');
    expect(bad.ratio).toBeCloseTo(1.4, 3);
    expect(bad.message).toContain('ratio 1.40, line 1.35');
  });
  it('the line itself passes', () => {
    expect(judgeRatio({ ms: 0.675, refMs: mule, loadMax: 1 }).level).toBe('ok');
  });
  it('load 7 is not judged (quiet limit 6), whatever the ratio', () => {
    expect(judgeRatio({ ms: 0.665, refMs: mule, loadMax: 7 }).level).toBe('not_judged');
    const v = judgeRatio({ ms: 0.7, refMs: mule, loadMax: 7 });
    expect(v.level).toBe('not_judged');
    expect(v.message).toContain('load 7.0 over the quiet limit 6');
    expect(judgeRatio({ ms: 0.7, refMs: mule, loadMax: 6 }).level).toBe('fail');
  });
  it('a window that is not clean, or no mule reading, is not judged; no body reading fails', () => {
    expect(judgeRatio({ ms: 0.6, refMs: mule, loadMax: 2, clean: false }).level).toBe('not_judged');
    expect(judgeRatio({ ms: 0.6, refMs: null, loadMax: 2 }).level).toBe('not_judged');
    expect(judgeRatio({ ms: null, refMs: mule, loadMax: 2 }).level).toBe('fail');
  });
  it('the CLI parses --ratio and refuses a wrong value or a stray flag', () => {
    expect(parseSessionArgs(['--ratio', '0.762/0.567', '--load', '1.8']).opts).toMatchObject({ bodyMs: 0.762, muleMs: 0.567, load: '1.8' });
    expect(parseSessionArgs(['--ratio', '0.8']).error).toContain('--ratio wants');
    expect(parseSessionArgs(['--load', '3']).error).toContain('go with --ratio');
    expect(parseSessionArgs(['--ratoi', '1/2']).error).toContain('unknown argument --ratoi');
  });
});
