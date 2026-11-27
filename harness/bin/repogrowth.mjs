#!/usr/bin/env node
// Repo growth per day (P2-512, scaling review 2026-11-27 R9): the bytes each day's commits added to .git (each new blob
// counted once, at its packed size on disk, on the day it first appears on the first-parent line of any branch), split by
// kind. The `gen` column is the generated sets genstore.mjs keeps out of git now (the test tile block, the per-tile layers
// JSON); `w/o gen` is the day's growth without them, which is what the same commits cost from P2-512 on.
//   node harness/bin/repogrowth.mjs [--days N] [--json]       (default the last 14 days)
// Loose objects count at their full zlib size until git gc packs them, so the last day or two read high.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETS } from './genstore.mjs';

const HERE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : HERE_ROOT;

export const KINDS = [
  ['gen', (p) => SETS.some((s) => p.startsWith(`${s.dir}/`))],
  ['look_proof', (p) => p.startsWith('harness/look_proof/')],
  ['map_renders', (p) => /^harness\/design\/map\/.*\.(png|svg|jpe?g)$/.test(p)],
  ['art', (p) => /^(public\/assets|game\/assets|game\/characters|game\/world\/kits\/textures)\//.test(p)],
  ['images', (p) => /\.(png|jpe?g|webp|gif|mp4)$/i.test(p)],
  ['state', (p) => p.startsWith('harness/state/')],
  ['other', () => true],
];
export const kindOf = (p) => KINDS.find(([, f]) => f(p))[0];

/**
 * Bytes added per day and kind. log: the text of `git log --raw --no-abbrev --format="C %ad" --date=short --reverse`;
 * sizes: Map blob sha -> bytes. A blob counts once (its first day); deletions (all-zero sha) and unknown blobs add 0.
 * Returns {day: {kind: bytes, total}}.
 */
export function growthByDay(log, sizes) {
  const seen = new Set();
  const out = {};
  let day = null;
  for (const l of String(log).split('\n')) {
    if (l.startsWith('C ')) { day = l.slice(2).trim(); continue; }
    if (!l.startsWith(':') || !day) continue;
    const [meta, ...paths] = l.split('\t');
    const sha = meta.split(' ')[3];
    if (!sha || /^0+$/.test(sha) || seen.has(sha)) continue;
    seen.add(sha);
    const bytes = sizes.get(sha) || 0;
    const kind = kindOf(paths[paths.length - 1] || '');
    const d = (out[day] ??= { total: 0 });
    d[kind] = (d[kind] || 0) + bytes;
    d.total += bytes;
  }
  return out;
}

/** The table lines for the last `days` days of growthByDay output (MB, one decimal). */
export function table(byDay, days = 14) {
  const names = KINDS.map(([k]) => k);
  const mb = (b) => ((b || 0) / 1048576).toFixed(1).padStart(10);
  const lines = [`${'day'.padEnd(10)} ${names.map((n) => n.padStart(10)).join(' ')} ${'total'.padStart(10)} ${'w/o gen'.padStart(10)}`];
  const keys = Object.keys(byDay).sort().slice(-days);
  for (const d of keys) lines.push(`${d.padEnd(10)} ${names.map((n) => mb(byDay[d][n])).join(' ')} ${mb(byDay[d].total)} ${mb(byDay[d].total - (byDay[d].gen || 0))}`);
  const sum = (f) => keys.reduce((s, d) => s + f(byDay[d]), 0);
  if (keys.length) {
    const n = keys.length;
    lines.push(`mean/day   ${names.map((k) => mb(sum((r) => r[k] || 0) / n)).join(' ')} ${mb(sum((r) => r.total) / n)} ${mb(sum((r) => r.total - (r.gen || 0)) / n)}`);
  }
  return lines;
}

function blobSizes(root) {
  const objs = execFileSync('git', ['rev-list', '--objects', '--all'], { cwd: root, maxBuffer: 1 << 30 });
  const out = execFileSync('git', ['cat-file', '--batch-check=%(objecttype) %(objectname) %(objectsize:disk) %(rest)'], { cwd: root, input: objs, maxBuffer: 1 << 30 }).toString();
  const sizes = new Map();
  for (const l of out.split('\n')) { const [t, sha, n] = l.split(' '); if (t === 'blob') sizes.set(sha, Number(n)); }
  return sizes;
}

export function main(argv) {
  const args = argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { console.log('Usage: node harness/bin/repogrowth.mjs [--days N] [--json]'); return 0; }
  const i = args.indexOf('--days');
  const days = i >= 0 ? Number(args[i + 1]) : 14;
  if (!Number.isInteger(days) || days < 1) { console.error('repogrowth: --days takes a whole number of days, 1 or more'); return 2; }
  const log = execFileSync('git', ['log', '--all', '--first-parent', '-m', '--raw', '--no-abbrev', '--format=C %ad', '--date=short', '--reverse'], { cwd: ROOT, maxBuffer: 1 << 30 }).toString();
  const byDay = growthByDay(log, blobSizes(ROOT));
  if (args.includes('--json')) { console.log(JSON.stringify(byDay, null, 1)); return 0; }
  console.log(`repo growth per day in MB (new blobs, packed size on disk), last ${days} days:`);
  for (const l of table(byDay, days)) console.log(l);
  return 0;
}

// realpath: a script under a symlinked folder (/var -> /private/var on macOS) must still run
const isMain = () => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (process.argv[1] && isMain()) process.exitCode = main(process.argv);
