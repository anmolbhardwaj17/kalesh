#!/usr/bin/env node
// Boots the game again and again at spawn pins and counts hangs (P2-217: the proof for the boot deadlock fixes).
//   node harness/bin/bootloop.mjs --pins rajpath_india_gate,connaught_place,grey:kashmere_gate_isbt [--runs 10] [--after 8000] [--query <extra>]
// A pin `grey:<pin>` boots the grey drivable test (--grey) at that pin. Each boot is one fresh game run with no retry:
// it counts as ok when it says ready and its snapshots keep coming for --after ms; a hung one (waitReady: hung) is
// sampled into harness/reports/boot_hangs/. Prints one line a boot and a table, writes harness/reports/bootloop.json,
// exits 1 on any boot that was not ok. Takes the heavy lock (one heavy check on the machine at a time).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, nowISO, parseArgs, config, git } from './lib.mjs';
import { loadDriver } from './driver.mjs';
import { HANG_DIR } from './bootretry.mjs';

const args = parseArgs(process.argv.slice(2));
const str = (v) => (typeof v === 'string' ? v : '');

/** A pin spec as the query of its boot: "grey:<pin>" -> "grey&spawn=<pin>", "<pin>" -> "spawn=<pin>". */
export function pinQuery(spec, extra = '') {
  const [mode, pin] = spec.includes(':') ? spec.split(':') : ['', spec];
  return [mode, `spawn=${pin}`, extra].filter(Boolean).join('&');
}

/** Per pin: {runs, ok, hung, failed, maxReadyMs, medianReadyMs}. */
export function summarise(rows) {
  const out = {};
  for (const r of rows) {
    const s = (out[r.pin] ||= { runs: 0, ok: 0, hung: 0, failed: 0, ready: [] });
    s.runs++;
    if (r.ok) s.ok++;
    else if (r.hung) s.hung++;
    else s.failed++;
    if (r.readyMs != null) s.ready.push(r.readyMs);
  }
  for (const s of Object.values(out)) {
    const a = s.ready.sort((x, y) => x - y);
    s.maxReadyMs = a.length ? a[a.length - 1] : null;
    s.medianReadyMs = a.length ? a[Math.floor(a.length / 2)] : null;
    delete s.ready;
  }
  return out;
}

async function main() {
  const pins = str(args.pins).split(',').map((p) => p.trim()).filter(Boolean);
  if (!pins.length) { console.log('usage: node harness/bin/bootloop.mjs --pins <pin>[,grey:<pin>...] [--runs 10] [--after 8000] [--query <extra>]'); process.exit(2); }
  const runs = Number(args.runs || 10);
  const afterMs = Number(args.after || 8000);
  await (await import('./heavylock.mjs')).acquire('bootloop');
  const DRV = await loadDriver(config());
  const { browser } = await DRV.launch();
  const rows = [];
  try {
    for (let i = 0; i < runs; i++) {
      for (const pin of pins) {
        const t0 = Date.now();
        const { page, log } = await DRV.openPage(browser, { query: pinQuery(pin, str(args.query)) });
        let ready = await DRV.waitReady(page);
        const readyMs = ready.ok ? Date.now() - t0 : null;
        let sample = null;
        if (ready.ok) {
          // past ready the tiles keep streaming in: the snapshots must keep coming
          const end = Date.now() + afterMs;
          while (Date.now() < end) {
            const last = page.client?.lastSnapshotAt || 0;
            if (page.exited) { ready = { ok: false, reason: `the game exited (code ${page.exitCode}) after ready` }; break; }
            if (Date.now() - last > 5000) { ready = { ok: false, hung: true, reason: `snapshots stopped ${Math.round((Date.now() - last) / 1000)} s after ready` }; break; }
            await new Promise((r) => setTimeout(r, 100));
          }
        }
        if (!ready.ok && ready.hung && DRV.sampleHang) sample = DRV.sampleHang(page, path.join(HANG_DIR, `bootloop-${pin.replace(/[^a-zA-Z0-9_.-]/g, '_')}-${nowISO().replace(/[:.]/g, '-')}.txt`));
        await page.close().catch(() => {});
        const row = { pin, run: i + 1, ok: ready.ok, hung: !!ready.hung, readyMs, reason: ready.ok ? null : ready.reason, sample: sample?.file || null, mainThread: sample?.top || null, errors: log.errors.length, loadWarnings: log.loadWarnings?.length || 0 };
        rows.push(row);
        console.log(`  ${pin} #${i + 1}: ${ready.ok ? `ok, ready in ${(readyMs / 1000).toFixed(1)} s` : `${ready.hung ? 'HUNG' : 'FAIL'} ${ready.reason}${sample ? ` (sample ${sample.file})` : ''}`}${log.errors.length ? `, ${log.errors.length} console error(s): ${log.errors[0].text.slice(0, 160)}` : ''}`);
      }
    }
  } finally { await browser.close(); }
  const sum = summarise(rows);
  console.log('\nBOOTLOOP');
  for (const [pin, s] of Object.entries(sum)) console.log(`  ${pin}: ${s.ok}/${s.runs} ok, ${s.hung} hung, ${s.failed} failed; ready median ${((s.medianReadyMs ?? 0) / 1000).toFixed(1)} s, max ${((s.maxReadyMs ?? 0) / 1000).toFixed(1)} s`);
  const out = path.join(ROOT, 'harness', 'reports', 'bootloop.json');
  fs.writeFileSync(out, JSON.stringify({ at: nowISO(), commit: git('rev-parse --short HEAD') || null, runs, afterMs, summary: sum, rows }, null, 1));
  console.log(`report: ${path.relative(ROOT, out)}`);
  process.exitCode = rows.every((r) => r.ok) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
