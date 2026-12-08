#!/usr/bin/env node
// Boot stores warm-up (P2-1029): a snapshot (snapshot.mjs) or a play copy (playcopy.mjs) gets the baked store cloned from
// the main checkout, but the boot stores the game writes itself are keyed on code the main checkout may never have booted:
// the golden street's wear plans (wear_decals.gd: the code closure of the streamed world, so any world code change), the
// libraries the offline step brings up to date (tools/libs/bake.mjs: kits, landmarks, infra, plots, platform cars) and the
// room images. The first boot at each place then rebuilds and writes them (about 1 to 4 s once), and the freshly cloned
// files are cold in the file cache, so the first verify --quick of a fresh snapshot after a world code change read
// city_chandni_walk 12.7 s and city_mirror 10.6 s against the 10 s load budget (8db150bcc, 2026-12-04).
// This tool pays that once before any check: the offline libraries step (when the folder has tools/), then one boot off
// screen per warm spec (kit.config.json warmStores.specs, default the plain start and spawn=chandni_chowk_east: the places
// the quick set boots) held until the streaming queue and the wear marks have settled, so every store the game writes at
// those places is written. Nothing is checked here: a boot that fails is printed and the snapshot goes on.
//   node harness/bin/warmstores.mjs [--dir <checkout or play copy>] [--specs "|spawn=chandni_chowk_east"] [--settle-s 40]
// Takes the heavy lock (a game run). Prints one WARM line: per spec the ready time and what the boot wrote.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, config, parseArgs } from './lib.mjs';

export const DEFAULT_SPECS = ['', 'spawn=chandni_chowk_east'];

/** The warm specs: an explicit "a|b" list, else kit.config.json warmStores.specs, else DEFAULT_SPECS. Pure. */
export function warmSpecs(arg, cfg = {}) {
  if (typeof arg === 'string') return arg.split('|').map((s) => s.trim());
  const c = cfg?.warmStores?.specs;
  return Array.isArray(c) && c.length ? c.map(String) : DEFAULT_SPECS.slice();
}

/**
 * True when a booted world has nothing left that writes a store: the stream queue is empty and no tile waits for its
 * wear marks (buildings.gd _wear_wait). Pure: reads state().world.
 */
export function settled(world) {
  if (!world || !world.booted) return false;
  const q = world.queue || {};
  const busy = ['attach', 'reading', 'waiting'].some((k) => Number(q[k] || 0) > 0);
  const wear = Number(world.buildings?.wear?.waiting || 0);
  return !busy && wear === 0;
}

/** What a boot did to the store: libraries it wrote (wrote, stale, miss counts) from state().world.baked. Pure. */
export function writes(baked) {
  const out = {};
  for (const [lib, s] of Object.entries(baked || {})) {
    if (!s || typeof s !== 'object') continue;
    const n = Number(s.wrote || 0);
    if (n > 0) out[lib] = n;
  }
  return out;
}

