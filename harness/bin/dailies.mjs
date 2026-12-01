#!/usr/bin/env node
// P2-764: the golden dailies. Shoots the nine eye-height finish views of zone PD-01 (harness/data/zone_views.json, all
// but pd01_top) by day (time=15) and by night (time=22) with traffic and people on, keeps the frames in
// harness/reports/dailies/runs/<date>_<hhmmss>_<sha>/, and writes harness/reports/dailies/<date>.jpg: one row per view,
// columns last day, today day, last night, today night, 1600 px wide. "Last" is the newest earlier run (an earlier
// commit the same day counts), so the orchestrator's evening line (GOLDEN_FINISH_PLAN.md section 8) compares two runs.
// Nothing else: no check, no rule, no dashboard feed (golden finish freeze).
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const USAGE = `usage: node harness/bin/dailies.mjs [--build] [--draw] [--date YYYY-MM-DD]
  (no flag)      shoot the nine PD-01 finish views at time=15 and time=22 (traffic and people on) and write the sheet
  --build        pass --build to the first shoot (the Godot import of this checkout)
  --draw         no game: draw the sheet again from the newest run already kept
  --date D       the sheet's date (default today, local)
Writes harness/reports/dailies/<date>.jpg (9 rows x 4 columns, 1600 px wide) and prints its size and the console errors.`;

export const ZONE = 'PD-01';
export const SCRIPT = 'harness/verify/scripts/golden_pd01_views.js';
export const LIGHTS = [{ light: 'day', time: 15 }, { light: 'night', time: 22 }];
export const COLUMNS = [{ run: 'last', light: 'day' }, { run: 'today', light: 'day' }, { run: 'last', light: 'night' }, { run: 'today', light: 'night' }];

/** The finish views of a zone: every view of zone_views.json but the top view (heading -1). */
export function finishViews(zoneViews, zone = ZONE) {
  const z = zoneViews[zone];
  if (!z || !Array.isArray(z.views)) throw new Error(`zone ${zone} has no views in zone_views.json`);
  return z.views.filter((v) => v[3] >= 0).map((v) => v[0]);
}

/** Pixel boxes of the sheet: a header band, then per view a label band and a row of 4 tiles 16:9. */
export function sheetLayout(views, { width = 1600, gap = 2, header = 26, label = 18 } = {}) {
  const colW = Math.floor(width / COLUMNS.length);
  const tileW = colW - gap;
  const tileH = Math.round((tileW * 9) / 16);
  const rowH = label + tileH + gap;
  const rows = views.map((view, r) => {
    const top = header + r * rowH;
    return { view, labelTop: top, tiles: COLUMNS.map((c, i) => ({ ...c, left: i * colW + Math.floor(gap / 2), top: top + label, width: tileW, height: tileH })) };
  });
  return { width, height: header + views.length * rowH, colW, tileW, tileH, header, label, rows };
}

/** The run folders under runsDir, oldest first (names sort by date and time). */
export function listRuns(runsDir) {
  if (!fs.existsSync(runsDir)) return [];
  return fs.readdirSync(runsDir).filter((d) => /^\d{4}-\d{2}-\d{2}_\d{4}/.test(d) && fs.statSync(path.join(runsDir, d)).isDirectory()).sort();
}

/** The run before `current` (null on the first run). */
export function lastRunBefore(runsDir, current) {
  const earlier = listRuns(runsDir).filter((d) => d < current);
  return earlier.length ? earlier[earlier.length - 1] : null;
}

const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const band = (w, h, s, size = 13, fill = '#16181c') => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="${fill}"/><text x="6" y="${Math.round(h * 0.74)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" fill="#e8e4da">${esc(s)}</text></svg>`);
const empty = (w, h, s) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="${h}" fill="#2a2d33"/><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#9a968e">${esc(s)}</text></svg>`);

/**
 * Draws the sheet. runs: { today: {dir, label}, last: {dir, label} | null }; frames are <dir>/<view>_<light>.png.
 * Returns { file, width, height, bytes, missing } (missing: the frames drawn as grey tiles).
 */
export async function drawSheet({ views, runs, file, quality = 88 }) {
  const L = sheetLayout(views);
  const parts = [];
  const lastLabel = runs.last ? runs.last.label : 'no earlier run';
  COLUMNS.forEach((c, i) => parts.push({ input: band(L.colW, L.header, `${c.run} ${c.light}: ${c.run === 'last' ? lastLabel : runs.today.label}`, 13, '#0f1114'), left: i * L.colW, top: 0 }));
  const missing = [];
  for (const row of L.rows) {
    parts.push({ input: band(L.width, L.label, row.view, 12), left: 0, top: row.labelTop });
    for (const t of row.tiles) {
      const run = runs[t.run];
      const f = run ? path.join(run.dir, `${row.view}_${t.light}.png`) : null;
      if (f && fs.existsSync(f)) parts.push({ input: await sharp(f).resize(t.width, t.height, { fit: 'cover' }).png().toBuffer(), left: t.left, top: t.top });
      else {
        if (run) missing.push(`${t.run} ${row.view}_${t.light}`);
        parts.push({ input: empty(t.width, t.height, run ? 'missing frame' : 'no earlier run'), left: t.left, top: t.top });
      }
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: L.width, height: L.height, channels: 3, background: '#16181c' } }).composite(parts).jpeg({ quality, mozjpeg: true }).toFile(file);
  return { file, width: L.width, height: L.height, bytes: fs.statSync(file).size, missing };
}

