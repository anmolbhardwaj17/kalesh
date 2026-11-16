// One boot of the game for a harness tool, with the hung boot rule of P2-216 (P2-217: verify, shoot and lookproof share
// it). A boot whose snapshots stop before ready (waitReady says hung: the main thread will never come back) is sampled
// (macOS `sample` of the game's main thread, into harness/reports/boot_hangs/), printed, and booted once more. The
// retry is a found game bug, not a pass to forget: every caller prints it and keeps it in its report.
import path from 'node:path';
import { ROOT, nowISO } from './lib.mjs';

export const HANG_DIR = path.join(ROOT, 'harness', 'reports', 'boot_hangs');

/**
 * Opens a page with `open()` (resolves {page, log}) and waits until it is ready with `drv.waitReady`. On a hung boot:
 * samples it (`drv.sampleHang`, when the driver has one), closes it and opens once more (unless noRetry).
 * Resolves {page, log, ready, loadMs, bootRetry}: bootRetry is null, or {reason, firstMs, sample, mainThread} of the
 * hung first boot; loadMs is the boot that is kept.
 */
export async function bootWithRetry(drv, open, { label = 'page', noRetry = false, print = console.log, now = Date.now, hangDir = HANG_DIR } = {}) {
  const t0 = now();
  let { page, log } = await open();
  let ready = await drv.waitReady(page);
  if (ready.ok || !ready.hung || noRetry) return { page, log, ready, loadMs: now() - t0, bootRetry: null };
  const stamp = nowISO().replace(/[:.]/g, '-');
  const file = path.join(hangDir, `${String(label).replace(/[^a-zA-Z0-9_.-]/g, '_')}-${stamp}.txt`);
  const sample = drv.sampleHang ? drv.sampleHang(page, file) : null;
  const bootRetry = { reason: ready.reason, firstMs: now() - t0, sample: sample?.file || null, mainThread: sample?.top || null };
  print(`  boot retry ${label}: ${ready.reason}${sample ? `; main thread: ${sample.top || '?'} (${sample.file})` : ''}`);
  await page.close().catch(() => {});
  const t1 = now();
  ({ page, log } = await open());
  ready = await drv.waitReady(page);
  if (!ready.ok) ready = { ...ready, reason: `${ready.reason} (after a boot retry; first boot: ${bootRetry.reason})` };
  return { page, log, ready, loadMs: now() - t1, bootRetry };
}