/** The one line a run prints. rows: [{spec, ok, readyMs, settledMs, wrote, reason}]. Pure. */
export function warmLine(rows, ms) {
  const parts = rows.map((r) => {
    const name = r.spec || 'plain';
    if (!r.ok) return `${name} FAILED (${r.reason})`;
    const w = Object.entries(r.wrote || {}).map(([k, v]) => `${k} ${v}`).join(', ');
    return `${name} ready ${r.readyMs} ms, settled ${r.settledMs} ms, wrote ${w || 'nothing'}`;
  });
  return `WARM ${rows.every((r) => r.ok) ? 'ok' : 'PARTIAL'} in ${Math.round(ms / 1000)} s: ${parts.join(' | ')}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Warms the stores of the game in `dir` (a checkout with game/, or a play copy). Returns {ok, line, rows, libs}.
 * opts: {specs, settleS, libs (run the offline libraries step when the folder has it, default true), lock (take the heavy
 * lock, default true)}.
 */
export async function warmStores(dir, opts = {}) {
  const t0 = Date.now();
  const project = path.join(path.resolve(dir), 'game');
  if (!fs.existsSync(path.join(project, 'project.godot'))) return { ok: false, line: `WARM skipped: no game/project.godot in ${dir}`, rows: [] };
  const specs = opts.specs || warmSpecs(undefined, config());
  const settleMs = Math.max(0, Number(opts.settleS ?? 40)) * 1000;
  const release = opts.lock === false ? () => {} : await (await import('./heavylock.mjs')).acquire('warmstores');
  const rows = [];
  let libs = null;
  try {
    // the offline step first (its pool builds faster than a boot in script); a play copy has no tools/, its boot writes back
    const tool = path.join(path.resolve(dir), 'tools', 'libs', 'bake.mjs');
    if (opts.libs !== false && fs.existsSync(tool)) {
      const r = spawnSync(process.execPath, [tool], { cwd: path.resolve(dir), encoding: 'utf8', timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      libs = { ok: r.status === 0, built: out.split('\n').filter((l) => /built [1-9]|stale [1-9]/.test(l)).map((l) => l.replace(/^bake_libs: /, '').trim()) };
    }
    const { loadDriver } = await import('./driver.mjs');
    const prev = process.env.HARNESS_GODOT_PROJECT;
    process.env.HARNESS_GODOT_PROJECT = project;
    try {
      const DRV = await loadDriver(config());
      const { browser } = await DRV.launch();
      try {
        for (const spec of specs) {
          const b0 = Date.now();
          const { page } = await DRV.openPage(browser, { query: spec });
          const row = { spec, ok: false, readyMs: null, settledMs: null, wrote: {}, reason: null };
          try {
            const ready = await DRV.waitReady(page, 120000);
            if (!ready.ok) { row.reason = ready.reason; continue; }
            row.readyMs = Date.now() - b0;
            let world = null;
            const s0 = Date.now();
            while (Date.now() - s0 < settleMs) {
              world = (await DRV.debugCall(page, 'state', [], 15000)).value?.world || null;
              if (settled(world)) break;
              await sleep(500);
            }
            // a last read: the store's counts after the settle (a write on the pool lands within the settle)
            world = (await DRV.debugCall(page, 'state', [], 15000)).value?.world || world;
            row.settledMs = Date.now() - s0;
            row.wrote = writes(world?.baked);
            row.ok = !!world?.booted;
            if (!row.ok) row.reason = 'the world never booted';
            else if (!settled(world)) row.reason = `not settled after ${Math.round(settleMs / 1000)} s`;
          } finally {
            await page.close().catch(() => {});
            rows.push(row);
          }
        }
      } finally { await browser.close(); }
    } finally {
      if (prev === undefined) delete process.env.HARNESS_GODOT_PROJECT; else process.env.HARNESS_GODOT_PROJECT = prev;
    }
  } finally { release(); }
  const libsPart = libs ? ` (libraries step ${libs.ok ? 'ok' : 'FAILED'}${libs.built.length ? `: ${libs.built.join('; ')}` : ''})` : '';
  return { ok: rows.every((r) => r.ok) && (!libs || libs.ok), line: warmLine(rows, Date.now() - t0) + libsPart, rows, libs };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    console.log('Usage: node harness/bin/warmstores.mjs [--dir <checkout or play copy>] [--specs "|spawn=chandni_chowk_east"] [--settle-s 40] [--no-libs]');
    return;
  }
  const dir = typeof args.dir === 'string' ? path.resolve(args.dir) : ROOT;
  const r = await warmStores(dir, { specs: typeof args.specs === 'string' ? warmSpecs(args.specs) : undefined, settleS: args['settle-s'] !== undefined ? Number(args['settle-s']) : undefined, libs: !args['no-libs'] });
  console.log(r.line);
  process.exitCode = r.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