const pad = (n) => String(n).padStart(2, '0');
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const runLabel = (name, meta) => `${name.slice(0, 10)} ${name.slice(11, 13)}:${name.slice(13, 15)} ${meta?.sha || name.split('_')[2] || ''}`.trim();

async function main() {
  const ROOT = process.env.HARNESS_ROOT ? path.resolve(process.env.HARNESS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const { parseArgs, checkCliArgs } = await import('./lib.mjs');
  const args = parseArgs(process.argv.slice(2), { booleans: ['build', 'draw', 'help'] });
  const chk = checkCliArgs(args, ['build', 'draw', 'date', 'help'], USAGE);
  if (chk.exit !== null) { console.log(chk.text); process.exit(chk.exit); }
  if (args.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(args.date))) { console.log(`--date must be YYYY-MM-DD\n\n${USAGE}`); process.exit(2); }
  const DIR = path.join(ROOT, 'harness/reports/dailies');
  const RUNS = path.join(DIR, 'runs');
  const SHOTS = path.join(ROOT, 'harness/reports/shots');
  const views = finishViews(JSON.parse(fs.readFileSync(path.join(ROOT, 'harness/data/zone_views.json'), 'utf8')));
  const now = new Date();
  const date = args.date ? String(args.date) : localDate(now);
  let current;
  let errors = 0;
  let failed = false;
  if (args.draw) {
    current = listRuns(RUNS).pop();
    if (!current) { console.log('dailies: no run kept yet; run without --draw first'); process.exit(1); }
  } else {
    let sha = 'nogit';
    try { sha = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
    current = `${date}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${sha}`;
    const runDir = path.join(RUNS, current);
    fs.mkdirSync(runDir, { recursive: true });
    const meta = { sha, date, at: now.toISOString(), views, lights: {} };
    for (const [i, { light, time }] of LIGHTS.entries()) {
      const cmd = ['harness/bin/shoot.mjs', ...(i === 0 && args.build ? ['--build'] : []), '--query', `time=${time}&traffic=on&people=on`, '--hud', 'off', '--zone', ZONE, '--script', SCRIPT, '--params', JSON.stringify({ only: views })];
      console.log(`dailies: ${light} (time=${time}, traffic and people on): node ${cmd.join(' ')}`);
      const r = spawnSync('node', cmd, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const out = `${r.stdout || ''}${r.stderr || ''}`;
      const m = out.match(/console errors: (\d+)/);
      const n = m ? Number(m[1]) : null;
      const scriptOk = /script \S+: ok/.test(out);
      const lines = out.split('\n').filter((l) => /^(script |console errors|  \S.*error|problems:|times:|zone:)/.test(l));
      console.log(lines.map((l) => `  ${l}`).join('\n'));
      if (r.status !== 0 || n === null || !scriptOk) { failed = true; console.log(`dailies: the ${light} shoot did not finish cleanly (exit ${r.status}, script ${scriptOk ? 'ok' : 'not ok'})\n${out.slice(-2000)}`); }
      errors += n || 0;
      let kept = 0;
      for (const v of views) {
        const src = path.join(SHOTS, `${v}_${light}.png`);
        if (fs.existsSync(src) && fs.statSync(src).mtimeMs >= now.getTime() - 1000) { fs.copyFileSync(src, path.join(runDir, `${v}_${light}.png`)); kept++; }
      }
      meta.lights[light] = { time, consoleErrors: n, script: scriptOk ? 'ok' : 'fail', frames: kept };
      console.log(`dailies: ${light}: ${kept} of ${views.length} frames kept, console errors ${n ?? '?'}`);
    }
    fs.writeFileSync(path.join(runDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  }
  const readMeta = (name) => { try { return JSON.parse(fs.readFileSync(path.join(RUNS, name, 'meta.json'), 'utf8')); } catch { return null; } };
  const last = lastRunBefore(RUNS, current);
  const runs = { today: { dir: path.join(RUNS, current), label: runLabel(current, readMeta(current)) }, last: last ? { dir: path.join(RUNS, last), label: runLabel(last, readMeta(last)) } : null };
  const s = await drawSheet({ views, runs, file: path.join(DIR, `${date}.jpg`) });
  console.log(`dailies: today ${current}, last ${last || 'none (first run)'}`);
  if (s.missing.length) console.log(`dailies: missing frames (grey tiles): ${s.missing.join(', ')}`);
  console.log(`sheet: ${path.relative(ROOT, s.file)} ${s.width}x${s.height}, ${views.length} rows x ${COLUMNS.length} columns, ${(s.bytes / 1024 / 1024).toFixed(2)} MB${s.bytes < 2 * 1024 * 1024 ? '' : ' (over 2 MB)'}`);
  if (!args.draw) console.log(`console errors: ${errors}`);
  process.exit(failed || s.missing.some((m) => m.startsWith('today')) ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
