import { describe, it, expect } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { bootWithRetry } from './bootretry.mjs';

/** A fake driver whose boots answer `readies` in turn; counts opens, closes and samples. */
function fake(readies, { sample = true } = {}) {
  const d = { opens: 0, closes: 0, samples: [], readies: [...readies] };
  d.drv = {
    waitReady: async () => d.readies.shift(),
    ...(sample ? { sampleHang: (page, file) => { d.samples.push({ page: page.n, file }); return { file: 'harness/reports/boot_hangs/x.txt', top: 'WorkerThreadPool::wait (Godot)' }; } } : {}),
  };
  d.open = async () => { const n = ++d.opens; return { page: { n, close: async () => { d.closes++; } }, log: { n } }; };
  return d;
}
const opts = { print: () => {}, hangDir: path.join(os.tmpdir(), 'bootretry-test') };
const HUNG = { ok: false, hung: true, reason: 'the game hung while it booted, no snapshot for 10 s' };

describe('bootWithRetry', () => {
  it('keeps a boot that is ready the first time', async () => {
    const d = fake([{ ok: true }]);
    const r = await bootWithRetry(d.drv, d.open, opts);
    expect(r.ready.ok).toBe(true);
    expect(r.bootRetry).toBe(null);
    expect(d.opens).toBe(1);
    expect(d.samples.length).toBe(0);
  });

  it('samples a hung boot, closes it and boots once more', async () => {
    const d = fake([HUNG, { ok: true }]);
    const lines = [];
    const r = await bootWithRetry(d.drv, d.open, { ...opts, label: 'shoot a/b', print: (l) => lines.push(l) });
    expect(r.ready.ok).toBe(true);
    expect(d.opens).toBe(2);
    expect(d.closes).toBe(1);
    expect(r.page.n).toBe(2);
    expect(r.log.n).toBe(2);
    expect(d.samples).toHaveLength(1);
    expect(d.samples[0].page).toBe(1);
    expect(path.basename(d.samples[0].file)).toMatch(/^shoot_a_b-.*\.txt$/);
    expect(r.bootRetry).toMatchObject({ reason: HUNG.reason, sample: 'harness/reports/boot_hangs/x.txt', mainThread: 'WorkerThreadPool::wait (Godot)' });
    expect(lines.join('\n')).toMatch(/boot retry shoot a\/b: the game hung/);
  });

  it('retries only once and names both boots when the second hangs too', async () => {
    const d = fake([HUNG, { ...HUNG, reason: 'hung again' }]);
    const r = await bootWithRetry(d.drv, d.open, opts);
    expect(d.opens).toBe(2);
    expect(r.ready.ok).toBe(false);
    expect(r.ready.reason).toBe('hung again (after a boot retry; first boot: ' + HUNG.reason + ')');
  });

  it('never retries a boot that failed without hanging, or when told not to', async () => {
    const d = fake([{ ok: false, reason: 'the game exited (code 1) before it was ready' }]);
    const r = await bootWithRetry(d.drv, d.open, opts);
    expect(d.opens).toBe(1);
    expect(r.bootRetry).toBe(null);
    const d2 = fake([HUNG]);
    const r2 = await bootWithRetry(d2.drv, d2.open, { ...opts, noRetry: true });
    expect(d2.opens).toBe(1);
    expect(r2.ready.hung).toBe(true);
  });

  it('retries without a sample on a driver that cannot take one (the web driver)', async () => {
    const d = fake([HUNG, { ok: true }], { sample: false });
    const r = await bootWithRetry(d.drv, d.open, opts);
    expect(r.ready.ok).toBe(true);
    expect(r.bootRetry.sample).toBe(null);
  });
});
