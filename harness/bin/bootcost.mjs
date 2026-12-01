#!/usr/bin/env node
// Boot and teleport cost (P2-509): boots the game at each spec (a query: '' is the plain boot, spawn=<pin> a city
// start, style-off=baked the libraries built in script: the before of P2-509), records the wall time from launch to
// ready, the city's own load time and boot profile (state().world.boot, world.baked), then teleports through named
// places of harness/data/fixtures/stream_routes.json (each arrives from the last, so the ring is new) and records each
// teleport's wall time. Specs are separated by "|"; they alternate within a run, so an A/B shares the machine's load
// (the before of P2-509: "style-off=baked,preload|style-off=baked,preload&spawn=chandni_chowk_east|spawn=...").
//   node harness/bin/bootcost.mjs [--specs "|spawn=chandni_chowk_east"] [--runs 3] [--teleports connaught_place,pragati_maidan]
//        [--out harness/reports/bootcost.json] [--label before]
// Prints the 1 minute load average with every boot (a time counts only in a quiet window, load 6 or less, kit.config.json
// perfWindow.quietLoad) and medians over the quiet boots. Takes the heavy lock. Exit 1 when a boot or teleport failed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, nowISO, parseArgs, config, git } from './lib.mjs';
import { loadDriver } from './driver.mjs';

const args = parseArgs(process.argv.slice(2));
const str = (v, d = '') => (typeof v === 'string' ? v : d);

/** Median of numbers (null for none). */
export function median(xs) {
  const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  return a.length ? a[Math.floor((a.length - 1) / 2)] : null;
}

async function main() {
  const specs = str(args.specs, '|spawn=chandni_chowk_east').split('|');
  const quiet = Number(config().perfWindow?.quietLoad ?? 6);
  const runs = Number(args.runs || 3);
  const tps = str(args.teleports, 'connaught_place,pragati_maidan').split(',').filter(Boolean);
  const places = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/fixtures/stream_routes.json'), 'utf8')).places;
  await (await import('./heavylock.mjs')).acquire('bootcost');
  const DRV = await loadDriver(config());
  const { browser } = await DRV.launch();
  const rows = [];
  let bad = 0;
  try {
    for (let i = 0; i < runs; i++) {
      for (const query of specs) {
        const load = os.loadavg()[0];
        const t0 = Date.now();
        const { page, log } = await DRV.openPage(browser, { query });
        const ready = await DRV.waitReady(page, 90000);
        const readyMs = ready.ok ? Date.now() - t0 : null;
        const row = { query, run: i + 1, load: Math.round(load * 100) / 100, ok: ready.ok, readyMs, reason: ready.ok ? null : ready.reason, teleports: {} };
        if (ready.ok) {
          const st = await DRV.debugCall(page, 'state');
          const w = st.value?.world || {};
          row.worldLoadMs = w.loadMs ?? null;
          row.boot = w.boot || null;
          row.baked = w.baked || null;
          row.burst = w.lastBurst || null;
          {
            for (const id of tps) {
              const at = places[id]?.at;
              if (!at) { row.teleports[id] = { ok: false, reason: 'no such place' }; continue; }
              const w0 = Date.now();
              const r = await DRV.debugCall(page, 'teleport', [at], 30000);
              row.teleports[id] = { ok: r.ok && r.value === true, ms: Date.now() - w0 };
              if (!row.teleports[id].ok) bad++;
            }
          }
        } else bad++;
        row.errors = [...log.errors, ...(log.loadWarnings || [])].map((e) => e.text).slice(0, 3); // P2-759: fence timeouts stay listed here
        row.marks = log.lines.filter((l) => /^tiles: .*streaming/.test(l.trim())).map((l) => l.trim().slice(0, 600));
        await page.close().catch(() => {});
        rows.push(row);
        const tp = Object.entries(row.teleports).map(([k, v]) => `${k} ${v.ok ? v.ms + ' ms' : 'FAIL'}`).join(', ');
        const ff = row.boot?.firstFrameMs > 0 && row.boot?.readyAtMs > 0 ? readyMs - (row.boot.readyAtMs - row.boot.firstFrameMs) : null;
        row.firstFrameMs = ff;
        console.log(`  [${query || 'plain'}] #${i + 1} load ${row.load}: ${ready.ok ? `ready ${readyMs} ms, first frame ${ff} ms (world ${row.worldLoadMs} ms)` : 'FAIL ' + row.reason}${tp ? ' | teleport ' + tp : ''}${row.errors.length ? ' | ERRORS ' + row.errors[0].slice(0, 160) : ''}`);
        for (const m of row.marks || []) console.log(`      ${m}`);
      if (row.boot?.laps) console.log(`      boot laps ${JSON.stringify(row.boot.laps)} prepare ${JSON.stringify(row.boot.prepareMs)} baked ${JSON.stringify(row.baked)}`);
      }
    }
  } finally { await browser.close(); }
  console.log('\nBOOTCOST');
  const summary = {};
  for (const q of specs) {
    const all = rows.filter((r) => r.query === q);
    const rs = all.filter((r) => r.load <= quiet).length ? all.filter((r) => r.load <= quiet) : all;
    const s = { ready: median(rs.map((r) => r.readyMs)), firstFrame: median(rs.map((r) => r.firstFrameMs)), world: median(rs.map((r) => r.worldLoadMs)), maxLoad: Math.max(...rs.map((r) => r.load)), boots: rs.length, quiet: rs.every((r) => r.load <= quiet) };
    for (const id of tps) s[id] = median(rs.map((r) => r.teleports[id]?.ok ? r.teleports[id].ms : NaN));
    summary[q || 'plain'] = s;
    console.log(`  ${q || 'plain'}: ready median ${s.ready} ms, first frame ${s.firstFrame} ms, world ${s.world} ms${tps.map((id) => s[id] != null ? `, ${id} ${s[id]} ms` : '').join('')} (${s.boots} boots, load up to ${s.maxLoad}${s.quiet ? '' : ', NOT QUIET'})`);
  }
  const out = path.resolve(ROOT, str(args.out, 'harness/reports/bootcost.json'));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ at: nowISO(), label: str(args.label) || null, commit: git('rev-parse --short HEAD') || null, runs, summary, rows }, null, 1));
  console.log(`report: ${path.relative(ROOT, out)}`);
  process.exitCode = bad ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
